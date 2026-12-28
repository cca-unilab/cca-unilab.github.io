// Verificação das conexões com o PNCP e o SEI público (F02/F03, 02/12/2026).
// Feita uma vez ao abrir o sistema (o resultado fica guardado enquanto a aba estiver aberta);
// o administrador pode pedir uma nova verificação pelo botão da tela inicial.
import { semInternet } from '../../sync/internet';
import { chamarComSessao } from '../../sync/motor';

export interface ServicoConexao {
  nome: string;
  ok: boolean;
  erro: string;
}

export interface ResultadoConexoes {
  tudo_ok: boolean;
  resumo: string;
  servicos: ServicoConexao[];
  verificado_em: string;
  duracao_ms: number;
  /** Quando o próprio servidor do sistema não respondeu. */
  sem_servidor?: boolean;
}

let ultimo: ResultadoConexoes | null = null;
let emAndamento: Promise<ResultadoConexoes | null> | null = null;

/** Último resultado desta aba (null = ainda não verificado). */
export const ultimaVerificacao = () => ultimo;

const falha = (resumo: string): ResultadoConexoes => ({ tudo_ok: false, resumo, servicos: [], verificado_em: new Date().toISOString(), duracao_ms: 0, sem_servidor: true });

/** Verifica as conexões. Sem internet no aparelho, nem tenta (os outros dependem dela). */
export function verificarConexoes(forcar = false): Promise<ResultadoConexoes | null> {
  if (semInternet()) {
    ultimo = falha('Sem internet neste aparelho.');
    return Promise.resolve(ultimo);
  }
  if (emAndamento) return emAndamento;
  emAndamento = chamarComSessao<ResultadoConexoes>('conexoes', { forcar })
    .catch((e: unknown) =>
      // Servidor ainda sem a verificação (publicado antes da atualização): não mostra nada
      e instanceof Error && /^Ação desconhecida/.test(e.message)
        ? null
        : falha('Sem conexão com o servidor do sistema. Você está vendo os dados guardados neste aparelho; o que você alterar será enviado quando a conexão voltar.'),
    )
    .then((r) => {
      ultimo = r;
      return r;
    })
    .finally(() => {
      emAndamento = null;
    });
  return emAndamento;
}
