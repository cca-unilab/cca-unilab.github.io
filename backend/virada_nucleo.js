// Virada do ano (tela CCA · Coordenação → Virada do ano): regras puras. Roda no Apps Script (virada.js) e nos testes do app.
// Decidido com o usuário em 07/12/2026 (ESPECIFICACAO.md, seção 5B, "Virada do ano"):
//  1. Anotar, aos poucos: cada demanda não finalizada do ano em uso "continua em" uma demanda do ano seguinte no PNCP, ou
//     "não continua". Anotar não muda nada nas outras telas.
//  2. "Virar para AAAA" (Coordenação, digitando VIRAR), com todas anotadas: o trabalho de cada demanda levada é COPIADO para
//     o número novo (ficha, Linha de produção e histórico, prazos, equipe, CheckList, DAPC, SEI). A demanda antiga fica no
//     ano anterior, congelada, só para consulta: Status "8 - Levada para o ano seguinte" ou "7 - Não continuada".
//     As telas passam a abrir no ano novo (anoEmUso). Para desfazer, restaura-se a cópia feita logo antes.

const ANO_INICIAL_SISTEMA = 2026;
const STATUS_NAO_CONTINUADA = '7 - Não continuada';
const STATUS_LEVADA = '8 - Levada para o ano seguinte';
const PALAVRA_VIRAR = 'VIRAR';

/** Entidades copiadas na virada (cada uma com a sua regra em copiarTrabalho). */
const ENTIDADES_VIRADA = ['fichas', 'linhas', 'linha_historico', 'linha_edicoes', 'prazos', 'prazos_historico', 'prazos_acoes', 'dapc', 'sei', 'sei_leituras', 'equipes', 'checklists', 'pca_mantidos', 'viradas', 'listas_tr', 'itens_tr', 'itens_tr_historico'];

function numeroStatusVirada(ficha) {
  const m = String(ficha ? ficha.status : '').match(/^(\d)/);
  return m ? Number(m[1]) : 0;
}

/** Demanda encerrada pela virada (7 ou 8): só consulta. */
function fichaCongelada(ficha) {
  const n = numeroStatusVirada(ficha);
  return n === 7 || n === 8;
}

/** Ano em que as telas abrem: o da última virada feita (antes da primeira, 2026). */
function anoEmUsoVirada(viradas) {
  let ano = ANO_INICIAL_SISTEMA;
  (viradas || []).forEach(function (v) {
    if (v.tipo === 'ano' && v.feita_em && Number(v.ano) > ano) ano = Number(v.ano);
  });
  return ano;
}

/** "158565-57/2027" → "57/2027" (o PGC; só para os textos). */
function pgcDoCodigo(codigo) {
  const s = String(codigo || '').split('~')[0]; // parte (várias demandas no mesmo PGC): "158565-52/2026~2" → 52/2026
  const i = s.indexOf('-');
  return i === -1 ? s : s.slice(i + 1);
}

/** Só os dígitos do número do processo do SEI (para comparar "23282.001234/2026-11" com "23282001234202611"). */
function digitosProcesso(texto) {
  return String(texto || '').replace(/\D/g, '');
}

function porIdVirada(lista) {
  const m = {};
  (lista || []).forEach(function (r) { m[r.id] = r; });
  return m;
}

function copiaVirada(r, mudancas) {
  const c = {};
  Object.keys(r).forEach(function (k) { c[k] = r[k]; });
  Object.keys(mudancas || {}).forEach(function (k) { c[k] = mudancas[k]; });
  return c;
}

/** Ficha em branco (mesmos valores de fichaVazia, em fichas_nucleo.js; repetida aqui para este arquivo não depender dele). */
function fichaEmBrancoVirada(id, ano) {
  return {
    id: id, ano: Number(ano) || 0, prioridade: 0, ordem: 0, status: '0 - Sem processo', modalidade: '',
    integrante_titular: '', integrante_suplente: '', ud: '', processo_origem: '', processo_contratacao: '',
    valor_pesquisa: 0, valor_homologado: 0, criado_em: '', atualizado_em: '', numero_dfd: '',
  };
}

/**
 * Dados lidos da planilha: { contratacoes, fichas, linhas, linha_historico, linha_edicoes, prazos, prazos_historico, prazos_acoes,
 * dapc, sei, sei_leituras, equipes, checklists, pca_mantidos, viradas }. Os que faltarem contam como vazios.
 */
function dadosVirada(d) {
  const r = {};
  ['contratacoes'].concat(ENTIDADES_VIRADA).forEach(function (e) { r[e] = (d && d[e]) || []; });
  return r;
}

/** Demandas do ano como a tela as mostra (igual a demandasDoAno, em app/src/dominio/fichas.ts). */
function demandasDoAnoVirada(d, ano) {
  const fichas = porIdVirada(d.fichas);
  return d.contratacoes
    .filter(function (c) { return Number(c.ano) === Number(ano); })
    .map(function (c) { return { contratacao: c, ficha: fichas[c.id] || fichaEmBrancoVirada(c.id, c.ano) }; })
    .filter(function (x) { return x.contratacao.situacao_pncp === 'no_plano' || x.ficha.prioridade > 0; });
}

/** As que precisam de decisão: não concluídas (4), não canceladas (6) e ainda não encerradas pela virada. */
function precisaDecisao(ficha) {
  const n = numeroStatusVirada(ficha);
  return n !== 4 && n !== 6 && !fichaCongelada(ficha);
}

function anotacoesVirada(d) {
  const m = {};
  d.viradas.forEach(function (v) { if (v.tipo === 'demanda' && v.decisao) m[v.id] = v; });
  return m;
}

/** A demanda do ano seguinte ainda pode receber outra? Sem trabalho próprio (linha, prazos, equipe, CheckList) e não encerrada. */
function problemaDoDestino(d, destino, anoDestino) {
  const c = d.contratacoes.filter(function (x) { return x.id === destino; })[0];
  if (!c) return 'A demanda ' + pgcDoCodigo(destino) + ' não está no plano.';
  if (Number(c.ano) !== Number(anoDestino)) return 'Escolha uma demanda do PCA ' + anoDestino + '.';
  if (c.situacao_pncp !== 'no_plano') return 'A demanda ' + c.pgc + ' foi retirada do PNCP.';
  const ficha = porIdVirada(d.fichas)[destino];
  if (ficha && fichaCongelada(ficha)) return 'A demanda ' + c.pgc + ' já foi encerrada.';
  const tem = function (lista, campo, filtro) {
    return lista.some(function (r) { return r[campo] === destino && (!filtro || filtro(r)); });
  };
  if (tem(d.linhas, 'contratacao')) return 'A demanda ' + c.pgc + ' já está na Linha de produção.';
  if (tem(d.prazos, 'contratacao', function (p) { return p.situacao === 'ativo'; })) return 'A demanda ' + c.pgc + ' já tem prazos.';
  if (tem(d.equipes, 'contratacao', function (e) { return e.situacao === 'ativo'; })) return 'A demanda ' + c.pgc + ' já tem equipe de planejamento.';
  if (d.checklists.some(function (x) { return x.id === destino; })) return 'A demanda ' + c.pgc + ' já tem CheckList.';
  if (d.listas_tr.some(function (x) { return x.id === destino; })) return 'A demanda ' + c.pgc + ' já tem itens do TR.';
  return '';
}

/**
 * Situação da virada (o que a tela mostra): ano em uso, ano seguinte, pendentes (com a anotação e a sugestão), as já
 * decididas, os destinos possíveis e o que falta. Nada é gravado.
 */
function situacaoVirada(dados) {
  const d = dadosVirada(dados);
  const origem = anoEmUsoVirada(d.viradas);
  const destino = origem + 1;
  const notas = anotacoesVirada(d);
  const doDestino = d.contratacoes.filter(function (c) { return Number(c.ano) === destino; });
  const usados = {};
  Object.keys(notas).forEach(function (id) { if (notas[id].destino) usados[notas[id].destino] = id; });
  const livres = doDestino.filter(function (c) { return !usados[c.id] && !problemaDoDestino(d, c.id, destino); });

  // Sugestão: o PCA antigo já ligou as duas (mesmo ID da linha) ou o mesmo processo do SEI
  const fichas = porIdVirada(d.fichas);
  const processoDe = function (c) {
    const f = fichas[c.id];
    return digitosProcesso((f && f.processo_contratacao) || c.pca_processo);
  };
  const sugerir = function (c) {
    const achadas = livres.filter(function (x) {
      return (c.pca_id && x.pca_id === c.pca_id) || (processoDe(c).length >= 10 && processoDe(x) === processoDe(c));
    });
    return achadas.length === 1 ? achadas[0].id : '';
  };

  const pendentes = demandasDoAnoVirada(d, origem)
    .filter(function (x) { return precisaDecisao(x.ficha); })
    .map(function (x) {
      const nota = notas[x.contratacao.id] || null;
      return {
        contratacao: x.contratacao.id,
        decisao: nota ? nota.decisao : '',
        destino: nota ? nota.destino : '',
        anotada_por: nota ? nota.usuario : '',
        sugestao: nota ? '' : sugerir(x.contratacao),
        // 09/12/2026: em fase avançada (Status 2 e 3) a sugestão é terminar com o número do ano (sem novo PGC)
        sugere_terminar: !nota && [2, 3].indexOf(numeroStatusVirada(x.ficha)) !== -1,
      };
    });
  const faltam = pendentes.filter(function (p) { return !p.decisao; }).length;
  return {
    ano: origem,
    destino: destino,
    destino_publicado: doDestino.length > 0,
    pendentes: pendentes,
    faltam: faltam,
    destinos: livres.map(function (c) { return c.id; }),
  };
}

/** Quem pode: Coordenação. '' = pode. */
function problemaDeQuemVira(ctx) {
  return ctx && ctx.coordena ? '' : 'Só a Coordenação faz a virada do ano.';
}

/**
 * Anotar { contratacao, decisao: 'levar' | 'terminar' | 'nao_continuar' | '', destino }. decisao '' = desfazer a anotação.
 * 'terminar' (09/12/2026): a demanda termina com o número do ano dela (não recebe PGC novo) e continua ativa, sem cópia.
 * Devolve { ok, registro } (o registro de "viradas" a gravar) ou { ok: false, erro }.
 */
function anotarVirada(dados, ctx, req) {
  const quem = problemaDeQuemVira(ctx);
  if (quem) return { ok: false, erro: quem, codigo: 403 };
  const d = dadosVirada(dados);
  const origem = anoEmUsoVirada(d.viradas);
  const id = String(req.contratacao || '');
  const x = demandasDoAnoVirada(d, origem).filter(function (y) { return y.contratacao.id === id; })[0];
  if (!x) return { ok: false, erro: 'Demanda não encontrada no PCA ' + origem + '.' };
  if (!precisaDecisao(x.ficha)) return { ok: false, erro: 'A demanda ' + x.contratacao.pgc + ' está concluída, cancelada ou já encerrada.' };
  const decisao = String(req.decisao || '');
  if (['levar', 'terminar', 'nao_continuar', ''].indexOf(decisao) === -1) return { ok: false, erro: 'Decisão inválida.' };
  let destino = '';
  if (decisao === 'levar') {
    destino = String(req.destino || '');
    if (!destino) return { ok: false, erro: 'Escolha a demanda do PCA ' + (origem + 1) + '.' };
    const problema = problemaDoDestino(d, destino, origem + 1);
    if (problema) return { ok: false, erro: problema };
    const outra = d.viradas.filter(function (v) { return v.tipo === 'demanda' && v.decisao === 'levar' && v.destino === destino && v.id !== id; })[0];
    if (outra) return { ok: false, erro: 'A demanda ' + pgcDoCodigo(destino) + ' já recebe a ' + pgcDoCodigo(outra.id) + '.' };
  }
  const antes = d.viradas.filter(function (v) { return v.id === id; })[0];
  return {
    ok: true,
    registro: {
      id: id, tipo: 'demanda', ano: origem, destino: destino, decisao: decisao, usuario: ctx.usuario, feita_em: '', detalhe: '',
      criado_em: antes ? antes.criado_em : ctx.agora, atualizado_em: ctx.agora,
    },
  };
}

/** Várias "Não continuada" de uma vez (só as que ainda não têm decisão). Devolve { ok, registros }. */
function naoContinuarVarias(dados, ctx, ids) {
  const registros = [];
  const erros = [];
  (ids || []).forEach(function (id) {
    const r = anotarVirada(dados, ctx, { contratacao: id, decisao: 'nao_continuar' });
    if (r.ok) registros.push(r.registro);
    else erros.push(r.erro);
  });
  if (!registros.length) return { ok: false, erro: erros[0] || 'Nenhuma demanda escolhida.', codigo: problemaDeQuemVira(ctx) ? 403 : undefined };
  return { ok: true, registros: registros };
}

/* ---------------- A virada ---------------- */

/** Ordem dentro de cada seção do ano novo: as levadas entram no FIM do seu nível (mesma regra de reposicionar). */
function secaoVirada(f) {
  const n = numeroStatusVirada(f);
  if (n === 7) return 'nao_continuadas';
  if (n === 8) return 'levadas';
  if (n === 4) return 'concluidas';
  if (n === 6) return 'canceladas';
  if (n === 5) return 'suspensas';
  if (!f.prioridade) return 'nao_classificadas';
  return n === 0 ? 'nao_iniciadas' : 'em_andamento';
}

function numerarAnoNovo(existentes, chegando) {
  const nivel = function (p) { return p || 6; };
  const saida = {};
  const secoes = {};
  existentes.forEach(function (f) { (secoes[secaoVirada(f)] = secoes[secaoVirada(f)] || { velhas: [], novas: [] }).velhas.push(f); });
  chegando.forEach(function (f) { (secoes[secaoVirada(f)] = secoes[secaoVirada(f)] || { velhas: [], novas: [] }).novas.push(f); });
  Object.keys(secoes).forEach(function (s) {
    if (s === 'nao_classificadas') {
      secoes[s].novas.forEach(function (f) { saida[f.id] = copiaVirada(f, { ordem: 0 }); });
      return;
    }
    const seq = secoes[s].velhas.slice().sort(function (a, b) { return (a.ordem || 1e9) - (b.ordem || 1e9) || nivel(a.prioridade) - nivel(b.prioridade); });
    secoes[s].novas
      .slice()
      .sort(function (a, b) { return nivel(a.prioridade) - nivel(b.prioridade) || (a._ordem_antiga || 1e9) - (b._ordem_antiga || 1e9); })
      .forEach(function (f) {
        let pos = 0;
        seq.forEach(function (x, i) { if (nivel(x.prioridade) <= nivel(f.prioridade)) pos = i + 1; });
        seq.splice(pos, 0, f);
      });
    seq.forEach(function (f, i) {
      if (f._ordem_antiga !== undefined || f.ordem !== i + 1) saida[f.id] = copiaVirada(f, { ordem: i + 1 });
    });
  });
  return Object.keys(saida).map(function (id) {
    const f = saida[id];
    delete f._ordem_antiga;
    return f;
  });
}

/** Ficha do ano novo: o que a demanda tinha, por cima do que a do ano novo já tinha. Processo de origem e nº do DFD são do ano. */
function fichaLevada(antiga, destinoFicha, destino, ano, agora) {
  const base = destinoFicha || fichaEmBrancoVirada(destino, ano);
  const vale = function (campo) {
    const v = antiga[campo];
    return v !== '' && v !== 0 && v !== null && v !== undefined ? v : base[campo];
  };
  return copiaVirada(base, {
    id: destino, ano: Number(ano), prioridade: antiga.prioridade, status: antiga.status,
    modalidade: vale('modalidade'), integrante_titular: vale('integrante_titular'), integrante_suplente: vale('integrante_suplente'),
    ud: vale('ud'), processo_contratacao: vale('processo_contratacao'), valor_pesquisa: vale('valor_pesquisa'), valor_homologado: vale('valor_homologado'),
    processo_origem: base.processo_origem || '', numero_dfd: base.numero_dfd || '',
    criado_em: base.criado_em || agora, atualizado_em: agora, _ordem_antiga: antiga.ordem || 0,
  });
}

/** Copia o trabalho de uma demanda (de → para). Junta o que gravar em `g` ({ entidade: [registros] }). */
function copiarTrabalho(d, g, de, para, ano, ctx) {
  const pgcDe = pgcDoCodigo(de);
  const pgcPara = pgcDoCodigo(para);
  const por = function (e, campo) { return d[e].filter(function (r) { return r[campo] === de; }); };
  const add = function (e, r) { (g[e] = g[e] || []).push(r); };
  const novo = function (r, m) { return copiaVirada(r, copiaVirada({ atualizado_em: ctx.agora }, m)); };

  // Linha de produção, com o histórico e as versões anteriores (ids novos, referências refeitas)
  const linhas = por('linhas', 'contratacao');
  linhas.forEach(function (l) { add('linhas', novo(l, { id: para + '#' + l.linha, contratacao: para, ano: Number(ano) })); });
  const idsHist = {};
  por('linha_historico', 'contratacao').forEach(function (h) {
    idsHist[h.id] = ctx.novoId();
    add('linha_historico', novo(h, { id: idsHist[h.id], contratacao: para }));
  });
  por('linha_edicoes', 'contratacao').forEach(function (e) {
    add('linha_edicoes', novo(e, { id: ctx.novoId(), contratacao: para, historico: idsHist[e.historico] || e.historico }));
  });
  linhas.forEach(function (l) {
    add('linha_historico', {
      id: ctx.novoId(), contratacao: para, linha: l.linha, data: ctx.agora, usuario: ctx.usuario, tipo: 'anotacao',
      etapa_de: l.etapa, etapa_para: l.etapa, dia: ctx.hoje, item: '', de: '', para: '',
      motivo: 'Virada do ano: veio da demanda ' + pgcDe + ' (PCA anterior), com todo o histórico.', criado_em: ctx.agora, atualizado_em: ctx.agora,
    });
  });

  // Prazos e o histórico deles
  const idsPrazo = {};
  por('prazos', 'contratacao').forEach(function (p) {
    idsPrazo[p.id] = ctx.novoId();
    add('prazos', novo(p, { id: idsPrazo[p.id], contratacao: para, ano: Number(ano) }));
  });
  por('prazos_historico', 'contratacao').forEach(function (h) {
    add('prazos_historico', novo(h, { id: ctx.novoId(), contratacao: para, prazo: idsPrazo[h.prazo] || h.prazo }));
  });

  // Equipe de planejamento (também quem foi retirado: o registro conta a história)
  por('equipes', 'contratacao').forEach(function (e) { add('equipes', novo(e, { id: ctx.novoId(), contratacao: para })); });

  // Itens do TR (F20) e o histórico deles; o link do demandante passa a valer para a demanda do ano novo (listaDoLinkTr)
  const idsItem = {};
  por('itens_tr', 'contratacao').forEach(function (i) {
    idsItem[i.id] = ctx.novoId();
    add('itens_tr', novo(i, { id: idsItem[i.id], contratacao: para }));
  });
  por('itens_tr_historico', 'contratacao').forEach(function (h) {
    add('itens_tr_historico', novo(h, { id: ctx.novoId(), contratacao: para, item: idsItem[h.item] || h.item }));
  });

  // Registros com id = código da contratação
  ['prazos_acoes', 'dapc', 'checklists', 'sei_leituras', 'listas_tr'].forEach(function (e) {
    const r = porIdVirada(d[e])[de];
    if (r) add(e, novo(r, { id: para, ano: Number(ano) }));
  });
  const sei = porIdVirada(d.sei)[de];
  const seiDestino = porIdVirada(d.sei)[para];
  if (sei && (sei.link || !seiDestino)) add('sei', novo(sei, { id: para, ano: Number(ano) }));

  // "Manter o daqui" (id = contratação|campo)
  d.pca_mantidos.forEach(function (m) {
    if (String(m.id).indexOf(de + '|') === 0) add('pca_mantidos', novo(m, { id: para + String(m.id).slice(de.length) }));
  });
  return { pgcDe: pgcDe, pgcPara: pgcPara, linha: linhas.length > 0 };
}

/**
 * O que a virada grava (sem gravar nada): { ok, gravar: { entidade: [registros] }, resumo } ou { ok: false, erro }.
 * Serve para "Simular" (a tela mostra o resumo) e para "Virar" (virada.js grava, depois da cópia de segurança).
 * ctx: { coordena, usuario, agora, hoje, novoId }. simulacao: true = aceita demandas sem decisão (ficam de fora e são contadas
 * em resumo.sem_decisao), para conferir antes de terminar de anotar. A virada de verdade exige todas decididas.
 */
function planoDaVirada(dados, ctx, simulacao) {
  const quem = problemaDeQuemVira(ctx);
  if (quem) return { ok: false, erro: quem, codigo: 403 };
  const d = dadosVirada(dados);
  const s = situacaoVirada(d);
  if (!s.destino_publicado) return { ok: false, erro: 'O PCA ' + s.destino + ' ainda não apareceu no Plano. Sincronize com o PNCP.' };
  if (s.faltam && !simulacao) return { ok: false, erro: 'Faltam ' + s.faltam + ' demanda(s) sem decisão.' };

  const fichas = porIdVirada(d.fichas);
  const notas = anotacoesVirada(d);
  const contratacoes = porIdVirada(d.contratacoes);
  const g = {};
  const add = function (e, r) { (g[e] = g[e] || []).push(r); };
  const chegando = [];
  const resumo = { ano: s.ano, destino: s.destino, levadas: [], terminam: [], nao_continuadas: [], sem_decisao: [], registros: 0 };

  for (let i = 0; i < s.pendentes.length; i++) {
    const p = s.pendentes[i];
    const nota = notas[p.contratacao];
    const c = contratacoes[p.contratacao];
    const antiga = fichas[p.contratacao] || fichaEmBrancoVirada(p.contratacao, s.ano);
    if (!nota) {
      resumo.sem_decisao.push(c.pgc);
      continue;
    }
    // Termina com o número do ano dela: nada muda na demanda (segue ativa e aparece também nas telas do ano novo)
    if (nota.decisao === 'terminar') {
      resumo.terminam.push(c.pgc);
      add('viradas', copiaVirada(nota, { feita_em: ctx.agora, atualizado_em: ctx.agora }));
      continue;
    }
    if (nota.decisao === 'levar') {
      const problema = problemaDoDestino(d, nota.destino, s.destino);
      if (problema) return { ok: false, erro: c.pgc + ' → ' + problema };
      chegando.push(fichaLevada(antiga, fichas[nota.destino], nota.destino, s.destino, ctx.agora));
      const copia = copiarTrabalho(d, g, p.contratacao, nota.destino, s.destino, ctx);
      resumo.levadas.push({ de: copia.pgcDe, para: copia.pgcPara, etapa: copia.linha });
    } else {
      resumo.nao_continuadas.push(c.pgc);
    }
    add('fichas', copiaVirada(antiga, {
      status: nota.decisao === 'levar' ? STATUS_LEVADA : STATUS_NAO_CONTINUADA,
      criado_em: antiga.criado_em || ctx.agora, atualizado_em: ctx.agora,
    }));
    add('viradas', copiaVirada(nota, { feita_em: ctx.agora, atualizado_em: ctx.agora }));
  }

  // Fichas do ano novo (as que chegam entram no fim do seu nível; as outras mantêm a ordem)
  const chegandoIds = {};
  chegando.forEach(function (f) { chegandoIds[f.id] = true; });
  const existentes = demandasDoAnoVirada(d, s.destino)
    .map(function (x) { return x.ficha; })
    .filter(function (f) { return !chegandoIds[f.id] && f.criado_em; });
  numerarAnoNovo(existentes, chegando).forEach(function (f) { add('fichas', f); });

  add('viradas', {
    id: 'ano|' + s.destino, tipo: 'ano', ano: s.destino, destino: '', decisao: '', usuario: ctx.usuario, feita_em: ctx.agora,
    detalhe: resumo.levadas.length + ' levada(s), ' + resumo.terminam.length + ' terminam no ano de origem, ' + resumo.nao_continuadas.length + ' não continuada(s)', criado_em: ctx.agora, atualizado_em: ctx.agora,
  });
  Object.keys(g).forEach(function (e) { resumo.registros += g[e].length; });
  return { ok: true, gravar: g, resumo: resumo };
}

/** Confirmação digitada da virada. '' = pode. */
function problemaParaVirar(ctx, palavra) {
  const quem = problemaDeQuemVira(ctx);
  if (quem) return quem;
  if (String(palavra || '').trim().toUpperCase() !== PALAVRA_VIRAR) return 'Digite ' + PALAVRA_VIRAR + ' para confirmar.';
  return '';
}

/** Nome da cópia de segurança feita logo antes da virada (fica na pasta Backups e nunca é apagada sozinha). */
function nomeAntesDaVirada(nomePlanilha, ano, dataHora) {
  return nomePlanilha + ' (antes da virada ' + ano + ' - ' + dataHora + ')';
}

/* ---------------- Só consulta depois da virada ---------------- */

/**
 * De qual demanda é um pedido de ação (linha, prazo, checklist, SEI)? Olha os campos usados por essas ações:
 * contratacao, id (código, "código#linha" ou id de prazo), historico e equipe. Devolve os códigos achados.
 */
function contratacoesDoPedido(banco, req) {
  const achados = {};
  const anotar = function (x) { if (x) achados[String(x)] = true; };
  anotar(req.contratacao);
  const id = req.id ? String(req.id) : '';
  // Código da demanda ("158565-57/2027" ou "158565-57/2027#1") tem barra; sem barra, é o id de um prazo
  if (id && id.indexOf('/') !== -1) anotar(id.split('#')[0]);
  else if (id) banco.listar('prazos').forEach(function (p) { if (p.id === id) anotar(p.contratacao); });
  if (req.historico) banco.listar('linha_historico').forEach(function (h) { if (h.id === req.historico) anotar(h.contratacao); });
  if (req.equipe) banco.listar('equipes').forEach(function (e) { if (e.id === req.equipe) anotar(e.contratacao); });
  return Object.keys(achados);
}

/** '' = pode; senão, o motivo da recusa (a demanda foi encerrada pela virada e é só consulta). */
function problemaCongelada(banco, req) {
  const codigos = contratacoesDoPedido(banco, req);
  if (!codigos.length) return '';
  const fichas = porIdVirada(banco.listar('fichas'));
  for (let i = 0; i < codigos.length; i++) {
    const f = fichas[codigos[i]];
    if (f && fichaCongelada(f)) return 'A demanda ' + pgcDoCodigo(f.id) + ' foi encerrada na virada do ano: é só para consulta.';
  }
  return '';
}

if (typeof module !== 'undefined') {
  module.exports = {
    ANO_INICIAL_SISTEMA: ANO_INICIAL_SISTEMA, STATUS_NAO_CONTINUADA: STATUS_NAO_CONTINUADA, STATUS_LEVADA: STATUS_LEVADA, PALAVRA_VIRAR: PALAVRA_VIRAR,
    ENTIDADES_VIRADA: ENTIDADES_VIRADA, fichaCongelada: fichaCongelada, anoEmUsoVirada: anoEmUsoVirada, situacaoVirada: situacaoVirada,
    anotarVirada: anotarVirada, naoContinuarVarias: naoContinuarVarias, planoDaVirada: planoDaVirada, problemaParaVirar: problemaParaVirar,
    nomeAntesDaVirada: nomeAntesDaVirada, problemaCongelada: problemaCongelada, contratacoesDoPedido: contratacoesDoPedido,
  };
}
