// Ações da tela Prazos: tudo é pedido ao servidor (ação "prazo"), que confere, grava e registra no histórico.
import type { AtoPrazo } from '../../dominio/tipos';
import { ErroSomenteLeitura } from '../../dados/repositorio';
import { chamarComSessao, lerVerComo, sincronizar } from '../../sync/motor';

async function pedir(op: string, dados: object): Promise<void> {
  if (lerVerComo()) throw new ErroSomenteLeitura('Modo “Ver como…”: nada é gravado. Use “Voltar” na faixa azul para sair dele.');
  await chamarComSessao('prazo', { op, ...dados });
  await sincronizar();
}

export const iniciarPrazo = (contratacao: string, ato: AtoPrazo, inicio: string, descricao = '') => pedir('iniciar', { contratacao, ato, inicio, descricao });
export const corrigirInicio = (id: string, inicio: string) => pedir('corrigir_inicio', { id, inicio });
export const entregarPrazo = (id: string, data: string) => pedir('entregar', { id, data });
export const reabrirPrazo = (id: string) => pedir('reabrir', { id });
export const prorrogarPrazo = (id: string, nova: string, motivo: string) => pedir('prorrogar', { id, nova, motivo });
export const justificarAtraso = (id: string, motivo: string) => pedir('justificar', { id, motivo });
export const excluirPrazo = (id: string) => pedir('excluir', { id });
export const salvarAcao = (contratacao: string, texto: string) => pedir('acao', { contratacao, texto });
export const salvarFeriado = (data: string, nome: string) => pedir('feriado', { data, nome });
export const excluirFeriado = (data: string) => pedir('excluir_feriado', { data });
