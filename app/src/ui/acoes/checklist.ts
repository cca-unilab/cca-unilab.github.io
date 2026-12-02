// Ações do CheckList da DAPC: tudo é pedido ao servidor (ação "checklist"), que confere quem pede e grava.
// Sem espera (F09): a resposta aparece na tela na hora (registro local) e o servidor confirma em seguida, devolvendo o
// registro gravado. A gravação das respostas é automática (a tela junta as mudanças e envia uma vez).
import type { Checklist, LinhaProducao, Registro } from '../../dominio/tipos';
import type { DadosChecklist } from '../../dominio/checklist';
import { substituirLocais } from '../../dados/repositorio';
import { lerVerComo } from '../../sync/motor';
import { bloquearVerComo, pedirAoServidor } from './servidor';

export interface RespostaChecklistServidor {
  checklist?: Checklist;
  /** Concluir marcou o item "Lista de verificação" da Linha de produção. */
  marcou_linha?: boolean;
  /** Reabrir desmarcou o item da Linha (só se foi o CheckList que marcou). */
  desmarcou_linha?: boolean;
  linha?: LinhaProducao;
  automaticas?: { de: number; para: number }[];
}

const pedir = (op: string, contratacao: string, dados: object = {}) =>
  pedirAoServidor<RespostaChecklistServidor>('checklist', { op, contratacao, ...dados });

/** Mostra a mudança neste aparelho antes da resposta; se o servidor recusar, volta ao que era. */
async function naHora(antes: Checklist | undefined, provisorio: Checklist, pedido: () => Promise<RespostaChecklistServidor>) {
  bloquearVerComo();
  await substituirLocais([{ entidade: 'checklists', id: provisorio.id, registro: provisorio as Registro }]);
  try {
    return await pedido();
  } catch (e) {
    await substituirLocais([{ entidade: 'checklists', id: provisorio.id, registro: (antes ?? null) as Registro | null }]);
    throw e;
  }
}

/** Registro provisório (só neste aparelho) com o que a pessoa acabou de responder. */
export function provisorio(id: string, ano: number, antes: Checklist | undefined, d: DadosChecklist): Checklist {
  const agora = new Date().toISOString();
  return {
    id, ano, situacao: 'preenchimento', historico: [], concluido_por: '', papel_conclusao: '', concluido_em: '', documento: {},
    criado_em: agora, ...antes, ...d, atualizado_em: agora,
  } as Checklist;
}

/** Gravação automática das respostas. */
export function salvarChecklist(id: string, ano: number, antes: Checklist | undefined, d: DadosChecklist) {
  if (lerVerComo()) return pedir('salvar', id, d); // recusa com o aviso certo
  return naHora(antes, provisorio(id, ano, antes, d), () => pedir('salvar', id, d));
}

/** Concluir: grava, confere se está tudo respondido, congela a cópia e marca o item da Linha de produção. Muda na hora. */
export function concluirChecklist(id: string, ano: number, antes: Checklist | undefined, d: DadosChecklist) {
  if (lerVerComo()) return pedir('concluir', id, d);
  return naHora(antes, { ...provisorio(id, ano, antes, d), situacao: 'concluido', concluido_em: new Date().toISOString() }, () => pedir('concluir', id, d));
}

/** Reabrir: volta para "em preenchimento" (as respostas ficam). Muda na hora. */
export function reabrirChecklist(c: Checklist) {
  if (lerVerComo()) return pedir('reabrir', c.id);
  return naHora(c, { ...c, situacao: 'preenchimento', concluido_por: '', papel_conclusao: '', concluido_em: '' }, () => pedir('reabrir', c.id));
}
