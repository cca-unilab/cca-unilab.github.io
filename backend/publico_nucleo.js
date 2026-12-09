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
    // Prévia da virada (09/12/2026): o calendário do ano seguinte já mostra as demandas anotadas "Continua em…".
    // Só as anotações ainda não viradas e só os campos da ligação (nada de quem anotou).
    viradas: (r.viradas || []).filter(function (v) { return v.tipo === 'ano' || (v.tipo === 'demanda' && v.decisao === 'levar' && !v.feita_em); })
      .map(function (v) { return soCampos(v, ['id', 'tipo', 'ano', 'destino', 'decisao', 'feita_em']); }),
  };
}

/**
 * Painéis CCA (09/12/2026, ESPECIFICACAO.md, seção 8): campos dos números e gráficos do ano. Decidido pelo usuário:
 * o visitante vê o valor ESTIMADO (público no PNCP) e o HOMOLOGADO, mas nunca o valor PESQUISADO (o orçamento pode ser
 * sigiloso até o fim da disputa — Lei 14.133, art. 24). Nada de nomes, processos, observações nem número do DFD.
 */
const CAMPOS_PAINEIS = {
  contratacoes: ['id', 'pgc', 'ano', 'objeto', 'categoria', 'situacao_pncp', 'valor_estimado', 'previsao_inicio'],
  fichas: ['id', 'prioridade', 'status', 'ud', 'modalidade', 'valor_homologado'],
};

/** Resposta pública dos Painéis CCA. registros = { contratacoes, fichas }. */
function paineisPublico(registros, anoEmUso) {
  const r = registros || {};
  return {
    ok: true,
    ano_em_uso: anoEmUso,
    contratacoes: (r.contratacoes || []).map(function (c) { return soCampos(c, CAMPOS_PAINEIS.contratacoes); }),
    fichas: (r.fichas || []).map(function (f) { return soCampos(f, CAMPOS_PAINEIS.fichas); }),
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    CAMPOS_PUBLICOS: CAMPOS_PUBLICOS, calendarioPublico: calendarioPublico,
    CAMPOS_PAINEIS: CAMPOS_PAINEIS, paineisPublico: paineisPublico,
  };
}
