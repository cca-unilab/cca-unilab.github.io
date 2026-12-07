// Visão de visitante (F14, 07/12/2026): o que o servidor entrega SEM login. JavaScript puro (testado no app).
//
// Só os campos da lista do Calendário de Contratações (ESPECIFICACAO.md, seção 6): PGC, ano, objeto, categoria e
// situação no PNCP da contratação; prioridade, ordem, status e UD da ficha; a etapa da linha de produção.
// NUNCA sai daqui: nomes de servidores (integrantes), processos do SEI, valores, observações, prazos, agenda, CPF, SIAPE.

/** Campos liberados ao visitante, por entidade. ► Antes de acrescentar um campo, confirme com o usuário (LGPD). */
const CAMPOS_PUBLICOS = {
  contratacoes: ['id', 'pgc', 'ano', 'objeto', 'categoria', 'situacao_pncp'],
  fichas: ['id', 'prioridade', 'ordem', 'status', 'ud'],
  linhas: ['contratacao', 'linha', 'etapa'],
};

function soCampos(registro, campos) {
  const r = {};
  campos.forEach(function (c) { r[c] = registro[c]; });
  return r;
}

/**
 * Resposta pública do Calendário. registros = { contratacoes, fichas, linhas } (já lidos da planilha); anoEmUso = o ano
 * em que as telas abrem (anoEmUsoVirada, virada_nucleo.js). Devolve as listas só com os campos liberados.
 */
function calendarioPublico(registros, anoEmUso) {
  const r = registros || {};
  return {
    ok: true,
    ano_em_uso: anoEmUso,
    contratacoes: (r.contratacoes || []).map(function (c) { return soCampos(c, CAMPOS_PUBLICOS.contratacoes); }),
    fichas: (r.fichas || []).map(function (f) { return soCampos(f, CAMPOS_PUBLICOS.fichas); }),
    // Só a linha 1 de cada contratação (é a que o Calendário mostra)
    linhas: (r.linhas || []).filter(function (l) { return Number(l.linha) === 1; })
      .map(function (l) { return soCampos(l, CAMPOS_PUBLICOS.linhas); }),
  };
}

if (typeof module !== 'undefined') {
  module.exports = { CAMPOS_PUBLICOS: CAMPOS_PUBLICOS, calendarioPublico: calendarioPublico };
}
