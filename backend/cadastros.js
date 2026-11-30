// Tela Cadastros no Apps Script: liga as ações "cadastro" e "integrantes" às planilhas. As regras ficam em cadastros_nucleo.js.

function contextoCadastros(tabelas, ctx, u) {
  return {
    banco: bancoDeTabelas(tabelas, ctx.agora),
    coordena: camposPermitidos(u, 'fichas') === '*',
    usuario: u.nome,
    agora: ctx.agora,
    novoId: function () { return Utilities.getUuid(); },
    lerPca: lerCadastroDoPca,
    caminhosValidos: Object.keys(CAMINHOS_LINHA).filter(function (c) { return c !== 'a_definir'; }),
    caminhosPadrao: caminhosDaModalidade,
  };
}

/** Aba do PCA (SOMENTE LEITURA) → lista de objetos pelo nome das colunas. */
function linhasDoPca(nome) {
  return objetosDaAba(lerAbasPca([nome])[nome]);
}

function lerCadastroDoPca(tipo) {
  if (tipo === 'unidade') return linhasDoPca('Unidades').map(function (o) { return { nome: o['Nome da Unidade'], descricao: o['Descrição'] }; });
  return linhasDoPca('Modalidades').map(function (o) { return { nome: o['Nome da Modalidade'], descricao: '' }; });
}

function lerIntegrantesDoPca() {
  return linhasDoPca('Integrantes').map(function (o) {
    return { login: normalizarLogin(o['E-mail']), vocativo: o.Vocativo, siape: o.SIAPE, cpf: o.CPF };
  });
}

/** Ação "integrantes" (CPF e SIAPE: só quem coordena; conferido em executarIntegrantes). */
function atenderIntegrantes(ctx, u, req) {
  return executarIntegrantes(ctx, u, usuariosParaCadastro(ctx), req, lerIntegrantesDoPca);
}
