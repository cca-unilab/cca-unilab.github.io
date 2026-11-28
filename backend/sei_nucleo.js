// Link do SEI (pesquisa pública) na ficha da contratação — regras puras (sem APIs do Google).
// Roda no Apps Script (sei.js) e nos testes do app. Regras: ESPECIFICACAO.md, seção 7 ("SEI — pesquisa pública").
//
// LGPD: do teste guardamos SÓ a data, o resultado, o número do processo lido no cabeçalho e um aviso curto
// escrito pelo próprio sistema. Nunca o texto dos andamentos/protocolos (podem ter nome e e-mail de fornecedor).

/** Único endereço aceito: a página do processo na pesquisa pública do SEI da Unilab. */
const PREFIXO_LINK_SEI = 'https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_processo_exibir.php?';
const MAX_LINK_SEI = 1000;
/** Depois do "?": só letras, números e os sinais usados nos parâmetros (sem espaço, aspas, # ou <>). */
const PARAMETROS_SEI = /^[A-Za-z0-9_\-.~=&%]+$/;

/** Texto que só aparece na página válida do processo. */
const MARCA_PAGINA_SEI = 'Lista de Andamentos';

const RESULTADOS_SEI = ['abriu', 'nao_abriu', 'divergente'];

/** '' = válido; senão, o motivo (em português simples). Link vazio é válido (campo não preenchido). */
function problemaDoLinkSei(link) {
  const t = String(link || '').trim();
  if (!t) return '';
  if (t.length > MAX_LINK_SEI) return 'Link longo demais.';
  if (t.indexOf(PREFIXO_LINK_SEI) !== 0) {
    return 'Use o link da página do processo na pesquisa pública do SEI da Unilab (começa com https://sei.unilab.edu.br/sei/modulos/pesquisa/…).';
  }
  const parametros = t.slice(PREFIXO_LINK_SEI.length);
  if (!parametros || !PARAMETROS_SEI.test(parametros)) return 'O link tem caracteres que não são aceitos. Copie de novo da barra de endereços.';
  return '';
}

/** "23282.007674/2026-69" → "23282007674202669" (para comparar sem pontos e traços). */
function soDigitos(processo) {
  return String(processo || '').replace(/\D/g, '');
}

/** Número do processo no cabeçalho da página (tabela tblCabecalho); '' se não achar. */
function processoDaPaginaSei(html) {
  const t = String(html || '');
  const inicio = t.search(/<table[^>]*id=["']?tblCabecalho/i);
  if (inicio === -1) return '';
  const fim = t.indexOf('</table>', inicio);
  const tabela = t.slice(inicio, fim === -1 ? inicio + 3000 : fim);
  const m = tabela.match(/\d{5}\.\d{6}\/\d{4}-\d{2}/);
  return m ? m[0] : '';
}

/**
 * Resposta do SEI → resultado do teste.
 * codigo = código HTTP; html = página; processoFicha = "Processo de contratação" da ficha.
 * Devolve { resultado: 'abriu' | 'nao_abriu' | 'divergente', processo, detalhe }.
 */
function analisarPaginaSei(codigo, html, processoFicha) {
  if (codigo !== 200) {
    return { resultado: 'nao_abriu', processo: '', detalhe: 'O SEI respondeu com o código ' + codigo + '.' };
  }
  if (String(html || '').indexOf(MARCA_PAGINA_SEI) === -1) {
    return { resultado: 'nao_abriu', processo: '', detalhe: 'A página que voltou não é a do processo (link expirado, inválido ou pedindo captcha).' };
  }
  const processo = processoDaPaginaSei(html);
  if (!processo) return { resultado: 'abriu', processo: '', detalhe: 'Abriu, mas não encontrei o número do processo no cabeçalho da página.' };
  if (!soDigitos(processoFicha)) return { resultado: 'abriu', processo: processo, detalhe: 'A ficha ainda não tem "Processo de contratação" para comparar.' };
  if (soDigitos(processoFicha) !== soDigitos(processo)) {
    return { resultado: 'divergente', processo: processo, detalhe: 'O link é do processo ' + processo + ', mas a ficha diz ' + String(processoFicha).trim() + '.' };
  }
  return { resultado: 'abriu', processo: processo, detalhe: '' };
}

/** Registro "em branco" da entidade sei (mesmos campos de RegistroSei em app/src/dominio/tipos.ts). */
function seiVazio(id, ano) {
  return { id: id, ano: Number(ano) || 0, link: '', teste_em: '', teste_resultado: '', teste_processo: '', teste_detalhe: '', criado_em: '', atualizado_em: '' };
}

/** Registro com o resultado de um teste (feito agora). */
function seiComTeste(registro, analise, agora) {
  const r = {};
  Object.keys(registro).forEach(function (k) { r[k] = registro[k]; });
  r.teste_em = agora;
  r.teste_resultado = analise.resultado;
  r.teste_processo = analise.processo;
  r.teste_detalhe = analise.detalhe;
  r.atualizado_em = agora;
  return r;
}

if (typeof module !== 'undefined') {
  module.exports = {
    PREFIXO_LINK_SEI: PREFIXO_LINK_SEI,
    RESULTADOS_SEI: RESULTADOS_SEI,
    problemaDoLinkSei: problemaDoLinkSei,
    processoDaPaginaSei: processoDaPaginaSei,
    analisarPaginaSei: analisarPaginaSei,
    seiVazio: seiVazio,
    seiComTeste: seiComTeste,
  };
}
