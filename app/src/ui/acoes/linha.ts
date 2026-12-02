// Ações da Linha de produção: tudo é pedido ao servidor (ação "linha"), que confere, grava e registra no histórico.
//
// Rapidez (F07, 02/12/2026): antes eram três idas ao servidor, uma depois da outra (enviar a fila, pedir, baixar tudo).
// Agora: a fila só vai antes se houver algo nela; o servidor devolve o processo já atualizado, que entra na tela na hora;
// o resto (histórico, Status da ficha) chega pela sincronização em segundo plano. Ao marcar um item, a marca aparece
// antes mesmo da resposta e é desfeita se o servidor recusar.
import type { Caminho, HistoricoLinha, IntegranteEquipe, LinhaProducao, NumeroEtapa, PapelEquipe, Registro } from '../../dominio/tipos';
import { substituirLocais } from '../../dados/repositorio';
import { lerSessao, lerVerComo } from '../../sync/motor';
import { hojeISO } from '../../dominio/datas';
import { bloquearVerComo, pedirAoServidor } from './servidor';
import { proximaEtapa } from '../../dominio/linha';

/** Resposta do servidor: o processo atualizado e as etapas concluídas sozinhas (F05). */
export interface RespostaLinha {
  linha?: LinhaProducao;
  automaticas?: { de: number; para: number }[];
}

/** Uma ida ao servidor: o que ele gravou (processo, histórico, Status, observações) entra na tela na hora (F09). */
const pedir = (op: string, dados: object): Promise<RespostaLinha> => pedirAoServidor<RespostaLinha>('linha', { op, ...dados });

/**
 * Mostra a mudança antes da resposta do servidor; se ele recusar, volta ao que era (F07/F09).
 * Mesmo atualizado_em: a versão do servidor (mais nova) sempre substitui esta.
 */
async function naHora(l: LinhaProducao, mudanca: Partial<LinhaProducao>, pedido: () => Promise<RespostaLinha>): Promise<RespostaLinha> {
  bloquearVerComo();
  await substituirLocais([{ entidade: 'linhas', id: l.id, registro: { ...l, ...mudanca } as Registro }]);
  try {
    return await pedido();
  } catch (e) {
    await substituirLocais([{ entidade: 'linhas', id: l.id, registro: l as Registro }]);
    throw e;
  }
}

/** A etapa vai junto: se outra pessoa já mudou, o servidor recusa. */
const daLinha = (l: LinhaProducao) => ({ id: l.id, etapa: l.etapa });

export const registrarNaLinha = (contratacao: string, caminho: Caminho, etapa: NumeroEtapa, desde: string) => pedir('registrar', { contratacao, caminho, etapa, desde });

/** Marca um item. A marca aparece na tela na hora; se o servidor recusar, volta ao que era. */
export async function marcarItem(l: LinhaProducao, item: string, situacao: 'feito' | 'na' | '', motivo = '', documento = '', data = '', incluido = ''): Promise<RespostaLinha> {
  const itens: LinhaProducao['itens'] = { ...l.itens };
  if (situacao) {
    itens[item] = { situacao, em: hojeISO(new Date()), por: lerSessao()?.usuario.nome ?? '', motivo, documento, incluido_em: incluido || data };
  } else delete itens[item];
  if (lerVerComo()) return pedir('marcar', { ...daLinha(l), item, situacao, motivo, documento, data }); // recusa com o aviso certo
  return naHora(l, { itens }, () => pedir('marcar', { ...daLinha(l), item, situacao, motivo, documento, data }));
}

/** Botão "Desfazer" do aviso de conclusão automática: volta a etapa e desmarca o item. */
export const desfazerConclusao = (l: LinhaProducao, item: string) => pedir('desfazer', { ...daLinha(l), item });
/** Concluir: a etapa seguinte aparece na hora; se o servidor recusar, volta. */
export const concluirEtapa = (l: LinhaProducao, data: string) => {
  const seguinte = proximaEtapa(l.caminho, l.etapa);
  const pedido = () => pedir('concluir', { ...daLinha(l), data });
  return !lerVerComo() ? naHora(l, { etapa: seguinte, desde: data, aguardando_limite: false }, pedido) : pedido();
};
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
/** F10: equipe de planejamento da demanda (Coordenação ou DAPC). */
export const incluirNaEquipe = (contratacao: string, papel: PapelEquipe, funcao: IntegranteEquipe['funcao'], pessoa: string) => pedir('equipe_incluir', { contratacao, papel, funcao, pessoa });
export const retirarDaEquipe = (equipe: string) => pedir('equipe_retirar', { equipe });
export const editarHistorico = (historico: string, dia: string, motivo: string) => pedir('hist_editar', { historico, dia, motivo });
export const retirarHistorico = (historico: string, motivo: string) => pedir('hist_retirar', { historico, motivo });
/**
 * Incluir observação: aparece na lista na hora (registro provisório, só neste aparelho); quando o servidor responde, o
 * provisório sai e fica o gravado. Se recusar, some e a tela mostra o motivo (F09).
 */
export async function anotarHistorico(contratacao: string, dia: string, motivo: string): Promise<RespostaLinha> {
  bloquearVerComo();
  const agora = new Date().toISOString();
  const provisorio: HistoricoLinha = {
    id: `provisorio-${crypto.randomUUID()}`, contratacao, linha: 1, data: agora, usuario: lerSessao()?.usuario.nome ?? '', tipo: 'anotacao',
    etapa_de: 0, etapa_para: 0, dia, item: '', de: '', para: '', motivo: motivo.trim(), criado_em: agora, atualizado_em: agora,
  };
  await substituirLocais([{ entidade: 'linha_historico', id: provisorio.id, registro: provisorio }]);
  try {
    return await pedir('hist_anotar', { contratacao, dia, motivo });
  } finally {
    await substituirLocais([{ entidade: 'linha_historico', id: provisorio.id, registro: null }]);
  }
}
