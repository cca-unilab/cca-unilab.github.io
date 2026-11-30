// "Atualizar pelo PCA": pedidos ao servidor (ação "pca"). A planilha do PCA só é lida.
import { ErroSomenteLeitura } from '../../dados/repositorio';
import { chamarComSessao, lerVerComo, sincronizar } from '../../sync/motor';

export interface Diferenca {
  contratacao: string;
  campo: 'status' | 'modalidade' | 'integrante_titular' | 'integrante_suplente' | 'ud' | 'processo_origem' | 'processo_contratacao' | 'valor_pesquisa' | 'valor_homologado';
  pca: string | number;
  aqui: string | number;
  /** false = não dá para usar o do PCA (ex.: Status de demanda com etapa). */
  aceita: boolean;
}

export interface ResultadoPca {
  campos: number;
  fichas: number;
  diferencas: Diferenca[];
  dapc: { itens: number; observacoes: number; sinteses: number; fora: number };
}

async function pedir<T>(op: string, dados: object = {}): Promise<T> {
  if (lerVerComo()) throw new ErroSomenteLeitura('Modo “Ver como…”: nada é gravado. Use “Voltar” na faixa azul para sair dele.');
  await sincronizar(); // envia antes o que estiver na fila
  const r = await chamarComSessao<T>('pca', { op, ...dados });
  await sincronizar();
  return r;
}

const daDiferenca = (d: Diferenca) => ({ contratacao: d.contratacao, campo: d.campo, mostrado: d.pca });

export const atualizarPeloPca = () => pedir<ResultadoPca>('atualizar');
export const aceitarDoPca = (d: Diferenca) => pedir<void>('aceitar', daDiferenca(d));
export const manterDaqui = (d: Diferenca) => pedir<void>('manter', daDiferenca(d));
