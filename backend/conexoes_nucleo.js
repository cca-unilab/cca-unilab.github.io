// Verificação das conexões com as APIs externas (F02/F03, 02/12/2026): regras puras, usadas também nos testes.
// O servidor (conexoes.js) busca as páginas; aqui se decide se cada resposta indica que o serviço está no ar.

/** Endereços conferidos: o plano da UASG no PNCP e a página de pesquisa pública do SEI. */
const ENDERECOS_CONEXOES = {
  pncp: 'https://pncp.gov.br/api/pncp/v1/orgaos/12397930000100/pca/158565/' + new Date().getFullYear() + '/sequenciaisplano',
  sei: 'https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_processo_pesquisar.php?acao_externa=protocolo_pesquisar&acao_origem_externa=protocolo_pesquisar&id_orgao_acesso_externo=0',
};
const NOMES_CONEXOES = { pncp: 'PNCP', sei: 'SEI público' };

/**
 * Uma resposta → { nome, ok, erro }. PNCP: código 200 (ou 204, plano ainda vazio).
 * SEI: código 200 e a página de pesquisa reconhecível (um aviso de manutenção também volta com 200).
 */
function avaliarConexao(chave, codigo, texto) {
  const nome = NOMES_CONEXOES[chave] || chave;
  if (codigo === null || codigo === undefined) return { nome: nome, ok: false, erro: 'Sem resposta' };
  if (chave === 'pncp') return codigo === 200 || codigo === 204 ? { nome: nome, ok: true, erro: '' } : { nome: nome, ok: false, erro: 'Respondeu com o código ' + codigo };
  if (codigo !== 200) return { nome: nome, ok: false, erro: 'Respondeu com o código ' + codigo };
  if (!/pesquis/i.test(String(texto || ''))) return { nome: nome, ok: false, erro: 'A página de pesquisa não apareceu (o SEI pode estar em manutenção)' };
  return { nome: nome, ok: true, erro: '' };
}

/** Frase da tela inicial a partir dos serviços conferidos. */
function resumoConexoes(servicos) {
  const falhas = servicos.filter(function (s) { return !s.ok; }).map(function (s) { return s.nome; });
  if (!falhas.length) return servicos.map(function (s) { return s.nome; }).join(' e ') + ' conectados';
  return 'Problema de conexão com o ' + falhas.join(' e com o ') + '. Verifique novamente mais tarde.';
}

if (typeof module !== 'undefined') {
  module.exports = { ENDERECOS_CONEXOES: ENDERECOS_CONEXOES, avaliarConexao: avaliarConexao, resumoConexoes: resumoConexoes };
}
