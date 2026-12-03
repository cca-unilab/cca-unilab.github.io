// CheckList da DAPC no Apps Script: liga a ação "checklist" às abas da planilha. As regras ficam em checklist_nucleo.js.

/** Ação "checklist" (a sessão já foi conferida em api.js). Quem pode editar é conferido em executarChecklist. */
function atenderChecklist(tabelas, ctx, u, req) {
  const c = contextoLinha(tabelas, ctx, u);
  // Concluir marca (e reabrir desmarca) o item "Lista de verificação" da Linha de produção (linha_nucleo.js)
  c.marcarLista = function (contratacao, ligar) { return marcarListaPeloChecklist(c, contratacao, ligar); };
  return executarChecklist(c, req);
}

/**
 * Ação "checklist_pdf" { contratacao }: relatório da lista concluída, em PDF (base64). Todos podem baixar.
 * O HTML sai de relatorioDoChecklist (checklist_nucleo.js), a partir da cópia congelada; nada é gravado.
 */
function atenderRelatorioChecklist(tabelas, ctx, u, req) {
  const r = relatorioDoChecklist(contextoLinha(tabelas, ctx, u), req);
  if (!r.ok) return r;
  const pdf = Utilities.newBlob(r.html, 'text/html', 'relatorio.html').getAs('application/pdf');
  return { ok: true, nome: r.nome, pdf: Utilities.base64Encode(pdf.getBytes()) };
}
