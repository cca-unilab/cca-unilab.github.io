// Link do SEI (pesquisa pública) na ficha da contratação — regras puras (sem APIs do Google).
// Roda no Apps Script (sei.js) e nos testes do app. Regras: ESPECIFICACAO.md, seção 7 ("SEI — pesquisa pública").
//
// LGPD: do teste guardamos SÓ a data, o resultado, o número do processo lido no cabeçalho e um aviso curto
// escrito pelo próprio sistema. Nunca o texto dos andamentos/protocolos (podem ter nome e e-mail de fornecedor).

/** Único endereço aceito: a página do processo na pesquisa pública do SEI da Unilab. */
const PREFIXO_LINK_SEI = 'https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_processo_exibir.php?';
const MAX_LINK_SEI = 1000;
/** Depois do "?": só letras, números e os sinais usados nos parâmetros (sem espaço, aspas, # ou <>). */
const PARAMETROS_SEI = /^[A-Za-z0-9_\-.~=&%]+$/;

/** Texto que só aparece na página válida do processo. */
const MARCA_PAGINA_SEI = 'Lista de Andamentos';

const RESULTADOS_SEI = ['abriu', 'nao_abriu', 'divergente'];

/** '' = válido; senão, o motivo (em português simples). Link vazio é válido (campo não preenchido). */
function problemaDoLinkSei(link) {
  const t = String(link || '').trim();
  if (!t) return '';
  if (t.length > MAX_LINK_SEI) return 'Link longo demais.';
  if (t.indexOf(PREFIXO_LINK_SEI) !== 0) {
    return 'Use o link da página do processo na pesquisa pública do SEI da Unilab (começa com https://sei.unilab.edu.br/sei/modulos/pesquisa/…).';
  }
  const parametros = t.slice(PREFIXO_LINK_SEI.length);
  if (!parametros || !PARAMETROS_SEI.test(parametros)) return 'O link tem caracteres que não são aceitos. Copie de novo da barra de endereços.';
  return '';
}

/** "23282.007674/2026-69" → "23282007674202669" (para comparar sem pontos e traços). */
function soDigitos(processo) {
  return String(processo || '').replace(/\D/g, '');
}

/** Número do processo no cabeçalho da página (tabela tblCabecalho); '' se não achar. */
function processoDaPaginaSei(html) {
  const t = String(html || '');
  const inicio = t.search(/<table[^>]*id=["']?tblCabecalho/i);
  if (inicio === -1) return '';
  const fim = t.indexOf('</table>', inicio);
  const tabela = t.slice(inicio, fim === -1 ? inicio + 3000 : fim);
  const m = tabela.match(/\d{5}\.\d{6}\/\d{4}-\d{2}/);
  return m ? m[0] : '';
}

/**
 * Resposta do SEI → resultado do teste.
 * codigo = código HTTP; html = página; processoFicha = "Processo de contratação" da ficha.
 * Devolve { resultado: 'abriu' | 'nao_abriu' | 'divergente', processo, detalhe }.
 */
function analisarPaginaSei(codigo, html, processoFicha) {
  if (codigo !== 200) {
    return { resultado: 'nao_abriu', processo: '', detalhe: 'O SEI respondeu com o código ' + codigo + '.' };
  }
  if (String(html || '').indexOf(MARCA_PAGINA_SEI) === -1) {
    return { resultado: 'nao_abriu', processo: '', detalhe: 'A página que voltou não é a do processo (link expirado, inválido ou pedindo captcha).' };
  }
  const processo = processoDaPaginaSei(html);
  if (!processo) return { resultado: 'abriu', processo: '', detalhe: 'Abriu, mas não encontrei o número do processo no cabeçalho da página.' };
  if (!soDigitos(processoFicha)) return { resultado: 'abriu', processo: processo, detalhe: 'A ficha ainda não tem "Processo de contratação" para comparar.' };
  if (soDigitos(processoFicha) !== soDigitos(processo)) {
    return { resultado: 'divergente', processo: processo, detalhe: 'O link é do processo ' + processo + ', mas a ficha diz ' + String(processoFicha).trim() + '.' };
  }
  return { resultado: 'abriu', processo: processo, detalhe: '' };
}

/** Registro "em branco" da entidade sei (mesmos campos de RegistroSei em app/src/dominio/tipos.ts). */
function seiVazio(id, ano) {
  return { id: id, ano: Number(ano) || 0, link: '', teste_em: '', teste_resultado: '', teste_processo: '', teste_detalhe: '', criado_em: '', atualizado_em: '' };
}

/** Registro com o resultado de um teste (feito agora). */
function seiComTeste(registro, analise, agora) {
  const r = {};
  Object.keys(registro).forEach(function (k) { r[k] = registro[k]; });
  r.teste_em = agora;
  r.teste_resultado = analise.resultado;
  r.teste_processo = analise.processo;
  r.teste_detalhe = analise.detalhe;
  r.atualizado_em = agora;
  return r;
}

/* ---------------- Conferir no SEI: pistas da etapa (ESPECIFICACAO.md, 5.6) ----------------
   Lê a lista de documentos da página e reconhece só os tipos que interessam. São PISTAS: quem confirma é uma pessoa. */

/** Parâmetros do link de um documento (o endereço completo é montado pela tela, com prefixo fixo). */
const LINK_DOCUMENTO_SEI = /md_pesq_documento_consulta_externa\.php\?([A-Za-z0-9_\-.~=&%;]+)/;
const MAX_POR_PISTA_SEI = 3;
const MAX_PISTAS_SEI = 110;
/** Documentos não reconhecidos guardados para "Escolher documento do SEI" (os mais recentes) e o limite da célula. */
const MAX_OUTROS_SEI = 150;
const MAX_JSON_OUTROS_SEI = 40000;

/**
 * Tipo do documento → pista. tipo já sem acentos e em minúsculas. unidade (opcional): só vale se o documento for dela.
 * A primeira regra que servir vale. "Solicitação de dotação", "Decisão da Autoridade" e "Despacho (AGU)" não são pistas.
 * generico: nome genérico, comum em processos antigos ("Estudo", "Matriz", "Minuta"): só sugere, nunca preenche (02/12/2026).
 */
const REGRAS_PISTAS_SEI = [
  { pista: 'minuta_edital', tipo: /^minuta.*(edital|aviso)/ },
  { pista: 'minuta_ata', tipo: /^minuta.*\bata\b/ },
  { pista: 'minuta_contrato', tipo: /^minuta.*contrato/ },
  { pista: 'oficio', tipo: /^oficio/, unidade: /^CCA\b/ },
  { pista: 'dfd', tipo: /^documento de formalizacao d[ea] demanda|^dfd\b/ },
  { pista: 'portaria', tipo: /^portaria/, unidade: /^(PROADI|UIS|REITORIA|SECRT)\b/ },
  { pista: 'etp', tipo: /^estudo tecnico preliminar|^etp\b/ },
  { pista: 'mapa', tipo: /^(mapa|matriz)( de gerenciamento)? d[eo]s? riscos?/ },
  { pista: 'pesquisa', tipo: /^termo de responsabilidade sobre pesquisa de preco|^pesquisa de preco|^mapa comparativo/ },
  { pista: 'dotacao', tipo: /^indicacao de dotacao/ },
  { pista: 'tr', tipo: /^termo de referencia|^projeto basico/ },
  { pista: 'lista', tipo: /^lista de verificacao/, unidade: /^DAPC\b/ },
  { pista: 'autoriza_etp_tr', tipo: /^autorizacao do etp/ },
  { pista: 'autoriza_contratacao', tipo: /^aprovacao motivada|^despacho.*reitoria/ },
  { pista: 'parecer', tipo: /^atestado de conformidade/ },
  { pista: 'parecer', tipo: /^parecer(?!.*referencial)/, unidade: /^PJ\b/ },
  { pista: 'manifestacao', tipo: /^manifestacao tecnica|^analise\b/, unidade: /^CCA\b/ },
  { pista: 'homologacao', tipo: /^termo de homologacao/ },
  { pista: 'publicado', tipo: /^(edital|aviso|publicacao)\b/, unidade: /^(SAD|DILIC)\b/ },
  { pista: 'sessao', tipo: /^(relatorio|termo de julgamento)\b|^ata d[ea] (realizacao|sessao)|^lista de verificacao.*externa/, unidade: /^(SAD|DILIC)\b/ },
  { pista: 'publicacao', tipo: /^ato\b/, unidade: /^CCA\b/ },
  { pista: 'publicacao', tipo: /^publicacao.*pncp/, unidade: /^CCA\b/ },
  { pista: 'nota', tipo: /^nota de empenho/ },
  { pista: 'extrato', tipo: /^(extrato|publicacao)\b/, unidade: /^DCCA\b/ },
  { pista: 'contrato', tipo: /^contrato\b/, unidade: /^DCCA\b/ },
  { pista: 'ata', tipo: /^ata\b/, unidade: /^DCCA\b/ },
  // Nomes genéricos (processos antigos e algumas unidades): só sugestão, nunca preenchidos sozinhos
  { pista: 'etp', tipo: /^estudo$/, generico: true },
  { pista: 'mapa', tipo: /^matriz$/, generico: true },
  { pista: 'tr', tipo: /^(minuta|termo)$/, generico: true },
];

/** Texto de um pedaço de HTML: sem marcas, com os acentos e espaços arrumados. */
function textoHtmlSei(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "05/11/2026" → "2026-11-05" ('' se não for data). */
function dataSei(texto) {
  const m = String(texto).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
}

function tabelaSei(html, id) {
  const inicio = html.search(new RegExp('<table[^>]*id=["\']?' + id + '\\b'));
  if (inicio === -1) return '';
  const fim = html.indexOf('</table>', inicio);
  return html.slice(inicio, fim === -1 ? html.length : fim);
}

/** Regra que reconhece o documento (tipo + unidade), ou null. */
function regraDoDocumentoSei(tipo, unidade) {
  const t = String(tipo).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const u = String(unidade).toUpperCase().trim();
  return REGRAS_PISTAS_SEI.filter(function (r) { return r.tipo.test(t) && (!r.unidade || r.unidade.test(u)); })[0] || null;
}

/** Tipo + unidade → pista ('' = não interessa). */
function pistaDoDocumentoSei(tipo, unidade) {
  const regra = regraDoDocumentoSei(tipo, unidade);
  return regra ? regra.pista : '';
}

/** Células de uma linha da tabela. Divide em cada "<td": o SEI deixa de fechar a célula do número nos documentos sem link. */
function celulasSei(tr) {
  return String(tr).split(/<td\b/i).slice(1).map(function (c) { return textoHtmlSei('<td' + c); });
}

/**
 * Categoria do documento, só para mostrar em "Escolher documento do SEI". LGPD: a coluna do SEI junta o tipo com o
 * "nome na árvore", que pode ter nome de pessoa ou fornecedor ("Proposta Fulano de Tal ME"). Por isso guardamos só a
 * PRIMEIRA palavra, e só se ela estiver nesta lista escrita pelo sistema; fora dela, "Outro documento".
 */
const CATEGORIAS_SEI = [
  'Anexo', 'Análise', 'Aprovação', 'Ata', 'Atestado', 'Ato', 'DFD', 'ETP', 'Autorização', 'Aviso', 'Certidão', 'Certificado', 'Comprovante',
  'Contrato', 'Cotação', 'Declaração', 'Decisão', 'Despacho', 'Documento', 'Edital', 'E-mail', 'Estudo', 'Extrato', 'Formulário',
  'Indicação', 'Informação', 'Lista', 'Manifestação', 'Mapa', 'Matriz', 'Memorando', 'Minuta', 'Nota', 'Ofício', 'Orçamento',
  'Parecer', 'Planilha', 'Portaria', 'Projeto', 'Proposta', 'Publicação', 'Recibo', 'Relatório', 'Requerimento', 'Resumo',
  'Solicitação', 'Termo',
];
const sem = function (t) { return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
function categoriaDoTipoSei(tipo) {
  const primeira = sem(String(tipo || '').trim().split(/[\s:(]/)[0]);
  return CATEGORIAS_SEI.filter(function (c) { return sem(c) === primeira; })[0] || 'Outro documento';
}

/**
 * Nome do documento o mais perto possível do SEI ("Anexo 47/2026", "Manifestação Técnica", "Minuta - Contrato"), sem
 * dados pessoais (03/12/2026). Começa pela categoria (lista acima) e segue palavra por palavra enquanto cada uma for
 * do vocabulário de documentos (escrito pelo sistema) ou um número curto ("47/2026", "Nº 03312/2026/NLC/AGU"). Para na
 * primeira palavra desconhecida: nome de pessoa, fornecedor, e-mail ou CPF nunca entram.
 */
const VOCABULARIO_SEI = (
  'a ao aos as o os e de do da dos das para por sobre com sem em no na nos nas - n nº no° n° ' +
  'tecnica tecnico tecnicos tecnicas preliminar referencia riscos risco gerenciamento formalizacao demanda demandas preco precos pesquisa ' +
  'responsabilidade contrato contratos ata atas registro edital aviso dotacao orcamentaria orcamentario indicacao autorizacao etp tr dfd ' +
  'verificacao lista conformidade homologacao julgamento sessao realizacao publicacao diario oficial uniao dou pncp pregao eletronico ' +
  'servico servicos material materiais aquisicao compra compras contratacao contratacoes proposta comercial nota empenho despacho comum ' +
  'oficio memorando circular mapa matriz comparativo planilha custos formacao termo minuta anexo parecer manifestacao analise aprovacao ' +
  'motivada autoridade competente decisao relatorio extrato portaria projeto basico executivo plano trabalho declaracao disponibilidade ' +
  'certidao e-mail email informacao solicitacao requerimento resumo documento recibo comprovante atestado certificado cotacao orcamento ' +
  'capacidade vistoria visita cronograma fisico-financeiro especificacao especificacoes quantitativo quantitativos justificativa estimativa ' +
  'valor gestao gestor fiscal fiscais fiscalizacao designacao equipe planejamento consulta resposta impugnacao recurso esclarecimento ' +
  'reitoria proadi proad proex prograd propae prope sgp sad dilic dcca dapc cca dconfe uis agu pgf pj unilab referencial juridico juridica ' +
  'versao final revisada revisado retificacao retificado inicial complementar instrucao normativa lei dispensa inexigibilidade ' +
  'concorrencia licitacao eletronica direta adesao carona srp modelo'
).split(' ');
const NUMERO_SEI = /^([nN][º°oO]?\.?|\d{1,6}(\/\d{4})?([\/\-][A-Za-z]{2,10})*|[IVXL]{1,6})$/; // "47/2026", "Nº", "VII"
const FINAL_FRACO_SEI = /^(a|ao|aos|as|o|os|e|de|do|da|dos|das|para|por|sobre|com|sem|em|no|na|nos|nas|-|n|nº|n°)$/i;
function nomeDoTipoSei(tipo) {
  const categoria = categoriaDoTipoSei(tipo);
  if (categoria === 'Outro documento') return categoria;
  const palavras = String(tipo || '').trim().replace(/[()]/g, ' ').split(/\s+/);
  const nome = [categoria];
  for (let i = 1; i < palavras.length && nome.length < 10; i++) {
    const p = palavras[i].replace(/[,;:]+$/, '');
    if (!p || !(VOCABULARIO_SEI.indexOf(sem(p)) >= 0 || NUMERO_SEI.test(p))) break;
    nome.push(p);
  }
  while (nome.length > 1 && FINAL_FRACO_SEI.test(nome[nome.length - 1])) nome.pop();
  return nome.join(' ').slice(0, 60);
}

/**
 * Página do processo → { tipo_processo, total, lidos, sem_link, docs, outros } ou { erro }.
 * docs: os documentos reconhecidos [{ pista, numero, data, inclusao, unidade, depois, link, generico?, tipo? }].
 * outros: os não reconhecidos, para a pessoa escolher [{ numero, tipo, data, inclusao, unidade, depois, link }].
 * depois = está na lista depois do primeiro parecer/atestado (separa a 1ª versão dos Ajustes finais).
 * link '' = o SEI não libera o documento na pesquisa pública (restrito, ou o processo inteiro com acesso restrito):
 * aparece com número, tipo e data (ESPECIFICACAO.md, 5.6), mas nunca é preenchido sozinho (02/12/2026).
 */
function lerDocumentosSei(html) {
  const texto = String(html || '');
  const tabela = tabelaSei(texto, 'tblDocumentos');
  const linhas = tabela.match(/<tr[\s\S]*?<\/tr>/g) || [];
  const docs = [];
  const outros = [];
  let lidos = 0;
  let semLink = 0;
  let depois = false;
  linhas.forEach(function (tr) {
    const colunas = celulasSei(tr);
    if (colunas.length < 6 || !/^\d{5,9}$/.test(colunas[1])) return;
    lidos++;
    const achado = tr.match(LINK_DOCUMENTO_SEI);
    const link = achado ? achado[1].replace(/&amp;/g, '&') : '';
    if (!link) semLink++;
    const regra = regraDoDocumentoSei(colunas[2], colunas[5]);
    const doc = {
      numero: colunas[1], data: dataSei(colunas[3]), inclusao: dataSei(colunas[4]) || dataSei(colunas[3]),
      unidade: /^[A-Za-z0-9\-\/ ]{1,30}$/.test(colunas[5]) ? colunas[5] : '', depois: depois, link: link,
    };
    if (regra) {
      doc.pista = regra.pista;
      doc.tipo = nomeDoTipoSei(colunas[2]);
      if (regra.generico) doc.generico = true;
      docs.push(doc);
      if (regra.pista === 'parecer') depois = true;
    } else {
      doc.pista = '';
      doc.tipo = nomeDoTipoSei(colunas[2]);
      outros.push(doc);
    }
  });
  if (!lidos) return { erro: 'Não encontrei a lista de documentos na página. O SEI pode ter mudado o formato.' };
  // De cada pista (antes e depois do parecer; genéricos e sem link à parte): o primeiro (1ª versão) e os mais recentes
  const chave = function (d) { return d.pista + (d.depois ? '+' : '') + (d.generico ? '?' : '') + (d.link ? '' : '!'); };
  const primeiro = {};
  docs.forEach(function (d) { if (!primeiro[chave(d)]) primeiro[chave(d)] = d; });
  const conta = {};
  const guardados = docs.reverse().filter(function (d) {
    conta[chave(d)] = (conta[chave(d)] || 0) + 1;
    return conta[chave(d)] < MAX_POR_PISTA_SEI || d === primeiro[chave(d)];
  }).slice(0, MAX_PISTAS_SEI);
  // Outros: os mais recentes, dentro do limite da célula da planilha
  let demais = outros.reverse().slice(0, MAX_OUTROS_SEI);
  while (demais.length && JSON.stringify(demais).length > MAX_JSON_OUTROS_SEI) demais = demais.slice(0, demais.length - 10);
  const registros = tabela.match(/Lista de Protocolos \((\d+)/);
  const cabecalhoSei = textoHtmlSei(tabelaSei(texto, 'tblCabecalho'));
  // Abertura do processo: entra como a pista "geracao" (não é documento: sem número nem link)
  const geracao = cabecalhoSei.match(/Data de Gera[^:]{1,12}:\s*(\d{2}\/\d{2}\/\d{4})/);
  if (geracao) guardados.push({ pista: 'geracao', numero: '', data: dataSei(geracao[1]), inclusao: dataSei(geracao[1]), unidade: '', depois: false, link: '' });
  const tipo = cabecalhoSei.match(/Tipo:\s*(.{1,120}?)\s*Data de Gera/);
  return { tipo_processo: tipo ? tipo[1] : '', total: registros ? Number(registros[1]) : lidos, lidos: lidos, sem_link: semLink, docs: guardados, outros: demais };
}

/** Registro da leitura (entidade sei_leituras). */
function leituraSei(registro, lida, quem, agora, anterior) {
  return {
    id: registro.id, ano: registro.ano, link: registro.link, lido_em: agora, lido_por: quem, tipo_processo: lida.tipo_processo,
    total: lida.total, lidos: lida.lidos, docs: lida.docs, criado_em: anterior ? anterior.criado_em : agora, atualizado_em: agora,
    sem_link: lida.sem_link || 0, outros: lida.outros || [],
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    PREFIXO_LINK_SEI: PREFIXO_LINK_SEI,
    RESULTADOS_SEI: RESULTADOS_SEI,
    problemaDoLinkSei: problemaDoLinkSei,
    processoDaPaginaSei: processoDaPaginaSei,
    analisarPaginaSei: analisarPaginaSei,
    pistaDoDocumentoSei: pistaDoDocumentoSei,
    regraDoDocumentoSei: regraDoDocumentoSei,
    categoriaDoTipoSei: categoriaDoTipoSei,
    nomeDoTipoSei: nomeDoTipoSei,
    lerDocumentosSei: lerDocumentosSei,
    leituraSei: leituraSei,
    seiVazio: seiVazio,
    seiComTeste: seiComTeste,
    REGRAS_PISTAS_SEI: REGRAS_PISTAS_SEI,
  };
}
