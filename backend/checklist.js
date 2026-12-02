// CheckList da DAPC no Apps Script: liga a ação "checklist" às abas da planilha. As regras ficam em checklist_nucleo.js.

/** Ação "checklist" (a sessão já foi conferida em api.js). Quem pode editar é conferido em executarChecklist. */
function atenderChecklist(tabelas, ctx, u, req) {
  const c = contextoLinha(tabelas, ctx, u);
  // Concluir marca (e reabrir desmarca) o item "Lista de verificação" da Linha de produção (linha_nucleo.js)
  c.marcarLista = function (contratacao, ligar) { return marcarListaPeloChecklist(c, contratacao, ligar); };
  return executarChecklist(c, req);
}
