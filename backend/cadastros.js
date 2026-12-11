// Tela Cadastros no Apps Script: liga as ações "cadastro" e "integrantes" às planilhas. As regras ficam em cadastros_nucleo.js.

function contextoCadastros(tabelas, ctx, u) {
  // contextoLinha já aplica os caminhos e itens cadastrados; salvar um caminho ajusta os processos dele (linha_nucleo.js)
  const c = contextoLinha(tabelas, ctx, u);
  c.lerPca = lerCadastroDoPca;
  c.caminhosValidos = caminhosAtivosLinha();
  c.caminhosPadrao = caminhosDaModalidade;
  c.salvarItemLinha = function (req) { return salvarItemLinha(c, req); };
  c.salvarCaminhoLinha = function (req) { return salvarCaminhoLinha(c, req); };
  return c;
}

/** Aba do PCA (SOMENTE LEITURA) → lista de objetos pelo nome das colunas. */
function linhasDoPca(nome) {
  return objetosDaAba(lerAbasPca([nome])[nome]);
}

function lerCadastroDoPca(tipo) {
  if (tipo === 'unidade') return linhasDoPca('Unidades').map(function (o) { return { nome: o['Nome da Unidade'], descricao: o['Descrição'] }; });
  return linhasDoPca('Modalidades').map(function (o) { return { nome: o['Nome da Modalidade'], descricao: '' }; });
}

