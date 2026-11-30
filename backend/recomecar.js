// "Recomeçar dados de trabalho" no Apps Script (só no modo de teste). As regras ficam em recomecar_nucleo.js.

const PROP_GERACAO_TRABALHO = 'TRABALHO_GERACAO';

/** Muda a cada recomeço; o app compara e limpa a cópia dele quando muda. */
function geracaoTrabalho() {
  return PropertiesService.getScriptProperties().getProperty(PROP_GERACAO_TRABALHO) || '1';
}

/** Apaga os dados de trabalho e refaz as fichas com a cópia do PCA (SOMENTE LEITURA). */
function recomecarDados(planilha, ctx, u, req) {
  const problema = problemaParaRecomecar(u, MODO_TESTE_PNCP, req.palavra);
  if (problema) return { ok: false, erro: problema, codigo: 403 };
  // Lê tudo ANTES de apagar: se o PCA não abrir, nada é perdido
  const contratacoes = lerRegistros(planilha, 'contratacoes');
  if (!contratacoes.length) throw new Error('Sincronize com o PNCP antes de recomeçar.');
  const abas = lerAbasPca(ABAS_PCA);
  const principais = ABAS_PCA.map(function (n) { return abas[n]; }).filter(Boolean);
  if (principais.length !== ABAS_PCA.length) throw new Error('abas do PCA não encontradas');
  const fichas = fichasDoPca(contratacoes, indexarFichasPca(principais), ctx.agora);

  auditar(ctx, u.login, 'dados_recomecados', '', ENTIDADES_TRABALHO.join(', '));
  ENTIDADES_TRABALHO.forEach(function (entidade) {
    const aba = planilha.getSheetByName(ESQUEMA[entidade].aba);
    const n = aba ? aba.getLastRow() - 1 : 0;
    if (n > 0) aba.getRange(2, 1, n, aba.getLastColumn()).clearContent();
  });
  PropertiesService.getScriptProperties().setProperty(PROP_GERACAO_TRABALHO, String(Number(geracaoTrabalho()) + 1));
  SpreadsheetApp.flush();
  gravarRegistros(planilha, 'fichas', fichas, ctx.agora);
  return { ok: true, fichas: fichas.length, geracao_trabalho: geracaoTrabalho() };
}
