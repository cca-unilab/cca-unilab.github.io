// API do app (Google Apps Script, publicada como "App da Web").
// Toda requisição precisa do token secreto gerado em configurar().

var PROP_PLANILHA = 'PLANILHA_ID';
var PROP_TOKEN = 'TOKEN';
var ABA_LOG = 'LOG_SYNC';
var MAX_LINHAS_LOG = 3000;

function doGet() {
  return ContentService.createTextOutput('API ativa (versão ' + VERSAO_API + ').');
}

function doPost(e) {
  var resposta;
  try {
    var req = JSON.parse(e.postData.contents);
    var token = PropertiesService.getScriptProperties().getProperty(PROP_TOKEN);
    if (!token || req.token !== token) {
      resposta = { ok: false, erro: 'Token inválido', codigo: 401 };
    } else {
      var trava = LockService.getScriptLock();
      trava.waitLock(30000);
      try {
        var planilha = abrirPlanilha();
        if (req.acao === 'sincronizar_pncp') {
          // Botão "Sincronizar agora" (pncp.js). O app baixa o resultado na sincronização seguinte.
          resposta = { ok: true, pncp: sincronizarPncp(planilha, 'manual') };
        } else if (req.acao === 'copiar_pca') {
          // Ajustes → "Copiar dados do PCA" (só no modo de teste)
          resposta = { ok: true, copia: copiarDadosPca(planilha) };
        } else if (req.acao === 'zerar_pncp') {
          // Ajustes → "Apagar dados importados" (só no modo de teste)
          zerarDadosPncp(planilha);
          resposta = { ok: true, geracao_pncp: geracaoPncp() };
        } else {
          var tabelas = tabelasDaPlanilha(planilha);
          resposta = processar(tabelas, req, new Date().toISOString());
          if (resposta.log && resposta.log.length) registrarLog(planilha, resposta.log);
          delete resposta.log;
          if (req.acao === 'ping') resposta.planilha = planilha.getUrl();
          resposta.geracao_pncp = geracaoPncp();
          resposta.modo_teste_pncp = MODO_TESTE_PNCP;
        }
      } finally {
        trava.releaseLock();
      }
    }
  } catch (erro) {
    resposta = { ok: false, erro: String(erro && erro.message ? erro.message : erro) };
  }
  return ContentService.createTextOutput(JSON.stringify(resposta)).setMimeType(ContentService.MimeType.JSON);
}

function abrirPlanilha() {
  var id = PropertiesService.getScriptProperties().getProperty(PROP_PLANILHA);
  if (!id) throw new Error('Execute configurar() no editor do Apps Script primeiro.');
  return SpreadsheetApp.openById(id);
}

/** Adapta cada aba ao formato esperado pelo núcleo (lê uma vez, grava linha a linha). */
function tabelasDaPlanilha(planilha) {
  var tabelas = {};
  Object.keys(ESQUEMA).forEach(function (entidade) {
    var aba = planilha.getSheetByName(ESQUEMA[entidade].aba);
    // Entidade nova: cria a aba sozinha (sem precisar rodar configurar() de novo)
    if (!aba) aba = prepararAba(planilha, ESQUEMA[entidade].aba, cabecalho(entidade));
    var colunas = cabecalho(entidade).length;
    var cache = null;
    var ler = function () {
      if (cache === null) {
        var n = aba.getLastRow() - 1;
        cache = n > 0 ? aba.getRange(2, 1, n, colunas).getDisplayValues() : [];
      }
      return cache;
    };
    tabelas[entidade] = {
      linhas: ler,
      atualizar: function (i, valores) {
        ler()[i] = valores;
        aba.getRange(i + 2, 1, 1, colunas).setValues([valores]);
      },
      anexar: function (valores) {
        ler().push(valores);
        aba.getRange(cache.length + 1, 1, 1, colunas).setValues([valores]);
      },
    };
  });
  return tabelas;
}

function registrarLog(planilha, linhas) {
  var aba = planilha.getSheetByName(ABA_LOG);
  aba.getRange(aba.getLastRow() + 1, 1, linhas.length, linhas[0].length).setValues(linhas);
  var excesso = aba.getLastRow() - 1 - MAX_LINHAS_LOG;
  if (excesso > 500) aba.deleteRows(2, excesso);
}
