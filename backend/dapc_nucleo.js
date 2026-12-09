// Dados da DAPC vindos do PCA atual ("Atualizar pelo PCA") — JavaScript puro: roda no Apps Script (pca.js) e nos testes do app.
// Regras: ESPECIFICACAO.md, seção 5 ("Tela Acompanhamento da DAPC"). Só preenche o que está vazio; nunca muda etapa nem Status.

/** Entrega da DAPC no PCA → item da Linha de produção. As demais não viram item (a abertura vai para o histórico). */
const ITEM_DA_ENTREGA = {
  'DFD inserido': 'dfd',
  'Equipe instituída': 'portaria',
  'ETP': 'etp',
  'Pesquisa de preços': 'pesquisa',
  'Termo de Referência - minuta': 'tr',
  'Análise realizada': 'analise',
  'TR - versão final': 'tr_final',
};
const ENTREGA_ABERTURA = 'Abertura do processo';

/** "29/11/2026" ou "2026-11-29" → "2026-11-29" ('' se não for data). */
function dataDoPca(texto) {
  const t = String(texto || '').trim();
  const br = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (br) return br[3] + '-' + ('0' + br[2]).slice(-2) + '-' + ('0' + br[1]).slice(-2);
  const iso = t.match(/^\d{4}-\d{2}-\d{2}/);
  return iso ? iso[0] : '';
}

/** Aba do PCA → lista de objetos, pelo nome das colunas. */
function objetosDaAba(aba) {
  if (!aba) return [];
  const cab = (aba.cabecalho || []).map(function (n) { return String(n).trim(); });
  return (aba.linhas || []).map(function (linha) {
    const o = {};
    cab.forEach(function (n, i) { if (n && !(n in o)) o[n] = linha[i] === null || linha[i] === undefined ? '' : String(linha[i]).trim(); });
    return o;
  });
}

/**
 * Registros a gravar a partir das abas do PCA (Acompanhamento_PCA, Concluido_cancelado, DAPC_Entregas, DAPC_Observacoes,
 * Integrantes). Pode ser repetida: não duplica nem troca o que já está preenchido.
 * atuais: { contratacoes, fichas, linhas, linha_historico, dapc }. ctx: { usuario, agora, hoje, novoId }.
 * regras: { CAMINHOS_LINHA, itensDaEtapa } (linha_nucleo.js).
 * Devolve { gravar: { linhas, linha_historico, dapc }, itens, observacoes, sinteses, fora }.
 * fora = entregas que não couberam (demanda sem etapa, etapa ainda não alcançada, ou tipo sem item correspondente).
 */
function importarDapc(abas, atuais, ctx, regras) {
  const pgcDoId = {};
  const sintesePorId = {};
  ['Acompanhamento_PCA', 'Concluido_cancelado'].forEach(function (nome) {
    objetosDaAba(abas[nome]).forEach(function (o) {
      if (!o.ID || !o.PGC) return;
      pgcDoId[o.ID] = o.PGC;
      if (o['Síntese do Objeto'] && !sintesePorId[o.ID]) sintesePorId[o.ID] = o['Síntese do Objeto'];
    });
  });
  // Pela ID da linha do PCA (várias demandas no mesmo PGC: cada parte tem a sua); sem ela, a original do PGC
  const contratacaoDoPgc = {};
  const contratacaoDoPcaId = {};
  atuais.contratacoes.forEach(function (c) {
    if (!c.parte_de) contratacaoDoPgc[c.pgc] = c;
    if (c.pca_id) contratacaoDoPcaId[c.pca_id] = c;
  });
  const contratacaoDe = function (id) { return contratacaoDoPcaId[id] || contratacaoDoPgc[pgcDoId[id]] || null; };
  const vocativo = {};
  objetosDaAba(abas.Integrantes).forEach(function (o) { if (o.SIAPE) vocativo[o.SIAPE] = o.Vocativo; });
  const porId = function (lista) {
    const m = {};
    lista.forEach(function (x) { m[x.id] = x; });
    return m;
  };
  const fichas = porId(atuais.fichas);
  const linhas = porId(atuais.linhas);
  const historicos = porId(atuais.linha_historico);
  const jaDapc = porId(atuais.dapc);
  const r = { gravar: { linhas: [], linha_historico: [], dapc: [] }, itens: 0, observacoes: 0, sinteses: 0, fora: 0 };
  const anotar = function (id, contratacao, tipo, dados) {
    const h = {
      id: id, contratacao: contratacao, linha: 1, data: ctx.agora, usuario: ctx.usuario, tipo: tipo, etapa_de: 0, etapa_para: 0,
      dia: '', item: '', de: '', para: '', motivo: '', criado_em: ctx.agora, atualizado_em: ctx.agora,
    };
    Object.keys(dados).forEach(function (k) { h[k] = dados[k]; });
    r.gravar.linha_historico.push(h);
  };

  // Entregas, por demanda e tipo: vale a 1ª de cada tipo, e o último TR final (como no PCA)
  const entregas = {};
  objetosDaAba(abas.DAPC_Entregas).forEach(function (e) {
    const c = contratacaoDe(e.ID);
    const data = dataDoPca(e.Data);
    const tipo = e['Tipo de Entrega'];
    if (!c || !data || data > ctx.hoje || (!ITEM_DA_ENTREGA[tipo] && tipo !== ENTREGA_ABERTURA)) {
      r.fora++;
      return;
    }
    const daDemanda = (entregas[c.id] = entregas[c.id] || {});
    const antes = daDemanda[tipo];
    if (!antes || (tipo === 'TR - versão final' ? data > antes.data : data < antes.data)) {
      daDemanda[tipo] = { data: data, por: vocativo[e['SIAPE Responsável']] || '' };
    }
  });

  Object.keys(entregas).forEach(function (id) {
    const l = linhas[id + '#1'];
    const ficha = fichas[id];
    const status = ficha ? Number(String(ficha.status).charAt(0)) : 0;
    const eventos = atuais.linha_historico.filter(function (h) { return h.contratacao === id && h.linha === 1; });
    const itens = {};
    if (l) Object.keys(l.itens || {}).forEach(function (k) { itens[k] = l.itens[k]; });
    let novos = 0;
    Object.keys(entregas[id]).forEach(function (tipo) {
      const e = entregas[id][tipo];
      if (tipo === ENTREGA_ABERTURA) {
        if (eventos.some(function (h) { return h.tipo === 'abertura'; })) return;
        anotar('pca-abertura-' + id, id, 'abertura', { dia: e.data, para: ficha ? ficha.processo_contratacao : '', motivo: 'trazida do PCA' });
        return;
      }
      const chave = ITEM_DA_ENTREGA[tipo];
      if (itens[chave]) return;
      const etapa = !l ? 0 : regras.CAMINHOS_LINHA[l.caminho].etapas.filter(function (x) {
        return x <= l.etapa && regras.itensDaEtapa(l.caminho, x).some(function (i) { return i.chave === chave; });
      })[0];
      // Não remarca o que uma pessoa desmarcou, nem usa entrega anterior à última volta de etapa
      const ultimo = eventos.filter(function (h) { return h.tipo === 'item' && h.item === chave; }).pop();
      const volta = eventos.filter(function (h) { return h.tipo === 'volta' && h.etapa_para <= etapa; }).pop();
      if (!etapa || status < 1 || status > 4 || (ultimo && ultimo.para === '') || (volta && e.data <= volta.data.slice(0, 10))) {
        r.fora++;
        return;
      }
      itens[chave] = { situacao: 'feito', em: ctx.hoje, por: e.por || ctx.usuario, motivo: '', documento: '', incluido_em: e.data };
      anotar(ctx.novoId(), id, 'item', { etapa_de: etapa, etapa_para: etapa, dia: e.data, item: chave, para: 'feito', motivo: 'trazido do PCA' });
      novos++;
    });
    if (!novos) return;
    r.itens += novos;
    const nova = {};
    Object.keys(l).forEach(function (k) { nova[k] = l[k]; });
    nova.itens = itens;
    nova.atualizado_em = ctx.agora;
    r.gravar.linhas.push(nova);
  });

  objetosDaAba(abas.DAPC_Observacoes).forEach(function (o) {
    const c = contratacaoDe(o.ID);
    const id = 'pca-' + o['ID Observação'];
    const dia = dataDoPca(o.Data);
    if (!c || !o['ID Observação'] || !o.Texto || !dia || historicos[id]) return;
    anotar(id, c.id, 'anotacao', { dia: dia, motivo: o.Texto, usuario: vocativo[o['SIAPE Autor']] || 'PCA' });
    r.observacoes++;
  });

  const comSintese = {};
  Object.keys(sintesePorId).forEach(function (idPca) {
    const c = contratacaoDe(idPca);
    if (!c || comSintese[c.id] || (jaDapc[c.id] && jaDapc[c.id].sintese)) return;
    comSintese[c.id] = true;
    r.gravar.dapc.push({
      id: c.id, ano: c.ano, sintese: sintesePorId[idPca].slice(0, 120), usuario: ctx.usuario,
      criado_em: jaDapc[c.id] ? jaDapc[c.id].criado_em : ctx.agora, atualizado_em: ctx.agora,
    });
    r.sinteses++;
  });
  return r;
}

if (typeof module !== 'undefined') {
  module.exports = { importarDapc: importarDapc, dataDoPca: dataDoPca };
}
