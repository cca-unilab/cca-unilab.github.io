// Várias demandas no mesmo PGC (09/12/2026; backend/partes.js). Só a Coordenação. Cada botão é UMA ida ao servidor,
// que devolve a demanda nova e a original com o valor novo ("alterados"), e a tela muda na hora.
import { pedirAoServidor } from './servidor';

export interface DadosParte {
  objeto: string;
  categoria: string;
  valor_estimado: number;
}

/** Cria mais uma demanda no mesmo PGC da original; o valor dela sai do valor da original. Devolve o código da nova. */
export async function dividirDemanda(contratacao: string, dados: DadosParte): Promise<string> {
  return (await pedirAoServidor<{ id: string }>('partes', { op: 'dividir', contratacao, ...dados })).id;
}

/** Muda objeto, categoria e valor de uma parte (a diferença do valor volta para a original, ou sai dela). */
export async function editarParte(id: string, dados: DadosParte): Promise<void> {
  await pedirAoServidor('partes', { op: 'editar', id, ...dados });
}
