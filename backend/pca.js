// "Atualizar pelo PCA" no Apps Script: liga a ação "pca" às planilhas (a do PCA, SOMENTE LEITURA). Regras em pca_nucleo.js e dapc_nucleo.js.

/** Ação "pca" { op: 'atualizar' | 'aceitar' | 'manter' }. Quem pode é conferido em acesso.js (Coordenação). */
function atenderPca(planilha, ctx, u, req) {
  const c = { usuario: u.nome, agora: ctx.agora, hoje: ctx.hoje, novoId: function () { return Utilities.getUuid(); } };
  if (req.op === 'manter') {
    const m = manterDaqui(req, c);
    if (!m) return { ok: false, erro: 'Pedido inválido.' };
    gravarRegistros(planilha, 'pca_mantidos', [m], ctx.agora);
    return { ok: true };
  }
  if (req.op !== 'atualizar' && req.op !== 'aceitar') return { ok: false, erro: 'Operação desconhecida.' };

  aplicarCatalogoLinha(lerRegistros(planilha, 'cadastros')); // caminhos e itens cadastrados (linha_nucleo.js)
  const regras = { ETAPAS_LINHA: ETAPAS_LINHA, CAMINHOS_LINHA: CAMINHOS_LINHA, itensDaEtapa: itensDaEtapa, fichaVazia: fichaVazia, reposicionar: reposicionarFichas };
  const abas = lerAbasPca(req.op === 'aceitar' ? ABAS_PCA : ABAS_PCA.concat(['DAPC_Entregas', 'DAPC_Observacoes', 'Integrantes']));
  const principais = ABAS_PCA.map(function (n) { return abas[n]; }).filter(Boolean);
  if (!principais.length) throw new Error('abas do PCA não encontradas');
  const pca = indexarFichasPca(principais);
  const atuais = {};
  ['contratacoes', 'fichas', 'linhas', 'linha_historico', 'dapc', 'pca_mantidos'].forEach(function (e) { atuais[e] = lerRegistros(planilha, e); });

  if (req.op === 'aceitar') {
    const r = aceitarDoPca(pca, atuais, c, regras, req);
    if (!r.ok) return r;
    gravarRegistros(planilha, 'fichas', r.fichas, ctx.agora);
    auditar(ctx, u.login, 'pca_aceito', String(req.contratacao), String(req.campo));
    return { ok: true };
  }
  const comparado = compararComPca(pca, atuais, c, regras);
  gravarRegistros(planilha, 'fichas', comparado.fichas, ctx.agora);
  // As entregas da DAPC usam o que já foi preenchido (ex.: número do processo)
  const novas = {};
  comparado.fichas.forEach(function (f) { novas[f.id] = f; });
  atuais.fichas = atuais.fichas.filter(function (f) { return !novas[f.id]; }).concat(comparado.fichas);
  const daDapc = importarDapc(abas, atuais, c, regras);
  Object.keys(daDapc.gravar).forEach(function (e) { gravarRegistros(planilha, e, daDapc.gravar[e], ctx.agora); });
  auditar(ctx, u.login, 'pca_atualizado', '', comparado.campos + ' campos, ' + daDapc.itens + ' itens, ' + daDapc.observacoes + ' observações');
  return {
    ok: true, diferencas: comparado.diferencas, campos: comparado.campos, fichas: comparado.fichas.length,
    dapc: { itens: daDapc.itens, observacoes: daDapc.observacoes, sinteses: daDapc.sinteses, fora: daDapc.fora },
  };
}
