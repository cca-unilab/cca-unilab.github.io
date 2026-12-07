// Cópias de segurança da planilha no Apps Script (Drive da conta Unilab). As regras ficam em backup_nucleo.js.
//
// ► FUNÇÕES PARA RODAR PELO EDITOR:
//   - instalarGatilhoBackupAutomatico() : cria o gatilho do meio-dia (pode rodar várias vezes) e já faz a cópia de hoje.
//   - executarBackupAutomatico()        : faz a cópia de hoje agora (se ainda não existir).
//   - removerGatilhoBackupAutomatico()  : desliga a cópia automática.
//
// As cópias ficam na subpasta "Backups", criada ao lado da planilha. Se a planilha mudar de pasta, a próxima cópia cria
// "Backups" na pasta nova (a antiga continua onde estava: mova-a junto com a planilha).

const HORA_BACKUP_AUTO = 12;
const FUNCAO_GATILHO_BACKUP = 'gatilhoBackupAutomatico';
const PASTA_BACKUPS = 'Backups';
const PROP_GERACAO_DADOS = 'DADOS_GERACAO';

/** Muda a cada restauração; o app compara e baixa tudo de novo quando muda (motor.ts, conferirGeracaoDados). */
function geracaoDados() {
  return PropertiesService.getScriptProperties().getProperty(PROP_GERACAO_DADOS) || '1';
}

const agoraFormatado = (formato) => Utilities.formatDate(new Date(), Session.getScriptTimeZone(), formato);

function pastaDaPlanilha(planilha) {
  const pais = DriveApp.getFileById(planilha.getId()).getParents();
  return pais.hasNext() ? pais.next() : DriveApp.getRootFolder();
}

/** A subpasta "Backups" ao lado da planilha (null se não existir e criar = false). */
function pastaBackups(planilha, criar) {
  const pai = pastaDaPlanilha(planilha);
  const achadas = pai.getFoldersByName(PASTA_BACKUPS);
  if (achadas.hasNext()) return achadas.next();
  return criar ? pai.createFolder(PASTA_BACKUPS) : null;
}

/** Copia a planilha inteira para "Backups". Se já houver um arquivo com esse nome, não cria outro (devolve null). */
function copiarPlanilha(planilha, nome) {
  const pasta = pastaBackups(planilha, true);
  if (pasta.getFilesByName(nome).hasNext()) return null;
  SpreadsheetApp.flush();
  return DriveApp.getFileById(planilha.getId()).makeCopy(nome, pasta);
}

function arquivosDaPasta(pasta) {
  const lista = [];
  if (!pasta) return lista;
  const arquivos = pasta.getFilesByType(MimeType.GOOGLE_SHEETS);
  while (arquivos.hasNext()) {
    const a = arquivos.next();
    lista.push({ id: a.getId(), nome: a.getName(), criado: a.getDateCreated().toISOString(), url: a.getUrl() });
  }
  return lista;
}

/** Cópia automática do dia + limpeza das antigas. Sem trava: quem chama já a tem. */
function fazerBackupDoDia(planilha) {
  const nome = nomeBackupAuto(planilha.getName(), agoraFormatado('dd/MM/yyyy'));
  const copia = copiarPlanilha(planilha, nome);
  const pasta = pastaBackups(planilha, true);
  const excedentes = automaticasExcedentes(arquivosDaPasta(pasta), QTD_BACKUPS_AUTO_MANTER);
  excedentes.forEach(function (id) { DriveApp.getFileById(id).setTrashed(true); }); // lixeira do Drive: recuperável por ~30 dias
  return { criada: !!copia, nome: nome, apagadas: excedentes.length, pasta: pasta.getUrl() };
}

/** Faz a cópia de hoje agora (ignora o dia da semana). */
function executarBackupAutomatico() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(60000)) {
    Logger.log('Outra execução em andamento; cópia não feita.');
    return null;
  }
  try {
    const r = fazerBackupDoDia(abrirPlanilha());
    Logger.log((r.criada ? 'Cópia criada: ' : 'A cópia de hoje já existia: ') + r.nome + (r.apagadas ? ' | antigas para a lixeira: ' + r.apagadas : ''));
    Logger.log('Pasta Backups: ' + r.pasta);
    return r;
  } finally {
    trava.releaseLock();
  }
}

/** Chamada pelo gatilho do meio-dia: só age de segunda a sexta. */
function gatilhoBackupAutomatico() {
  const diaSemana = Number(agoraFormatado('u')); // 1 = segunda … 7 = domingo
  if (diaSemana > 5) return;
  executarBackupAutomatico();
  garantirGatilhoPncp(); // busca diária do PNCP (pncp.js): recria o gatilho das 6h se ele tiver sumido
}

function gatilhoBackupInstalado() {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === FUNCAO_GATILHO_BACKUP; });
}

/** Cria o gatilho se faltar (também chamado por configurar()). */
function garantirGatilhoBackup() {
  if (!gatilhoBackupInstalado()) ScriptApp.newTrigger(FUNCAO_GATILHO_BACKUP).timeBased().everyDays(1).atHour(HORA_BACKUP_AUTO).create();
}

/** ► Rode no editor uma vez: pede a permissão do Drive, liga o gatilho e já faz a cópia de hoje. */
function instalarGatilhoBackupAutomatico() {
  garantirGatilhoBackup();
  Logger.log('Cópia automática ligada: de segunda a sexta, entre ' + HORA_BACKUP_AUTO + 'h e ' + (HORA_BACKUP_AUTO + 1) + 'h.');
  executarBackupAutomatico();
}

function removerGatilhoBackupAutomatico() {
  let removidos = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === FUNCAO_GATILHO_BACKUP) { ScriptApp.deleteTrigger(t); removidos++; }
  });
  Logger.log('Gatilhos de cópia removidos: ' + removidos);
}

/* ---------------- Tela "Planilha e backups" (ação "backups") ---------------- */

/** A sessão já foi conferida em api.js. operacao: 'listar' | 'copiar' | 'restaurar'. Toda resposta traz a lista atualizada. */
function atenderBackups(planilha, ctx, u, req) {
  if (!podeVerBackups(u)) return negar();
  const operacao = String(req.operacao || 'listar');
  const extra = {};
  if (operacao === 'copiar') {
    const nome = nomeBackupManual(planilha.getName(), agoraFormatado('dd/MM/yyyy'), agoraFormatado("HH'h'mm"));
    const copia = copiarPlanilha(planilha, nome);
    if (copia) auditar(ctx, u.login, 'backup_criado', nome, '');
    extra.feita = nome;
  } else if (operacao === 'restaurar') {
    const problema = problemaParaRestaurar(u, req.palavra);
    if (problema) return { ok: false, erro: problema, codigo: 403 };
    extra.restaurada = restaurarCopia(planilha, ctx, u, String(req.id || ''));
  } else if (operacao !== 'listar') {
    return { ok: false, erro: 'Operação desconhecida.' };
  }
  const pasta = pastaBackups(planilha, false);
  return Object.assign({
    ok: true,
    backups: listaDeBackups(arquivosDaPasta(pasta)),
    pasta: pasta ? pasta.getUrl() : '',
    planilha: planilha.getUrl(),
    automatica: gatilhoBackupInstalado(),
    hora: HORA_BACKUP_AUTO,
    manter: QTD_BACKUPS_AUTO_MANTER,
    geracao_dados: geracaoDados(),
  }, extra);
}

/**
 * Volta a planilha ao estado de uma cópia da pasta "Backups" (só ids dessa pasta são aceitos). Antes, guarda o estado
 * atual numa cópia "antes de restaurar" — para desfazer, basta restaurar essa. Usuários, sessões, auditoria e o registro
 * de envios ficam como estão. Os aparelhos apagam a cópia deles e baixam tudo de novo (geração dos dados).
 */
function restaurarCopia(planilha, ctx, u, id) {
  const pasta = pastaBackups(planilha, false);
  const existe = pasta && arquivosDaPasta(pasta).some(function (a) { return a.id === id; });
  if (!existe) throw new Error('Cópia não encontrada na pasta Backups (pode ter sido apagada ou movida).');
  const origem = SpreadsheetApp.openById(id);
  const nomeOrigem = origem.getName();

  const salvaguarda = nomeAntesDeRestaurar(planilha.getName(), agoraFormatado('dd/MM/yyyy'), agoraFormatado("HH'h'mm"));
  copiarPlanilha(planilha, salvaguarda);

  const nomes = function (ss) { return ss.getSheets().map(function (a) { return a.getName(); }); };
  const plano = abasParaRestaurar(nomes(origem), nomes(planilha), [ABA_USUARIOS, ABA_SESSOES, ABA_AUDITORIA, ABA_LOG]);
  plano.copiar.forEach(function (nome) {
    const deOnde = origem.getSheetByName(nome);
    const linhas = deOnde.getLastRow();
    const colunas = deOnde.getLastColumn();
    const valores = linhas && colunas ? linhasLidas(deOnde.getRange(1, 1, linhas, colunas).getDisplayValues()) : [];
    const destino = planilha.getSheetByName(nome) || planilha.insertSheet(nome);
    destino.clearContents();
    if (!valores.length) return;
    if (destino.getMaxRows() < linhas) destino.insertRowsAfter(destino.getMaxRows(), linhas - destino.getMaxRows());
    if (destino.getMaxColumns() < colunas) destino.insertColumnsAfter(destino.getMaxColumns(), colunas - destino.getMaxColumns());
    destino.getRange(1, 1, linhas, colunas).setNumberFormat('@').setValues(linhasSeguras(valores));
  });
  plano.limpar.forEach(function (nome) {
    const aba = planilha.getSheetByName(nome);
    if (aba.getLastRow() > 1) aba.getRange(2, 1, aba.getLastRow() - 1, aba.getMaxColumns()).clearContent();
  });

  const props = PropertiesService.getScriptProperties();
  props.setProperty(PROP_GERACAO_DADOS, String(Number(geracaoDados()) + 1));
  SpreadsheetApp.flush();
  auditar(ctx, u.login, 'backup_restaurado', nomeOrigem, 'estado anterior guardado em "' + salvaguarda + '"');
  return { de: nomeOrigem, salvaguarda: salvaguarda };
}
