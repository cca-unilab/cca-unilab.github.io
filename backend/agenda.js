// Agenda da equipe no Apps Script (F11): liga a ação "agenda" à aba Ausencias. As regras ficam em agenda_nucleo.js.
// A aba Ausencias é SÓ DO SERVIDOR (como Usuarios): não entra no ESQUEMA e nunca vai inteira aos aparelhos.

const ABA_AUSENCIAS = 'Ausencias';

/** Ação "agenda" (a sessão já foi conferida em api.js). Quem vê e quem edita é conferido em executarAgenda. */
function atenderAgenda(planilha, ctx, u, req) {
  return executarAgenda({
    pessoas: function () { return todosUsuarios(ctx); },
    // "Ver como…" (F13): a pessoa escolhida, com os poderes dela (sem sessão: sem modo administrador)
    pessoaComPoderes: function (id) {
      const alvo = todosUsuarios(ctx).filter(function (p) { return p.id === id; })[0];
      if (alvo) alvo.poderes = poderes(alvo, ctx);
      return alvo || null;
    },
    ausencias: tabelaDaAba(planilha, ABA_AUSENCIAS, CAMPOS_AUSENCIA),
    agora: ctx.agora,
    hoje: ctx.hoje,
    novoId: function () { return Utilities.getUuid(); },
  }, u, req);
}
