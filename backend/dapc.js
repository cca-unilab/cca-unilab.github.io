// Dados da DAPC no Apps Script: liga a ação "trazer_dapc" às planilhas. As regras ficam em dapc_nucleo.js.

/**
 * MODO DE TESTE — Ajustes → "Trazer dados da DAPC": entregas, observações e sínteses do PCA atual (SOMENTE LEITURA) para
 * a Linha de produção e a aba DAPC. Só preenche o que está vazio. Quem pode é conferido em acesso.js (Coordenação).
 */
function trazerDapcDoPca(planilha, ctx, u) {
  if (!MODO_TESTE_PNCP) throw new Error('Trazer dados do PCA só é permitido no modo de teste.');
  const abas = lerAbasPca(ABAS_PCA.concat(['DAPC_Entregas', 'DAPC_Observacoes', 'Integrantes']));
  if (!abas.DAPC_Entregas && !abas.DAPC_Observacoes) throw new Error('abas da DAPC não encontradas no PCA');
  const atuais = {};
  ['contratacoes', 'fichas', 'linhas', 'linha_historico', 'dapc'].forEach(function (e) { atuais[e] = lerRegistros(planilha, e); });
  const r = importarDapc(
    abas, atuais,
    { usuario: u.nome, agora: ctx.agora, hoje: ctx.hoje, novoId: function () { return Utilities.getUuid(); } },
    { CAMINHOS_LINHA: CAMINHOS_LINHA, itensDaEtapa: itensDaEtapa }
  );
  Object.keys(r.gravar).forEach(function (e) { gravarRegistros(planilha, e, r.gravar[e], ctx.agora); });
  return { ok: true, dapc: { itens: r.itens, observacoes: r.observacoes, sinteses: r.sinteses, fora: r.fora } };
}
