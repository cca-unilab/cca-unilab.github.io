// "Atualizar pelo PCA": compara as fichas com a planilha do PCA atual — regras puras (sem APIs do Google). Roda no Apps Script
// (pca.js) e nos testes do app. Regras: ESPECIFICACAO.md, seção 9.
//
// O PCA só é lido. O que está vazio aqui é preenchido; onde os dois têm valores diferentes, nada muda: vira uma diferença,
// que a Coordenação aceita ou dispensa, uma a uma. A etapa nunca muda.

const CAMPOS_FICHA_PCA = [
  'status', 'modalidade', 'integrante_titular', 'integrante_suplente', 'ud', 'processo_origem', 'processo_contratacao', 'valor_pesquisa', 'valor_homologado',
];

function vazioNoPca(valor) {
  return valor === '' || valor === 0 || valor === null || valor === undefined;
}

/** Processos: só os números contam (a pontuação varia). */
function mesmoValorPca(campo, a, b) {
  if (campo.indexOf('processo_') === 0) return String(a).replace(/\D/g, '') === String(b).replace(/\D/g, '') && String(a).replace(/\D/g, '') !== '';
  if (typeof a === 'number' || typeof b === 'number') return Math.abs(Number(a) - Number(b)) < 0.005;
  return String(a).trim() === String(b).trim();
}

function copiaPca(registro, mudancas) {
  const r = {};
  Object.keys(registro).forEach(function (k) { r[k] = registro[k]; });
  Object.keys(mudancas).forEach(function (k) { r[k] = mudancas[k]; });
  return r;
}

const chaveDiferenca = function (contratacao, campo) { return contratacao + '|' + campo; };

/** Com etapa registrada, o Status só vem do PCA se for 0, 5 ou 6, ou o da própria etapa (igual a Demandas). */
function statusPodeVir(status, linha, regras) {
  return !linha || ['0', '5', '6'].indexOf(String(status).charAt(0)) !== -1 || status === regras.ETAPAS_LINHA[linha.etapa].status;
}

/**
 * pca: { PGC: dados } (indexarFichasPca). atuais: { contratacoes, fichas, linhas, pca_mantidos }.
 * regras: { ETAPAS_LINHA, fichaVazia }. Devolve { fichas: [a gravar], campos, diferencas: [{ contratacao, campo, pca, aqui, aceita }] }.
 */
function compararComPca(pca, atuais, ctx, regras) {
  const fichas = {};
  atuais.fichas.forEach(function (f) { fichas[f.id] = f; });
  const linhas = {};
  atuais.linhas.forEach(function (l) { if (l.linha === 1) linhas[l.contratacao] = l; });
  const mantidos = {};
  atuais.pca_mantidos.forEach(function (m) { mantidos[m.id] = m.valor_pca; });
  const r = { fichas: [], campos: 0, diferencas: [] };
  const doPca = typeof linhaDoPca === 'function' ? linhaDoPca : require('./partes_nucleo.js').linhaDoPca;
  atuais.contratacoes.forEach(function (c) {
    const p = doPca(pca, c); // a linha do PCA pela ID (cada demanda do mesmo PGC tem a sua) ou, sem ID, a 1ª do PGC
    if (!p) return;
    // Encerrada na virada do ano (7 ou 8): só consulta
    if (fichas[c.id] && /^[78]/.test(String(fichas[c.id].status))) return;
    const ficha = fichas[c.id] || regras.fichaVazia(c.id, c.ano);
    const mudancas = {};
    CAMPOS_FICHA_PCA.forEach(function (campo) {
      const la = p[campo];
      const aqui = ficha[campo];
      if (vazioNoPca(la) || (!vazioNoPca(aqui) && mesmoValorPca(campo, la, aqui))) return;
      // Titular e suplente nunca ficam iguais
      const outro = campo === 'integrante_suplente' ? mudancas.integrante_titular || ficha.integrante_titular : campo === 'integrante_titular' ? ficha.integrante_suplente : '';
      if (vazioNoPca(aqui) && campo !== 'status' && la !== outro) {
        mudancas[campo] = la;
        r.campos++;
        return;
      }
      if (mantidos[chaveDiferenca(c.id, campo)] === String(la)) return;
      r.diferencas.push({
        contratacao: c.id, campo: campo, pca: la, aqui: aqui,
        aceita: campo === 'status' ? statusPodeVir(la, linhas[c.id], regras) : !outro || la !== outro,
      });
    });
    if (!Object.keys(mudancas).length) return;
    mudancas.atualizado_em = ctx.agora;
    if (!ficha.criado_em) mudancas.criado_em = ctx.agora;
    r.fichas.push(copiaPca(ficha, mudancas));
  });
  return r;
}

/**
 * Aceita uma diferença: a ficha passa a ter o valor do PCA. `mostrado` = o valor que a pessoa viu (se o PCA mudou, recusa).
 * regras: as de compararComPca + reposicionar (fichas_nucleo). Devolve { ok, fichas } ou { ok: false, erro }.
 */
function aceitarDoPca(pca, atuais, ctx, regras, pedido) {
  const achada = compararComPca(pca, copiaPca(atuais, { pca_mantidos: [] }), ctx, regras).diferencas.filter(function (d) {
    return d.contratacao === pedido.contratacao && d.campo === pedido.campo;
  })[0];
  if (!achada) return { ok: false, erro: 'Esta diferença não existe mais. Busque de novo no PCA.' };
  if (String(achada.pca) !== String(pedido.mostrado)) return { ok: false, erro: 'O PCA mudou: agora é "' + achada.pca + '". Busque de novo no PCA.' };
  if (!achada.aceita) return { ok: false, erro: pedido.campo === 'status' ? 'Com etapa registrada, este Status só muda pela Linha de produção.' : 'Titular e suplente precisam ser pessoas diferentes.' };
  const c = atuais.contratacoes.filter(function (x) { return x.id === pedido.contratacao; })[0];
  const mudanca = {};
  mudanca[pedido.campo] = achada.pca;
  const fichas = regras.reposicionar(atuais.contratacoes, atuais.fichas, c, mudanca).map(function (f) {
    return copiaPca(f, { criado_em: f.criado_em || ctx.agora, atualizado_em: ctx.agora });
  });
  return { ok: true, fichas: fichas };
}

/** "Manter o daqui": a diferença some até o valor do PCA mudar. */
function manterDaqui(pedido, ctx) {
  if (CAMPOS_FICHA_PCA.indexOf(pedido.campo) === -1 || !pedido.contratacao) return null;
  return {
    id: chaveDiferenca(pedido.contratacao, pedido.campo), valor_pca: String(pedido.mostrado), usuario: ctx.usuario, criado_em: ctx.agora, atualizado_em: ctx.agora,
  };
}

if (typeof module !== 'undefined') {
  module.exports = { compararComPca: compararComPca, aceitarDoPca: aceitarDoPca, manterDaqui: manterDaqui, CAMPOS_FICHA_PCA: CAMPOS_FICHA_PCA };
}
