// Verificação das conexões com o PNCP e o SEI público (F02/F03, 02/12/2026).
// Ação "conexoes": qualquer pessoa conectada vê o resultado; só o administrador força uma nova verificação.
// O resultado fica guardado 5 minutos, para que muitas pessoas abrindo o sistema não repitam as consultas.

const CHAVE_CACHE_CONEXOES = 'conexoes';
const DURACAO_CACHE_CONEXOES = 300; // segundos

function verificarConexoes(forcar) {
  const cache = CacheService.getScriptCache();
  if (!forcar) {
    const guardado = cache.get(CHAVE_CACHE_CONEXOES);
    if (guardado) return JSON.parse(guardado);
  }
  const chaves = Object.keys(ENDERECOS_CONEXOES);
  const inicio = Date.now();
  let respostas = [];
  try {
    respostas = UrlFetchApp.fetchAll(chaves.map(function (c) {
      return { url: ENDERECOS_CONEXOES[c], muteHttpExceptions: true, followRedirects: true };
    }));
  } catch (e) {
    // fetchAll falha inteiro se um endereço não responder: confere um por um
    respostas = chaves.map(function (c) {
      try {
        return UrlFetchApp.fetch(ENDERECOS_CONEXOES[c], { muteHttpExceptions: true, followRedirects: true });
      } catch (erro) {
        return null;
      }
    });
  }
  const servicos = chaves.map(function (c, i) {
    const r = respostas[i];
    const avaliado = r ? avaliarConexao(c, r.getResponseCode(), r.getContentText()) : avaliarConexao(c, null, '');
    return avaliado;
  });
  const resultado = {
    ok: true,
    tudo_ok: servicos.every(function (s) { return s.ok; }),
    resumo: resumoConexoes(servicos),
    servicos: servicos,
    verificado_em: new Date().toISOString(),
    duracao_ms: Date.now() - inicio,
  };
  cache.put(CHAVE_CACHE_CONEXOES, JSON.stringify(resultado), DURACAO_CACHE_CONEXOES);
  return resultado;
}
