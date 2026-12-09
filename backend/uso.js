// Uso do sistema (09/12/2026): rodapé da tela Início. Cálculo em uso_nucleo.js.
// - contarVisitaPublica(): chamada por doPost (api.js) quando um visitante abre o Calendário; só soma 1 ao dia, sem
//   identificar ninguém. Fica fora da trava: num acesso simultâneo raro, uma visita pode não ser contada (aceitável).
// - estatisticasUso(): ação "uso_sistema" (com sessão). O resultado fica guardado 6 horas no cache do servidor.

const PROP_VISITAS_DIA = 'USO_VISITAS_DIA';
const PROP_USO_DESDE = 'USO_DESDE';
const CHAVE_CACHE_USO = 'uso_sistema_v1';
const SEGUNDOS_CACHE_USO = 21600; // 6 horas (o máximo do CacheService)

function diaLocalUso(data) {
  return Utilities.formatDate(data, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function contarVisitaPublica() {
  try {
    const props = PropertiesService.getScriptProperties();
    let visitas = {};
    try { visitas = JSON.parse(props.getProperty(PROP_VISITAS_DIA) || '{}'); } catch (e) { visitas = {}; }
    props.setProperty(PROP_VISITAS_DIA, JSON.stringify(somarVisitaDoDia(visitas, diaLocalUso(new Date()))));
  } catch (e) {
    // A contagem nunca atrapalha a visita
  }
}

function estatisticasUso(planilha, ctx) {
  const cache = CacheService.getScriptCache();
  const guardado = cache.get(CHAVE_CACHE_USO);
  if (guardado) return JSON.parse(guardado);

  let desde = propriedade(PROP_USO_DESDE);
  if (!desde) {
    desde = ctx.agora; // primeiro cálculo depois da publicação: a contagem começa agora
    gravarPropriedade(PROP_USO_DESDE, desde);
  }
  const auditoria = tabelaDaAba(planilha, ABA_AUDITORIA, CAMPOS_AUDITORIA).linhas()
    .map(function (l) { return linhaParaObjeto(CAMPOS_AUDITORIA, l); });
  const admins = todosUsuarios(ctx)
    .filter(function (u) { return u.nivel === 'administrador'; })
    .map(function (u) { return u.login; });
  let visitas = {};
  try { visitas = JSON.parse(propriedade(PROP_VISITAS_DIA) || '{}'); } catch (e) { visitas = {}; }
  const diaDe = function (iso) {
    const t = new Date(iso);
    return isNaN(t.getTime()) ? '' : diaLocalUso(t);
  };
  const r = estatisticasDeUso(auditoria, admins, visitas, desde, ctx.hoje, diaDe, ctx.agora);
  cache.put(CHAVE_CACHE_USO, JSON.stringify(r), SEGUNDOS_CACHE_USO);
  return r;
}
