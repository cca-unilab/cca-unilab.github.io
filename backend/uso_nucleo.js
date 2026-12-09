// Uso do sistema (09/12/2026): números do rodapé da tela Início — acessos de usuários (logins da aba Auditoria) e visitas
// de visitantes (um contador por dia, sem identificar ninguém). Lógica pura, testada em app/src/sync/uso.test.ts.
//
// Regras aprovadas pelo usuário:
// - conta a partir da publicação (USO_DESDE, gravado no primeiro cálculo): os logins de teste anteriores ficam de fora;
// - os logins do administrador não entram (ele entra muitas vezes para conferir e configurar);
// - todos veem os mesmos números, sem detalhe por pessoa;
// - os números são recalculados a cada 6 horas (uso.js).

const DIAS_GUARDADOS_VISITAS = 40;

/** "2026-12-09" + n dias → "2026-12-..." (contas em UTC, sem horário de verão). */
function somarDiasUso(dia, n) {
  const p = dia.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
function diaDaSemanaUso(dia) {
  const p = dia.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
}

/** Soma uma visita ao contador do dia e apaga os dias antigos. visitas = { "2026-12-09": 3, ... } */
function somarVisitaDoDia(visitas, hoje) {
  const novo = {};
  const limite = somarDiasUso(hoje, -DIAS_GUARDADOS_VISITAS);
  Object.keys(visitas || {}).forEach(function (d) {
    if (d > limite) novo[d] = Number(visitas[d]) || 0;
  });
  novo[hoje] = (novo[hoje] || 0) + 1;
  return novo;
}

/**
 * auditoria: [{ data (ISO), usuario, acao }]; admins: logins do nível administrador; visitas: { dia: quantidade };
 * desde: ISO do início da contagem; hoje: "aaaa-mm-dd" no fuso do servidor; diaDe(iso) → "aaaa-mm-dd" no mesmo fuso.
 */
function estatisticasDeUso(auditoria, admins, visitas, desde, hoje, diaDe, agora) {
  const fora = {};
  (admins || []).forEach(function (l) { fora[String(l).toLowerCase()] = true; });
  const porDia = {};
  let total = 0;
  const inicio = Date.parse(desde);
  (auditoria || []).forEach(function (r) {
    const quando = Date.parse(String(r.data || ''));
    if (r.acao !== 'login' || isNaN(quando) || quando < inicio) return;
    if (fora[String(r.usuario || '').toLowerCase()]) return;
    const d = diaDe(String(r.data));
    porDia[d] = (porDia[d] || 0) + 1;
    total++;
  });
  const diaInicio = diaDe(desde);
  const contar = function (de, ate) {
    let n = 0;
    for (let d = de; d <= ate; d = somarDiasUso(d, 1)) n += porDia[d] || 0;
    return n;
  };

  // Média por dia útil: os 30 dias anteriores a hoje (hoje ainda não terminou), de segunda a sexta, desde o início
  let diasUteis = 0;
  let acessosUteis = 0;
  for (let i = 1; i <= 30; i++) {
    const d = somarDiasUso(hoje, -i);
    const semana = diaDaSemanaUso(d);
    if (d < diaInicio || semana === 0 || semana === 6) continue;
    diasUteis++;
    acessosUteis += porDia[d] || 0;
  }

  let visitantes = 0;
  const inicioVisitas = somarDiasUso(hoje, -29);
  Object.keys(visitas || {}).forEach(function (d) {
    if (d >= inicioVisitas && d <= hoje) visitantes += Number(visitas[d]) || 0;
  });

  return {
    ok: true,
    hoje: porDia[hoje] || 0,
    semana: contar(somarDiasUso(hoje, -6), hoje),
    media_dia_util: diasUteis ? Math.round((acessosUteis / diasUteis) * 10) / 10 : null,
    total: total,
    visitantes_30: visitantes,
    desde: desde,
    atualizado_em: agora,
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    somarDiasUso: somarDiasUso, diaDaSemanaUso: diaDaSemanaUso, somarVisitaDoDia: somarVisitaDoDia,
    estatisticasDeUso: estatisticasDeUso,
  };
}
