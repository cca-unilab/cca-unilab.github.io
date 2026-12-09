// Regras do Módulo 1 (Plano de Contratações a partir do PNCP) — JavaScript puro, sem APIs do Google.
// Roda no Apps Script e também nos testes do app (Node), como o nucleo.js.
//
// COMPATIBILIDADE com o sistema PCA atual (ver ESPECIFICACAO.md, seção 5A):
//   - mesmo PGC curto ("29/2026"), mesma conversão de categorias, categoria e previsão do 1º item;
//   - ponte SÓ DE LEITURA com a planilha do PCA (Status, UD, Integrante, Processo, Modalidade, ID).

const MAPA_CATEGORIA_PNCP = {
  'Material': 'Aquisição',
  'Serviço': 'Serviços',
  'Soluções de TIC': 'TIC',
  'Obras e Serviços de Engenharia': 'Engenharia',
};

/** "158565-4/2026" → "04/2026" (mesma regra de removerPrefixoUasg, no sistema PCA). */
function pgcCurto(codigo) {
  const partes = String(codigo).split('-');
  const semPrefixo = partes.length > 1 ? partes.slice(1).join('-') : String(codigo);
  const pedacos = semPrefixo.split('/');
  if (!pedacos[0] || !pedacos[1]) return semPrefixo;
  let numero = pedacos[0];
  while (numero.length < 2) numero = '0' + numero;
  return numero + '/' + pedacos[1];
}

function arredondar(valor) {
  return Math.round(Number(valor || 0) * 100) / 100;
}

/**
 * Itens crus do PNCP (de um ou mais anos) → contratações agrupadas + itens normalizados.
 * Ignora itens sem contratação vinculada e itens de outra UASG.
 */
function agruparItensPncp(itensCrus, uasg) {
  const contratacoes = {};
  const itens = [];
  (itensCrus || []).forEach(function (it) {
    if (uasg && String(it.codigoUnidade) !== String(uasg)) return;
    const codigo = it.grupoContratacaoCodigo;
    if (!codigo) return;
    const ano = Number(it.anoPca);
    if (!contratacoes[codigo]) {
      contratacoes[codigo] = {
        id: codigo,
        pgc: pgcCurto(codigo),
        ano: ano,
        objeto: it.grupoContratacaoNome || '',
        categoria: MAPA_CATEGORIA_PNCP[it.categoriaItemPcaNome] || '',
        valor_estimado: 0,
        previsao_inicio: it.dataDesejada || null,
        qtd_itens: 0,
      };
    }
    const c = contratacoes[codigo];
    c.valor_estimado = arredondar(c.valor_estimado + Number(it.valorTotal || 0));
    c.qtd_itens++;
    itens.push({
      id: ano + '-' + it.numeroItem,
      contratacao: codigo,
      ano: ano,
      numero_item: Number(it.numeroItem),
      descricao: it.descricao || it.pdmDescricao || it.classificacaoSuperiorNome || '',
      classificacao: it.classificacaoSuperiorNome || '',
      categoria_pncp: it.categoriaItemPcaNome || '',
      quantidade: Number(it.quantidade || 0),
      valor_unitario: arredondar(it.valorUnitario),
      valor_total: arredondar(it.valorTotal),
      data_desejada: it.dataDesejada || null,
    });
  });
  return { contratacoes: contratacoes, itens: itens };
}

/**
 * Abas do PCA atual ([{ cabecalho: [...], linhas: [[...]] }]) → mapa PGC → dados da CCA.
 * Colunas localizadas pelo NOME (regra do sistema atual). A primeira ocorrência do PGC vale para o PGC; cada linha fica também
 * pela ID dela ('id:<ID>') e na lista do PGC ('linhas:<PGC>'), para as várias demandas no mesmo PGC (partes_nucleo.js).
 */
function indexarPca(abas) {
  const mapa = {};
  (abas || []).forEach(function (aba) {
    const cab = (aba.cabecalho || []).map(function (n) { return String(n).trim(); });
    const col = function (nome) { return cab.indexOf(nome); };
    const iPgc = col('PGC');
    if (iPgc === -1) return;
    const pegar = function (linha, nome) {
      const i = col(nome);
      return i === -1 ? '' : String(linha[i] === null || linha[i] === undefined ? '' : linha[i]).trim();
    };
    const indexar = typeof indexarLinhaPca === 'function' ? indexarLinhaPca : require('./partes_nucleo.js').indexarLinhaPca;
    (aba.linhas || []).forEach(function (linha) {
      const pgc = String(linha[iPgc] || '').trim();
      if (!pgc) return;
      const id = pegar(linha, 'ID');
      if (mapa['id:' + id]) return;
      indexar(mapa, pgc, id, {
        pca_status: pegar(linha, 'Status'),
        pca_ud: pegar(linha, 'UD Centralizadora'),
        pca_integrante: pegar(linha, 'Integrante administrativo do planejamento'),
        pca_processo: pegar(linha, 'Processo de Contratação'),
        pca_modalidade: pegar(linha, 'Modalidade'),
        pca_id: id,
        // Para criar a parte (várias demandas no mesmo PGC)
        objeto: pegar(linha, 'Objeto'),
        categoria: pegar(linha, 'Categoria'),
        valor_estimado: valorDoPca(pegar(linha, 'Valor estimado')),
      });
    });
  });
  return mapa;
}

/** "5.443.906,69" → 5443906.69 (0 se vazio). */
function valorDoPca(texto) {
  let t = String(texto || '').replace(/[R$\s]/g, '');
  if (!t) return 0;
  if (t.indexOf(',') !== -1) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return isNaN(n) ? 0 : Math.round(n * 100) / 100;
}

const CAMPOS_PCA = ['pca_status', 'pca_ud', 'pca_integrante', 'pca_processo', 'pca_modalidade', 'pca_id'];

/** Campos do PNCP comparados a cada sincronização (e o nome que aparece no histórico). */
const CAMPOS_COMPARADOS = [
  ['objeto', 'Objeto'],
  ['categoria', 'Categoria'],
  ['valor_estimado', 'Valor estimado'],
  ['previsao_inicio', 'Previsão de início'],
  ['qtd_itens', 'Quantidade de itens'],
];
const CAMPOS_ITEM = ['contratacao', 'descricao', 'classificacao', 'categoria_pncp', 'quantidade', 'valor_unitario', 'valor_total', 'data_desejada'];

function texto(v) {
  return v === null || v === undefined ? '' : String(v);
}

/**
 * Compara o que está na planilha com o que veio do PNCP (e do PCA) e devolve SÓ o que mudou.
 *   atual: { contratacoes: [registros], itens: [registros] }
 *   novo:  { anos: [anos consultados com sucesso], contratacoes: {codigo: dados}, itens: [dados],
 *            pca: {pgc: dados} ou null (ponte indisponível → mantém o que já havia) }
 * Regras: nada é apagado (retirada do PNCP = situacao "retirada"); o que a equipe preencher
 * em outras entidades nunca é tocado; contratações de anos não consultados ficam como estão.
 */
function mesclarPncp(atual, novo, agora, gerarId) {
  const anos = {};
  (novo.anos || []).forEach(function (a) { anos[Number(a)] = true; });
  const historico = [];
  const resumo = { novas: 0, alteradas: 0, retiradas: 0, voltaram: 0, status_pca: 0, itens_alterados: 0 };
  const registrar = function (contratacao, tipo, campo, de, para) {
    historico.push({
      id: gerarId(), contratacao: contratacao, data: agora, tipo: tipo,
      campo: campo || '', de: texto(de), para: texto(para), criado_em: agora, atualizado_em: agora,
    });
  };

  // ---- Contratações ----
  const porId = {};
  (atual.contratacoes || []).forEach(function (c) { porId[c.id] = c; });
  const partesNucleo = typeof partesDoPca === 'function' ? { partesDoPca: partesDoPca, somaDasPartes: somaDasPartes, linhaDoPca: linhaDoPca } : require('./partes_nucleo.js');
  // Várias demandas no mesmo PGC: o valor das partes sai do valor do PNCP da original
  const partes = partesNucleo.somaDasPartes(atual.contratacoes);
  const saidaContratacoes = [];
  const vistos = {};

  Object.keys(novo.contratacoes || {}).forEach(function (codigo) {
    vistos[codigo] = true;
    const n = JSON.parse(JSON.stringify(novo.contratacoes[codigo]));
    // Nunca negativo (decidido 09/12/2026): no sistema antigo as partes podem passar do valor do PNCP
    if (partes[codigo]) n.valor_estimado = Math.max(0, Math.round((Number(n.valor_estimado || 0) - partes[codigo]) * 100) / 100);
    const antigo = porId[codigo];
    let reg;
    if (!antigo) {
      reg = { id: codigo, situacao_pncp: 'no_plano', criado_em: agora };
      CAMPOS_PCA.forEach(function (c) { reg[c] = ''; });
      resumo.novas++;
      registrar(codigo, 'nova', '', '', n.objeto);
    } else {
      reg = JSON.parse(JSON.stringify(antigo));
      let mudou = false;
      CAMPOS_COMPARADOS.forEach(function (par) {
        if (texto(antigo[par[0]]) !== texto(n[par[0]])) {
          registrar(codigo, 'alterada', par[1], antigo[par[0]], n[par[0]]);
          mudou = true;
        }
      });
      if (mudou) resumo.alteradas++;
      if (antigo.situacao_pncp === 'retirada') {
        resumo.voltaram++;
        registrar(codigo, 'voltou', '', '', '');
      }
      reg.situacao_pncp = 'no_plano';
    }
    ['pgc', 'ano', 'objeto', 'categoria', 'valor_estimado', 'previsao_inicio', 'qtd_itens'].forEach(function (c) { reg[c] = n[c]; });
    reg._mudou = !antigo || JSON.stringify(semControle(antigo)) !== JSON.stringify(semControle(reg));
    saidaContratacoes.push(reg);
  });

  // Retiradas: estavam no plano de um ano consultado e não vieram mais
  const situacaoDe = {};
  saidaContratacoes.forEach(function (r) { situacaoDe[r.id] = r.situacao_pncp; });
  (atual.contratacoes || []).forEach(function (c) {
    if (vistos[c.id]) return;
    const reg = JSON.parse(JSON.stringify(c));
    // Parte (não vem do PNCP): segue a situação da original
    if (c.parte_de) {
      const s = situacaoDe[c.parte_de] || c.situacao_pncp;
      reg._mudou = s !== c.situacao_pncp;
      reg.situacao_pncp = s;
      saidaContratacoes.push(reg);
      return;
    }
    if (anos[Number(c.ano)] && c.situacao_pncp !== 'retirada') {
      reg.situacao_pncp = 'retirada';
      reg._mudou = true;
      resumo.retiradas++;
      registrar(c.id, 'retirada', '', '', '');
    } else {
      reg._mudou = false;
    }
    saidaContratacoes.push(reg);
  });

  // Ponte com o PCA atual (vale para todas as contratações, de qualquer ano)
  if (novo.pca) {
    saidaContratacoes.forEach(function (reg) {
      const p = partesNucleo.linhaDoPca(novo.pca, reg) || {};
      CAMPOS_PCA.forEach(function (campo) {
        const valor = p[campo] || '';
        if (texto(reg[campo]) === valor) return;
        if (campo === 'pca_status' && texto(reg[campo]) !== '') {
          registrar(reg.id, 'alterada', 'Status no PCA', reg[campo], valor);
          resumo.status_pca++;
        }
        reg[campo] = valor;
        reg._mudou = true;
      });
    });
  }

  // Várias demandas no mesmo PGC: cria as partes que o PCA antigo tem e o sistema ainda não
  if (novo.pca) {
    const novas = partesNucleo.partesDoPca(saidaContratacoes, novo.pca, agora);
    novas.originais.forEach(function (o) {
      const i = saidaContratacoes.findIndex(function (r) { return r.id === o.id; });
      o._mudou = true;
      saidaContratacoes[i] = o;
    });
    novas.partes.forEach(function (parte) {
      parte._mudou = true;
      saidaContratacoes.push(parte);
      resumo.novas++;
      registrar(parte.id, 'nova', '', '', parte.objeto + ' (mais uma demanda na ' + parte.pgc + ', vinda do PCA)');
    });
  }

  const contratacoes = saidaContratacoes
    .filter(function (r) { return r._mudou; })
    .map(function (r) { delete r._mudou; r.atualizado_em = agora; return r; });

  // ---- Itens ----
  const itensPorId = {};
  (atual.itens || []).forEach(function (i) { itensPorId[i.id] = i; });
  const itensVistos = {};
  const itens = [];
  (novo.itens || []).forEach(function (n) {
    itensVistos[n.id] = true;
    const antigo = itensPorId[n.id];
    const mudou = !antigo || antigo.situacao !== 'no_plano' || CAMPOS_ITEM.some(function (c) { return texto(antigo[c]) !== texto(n[c]); });
    if (!mudou) return;
    if (antigo) resumo.itens_alterados++;
    const reg = JSON.parse(JSON.stringify(n));
    reg.situacao = 'no_plano';
    reg.criado_em = antigo ? antigo.criado_em : agora;
    reg.atualizado_em = agora;
    itens.push(reg);
  });
  (atual.itens || []).forEach(function (i) {
    if (itensVistos[i.id] || !anos[Number(i.ano)] || i.situacao === 'retirado') return;
    const reg = JSON.parse(JSON.stringify(i));
    reg.situacao = 'retirado';
    reg.atualizado_em = agora;
    itens.push(reg);
  });

  return { contratacoes: contratacoes, itens: itens, historico: historico, resumo: resumo };
}

function semControle(reg) {
  const copia = {};
  Object.keys(reg).sort().forEach(function (k) {
    if (k !== '_mudou' && k !== 'atualizado_em' && k !== 'criado_em') copia[k] = texto(reg[k]);
  });
  return copia;
}

/** Resumo em português: "3 novas · 2 alteradas · 1 retirada" ou "Nenhuma mudança". */
function descreverResumo(r, cargaInicial) {
  if (cargaInicial) return 'Carga inicial: ' + r.novas + ' contratações';
  const partes = [];
  const plural = function (n, um, varios) { return n + ' ' + (n === 1 ? um : varios); };
  if (r.novas) partes.push(plural(r.novas, 'nova', 'novas'));
  if (r.alteradas) partes.push(plural(r.alteradas, 'alterada', 'alteradas'));
  if (r.retiradas) partes.push(plural(r.retiradas, 'retirada', 'retiradas'));
  if (r.voltaram) partes.push(plural(r.voltaram, 'voltou ao plano', 'voltaram ao plano'));
  if (r.status_pca) partes.push(plural(r.status_pca, 'mudança de status no PCA', 'mudanças de status no PCA'));
  return partes.length ? partes.join(' · ') : 'Nenhuma mudança';
}

if (typeof module !== 'undefined') {
  module.exports = {
    pgcCurto: pgcCurto,
    agruparItensPncp: agruparItensPncp,
    indexarPca: indexarPca,
    mesclarPncp: mesclarPncp,
    descreverResumo: descreverResumo,
  };
}
