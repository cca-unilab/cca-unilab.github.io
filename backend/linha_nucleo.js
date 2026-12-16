// Linha de produção: a etapa de cada processo — regras puras (sem APIs do Google).
// Roda no Apps Script (linha.js) e nos testes do app. Regras: ESPECIFICACAO.md, seção 5 ("Tela Linha de produção").
//
// O aparelho NUNCA grava a etapa direto: pede ao servidor (ação "linha"), que confere quem pede, a lista do
// obrigatório e o motivo, grava, ajusta o Status da ficha e registra no histórico. As definições abaixo são
// iguais às de app/src/dominio/linha.ts (um teste garante).

const DILIC_SAD = ['DILIC', 'SAD'];
const ETAPA_CONCLUIDA = 9;

/** Etapas de 5.1 e quem faz (DILIC e SAD têm as mesmas permissões). */
const ETAPAS_LINHA = {
  1: { rotulo: 'Abertura', areas: ['CCA'], status: '1 - Em planejamento' },
  2: { rotulo: 'Planejamento', areas: ['DAPC'], status: '1 - Em planejamento' },
  3: { rotulo: 'Preparação', areas: ['DILIC', 'SAD', 'DCCA'], status: '2 - Preparação' },
  4: { rotulo: 'Análise Jurídica', areas: ['CCA'], status: '2 - Preparação' },
  5: { rotulo: 'Ajustes finais', areas: ['CCA', 'DAPC', 'DCCA'], status: '2 - Preparação' },
  6: { rotulo: 'Seleção do fornecedor', areas: DILIC_SAD, status: '3 - Seleção de fornecedor' },
  7: { rotulo: 'Empenho', areas: ['DCCA'], status: '3 - Seleção de fornecedor' },
  8: { rotulo: 'Formalização', areas: ['DCCA'], status: '3 - Seleção de fornecedor' },
  9: { rotulo: 'Concluída', areas: [], status: '4 - Concluído' },
};

/* ---------------- Caminhos e itens: Cadastros → "Documentos e marcos" e "Caminhos" (11/12/2026) ----------------
 * Os padrões abaixo são os 5 caminhos de 5.2, idênticos às regras fixas de antes (um teste compara). O que a Coordenação
 * cadastra (entidade "cadastros", tipos item_linha e caminho_linha) substitui o padrão da mesma chave: aplicarCatalogoLinha
 * monta ITENS_LINHA e CAMINHOS_LINHA a cada pedido. A mudança vale na hora para todos os processos (decidido 11/12/2026):
 * as marcações nunca se apagam; a etapa que sair do caminho manda o processo para a seguinte (ajustarLinhasAoCaminho).
 */

const AREAS_LINHA = ['CCA', 'DAPC', 'DILIC', 'SAD', 'DCCA'];
const NIVEIS_LINHA = ['essencial', 'obrigatorio', 'opcional'];
/** Documentos que o SEI reconhece (REGRAS_PISTAS_SEI, em sei_nucleo.js), na ordem do processo. */
const PISTAS_LINHA = [
  'dfd', 'portaria', 'etp', 'mapa', 'pesquisa', 'dotacao', 'tr', 'lista', 'autoriza_etp_tr', 'autoriza_contratacao', 'minuta_edital',
  'minuta_ata', 'minuta_contrato', 'parecer', 'manifestacao', 'publicado', 'sessao', 'homologacao', 'publicacao', 'nota', 'extrato',
  'contrato', 'ata',
];
const MAX_NOME_ITEM_LINHA = 120;
const MAX_NOME_CAMINHO_LINHA = 80;
const MAX_DESCRICAO_CAMINHO_LINHA = 160;

/**
 * Documentos e marcos padrão. Todos são "do sistema": outras telas (DAPC, Relatórios, CheckList, Prazos, Status e SEI)
 * usam a chave; podem ser renomeados e mudados de etapa, mas não desativados.
 * pistas/quando/duvida/semPrimeira: como o SEI reconhece o item (regraDoItemSei). dispensavel: "não se aplica" sem motivo.
 */
function itemPadraoLinha(rotulo, areas, pistas, quando, duvida, extras) {
  return copiaComLinha({ rotulo: rotulo, areas: areas, tambem: [], pistas: pistas, quando: quando, duvida: duvida, sistema: true, ativo: true }, extras || {});
}

const ITENS_PADRAO_LINHA = {
  dfd: itemPadraoLinha('DFD', ['CCA'], ['dfd'], '', false, { tambem: ['DAPC'] }),
  portaria: itemPadraoLinha('Portaria da equipe de planejamento publicada', ['CCA'], ['portaria'], '', true, { tambem: ['DAPC'] }),
  etp: itemPadraoLinha('ETP', ['DAPC'], ['etp'], 'antes', false),
  modalidade: itemPadraoLinha('Modalidade definida', ['CCA', 'DAPC'], [], '', false),
  mapa: itemPadraoLinha('Mapa de riscos', ['DAPC'], ['mapa'], 'antes', false),
  pesquisa: itemPadraoLinha('Pesquisa de preços', ['DAPC'], ['pesquisa'], 'antes', false),
  dotacao: itemPadraoLinha('Dotação orçamentária', ['DAPC'], ['dotacao'], 'antes', false),
  tr: itemPadraoLinha('TR minuta (com as marcações da AGU)', ['DAPC'], ['tr'], 'antes', false),
  analise: itemPadraoLinha('Análise da instrução', ['DAPC'], [], '', false, { dispensavel: true }),
  // O TR final encerra o planejamento: sem Ajustes finais, é do Planejamento (29/11/2026). O 1º TR é a minuta (semPrimeira).
  tr_final: itemPadraoLinha('TR final (sem marcações)', ['DAPC'], ['tr'], 'depois', true, { semPrimeira: true }),
  lista: itemPadraoLinha('Lista de verificação', ['DAPC'], ['lista'], 'antes', true), // há várias listas: só uma pessoa sabe qual é
  autoriza_etp_tr: itemPadraoLinha('Autorização do ETP/TR', ['DAPC'], ['autoriza_etp_tr'], 'antes', false),
  autoriza_contratacao: itemPadraoLinha('Autorização da contratação (PROADI ou Reitoria)', ['DAPC'], ['autoriza_contratacao'], 'antes', true),
  minuta_edital: itemPadraoLinha('Minuta do edital ou aviso', DILIC_SAD, ['minuta_edital'], 'antes', false),
  // No registro de preços, a chave minuta_contrato é a minuta da ATA (o caminho troca o nome e a pista); a do contrato é contrato_srp
  minuta_contrato: itemPadraoLinha('Minuta do contrato', ['DCCA'], ['minuta_contrato'], 'antes', false),
  contrato_srp: itemPadraoLinha('Minuta do contrato (registro de preços)', ['DCCA'], ['minuta_contrato'], 'antes', false),
  parecer: itemPadraoLinha('Parecer da AGU ou Atestado de Conformidade', ['CCA'], ['parecer'], '', false),
  manifestacao: itemPadraoLinha('Manifestação da CCA sobre os ajustes', ['CCA'], ['manifestacao'], 'depois', false),
  minutas_revistas: itemPadraoLinha('Minutas revistas', ['DCCA'], ['minuta_contrato', 'minuta_ata'], 'depois', false),
  publicado: itemPadraoLinha('Edital ou aviso publicado', DILIC_SAD, ['publicado'], '', true),
  sessao: itemPadraoLinha('Sessão realizada', DILIC_SAD, ['sessao'], '', true),
  homologacao: itemPadraoLinha('Homologação com item vencedor', DILIC_SAD, ['homologacao'], '', true),
  valor: itemPadraoLinha('Valor homologado lançado na ficha', DILIC_SAD, [], '', false),
  publicacao: itemPadraoLinha('Autorização publicada no PNCP', DILIC_SAD, ['publicacao'], '', true),
  nota: itemPadraoLinha('Nota de empenho emitida', ['DCCA'], ['nota'], '', false),
  // O nome e as pistas do fecho são do caminho (contrato, ata ou extrato)
  fecho: itemPadraoLinha('Fecho: contrato, ata ou extrato', ['DCCA'], ['contrato'], '', true),
};

/** Os caminhos de 5.2. Em cada etapa, os itens: { chave, nivel, rotulo? e pistas? (só neste caminho) }. */
function caminhosPadraoLinha() {
  const e = function (chave, nivel, extras) { return copiaComLinha({ chave: chave, nivel: nivel || 'obrigatorio' }, extras || {}); };
  const planejamento = function (semDotacao, comTrFinal) {
    return [e('etp'), e('modalidade', 'essencial'), e('mapa'), e('pesquisa')].concat(
      semDotacao ? [] : [e('dotacao')], // Registro de preços não tem dotação orçamentária (29/11/2026)
      [e('tr'), e('analise')],
      comTrFinal ? [e('tr_final', 'essencial')] : [],
      [e('lista'), e('autoriza_etp_tr'), e('autoriza_contratacao')]
    );
  };
  const abertura = function () { return [e('dfd', 'opcional'), e('portaria', 'essencial')]; };
  const juridica = function () { return [e('parecer', 'essencial')]; };
  const ajustes = function () { return [e('manifestacao'), e('tr_final', 'essencial'), e('minutas_revistas')]; };
  const disputa = function () { return [e('publicado'), e('sessao'), e('homologacao', 'essencial'), e('valor')]; };
  const semDisputa = function () { return [e('publicacao', 'essencial')]; };
  const empenho = function () { return [e('nota', 'essencial')]; };
  const fecho = function (rotulo, pistas) { return [e('fecho', 'essencial', pistas ? { rotulo: rotulo, pistas: pistas } : { rotulo: rotulo })]; };
  return {
    a_definir: { rotulo: 'A definir', etapas: { 1: abertura(), 2: planejamento(false, false) } },
    licitacao: {
      rotulo: 'Licitação com contrato',
      etapas: { 1: abertura(), 2: planejamento(false, false), 3: [e('minuta_edital'), e('minuta_contrato')], 4: juridica(), 5: ajustes(), 6: disputa(), 7: empenho(), 8: fecho('Contrato assinado') },
    },
    srp: {
      rotulo: 'Registro de preços',
      etapas: {
        1: abertura(), 2: planejamento(true, false),
        // A minuta do contrato é opcional no registro de preços (02/12/2026)
        3: [e('minuta_edital'), e('minuta_contrato', 'obrigatorio', { rotulo: 'Minuta da ata', pistas: ['minuta_ata'] }), e('contrato_srp', 'opcional', { rotulo: 'Minuta do contrato' })],
        4: juridica(), 5: ajustes(), 6: disputa(), 8: fecho('Ata assinada', ['ata']),
      },
    },
    dispensa_eletronica: {
      rotulo: 'Dispensa eletrônica por valor',
      etapas: {
        1: abertura(), 2: planejamento(false, true), 3: [e('minuta_edital'), e('minuta_contrato')], 6: disputa(), 7: empenho(),
        8: fecho('Contrato assinado ou, só com empenho, extrato publicado', ['contrato', 'extrato']),
      },
    },
    direta: {
      rotulo: 'Contratação direta sem disputa, com contrato',
      etapas: { 1: abertura(), 2: planejamento(false, false), 3: [e('minuta_contrato')], 4: juridica(), 5: ajustes(), 6: semDisputa(), 7: empenho(), 8: fecho('Contrato assinado') },
    },
    empenho: {
      rotulo: 'Só com empenho',
      etapas: { 1: abertura(), 2: planejamento(false, true), 6: semDisputa(), 7: empenho(), 8: fecho('Extrato do empenho publicado', ['extrato']) },
    },
  };
}

/** Itens em uso (padrão + cadastrados). chave → { rotulo, areas, tambem, pistas, quando, duvida, sistema, ativo, … }. */
const ITENS_LINHA = {};
/** Caminhos em uso. chave → { rotulo, descricao, etapas: [números], itens: { etapa: [{ chave, nivel, rotulo?, pistas? }] }, ativo, sistema }. */
const CAMINHOS_LINHA = {};

function listaDeTextosLinha(v, validos) {
  return (Array.isArray(v) ? v : []).filter(function (x, i, l) { return validos.indexOf(x) !== -1 && l.indexOf(x) === i; });
}

/** Etapas guardadas → { etapa: [entradas] } limpas (ignora o que não serve). */
function etapasLimpasLinha(etapas) {
  const r = {};
  Object.keys(etapas || {}).forEach(function (k) {
    const n = Number(k);
    if (!(n >= 1 && n <= 8 && Math.floor(n) === n) || !Array.isArray(etapas[k])) return;
    r[n] = etapas[k].filter(function (x) { return x && typeof x.chave === 'string' && NIVEIS_LINHA.indexOf(x.nivel) !== -1; }).map(function (x) {
      const entrada = { chave: x.chave, nivel: x.nivel };
      if (x.rotulo) entrada.rotulo = String(x.rotulo);
      if (Array.isArray(x.pistas) && x.pistas.length) entrada.pistas = listaDeTextosLinha(x.pistas, PISTAS_LINHA);
      return entrada;
    });
  });
  return r;
}

function trocarConteudoLinha(alvo, novo) {
  Object.keys(alvo).forEach(function (k) { delete alvo[k]; });
  Object.keys(novo).forEach(function (k) { alvo[k] = novo[k]; });
}

/** Monta ITENS_LINHA e CAMINHOS_LINHA: o padrão, com o que está cadastrado por cima. cadastros: registros da entidade "cadastros". */
function aplicarCatalogoLinha(cadastros) {
  const lista = Array.isArray(cadastros) ? cadastros : [];
  const itens = {};
  Object.keys(ITENS_PADRAO_LINHA).forEach(function (k) { itens[k] = copiaComLinha(ITENS_PADRAO_LINHA[k], {}); });
  lista.forEach(function (r) {
    const d = r && r.tipo === 'item_linha' ? r.dados || {} : null;
    if (!d || typeof d.chave !== 'string' || !d.chave) return;
    const base = ITENS_PADRAO_LINHA[d.chave];
    const areas = listaDeTextosLinha(d.areas, AREAS_LINHA);
    itens[d.chave] = copiaComLinha(base || { sistema: false }, {
      rotulo: textoLinha(r.nome) || (base ? base.rotulo : d.chave),
      areas: areas.length ? areas : base ? base.areas : ['CCA'],
      tambem: listaDeTextosLinha(d.tambem, AREAS_LINHA).filter(function (a) { return areas.indexOf(a) === -1; }),
      pistas: listaDeTextosLinha(d.pistas, PISTAS_LINHA),
      quando: ['antes', 'depois'].indexOf(d.quando) !== -1 ? d.quando : '',
      duvida: d.duvida !== false,
      ativo: !!base || r.situacao !== 'inativo',
    });
  });
  const caminhos = {};
  const padrao = caminhosPadraoLinha();
  const montar = function (rotulo, descricao, etapas, ativo, sistema) {
    const numeros = Object.keys(etapas).map(Number).filter(function (n) { return etapas[n].length; }).sort(function (a, b) { return a - b; });
    const porEtapa = {};
    numeros.forEach(function (n) { porEtapa[n] = etapas[n]; });
    return { rotulo: rotulo, descricao: descricao, etapas: numeros, itens: porEtapa, ativo: ativo, sistema: sistema };
  };
  Object.keys(padrao).forEach(function (k) { caminhos[k] = montar(padrao[k].rotulo, '', padrao[k].etapas, true, true); });
  lista.forEach(function (r) {
    const d = r && r.tipo === 'caminho_linha' ? r.dados || {} : null;
    if (!d || typeof d.chave !== 'string' || !d.chave || d.chave === 'a_definir') return;
    const etapas = etapasLimpasLinha(d.etapas);
    if (!Object.keys(etapas).length) return;
    caminhos[d.chave] = montar(textoLinha(r.nome) || d.chave, textoLinha(r.descricao), etapas, r.situacao !== 'inativo', !!padrao[d.chave]);
  });
  trocarConteudoLinha(ITENS_LINHA, itens);
  trocarConteudoLinha(CAMINHOS_LINHA, caminhos);
}

aplicarCatalogoLinha([]);

/** Caminhos que se escolhem: os ativos, sem o "A definir". */
function caminhosAtivosLinha() {
  return Object.keys(CAMINHOS_LINHA).filter(function (k) { return k !== 'a_definir' && CAMINHOS_LINHA[k].ativo; });
}

/** Item de uma etapa, como as telas e as regras o usam: { chave, rotulo, areas, essencial, opcional?, dispensavel?, tambem? }. */
function itemDoCaminhoLinha(x) {
  const d = ITENS_LINHA[x.chave];
  if (!d || !d.ativo) return null;
  const r = { chave: x.chave, rotulo: x.rotulo || d.rotulo, areas: d.areas.slice(), essencial: x.nivel === 'essencial' };
  if (x.nivel === 'opcional') r.opcional = true;
  if (d.dispensavel) r.dispensavel = true;
  if (d.tambem.length) r.tambem = d.tambem.slice();
  return r;
}

/**
 * A lista do obrigatório de uma etapa, conforme o caminho (coluna "Sai quando" de 5.1).
 * essencial: não aceita "não se aplica" (sem ele a etapa não termina; a Coordenação pode pular a etapa).
 * opcional: não faz falta para concluir. dispensavel: "não se aplica" sem motivo obrigatório (Análise dispensada).
 * tambem: outras áreas que podem marcar, sem serem as responsáveis.
 */
function itensDaEtapa(caminho, etapa) {
  const c = CAMINHOS_LINHA[caminho];
  if (!c) return [];
  return (c.itens[etapa] || []).map(itemDoCaminhoLinha).filter(Boolean);
}

/**
 * Modalidade (texto da lista) → caminhos possíveis. Com um só, o caminho vem junto; com mais de um, a pessoa escolhe.
 * Modalidade desconhecida: qualquer um (só os ativos).
 */
function caminhosDaModalidade(modalidade) {
  const m = String(modalidade || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const ativos = caminhosAtivosLinha();
  let r = [];
  if (/srp|registro de preco/.test(m)) r = ['srp'];
  else if (/pregao|concorrencia|^pe\b/.test(m)) r = ['licitacao'];
  else if (/dispensa/.test(m) && /valor/.test(m)) r = ['dispensa_eletronica'];
  else if (/dispensa|inexigibilidade/.test(m)) r = ['direta', 'empenho'];
  r = r.filter(function (k) { return ativos.indexOf(k) !== -1; });
  return r.length ? r : ativos;
}

/** Caminhos de uma modalidade: os da tela Cadastros ou, se ela não estiver lá, pelo texto. */
function caminhosCadastrados(ctx, modalidade) {
  const c = ctx.banco.listar('cadastros').filter(function (x) { return x.tipo === 'modalidade' && x.nome === modalidade; })[0];
  const ativos = caminhosAtivosLinha();
  const validos = c ? c.caminhos.filter(function (k) { return ativos.indexOf(k) !== -1; }) : [];
  return validos.length ? validos : caminhosDaModalidade(modalidade);
}

/**
 * Item da lista → pistas do SEI (ver sei_nucleo.js). quando: só documentos antes/depois do parecer (nos caminhos sem
 * análise jurídica, não importa). duvida: só sugere; os demais são preenchidos sozinhos ao conferir (decidido 29/11/2026).
 * O caminho pode trocar as pistas do item (ex.: no registro de preços, a minuta é a da ata).
 */
function regraDoItemSei(chave, caminho) {
  const d = ITENS_LINHA[chave];
  if (!d) return null;
  let pistas = d.pistas;
  const c = CAMINHOS_LINHA[caminho];
  if (c) {
    c.etapas.forEach(function (e) {
      c.itens[e].forEach(function (x) { if (x.chave === chave && x.pistas) pistas = x.pistas; });
    });
  }
  if (!pistas.length) return null;
  const r = { pistas: pistas.slice(), quando: d.quando, duvida: d.duvida };
  if (d.semPrimeira) r.semPrimeira = true;
  return r;
}

/* ---------------- Cadastro dos itens e dos caminhos (só a Coordenação; ação "cadastro") ---------------- */

function comparavelLinha(t) {
  return textoLinha(t).replace(/\s+/g, ' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Chave nova a partir do nome: "Adesão a ata" → "adesao_a_ata" (sem repetir as que existem). */
function chaveNovaLinha(nome, existentes) {
  const base = comparavelLinha(nome).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'item';
  let chave = base;
  for (let n = 2; Object.prototype.hasOwnProperty.call(existentes, chave) || chave === 'a_definir'; n++) chave = base + '_' + n;
  return chave;
}

/** Nomes dos caminhos ativos que usam o item. */
function caminhosComItemLinha(chave) {
  return caminhosAtivosLinha().filter(function (k) {
    return CAMINHOS_LINHA[k].etapas.some(function (e) { return CAMINHOS_LINHA[k].itens[e].some(function (x) { return x.chave === chave; }); });
  }).map(function (k) { return CAMINHOS_LINHA[k].rotulo; });
}

/**
 * Aba "Documentos e marcos": inclui (sem id) ou altera um item. { id: 'item:chave' | '', nome, areas, tambem, pistas, quando,
 * duvida, situacao }. A chave nasce do nome e não muda mais (as marcações dos processos são guardadas por ela).
 */
function salvarItemLinha(ctx, req) {
  if (!ctx.coordena) return erroLinha('Só a Coordenação altera os cadastros.', 403);
  const id = textoLinha(req.id);
  let chave = id.replace(/^item:/, '');
  if (id && (id.indexOf('item:') !== 0 || !ITENS_LINHA[chave])) return erroLinha('Item não encontrado.');
  const antes = id ? ITENS_LINHA[chave] : null;
  const nome = textoLinha(req.nome).replace(/\s+/g, ' ');
  if (nome.length < 2 || nome.length > MAX_NOME_ITEM_LINHA) return erroLinha('Informe o nome (até ' + MAX_NOME_ITEM_LINHA + ' letras).');
  const repetido = Object.keys(ITENS_LINHA).filter(function (k) { return k !== chave && comparavelLinha(ITENS_LINHA[k].rotulo) === comparavelLinha(nome); })[0];
  if (repetido) return erroLinha('Já existe "' + ITENS_LINHA[repetido].rotulo + '".');
  const areas = listaDeTextosLinha(req.areas, AREAS_LINHA);
  if (!areas.length) return erroLinha('Escolha a área responsável.');
  const situacao = req.situacao === 'inativo' ? 'inativo' : 'ativo';
  if (situacao === 'inativo' && antes && antes.sistema) return erroLinha('Este item é usado por outras telas e não pode ser desativado. Se for o caso, tire-o dos caminhos.');
  const usado = situacao === 'inativo' && antes ? caminhosComItemLinha(chave) : [];
  if (usado.length) return erroLinha('Tire o item destes caminhos antes de desativá-lo: ' + usado.join('; ') + '.');
  if (!chave) chave = chaveNovaLinha(nome, ITENS_LINHA);
  const existente = ctx.banco.listar('cadastros').filter(function (r) { return r.id === 'item:' + chave; })[0];
  ctx.banco.gravar('cadastros', {
    id: 'item:' + chave, tipo: 'item_linha', nome: nome, descricao: '', caminhos: [], situacao: situacao, usuario: ctx.usuario,
    criado_em: existente ? existente.criado_em : ctx.agora, atualizado_em: ctx.agora,
    dados: {
      chave: chave, areas: areas, tambem: listaDeTextosLinha(req.tambem, AREAS_LINHA).filter(function (a) { return areas.indexOf(a) === -1; }),
      pistas: listaDeTextosLinha(req.pistas, PISTAS_LINHA), quando: ['antes', 'depois'].indexOf(req.quando) !== -1 ? req.quando : '',
      duvida: req.duvida !== false,
    },
  });
  aplicarCatalogoLinha(ctx.banco.listar('cadastros'));
  return { ok: true, chave: chave };
}

/** Regras fixas de um caminho (decididas em 11/12/2026). '' se está tudo certo. */
function problemaDoCaminhoLinha(etapas) {
  const numeros = Object.keys(etapas).map(Number);
  if ([1, 2, 8].some(function (n) { return numeros.indexOf(n) === -1; })) return 'Todo caminho passa pela Abertura, pelo Planejamento e pela Formalização.';
  const vistos = {};
  for (let k = 0; k < numeros.length; k++) {
    const n = numeros[k];
    const rotulo = ETAPAS_LINHA[n].rotulo;
    for (let j = 0; j < etapas[n].length; j++) {
      const x = etapas[n][j];
      const d = ITENS_LINHA[x.chave];
      if (!d || !d.ativo) return 'Item desconhecido ou desativado em ' + rotulo + '.';
      if (vistos[x.chave]) return '"' + d.rotulo + '" aparece em mais de uma etapa.';
      vistos[x.chave] = n;
    }
    if (!etapas[n].some(function (x) { return x.nivel !== 'opcional'; })) return 'A etapa ' + rotulo + ' precisa de pelo menos um item que não seja opcional.';
  }
  const exige = function (chave, etapa, nome) {
    const x = etapas[etapa] ? etapas[etapa].filter(function (i) { return i.chave === chave; })[0] : null;
    return x && x.nivel === 'essencial' ? '' : nome;
  };
  return exige('modalidade', 2, 'O Planejamento precisa de "' + ITENS_LINHA.modalidade.rotulo + '", como essencial.') ||
    exige('fecho', 8, 'A Formalização precisa do fecho (contrato, ata ou extrato), como essencial.') ||
    (etapas[4] ? exige('parecer', 4, 'A Análise Jurídica precisa do parecer ou atestado, como essencial.') : '');
}

/**
 * Aba "Caminhos": inclui (sem id) ou altera um caminho. { id: 'caminho:chave' | '', nome, descricao, etapas: { n: [{ chave,
 * nivel, rotulo?, pistas? }] }, situacao }. Vale na hora para os processos do caminho (ajustarLinhasAoCaminho).
 */
function salvarCaminhoLinha(ctx, req) {
  if (!ctx.coordena) return erroLinha('Só a Coordenação altera os cadastros.', 403);
  const id = textoLinha(req.id);
  let chave = id.replace(/^caminho:/, '');
  if (id && (id.indexOf('caminho:') !== 0 || !CAMINHOS_LINHA[chave])) return erroLinha('Caminho não encontrado.');
  if (chave === 'a_definir') return erroLinha('O caminho "A definir" não se altera.');
  const nome = textoLinha(req.nome).replace(/\s+/g, ' ');
  if (nome.length < 3 || nome.length > MAX_NOME_CAMINHO_LINHA) return erroLinha('Informe o nome (até ' + MAX_NOME_CAMINHO_LINHA + ' letras).');
  const descricao = textoLinha(req.descricao).replace(/\s+/g, ' ');
  if (descricao.length > MAX_DESCRICAO_CAMINHO_LINHA) return erroLinha('Descrição longa demais (até ' + MAX_DESCRICAO_CAMINHO_LINHA + ' letras).');
  const repetido = Object.keys(CAMINHOS_LINHA).filter(function (k) { return k !== chave && comparavelLinha(CAMINHOS_LINHA[k].rotulo) === comparavelLinha(nome); })[0];
  if (repetido) return erroLinha('Já existe o caminho "' + CAMINHOS_LINHA[repetido].rotulo + '".');
  const etapas = {};
  const pedido = req.etapas && typeof req.etapas === 'object' ? req.etapas : {};
  for (let n = 1; n <= 8; n++) {
    const lista = pedido[n];
    if (!Array.isArray(lista) || !lista.length) continue;
    etapas[n] = [];
    for (let k = 0; k < lista.length; k++) {
      const x = lista[k] || {};
      if (NIVEIS_LINHA.indexOf(x.nivel) === -1) return erroLinha('Escolha se cada item é essencial, obrigatório ou opcional.');
      const d = ITENS_LINHA[x.chave];
      const entrada = { chave: String(x.chave), nivel: x.nivel };
      const rotulo = textoLinha(x.rotulo).replace(/\s+/g, ' ');
      if (rotulo.length > MAX_NOME_ITEM_LINHA) return erroLinha('Nome do item longo demais (até ' + MAX_NOME_ITEM_LINHA + ' letras).');
      if (rotulo && d && rotulo !== d.rotulo) entrada.rotulo = rotulo;
      const pistas = listaDeTextosLinha(x.pistas, PISTAS_LINHA);
      if (pistas.length && d && pistas.join() !== d.pistas.join()) entrada.pistas = pistas;
      etapas[n].push(entrada);
    }
  }
  const problema = problemaDoCaminhoLinha(etapas);
  if (problema) return erroLinha(problema);
  if (!chave) chave = chaveNovaLinha(nome, CAMINHOS_LINHA);
  const existente = ctx.banco.listar('cadastros').filter(function (r) { return r.id === 'caminho:' + chave; })[0];
  ctx.banco.gravar('cadastros', {
    id: 'caminho:' + chave, tipo: 'caminho_linha', nome: nome, descricao: descricao, caminhos: [], situacao: req.situacao === 'inativo' ? 'inativo' : 'ativo',
    usuario: ctx.usuario, criado_em: existente ? existente.criado_em : ctx.agora, atualizado_em: ctx.agora, dados: { chave: chave, etapas: etapas },
  });
  aplicarCatalogoLinha(ctx.banco.listar('cadastros'));
  return { ok: true, chave: chave, movidos: ajustarLinhasAoCaminho(ctx, chave) };
}

const MIN_MOTIVO_LINHA = 10;
const MAX_MOTIVO_LINHA = 500;
const MAX_SINTESE = 120;

/* ---------------- Ficha: o Status segue a etapa ---------------- */

/**
 * Gravação da ficha vinda do app (Demandas): depois que a demanda tem etapa, os Status 1 a 4 seguem a etapa.
 * Suspender (5), cancelar (6), voltar ao 0 e retomar (Status da etapa) são livres; o resto mantém o que estava.
 */
function ajustarStatusDaFicha(linhas, ficha, existente) {
  if (!existente || ficha.status === existente.status) return ficha;
  const l = linhas.filter(function (x) { return x.contratacao === ficha.id && x.linha === 1; })[0];
  if (!l) return ficha;
  if (['0', '5', '6'].indexOf(String(ficha.status).charAt(0)) !== -1 || ficha.status === ETAPAS_LINHA[l.etapa].status) return ficha;
  return copiaComLinha(ficha, { status: existente.status });
}

/* ---------------- Ajudas ---------------- */

function copiaComLinha(registro, mudancas) {
  const r = {};
  Object.keys(registro).forEach(function (k) { r[k] = registro[k]; });
  Object.keys(mudancas).forEach(function (k) { r[k] = mudancas[k]; });
  return r;
}

function erroLinha(msg, codigo) {
  return codigo ? { ok: false, erro: msg, codigo: codigo } : { ok: false, erro: msg };
}

function textoLinha(t) {
  return String(t === null || t === undefined ? '' : t).trim();
}

function problemaMotivoLinha(t) {
  if (t.length < MIN_MOTIVO_LINHA) return 'Escreva o motivo (pelo menos ' + MIN_MOTIVO_LINHA + ' letras).';
  if (t.length > MAX_MOTIVO_LINHA) return 'Motivo longo demais (até ' + MAX_MOTIVO_LINHA + ' letras).';
  return '';
}

function dataLinhaValida(t) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t))) return false;
  const ano = Number(String(t).slice(0, 4));
  const d = new Date(t + 'T00:00:00Z');
  return ano >= 2020 && ano <= 2100 && !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

function problemaDataLinha(ctx, data, minimo) {
  if (!dataLinhaValida(data)) return 'Data inválida.';
  if (data > ctx.hoje) return 'A data não pode ser futura.';
  if (minimo && data < minimo) return 'A data não pode ser antes da entrada na etapa (' + minimo.split('-').reverse().join('/') + ').';
  return '';
}

function numeroStatusLinha(ficha) {
  const m = String(ficha ? ficha.status : '').match(/^(\d)/);
  return m ? Number(m[1]) : 0;
}

/** A pessoa é de uma das áreas, ou coordena. DILIC e SAD aparecem sempre juntas nas definições. */
function atuaNaLinha(ctx, areas) {
  return ctx.coordena || areas.some(function (a) { return ctx.areas.indexOf(a) !== -1; });
}

/** Marcação de um item. Com o caminho já definido, "Modalidade definida" vale como feito. */
function marcaDoItem(l, item) {
  const m = (l.itens || {})[item.chave];
  if (m) return m;
  return item.chave === 'modalidade' && l.caminho !== 'a_definir' ? { situacao: 'feito', em: '', por: '', motivo: '' } : null;
}

/** Quem pode marcar o item: as áreas dele, as de "tambem" e a Coordenação. */
function podeMarcarItem(ctx, item) {
  return atuaNaLinha(ctx, item.areas.concat(item.tambem || []));
}

/** TR minuta e TR final são sempre documentos diferentes: o número já está no outro? */
function mesmoDoOutroTr(itens, chave, numero) {
  const outro = chave === 'tr' ? itens.tr_final : chave === 'tr_final' ? itens.tr : null;
  return !!(numero && outro && outro.documento === numero);
}

/** Etapa seguinte no caminho (a Concluída, depois da última). */
function proximaEtapaLinha(caminho, etapa) {
  const depois = CAMINHOS_LINHA[caminho].etapas.filter(function (e) { return e > etapa; });
  return depois.length ? depois[0] : ETAPA_CONCLUIDA;
}

function acharLinhaPor(ctx, entidade, id) {
  return ctx.banco.listar(entidade).filter(function (x) { return x.id === id; })[0] || null;
}

function copiaDaLinha(ctx, l, mudancas) {
  const r = copiaComLinha(l, mudancas);
  r.atualizado_em = ctx.agora;
  return r;
}

function registrarHistoricoLinha(ctx, l, tipo, dados) {
  ctx.banco.gravar('linha_historico', {
    id: ctx.novoId(), contratacao: l.contratacao, linha: l.linha, data: ctx.agora, usuario: ctx.usuario, tipo: tipo,
    etapa_de: dados.etapa_de || 0, etapa_para: dados.etapa_para || 0, dia: dados.dia || '', item: dados.item || '',
    de: dados.de || '', para: dados.para || '', motivo: dados.motivo || '', criado_em: ctx.agora, atualizado_em: ctx.agora,
  });
}

/** O Status da ficha passa a ser o da etapa (só a linha 1 muda o Status); renumera as demandas se mudar de seção. */
function aplicarStatusDaLinha(ctx, l) {
  if (l.linha !== 1) return;
  const contratacoes = ctx.banco.listar('contratacoes');
  const c = contratacoes.filter(function (x) { return x.id === l.contratacao; })[0];
  if (!c) return;
  ctx.reposicionar(contratacoes, ctx.banco.listar('fichas'), c, { status: ETAPAS_LINHA[l.etapa].status }).forEach(function (f) {
    ctx.banco.gravar('fichas', copiaComLinha(f, { criado_em: f.criado_em || ctx.agora, atualizado_em: ctx.agora }));
  });
}

/** O documento (número) da última leitura do SEI feita com o link que vale hoje; null se não estiver nela. */
function documentoLido(ctx, contratacao, numero) {
  const sei = acharLinhaPor(ctx, 'sei', contratacao);
  const leitura = acharLinhaPor(ctx, 'sei_leituras', contratacao);
  if (!sei || !leitura || leitura.link !== sei.link) return null;
  return leitura.docs.concat(leitura.outros || []).filter(function (d) { return d.numero && d.numero === numero; })[0] || null;
}

/** Documento que o sistema pode usar sozinho: com link público e reconhecido pelo nome completo (02/12/2026). */
function docSeguroSei(d) {
  return !!d.link && !d.generico;
}

/** Muda a etapa, grava o histórico e ajusta o Status. */
function mudarEtapaLinha(ctx, l, para, tipo, dia, mudancas, historico) {
  const novo = copiaDaLinha(ctx, l, copiaComLinha({ etapa: para, desde: dia, aguardando_limite: false }, mudancas));
  ctx.banco.gravar('linhas', novo);
  registrarHistoricoLinha(ctx, novo, tipo, copiaComLinha({ etapa_de: l.etapa, etapa_para: para, dia: dia }, historico));
  aplicarStatusDaLinha(ctx, novo);
  return { ok: true, linha: novo };
}

const MOTIVO_ETAPA_RETIRADA = 'A etapa saiu do caminho (Cadastros → Caminhos)';

/**
 * Caminho alterado em Cadastros (vale na hora, decidido em 11/12/2026): o processo cuja etapa atual saiu do caminho vai para
 * a seguinte dele. As marcações ficam guardadas; nenhuma etapa conclui nem reabre sozinha. O Status só acompanha nas
 * demandas em andamento (1 a 4): suspensas, canceladas e sem processo guardam a etapa nova para quando forem retomadas.
 * Devolve quantos processos mudaram de etapa.
 */
function ajustarLinhasAoCaminho(ctx, caminho) {
  const c = CAMINHOS_LINHA[caminho];
  if (!c) return 0;
  let movidos = 0;
  ctx.banco.listar('linhas').forEach(function (l) {
    if (l.caminho !== caminho || l.etapa === ETAPA_CONCLUIDA || c.etapas.indexOf(l.etapa) !== -1) return;
    const para = proximaEtapaLinha(caminho, l.etapa);
    const novo = copiaDaLinha(ctx, l, { etapa: para, desde: ctx.hoje, aguardando_limite: false });
    ctx.banco.gravar('linhas', novo);
    registrarHistoricoLinha(ctx, novo, 'pulo', { etapa_de: l.etapa, etapa_para: para, dia: ctx.hoje, motivo: MOTIVO_ETAPA_RETIRADA });
    const n = numeroStatusLinha(acharLinhaPor(ctx, 'fichas', l.contratacao));
    if (n >= 1 && n <= 4) aplicarStatusDaLinha(ctx, novo);
    movidos++;
  });
  return movidos;
}

/* ---------------- Conclusão da etapa (à mão e sozinha) ---------------- */

const MOTIVO_AUTOMATICA = 'Concluída automaticamente: todos os itens atendidos';
const MAX_DESFAZER_MS = 10 * 60000;

/** '' se a etapa atual pode ser concluída; senão, o que falta. Opcionais não contam; ao menos um item feito. */
function problemaParaConcluir(l) {
  if (l.etapa === ETAPA_CONCLUIDA) return 'O processo já está concluído.';
  if (l.caminho === 'a_definir' && l.etapa >= 2) return 'Defina a modalidade antes de concluir o Planejamento.';
  const lista = itensDaEtapa(l.caminho, l.etapa).filter(function (i) { return !i.opcional; });
  const situacao = function (i) { const m = marcaDoItem(l, i); return m ? m.situacao : ''; };
  const faltam = lista.filter(function (i) { return !situacao(i); });
  if (faltam.length) return 'Falta marcar: ' + faltam.map(function (i) { return i.rotulo; }).join('; ') + '.';
  const feitos = lista.filter(function (i) { return situacao(i) === 'feito'; });
  const semEssencial = lista.filter(function (i) { return i.essencial && situacao(i) !== 'feito'; })[0];
  if (feitos.length && semEssencial) return semEssencial.rotulo + ' não aceita “Não se aplica”. Desmarque e marque quando estiver feito.';
  if (!feitos.length || semEssencial) return 'Nada foi feito nesta etapa. A Coordenação pode pular a etapa, com o motivo.';
  return '';
}

/**
 * Data da conclusão: a do último documento obrigatório da etapa (inclusão no SEI ou, sem documento, o dia da marcação),
 * nunca antes da entrada na etapa nem futura (igual a dataDeConclusao, em app/src/dominio/linha.ts).
 */
function dataDeConclusaoLinha(ctx, l) {
  const datas = itensDaEtapa(l.caminho, l.etapa).filter(function (i) { return !i.opcional && i.chave !== 'modalidade'; }).map(function (i) {
    const m = (l.itens || {})[i.chave];
    return m && m.situacao === 'feito' ? m.incluido_em || m.em : '';
  }).filter(Boolean).sort();
  const ultima = datas.length ? datas[datas.length - 1] : ctx.hoje;
  const naoAntes = ultima < l.desde ? l.desde : ultima;
  return naoAntes > ctx.hoje ? ctx.hoje : naoAntes;
}

/**
 * F05 (decidido em 02/12/2026): com todos os itens obrigatórios atendidos, a etapa conclui sozinha e o processo vai para
 * a seguinte; se ela também estiver completa, segue de novo. Para quando falta algo ou o caminho está "A definir".
 * Não vale para suspensas, canceladas ou Status 0. Concluir não inicia nem encerra prazos. Devolve { linha, automaticas }.
 */
function avancarSozinha(ctx, l) {
  const automaticas = [];
  const n = numeroStatusLinha(acharLinhaPor(ctx, 'fichas', l.contratacao));
  if (n < 1 || n > 4) return { linha: l, automaticas: automaticas };
  let atual = l;
  while (atual.etapa !== ETAPA_CONCLUIDA && !problemaParaConcluir(atual)) {
    const para = proximaEtapaLinha(atual.caminho, atual.etapa);
    const r = mudarEtapaLinha(ctx, atual, para, 'conclusao', dataDeConclusaoLinha(ctx, atual), {}, { de: atual.desde, motivo: MOTIVO_AUTOMATICA });
    automaticas.push({ de: atual.etapa, para: para });
    atual = r.linha;
  }
  return { linha: atual, automaticas: automaticas };
}

/* ---------------- CheckList da DAPC (checklist_nucleo.js) ---------------- */

const MOTIVO_CHECKLIST_LINHA = 'Pelo CheckList';

/**
 * Decidido em 03/12/2026: concluir o CheckList marca o item "Lista de verificação" (Planejamento) da linha 1, com a data
 * de hoje, e a etapa pode concluir sozinha (F05); reabrir desmarca, mas só se foi o CheckList que marcou. Não mexe em
 * item já marcado à mão ou pelo SEI, em processo suspenso, cancelado, sem processo ou concluído, nem antes do Planejamento.
 * Devolve { linha, automaticas } ou null se nada mudou.
 */
function marcarListaPeloChecklist(ctx, contratacao, ligar) {
  const l = acharLinhaPor(ctx, 'linhas', contratacao + '#1');
  if (!l || !CAMINHOS_LINHA[l.caminho]) return null;
  const n = numeroStatusLinha(acharLinhaPor(ctx, 'fichas', contratacao));
  if (n < 1 || n > 3) return null;
  let etapaDoItem = 0;
  CAMINHOS_LINHA[l.caminho].etapas.forEach(function (e) {
    if (e <= l.etapa && itensDaEtapa(l.caminho, e).some(function (i) { return i.chave === 'lista'; })) etapaDoItem = e;
  });
  if (!etapaDoItem) return null;
  const atual = (l.itens || {}).lista;
  if (ligar && atual) return null;
  if (!ligar && !(atual && atual.situacao === 'feito' && atual.motivo === MOTIVO_CHECKLIST_LINHA)) return null;
  const itens = copiaComLinha(l.itens || {}, {});
  if (ligar) itens.lista = { situacao: 'feito', em: ctx.hoje, por: ctx.usuario, motivo: MOTIVO_CHECKLIST_LINHA, documento: '', incluido_em: ctx.hoje };
  else delete itens.lista;
  const novo = copiaDaLinha(ctx, l, { itens: itens });
  ctx.banco.gravar('linhas', novo);
  registrarHistoricoLinha(ctx, l, 'item', {
    etapa_de: etapaDoItem, etapa_para: etapaDoItem, dia: ctx.hoje, item: 'lista', de: ligar ? '' : 'feito', para: ligar ? 'feito' : '',
    motivo: ligar ? 'CheckList concluído' : 'CheckList reaberto',
  });
  return ligar ? avancarSozinha(ctx, novo) : { linha: novo, automaticas: [] };
}

/* ---------------- Ações ---------------- */

const DO_HISTORICO_LINHA = ['hist_editar', 'hist_retirar', 'hist_anotar'];
// Não precisam de a demanda estar na linha (cada uma confere quem pede)
const SEM_LINHA = ['registrar', 'dados_dapc', 'equipe_incluir', 'equipe_retirar'].concat(DO_HISTORICO_LINHA);
// F10: papéis da equipe de planejamento. O Administrativo da CCA/DAPC continua na ficha; 10/12/2026: "administrativo"
// também na equipe, para pessoas de fora da CCA (ex.: demandas de engenharia, em que ninguém da equipe é da CCA).
const PAPEIS_EQUIPE = ['demandante', 'tecnico', 'requisitante', 'administrativo'];
const FUNCOES_EQUIPE = ['titular', 'suplente'];
const SO_COORDENACAO_LINHA = ['pular', 'caminho', 'corrigir_data', 'corrigir_etapa', 'acertar_status'];

/**
 * Ação "linha" { op, … }.
 * ctx: { banco: {listar, gravar}, coordena, areas, usuario (nome), agora, hoje, novoId(), reposicionar (fichas_nucleo) }.
 */
function executarLinha(ctx, req) {
  if (!Object.prototype.hasOwnProperty.call(OPERACOES_LINHA, String(req.op))) return erroLinha('Operação desconhecida.');
  if (!ctx.coordena && !ctx.areas.length) return erroLinha('Você não tem permissão para isso.', 403);
  // Estas não precisam da linha: cada uma confere quem pede
  if (SEM_LINHA.indexOf(req.op) !== -1) return OPERACOES_LINHA[req.op](ctx, req);
  if (SO_COORDENACAO_LINHA.indexOf(req.op) !== -1 && !ctx.coordena) return erroLinha('Só a Coordenação pode fazer isso.', 403);
  const l = acharLinhaPor(ctx, 'linhas', req.id);
  if (!l) return erroLinha('Processo não encontrado na linha de produção.');
  // Duas pessoas ao mesmo tempo: quem viu a etapa antiga não age sobre a nova
  if (Number(req.etapa) !== l.etapa) return erroLinha('A etapa deste processo mudou. Confira de novo antes de continuar.');
  const ficha = acharLinhaPor(ctx, 'fichas', l.contratacao);
  const n = numeroStatusLinha(ficha);
  if (n === 0 || n === 5 || n === 6) {
    return erroLinha('A demanda está ' + (n === 5 ? 'suspensa' : n === 6 ? 'cancelada' : 'sem processo') + '. A Coordenação precisa retomá-la antes.');
  }
  return OPERACOES_LINHA[req.op](ctx, req, l, ficha);
}

/* ---------------- Modalidade e preenchimento pelo SEI ---------------- */

function definirModalidade(ctx, l, caminho, modalidade, automatico) {
  const itens = copiaComLinha(l.itens || {}, {
    modalidade: { situacao: 'feito', em: ctx.hoje, por: ctx.usuario, motivo: modalidade, documento: '', incluido_em: '', automatico: automatico },
  });
  const novo = copiaDaLinha(ctx, l, { caminho: caminho, itens: itens });
  ctx.banco.gravar('linhas', novo);
  registrarHistoricoLinha(ctx, l, 'caminho', { etapa_de: l.etapa, etapa_para: l.etapa, dia: ctx.hoje, de: l.caminho, para: caminho, motivo: modalidade });
  return novo;
}

/** Desmarcar "Modalidade definida" volta o caminho para "A definir" (só enquanto está no Planejamento). */
function desmarcarModalidade(ctx, req, l) {
  if (req.situacao !== '') return erroLinha('Escolha a modalidade.');
  if (l.etapa !== 2 || l.caminho === 'a_definir') return erroLinha('Para mudar o caminho, a Coordenação usa Trocar caminho.');
  const itens = copiaComLinha(l.itens || {}, {});
  delete itens.modalidade;
  const novo = copiaDaLinha(ctx, l, { caminho: 'a_definir', itens: itens });
  ctx.banco.gravar('linhas', novo);
  registrarHistoricoLinha(ctx, l, 'caminho', { etapa_de: 2, etapa_para: 2, dia: ctx.hoje, de: l.caminho, para: 'a_definir' });
  return { ok: true, linha: novo };
}

/** Caminho sem dúvida: pela modalidade da ficha ou pelo tipo do processo com a minuta que o confirma; '' se houver dúvida. */
function caminhoSemDuvida(ctx, modalidade, leitura) {
  const tem = function (p) { return leitura.docs.some(function (d) { return d.pista === p && docSeguroSei(d); }); };
  const texto = textoLinha(modalidade) || leitura.tipo_processo;
  const possiveis = textoLinha(modalidade) ? caminhosCadastrados(ctx, texto) : texto ? caminhosDaModalidade(texto) : [];
  if (possiveis.length === 2 && possiveis.indexOf('direta') !== -1 && possiveis.indexOf('empenho') !== -1) return tem('minuta_contrato') ? 'direta' : '';
  if (possiveis.length !== 1) return '';
  if (textoLinha(modalidade)) return possiveis[0];
  // Só pelo tipo do processo: o pregão pode ser registro de preços; a minuta diz
  if (possiveis[0] === 'licitacao') return tem('minuta_ata') ? 'srp' : tem('minuta_contrato') ? 'licitacao' : '';
  return tem('minuta_edital') ? possiveis[0] : '';
}

/**
 * Preenche os itens que o SEI mostra sem dúvida, na etapa a que cada documento se refere, e a modalidade. Não conclui
 * etapas nem muda o Status. Vale a 1ª versão de cada documento. Não remarca o que uma pessoa desmarcou, nem usa
 * documento anterior à última volta de etapa. Devolve quantos itens preencheu.
 */
function preencherPeloSei(ctx, contratacao) {
  const n = numeroStatusLinha(acharLinhaPor(ctx, 'fichas', contratacao));
  const sei = acharLinhaPor(ctx, 'sei', contratacao);
  const leitura = acharLinhaPor(ctx, 'sei_leituras', contratacao);
  let l = acharLinhaPor(ctx, 'linhas', contratacao + '#1');
  if (!l || n < 1 || n > 4 || !sei || !leitura || leitura.link !== sei.link) return 0;
  const historico = ctx.banco.listar('linha_historico').filter(function (h) { return h.contratacao === contratacao && h.linha === 1; });
  let total = 0;

  const preencher = function () {
    const itens = copiaComLinha(l.itens || {}, {});
    const novos = [];
    CAMINHOS_LINHA[l.caminho].etapas.forEach(function (e) {
      const voltas = historico.filter(function (h) { return h.tipo === 'volta' && h.etapa_para <= e; });
      const depoisDe = voltas.length ? voltas[voltas.length - 1].data.slice(0, 10) : '';
      itensDaEtapa(l.caminho, e).forEach(function (i) {
        const regra = regraDoItemSei(i.chave, l.caminho);
        if (!regra || regra.duvida || itens[i.chave]) return;
        const eventos = historico.filter(function (h) { return h.tipo === 'item' && h.item === i.chave; });
        if (eventos.length && eventos[eventos.length - 1].para === '') return;
        const docs = docsDaRegraSei(leitura, regra, l.caminho).filter(function (d) {
          return docSeguroSei(d) && d.inclusao && d.inclusao > depoisDe && !mesmoDoOutroTr(itens, i.chave, d.numero);
        });
        if (!docs.length) return;
        const doc = docs.reduce(function (a, b) { return b.inclusao < a.inclusao ? b : a; });
        itens[i.chave] = { situacao: 'feito', em: ctx.hoje, por: ctx.usuario, motivo: '', documento: doc.numero, incluido_em: doc.inclusao, automatico: true };
        novos.push({ etapa: e, item: i.chave, doc: doc });
      });
    });
    if (!novos.length) return;
    l = copiaDaLinha(ctx, l, { itens: itens });
    ctx.banco.gravar('linhas', l);
    novos.forEach(function (x) {
      registrarHistoricoLinha(ctx, l, 'item', { etapa_de: x.etapa, etapa_para: x.etapa, dia: x.doc.inclusao, item: x.item, para: 'feito', motivo: 'SEI nº ' + x.doc.numero + ' (preenchido ao conferir no SEI)' });
    });
    total += novos.length;
  };

  preencher();
  if (l.caminho === 'a_definir' && l.itens.etp) {
    const desfeita = historico.filter(function (h) { return h.tipo === 'caminho'; }).pop();
    const modalidade = acharLinhaPor(ctx, 'fichas', contratacao).modalidade;
    const caminho = desfeita && desfeita.para === 'a_definir' ? '' : caminhoSemDuvida(ctx, modalidade, leitura);
    if (caminho) {
      l = definirModalidade(ctx, l, caminho, textoLinha(modalidade) || leitura.tipo_processo, true);
      total++;
      preencher();
    }
  }
  return total;
}

/** Documentos da leitura que servem ao item. Sem análise jurídica, o 1º TR é a minuta: não serve de TR final (semPrimeira). */
function docsDaRegraSei(leitura, regra, caminho) {
  const temJuridica = caminho === 'a_definir' || CAMINHOS_LINHA[caminho].etapas.indexOf(4) !== -1;
  const docs = leitura.docs.filter(function (d) {
    return regra.pistas.indexOf(d.pista) !== -1 && (!regra.quando || !temJuridica || d.depois === (regra.quando === 'depois'));
  });
  if (!regra.semPrimeira || temJuridica || !docs.length) return docs;
  const quando = function (d) { return d.inclusao || d.data; };
  const primeira = docs.reduce(function (a, b) { return quando(b) <= quando(a) ? b : a; });
  return docs.filter(function (d) { return d !== primeira; });
}

/**
 * Etapa sugerida pela leitura (igual a etapaSugerida, em app/src/dominio/pistas.ts): a mais adiantada com documento, ou a
 * seguinte se todos os itens dela já têm documento; nunca a conclusão. { etapa, dia } ou null.
 */
function etapaPelaLeitura(leitura, caminho) {
  const etapas = CAMINHOS_LINHA[caminho].etapas;
  for (let k = etapas.length - 1; k >= 0; k--) {
    const porItem = itensDaEtapa(caminho, etapas[k]).filter(function (i) { return !i.opcional; }).map(function (i) {
      const regra = regraDoItemSei(i.chave, caminho);
      return { chave: i.chave, docs: regra ? docsDaRegraSei(leitura, regra, caminho).filter(docSeguroSei) : [] };
    });
    const achados = porItem.reduce(function (lista, x) { return lista.concat(x.docs); }, []);
    if (!achados.length) continue;
    const completa = porItem.every(function (x) { return x.docs.length || x.chave === 'modalidade' || x.chave === 'analise'; });
    const dia = achados.reduce(function (maior, d) { const data = d.inclusao || d.data; return data > maior ? data : maior; }, '');
    return { etapa: completa && etapas[k] < 8 ? proximaEtapaLinha(caminho, etapas[k]) : etapas[k], dia: dia };
  }
  return null;
}

/**
 * Demanda em andamento ainda sem etapa: registra na etapa que a leitura mostra, como se a Coordenação o fizesse (decidido
 * em 29/11/2026). Só quando quem confere é a Coordenação. Devolve a etapa registrada, ou 0 (outra pessoa; fora do Status
 * 1 a 3; sem abertura; ou etapa que precisa de caminho, e ele tem dúvida).
 */
function registrarPeloSei(ctx, contratacao, leitura, abertura) {
  const ficha = acharLinhaPor(ctx, 'fichas', contratacao);
  const n = numeroStatusLinha(ficha);
  // 16/12/2026: com o número do processo na ficha, o processo já foi aberto — o Status 0 também entra na linha
  const aberto = n >= 1 || (n === 0 && !!String(ficha.processo_contratacao || '').trim());
  if (!ctx.coordena || !aberto || n > 3 || acharLinhaPor(ctx, 'linhas', contratacao + '#1')) return 0;
  const caminho = caminhoSemDuvida(ctx, ficha.modalidade, leitura);
  const sugerida = etapaPelaLeitura(leitura, caminho || 'licitacao') || { etapa: 1, dia: '' };
  // Na Abertura, a data é a da abertura do processo; nas demais, a do documento que levou à etapa
  const dia = sugerida.etapa === 1 ? abertura : sugerida.dia;
  if (!abertura || (sugerida.etapa > 2 && !caminho)) return 0;
  const r = executarLinha(ctx, {
    op: 'registrar', contratacao: contratacao, caminho: sugerida.etapa > 2 ? caminho : 'a_definir', etapa: sugerida.etapa,
    desde: problemaDataLinha(ctx, dia, '') ? ctx.hoje : dia,
  });
  if (!r.ok) return 0;
  const inicio = ctx.banco.listar('linha_historico').filter(function (h) { return h.contratacao === contratacao && h.tipo === 'inicio'; }).pop();
  ctx.banco.gravar('linha_historico', copiaDaLinha(ctx, inicio, { motivo: 'registrado ao conferir no SEI' }));
  return sugerida.etapa;
}

/**
 * Ao conferir no SEI: a abertura do processo entra no histórico (uma vez por processo), a demanda sem etapa é registrada
 * e os itens são preenchidos. Devolve { registrada: etapa ou 0, preenchidos }.
 */
function aplicarLeituraSei(ctx, contratacao, processo) {
  const leitura = acharLinhaPor(ctx, 'sei_leituras', contratacao);
  const geracao = leitura.docs.filter(function (d) { return d.pista === 'geracao' && d.data; })[0];
  const ja = ctx.banco.listar('linha_historico').some(function (h) { return h.contratacao === contratacao && h.tipo === 'abertura' && h.para === (processo || ''); });
  if (geracao && !ja) registrarHistoricoLinha(ctx, { contratacao: contratacao, linha: 1 }, 'abertura', { dia: geracao.data, para: processo });
  const registrada = registrarPeloSei(ctx, contratacao, leitura, geracao ? geracao.data : '');
  const preenchidos = preencherPeloSei(ctx, contratacao);
  const l = acharLinhaPor(ctx, 'linhas', contratacao + '#1');
  const automaticas = l ? avancarSozinha(ctx, l).automaticas : [];
  if (!registrada) return { registrada: 0, preenchidos: preenchidos, automaticas: automaticas };
  return { registrada: registrada, preenchidos: Object.keys(l.itens).length, automaticas: automaticas };
}

/* ---------------- Histórico: edição pela Coordenação (a versão anterior fica guardada) ---------------- */

const PASSAGENS_LINHA = ['inicio', 'reinicio', 'conclusao', 'volta', 'pulo', 'correcao_etapa', 'desfazer'];

function registroEditavel(ctx, id) {
  const h = acharLinhaPor(ctx, 'linha_historico', id);
  const retirado = ctx.banco.listar('linha_edicoes').some(function (e) { return e.historico === id && e.acao === 'retirada'; });
  return h && !retirado ? h : null;
}

/** A Coordenação altera qualquer registro; as demais pessoas, só as próprias observações (os nomes dos usuários não se repetem). */
function alteraRegistroLinha(ctx, h) {
  return ctx.coordena || (h.tipo === 'anotacao' && !!ctx.usuario && h.usuario === ctx.usuario);
}

function guardarEdicaoLinha(ctx, h, acao, dados) {
  ctx.banco.gravar('linha_edicoes', {
    id: ctx.novoId(), contratacao: h.contratacao, historico: h.id, acao: acao, data: ctx.agora, usuario: ctx.usuario, dia_antes: h.dia, motivo_antes: h.motivo,
    dia: dados.dia === undefined ? h.dia : dados.dia, motivo: dados.motivo === undefined ? h.motivo : dados.motivo, justificativa: dados.justificativa || '',
    criado_em: ctx.agora, atualizado_em: ctx.agora,
  });
}

/** Corrigir a data da última passagem (ou do item) corrige também a data na linha. A etapa não muda. */
function refletirEdicaoLinha(ctx, h, dia) {
  const l = acharLinhaPor(ctx, 'linhas', h.contratacao + '#' + h.linha);
  if (!l) return;
  const daLinha = ctx.banco.listar('linha_historico').filter(function (x) { return x.contratacao === h.contratacao && x.linha === h.linha; });
  if (h.tipo === 'item') {
    const ultimo = daLinha.filter(function (x) { return x.tipo === 'item' && x.item === h.item; }).pop();
    const marca = (l.itens || {})[h.item];
    if (!ultimo || ultimo.id !== h.id || !marca || h.para !== 'feito') return;
    const itens = copiaComLinha(l.itens, {});
    itens[h.item] = copiaComLinha(marca, { incluido_em: dia });
    ctx.banco.gravar('linhas', copiaDaLinha(ctx, l, { itens: itens }));
    return;
  }
  const ultima = daLinha.filter(function (x) { return PASSAGENS_LINHA.indexOf(x.tipo) !== -1 || (x.tipo === 'caminho' && x.etapa_de !== x.etapa_para); }).pop();
  if (ultima && ultima.id === h.id && l.etapa === h.etapa_para) ctx.banco.gravar('linhas', copiaDaLinha(ctx, l, { desde: dia }));
}

const OPERACOES_LINHA = {
  /** Corrige a data do fato e o texto de um registro. */
  hist_editar: function (ctx, req) {
    const h = registroEditavel(ctx, req.historico);
    if (!h) return erroLinha('Registro não encontrado no histórico.');
    if (!alteraRegistroLinha(ctx, h)) return erroLinha('Você só altera as suas próprias observações.', 403);
    const dia = textoLinha(req.dia);
    const motivo = textoLinha(req.motivo);
    if (dia || h.dia) {
      const problema = problemaDataLinha(ctx, dia, '');
      if (problema) return erroLinha(problema);
    }
    if (motivo.length > MAX_MOTIVO_LINHA) return erroLinha('Texto longo demais (até ' + MAX_MOTIVO_LINHA + ' letras).');
    if (h.tipo === 'anotacao' && motivo.length < 3) return erroLinha('Escreva a observação.');
    if (dia === h.dia && motivo === h.motivo) return { ok: true };
    guardarEdicaoLinha(ctx, h, 'edicao', { dia: dia, motivo: motivo });
    ctx.banco.gravar('linha_historico', copiaDaLinha(ctx, h, { dia: dia, motivo: motivo }));
    if (dia !== h.dia) refletirEdicaoLinha(ctx, h, dia);
    return { ok: true };
  },

  /** Retira um registro lançado por engano: sai da lista, mas continua guardado. A etapa e os itens não mudam. */
  hist_retirar: function (ctx, req) {
    const h = registroEditavel(ctx, req.historico);
    if (!h) return erroLinha('Registro não encontrado no histórico.');
    if (!alteraRegistroLinha(ctx, h)) return erroLinha('Você só retira as suas próprias observações.', 403);
    const motivo = textoLinha(req.motivo);
    const problema = problemaMotivoLinha(motivo);
    if (problema) return erroLinha(problema);
    guardarEdicaoLinha(ctx, h, 'retirada', { justificativa: motivo });
    return { ok: true };
  },

  /** Observação com data (ex.: fato passado de um processo antigo), de qualquer área. Não precisa estar na linha. */
  hist_anotar: function (ctx, req) {
    const c = acharLinhaPor(ctx, 'contratacoes', req.contratacao);
    if (!c) return erroLinha('Demanda não encontrada.');
    const problema = problemaDataLinha(ctx, req.dia, '');
    if (problema) return erroLinha(problema);
    const texto = textoLinha(req.motivo);
    if (texto.length < 3 || texto.length > MAX_MOTIVO_LINHA) return erroLinha('Escreva a observação (até ' + MAX_MOTIVO_LINHA + ' letras).');
    registrarHistoricoLinha(ctx, { contratacao: c.id, linha: 1 }, 'anotacao', { dia: req.dia, motivo: texto });
    return { ok: true };
  },

  /** Bloco "Dados da DAPC": síntese do objeto (aba DAPC), suplente e valor de pesquisa (ficha). Só o que vier no pedido. */
  dados_dapc: function (ctx, req) {
    if (!atuaNaLinha(ctx, ['DAPC'])) return erroLinha('Quem altera estes dados é a DAPC ou a Coordenação.', 403);
    const ficha = acharLinhaPor(ctx, 'fichas', req.contratacao);
    if (!ficha) return erroLinha('Demanda não encontrada.');
    if (numeroStatusLinha(ficha) === 6) return erroLinha('Demanda cancelada.');
    const mudancas = {};
    if (req.suplente !== undefined) {
      const suplente = textoLinha(req.suplente);
      const lista = acharLinhaPor(ctx, 'opcoes', 'integrantes');
      if (suplente && suplente !== ficha.integrante_suplente && (!lista || lista.valores.indexOf(suplente) === -1)) return erroLinha('Escolha o suplente na lista.');
      if (suplente && suplente === ficha.integrante_titular) return erroLinha('O suplente precisa ser diferente do titular.');
      mudancas.integrante_suplente = suplente;
    }
    if (req.valor_pesquisa !== undefined) {
      const valor = req.valor_pesquisa;
      if (typeof valor !== 'number' || !isFinite(valor) || valor < 0 || valor > 1e12) return erroLinha('Valor de pesquisa inválido.');
      mudancas.valor_pesquisa = Math.round(valor * 100) / 100;
    }
    const sintese = req.sintese === undefined ? null : textoLinha(req.sintese).replace(/\s+/g, ' ');
    if (sintese !== null && sintese.length > MAX_SINTESE) return erroLinha('Síntese longa demais (até ' + MAX_SINTESE + ' letras).');
    if (Object.keys(mudancas).some(function (k) { return mudancas[k] !== ficha[k]; })) {
      mudancas.atualizado_em = ctx.agora;
      ctx.banco.gravar('fichas', copiaComLinha(ficha, mudancas));
    }
    const antes = acharLinhaPor(ctx, 'dapc', ficha.id);
    if (sintese !== null && sintese !== (antes ? antes.sintese : '')) {
      ctx.banco.gravar('dapc', { id: ficha.id, ano: ficha.ano, sintese: sintese, usuario: ctx.usuario, criado_em: antes ? antes.criado_em : ctx.agora, atualizado_em: ctx.agora });
    }
    return { ok: true };
  },

  /** F10: inclui uma pessoa na equipe de planejamento da demanda. Coordenação ou DAPC. A pessoa vem da lista "pessoas". */
  equipe_incluir: function (ctx, req) {
    if (!atuaNaLinha(ctx, ['DAPC'])) return erroLinha('Quem monta a equipe é a Coordenação ou a DAPC.', 403);
    const c = acharLinhaPor(ctx, 'contratacoes', req.contratacao);
    if (!c) return erroLinha('Demanda não encontrada.');
    if (PAPEIS_EQUIPE.indexOf(String(req.papel)) === -1) return erroLinha('Escolha o papel (Demandante, Técnico, Requisitante ou Administrativo).');
    if (FUNCOES_EQUIPE.indexOf(String(req.funcao)) === -1) return erroLinha('Escolha titular ou suplente.');
    const pessoa = textoLinha(req.pessoa);
    const lista = acharLinhaPor(ctx, 'opcoes', 'pessoas');
    if (!pessoa || !lista || lista.valores.indexOf(pessoa) === -1) return erroLinha('Escolha a pessoa na lista.');
    const ja = ctx.banco.listar('equipes').some(function (e) {
      return e.contratacao === c.id && e.papel === req.papel && e.pessoa === pessoa && e.situacao !== 'retirado';
    });
    if (ja) return erroLinha('Esta pessoa já está neste papel.');
    const novo = {
      id: ctx.novoId(), contratacao: c.id, papel: req.papel, funcao: req.funcao, pessoa: pessoa, situacao: 'ativo',
      usuario: ctx.usuario, criado_em: ctx.agora, atualizado_em: ctx.agora,
    };
    ctx.banco.gravar('equipes', novo);
    return { ok: true, equipe: novo };
  },

  /** F10: tira uma pessoa da equipe (o registro fica guardado, como "retirado"). Coordenação ou DAPC. */
  equipe_retirar: function (ctx, req) {
    if (!atuaNaLinha(ctx, ['DAPC'])) return erroLinha('Quem monta a equipe é a Coordenação ou a DAPC.', 403);
    const e = acharLinhaPor(ctx, 'equipes', req.equipe);
    if (!e || e.situacao === 'retirado') return erroLinha('Integrante não encontrado na equipe.');
    const novo = copiaComLinha(e, { situacao: 'retirado', usuario: ctx.usuario, atualizado_em: ctx.agora });
    ctx.banco.gravar('equipes', novo);
    return { ok: true, equipe: novo };
  },

  /** Coloca a demanda na linha (Iniciar Abertura, ou a etapa em que um processo em andamento está). Só a Coordenação. */
  registrar: function (ctx, req) {
    if (!ctx.coordena) return erroLinha('Só a Coordenação coloca a demanda na linha de produção.', 403);
    const c = acharLinhaPor(ctx, 'contratacoes', req.contratacao);
    if (!c) return erroLinha('Demanda não encontrada.');
    const linha = req.linha === undefined ? 1 : Number(req.linha);
    if (!(linha >= 1 && linha <= 99 && Math.floor(linha) === linha)) return erroLinha('Linha inválida.');
    if (!Object.prototype.hasOwnProperty.call(CAMINHOS_LINHA, String(req.caminho))) return erroLinha('Escolha o caminho.');
    if (req.caminho !== 'a_definir' && !CAMINHOS_LINHA[req.caminho].ativo) return erroLinha('Este caminho está desativado.');
    const etapa = Number(req.etapa);
    if (CAMINHOS_LINHA[req.caminho].etapas.indexOf(etapa) === -1) return erroLinha('Escolha uma etapa do caminho.');
    const problema = problemaDataLinha(ctx, req.desde, '');
    if (problema) return erroLinha(problema);
    const n = numeroStatusLinha(acharLinhaPor(ctx, 'fichas', c.id));
    if (n >= 4) return erroLinha('A demanda está ' + (n === 4 ? 'concluída' : n === 5 ? 'suspensa' : 'cancelada') + '. Mude o Status em Demandas antes.');
    const id = c.id + '#' + linha;
    const antes = acharLinhaPor(ctx, 'linhas', id);
    // Já na linha: só recomeça se voltou ao Status 0 (processo devolvido, 5.3)
    if (antes && n !== 0) return erroLinha('Esta demanda já está na linha de produção.');
    const novo = {
      id: id, contratacao: c.id, ano: c.ano, linha: linha, caminho: req.caminho, etapa: etapa, desde: req.desde, itens: {},
      aguardando_limite: false, criado_em: antes ? antes.criado_em : ctx.agora, atualizado_em: ctx.agora,
    };
    ctx.banco.gravar('linhas', novo);
    registrarHistoricoLinha(ctx, novo, antes ? 'reinicio' : 'inicio', {
      etapa_de: antes ? antes.etapa : 0, etapa_para: etapa, dia: req.desde, de: antes ? antes.caminho : '', para: req.caminho,
    });
    aplicarStatusDaLinha(ctx, novo);
    if (linha === 1) preencherPeloSei(ctx, c.id);
    const avanco = avancarSozinha(ctx, acharLinhaPor(ctx, 'linhas', id));
    return { ok: true, linha: avanco.linha, automaticas: avanco.automaticas };
  },

  /** Define a modalidade (e, com ela, o caminho), depois do ETP. CCA, DAPC ou Coordenação. Grava também na ficha. */
  modalidade: function (ctx, req, l, ficha) {
    if (!atuaNaLinha(ctx, ['CCA', 'DAPC'])) return erroLinha('A modalidade é definida pela CCA ou pela DAPC.', 403);
    if (l.caminho !== 'a_definir') return erroLinha('A modalidade já foi definida. Para mudar, a Coordenação usa Trocar caminho.');
    if (!(l.itens || {}).etp) return erroLinha('A modalidade é definida depois do ETP. Marque o ETP antes.');
    const modalidade = textoLinha(req.modalidade);
    if (modalidade.length < 3 || modalidade.length > 80) return erroLinha('Escolha a modalidade.');
    if (caminhosCadastrados(ctx, modalidade).indexOf(String(req.caminho)) === -1) return erroLinha('Escolha o caminho desta modalidade.');
    const novo = definirModalidade(ctx, l, req.caminho, modalidade, false);
    if (l.linha === 1 && ficha.modalidade !== modalidade) {
      ctx.banco.gravar('fichas', copiaComLinha(ficha, { modalidade: modalidade, atualizado_em: ctx.agora }));
    }
    if (l.linha === 1) preencherPeloSei(ctx, l.contratacao);
    const avanco = avancarSozinha(ctx, acharLinhaPor(ctx, 'linhas', novo.id));
    return { ok: true, linha: avanco.linha, automaticas: avanco.automaticas };
  },

  /** Marca um item da etapa atual ou de uma já passada: 'feito', 'na' (não se aplica, com motivo) ou '' (desmarca). */
  marcar: function (ctx, req, l, ficha) {
    let item = null;
    let etapaDoItem = 0;
    CAMINHOS_LINHA[l.caminho].etapas.forEach(function (e) {
      if (e > l.etapa) return;
      const achado = itensDaEtapa(l.caminho, e).filter(function (i) { return i.chave === req.item; })[0];
      if (achado) { item = achado; etapaDoItem = e; }
    });
    if (!item) return erroLinha('Este item não é da etapa atual nem de uma anterior.');
    // A conferência da área vem antes de tudo, inclusive de desmarcar a modalidade (achado A da revisão de 07/12/2026)
    if (!podeMarcarItem(ctx, item)) return erroLinha('Este item é de ' + item.areas.concat(item.tambem || []).join('/') + '.', 403);
    if (item.chave === 'modalidade') return desmarcarModalidade(ctx, req, l);
    if (['feito', 'na', ''].indexOf(req.situacao) === -1) return erroLinha('Marcação desconhecida.');
    const motivo = req.situacao === 'na' ? textoLinha(req.motivo) : '';
    if (req.situacao === 'na') {
      if (item.essencial) return erroLinha('Sem este item a etapa não termina. Se for o caso, a Coordenação pode pular a etapa.');
      const problema = item.dispensavel && motivo.length <= MAX_MOTIVO_LINHA ? '' : problemaMotivoLinha(motivo);
      if (problema) return erroLinha(problema);
    }
    if (item.chave === 'valor' && req.situacao === 'feito' && !(ficha && ficha.valor_homologado > 0)) {
      return erroLinha('Lance antes o valor homologado na ficha da demanda.');
    }
    const itens = copiaComLinha(l.itens || {}, {});
    const antes = itens[item.chave] ? itens[item.chave].situacao : '';
    // Documento do SEI (opcional): só um que o servidor leu na lista do processo ("Conferir no SEI")
    const documento = req.situacao === 'feito' ? textoLinha(req.documento) : '';
    const lido = documento ? documentoLido(ctx, l.contratacao, documento) : null;
    if (documento && !lido) return erroLinha('Este documento não está na última leitura do SEI. Confira de novo no SEI.');
    if (lido && lido.inclusao === undefined) return erroLinha('Esta leitura é antiga e não traz a data de inclusão. Toque em "Conferir de novo no SEI".');
    if (mesmoDoOutroTr(itens, item.chave, documento)) return erroLinha('A minuta e o TR final são documentos diferentes: este número já está no outro.');
    // Sem documento do SEI, vale a data informada (a do documento); com ele, a de inclusão
    const data = req.situacao && !lido ? textoLinha(req.data) : '';
    if (data) {
      const problema = problemaDataLinha(ctx, data, '');
      if (problema) return erroLinha(problema);
    }
    const dia = lido ? lido.inclusao : data;
    if (req.situacao) itens[item.chave] = { situacao: req.situacao, em: ctx.hoje, por: ctx.usuario, motivo: motivo, documento: documento, incluido_em: dia };
    else delete itens[item.chave];
    const novo = copiaDaLinha(ctx, l, { itens: itens });
    ctx.banco.gravar('linhas', novo);
    registrarHistoricoLinha(ctx, l, 'item', { etapa_de: etapaDoItem, etapa_para: etapaDoItem, dia: dia || ctx.hoje, item: item.chave, de: antes, para: req.situacao, motivo: motivo || (lido ? 'SEI nº ' + documento : '') });
    const avanco = req.situacao ? avancarSozinha(ctx, novo) : { linha: novo, automaticas: [] };
    return { ok: true, linha: avanco.linha, automaticas: avanco.automaticas };
  },

  /** Conclui a etapa atual: todos os itens marcados, e ao menos um feito (tudo "não se aplica" = pular). */
  concluir: function (ctx, req, l) {
    if (l.etapa === ETAPA_CONCLUIDA) return erroLinha('O processo já está concluído.');
    const def = ETAPAS_LINHA[l.etapa];
    if (!atuaNaLinha(ctx, def.areas)) return erroLinha('Quem conclui esta etapa é ' + def.areas.join('/') + ' ou a Coordenação.', 403);
    const falta = problemaParaConcluir(l);
    if (falta) return erroLinha(falta);
    const problema = problemaDataLinha(ctx, req.data, l.desde);
    if (problema) return erroLinha(problema);
    return mudarEtapaLinha(ctx, l, proximaEtapaLinha(l.caminho, l.etapa), 'conclusao', req.data, {}, { de: l.desde });
  },

  /**
   * Botão "Desfazer" do aviso, logo depois de uma conclusão automática (F05, 02/12/2026): volta a etapa (e as seguintes,
   * se concluíram em sequência) e desmarca o item que a completou. Só quem marcou, em até 10 minutos, sem motivo.
   */
  desfazer: function (ctx, req, l) {
    const historico = ctx.banco.listar('linha_historico').filter(function (h) { return h.contratacao === l.contratacao && h.linha === l.linha; });
    const conclusoes = [];
    let k = historico.length - 1;
    while (k >= 0 && historico[k].tipo === 'conclusao' && historico[k].motivo === MOTIVO_AUTOMATICA) conclusoes.unshift(historico[k--]);
    const marcacao = k >= 0 ? historico[k] : null;
    const recente = function (h) { return h.usuario === ctx.usuario && new Date(ctx.agora).getTime() - new Date(h.data).getTime() <= MAX_DESFAZER_MS; };
    if (!conclusoes.length || !marcacao || marcacao.tipo !== 'item' || marcacao.item !== req.item || !conclusoes.concat([marcacao]).every(recente)) {
      return erroLinha('Não dá mais para desfazer. Se for preciso, use Voltar etapa.');
    }
    const primeira = conclusoes[0];
    const itens = copiaComLinha(l.itens || {}, {});
    if (!marcacao.de) delete itens[marcacao.item];
    const r = mudarEtapaLinha(ctx, l, primeira.etapa_de, 'desfazer', primeira.de || l.desde, { itens: itens }, { item: marcacao.item, motivo: 'Desfeito logo depois da conclusão automática' });
    registrarHistoricoLinha(ctx, r.linha, 'item', { etapa_de: primeira.etapa_de, etapa_para: primeira.etapa_de, dia: ctx.hoje, item: marcacao.item, de: marcacao.para, para: marcacao.de, motivo: 'Desfeito' });
    return r;
  },

  /** Volta para uma etapa anterior do caminho, com motivo; as marcações dela em diante são refeitas. */
  voltar: function (ctx, req, l) {
    if (!atuaNaLinha(ctx, ETAPAS_LINHA[l.etapa].areas)) return erroLinha('Quem volta a etapa é a área que está com o processo ou a Coordenação.', 403);
    const para = Number(req.para);
    if (CAMINHOS_LINHA[l.caminho].etapas.indexOf(para) === -1 || para >= l.etapa) return erroLinha('Escolha uma etapa anterior do caminho.');
    const motivo = textoLinha(req.motivo);
    const problema = problemaMotivoLinha(motivo);
    if (problema) return erroLinha(problema);
    const refazer = {};
    for (let e = para; e < ETAPA_CONCLUIDA; e++) {
      Object.keys(CAMINHOS_LINHA).forEach(function (c) { itensDaEtapa(c, e).forEach(function (i) { refazer[i.chave] = true; }); });
    }
    // O mesmo item pode ser de outra etapa em outro caminho (TR final): fica o que, neste caminho, é de antes
    CAMINHOS_LINHA[l.caminho].etapas.forEach(function (e) {
      if (e < para) itensDaEtapa(l.caminho, e).forEach(function (i) { delete refazer[i.chave]; });
    });
    const itens = {};
    Object.keys(l.itens || {}).forEach(function (k) { if (!refazer[k]) itens[k] = l.itens[k]; });
    return mudarEtapaLinha(ctx, l, para, 'volta', ctx.hoje, { itens: itens }, { motivo: motivo });
  },

  /** Passa adiante sem a lista completa (só a Coordenação). A Formalização não se pula: só conclui com contrato, ata ou extrato. */
  pular: function (ctx, req, l) {
    if (l.caminho === 'a_definir' && l.etapa >= 2) return erroLinha('Defina a modalidade antes de pular o Planejamento.');
    if (l.etapa >= 8) return erroLinha('A Formalização não pode ser pulada: a conclusão exige contrato, ata ou extrato publicado.');
    const motivo = textoLinha(req.motivo);
    const problema = problemaMotivoLinha(motivo);
    if (problema) return erroLinha(problema);
    return mudarEtapaLinha(ctx, l, proximaEtapaLinha(l.caminho, l.etapa), 'pulo', ctx.hoje, {}, { motivo: motivo });
  },

  /** Troca o caminho (ex.: 40/2026, pregão → inexigibilidade). Se a etapa atual não existe no novo, vai para a seguinte dele. */
  caminho: function (ctx, req, l) {
    if (l.etapa === ETAPA_CONCLUIDA) return erroLinha('O processo já está concluído.');
    if (!Object.prototype.hasOwnProperty.call(CAMINHOS_LINHA, String(req.caminho))) return erroLinha('Escolha o caminho.');
    if (req.caminho === 'a_definir') return erroLinha('Escolha o caminho.');
    if (!CAMINHOS_LINHA[req.caminho].ativo) return erroLinha('Este caminho está desativado.');
    if (req.caminho === l.caminho) return erroLinha('O processo já está neste caminho.');
    const motivo = textoLinha(req.motivo);
    const problema = problemaMotivoLinha(motivo);
    if (problema) return erroLinha(problema);
    const fica = CAMINHOS_LINHA[req.caminho].etapas.indexOf(l.etapa) !== -1;
    const para = fica ? l.etapa : proximaEtapaLinha(req.caminho, l.etapa);
    const mudancas = { caminho: req.caminho, aguardando_limite: fica && l.aguardando_limite };
    return mudarEtapaLinha(ctx, l, para, 'caminho', fica ? l.desde : ctx.hoje, mudancas, { de: l.caminho, para: req.caminho, motivo: motivo });
  },

  /** Empenho: "aguardando limite orçamentário" é só um aviso; o processo continua na etapa. */
  limite: function (ctx, req, l) {
    if (l.etapa !== 7) return erroLinha('Só no Empenho.');
    if (!atuaNaLinha(ctx, ETAPAS_LINHA[7].areas)) return erroLinha('Quem registra o Empenho é a DCCA ou a Coordenação.', 403);
    const ligado = req.ligado === true;
    if (ligado === l.aguardando_limite) return { ok: true, linha: l };
    const novo = copiaDaLinha(ctx, l, { aguardando_limite: ligado });
    ctx.banco.gravar('linhas', novo);
    registrarHistoricoLinha(ctx, l, 'limite', { etapa_de: 7, etapa_para: 7, para: ligado ? 'sim' : 'nao' });
    return { ok: true, linha: novo };
  },

  /** Etapa registrada errada (por pessoa ou pelo SEI): corrige etapa e data, mantendo os itens. Não é voltar etapa. */
  corrigir_etapa: function (ctx, req, l) {
    const para = Number(req.para);
    if (CAMINHOS_LINHA[l.caminho].etapas.indexOf(para) === -1 || para === l.etapa) return erroLinha('Escolha outra etapa do caminho.');
    const problema = problemaDataLinha(ctx, req.desde, '');
    if (problema) return erroLinha(problema);
    return mudarEtapaLinha(ctx, l, para, 'correcao_etapa', req.desde, {}, {});
  },

  /** Corrige a data de entrada na etapa atual. */
  corrigir_data: function (ctx, req, l) {
    const problema = problemaDataLinha(ctx, req.desde, '');
    if (problema) return erroLinha(problema);
    if (req.desde === l.desde) return { ok: true, linha: l };
    const novo = copiaDaLinha(ctx, l, { desde: req.desde });
    ctx.banco.gravar('linhas', novo);
    registrarHistoricoLinha(ctx, l, 'correcao_data', { etapa_de: l.etapa, etapa_para: l.etapa, de: l.desde, para: req.desde });
    return { ok: true, linha: novo };
  },

  /** A cópia do PCA trouxe outro Status: volta a ser o da etapa. */
  acertar_status: function (ctx, req, l, ficha) {
    const certo = ETAPAS_LINHA[l.etapa].status;
    if (l.linha === 1 && ficha.status !== certo) {
      registrarHistoricoLinha(ctx, l, 'status', { etapa_de: l.etapa, etapa_para: l.etapa, de: ficha.status, para: certo });
      aplicarStatusDaLinha(ctx, l);
    }
    return { ok: true, linha: l };
  },
};

if (typeof module !== 'undefined') {
  module.exports = {
    ETAPAS_LINHA: ETAPAS_LINHA,
    CAMINHOS_LINHA: CAMINHOS_LINHA,
    itensDaEtapa: itensDaEtapa,
    ajustarStatusDaFicha: ajustarStatusDaFicha,
    caminhosDaModalidade: caminhosDaModalidade,
    regraDoItemSei: regraDoItemSei,
    aplicarLeituraSei: aplicarLeituraSei,
    etapaPelaLeitura: etapaPelaLeitura,
    executarLinha: executarLinha,
    marcarListaPeloChecklist: marcarListaPeloChecklist,
    ITENS_LINHA: ITENS_LINHA,
    ITENS_PADRAO_LINHA: ITENS_PADRAO_LINHA,
    PISTAS_LINHA: PISTAS_LINHA,
    aplicarCatalogoLinha: aplicarCatalogoLinha,
    caminhosAtivosLinha: caminhosAtivosLinha,
    salvarItemLinha: salvarItemLinha,
    salvarCaminhoLinha: salvarCaminhoLinha,
    ajustarLinhasAoCaminho: ajustarLinhasAoCaminho,
  };
}
