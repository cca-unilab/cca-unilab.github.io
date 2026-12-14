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
  let acao = '?';
  try {
    const req = JSON.parse(e.postData.contents);
    acao = req.acao;
    marcarTempo('carregar');
    if (req.acao === 'publico_tr') {
      // F20 (14/12/2026): demandante pelo link pessoal, sem login; só a chave do link dá acesso (itens_tr.js)
      resposta = atenderLinkTr(req);
      marcarTempo('link_tr');
    } else if (typeof req.acao === 'string' && req.acao.indexOf('publico_') === 0) {
      // F14 (07/12/2026): visão de visitante — pedidos públicos, sem sessão (só os campos liberados em publico_nucleo.js)
      resposta = atenderPublico(req);
      if (req.acao === 'publico_calendario') contarVisitaPublica(); // rodapé "Uso do sistema" (uso.js)
      marcarTempo('publico');
    } else {
      resposta = comTrava(function () {
        const planilha = abrirPlanilha();
        marcarTempo('abrir_planilha');
        const ctx = contextoAcesso(planilha);
        if (req.acao === 'login') return entrar(ctx, req.usuario, req.senha);
        const sessao = validarSessao(ctx, req.token, req.ativo === true);
        marcarTempo('sessao');
        const r = sessao.ok ? atenderComSessao(planilha, ctx, sessao, req) : sessao;
        marcarTempo('atender');
        return r;
      });
      // 09/12/2026: pedidos que consultam o SEI ou o PNCP fazem a consulta SEM a trava (ninguém fica na fila esperando
      // o SEI responder) e só pegam a trava de novo para gravar (comTrava). Ver SEGURANCA.md, "SEI lento trava a fila".
      if (resposta && typeof resposta.foraDaTrava === 'function') resposta = resposta.foraDaTrava();
    }
  } catch (erro) {
    // Nunca devolve (nem registra) o corpo da requisição: pode conter senha
    resposta = { ok: false, erro: String(erro && erro.message ? erro.message : erro) };
  }
  const texto = JSON.stringify(resposta);
  marcarTempo('montar_resposta');
  registrarMedicao(acao);
  return ContentService.createTextOutput(texto).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Trava do servidor (uma gravação por vez). Espera até 30 s pela vez; ao soltar, grava de verdade na planilha antes
 * (SpreadsheetApp.flush): sem isso, a gravação poderia acontecer depois de soltar a trava, e o pedido seguinte leria
 * a versão antiga. As propriedades lidas antes da trava são relidas (outro pedido pode tê-las mudado).
 */
function comTrava(fazer, esperaMs) {
  const trava = LockService.getScriptLock();
  trava.waitLock(esperaMs || 30000);
  marcarTempo('espera_trava');
  propriedadesLidas = null;
  dentroDaTrava = true;
  try {
    return fazer();
  } finally {
    dentroDaTrava = false;
    SpreadsheetApp.flush();
    trava.releaseLock();
    marcarTempo('gravar_e_soltar_trava');
  }
}

let dentroDaTrava = false;

/* ---------------- Propriedades do script (lidas uma vez por pedido) ---------------- */
let propriedadesLidas = null;

// Uma propriedade por vez (getProperties, que lê todas, levava ~1,2 s; cada getProperty, ~0,04 s)
function propriedade(nome) {
  if (!propriedadesLidas) propriedadesLidas = {};
  if (!(nome in propriedadesLidas)) propriedadesLidas[nome] = PropertiesService.getScriptProperties().getProperty(nome);
  return propriedadesLidas[nome] || null;
}

function gravarPropriedade(nome, valor) {
  PropertiesService.getScriptProperties().setProperty(nome, valor);
  if (propriedadesLidas) propriedadesLidas[nome] = valor;
}

/* ---------------- Abas alteradas (09/12/2026) ----------------
   Cada gravação numa aba de dados anota QUANDO a aba mudou pela última vez (a mesma data de _recebido_em das linhas).
   Na sincronização, a aba que não mudou depois do cursor do aparelho nem é aberta: antes, toda sincronização lia as
   ~25 abas inteiras (cerca de 0,25 s cada, mesmo vazias). Aba sem anotação é sempre lida (nada se perde). A anotação é
   gravada na hora, dentro da trava, antes de qualquer outro pedido poder ler. */
const PROP_ABAS_ALTERADAS = 'ABAS_ALTERADAS';

function marcasDasAbas() {
  try {
    return JSON.parse(propriedade(PROP_ABAS_ALTERADAS) || '{}');
  } catch (e) {
    return {};
  }
}

function anotarAbaAlterada(entidade, quando) {
  const marcas = marcasDasAbas();
  if (marcas[entidade] && marcas[entidade] >= quando) return;
  marcas[entidade] = quando;
  gravarPropriedade(PROP_ABAS_ALTERADAS, JSON.stringify(marcas));
}

/**
 * Aba lida inteira que ainda não tem anotação (logo depois de publicar esta mudança, ou depois de esquecer as anotações):
 * anota a data mais recente de _recebido_em que já está nela — o mesmo resultado do filtro por cursor. Só dentro da trava
 * (fora dela, outro pedido pode estar gravando). Aba vazia recebe '0' (menor que qualquer cursor).
 */
function anotarAbaLidaSemMarca(entidade, linhas) {
  if (!dentroDaTrava || marcasDasAbas()[entidade]) return;
  const col = ESQUEMA[entidade].campos.length; // coluna _recebido_em
  let maior = '0';
  linhas.forEach(function (l) { if (String(l[col]) > maior) maior = String(l[col]); });
  anotarAbaAlterada(entidade, maior);
}

/** Recomeço, restauração de cópia, apagar dados do PNCP: esquece as anotações (a próxima sincronização lê tudo). */
function esquecerAbasAlteradas() {
  PropertiesService.getScriptProperties().deleteProperty(PROP_ABAS_ALTERADAS);
  if (propriedadesLidas) propriedadesLidas[PROP_ABAS_ALTERADAS] = null;
}

/**
 * Para alteracoesDesde (nucleo.js): true se a aba com certeza não mudou depois do cursor. As anotações são lidas na
 * primeira pergunta, já depois das gravações deste mesmo pedido.
 */
function abaSemMudancaDesde() {
  let marcas = null;
  return function (entidade, cursor) {
    if (!marcas) marcas = marcasDasAbas();
    return !!marcas[entidade] && marcas[entidade] <= cursor;
  };
}

function abrirPlanilha() {
  const id = propriedade(PROP_PLANILHA);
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
        anotarLeitura(ESQUEMA[entidade].aba, cache.length);
        anotarAbaLidaSemMarca(entidade, cache);
      }
      return cache;
    };
    const anotar = function (valores) { if (gravados) gravados.push({ entidade: entidade, valores: valores }); };
    tabelas[entidade] = {
      linhas: ler,
      atualizar: function (i, valores) {
        ler()[i] = valores;
        abrir().getRange(i + 2, 1, 1, colunas).setValues(linhasSeguras([valores]));
        anotarAbaAlterada(entidade, valores[colunas - 1]);
        anotar(valores);
      },
      anexar: function (valores) {
        ler().push(valores);
        abrir().getRange(cache.length + 1, 1, 1, colunas).setValues(linhasSeguras([valores]));
        anotarAbaAlterada(entidade, valores[colunas - 1]);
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
