// Visão de visitante (F14, 07/12/2026): pedido público, SEM login (o app da Web aceita chamadas anônimas e roda com a
// conta da CCA, então o visitante não autoriza nada). Só devolve o que publico_nucleo.js libera.

const CACHE_PUBLICO_SEGUNDOS = 300; // 5 minutos: aguenta muitas visitas sem ler a planilha a cada uma

/** Pedidos públicos aceitos: o que cada um lê da planilha e como monta a resposta (só campos liberados). */
const PEDIDOS_PUBLICOS = {
  publico_calendario: {
    entidades: ['contratacoes', 'fichas', 'linhas', 'viradas'],
    montar: function (r, ano) { return calendarioPublico(r, ano); },
  },
  // Painéis CCA (09/12/2026): números e gráficos do ano, sem o valor pesquisado
  publico_paineis: {
    entidades: ['contratacoes', 'fichas'],
    montar: function (r, ano) { return paineisPublico(r, ano); },
  },
};

/** Atende os pedidos públicos (acao começa com "publico_"). Chamado em doPost antes de exigir a sessão. */
function atenderPublico(req) {
  const pedido = Object.prototype.hasOwnProperty.call(PEDIDOS_PUBLICOS, req.acao) ? PEDIDOS_PUBLICOS[req.acao] : null;
  if (!pedido) return { ok: false, erro: 'Pedido desconhecido.' };
  const cache = CacheService.getScriptCache();
  const guardado = cache.get(req.acao);
  if (guardado) return JSON.parse(guardado);
  const planilha = abrirPlanilha();
  const ler = function (entidade) {
    const aba = planilha.getSheetByName(ESQUEMA[entidade].aba);
    if (!aba || aba.getLastRow() < 2) return [];
    const valores = linhasLidas(aba.getRange(2, 1, aba.getLastRow() - 1, ESQUEMA[entidade].campos.length).getDisplayValues());
    return valores.map(function (l) { return linhaParaRegistro(entidade, l); });
  };
  const registros = {};
  pedido.entidades.forEach(function (e) { registros[e] = ler(e); });
  const resposta = pedido.montar(registros, anoEmUsoVirada(ler('viradas')));
  try {
    cache.put(req.acao, JSON.stringify(resposta), CACHE_PUBLICO_SEGUNDOS);
  } catch (e) {
    /* resposta maior que o limite do cache (100 KB): só não guarda */
  }
  return resposta;
}
