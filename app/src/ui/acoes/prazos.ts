// Ações da tela Prazos: tudo é pedido ao servidor (ação "prazo"), que confere, grava e registra no histórico.
import type { AtoPrazo } from '../../dominio/tipos';
import { pedirAoServidor } from './servidor';

/** Uma ida ao servidor; o prazo gravado entra na tela na hora (F09, 03/12/2026). */
async function pedir(op: string, dados: object): Promise<void> {
  await pedirAoServidor('prazo', { op, ...dados });
}

/** limite: só na fase externa (data-limite livre). */
export const iniciarPrazo = (contratacao: string, ato: AtoPrazo, inicio: string, descricao = '', limite = '') =>
  pedir('iniciar', { contratacao, ato, inicio, descricao, limite });
export const corrigirInicio = (id: string, inicio: string) => pedir('corrigir_inicio', { id, inicio });
export const entregarPrazo = (id: string, data: string) => pedir('entregar', { id, data });
export const reabrirPrazo = (id: string) => pedir('reabrir', { id });
export const prorrogarPrazo = (id: string, nova: string, motivo: string) => pedir('prorrogar', { id, nova, motivo });
export const justificarAtraso = (id: string, motivo: string) => pedir('justificar', { id, motivo });
export const excluirPrazo = (id: string) => pedir('excluir', { id });
export const salvarAcao = (contratacao: string, texto: string) => pedir('acao', { contratacao, texto });
export const salvarFeriado = (data: string, nome: string) => pedir('feriado', { data, nome });
export const excluirFeriado = (data: string) => pedir('excluir_feriado', { data });
