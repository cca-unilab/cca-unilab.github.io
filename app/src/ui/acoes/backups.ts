// Administração → Planilha e backups (backend/backup.js): listar, fazer cópia agora e restaurar. Exige internet.
// Cada botão é UMA ida ao servidor, que já devolve a lista atualizada.
import { chamarComSessao, sincronizar } from '../../sync/motor';

export interface CopiaBackup {
  id: string;
  nome: string;
  /** Data de criação (ISO). */
  criado: string;
  url: string;
  tipo: 'automatica' | 'manual' | 'antes_restaurar' | 'outra';
}

export interface SituacaoBackups {
  backups: CopiaBackup[];
  /** Endereço da pasta "Backups" ('' = ainda não existe). */
  pasta: string;
  planilha: string;
  /** Gatilho do meio-dia ligado. */
  automatica: boolean;
  hora: number;
  manter: number;
  feita?: string;
  restaurada?: { de: string; salvaguarda: string };
}

export const carregarBackups = () => chamarComSessao<SituacaoBackups>('backups', { operacao: 'listar' });

export const fazerCopiaAgora = () => chamarComSessao<SituacaoBackups>('backups', { operacao: 'copiar' });

/** Restaura e baixa tudo de novo neste aparelho (a geração dos dados mudou). O que estava na fila vai antes. */
export async function restaurarCopia(id: string, palavra: string): Promise<SituacaoBackups> {
  await sincronizar();
  const r = await chamarComSessao<SituacaoBackups>('backups', { operacao: 'restaurar', id, palavra });
  void sincronizar();
  return r;
}
