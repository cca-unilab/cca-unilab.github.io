// CCA · Coordenação → Virada do ano (backend/virada.js). Exige internet: a situação é calculada no servidor.
// Cada botão é UMA ida ao servidor, que já devolve a situação atualizada (e a anotação gravada entra na hora).
import { chamarComSessao, sincronizar } from '../../sync/motor';
import { pedirAoServidor } from './servidor';

export interface PendenteVirada {
  contratacao: string;
  decisao: '' | 'levar' | 'terminar' | 'nao_continuar';
  destino: string;
  anotada_por: string;
  /** Em fase avançada (Status 2 e 3): a sugestão é terminar com o número do ano (sem PGC novo). */
  sugere_terminar?: boolean;
  /** Código sugerido (o PCA antigo já ligou as duas, ou o mesmo processo do SEI); '' = nenhuma. */
  sugestao: string;
}

export interface SituacaoVirada {
  ano: number;
  destino: number;
  destino_publicado: boolean;
  pendentes: PendenteVirada[];
  faltam: number;
  /** Demandas do ano seguinte que ainda podem receber uma. */
  destinos: string[];
}

export interface ResumoVirada {
  ano: number;
  destino: number;
  levadas: { de: string; para: string; etapa: boolean }[];
  /** Terminam com o número do ano de origem (seguem ativas). */
  terminam?: string[];
  nao_continuadas: string[];
  /** Só na simulação: as que ainda não têm decisão (ficam de fora). */
  sem_decisao?: string[];
  registros: number;
}

export const carregarVirada = async () => (await chamarComSessao<{ situacao: SituacaoVirada }>('virada', { op: 'situacao' })).situacao;

/** decisao '' = desfazer a anotação. */
export async function anotarVirada(contratacao: string, decisao: PendenteVirada['decisao'], destino = ''): Promise<SituacaoVirada> {
  return (await pedirAoServidor<{ situacao: SituacaoVirada }>('virada', { op: 'anotar', contratacao, decisao, destino })).situacao;
}

export async function naoContinuarVarias(ids: string[]): Promise<SituacaoVirada> {
  return (await pedirAoServidor<{ situacao: SituacaoVirada }>('virada', { op: 'nao_continuar_varias', ids })).situacao;
}

/** O que a virada faria com o que já foi anotado (nada é gravado; as sem decisão ficam de fora). */
export const simularVirada = async () => (await chamarComSessao<{ resumo: ResumoVirada }>('virada', { op: 'simular' })).resumo;

/** A virada: o servidor faz a cópia de segurança e grava tudo; depois este aparelho baixa o que mudou. */
export async function virarAno(palavra: string): Promise<{ resumo: ResumoVirada; copia: string }> {
  await sincronizar();
  const r = await chamarComSessao<{ resumo: ResumoVirada; copia: string }>('virada', { op: 'virar', palavra });
  await sincronizar();
  return r;
}
