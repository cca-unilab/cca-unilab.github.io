// API do app (Google Apps Script, publicada como "App da Web").
// Toda requisição precisa de um código de sessão válido, obtido com usuário e senha (acesso.js).

const PROP_PLANILHA = 'PLANILHA_ID';
const ABA_LOG = 'LOG_SYNC';
const MAX_LINHAS_LOG = 3000;
const CABECALHO_LOG = ['data_hora', 'entidade', 'registro_id', 'operacao', 'resultado', 'mensagem', 'usuario'];

function doGet() {
  return ContentService.createTextOutput('API ativa (versão ' + VERSAO_API + ').');
}

function doPost(e) {
  let resposta;
  try {
    const req = JSON.parse(e.postData.contents);
    // F14 (07/12/2026): visão de visitante — pedidos públicos, sem sessão (só os campos liberados em publico_nucleo.js)
    if (typeof req.acao === 'string' && req.acao.indexOf('publico_') === 0) {
      return ContentService.createTextOutput(JSON.stringify(atenderPublico(req))).setMimeType(ContentService.MimeType.JSON);
    }
    const trava = LockService.getScriptLock();
    trava.waitLock(30000);
    try {
      const planilha = abrirPlanilha();
      const ctx = contextoAcesso(planilha);
      if (req.acao === 'login') {
        resposta = entrar(ctx, req.usuario, req.senha);
      } else {
        const sessao = validarSessao(ctx, req.token, req.ativo === true);
        resposta = sessao.ok ? atenderComSessao(planilha, ctx, sessao, req) : sessao;
      }
    } finally {
      trava.releaseLock();
    }
  } catch (erro) {
    // Nunca devolve (nem registra) o corpo da requisição: pode conter senha
    resposta = { ok: false, erro: String(erro && erro.message ? erro.message : erro) };
  }
  return ContentService.createTextOutput(JSON.stringify(resposta)).setMimeType(ContentService.MimeType.JSON);
}

function abrirPlanilha() {
  const id = PropertiesService.getScriptProperties().getProperty(PROP_PLANILHA);
  if (!id) throw new Error('Execute configurar() no editor do Apps Script primeiro.');
  return SpreadsheetApp.openById(id);
}

/** Adapta cada aba ao formato esperado pelo núcleo (lê uma vez, grava linha a linha). */
/**
 * Abas da planilha como tabelas. Cada aba só é aberta quando o pedido a usa (F09, 03/12/2026: antes abria todas a cada
 * pedido). gravados (opcional): lista onde se anota cada linha gravada, para a resposta devolver o que mudou.
 */
function tabelasDaPlanilha(planilha, gravados) {
  const tabelas = {};
  Object.keys(ESQUEMA).forEach(function (entidade) {
    const colunas = cabecalho(entidade).length;
    let aba = null;
    const abrir = function () {
      if (aba) return aba;
      aba = planilha.getSheetByName(ESQUEMA[entidade].aba);
      // Entidade nova: cria a aba sozinha (sem precisar rodar configurar() de novo)
      if (!aba) aba = prepararAba(planilha, ESQUEMA[entidade].aba, cabecalho(entidade));
      else migrarColunasNovas(aba, cabecalho(entidade)); // campo novo no ESQUEMA (configurar.js)
      return aba;
    };
    let cache = null;
    const ler = function () {
      if (cache === null) {
        const n = abrir().getLastRow() - 1;
        cache = n > 0 ? linhasLidas(aba.getRange(2, 1, n, colunas).getDisplayValues()) : [];
      }
      return cache;
    };
    const anotar = function (valores) { if (gravados) gravados.push({ entidade: entidade, valores: valores }); };
    tabelas[entidade] = {
      linhas: ler,
      atualizar: function (i, valores) {
        ler()[i] = valores;
        abrir().getRange(i + 2, 1, 1, colunas).setValues(linhasSeguras([valores]));
        anotar(valores);
      },
      anexar: function (valores) {
        ler().push(valores);
        abrir().getRange(cache.length + 1, 1, 1, colunas).setValues(linhasSeguras([valores]));
        anotar(valores);
      },
    };
  });
  return tabelas;
}

function registrarLog(planilha, linhas) {
  let aba = planilha.getSheetByName(ABA_LOG);
  if (aba.getLastColumn() < CABECALHO_LOG.length) aba = prepararAba(planilha, ABA_LOG, CABECALHO_LOG);
  aba.getRange(aba.getLastRow() + 1, 1, linhas.length, linhas[0].length).setValues(linhasSeguras(linhas));
  const excesso = aba.getLastRow() - 1 - MAX_LINHAS_LOG;
  if (excesso > 500) aba.deleteRows(2, excesso);
}
