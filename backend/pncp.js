// Módulo 1 — sincronização do Plano de Contratações com o PNCP (parte que usa as APIs do Google).
// As regras (agrupar, comparar, histórico) ficam em pncp_nucleo.js, que tem testes.
//
// Quando roda: todo dia de manhã (gatilho criado em configurar()) e pelo botão "Sincronizar agora" do app.

var PNCP_ORGAOS = 'https://pncp.gov.br/api/pncp/v1/orgaos';
var CNPJ_ORGAO = '12397930000100'; // Unilab
var UASG = '158565'; // Redenção/CE — a UASG da CCA (decidido: só ela)

/** Planilha do sistema PCA atual, lida SÓ PARA LEITURA (ponte de compatibilidade). */
// "PCA - ACOMPANHAMENTO" (conta Unilab) — a planilha VIVA do sistema PCA. Não usar a "PCA - 2026 FINAL" (antiga, travada).
var PCA_PLANILHA_ID_PADRAO = '1pll5w020_zJjdC8Mha9h0WcHzJ8ZKj0JmKRBYvTmWcI';
var PROP_PCA_PLANILHA = 'PCA_PLANILHA_ID';
var ABAS_PCA = ['Acompanhamento_PCA', 'Concluido_cancelado'];

/** Busca automática diária. PAUSADA durante os testes da Etapa 1 (pedido em 26/11/2026): mude para true para religar. */
var BUSCA_DIARIA_ATIVA = false;

/** Modo de teste: permite apagar os dados importados pelo app (Ajustes). Desligar ao terminar os testes. */
var MODO_TESTE_PNCP = true;

var ENTIDADES_PNCP = ['contratacoes', 'pncp_itens', 'historico', 'sincronizacoes'];
var PROP_GERACAO_PNCP = 'PNCP_GERACAO';

/** Muda a cada "apagar dados importados"; o app compara e limpa a cópia dele quando muda. */
function geracaoPncp() {
  return PropertiesService.getScriptProperties().getProperty(PROP_GERACAO_PNCP) || '1';
}

/** Apaga SÓ os dados importados do PNCP (as 4 abas do Módulo 1) para recomeçar do zero. */
function zerarDadosPncp(planilha) {
  if (!MODO_TESTE_PNCP) throw new Error('Apagar os dados importados só é permitido no modo de teste.');
  ENTIDADES_PNCP.forEach(function (entidade) {
    var aba = planilha.getSheetByName(ESQUEMA[entidade].aba);
    var n = aba ? aba.getLastRow() - 1 : 0;
    if (n > 0) aba.getRange(2, 1, n, aba.getLastColumn()).clearContent();
  });
  PropertiesService.getScriptProperties().setProperty(PROP_GERACAO_PNCP, String(Number(geracaoPncp()) + 1));
}

/** Chamado pelo gatilho diário. */
function sincronizarPncpAgendado() {
  if (!BUSCA_DIARIA_ATIVA) return;
  var trava = LockService.getScriptLock();
  trava.waitLock(60000);
  try {
    sincronizarPncp(abrirPlanilha(), 'automática');
  } finally {
    trava.releaseLock();
  }
}

/** Para testar no editor: executa uma sincronização e mostra o resumo no registro. */
function testarSincronizacaoPncp() {
  var r = sincronizarPncp(abrirPlanilha(), 'manual (editor)');
  Logger.log(JSON.stringify(r, null, 2));
}

/**
 * Busca o PNCP (ano atual e seguinte) e o PCA atual, compara com a planilha e grava só o que mudou.
 * Devolve { resultado, resumo, detalhes }. Nunca lança erro: falhas viram registro em Sincronizacoes.
 */
function sincronizarPncp(planilha, origem) {
  var inicio = new Date().toISOString();
  var avisos = [];
  var resultado = 'ok';
  var resumoTexto = '';

  try {
    // 1. PNCP
    var anoAtual = Number(Utilities.formatDate(new Date(), 'America/Fortaleza', 'yyyy'));
    var anos = [];
    var crus = [];
    [anoAtual, anoAtual + 1].forEach(function (ano) {
      try {
        var itens = buscarItensPlanoPncp(ano);
        if (itens === null) {
          avisos.push('PCA ' + ano + ' ainda não publicado no PNCP');
          return;
        }
        anos.push(ano);
        crus = crus.concat(itens);
      } catch (e) {
        avisos.push('PCA ' + ano + ': ' + mensagemDe(e));
      }
    });
    if (!anos.length) throw new Error('Nenhum plano pôde ser lido do PNCP. ' + avisos.join(' | '));
    var agrupado = agruparItensPncp(crus, UASG);

    // 2. Ponte com o PCA atual (se falhar, segue sem ela)
    var pca = null;
    try {
      var lido = lerPlanilhaPca(new Date().toISOString());
      pca = lido.ponte;
      gravarOpcoesSeMudaram(planilha, lido.opcoes, new Date().toISOString());
    } catch (e) {
      avisos.push('Planilha do PCA atual não lida: ' + mensagemDe(e));
    }

    // 3. Comparar e gravar
    var agora = new Date().toISOString();
    var atual = { contratacoes: lerRegistros(planilha, 'contratacoes'), itens: lerRegistros(planilha, 'pncp_itens') };
    var cargaInicial = atual.contratacoes.length === 0;
    var m = mesclarPncp(atual, { anos: anos, contratacoes: agrupado.contratacoes, itens: agrupado.itens, pca: pca }, agora, function () {
      return Utilities.getUuid();
    });
    gravarRegistros(planilha, 'contratacoes', m.contratacoes, agora);
    gravarRegistros(planilha, 'pncp_itens', m.itens, agora);
    gravarRegistros(planilha, 'historico', m.historico, agora);

    resumoTexto = descreverResumo(m.resumo, cargaInicial) + ' (anos: ' + anos.join(', ') + ')';
    if (avisos.length) resultado = 'aviso';
  } catch (e) {
    resultado = 'erro';
    resumoTexto = mensagemDe(e);
  }

  var fim = new Date().toISOString();
  var registro = {
    id: Utilities.getUuid(), inicio: inicio, fim: fim, origem: origem, resultado: resultado,
    resumo: resumoTexto, detalhes: avisos.join(' | '), criado_em: fim, atualizado_em: fim,
  };
  try {
    gravarRegistros(planilha, 'sincronizacoes', [registro], fim);
  } catch (e) {
    Logger.log('Não foi possível registrar a sincronização: ' + mensagemDe(e));
  }
  return { resultado: resultado, resumo: resumoTexto, detalhes: registro.detalhes };
}

/** Itens crus do plano do ano no PNCP, ou null se o plano do ano ainda não foi publicado. */
function buscarItensPlanoPncp(ano) {
  var urlSeq = PNCP_ORGAOS + '/' + CNPJ_ORGAO + '/pca/' + UASG + '/' + ano + '/sequenciaisplano';
  var r = UrlFetchApp.fetch(urlSeq, { muteHttpExceptions: true });
  if (r.getResponseCode() === 404 || r.getResponseCode() === 204) return null;
  if (r.getResponseCode() !== 200) throw new Error('PNCP respondeu ' + r.getResponseCode() + ' ao localizar o plano');
  var corpo = r.getContentText();
  if (!corpo) return null;
  var seq = JSON.parse(corpo).sequencialPlano;
  if (!seq) return null;

  var urlItens = PNCP_ORGAOS + '/' + CNPJ_ORGAO + '/pca/' + ano + '/' + seq + '/itens';
  var ri = UrlFetchApp.fetch(urlItens, { muteHttpExceptions: true });
  if (ri.getResponseCode() !== 200) throw new Error('PNCP respondeu ' + ri.getResponseCode() + ' ao buscar os itens');
  var itens = JSON.parse(ri.getContentText() || '[]');
  return Array.isArray(itens) ? itens : [];
}

/** Lê abas da planilha do PCA atual (SOMENTE LEITURA) → { nome: { cabecalho, linhas } }. */
function lerAbasPca(nomes) {
  var id = PropertiesService.getScriptProperties().getProperty(PROP_PCA_PLANILHA) || PCA_PLANILHA_ID_PADRAO;
  var ss = SpreadsheetApp.openById(id);
  var abas = {};
  nomes.forEach(function (nome) {
    var aba = ss.getSheetByName(nome);
    if (!aba || aba.getLastRow() < 1) return;
    var valores = aba.getRange(1, 1, aba.getLastRow(), aba.getLastColumn()).getDisplayValues();
    abas[nome] = { cabecalho: valores[0], linhas: valores.slice(1) };
  });
  return abas;
}

var ABAS_APOIO_PCA = ['Modalidades', 'Integrantes', 'Unidades'];

/** Ponte (status etc. por PGC) + listas de opções, numa leitura só. */
function lerPlanilhaPca(agora) {
  var abas = lerAbasPca(ABAS_PCA.concat(ABAS_APOIO_PCA));
  var principais = ABAS_PCA.map(function (n) { return abas[n]; }).filter(Boolean);
  if (!principais.length) throw new Error('abas do PCA não encontradas');
  return { ponte: indexarPca(principais), opcoes: opcoesDoPca(abas, agora) };
}

/** Grava as listas de opções só se mudaram (evita os aparelhos baixarem à toa). */
function gravarOpcoesSeMudaram(planilha, opcoes, agora) {
  var atuais = {};
  lerRegistros(planilha, 'opcoes').forEach(function (o) { atuais[o.id] = JSON.stringify(o.valores); });
  var mudaram = opcoes.filter(function (o) { return atuais[o.id] !== JSON.stringify(o.valores); });
  gravarRegistros(planilha, 'opcoes', mudaram, agora);
}

/**
 * MODO DE TESTE — Ajustes → "Copiar dados do PCA": (re)cria a ficha de TODAS as contratações a partir da
 * planilha do PCA atual (status, modalidade, integrante titular, UD, processos, valores; prioridade pela
 * Portaria 811). Substitui o que estiver nas fichas. Regras em fichas_nucleo.js.
 */
function copiarDadosPca(planilha) {
  if (!MODO_TESTE_PNCP) throw new Error('A cópia do PCA só é permitida no modo de teste.');
  var agora = new Date().toISOString();
  var contratacoes = lerRegistros(planilha, 'contratacoes');
  if (!contratacoes.length) throw new Error('Sincronize com o PNCP antes de copiar os dados do PCA.');
  var abas = lerAbasPca(ABAS_PCA.concat(ABAS_APOIO_PCA));
  var principais = ABAS_PCA.map(function (n) { return abas[n]; }).filter(Boolean);
  if (!principais.length) throw new Error('abas do PCA não encontradas');
  var fichas = fichasDoPca(contratacoes, indexarFichasPca(principais), agora);
  gravarRegistros(planilha, 'fichas', fichas, agora);
  gravarOpcoesSeMudaram(planilha, opcoesDoPca(abas, agora), agora);
  var classificadas = fichas.filter(function (f) { return f.prioridade > 0; }).length;
  return { fichas: fichas.length, classificadas: classificadas };
}

/** Todos os registros de uma entidade (lidos da aba). */
/** Aba da entidade; se ainda não existir (entidade nova), é criada. */
function abaDaEntidade(planilha, entidade) {
  return planilha.getSheetByName(ESQUEMA[entidade].aba) || prepararAba(planilha, ESQUEMA[entidade].aba, cabecalho(entidade));
}

function lerRegistros(planilha, entidade) {
  var aba = abaDaEntidade(planilha, entidade);
  var n = aba.getLastRow() - 1;
  if (n < 1) return [];
  var colunas = cabecalho(entidade).length;
  return aba.getRange(2, 1, n, colunas).getDisplayValues()
    .filter(function (l) { return l[0] !== ''; })
    .map(function (l) { return linhaParaRegistro(entidade, l); });
}

/**
 * Atualiza (pelo id) ou acrescenta registros numa gravação só. As linhas gravadas recebem
 * _recebido_em = agora, e por isso os aparelhos baixam a novidade na próxima sincronização.
 */
function gravarRegistros(planilha, entidade, registros, agora) {
  if (!registros || !registros.length) return;
  var aba = abaDaEntidade(planilha, entidade);
  var colunas = cabecalho(entidade).length;
  var n = aba.getLastRow() - 1;
  var linhas = n > 0 ? aba.getRange(2, 1, n, colunas).getDisplayValues() : [];
  var indice = {};
  linhas.forEach(function (l, i) { if (l[0] !== '') indice[String(l[0])] = i; });

  registros.forEach(function (reg) {
    var linha = registroParaLinha(entidade, reg, agora);
    if (indice[reg.id] !== undefined) linhas[indice[reg.id]] = linha;
    else {
      indice[reg.id] = linhas.length;
      linhas.push(linha);
    }
  });

  var faltam = linhas.length + 1 - aba.getMaxRows();
  if (faltam > 0) aba.insertRowsAfter(aba.getMaxRows(), faltam + 100);
  var intervalo = aba.getRange(2, 1, linhas.length, colunas);
  intervalo.setNumberFormat('@');
  intervalo.setValues(linhas);
}

/** Cria o gatilho diário (6h) se ainda não existir. Chamado por configurar(). */
function garantirGatilhoPncp() {
  var existe = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'sincronizarPncpAgendado';
  });
  if (!existe) ScriptApp.newTrigger('sincronizarPncpAgendado').timeBased().everyDays(1).atHour(6).create();
}

function mensagemDe(e) {
  return String(e && e.message ? e.message : e);
}
