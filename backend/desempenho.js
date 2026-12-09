// Medição do tempo de cada pedido ao servidor (09/12/2026, pedido "servidor lento").
// Cada pedido anota quanto tempo gastou em cada etapa (esperar a trava, abrir a planilha, conferir a sessão, ler as abas,
// gravar...). O resumo vai para as Execuções do Apps Script (console.log) e para um cofre temporário (CacheService, 6 h),
// de onde sai o resumo só com números, por tipo de pedido: nada de nomes, logins ou dados das demandas.

const CHAVE_CACHE_MEDICOES = 'medicoes';
const MAX_MEDICOES = 150;

const medicao = { inicio: Date.now(), ultimo: Date.now(), fases: {}, abas: [], linhas: 0 };

/** Fecha a etapa que acabou de terminar (o tempo desde a marca anterior vai para "fase"). */
function marcarTempo(fase) {
  const agora = Date.now();
  medicao.fases[fase] = (medicao.fases[fase] || 0) + (agora - medicao.ultimo);
  medicao.ultimo = agora;
}

/** Anota uma aba lida inteira (nome e quantidade de linhas). */
function anotarLeitura(aba, linhas) {
  medicao.abas.push(aba);
  medicao.linhas += linhas;
}

/** Fim do pedido: registra nas Execuções e guarda no cofre temporário. Nunca atrapalha a resposta. */
function registrarMedicao(acao) {
  try {
    const item = {
      a: String(acao || '?').slice(0, 30),
      h: new Date().toISOString(),
      t: Date.now() - medicao.inicio,
      f: medicao.fases,
      n: medicao.abas.length,
      l: medicao.linhas,
    };
    console.log('Tempo do pedido: ' + JSON.stringify(item) + ' · abas lidas: ' + medicao.abas.join(', '));
    const cache = CacheService.getScriptCache();
    const lista = JSON.parse(cache.get(CHAVE_CACHE_MEDICOES) || '[]');
    lista.push(item);
    cache.put(CHAVE_CACHE_MEDICOES, JSON.stringify(lista.slice(-MAX_MEDICOES)), 21600);
  } catch (e) {
    // a medição nunca derruba um pedido
  }
}

/** Resumo por tipo de pedido: quantos, tempo médio, o mais lento e a média de cada etapa (em milissegundos). */
function resumoMedicoes() {
  const lista = JSON.parse(CacheService.getScriptCache().get(CHAVE_CACHE_MEDICOES) || '[]');
  const porAcao = {};
  lista.forEach(function (m) {
    const r = porAcao[m.a] || (porAcao[m.a] = { pedidos: 0, total: 0, maior: 0, fases: {}, abas: 0, linhas: 0 });
    r.pedidos++;
    r.total += m.t;
    r.maior = Math.max(r.maior, m.t);
    r.abas += m.n;
    r.linhas += m.l;
    Object.keys(m.f).forEach(function (f) { r.fases[f] = (r.fases[f] || 0) + m.f[f]; });
  });
  const media = function (v, n) { return Math.round(v / n); };
  const acoes = {};
  Object.keys(porAcao).forEach(function (a) {
    const r = porAcao[a];
    const fases = {};
    Object.keys(r.fases).forEach(function (f) { fases[f] = media(r.fases[f], r.pedidos); });
    acoes[a] = { pedidos: r.pedidos, media_ms: media(r.total, r.pedidos), maior_ms: r.maior, abas_lidas: media(r.abas, r.pedidos), linhas_lidas: media(r.linhas, r.pedidos), etapas_ms: fases };
  });
  return {
    desde: lista.length ? lista[0].h : '',
    ate: lista.length ? lista[lista.length - 1].h : '',
    acoes: acoes,
    ultimos: lista.slice(-20).map(function (m) { return { acao: m.a, hora: m.h, ms: m.t, etapas: m.f }; }),
  };
}
