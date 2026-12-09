// Várias demandas no mesmo PGC (decidido pelo usuário em 09/12/2026). JavaScript puro — roda no Apps Script e nos testes.
// Regras: ESPECIFICACAO.md, seção 5B, "Várias demandas no mesmo PGC".
//
// No PNCP existe UMA contratação por PGC, mas a CCA pode tocar várias demandas dentro dela (ex.: 52/2026 = Equipar
// Laboratório de Anatomia + Cadáver sintético + Mesa de Anatomia 3D), cada uma com o seu processo. Cada demanda a mais é
// uma "parte": uma contratação nossa (não vem do PNCP), com o mesmo PGC, código "158565-52/2026~2" e parte_de = o código
// da original. Tem objeto, categoria e valor estimado próprios e TODO o resto próprio (ficha, Linha, prazos, equipe,
// CheckList, DAPC, SEI, virada). O valor das partes SAI da original: a soma de todas = o valor do PNCP.

const SEPARADOR_PARTE = '~';
const CHAVE_ID_PCA = 'id:'; // mapa da ponte: 'id:<ID da linha do PCA>' → dados daquela linha
const CHAVE_LINHAS_PCA = 'linhas:'; // 'linhas:<PGC>' → [dados de cada linha do PGC, na ordem da planilha]

/** A linha do PCA antigo de uma contratação: pela ID da linha (as partes) ou, na original sem ID, a primeira do PGC. */
function linhaDoPca(mapa, c) {
  if (!mapa || !c) return null;
  if (c.pca_id && mapa[CHAVE_ID_PCA + c.pca_id]) return mapa[CHAVE_ID_PCA + c.pca_id];
  if (c.parte_de) return null;
  return mapa[c.pgc] || null;
}

/** Guarda a linha no mapa da ponte também pela ID e na lista do PGC (usado pelos dois índices do PCA). */
function indexarLinhaPca(mapa, pgc, id, dados) {
  if (!mapa[pgc]) mapa[pgc] = dados;
  if (!id) return;
  mapa[CHAVE_ID_PCA + id] = dados;
  (mapa[CHAVE_LINHAS_PCA + pgc] = mapa[CHAVE_LINHAS_PCA + pgc] || []).push(dados);
}

function arredondarParte(v) {
  return Math.round(Number(v || 0) * 100) / 100;
}

/** Próximo código de parte livre: "158565-52/2026~2", "~3"… */
function codigoNovaParte(contratacoes, original) {
  const usados = {};
  (contratacoes || []).forEach(function (c) { usados[c.id] = true; });
  let n = 2;
  while (usados[original + SEPARADOR_PARTE + n]) n++;
  return original + SEPARADOR_PARTE + n;
}

function novaParte(original, id, dados, agora) {
  return {
    id: id, pgc: original.pgc, ano: original.ano, objeto: String(dados.objeto || '').trim(), categoria: String(dados.categoria || '').trim(),
    valor_estimado: arredondarParte(dados.valor_estimado), previsao_inicio: null, qtd_itens: 0, situacao_pncp: original.situacao_pncp || 'no_plano',
    pca_status: dados.pca_status || '', pca_ud: dados.pca_ud || '', pca_integrante: dados.pca_integrante || '', pca_processo: dados.pca_processo || '',
    pca_modalidade: dados.pca_modalidade || '', pca_id: dados.pca_id || '', parte_de: original.id, criado_em: agora, atualizado_em: agora,
  };
}

/**
 * Na sincronização: cria as partes que faltam a partir do PCA antigo (PGC com mais de uma linha lá) e tira o valor delas da
 * original. contratacoes = todas, já com a ponte aplicada. Devolve { partes: [novas], originais: [originais com valor novo] }.
 */
function partesDoPca(contratacoes, mapa, agora) {
  const r = { partes: [], originais: [] };
  if (!mapa) return r;
  const todas = (contratacoes || []).slice();
  const ligadas = {};
  todas.forEach(function (c) { if (c.pca_id) ligadas[c.pca_id] = true; });
  todas.filter(function (c) { return !c.parte_de; }).forEach(function (original) {
    const linhas = mapa[CHAVE_LINHAS_PCA + original.pgc] || [];
    if (linhas.length < 2 || !original.pca_id) return;
    let valor = Number(original.valor_estimado || 0);
    linhas.forEach(function (l) {
      if (!l.pca_id || ligadas[l.pca_id]) return;
      const parte = novaParte(original, codigoNovaParte(todas, original.id), l, agora);
      todas.push(parte);
      ligadas[l.pca_id] = true;
      r.partes.push(parte);
      valor -= parte.valor_estimado;
    });
    if (Math.max(0, arredondarParte(valor)) !== arredondarParte(original.valor_estimado)) {
      const copia = JSON.parse(JSON.stringify(original));
      copia.valor_estimado = Math.max(0, arredondarParte(valor)); // nunca negativo (as partes do PCA antigo podem passar do PNCP)
      copia.atualizado_em = agora;
      r.originais.push(copia);
    }
  });
  return r;
}

/** Soma dos valores das partes de cada original: { codigo: soma }. */
function somaDasPartes(contratacoes) {
  const s = {};
  (contratacoes || []).forEach(function (c) {
    if (c.parte_de) s[c.parte_de] = arredondarParte((s[c.parte_de] || 0) + Number(c.valor_estimado || 0));
  });
  return s;
}

function problemaDosDadosDaParte(req) {
  if (!String(req.objeto || '').trim()) return 'Informe o objeto da demanda.';
  if (!String(req.categoria || '').trim()) return 'Informe a categoria.';
  const v = Number(req.valor_estimado);
  if (!(v > 0)) return 'Informe o valor estimado (maior que zero).';
  return '';
}

/**
 * "Dividir em mais uma demanda" (só a Coordenação). req { contratacao, objeto, categoria, valor_estimado }.
 * Devolve { ok, gravar: [parte, original] } ou { ok: false, erro }.
 */
function dividirDemanda(contratacoes, ctx, req) {
  if (!ctx.coordena) return { ok: false, erro: 'Só a Coordenação divide uma demanda.', codigo: 403 };
  const porId = {};
  contratacoes.forEach(function (c) { porId[c.id] = c; });
  let original = porId[req.contratacao];
  if (!original) return { ok: false, erro: 'Demanda não encontrada.' };
  if (original.parte_de) original = porId[original.parte_de];
  if (!original) return { ok: false, erro: 'Demanda original não encontrada.' };
  const problema = problemaDosDadosDaParte(req);
  if (problema) return { ok: false, erro: problema };
  const valor = arredondarParte(req.valor_estimado);
  if (valor > Number(original.valor_estimado || 0) + 0.005) {
    return { ok: false, erro: 'O valor passa do que sobra na ' + original.pgc + ' (o valor das partes sai do valor do PNCP).' };
  }
  const parte = novaParte(original, codigoNovaParte(contratacoes, original.id), req, ctx.agora);
  const copia = JSON.parse(JSON.stringify(original));
  copia.valor_estimado = arredondarParte(Number(original.valor_estimado || 0) - valor);
  copia.atualizado_em = ctx.agora;
  return { ok: true, gravar: [parte, copia] };
}

/** Muda objeto, categoria e valor de uma parte (só a Coordenação). A diferença do valor volta para a original (ou sai dela). */
function editarParte(contratacoes, ctx, req) {
  if (!ctx.coordena) return { ok: false, erro: 'Só a Coordenação altera uma parte.', codigo: 403 };
  const porId = {};
  contratacoes.forEach(function (c) { porId[c.id] = c; });
  const parte = porId[req.id];
  if (!parte || !parte.parte_de) return { ok: false, erro: 'Esta demanda não é uma parte.' };
  const original = porId[parte.parte_de];
  if (!original) return { ok: false, erro: 'Demanda original não encontrada.' };
  const problema = problemaDosDadosDaParte(req);
  if (problema) return { ok: false, erro: problema };
  const valor = arredondarParte(req.valor_estimado);
  const sobra = arredondarParte(Number(original.valor_estimado || 0) + Number(parte.valor_estimado || 0) - valor);
  if (sobra < -0.005) return { ok: false, erro: 'O valor passa do que sobra na ' + original.pgc + ' (o valor das partes sai do valor do PNCP).' };
  const novaP = JSON.parse(JSON.stringify(parte));
  novaP.objeto = String(req.objeto).trim();
  novaP.categoria = String(req.categoria).trim();
  novaP.valor_estimado = valor;
  novaP.atualizado_em = ctx.agora;
  const novaO = JSON.parse(JSON.stringify(original));
  novaO.valor_estimado = sobra;
  novaO.atualizado_em = ctx.agora;
  return { ok: true, gravar: [novaP, novaO] };
}

if (typeof module !== 'undefined') {
  module.exports = {
    SEPARADOR_PARTE: SEPARADOR_PARTE, CHAVE_ID_PCA: CHAVE_ID_PCA, CHAVE_LINHAS_PCA: CHAVE_LINHAS_PCA, linhaDoPca: linhaDoPca,
    indexarLinhaPca: indexarLinhaPca, codigoNovaParte: codigoNovaParte, partesDoPca: partesDoPca, somaDasPartes: somaDasPartes,
    dividirDemanda: dividirDemanda, editarParte: editarParte,
  };
}
