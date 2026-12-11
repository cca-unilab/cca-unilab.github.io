// Linha de produção no Apps Script: liga a ação "linha" às abas da planilha. As regras ficam em linha_nucleo.js.

/** Ação "linha" (a sessão já foi conferida em api.js). Quem pode o quê é conferido em executarLinha. */
function atenderLinha(tabelas, ctx, u, req) {
  return executarLinha(contextoLinha(tabelas, ctx, u), req);
}

/** O que as regras da linha precisam: banco, quem pede, datas e renumeração das fichas. */
function contextoLinha(tabelas, ctx, u) {
  const banco = bancoDeTabelas(tabelas, ctx.agora);
  // Os caminhos e os itens cadastrados (Cadastros → Caminhos e Documentos e marcos) valem a cada pedido
  aplicarCatalogoLinha(banco.listar('cadastros'));
  return {
    banco: banco,
    coordena: camposPermitidos(u, 'fichas') === '*',
    areas: u.areas || [],
    usuario: u.nome,
    agora: ctx.agora,
    hoje: ctx.hoje,
    novoId: function () { return Utilities.getUuid(); },
    reposicionar: reposicionarFichas,
  };
}

/** Filtro das gravações do app: o Status da ficha não contraria a etapa (ajustarStatusDaFicha). */
function ajustarRegistro(tabelas) {
  let linhas = null;
  return function (entidade, registro, existente) {
    if (entidade !== 'fichas') return registro;
    if (!linhas) linhas = bancoDeTabelas(tabelas, '').listar('linhas');
    return ajustarStatusDaFicha(linhas, registro, existente);
  };
}
