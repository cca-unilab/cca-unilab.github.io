// Ações da Linha de produção: tudo é pedido ao servidor (ação "linha"), que confere, grava e registra no histórico.
import type { Caminho, LinhaProducao, NumeroEtapa } from '../../dominio/tipos';
import { ErroSomenteLeitura } from '../../dados/repositorio';
import { chamarComSessao, lerVerComo, sincronizar } from '../../sync/motor';

async function pedir(op: string, dados: object): Promise<void> {
  if (lerVerComo()) throw new ErroSomenteLeitura('Modo “Ver como…”: nada é gravado. Use “Voltar” na faixa azul para sair dele.');
  await sincronizar(); // envia antes o que estiver na fila (ex.: valor homologado, Status)
  await chamarComSessao('linha', { op, ...dados });
  await sincronizar();
}

/** A etapa vai junto: se outra pessoa já mudou, o servidor recusa. */
const daLinha = (l: LinhaProducao) => ({ id: l.id, etapa: l.etapa });

export const registrarNaLinha = (contratacao: string, caminho: Caminho, etapa: NumeroEtapa, desde: string) => pedir('registrar', { contratacao, caminho, etapa, desde });
export const marcarItem = (l: LinhaProducao, item: string, situacao: 'feito' | 'na' | '', motivo = '', documento = '', data = '') =>
  pedir('marcar', { ...daLinha(l), item, situacao, motivo, documento, data });
export const concluirEtapa = (l: LinhaProducao, data: string) => pedir('concluir', { ...daLinha(l), data });
export const voltarEtapa = (l: LinhaProducao, para: NumeroEtapa, motivo: string) => pedir('voltar', { ...daLinha(l), para, motivo });
export const pularEtapa = (l: LinhaProducao, motivo: string) => pedir('pular', { ...daLinha(l), motivo });
export const trocarCaminho = (l: LinhaProducao, caminho: Caminho, motivo: string) => pedir('caminho', { ...daLinha(l), caminho, motivo });
export const aguardarLimite = (l: LinhaProducao, ligado: boolean) => pedir('limite', { ...daLinha(l), ligado });
export const corrigirDataEtapa = (l: LinhaProducao, desde: string) => pedir('corrigir_data', { ...daLinha(l), desde });
export const corrigirEtapa = (l: LinhaProducao, para: NumeroEtapa, desde: string) => pedir('corrigir_etapa', { ...daLinha(l), para, desde });
export const acertarStatus = (l: LinhaProducao) => pedir('acertar_status', daLinha(l));
export const definirModalidade = (l: LinhaProducao, modalidade: string, caminho: Caminho) => pedir('modalidade', { ...daLinha(l), modalidade, caminho });
/** Bloco "Dados da DAPC": só vai o que mudou. */
export const salvarDadosDapc = (contratacao: string, dados: { sintese?: string; suplente?: string; valor_pesquisa?: number }) => pedir('dados_dapc', { contratacao, ...dados });
export const editarHistorico = (historico: string, dia: string, motivo: string) => pedir('hist_editar', { historico, dia, motivo });
export const retirarHistorico = (historico: string, motivo: string) => pedir('hist_retirar', { historico, motivo });
export const anotarHistorico = (contratacao: string, dia: string, motivo: string) => pedir('hist_anotar', { contratacao, dia, motivo });
