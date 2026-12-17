// Prazos da Portaria Normativa 811/Reitoria/2026 — regras puras (sem APIs do Google).
// Roda no Apps Script (prazos.js) e nos testes do app. Regras: ESPECIFICACAO.md, seção 5.5.
//
// O aparelho NUNCA grava prazos direto: pede ao servidor (ação "prazo"), que confere quem pede, as datas e a
// justificativa, grava e registra no histórico. A data limite não é guardada: é sempre calculada do início, dos
// dias úteis e dos feriados (ou é a data da última prorrogação). A conta é igual à de app/src/dominio/prazos.ts
// (um teste garante).

/**
 * contagem: 'uteis' (depois do início) · 'antes' (dias úteis antes da data) · 'corridos' (dias corridos depois do início;
 * só os 90 dias da instrução são informativos) · 'livre' (a data-limite é informada ao iniciar e fica em prorrogado_para).
 */
const ATOS_PRAZO = {
  abertura: { dias: 3, contagem: 'uteis' },
  instrucao: { dias: 90, contagem: 'corridos' },
  etp: { dias: 15, contagem: 'uteis' },
  tr: { dias: 10, contagem: 'uteis' },
  complementares: { dias: 5, contagem: 'uteis' },
  irp: { dias: 15, contagem: 'uteis' },
  irp_adesao: { dias: 60, contagem: 'corridos' },
  minuta_edital: { dias: 5, contagem: 'uteis' },
  minuta_contrato: { dias: 5, contagem: 'uteis' },
  minuta_ata: { dias: 5, contagem: 'uteis' },
  ajustes: { dias: 5, contagem: 'uteis' },
  orientacao: { dias: 3, contagem: 'antes' },
  fase_externa: { dias: 0, contagem: 'livre' },
  outro: { dias: 5, contagem: 'uteis' },
};

const MIN_JUSTIFICATIVA = 10;
const MAX_TEXTO_PRAZO = 500;
const MAX_DESCRICAO_PRAZO = 120;

/* ---------------- Calendário ---------------- */

/** "AAAA-MM-DD" que existe de verdade (30/02 é recusado). */
function dataPrazoValida(t) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t))) return false;
  const ano = Number(String(t).slice(0, 4));
  if (ano < 2020 || ano > 2100) return false;
  const d = new Date(t + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

/** Soma dias corridos (em UTC, imune a fuso). */
function somarDiasPrazo(data, n) {
  const d = new Date(data + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Domingo de Páscoa (algoritmo de Meeus/Butcher). */
function pascoa(ano) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  const mes = Math.floor(n / 31);
  const dia = (n % 31) + 1;
  return ano + '-' + (mes < 10 ? '0' : '') + mes + '-' + (dia < 10 ? '0' : '') + dia;
}

/** Feriados nacionais (os demais — estaduais, municipais, pontos facultativos, recessos — vêm da lista da CCA). */
function feriadosNacionais(ano) {
  return ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']
    .map(function (d) { return ano + '-' + d; })
    .concat([somarDiasPrazo(pascoa(ano), -2)])
    .sort();
}

/** lista = datas da lista da CCA (objeto {data: true}). */
function ehDiaUtilPrazo(data, lista) {
  const semana = new Date(data + 'T00:00:00Z').getUTCDay();
  if (semana === 0 || semana === 6 || lista[data]) return false;
  return feriadosNacionais(Number(data.slice(0, 4))).indexOf(data) === -1;
}

/** n dias úteis para a frente (n > 0) ou para trás (n < 0), sem contar o próprio dia (Lei 9.784, art. 66). */
function somarDiasUteis(data, n, lista) {
  const passo = n < 0 ? -1 : 1;
  let faltam = Math.abs(n);
  let d = data;
  while (faltam > 0) {
    d = somarDiasPrazo(d, passo);
    if (ehDiaUtilPrazo(d, lista)) faltam--;
  }
  return d;
}

/** Feriados ativos da lista da CCA → {data: true}. */
function mapaFeriados(feriados) {
  const mapa = {};
  (feriados || []).forEach(function (f) { if (f.situacao === 'ativo') mapa[f.id] = true; });
  return mapa;
}

/** Data limite de um prazo: a da última prorrogação ou a calculada. */
function limiteDoPrazo(p, lista) {
  if (p.prorrogado_para) return p.prorrogado_para;
  const a = ATOS_PRAZO[p.ato];
  if (a.contagem === 'livre') return p.inicio; // sem data-limite gravada (não deveria acontecer)
  if (a.contagem === 'corridos') return somarDiasPrazo(p.inicio, a.dias);
  return somarDiasUteis(p.inicio, a.contagem === 'antes' ? -a.dias : a.dias, lista);
}

/* ---------------- Ações ---------------- */

function textoPrazo(t) {
  return String(t === null || t === undefined ? '' : t).trim();
}

function erroPrazo(msg) {
  return { ok: false, erro: msg };
}

function problemaJustificativa(texto) {
  if (texto.length < MIN_JUSTIFICATIVA) return 'Escreva a justificativa (pelo menos ' + MIN_JUSTIFICATIVA + ' letras).';
  if (texto.length > MAX_TEXTO_PRAZO) return 'Justificativa longa demais (até ' + MAX_TEXTO_PRAZO + ' letras).';
  return '';
}

/**
 * Ação "prazo" { op, … } — só a Coordenação (nível Coordenação, Administrador ou substituto em exercício).
 * ctx: { banco: {listar(entidade), gravar(entidade, registro)}, coordena, usuario (nome), agora, hoje, novoId() }.
 */
function executarPrazo(ctx, req) {
  if (!ctx.coordena) return { ok: false, erro: 'Só a Coordenação altera os prazos.', codigo: 403 };
  if (!Object.prototype.hasOwnProperty.call(OPERACOES_PRAZO, String(req.op))) return erroPrazo('Operação desconhecida.');
  return OPERACOES_PRAZO[req.op](ctx, req);
}

function registrarHistoricoPrazo(ctx, p, tipo, de, para, motivo) {
  ctx.banco.gravar('prazos_historico', {
    id: ctx.novoId(), contratacao: p.contratacao, prazo: p.id, ato: p.ato, data: ctx.agora, usuario: ctx.usuario, tipo: tipo,
    de: de || '', para: para || '', motivo: motivo || '', criado_em: ctx.agora, atualizado_em: ctx.agora,
  });
}

function copiaDoPrazo(ctx, p, mudancas) {
  const r = {};
  Object.keys(p).forEach(function (k) { r[k] = p[k]; });
  Object.keys(mudancas).forEach(function (k) { r[k] = mudancas[k]; });
  r.atualizado_em = ctx.agora;
  return r;
}

function acharPrazo(ctx, id) {
  return ctx.banco.listar('prazos').filter(function (p) { return p.id === id && p.situacao === 'ativo'; })[0] || null;
}

/** Prazo ativo do mesmo ato, na mesma demanda e na mesma linha. */
function prazoDoAto(ctx, contratacao, linha, ato) {
  return ctx.banco.listar('prazos').filter(function (p) {
    return p.situacao === 'ativo' && p.contratacao === contratacao && p.linha === linha && p.ato === ato;
  })[0] || null;
}

function problemaDoInicio(ctx, ato, inicio) {
  if (!dataPrazoValida(inicio)) return 'Data de início inválida.';
  // A única data futura que faz sentido é a do certame (art. 15)
  if (ato !== 'orientacao' && inicio > ctx.hoje) return 'A data de início não pode ser futura.';
  return '';
}

function criarPrazo(ctx, c, ato, linha, descricao, inicio, limite) {
  const p = {
    id: ctx.novoId(), contratacao: c.id, ano: c.ano, linha: linha, ato: ato, descricao: descricao, inicio: inicio,
    prorrogado_para: limite || '', entregue_em: '', justificativa: '', situacao: 'ativo', criado_em: ctx.agora, atualizado_em: ctx.agora,
  };
  ctx.banco.gravar('prazos', p);
  registrarHistoricoPrazo(ctx, p, 'inicio', '', inicio, descricao);
  return p;
}

function mudarInicioPrazo(ctx, p, inicio) {
  const lista = mapaFeriados(ctx.banco.listar('feriados'));
  const novo = copiaDoPrazo(ctx, p, { inicio: inicio });
  // Prorrogação que ficou antes da nova data calculada deixa de ter efeito
  const calculado = limiteDoPrazo(copiaDoPrazo(ctx, novo, { prorrogado_para: '' }), lista);
  if (novo.prorrogado_para && novo.prorrogado_para <= calculado) novo.prorrogado_para = '';
  ctx.banco.gravar('prazos', novo);
  registrarHistoricoPrazo(ctx, p, 'correcao_inicio', p.inicio, inicio, '');
  return novo;
}

const OPERACOES_PRAZO = {
  /** Começa um prazo. A portaria da equipe (ato "etp") começa também os 90 dias. */
  iniciar: function (ctx, req) {
    if (!Object.prototype.hasOwnProperty.call(ATOS_PRAZO, String(req.ato)) || req.ato === 'instrucao') return erroPrazo('Prazo desconhecido.');
    const c = ctx.banco.listar('contratacoes').filter(function (x) { return x.id === req.contratacao; })[0];
    if (!c) return erroPrazo('Demanda não encontrada.');
    const linha = req.linha === undefined ? 1 : Number(req.linha);
    if (!(linha >= 1 && linha <= 99 && Math.floor(linha) === linha)) return erroPrazo('Linha inválida.');
    const descricao = req.ato === 'outro' ? textoPrazo(req.descricao) : '';
    if (req.ato === 'outro' && descricao.length < 3) return erroPrazo('Escreva qual é o ato (ex.: autorização do ETP).');
    if (descricao.length > MAX_DESCRICAO_PRAZO) return erroPrazo('Descrição longa demais (até ' + MAX_DESCRICAO_PRAZO + ' letras).');
    const problema = problemaDoInicio(ctx, req.ato, req.inicio);
    if (problema) return erroPrazo(problema);
    // Data-limite livre (fase externa): informada por quem inicia, depois do início
    const livre = ATOS_PRAZO[req.ato].contagem === 'livre';
    if (livre && !dataPrazoValida(req.limite)) return erroPrazo('Informe a data-limite.');
    if (livre && req.limite <= req.inicio) return erroPrazo('A data-limite precisa ser depois do início.');
    if (req.ato !== 'outro' && prazoDoAto(ctx, c.id, linha, req.ato)) return erroPrazo('Este prazo já foi iniciado nesta demanda.');
    const p = criarPrazo(ctx, c, req.ato, linha, descricao, req.inicio, livre ? req.limite : '');
    if (req.ato === 'etp' && !prazoDoAto(ctx, c.id, linha, 'instrucao')) criarPrazo(ctx, c, 'instrucao', linha, '', req.inicio);
    return { ok: true, prazo: p };
  },

  corrigir_inicio: function (ctx, req) {
    const p = acharPrazo(ctx, req.id);
    if (!p) return erroPrazo('Prazo não encontrado.');
    if (p.ato === 'instrucao') return erroPrazo('Os 90 dias seguem a portaria da equipe: corrija a data da portaria.');
    const problema = problemaDoInicio(ctx, p.ato, req.inicio);
    if (problema) return erroPrazo(problema);
    if (p.entregue_em && p.ato !== 'orientacao' && p.entregue_em < req.inicio) return erroPrazo('O início não pode ser depois da entrega.');
    if (p.inicio === req.inicio) return { ok: true, prazo: p };
    if (ATOS_PRAZO[p.ato].contagem === 'livre' && req.inicio >= p.prorrogado_para) return erroPrazo('O início precisa ser antes da data-limite.');
    const novo = mudarInicioPrazo(ctx, p, req.inicio);
    const instrucao = p.ato === 'etp' ? prazoDoAto(ctx, p.contratacao, p.linha, 'instrucao') : null;
    if (instrucao) mudarInicioPrazo(ctx, instrucao, req.inicio);
    return { ok: true, prazo: novo };
  },

  entregar: function (ctx, req) {
    const p = acharPrazo(ctx, req.id);
    if (!p) return erroPrazo('Prazo não encontrado.');
    if (!dataPrazoValida(req.data)) return erroPrazo('Data de entrega inválida.');
    if (req.data > ctx.hoje) return erroPrazo('A data de entrega não pode ser futura.');
    if (p.ato !== 'orientacao' && req.data < p.inicio) return erroPrazo('A entrega não pode ser antes do início do prazo.');
    const novo = copiaDoPrazo(ctx, p, { entregue_em: req.data });
    ctx.banco.gravar('prazos', novo);
    registrarHistoricoPrazo(ctx, p, 'entrega', p.entregue_em, req.data, '');
    return { ok: true, prazo: novo };
  },

  reabrir: function (ctx, req) {
    const p = acharPrazo(ctx, req.id);
    if (!p) return erroPrazo('Prazo não encontrado.');
    if (!p.entregue_em) return erroPrazo('Este prazo já está em aberto.');
    const novo = copiaDoPrazo(ctx, p, { entregue_em: '' });
    ctx.banco.gravar('prazos', novo);
    registrarHistoricoPrazo(ctx, p, 'reabertura', p.entregue_em, '', '');
    return { ok: true, prazo: novo };
  },

  /** Prorrogação (art. 9º): nova data e justificativa obrigatória; vale também para os 90 dias. */
  prorrogar: function (ctx, req) {
    const p = acharPrazo(ctx, req.id);
    if (!p) return erroPrazo('Prazo não encontrado.');
    if (p.entregue_em) return erroPrazo('Este prazo já foi entregue.');
    if (!dataPrazoValida(req.nova)) return erroPrazo('Informe a nova data.');
    const atual = limiteDoPrazo(p, mapaFeriados(ctx.banco.listar('feriados')));
    if (req.nova <= atual) return erroPrazo('A nova data precisa ser depois da atual (' + atual.split('-').reverse().join('/') + ').');
    const motivo = textoPrazo(req.motivo);
    const problema = problemaJustificativa(motivo);
    if (problema) return erroPrazo(problema);
    const novo = copiaDoPrazo(ctx, p, { prorrogado_para: req.nova, justificativa: '' });
    ctx.banco.gravar('prazos', novo);
    registrarHistoricoPrazo(ctx, p, 'prorrogacao', atual, req.nova, motivo);
    return { ok: true, prazo: novo };
  },

  /** Justifica um atraso sem mudar a data (sai da contagem de pendências). */
  justificar: function (ctx, req) {
    const p = acharPrazo(ctx, req.id);
    if (!p) return erroPrazo('Prazo não encontrado.');
    const limite = limiteDoPrazo(p, mapaFeriados(ctx.banco.listar('feriados')));
    if (p.ato === 'instrucao' || p.entregue_em || limite >= ctx.hoje) return erroPrazo('Só se justifica um prazo atrasado.');
    const motivo = textoPrazo(req.motivo);
    const problema = problemaJustificativa(motivo);
    if (problema) return erroPrazo(problema);
    const novo = copiaDoPrazo(ctx, p, { justificativa: motivo });
    ctx.banco.gravar('prazos', novo);
    registrarHistoricoPrazo(ctx, p, 'justificativa', limite, '', motivo);
    return { ok: true, prazo: novo };
  },

  /** Iniciado por engano: sai da tela (nada é apagado da planilha). */
  excluir: function (ctx, req) {
    const p = acharPrazo(ctx, req.id);
    if (!p) return erroPrazo('Prazo não encontrado.');
    if (p.ato === 'instrucao') return erroPrazo('Os 90 dias seguem a portaria da equipe: exclua o prazo do ETP.');
    const excluir = function (x) {
      ctx.banco.gravar('prazos', copiaDoPrazo(ctx, x, { situacao: 'excluido' }));
      registrarHistoricoPrazo(ctx, x, 'exclusao', x.inicio, '', x.descricao);
    };
    excluir(p);
    const instrucao = p.ato === 'etp' ? prazoDoAto(ctx, p.contratacao, p.linha, 'instrucao') : null;
    if (instrucao) excluir(instrucao);
    return { ok: true };
  },

  /** Campo "Ação / cobrança": um por demanda. */
  acao: function (ctx, req) {
    const c = ctx.banco.listar('contratacoes').filter(function (x) { return x.id === req.contratacao; })[0];
    if (!c) return erroPrazo('Demanda não encontrada.');
    const texto = textoPrazo(req.texto);
    if (texto.length > MAX_TEXTO_PRAZO) return erroPrazo('Texto longo demais (até ' + MAX_TEXTO_PRAZO + ' letras).');
    const antes = ctx.banco.listar('prazos_acoes').filter(function (a) { return a.id === c.id; })[0];
    ctx.banco.gravar('prazos_acoes', {
      id: c.id, ano: c.ano, acao: texto, usuario: ctx.usuario, criado_em: antes ? antes.criado_em : ctx.agora, atualizado_em: ctx.agora,
    });
    return { ok: true };
  },

  /** Lista de feriados da CCA (id = data). */
  feriado: function (ctx, req) {
    if (!dataPrazoValida(req.data)) return erroPrazo('Data inválida.');
    const nome = textoPrazo(req.nome);
    if (nome.length < 3 || nome.length > MAX_DESCRICAO_PRAZO) return erroPrazo('Escreva o nome do feriado (3 a ' + MAX_DESCRICAO_PRAZO + ' letras).');
    const antes = ctx.banco.listar('feriados').filter(function (f) { return f.id === req.data; })[0];
    ctx.banco.gravar('feriados', {
      id: req.data, nome: nome, situacao: 'ativo', usuario: ctx.usuario, criado_em: antes ? antes.criado_em : ctx.agora, atualizado_em: ctx.agora,
    });
    return { ok: true };
  },

  excluir_feriado: function (ctx, req) {
    const antes = ctx.banco.listar('feriados').filter(function (f) { return f.id === req.data && f.situacao === 'ativo'; })[0];
    if (!antes) return erroPrazo('Feriado não encontrado.');
    ctx.banco.gravar('feriados', copiaDoPrazo(ctx, antes, { situacao: 'excluido', usuario: ctx.usuario }));
    return { ok: true };
  },
};

if (typeof module !== 'undefined') {
  module.exports = {
    ATOS_PRAZO: ATOS_PRAZO,
    dataPrazoValida: dataPrazoValida,
    feriadosNacionais: feriadosNacionais,
    somarDiasUteis: somarDiasUteis,
    mapaFeriados: mapaFeriados,
    limiteDoPrazo: limiteDoPrazo,
    executarPrazo: executarPrazo,
  };
}
