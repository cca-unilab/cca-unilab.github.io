// Relatórios da DAPC (09/12/2026; ESPECIFICACAO.md 5.4, "Tela Relatórios da DAPC") — JavaScript puro: roda no Apps Script
// (relatorios_dapc.js) e nos testes do app (app/src/sync/relatoriosDapc.test.ts).
// O Relatório Mensal de Acompanhamento é CALCULADO no app (app/src/dominio/relatoriosDapc.ts), a partir dos registros da
// Linha de produção que todos os aparelhos já têm. Aqui o servidor confere quem pede, limpa e guarda a cópia congelada
// (aba Relatorios_DAPC, id = mês "AAAA-MM"), corrige os textos, traz os congelados do PCA antigo e monta o HTML do PDF.

const MAX_JSON_RELATORIO_DAPC = 45000; // a célula da planilha aceita ~50 mil caracteres
const MAX_TEXTO_RELATORIO_DAPC = 1000;
const MAX_LINHAS_RELATORIO_DAPC = 1000;
const INDICADORES_RELATORIO_DAPC = ['processosEmAcompanhamento', 'processosConcluidosNoMes', 'processosNovosRecebidos', 'tempoMedioConcluidos'];
const MESES_RELATORIO_DAPC = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function erroRelatorioDapc(erro, codigo) {
  return { ok: false, erro: erro, codigo: codigo || 400 };
}

/** Gera, congela e corrige: quem coordena (Coordenação, substituto, Administrador) e o Chefe de Divisão da DAPC. */
function podeCongelarRelatorioDapc(ctx) {
  return !!ctx.coordena || (ctx.nivel === 'chefe' && (ctx.areas || []).indexOf('DAPC') !== -1);
}

const mesValidoRelatorioDapc = function (mes) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(mes || '')); };

function textoRelatorioDapc(v, max) {
  return String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || MAX_TEXTO_RELATORIO_DAPC);
}

function numeroRelatorioDapc(v) {
  if (v === null || v === undefined || v === '' || v === '-') return null;
  const n = Number(v);
  return isFinite(n) ? Math.round(n) : null;
}

function inteiroRelatorioDapc(v) {
  return Math.max(0, numeroRelatorioDapc(v) || 0);
}

const listaRelatorioDapc = function (v) { return Array.isArray(v) ? v.slice(0, MAX_LINHAS_RELATORIO_DAPC) : null; };

function pontosRelatorioDapc(lista) {
  return lista
    .map(function (p) { return { tipo: p && p.tipo === 'automatico' ? 'automatico' : 'manual', texto: textoRelatorioDapc(p && p.texto) }; })
    .filter(function (p) { return p.texto !== ''; });
}

/** Dados do relatório limpos (só os campos conhecidos, textos e números conferidos), ou null se faltar alguma parte. */
function limparDadosRelatorioDapc(d) {
  if (!d || typeof d !== 'object' || !d.indicadoresGerais) return null;
  const artefatos = listaRelatorioDapc(d.statusPorArtefato);
  const pontos = listaRelatorioDapc(d.pontosAtencao);
  const processos = listaRelatorioDapc(d.listaProcessos);
  const distribuicao = listaRelatorioDapc(d.distribuicaoPorServidor);
  if (!artefatos || !pontos || !processos || !distribuicao) return null;
  const indicadores = {};
  INDICADORES_RELATORIO_DAPC.forEach(function (chave) {
    const i = d.indicadoresGerais[chave] || {};
    indicadores[chave] = { atual: numeroRelatorioDapc(i.atual), anterior: numeroRelatorioDapc(i.anterior) };
  });
  return {
    indicadoresGerais: indicadores,
    statusPorArtefato: artefatos.map(function (a) {
      return { artefato: textoRelatorioDapc(a && a.artefato, 80), emElaboracao: inteiroRelatorioDapc(a && a.emElaboracao), concluido: inteiroRelatorioDapc(a && a.concluido) };
    }),
    pontosAtencao: pontosRelatorioDapc(pontos),
    listaProcessos: processos.map(function (p) {
      p = p || {};
      return {
        idDemanda: textoRelatorioDapc(p.idDemanda, 80),
        pgc: textoRelatorioDapc(p.pgc, 40),
        processoSei: textoRelatorioDapc(p.processoSei, 80),
        sinteseObjeto: textoRelatorioDapc(p.sinteseObjeto, 200),
        objeto: textoRelatorioDapc(p.objeto, 300),
        unidade: textoRelatorioDapc(p.unidade, 120),
        tempoProcessual: numeroRelatorioDapc(p.tempoProcessual),
        sintese: textoRelatorioDapc(p.sintese),
        responsavel: textoRelatorioDapc(p.responsavel, 120),
      };
    }),
    distribuicaoPorServidor: distribuicao.map(function (s) {
      return { servidor: textoRelatorioDapc(s && s.servidor, 120), emAndamento: inteiroRelatorioDapc(s && s.emAndamento), iniciados: inteiroRelatorioDapc(s && s.iniciados), concluidos: inteiroRelatorioDapc(s && s.concluidos) };
    }),
  };
}

function relatorioDapcDoMes(ctx, mes) {
  return ctx.banco.listar('relatorios_dapc').filter(function (r) { return r.id === mes; })[0] || null;
}

function grandeDemaisRelatorioDapc(dados) {
  const tamanho = JSON.stringify(dados).length;
  return tamanho > MAX_JSON_RELATORIO_DAPC ? 'O relatório ficou grande demais para guardar (' + tamanho + ' caracteres). Encurte as sínteses ou os pontos de atenção.' : '';
}

/**
 * Ação "relatorio_dapc" { op, mes, ... }. ctx: { banco, coordena, nivel, areas, usuario, agora, hoje }.
 *  congelar  { mes, dados }            — grava a cópia do mês (uma só por mês).
 *  corrigir  { mes, sinteses, pontos }  — só os textos (síntese de cada processo, pela posição, e os pontos de atenção).
 */
function executarRelatorioDapc(ctx, req) {
  if (!podeCongelarRelatorioDapc(ctx)) return erroRelatorioDapc('Só a Coordenação e o Chefe da DAPC geram, congelam e corrigem o relatório.', 403);
  const mes = String(req.mes || '');
  if (!mesValidoRelatorioDapc(mes)) return erroRelatorioDapc('Mês inválido.');
  const existente = relatorioDapcDoMes(ctx, mes);

  if (req.op === 'congelar') {
    if (mes > String(ctx.hoje).slice(0, 7)) return erroRelatorioDapc('Não dá para congelar um mês que ainda não começou.');
    if (existente) return erroRelatorioDapc('O relatório deste mês já foi congelado. Recarregue a tela.', 409);
    const dados = limparDadosRelatorioDapc(req.dados);
    if (!dados) return erroRelatorioDapc('Dados do relatório incompletos.');
    const grande = grandeDemaisRelatorioDapc(dados);
    if (grande) return erroRelatorioDapc(grande);
    const registro = {
      id: mes, mes: mes, dados: dados, origem: 'sistema', congelado_por: ctx.usuario, congelado_em: ctx.agora, corrigido_por: '', corrigido_em: '',
      criado_em: ctx.agora, atualizado_em: ctx.agora,
    };
    ctx.banco.gravar('relatorios_dapc', registro);
    return { ok: true, relatorio: registro };
  }

  if (req.op === 'corrigir') {
    if (!existente) return erroRelatorioDapc('Relatório não encontrado.', 404);
    if (existente.origem === 'pca') return erroRelatorioDapc('Os relatórios trazidos do sistema antigo são só para consulta.');
    const dados = limparDadosRelatorioDapc(existente.dados);
    if (!dados) return erroRelatorioDapc('Relatório guardado está incompleto.');
    const sinteses = req.sinteses;
    if (!Array.isArray(sinteses) || sinteses.length !== dados.listaProcessos.length) return erroRelatorioDapc('A lista de processos não confere com a do relatório congelado. Recarregue a tela.', 409);
    if (!Array.isArray(req.pontos)) return erroRelatorioDapc('Pontos de atenção inválidos.');
    sinteses.forEach(function (s, i) { dados.listaProcessos[i].sintese = textoRelatorioDapc(s); });
    dados.pontosAtencao = pontosRelatorioDapc(req.pontos.slice(0, MAX_LINHAS_RELATORIO_DAPC));
    const grande = grandeDemaisRelatorioDapc(dados);
    if (grande) return erroRelatorioDapc(grande);
    const registro = Object.assign({}, existente, { dados: dados, corrigido_por: ctx.usuario, corrigido_em: ctx.agora, atualizado_em: ctx.agora });
    ctx.banco.gravar('relatorios_dapc', registro);
    return { ok: true, relatorio: registro };
  }

  return erroRelatorioDapc('Operação desconhecida.');
}

/* ---------------- Relatórios congelados no PCA antigo (aba DAPC_Relatorios, só leitura) ---------------- */

/** "2026-06", "06/2026", "01/06/2026" ou o ID "REL-2026-06" → "2026-06" ('' se não der). */
function mesDoPcaRelatorioDapc(valorMes, id) {
  const t = String(valorMes || '').trim();
  let m = t.match(/^(\d{4})-(\d{2})/);
  if (m) return m[1] + '-' + m[2];
  m = t.match(/^(?:\d{1,2}\/)?(\d{1,2})\/(\d{4})/);
  if (m) return m[2] + '-' + ('0' + m[1]).slice(-2);
  m = String(id || '').match(/(\d{4})-(\d{2})/);
  return m ? m[1] + '-' + m[2] : '';
}

/**
 * Traz os relatórios congelados do PCA que ainda não estão aqui (só os meses que faltam; pode ser repetido).
 * aba = { cabecalho, linhas } (valores como aparecem na planilha): ID, Mês de Referência, Data de Geração, SIAPE, JSON.
 * Só quem coordena.
 */
function importarRelatoriosDapcDoPca(ctx, aba) {
  if (!ctx.coordena) return erroRelatorioDapc('Só a Coordenação traz os relatórios do sistema antigo.', 403);
  const linhas = aba && Array.isArray(aba.linhas) ? aba.linhas : [];
  let trazidos = 0;
  let ja = 0;
  let falhas = 0;
  linhas.forEach(function (l) {
    const mes = mesDoPcaRelatorioDapc(l[1], l[0]);
    if (!mesValidoRelatorioDapc(mes)) return;
    if (relatorioDapcDoMes(ctx, mes)) { ja++; return; }
    let dados = null;
    try { dados = limparDadosRelatorioDapc(JSON.parse(String(l[4] || ''))); } catch (e) { dados = null; }
    if (!dados || grandeDemaisRelatorioDapc(dados)) { falhas++; return; }
    ctx.banco.gravar('relatorios_dapc', {
      id: mes, mes: mes, dados: dados, origem: 'pca', congelado_por: 'sistema antigo (PCA)', congelado_em: textoRelatorioDapc(l[2], 40),
      corrigido_por: '', corrigido_em: '', criado_em: ctx.agora, atualizado_em: ctx.agora,
    });
    trazidos++;
  });
  return { ok: true, trazidos: trazidos, ja: ja, falhas: falhas };
}

/* ---------------- PDF ---------------- */

function escaparRelatorioDapc(t) {
  return String(t === null || t === undefined ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function rotuloMesRelatorioDapc(mes) {
  const p = String(mes).split('-');
  return MESES_RELATORIO_DAPC[Number(p[1]) - 1] + ' de ' + p[0];
}

/** "2026-12-09T15:30:00.000Z" → "09/12/2026"; textos do PCA ficam como estão. */
function dataRelatorioDapc(t) {
  const m = String(t || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + '/' + m[2] + '/' + m[1] : String(t || '');
}

/** Relatório congelado como HTML (CSS embutido, sem script) — o Apps Script converte em PDF. Mesmo desenho do sistema antigo. */
function htmlDoRelatorioDapc(r) {
  const d = limparDadosRelatorioDapc(r.dados) || { indicadoresGerais: {}, statusPorArtefato: [], pontosAtencao: [], listaProcessos: [], distribuicaoPorServidor: [] };
  const e = escaparRelatorioDapc;
  const vinho = '#3B0304';
  const th = 'background-color:#eee;color:#000;border:1px solid #999;padding:4px 6px;text-align:left;font-size:11px;';
  const td = 'border:1px solid #999;padding:4px 6px;text-align:left;vertical-align:top;font-size:11px;color:#000;';
  const h2 = 'color:' + vinho + ';font-size:13px;margin-top:18px;margin-bottom:6px;border-bottom:1px solid ' + vinho + ';padding-bottom:3px;';
  const v = function (x) { return x === null || x === undefined ? '-' : x; };
  const linhaIndicador = function (rotulo, i) {
    i = i || {};
    const pct = i.anterior && i.atual !== null && i.atual !== undefined ? ((i.atual - i.anterior) / i.anterior) * 100 : null;
    const variacao = pct === null ? '-' : (pct > 0 ? '+' : '') + pct.toFixed(1).replace('.', ',') + '%';
    return '<tr><td style="' + td + '">' + e(rotulo) + '</td><td style="' + td + '">' + e(v(i.atual)) + '</td><td style="' + td + '">' + e(v(i.anterior)) + '</td><td style="' + td + '">' + e(variacao) + '</td></tr>';
  };
  const ind = d.indicadoresGerais;

  let html = '<html><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;font-size:12px;color:#000;margin:0;padding:10px 0;">';
  html += '<h2 style="color:' + vinho + ';text-align:center;font-size:18px;margin:0;">Relatório Mensal de Acompanhamento</h2>';
  html += '<h4 style="color:#555;text-align:center;font-size:13px;font-weight:normal;margin:4px 0 16px 0;">DAPC — Divisão de Acompanhamento do Planejamento das Contratações Comuns</h4>';
  html += '<div style="border:1px solid #ccc;border-radius:4px;padding:8px 12px;background-color:#f7f7f7;margin-bottom:12px;font-size:12px;">' +
    '<b>Período de referência:</b> ' + e(rotuloMesRelatorioDapc(r.mes)) + '<br><b>Elaboração:</b> Gerência da DAPC<br>' +
    '<b>Destinatário:</b> Coordenação de Contratações e Aquisições - CCA</div>';

  html += '<h2 style="' + h2 + '">Indicadores Gerais</h2><table style="width:100%;border-collapse:collapse;">' +
    '<thead><tr><th style="' + th + '">Indicador</th><th style="' + th + '">Mês atual</th><th style="' + th + '">Mês anterior</th><th style="' + th + '">Variação</th></tr></thead><tbody>' +
    linhaIndicador('Processos acompanhados', ind.processosEmAcompanhamento) +
    linhaIndicador('Planejamentos concluídos no mês (TR final)', ind.processosConcluidosNoMes) +
    linhaIndicador('Processos novos recebidos (portaria da equipe)', ind.processosNovosRecebidos) +
    linhaIndicador('Tempo médio dos concluídos (dias)', ind.tempoMedioConcluidos) + '</tbody></table>';

  html += '<h2 style="' + h2 + '">Situação por Artefato</h2><table style="width:100%;border-collapse:collapse;">' +
    '<thead><tr><th style="' + th + '">Artefato</th><th style="' + th + '">Em elaboração</th><th style="' + th + '">Concluído no mês</th></tr></thead><tbody>';
  d.statusPorArtefato.forEach(function (a) {
    html += '<tr><td style="' + td + '">' + e(a.artefato) + '</td><td style="' + td + '">' + e(a.emElaboracao) + '</td><td style="' + td + '">' + e(a.concluido) + '</td></tr>';
  });
  html += '</tbody></table>';

  html += '<h2 style="' + h2 + '">Pontos de Atenção</h2>';
  html += d.pontosAtencao.length
    ? '<ul style="font-size:12px;margin:4px 0;padding-left:18px;">' + d.pontosAtencao.map(function (p) { return '<li>' + e(p.texto) + '</li>'; }).join('') + '</ul>'
    : '<p style="font-size:12px;color:#555;">Nenhum ponto de atenção.</p>';

  html += '<h2 style="' + h2 + '">Processos Acompanhados no Período</h2><table style="width:100%;border-collapse:collapse;table-layout:fixed;">' +
    '<colgroup><col style="width:24%"><col style="width:12%"><col style="width:8%"><col style="width:42%"><col style="width:14%"></colgroup>' +
    '<thead><tr><th style="' + th + '">Nº Processo (SEI)</th><th style="' + th + '">Unidade</th><th style="' + th + '">Tempo (dias)</th><th style="' + th + '">Síntese do estado</th><th style="' + th + '">Responsável</th></tr></thead><tbody>';
  d.listaProcessos.forEach(function (p) {
    html += '<tr><td style="' + td + '">' + e(p.processoSei || '-') + (p.sinteseObjeto || p.objeto ? '<br><span style="font-size:10px;color:#555;">(' + e(p.sinteseObjeto || p.objeto) + ')</span>' : '') + '</td>' +
      '<td style="' + td + '">' + e(p.unidade || '-') + '</td><td style="' + td + '">' + e(v(p.tempoProcessual)) + '</td>' +
      '<td style="' + td + '">' + e(p.sintese || '-') + '</td><td style="' + td + '">' + e(p.responsavel || '-') + '</td></tr>';
  });
  if (!d.listaProcessos.length) html += '<tr><td colspan="5" style="' + td + '">Nenhum processo no período.</td></tr>';
  html += '</tbody></table>';

  html += '<h2 style="' + h2 + '">Distribuição de Processos no Setor</h2><table style="width:100%;border-collapse:collapse;">' +
    '<thead><tr><th style="' + th + '">Servidor</th><th style="' + th + '">Em andamento</th><th style="' + th + '">Iniciados</th><th style="' + th + '">Concluídos</th></tr></thead><tbody>';
  d.distribuicaoPorServidor.forEach(function (s) {
    html += '<tr><td style="' + td + '">' + e(s.servidor) + '</td><td style="' + td + '">' + e(s.emAndamento) + '</td><td style="' + td + '">' + e(s.iniciados) + '</td><td style="' + td + '">' + e(s.concluidos) + '</td></tr>';
  });
  html += '</tbody></table>';

  const origem = r.origem === 'pca' ? 'Congelado no sistema antigo (PCA)' + (r.congelado_em ? ' em ' + e(r.congelado_em) : '') : 'Congelado em ' + e(dataRelatorioDapc(r.congelado_em)) + ' por ' + e(r.congelado_por);
  const correcao = r.corrigido_em ? ' · Textos corrigidos em ' + e(dataRelatorioDapc(r.corrigido_em)) + ' por ' + e(r.corrigido_por) : '';
  html += '<div style="margin-top:20px;padding-top:6px;border-top:1px solid #ccc;font-size:9px;color:#777;text-align:center;">' + origem + correcao + ' · Sistema CCA</div></body></html>';
  return html;
}

/** Ação "relatorio_dapc_pdf" { mes }: { ok, nome, html }. Todos podem baixar; nada é gravado. */
function relatorioDapcPdf(ctx, req) {
  const r = relatorioDapcDoMes(ctx, String(req.mes || ''));
  if (!r) return erroRelatorioDapc('O PDF sai quando o relatório do mês estiver congelado.', 404);
  return { ok: true, nome: 'Relatorio DAPC ' + r.mes + '.pdf', html: htmlDoRelatorioDapc(r) };
}

if (typeof module !== 'undefined') {
  module.exports = {
    executarRelatorioDapc: executarRelatorioDapc,
    importarRelatoriosDapcDoPca: importarRelatoriosDapcDoPca,
    relatorioDapcPdf: relatorioDapcPdf,
    htmlDoRelatorioDapc: htmlDoRelatorioDapc,
    limparDadosRelatorioDapc: limparDadosRelatorioDapc,
    mesDoPcaRelatorioDapc: mesDoPcaRelatorioDapc,
    podeCongelarRelatorioDapc: podeCongelarRelatorioDapc,
  };
}
