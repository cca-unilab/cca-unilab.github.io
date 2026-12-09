// Várias demandas no mesmo PGC no Apps Script: liga a ação "partes" à aba Contratacoes. As regras ficam em partes_nucleo.js.

/**
 * Ação "partes" { op } (só a Coordenação):
 *  - dividir { contratacao, objeto, categoria, valor_estimado }: cria mais uma demanda no mesmo PGC; o valor sai da original;
 *  - editar { id, objeto, categoria, valor_estimado }: muda uma parte; a diferença do valor volta para a original (ou sai dela).
 * Devolve o que gravou ("alterados"), para a tela mudar na hora. Fica na auditoria.
 */
function atenderPartes(planilha, ctx, u, req) {
  const c = { coordena: camposPermitidos(u, 'fichas') === '*', usuario: u.nome, agora: ctx.agora };
  const contratacoes = lerRegistros(planilha, 'contratacoes');
  let r;
  if (req.op === 'dividir') r = dividirDemanda(contratacoes, c, req);
  else if (req.op === 'editar') r = editarParte(contratacoes, c, req);
  else return { ok: false, erro: 'Operação desconhecida.' };
  if (!r.ok) return r;
  gravarRegistros(planilha, 'contratacoes', r.gravar, ctx.agora);
  SpreadsheetApp.flush();
  auditar(ctx, u.login, req.op === 'dividir' ? 'demanda_dividida' : 'parte_alterada', r.gravar[0].id, r.gravar[0].objeto + ' · R$ ' + r.gravar[0].valor_estimado);
  const ids = r.gravar.map(function (x) { return x.id; });
  const gravadas = lerRegistros(planilha, 'contratacoes').filter(function (x) { return ids.indexOf(x.id) !== -1; });
  return { ok: true, alterados: { contratacoes: gravadas }, id: r.gravar[0].id };
}
