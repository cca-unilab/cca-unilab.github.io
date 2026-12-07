// Configuração inicial — execute a função configurar() no editor do Apps Script
// (na primeira vez e sempre que acrescentar uma entidade nova no ESQUEMA).
// Cria (ou reaproveita) a planilha e prepara as abas.

/**
 * ► PREENCHA com o endereço público da implantação (termina em /exec).
 *   Obtenha com: npx @google/clasp list-deployments  → https://script.google.com/macros/s/<ID>/exec
 *   (ScriptApp.getService().getUrl() no editor devolve o endereço de TESTE /dev, que exige login.)
 */
const URL_PUBLICA = 'https://script.google.com/macros/s/AKfycbxZ-U2Gv8W3cgUZ80yHvZb-8BLsaZxZKoqr8yiDSaz893_gGKSmRs7ld2zuDEBy_Jkp/exec';
const NOME_PLANILHA = 'Sistema CCA - dados';

function configurar() {
  const props = PropertiesService.getScriptProperties();

  // 1. Planilha
  let planilha;
  const id = props.getProperty(PROP_PLANILHA);
  if (id) {
    planilha = SpreadsheetApp.openById(id);
  } else {
    planilha = SpreadsheetApp.create(NOME_PLANILHA);
    props.setProperty(PROP_PLANILHA, planilha.getId());
  }

  // 2. Abas das entidades + registro
  Object.keys(ESQUEMA).forEach(function (entidade) {
    prepararAba(planilha, ESQUEMA[entidade].aba, cabecalho(entidade));
  });
  prepararAba(planilha, ABA_LOG, CABECALHO_LOG);
  prepararAba(planilha, ABA_USUARIOS, CAMPOS_USUARIO);
  prepararAba(planilha, ABA_SESSOES, CAMPOS_SESSAO);
  prepararAba(planilha, ABA_AUDITORIA, CAMPOS_AUDITORIA);
  const padrao = planilha.getSheetByName('Página1') || planilha.getSheetByName('Sheet1');
  if (padrao && planilha.getSheets().length > 1) planilha.deleteSheet(padrao);

  // 3. Sincronização diária com o PNCP (pncp.js)
  garantirGatilhoPncp();
  // 3b. Cópia de segurança diária ao meio-dia, de segunda a sexta (backup.js)
  garantirGatilhoBackup();

  // 4. O antigo código de conexão (APP1) deixou de existir: agora cada pessoa entra com usuário e senha.
  props.deleteProperty('TOKEN');
  Logger.log('Planilha: ' + planilha.getUrl());
  Logger.log('Pronto. Para criar (ou recuperar) a conta do administrador, execute acessoDoAdministrador().');
}

function prepararAba(planilha, nome, colunas) {
  const existente = planilha.getSheetByName(nome);
  if (existente) migrarColunasNovas(existente, colunas);
  const aba = existente || planilha.insertSheet(nome);
  if (aba.getMaxColumns() < colunas.length) aba.insertColumnsAfter(aba.getMaxColumns(), colunas.length - aba.getMaxColumns());
  aba.getRange(1, 1, 1, colunas.length).setValues([colunas]).setFontWeight('bold').setBackground('#e3ecfd');
  aba.setFrozenRows(1);
  // Tudo como texto: impede a planilha de transformar "2026-09-24" em data ou "10:00" em hora
  aba.getRange(1, 1, aba.getMaxRows(), colunas.length).setNumberFormat('@');
  return aba;
}

/**
 * Campo novo numa aba que já tem dados (ex.: numero_dfd nas Fichas, 02/12/2026): os campos novos entram antes de
 * _recebido_em, então abre uma coluna vazia antes dela para cada nome que falta — os dados existentes andam junto
 * e nada fica desalinhado. Só age se a aba tiver menos colunas que o esperado (custa uma leitura nesse caso).
 */
function migrarColunasNovas(aba, colunas) {
  if (aba.getLastColumn() >= colunas.length || aba.getLastRow() < 1) return;
  const lidos = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0].map(function (v) { return String(v).trim(); });
  if (lidos.indexOf(COLUNA_RECEBIDO) === -1) return;
  colunas.forEach(function (nome) {
    if (lidos.indexOf(nome) !== -1) return;
    const posicao = lidos.indexOf(COLUNA_RECEBIDO); // 0 = coluna A
    aba.insertColumnBefore(posicao + 1);
    aba.getRange(1, posicao + 1).setValue(nome);
    lidos.splice(posicao, 0, nome);
  });
}
