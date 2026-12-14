// F20 (14/12/2026): Itens do Termo de Referência no Apps Script — liga a ação "itens_tr" (DAPC, com login) e o pedido público
// "publico_tr" (demandante, pelo link pessoal) à planilha e ao catálogo do Compras.gov.br. Regras em itens_tr_nucleo.js.

const URL_CATALOGO_TR = 'https://dadosabertos.compras.gov.br';
const SEGUNDOS_CACHE_CATALOGO_TR = 21600; // 6 horas (o máximo do CacheService)

/** Uma consulta ao catálogo. null = não respondeu. */
function buscarCatalogoTr(caminho) {
  try {
    const r = UrlFetchApp.fetch(URL_CATALOGO_TR + caminho, { muteHttpExceptions: true });
    return r.getResponseCode() === 200 ? JSON.parse(r.getContentText('UTF-8')) : null;
  } catch (e) {
    return null;
  }
}

/**
 * Código do CATMAT/CATSER → { situacao, descricao, ncm, margem, unidades }. O endereço é sempre o do Compras.gov.br e o código
 * já foi conferido (só números). Fica guardado 6 horas. Chamar SEM a trava do servidor: pode demorar alguns segundos.
 */
function consultarCatalogoTr(tipo, codigo) {
  const cache = CacheService.getScriptCache();
  const chave = 'catalogo_tr_' + tipo + '_' + codigo;
  const guardado = cache.get(chave);
  if (guardado) return JSON.parse(guardado);
  const servico = tipo === 'servico';
  const item = lerItemCatalogoTr(tipo, codigo, buscarCatalogoTr(servico
    ? '/modulo-servico/6_consultarItemServico?pagina=1&tamanhoPagina=10&codigoServico=' + codigo
    : '/modulo-material/4_consultarItemMaterial?pagina=1&tamanhoPagina=10&codigoItem=' + codigo));
  let completo = item.situacao !== 'nao_conferido';
  if (item.situacao === 'ativo' || item.situacao === 'inativo') {
    const unidades = servico
      ? buscarCatalogoTr('/modulo-servico/7_consultarUndMedidaServico?pagina=1&codigoServico=' + codigo)
      : item.pdm ? buscarCatalogoTr('/modulo-material/6_consultarMaterialUnidadeFornecimento?pagina=1&tamanhoPagina=500&codigoPdm=' + item.pdm) : { resultado: [] };
    item.unidades = lerUnidadesCatalogoTr(tipo, unidades);
    completo = !!unidades;
  }
  delete item.pdm;
  if (completo) {
    try { cache.put(chave, JSON.stringify(item), SEGUNDOS_CACHE_CATALOGO_TR); } catch (e) { /* grande demais: só não guarda */ }
  }
  return item;
}

/** { recusa } ou { catalogo } para um pedido que traz tipo e código (consulta ou item a gravar). */
function catalogoDoPedidoTr(dados) {
  const d = dados || {};
  const codigo = String(d.codigo || '').trim();
  const problema = problemaDoCodigoTr(d.tipo, codigo);
  return problema ? { recusa: { ok: false, erro: problema } } : { catalogo: consultarCatalogoTr(d.tipo, codigo) };
}

function contextoItensTr(tabelas, agora, hoje) {
  const cripto = criptoDoGoogle();
  return {
    banco: bancoDeTabelas(tabelas, agora), coordena: false, areas: [], usuario: '', agora: agora, hoje: hoje,
    novoId: function () { return Utilities.getUuid(); },
    sha256: cripto.sha256,
    aleatorio: cripto.aleatorioHex,
  };
}

/* ---------------- DAPC (com login) ---------------- */

function contextoItensTrDaEquipe(tabelas, ctx, u) {
  return Object.assign(contextoItensTr(tabelas, ctx.agora, ctx.hoje), { coordena: camposPermitidos(u, 'fichas') === '*', areas: u.areas || [], usuario: u.nome });
}

/** Ação "itens_tr" que não consulta o catálogo (já com a trava). */
function atenderItensTr(tabelas, ctx, u, req) {
  const r = executarItensTr(contextoItensTrDaEquipe(tabelas, ctx, u), req, null);
  // Quem abriu (ou fechou) o acesso externo fica também na Auditoria (além do histórico da lista)
  if (r.ok && ['gerar_link', 'renovar_link', 'cancelar_link'].indexOf(req.op) !== -1) auditar(ctx, u.login, 'itens_tr_' + req.op, r.lista.id, r.lista.link_pessoa);
  return r;
}

/** Ações "catalogo" e "salvar_item": o Compras.gov.br é consultado SEM a trava; só a gravação a pega de novo. */
function itensTrForaDaTrava(planilha, ctx, u, req) {
  if (!podeItensTr({ coordena: camposPermitidos(u, 'fichas') === '*', areas: u.areas || [] })) return negar();
  const consulta = catalogoDoPedidoTr(req.op === 'catalogo' ? req : req.item);
  marcarTempo('catalogo');
  if (consulta.recusa) return consulta.recusa;
  if (req.op === 'catalogo') return { ok: true, catalogo: consulta.catalogo };
  return comTrava(function () {
    const c = contextoComHoraNova(ctx);
    const gravados = [];
    const tabelas = tabelasDaPlanilha(planilha, gravados);
    const congelada = problemaCongelada(bancoDeTabelas(tabelas, c.agora), { contratacao: req.contratacao });
    if (congelada) return { ok: false, erro: congelada };
    const r = executarItensTr(contextoItensTrDaEquipe(tabelas, c, u), req, consulta.catalogo);
    if (r.ok) r.alterados = registrosGravados(gravados);
    return r;
  });
}

/* ---------------- Demandante (link pessoal, sem login) ---------------- */

/**
 * Pedido público "publico_tr" { chave, op, … } (chamado em doPost, sem sessão). Só a chave do link dá acesso, e só à demanda
 * dela. A chave é conferida antes de qualquer consulta ao catálogo: sem link valendo, o servidor não consulta nada.
 */
function atenderLinkTr(req) {
  const recusa = { ok: false, erro: ERRO_LINK_TR, codigo: 410 };
  if (!chaveValidaTr(req.chave)) return recusa;
  const planilha = abrirPlanilha();
  const contexto = function () {
    const agora = new Date();
    return contextoItensTr(tabelasDaPlanilha(planilha), agora.toISOString(), Utilities.formatDate(agora, Session.getScriptTimeZone(), 'yyyy-MM-dd'));
  };
  const semTrava = contexto();
  if (req.op === 'abrir') return executarLinkTr(semTrava, req, null, function () { return ''; });
  if (!listaDoLinkTr(semTrava, req.chave)) return recusa;
  let catalogo = null;
  if (req.op === 'catalogo' || req.op === 'salvar_item') {
    const consulta = catalogoDoPedidoTr(req.op === 'catalogo' ? req : req.item);
    if (consulta.recusa) return consulta.recusa;
    if (req.op === 'catalogo') return { ok: true, catalogo: consulta.catalogo };
    catalogo = consulta.catalogo;
  }
  return comTrava(function () {
    const c = contexto();
    return executarLinkTr(c, req, catalogo, function (contratacao) { return problemaCongelada(c.banco, { contratacao: contratacao }); });
  });
}
