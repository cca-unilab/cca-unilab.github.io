// Linha de produção: a etapa de cada processo — regras puras (sem APIs do Google).
// Roda no Apps Script (linha.js) e nos testes do app. Regras: ESPECIFICACAO.md, seção 5 ("Tela Linha de produção").
//
// O aparelho NUNCA grava a etapa direto: pede ao servidor (ação "linha"), que confere quem pede, a lista do
// obrigatório e o motivo, grava, ajusta o Status da ficha e registra no histórico. As definições abaixo são
// iguais às de app/src/dominio/linha.ts (um teste garante).

const DILIC_SAD = ['DILIC', 'SAD'];
const ETAPA_CONCLUIDA = 9;

/** Etapas de 5.1 e quem faz (DILIC e SAD têm as mesmas permissões). */
const ETAPAS_LINHA = {
  1: { rotulo: 'Abertura', areas: ['CCA'], status: '1 - Em planejamento' },
  2: { rotulo: 'Planejamento', areas: ['DAPC'], status: '1 - Em planejamento' },
  3: { rotulo: 'Preparação', areas: ['DILIC', 'SAD', 'DCCA'], status: '2 - Preparação' },
  4: { rotulo: 'Análise Jurídica', areas: ['CCA'], status: '2 - Preparação' },
  5: { rotulo: 'Ajustes finais', areas: ['CCA', 'DCCA'], status: '2 - Preparação' },
  6: { rotulo: 'Seleção do fornecedor', areas: DILIC_SAD, status: '3 - Seleção de fornecedor' },
  7: { rotulo: 'Empenho', areas: ['DCCA'], status: '3 - Seleção de fornecedor' },
  8: { rotulo: 'Formalização', areas: ['DCCA'], status: '3 - Seleção de fornecedor' },
  9: { rotulo: 'Concluída', areas: [], status: '4 - Concluído' },
};

/** Caminhos de 5.2: as etapas por onde o processo passa. */
const CAMINHOS_LINHA = {
  licitacao: { rotulo: 'Licitação com contrato', etapas: [1, 2, 3, 4, 5, 6, 7, 8], disputa: true },
  srp: { rotulo: 'Registro de preços', etapas: [1, 2, 3, 4, 5, 6, 8], disputa: true },
  dispensa_eletronica: { rotulo: 'Dispensa eletrônica por valor', etapas: [1, 2, 3, 6, 7, 8], disputa: true },
  direta: { rotulo: 'Contratação direta sem disputa, com contrato', etapas: [1, 2, 3, 4, 5, 6, 7, 8], disputa: false },
  empenho: { rotulo: 'Só com empenho', etapas: [1, 2, 6, 7, 8], disputa: false },
};

const FECHO_LINHA = {
  licitacao: 'Contrato assinado',
  direta: 'Contrato assinado',
  srp: 'Ata assinada',
  empenho: 'Extrato do empenho publicado',
  dispensa_eletronica: 'Contrato assinado ou, só com empenho, extrato publicado',
};

/**
 * A lista do obrigatório de uma etapa, conforme o caminho (coluna "Sai quando" de 5.1).
 * essencial: não aceita "não se aplica" (sem ele a etapa não termina; a Coordenação pode pular a etapa).
 */
function itensDaEtapa(caminho, etapa) {
  const c = CAMINHOS_LINHA[caminho];
  if (!c) return [];
  const item = function (chave, rotulo, areas, essencial) {
    return { chave: chave, rotulo: rotulo, areas: areas, essencial: !!essencial };
  };
  switch (etapa) {
    case 1:
      return [item('portaria', 'Portaria da equipe de planejamento publicada', ['CCA'], true)];
    case 2:
      return [
        item('etp', 'ETP', ['DAPC']),
        item('mapa', 'Mapa de riscos', ['DAPC']),
        item('pesquisa', 'Pesquisa de preços', ['DAPC']),
        item('dotacao', 'Dotação orçamentária', ['DAPC']),
        item('tr', 'TR', ['DAPC']),
        item('lista', 'Lista de verificação', ['DAPC']),
        item('autoriza_etp_tr', 'Autorização do ETP/TR', ['DAPC']),
        item('autoriza_contratacao', 'Autorização da contratação (PROADI ou Reitoria)', ['DAPC']),
      ];
    case 3:
      return (c.disputa ? [item('minuta_edital', 'Minuta do edital ou aviso', DILIC_SAD)] : []).concat([
        item('minuta_contrato', caminho === 'srp' ? 'Minuta da ata' : 'Minuta do contrato', ['DCCA']),
      ]);
    case 4:
      return [item('parecer', 'Parecer da AGU ou Atestado de Conformidade', ['CCA'], true)];
    case 5:
      return [
        item('manifestacao', 'Manifestação da CCA sobre os ajustes', ['CCA']),
        item('tr_final', 'TR final (sem marcações)', ['CCA']),
        item('minutas_revistas', 'Minutas revistas', ['DCCA']),
      ];
    case 6:
      return c.disputa
        ? [
            item('publicado', 'Edital ou aviso publicado', DILIC_SAD),
            item('sessao', 'Sessão realizada', DILIC_SAD),
            item('homologacao', 'Homologação com item vencedor', DILIC_SAD, true),
            item('valor', 'Valor homologado lançado na ficha', DILIC_SAD),
          ]
        : [item('publicacao', 'Autorização publicada no PNCP', DILIC_SAD, true)];
    case 7:
      return [item('nota', 'Nota de empenho emitida', ['DCCA'], true)];
    case 8:
      return [item('fecho', FECHO_LINHA[caminho], ['DCCA'], true)];
    default:
      return [];
  }
}

const MIN_MOTIVO_LINHA = 10;
const MAX_MOTIVO_LINHA = 500;

/* ---------------- Ficha: o Status segue a etapa ---------------- */

/**
 * Gravação da ficha vinda do app (Demandas): depois que a demanda tem etapa, os Status 1 a 4 seguem a etapa.
 * Suspender (5), cancelar (6), voltar ao 0 e retomar (Status da etapa) são livres; o resto mantém o que estava.
 */
function ajustarStatusDaFicha(linhas, ficha, existente) {
  if (!existente || ficha.status === existente.status) return ficha;
  const l = linhas.filter(function (x) { return x.contratacao === ficha.id && x.linha === 1; })[0];
  if (!l) return ficha;
  if (['0', '5', '6'].indexOf(String(ficha.status).charAt(0)) !== -1 || ficha.status === ETAPAS_LINHA[l.etapa].status) return ficha;
  return copiaComLinha(ficha, { status: existente.status });
}

/* ---------------- Ajudas ---------------- */

function copiaComLinha(registro, mudancas) {
  const r = {};
  Object.keys(registro).forEach(function (k) { r[k] = registro[k]; });
  Object.keys(mudancas).forEach(function (k) { r[k] = mudancas[k]; });
  return r;
}

function erroLinha(msg, codigo) {
  return codigo ? { ok: false, erro: msg, codigo: codigo } : { ok: false, erro: msg };
}

function textoLinha(t) {
  return String(t === null || t === undefined ? '' : t).trim();
}

function problemaMotivoLinha(t) {
  if (t.length < MIN_MOTIVO_LINHA) return 'Escreva o motivo (pelo menos ' + MIN_MOTIVO_LINHA + ' letras).';
  if (t.length > MAX_MOTIVO_LINHA) return 'Motivo longo demais (até ' + MAX_MOTIVO_LINHA + ' letras).';
  return '';
}

function dataLinhaValida(t) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t))) return false;
  const ano = Number(String(t).slice(0, 4));
  const d = new Date(t + 'T00:00:00Z');
  return ano >= 2020 && ano <= 2100 && !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

function problemaDataLinha(ctx, data, minimo) {
  if (!dataLinhaValida(data)) return 'Data inválida.';
  if (data > ctx.hoje) return 'A data não pode ser futura.';
  if (minimo && data < minimo) return 'A data não pode ser antes da entrada na etapa (' + minimo.split('-').reverse().join('/') + ').';
  return '';
}

function numeroStatusLinha(ficha) {
  const m = String(ficha ? ficha.status : '').match(/^(\d)/);
  return m ? Number(m[1]) : 0;
}

/** A pessoa é de uma das áreas, ou coordena. DILIC e SAD aparecem sempre juntas nas definições. */
function atuaNaLinha(ctx, areas) {
  return ctx.coordena || areas.some(function (a) { return ctx.areas.indexOf(a) !== -1; });
}

/** Etapa seguinte no caminho (a Concluída, depois da última). */
function proximaEtapaLinha(caminho, etapa) {
  const depois = CAMINHOS_LINHA[caminho].etapas.filter(function (e) { return e > etapa; });
  return depois.length ? depois[0] : ETAPA_CONCLUIDA;
}

function acharLinhaPor(ctx, entidade, id) {
  return ctx.banco.listar(entidade).filter(function (x) { return x.id === id; })[0] || null;
}

function copiaDaLinha(ctx, l, mudancas) {
  const r = copiaComLinha(l, mudancas);
  r.atualizado_em = ctx.agora;
  return r;
}

function registrarHistoricoLinha(ctx, l, tipo, dados) {
  ctx.banco.gravar('linha_historico', {
    id: ctx.novoId(), contratacao: l.contratacao, linha: l.linha, data: ctx.agora, usuario: ctx.usuario, tipo: tipo,
    etapa_de: dados.etapa_de || 0, etapa_para: dados.etapa_para || 0, dia: dados.dia || '', item: dados.item || '',
    de: dados.de || '', para: dados.para || '', motivo: dados.motivo || '', criado_em: ctx.agora, atualizado_em: ctx.agora,
  });
}

/** O Status da ficha passa a ser o da etapa (só a linha 1 muda o Status); renumera as demandas se mudar de seção. */
function aplicarStatusDaLinha(ctx, l) {
  if (l.linha !== 1) return;
  const contratacoes = ctx.banco.listar('contratacoes');
  const c = contratacoes.filter(function (x) { return x.id === l.contratacao; })[0];
  if (!c) return;
  ctx.reposicionar(contratacoes, ctx.banco.listar('fichas'), c, { status: ETAPAS_LINHA[l.etapa].status }).forEach(function (f) {
    ctx.banco.gravar('fichas', copiaComLinha(f, { criado_em: f.criado_em || ctx.agora, atualizado_em: ctx.agora }));
  });
}

/** O documento (número) da última leitura do SEI feita com o link que vale hoje; null se não estiver nela. */
function documentoLido(ctx, contratacao, numero) {
  const sei = acharLinhaPor(ctx, 'sei', contratacao);
  const leitura = acharLinhaPor(ctx, 'sei_leituras', contratacao);
  if (!sei || !leitura || leitura.link !== sei.link) return null;
  return leitura.docs.filter(function (d) { return d.numero === numero; })[0] || null;
}

/** Muda a etapa, grava o histórico e ajusta o Status. */
function mudarEtapaLinha(ctx, l, para, tipo, dia, mudancas, historico) {
  const novo = copiaDaLinha(ctx, l, copiaComLinha({ etapa: para, desde: dia, aguardando_limite: false }, mudancas));
  ctx.banco.gravar('linhas', novo);
  registrarHistoricoLinha(ctx, novo, tipo, copiaComLinha({ etapa_de: l.etapa, etapa_para: para, dia: dia }, historico));
  aplicarStatusDaLinha(ctx, novo);
  return { ok: true, linha: novo };
}

/* ---------------- Ações ---------------- */

const SO_COORDENACAO_LINHA = ['pular', 'caminho', 'corrigir_data', 'acertar_status'];

/**
 * Ação "linha" { op, … }.
 * ctx: { banco: {listar, gravar}, coordena, areas, usuario (nome), agora, hoje, novoId(), reposicionar (fichas_nucleo) }.
 */
function executarLinha(ctx, req) {
  if (!Object.prototype.hasOwnProperty.call(OPERACOES_LINHA, String(req.op))) return erroLinha('Operação desconhecida.');
  if (!ctx.coordena && !ctx.areas.length) return erroLinha('Você não tem permissão para isso.', 403);
  if (req.op === 'registrar') return OPERACOES_LINHA.registrar(ctx, req);
  if (SO_COORDENACAO_LINHA.indexOf(req.op) !== -1 && !ctx.coordena) return erroLinha('Só a Coordenação pode fazer isso.', 403);
  const l = acharLinhaPor(ctx, 'linhas', req.id);
  if (!l) return erroLinha('Processo não encontrado na linha de produção.');
  // Duas pessoas ao mesmo tempo: quem viu a etapa antiga não age sobre a nova
  if (Number(req.etapa) !== l.etapa) return erroLinha('A etapa deste processo mudou. Confira de novo antes de continuar.');
  const ficha = acharLinhaPor(ctx, 'fichas', l.contratacao);
  const n = numeroStatusLinha(ficha);
  if (n === 0 || n === 5 || n === 6) {
    return erroLinha('A demanda está ' + (n === 5 ? 'suspensa' : n === 6 ? 'cancelada' : 'sem processo') + '. A Coordenação precisa retomá-la antes.');
  }
  return OPERACOES_LINHA[req.op](ctx, req, l, ficha);
}

const OPERACOES_LINHA = {
  /** Coloca a demanda na linha (Iniciar Abertura, ou a etapa em que um processo em andamento está). Só a Coordenação. */
  registrar: function (ctx, req) {
    if (!ctx.coordena) return erroLinha('Só a Coordenação coloca a demanda na linha de produção.', 403);
    const c = acharLinhaPor(ctx, 'contratacoes', req.contratacao);
    if (!c) return erroLinha('Demanda não encontrada.');
    const linha = req.linha === undefined ? 1 : Number(req.linha);
    if (!(linha >= 1 && linha <= 99 && Math.floor(linha) === linha)) return erroLinha('Linha inválida.');
    if (!Object.prototype.hasOwnProperty.call(CAMINHOS_LINHA, String(req.caminho))) return erroLinha('Escolha o caminho.');
    const etapa = Number(req.etapa);
    if (CAMINHOS_LINHA[req.caminho].etapas.indexOf(etapa) === -1) return erroLinha('Escolha uma etapa do caminho.');
    const problema = problemaDataLinha(ctx, req.desde, '');
    if (problema) return erroLinha(problema);
    const n = numeroStatusLinha(acharLinhaPor(ctx, 'fichas', c.id));
    if (n >= 4) return erroLinha('A demanda está ' + (n === 4 ? 'concluída' : n === 5 ? 'suspensa' : 'cancelada') + '. Mude o Status em Demandas antes.');
    const id = c.id + '#' + linha;
    const antes = acharLinhaPor(ctx, 'linhas', id);
    // Já na linha: só recomeça se voltou ao Status 0 (processo devolvido, 5.3)
    if (antes && n !== 0) return erroLinha('Esta demanda já está na linha de produção.');
    const novo = {
      id: id, contratacao: c.id, ano: c.ano, linha: linha, caminho: req.caminho, etapa: etapa, desde: req.desde, itens: {},
      aguardando_limite: false, criado_em: antes ? antes.criado_em : ctx.agora, atualizado_em: ctx.agora,
    };
    ctx.banco.gravar('linhas', novo);
    registrarHistoricoLinha(ctx, novo, antes ? 'reinicio' : 'inicio', {
      etapa_de: antes ? antes.etapa : 0, etapa_para: etapa, dia: req.desde, de: antes ? antes.caminho : '', para: req.caminho,
    });
    aplicarStatusDaLinha(ctx, novo);
    return { ok: true, linha: novo };
  },

  /** Marca um item da etapa atual: 'feito', 'na' (não se aplica, com motivo) ou '' (desmarca). */
  marcar: function (ctx, req, l, ficha) {
    const item = itensDaEtapa(l.caminho, l.etapa).filter(function (i) { return i.chave === req.item; })[0];
    if (!item) return erroLinha('Este item não é da etapa atual.');
    if (!atuaNaLinha(ctx, item.areas)) return erroLinha('Este item é de ' + item.areas.join('/') + '.', 403);
    if (['feito', 'na', ''].indexOf(req.situacao) === -1) return erroLinha('Marcação desconhecida.');
    const motivo = req.situacao === 'na' ? textoLinha(req.motivo) : '';
    if (req.situacao === 'na') {
      if (item.essencial) return erroLinha('Sem este item a etapa não termina. Se for o caso, a Coordenação pode pular a etapa.');
      const problema = problemaMotivoLinha(motivo);
      if (problema) return erroLinha(problema);
    }
    if (item.chave === 'valor' && req.situacao === 'feito' && !(ficha && ficha.valor_homologado > 0)) {
      return erroLinha('Lance antes o valor homologado na ficha da demanda.');
    }
    const itens = copiaComLinha(l.itens || {}, {});
    const antes = itens[item.chave] ? itens[item.chave].situacao : '';
    // Documento do SEI (opcional): só um que o servidor leu na lista do processo ("Conferir no SEI")
    const documento = req.situacao === 'feito' ? textoLinha(req.documento) : '';
    const lido = documento ? documentoLido(ctx, l.contratacao, documento) : null;
    if (documento && !lido) return erroLinha('Este documento não está na última leitura do SEI. Confira de novo no SEI.');
    if (lido && lido.inclusao === undefined) return erroLinha('Esta leitura é antiga e não traz a data de inclusão. Toque em "Conferir de novo no SEI".');
    if (req.situacao) itens[item.chave] = { situacao: req.situacao, em: ctx.hoje, por: ctx.usuario, motivo: motivo, documento: documento, incluido_em: lido ? lido.inclusao : '' };
    else delete itens[item.chave];
    const novo = copiaDaLinha(ctx, l, { itens: itens });
    ctx.banco.gravar('linhas', novo);
    registrarHistoricoLinha(ctx, l, 'item', { etapa_de: l.etapa, etapa_para: l.etapa, item: item.chave, de: antes, para: req.situacao, motivo: motivo || (lido ? 'SEI nº ' + documento + (lido.inclusao ? ', incluído em ' + lido.inclusao.split('-').reverse().join('/') : '') : '') });
    return { ok: true, linha: novo };
  },

  /** Conclui a etapa atual: todos os itens marcados, e ao menos um feito (tudo "não se aplica" = pular). */
  concluir: function (ctx, req, l) {
    if (l.etapa === ETAPA_CONCLUIDA) return erroLinha('O processo já está concluído.');
    const def = ETAPAS_LINHA[l.etapa];
    if (!atuaNaLinha(ctx, def.areas)) return erroLinha('Quem conclui esta etapa é ' + def.areas.join('/') + ' ou a Coordenação.', 403);
    const lista = itensDaEtapa(l.caminho, l.etapa);
    const situacao = function (i) { return (l.itens || {})[i.chave] ? l.itens[i.chave].situacao : ''; };
    const faltam = lista.filter(function (i) { return !situacao(i); });
    if (faltam.length) return erroLinha('Falta marcar: ' + faltam.map(function (i) { return i.rotulo; }).join('; ') + '.');
    const feitos = lista.filter(function (i) { return situacao(i) === 'feito'; });
    if (!feitos.length || lista.some(function (i) { return i.essencial && situacao(i) !== 'feito'; })) {
      return erroLinha('Nada foi feito nesta etapa. A Coordenação pode pular a etapa, com o motivo.');
    }
    const problema = problemaDataLinha(ctx, req.data, l.desde);
    if (problema) return erroLinha(problema);
    return mudarEtapaLinha(ctx, l, proximaEtapaLinha(l.caminho, l.etapa), 'conclusao', req.data, {}, {});
  },

  /** Volta para uma etapa anterior do caminho, com motivo; as marcações dela em diante são refeitas. */
  voltar: function (ctx, req, l) {
    if (!atuaNaLinha(ctx, ETAPAS_LINHA[l.etapa].areas)) return erroLinha('Quem volta a etapa é a área que está com o processo ou a Coordenação.', 403);
    const para = Number(req.para);
    if (CAMINHOS_LINHA[l.caminho].etapas.indexOf(para) === -1 || para >= l.etapa) return erroLinha('Escolha uma etapa anterior do caminho.');
    const motivo = textoLinha(req.motivo);
    const problema = problemaMotivoLinha(motivo);
    if (problema) return erroLinha(problema);
    const refazer = {};
    for (let e = para; e < ETAPA_CONCLUIDA; e++) {
      Object.keys(CAMINHOS_LINHA).forEach(function (c) { itensDaEtapa(c, e).forEach(function (i) { refazer[i.chave] = true; }); });
    }
    const itens = {};
    Object.keys(l.itens || {}).forEach(function (k) { if (!refazer[k]) itens[k] = l.itens[k]; });
    return mudarEtapaLinha(ctx, l, para, 'volta', ctx.hoje, { itens: itens }, { motivo: motivo });
  },

  /** Passa adiante sem a lista completa (só a Coordenação). A Formalização não se pula: só conclui com contrato, ata ou extrato. */
  pular: function (ctx, req, l) {
    if (l.etapa >= 8) return erroLinha('A Formalização não pode ser pulada: a conclusão exige contrato, ata ou extrato publicado.');
    const motivo = textoLinha(req.motivo);
    const problema = problemaMotivoLinha(motivo);
    if (problema) return erroLinha(problema);
    return mudarEtapaLinha(ctx, l, proximaEtapaLinha(l.caminho, l.etapa), 'pulo', ctx.hoje, {}, { motivo: motivo });
  },

  /** Troca o caminho (ex.: 40/2026, pregão → inexigibilidade). Se a etapa atual não existe no novo, vai para a seguinte dele. */
  caminho: function (ctx, req, l) {
    if (l.etapa === ETAPA_CONCLUIDA) return erroLinha('O processo já está concluído.');
    if (!Object.prototype.hasOwnProperty.call(CAMINHOS_LINHA, String(req.caminho))) return erroLinha('Escolha o caminho.');
    if (req.caminho === l.caminho) return erroLinha('O processo já está neste caminho.');
    const motivo = textoLinha(req.motivo);
    const problema = problemaMotivoLinha(motivo);
    if (problema) return erroLinha(problema);
    const fica = CAMINHOS_LINHA[req.caminho].etapas.indexOf(l.etapa) !== -1;
    const para = fica ? l.etapa : proximaEtapaLinha(req.caminho, l.etapa);
    const mudancas = { caminho: req.caminho, aguardando_limite: fica && l.aguardando_limite };
    return mudarEtapaLinha(ctx, l, para, 'caminho', fica ? l.desde : ctx.hoje, mudancas, { de: l.caminho, para: req.caminho, motivo: motivo });
  },

  /** Empenho: "aguardando limite orçamentário" é só um aviso; o processo continua na etapa. */
  limite: function (ctx, req, l) {
    if (l.etapa !== 7) return erroLinha('Só no Empenho.');
    if (!atuaNaLinha(ctx, ETAPAS_LINHA[7].areas)) return erroLinha('Quem registra o Empenho é a DCCA ou a Coordenação.', 403);
    const ligado = req.ligado === true;
    if (ligado === l.aguardando_limite) return { ok: true, linha: l };
    const novo = copiaDaLinha(ctx, l, { aguardando_limite: ligado });
    ctx.banco.gravar('linhas', novo);
    registrarHistoricoLinha(ctx, l, 'limite', { etapa_de: 7, etapa_para: 7, para: ligado ? 'sim' : 'nao' });
    return { ok: true, linha: novo };
  },

  /** Corrige a data de entrada na etapa atual. */
  corrigir_data: function (ctx, req, l) {
    const problema = problemaDataLinha(ctx, req.desde, '');
    if (problema) return erroLinha(problema);
    if (req.desde === l.desde) return { ok: true, linha: l };
    const novo = copiaDaLinha(ctx, l, { desde: req.desde });
    ctx.banco.gravar('linhas', novo);
    registrarHistoricoLinha(ctx, l, 'correcao_data', { etapa_de: l.etapa, etapa_para: l.etapa, de: l.desde, para: req.desde });
    return { ok: true, linha: novo };
  },

  /** A cópia do PCA trouxe outro Status: volta a ser o da etapa. */
  acertar_status: function (ctx, req, l, ficha) {
    const certo = ETAPAS_LINHA[l.etapa].status;
    if (l.linha === 1 && ficha.status !== certo) {
      registrarHistoricoLinha(ctx, l, 'status', { etapa_de: l.etapa, etapa_para: l.etapa, de: ficha.status, para: certo });
      aplicarStatusDaLinha(ctx, l);
    }
    return { ok: true, linha: l };
  },
};

if (typeof module !== 'undefined') {
  module.exports = {
    ETAPAS_LINHA: ETAPAS_LINHA,
    CAMINHOS_LINHA: CAMINHOS_LINHA,
    itensDaEtapa: itensDaEtapa,
    ajustarStatusDaFicha: ajustarStatusDaFicha,
    executarLinha: executarLinha,
  };
}
