// Tela Prazos no Apps Script: liga a ação "prazo" às abas da planilha. As regras ficam em prazos_nucleo.js.

/** Ação "prazo" (a sessão já foi conferida em api.js). Só quem coordena passa: executarPrazo recusa os demais. */
function atenderPrazo(tabelas, ctx, u, req) {
  return executarPrazo(
    {
      banco: bancoDeTabelas(tabelas, ctx.agora),
      coordena: camposPermitidos(u, 'fichas') === '*',
      usuario: u.nome,
      agora: ctx.agora,
      hoje: ctx.hoje,
      novoId: function () { return Utilities.getUuid(); },
    },
    req,
  );
}
