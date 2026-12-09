// Virada do ano no Apps Script: liga a ação "virada" às abas da planilha. As regras ficam em virada_nucleo.js.

/** Tudo o que as regras da virada leem. */
function lerDadosVirada(planilha) {
  const dados = {};
  ['contratacoes'].concat(ENTIDADES_VIRADA).forEach(function (e) { dados[e] = lerRegistros(planilha, e); });
  return dados;
}

/**
 * Ação "virada" { op }:
 *  - situacao: o que a tela mostra (nada é gravado);
 *  - anotar { contratacao, decisao, destino }: uma ida ao servidor; devolve a anotação gravada ("alterados");
 *  - nao_continuar_varias { ids };
 *  - simular: o que a virada faria, sem gravar nada;
 *  - virar { palavra: 'VIRAR' }: cópia de segurança, depois grava tudo de uma vez. Fica na auditoria.
 */
function atenderVirada(planilha, ctx, u, req) {
  const c = {
    coordena: camposPermitidos(u, 'fichas') === '*', usuario: u.nome, agora: ctx.agora, hoje: ctx.hoje,
    novoId: function () { return Utilities.getUuid(); },
  };
  const dados = lerDadosVirada(planilha);
  if (req.op === 'situacao') return { ok: true, situacao: situacaoVirada(dados) };

  if (req.op === 'anotar' || req.op === 'nao_continuar_varias') {
    const r = req.op === 'anotar' ? anotarVirada(dados, c, req) : naoContinuarVarias(dados, c, req.ids);
    if (!r.ok) return r;
    const registros = r.registros || [r.registro];
    gravarRegistros(planilha, 'viradas', registros, ctx.agora);
    const gravadas = lerRegistros(planilha, 'viradas').filter(function (v) {
      return registros.some(function (x) { return x.id === v.id; });
    });
    dados.viradas = lerRegistros(planilha, 'viradas');
    return { ok: true, alterados: { viradas: gravadas }, situacao: situacaoVirada(dados) };
  }

  if (req.op === 'simular') {
    const plano = planoDaVirada(dados, c, true);
    return plano.ok ? { ok: true, resumo: plano.resumo } : plano;
  }

  if (req.op === 'virar') {
    const problema = problemaParaVirar(c, req.palavra);
    if (problema) return { ok: false, erro: problema, codigo: 403 };
    const plano = planoDaVirada(dados, c);
    if (!plano.ok) return plano;
    // Cópia de segurança ANTES de gravar qualquer coisa (para desfazer: Planilha e backups → Restaurar)
    const nome = nomeAntesDaVirada(planilha.getName(), plano.resumo.destino, agoraFormatado("dd/MM/yyyy HH'h'mm"));
    const copia = copiarPlanilha(planilha, nome);
    if (!copia) return { ok: false, erro: 'Já existe uma cópia com o nome "' + nome + '". Espere um minuto e tente de novo.' };
    auditar(ctx, u.login, 'backup_criado', nome, 'antes da virada do ano');
    ENTIDADES_VIRADA.forEach(function (e) {
      if (plano.gravar[e]) gravarRegistros(planilha, e, plano.gravar[e], ctx.agora);
    });
    SpreadsheetApp.flush();
    auditar(ctx, u.login, 'virada_do_ano', String(plano.resumo.destino),
      plano.resumo.levadas.length + ' levadas, ' + plano.resumo.terminam.length + ' terminam no ano de origem, ' + plano.resumo.nao_continuadas.length + ' não continuadas; cópia "' + nome + '"');
    return { ok: true, resumo: plano.resumo, copia: nome };
  }
  return { ok: false, erro: 'Operação desconhecida.' };
}
