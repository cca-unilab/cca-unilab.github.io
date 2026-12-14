// Acompanhamento da DAPC (ESPECIFICACAO.md, seção 5, "Tela Acompanhamento da DAPC"). Funções puras, com testes
// (acompanhamento.test.ts). Usa os mesmos registros da Linha de produção: nada é guardado só para esta tela.
import type { HistoricoLinha, LinhaProducao } from './tipos';
import type { Demanda } from './fichas';
import { normalizar, numeroPgc } from './contratacoes';
import { CONCLUIDA, etapasDoCaminho, itensDaLinha, itensQueFaltam, rotuloItem, rotuloMarca } from './linha';

export type SecaoAcomp = 'planejamento' | 'outra_area' | 'ajustes' | 'encerrado' | 'suspensas';

export const SECOES_ACOMP: { id: SecaoAcomp; titulo: string; aberta: boolean }[] = [
  { id: 'planejamento', titulo: 'Em planejamento', aberta: true },
  { id: 'outra_area', titulo: 'Com outra área', aberta: true },
  { id: 'ajustes', titulo: 'Ajustes finais', aberta: true },
  { id: 'encerrado', titulo: 'Planejamento encerrado', aberta: false },
  { id: 'suspensas', titulo: 'Suspensas', aberta: false },
];

/** Dias sem documento novo para o aviso de parada. */
export const DIAS_PARADA = 60;

export interface LinhaAcomp {
  demanda: Demanda;
  /** Só falta numa demanda suspensa sem etapa registrada. */
  linha?: LinhaProducao;
  secao: SecaoAcomp;
  /** Último documento registrado, pela data dele. */
  ultimo: { rotulo: string; dia: string } | null;
  /** O que falta da DAPC na etapa (nomes dos itens). */
  faltam: string[];
  /** Data do TR final ('' = planejamento não encerrado). */
  encerrado_em: string;
  /** Dias sem documento novo, se for 60 ou mais e o processo estiver com a DAPC; 0 = não está parado. */
  parada: number;
}

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

/** Data em que o planejamento se encerrou: a do TR final ('' = não encerrou). */
export function planejamentoEncerradoEm(l: LinhaProducao): string {
  const m = l.itens.tr_final;
  return m?.situacao === 'feito' ? m.incluido_em || m.em : '';
}

/** Seção de um processo com etapa. Enquanto a etapa Planejamento não é concluída, continua "Em planejamento". */
export function secaoAcomp(l: LinhaProducao): SecaoAcomp {
  if (l.etapa <= 2) return 'planejamento';
  if (planejamentoEncerradoEm(l) || l.etapa === CONCLUIDA) return 'encerrado';
  return l.etapa === 5 ? 'ajustes' : 'outra_area';
}

/** Último documento registrado na linha (a modalidade não é documento, nem "não se aplica" ou análise dispensada). */
export function ultimoDocumento(l: LinhaProducao): { rotulo: string; dia: string } | null {
  let ultimo: { rotulo: string; dia: string } | null = null;
  for (const [chave, m] of Object.entries(l.itens)) {
    if (!m || m.situacao !== 'feito' || chave === 'modalidade') continue;
    const dia = m.incluido_em || m.em;
    if (dia && (!ultimo || dia > ultimo.dia)) ultimo = { rotulo: chave === 'analise' ? rotuloMarca(chave, 'feito') : rotuloItem(chave, l.caminho), dia };
  }
  return ultimo;
}

/**
 * As demandas da tela: com etapa e Status 1 a 3, e as suspensas. Sem etapa, concluídas e canceladas ficam fora.
 * abertura = datas de abertura do processo (histórico), para contar a parada de quem ainda não tem documento.
 */
export function montarAcompanhamento(demandas: Demanda[], linhas: LinhaProducao[], historico: HistoricoLinha[], hoje: string): Record<SecaoAcomp, LinhaAcomp[]> {
  const r: Record<SecaoAcomp, LinhaAcomp[]> = { planejamento: [], outra_area: [], ajustes: [], encerrado: [], suspensas: [] };
  const porDemanda = new Map<string, LinhaProducao[]>();
  for (const l of linhas) porDemanda.set(l.contratacao, [...(porDemanda.get(l.contratacao) ?? []), l]);
  const abertura = new Map<string, string>();
  for (const h of historico) if (h.tipo === 'abertura' && h.dia > (abertura.get(h.contratacao) ?? '')) abertura.set(h.contratacao, h.dia);
  for (const demanda of demandas) {
    const n = Number(demanda.ficha.status.charAt(0));
    const suas = (porDemanda.get(demanda.contratacao.id) ?? []).sort((a, b) => a.linha - b.linha);
    if (n === 5) {
      const l = suas[0];
      r.suspensas.push({ demanda, linha: l, secao: 'suspensas', ultimo: l ? ultimoDocumento(l) : null, faltam: [], encerrado_em: l ? planejamentoEncerradoEm(l) : '', parada: 0 });
    } else if (n >= 1 && n <= 3) {
      for (const l of suas) {
        const secao = secaoAcomp(l);
        const ultimo = ultimoDocumento(l);
        const comDapc = secao === 'planejamento' || secao === 'ajustes';
        const dias = diasEntre(ultimo?.dia || abertura.get(l.contratacao) || l.desde, hoje);
        // A modalidade só falta depois do ETP
        const daEtapa = itensQueFaltam(l).filter((i) => [...i.areas, ...(i.tambem ?? [])].includes('DAPC') && (i.chave !== 'modalidade' || l.itens.etp));
        const faltam = secao === 'outra_area' ? trFinalPassado(l) : comDapc ? daEtapa.map((i) => i.rotulo) : [];
        r[secao].push({ demanda, linha: l, secao, ultimo, faltam, encerrado_em: planejamentoEncerradoEm(l), parada: comDapc && dias >= DIAS_PARADA ? dias : 0 });
      }
    }
  }
  const ordem = (a: LinhaAcomp, b: LinhaAcomp) =>
    a.demanda.ficha.integrante_titular.localeCompare(b.demanda.ficha.integrante_titular, 'pt-BR') ||
    a.demanda.contratacao.ano - b.demanda.contratacao.ano ||
    numeroPgc(a.demanda.contratacao.pgc) - numeroPgc(b.demanda.contratacao.pgc);
  for (const s of SECOES_ACOMP) r[s.id].sort(ordem);
  return r;
}

/** Já passou da etapa do TR final sem ele (processo antigo, etapa pulada): é o que falta para encerrar o planejamento. */
const trFinalPassado = (l: LinhaProducao): string[] =>
  etapasDoCaminho(l.caminho).filter((e) => e < l.etapa).flatMap((e) => itensDaLinha(l, e).filter((i) => i.chave === 'tr_final').map((i) => i.rotulo));

/** Data da última observação de cada demanda (as retiradas não contam). */
export function ultimaObservacao(historico: HistoricoLinha[], retirados: ReadonlySet<string>): Map<string, string> {
  const r = new Map<string, string>();
  for (const h of historico) if (h.tipo === 'anotacao' && !retirados.has(h.id) && h.dia > (r.get(h.contratacao) ?? '')) r.set(h.contratacao, h.dia);
  return r;
}

/* ---------------- Filtro por integrante ----------------
   O integrante é o NOME do usuário (decidido em 29/11/2026). "eu" = a pessoa que entrou. */

/** 'eu' (titular) · 'eu_suplente' (titular ou suplente) · 'sem' (sem titular) · '' (todos) · ou o nome de um titular com "=" na frente. */
export type FiltroIntegrante = string;

const mesmoNome = (a: string, b: string) => !!a.trim() && normalizar(a.trim()) === normalizar(b.trim());

export function passaNoFiltro(d: Demanda, filtro: FiltroIntegrante, nome: string): boolean {
  const { integrante_titular: t, integrante_suplente: s } = d.ficha;
  if (filtro === 'eu') return mesmoNome(t, nome);
  if (filtro === 'eu_suplente') return mesmoNome(t, nome) || mesmoNome(s, nome);
  if (filtro === 'sem') return !t.trim();
  if (filtro.startsWith('=')) return mesmoNome(t, filtro.slice(1));
  return true;
}

/** Como a tela abre: nas demandas da pessoa, inclusive a Coordenação (30/11/2026); quem não é titular de nenhuma vê todas. */
export function filtroInicial(demandas: Demanda[], nome: string): FiltroIntegrante {
  return demandas.some((d) => passaNoFiltro(d, 'eu', nome)) ? 'eu' : '';
}
