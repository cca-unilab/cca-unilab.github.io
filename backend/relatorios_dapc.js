// Relatórios da DAPC no Apps Script: liga as ações "relatorio_dapc" e "relatorio_dapc_pdf" às abas. Regras em relatorios_dapc_nucleo.js.

function contextoRelatorioDapc(tabelas, ctx, u) {
  return {
    banco: bancoDeTabelas(tabelas, ctx.agora),
    coordena: camposPermitidos(u, 'fichas') === '*',
    nivel: u.nivel,
    areas: u.areas || [],
    usuario: u.nome,
    agora: ctx.agora,
    hoje: ctx.hoje,
  };
}

/**
 * Ação "relatorio_dapc" { op }: congelar e corrigir (relatorios_dapc_nucleo.js); importar = traz os relatórios congelados
 * no PCA antigo (aba DAPC_Relatorios, SOMENTE LEITURA), só os meses que faltam.
 */
function atenderRelatorioDapc(tabelas, ctx, u, req) {
  const c = contextoRelatorioDapc(tabelas, ctx, u);
  if (req.op === 'importar') {
    if (!c.coordena) return importarRelatoriosDapcDoPca(c, null); // recusa com o aviso certo
    const abas = lerAbasPca(['DAPC_Relatorios']);
    return importarRelatoriosDapcDoPca(c, abas.DAPC_Relatorios || { linhas: [] });
  }
  return executarRelatorioDapc(c, req);
}

/** Ação "relatorio_dapc_pdf" { mes }: o relatório congelado em PDF (base64). Nada é gravado. */
function atenderRelatorioDapcPdf(tabelas, ctx, u, req) {
  const r = relatorioDapcPdf(contextoRelatorioDapc(tabelas, ctx, u), req);
  if (!r.ok) return r;
  const pdf = Utilities.newBlob(r.html, 'text/html', 'relatorio.html').getAs('application/pdf');
  return { ok: true, nome: r.nome, pdf: Utilities.base64Encode(pdf.getBytes()) };
}
