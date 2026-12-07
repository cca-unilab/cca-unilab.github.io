// Visão de visitante (F14, 07/12/2026): pedido público, SEM login (o app da Web aceita chamadas anônimas e roda com a
// conta da CCA, então o visitante não autoriza nada). Só devolve o que publico_nucleo.js libera.

const CHAVE_CACHE_PUBLICO = 'publico_calendario';
const CACHE_PUBLICO_SEGUNDOS = 300; // 5 minutos: aguenta muitas visitas sem ler a planilha a cada uma

/** Atende os pedidos públicos (acao começa com "publico_"). Chamado em doPost antes de exigir a sessão. */
function atenderPublico(req) {
  if (req.acao !== 'publico_calendario') return { ok: false, erro: 'Pedido desconhecido.' };
  const cache = CacheService.getScriptCache();
  const guardado = cache.get(CHAVE_CACHE_PUBLICO);
  if (guardado) return JSON.parse(guardado);
  const planilha = abrirPlanilha();
  const ler = function (entidade) {
    const aba = planilha.getSheetByName(ESQUEMA[entidade].aba);
    if (!aba || aba.getLastRow() < 2) return [];
    const valores = linhasLidas(aba.getRange(2, 1, aba.getLastRow() - 1, ESQUEMA[entidade].campos.length).getDisplayValues());
    return valores.map(function (l) { return linhaParaRegistro(entidade, l); });
  };
  const resposta = calendarioPublico(
    { contratacoes: ler('contratacoes'), fichas: ler('fichas'), linhas: ler('linhas') },
    anoEmUsoVirada(ler('viradas')),
  );
  try {
    cache.put(CHAVE_CACHE_PUBLICO, JSON.stringify(resposta), CACHE_PUBLICO_SEGUNDOS);
  } catch (e) {
    /* resposta maior que o limite do cache (100 KB): só não guarda */
  }
  return resposta;
}
