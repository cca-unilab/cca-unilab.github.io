// Cópias de segurança da planilha (Administração → Planilha e backups): regras puras.
// Roda no Apps Script (backup.js) e nos testes do app (app/src/sync/backup.test.ts).
// Mesmo padrão do sistema PCA antigo (backup_automatico.js): uma cópia por dia útil ao meio-dia, na subpasta
// "Backups" ao lado da planilha, nome "(bkp-auto DD/MM/AAAA)", guardando só as últimas 30 automáticas.

const QTD_BACKUPS_AUTO_MANTER = 30; // 0 = nunca apagar
const PALAVRA_RESTAURAR = 'RESTAURAR';

const nomeBackupAuto = (nomePlanilha, dia) => nomePlanilha + ' (bkp-auto ' + dia + ')';
const nomeBackupManual = (nomePlanilha, dia, hora) => nomePlanilha + ' (bkp ' + dia + ' ' + hora + ')';
const nomeAntesDeRestaurar = (nomePlanilha, dia, hora) => nomePlanilha + ' (antes de restaurar ' + dia + ' ' + hora + ')';

/** 'automatica' | 'manual' | 'antes_restaurar' | 'outra' (arquivo posto na pasta à mão). */
function tipoDoBackup(nome) {
  const n = String(nome || '');
  if (/\(bkp-auto \d{2}\/\d{2}\/\d{4}\)$/.test(n)) return 'automatica';
  if (/\(bkp \d{2}\/\d{2}\/\d{4} \d{2}h\d{2}\)$/.test(n)) return 'manual';
  if (/\(antes de restaurar \d{2}\/\d{2}\/\d{4} \d{2}h\d{2}\)$/.test(n)) return 'antes_restaurar';
  return 'outra';
}

/** Arquivos da pasta ({ id, nome, criado (ISO) }) → lista da tela, mais recente primeiro. */
function listaDeBackups(arquivos) {
  return arquivos
    .map((a) => ({ id: a.id, nome: a.nome, criado: a.criado, url: a.url || '', tipo: tipoDoBackup(a.nome) }))
    .sort((a, b) => (a.criado < b.criado ? 1 : a.criado > b.criado ? -1 : 0));
}

/** Ids das cópias AUTOMÁTICAS além das `manter` mais recentes (vão para a lixeira). As outras nunca são tocadas. */
function automaticasExcedentes(arquivos, manter) {
  if (!(manter > 0)) return [];
  return listaDeBackups(arquivos)
    .filter((a) => a.tipo === 'automatica')
    .slice(manter)
    .map((a) => a.id);
}

/** Listar e fazer cópia: Administrador (ou o delegado). */
function podeVerBackups(u) {
  return !!u && (u.nivel === 'administrador' || !!(u.poderes && u.poderes.delegado));
}

/** '' = pode restaurar; senão, o motivo. Só o Administrador principal, com o modo administrador ligado, digitando a palavra. */
function problemaParaRestaurar(u, palavra) {
  if (!u || u.nivel !== 'administrador') return 'Só o Administrador restaura uma cópia.';
  if (!u.poderes || !u.poderes.gerencia) return 'Ligue o modo administrador antes.';
  if (String(palavra || '').trim().toUpperCase() !== PALAVRA_RESTAURAR) return 'Digite ' + PALAVRA_RESTAURAR + ' para confirmar.';
  return '';
}

/**
 * O que a restauração faz em cada aba. As `preservadas` (usuários, senhas, sessões, auditoria e registro de envios) nunca voltam
 * no tempo. copiar = abas da cópia que substituem as atuais; limpar = abas que não existiam na cópia (ficam só com o cabeçalho).
 */
function abasParaRestaurar(abasDaCopia, abasAtuais, preservadas) {
  const fica = (nome) => preservadas.indexOf(nome) === -1;
  return {
    copiar: abasDaCopia.filter(fica),
    limpar: abasAtuais.filter((nome) => fica(nome) && abasDaCopia.indexOf(nome) === -1),
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    QTD_BACKUPS_AUTO_MANTER: QTD_BACKUPS_AUTO_MANTER,
    PALAVRA_RESTAURAR: PALAVRA_RESTAURAR,
    nomeBackupAuto: nomeBackupAuto,
    nomeBackupManual: nomeBackupManual,
    nomeAntesDeRestaurar: nomeAntesDeRestaurar,
    tipoDoBackup: tipoDoBackup,
    listaDeBackups: listaDeBackups,
    automaticasExcedentes: automaticasExcedentes,
    podeVerBackups: podeVerBackups,
    problemaParaRestaurar: problemaParaRestaurar,
    abasParaRestaurar: abasParaRestaurar,
  };
}
