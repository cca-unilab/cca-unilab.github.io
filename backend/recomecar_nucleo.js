// "Recomeçar dados de trabalho" (modo de teste): regras puras. Roda no Apps Script (recomecar.js) e nos testes do app.
// Apaga o que foi registrado nos testes; mantém usuários, cadastros, feriados, links e leituras do SEI, o plano do PNCP e a auditoria.

/** O que se apaga (igual a ENTIDADES_TRABALHO, em app/src/dominio/tipos.ts; um teste garante). */
const ENTIDADES_TRABALHO = ['fichas', 'linhas', 'linha_historico', 'linha_edicoes', 'prazos', 'prazos_historico', 'prazos_acoes', 'dapc', 'pca_mantidos', 'equipes', 'checklists', 'viradas', 'relatorios_dapc', 'listas_tr', 'itens_tr', 'itens_tr_historico'];
const PALAVRA_RECOMECAR = 'RECOMEÇAR';

/** '' = pode; senão, o motivo da recusa. u.poderes.gerencia = modo administrador ligado (ou delegado, que não basta). */
function problemaParaRecomecar(u, modoTeste, palavra) {
  if (!u || u.nivel !== 'administrador') return 'Só o Administrador recomeça os dados.';
  if (!u.poderes || !u.poderes.gerencia) return 'Ligue o modo administrador antes.';
  if (!modoTeste) return 'Recomeçar só é permitido no modo de teste.';
  if (String(palavra || '').trim().toUpperCase() !== PALAVRA_RECOMECAR) return 'Digite ' + PALAVRA_RECOMECAR + ' para confirmar.';
  return '';
}

if (typeof module !== 'undefined') {
  module.exports = { ENTIDADES_TRABALHO: ENTIDADES_TRABALHO, problemaParaRecomecar: problemaParaRecomecar };
}
