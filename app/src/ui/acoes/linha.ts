// Ações da Linha de produção: tudo é pedido ao servidor (ação "linha"), que confere, grava e registra no histórico.
//
// Rapidez (F07, 02/12/2026): antes eram três idas ao servidor, uma depois da outra (enviar a fila, pedir, baixar tudo).
// Agora: a fila só vai antes se houver algo nela; o servidor devolve o processo já atualizado, que entra na tela na hora;
// o resto (histórico, Status da ficha) chega pela sincronização em segundo plano. Ao marcar um item, a marca aparece
// antes mesmo da resposta e é desfeita se o servidor recusar.
import type { Caminho, LinhaProducao, NumeroEtapa, Registro } from '../../dominio/tipos';
import { ErroSomenteLeitura, listarFila, substituirLocais } from '../../dados/repositorio';
import { chamarComSessao, lerSessao, lerVerComo, sincronizar } from '../../sync/motor';
import { hojeISO } from '../../dominio/datas';

/** Resposta do servidor: o processo atualizado e as etapas concluídas sozinhas (F05). */
export interface RespostaLinha {
  linha?: LinhaProducao;
  automaticas?: { de: number; para: number }[];
}

async function pedir(op: string, dados: object): Promise<RespostaLinha> {
  if (lerVerComo()) throw new ErroSomenteLeitura('Modo “Ver como…”: nada é gravado. Use “Voltar” na faixa azul para sair dele.');
  // O que estiver na fila vai antes (ex.: valor homologado, Status), só se houver
  if ((await listarFila()).length) await sincronizar();
  const r = await chamarComSessao<RespostaLinha>('linha', { op, ...dados });
  if (r.linha) {
    await substituirLocais([{ entidade: 'linhas', id: r.linha.id, registro: r.linha as Registro }]);
    void sincronizar(); // histórico e Status da ficha, sem fazer a pessoa esperar
  } else {
    await sincronizar(); // observações e dados da DAPC: a tela mostra o que voltou do servidor
  }
  return r;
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
  // Mesmo atualizado_em: a versão do servidor (mais nova) sempre substitui esta
  if (!lerVerComo()) await substituirLocais([{ entidade: 'linhas', id: l.id, registro: { ...l, itens } as Registro }]);
  try {
    return await pedir('marcar', { ...daLinha(l), item, situacao, motivo, documento, data });
  } catch (e) {
    await substituirLocais([{ entidade: 'linhas', id: l.id, registro: l as Registro }]);
    throw e;
  }
}

/** Botão "Desfazer" do aviso de conclusão automática: volta a etapa e desmarca o item. */
export const desfazerConclusao = (l: LinhaProducao, item: string) => pedir('desfazer', { ...daLinha(l), item });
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
