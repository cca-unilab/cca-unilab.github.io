// Ações da tela Cadastros (unidades e modalidades) e da troca de nomes nas fichas: tudo é pedido ao servidor.
// F10 (03/12/2026): CPF e SIAPE passaram para a tela Usuários (acoes/usuarios.ts).
import type { Cadastro } from '../../dominio/tipos';
import { pedirAoServidor } from './servidor';

/** Uma ida ao servidor; o que ele gravou entra na tela na hora (F09, 03/12/2026). */
const pedir = <T extends object>(op: string, dados: object): Promise<T> => pedirAoServidor<T>('cadastro', { op, ...dados });

export const copiarCadastroDoPca = (tipo: Cadastro['tipo']) => pedir<{ quantidade: number }>('copiar', { tipo });
export const salvarCadastro = (dados: Pick<Cadastro, 'tipo' | 'nome' | 'descricao' | 'caminhos' | 'situacao'> & { id?: string }) => pedir<{ fichas: number }>('salvar', dados);
export const trocarNomeNasFichas = (de: string, para: string) => pedir<{ fichas: number }>('trocar_nome', { de, para });
