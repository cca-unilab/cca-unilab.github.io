// Calendário de Contratações (ESPECIFICACAO.md, seção 6, "Calendário de Contratações"): o mesmo padrão do sistema
// antigo — Demandas em andamento, Demandas previstas e Demandas concluídas. Regras puras (com testes).
// É também a lista que o visitante verá no futuro (decisão em aberto 2, seção 10): nada de nomes nem prazos aqui.
import { normalizar, numeroPgc } from './contratacoes';
import { demandasDoAno, fichaPadrao, secaoDe } from './fichas';
import { ETAPAS } from './linha';
import type { Contratacao, Ficha, LinhaProducao, Virada } from './tipos';
import { anoEmUso } from './virada';

export type GrupoCalendario = 'andamento' | 'previstas' | 'concluidas';

export const GRUPOS_CALENDARIO: { id: GrupoCalendario; titulo: string }[] = [
  { id: 'andamento', titulo: 'Demandas em andamento' },
  { id: 'previstas', titulo: 'Demandas previstas' },
  { id: 'concluidas', titulo: 'Demandas concluídas' },
];

export interface ItemCalendario {
  /** Código da contratação (abre o painel da demanda). */
  id: string;
  pgc: string;
  ud: string;
  objeto: string;
  categoria: string;
  /** Última coluna: etapa atual, "Suspensa", "Prevista · nº 3" ou "Concluída". */
  situacao: string;
  /** Para ordenar pela última coluna: a sequência da linha de produção (previstas: a ordem de processamento). */
  peso_situacao: number;
}

export type Calendario = Record<GrupoCalendario, ItemCalendario[]>;

const numeroStatus = (status: string) => Number(status.match(/^(\d)/)?.[1] ?? -1);

/**
 * Prévia da virada (decidida pelo usuário em 09/12/2026): o calendário do ano seguinte é apresentado ANTES da virada.
 * Enquanto a virada para `ano` não foi feita, cada demanda do ano anterior anotada "Continua em…" aparece no número novo
 * exatamente como ficará depois da virada: Status, UD, prioridade e etapa da antiga; no fim do seu nível de prioridade
 * (mesma regra de numerarAnoNovo, backend/virada_nucleo.js). Nada é gravado. As "Mantidas ativas" e as "Não continua"
 * não entram (ficam no ano delas). Vale para a equipe e para o visitante.
 */
/**
 * Demandas do ano `ano` que, na prévia da virada, mostram os dados de uma do ano anterior: destino → origem.
 * Vazio depois da virada (ou sem anotações "Continua em…" para esse ano).
 */
export function origensDaPrevia(viradas: Virada[], ano: number): Map<string, string> {
  if (ano <= anoEmUso(viradas)) return new Map();
  return new Map(
    viradas
      .filter((v) => v.tipo === 'demanda' && v.decisao === 'levar' && !v.feita_em && v.destino && v.ano + 1 === ano)
      .map((v) => [v.destino, v.id]),
  );
}

export function comPreviaDaVirada(
  contratacoes: Contratacao[], fichas: Ficha[], linhas: LinhaProducao[], viradas: Virada[], ano: number,
): { fichas: Ficha[]; linhas: LinhaProducao[] } {
  const notas = [...origensDaPrevia(viradas, ano)].map(([destino, id]) => ({ destino, id }));
  if (!notas.length) return { fichas, linhas };
  const contratacao = new Map(contratacoes.map((c) => [c.id, c]));
  const ficha = new Map(fichas.map((f) => [f.id, f]));
  const linhaUm = new Map(linhas.filter((l) => l.linha === 1).map((l) => [l.contratacao, l]));
  const chegando: (Ficha & { _ordem_antiga: number })[] = [];
  const novasLinhas: LinhaProducao[] = [];
  for (const v of notas) {
    const destino = contratacao.get(v.destino);
    const antigaC = contratacao.get(v.id);
    if (!destino || !antigaC) continue;
    const antiga = ficha.get(v.id) ?? fichaPadrao(antigaC);
    const base = ficha.get(v.destino) ?? fichaPadrao(destino);
    chegando.push({ ...base, prioridade: antiga.prioridade, status: antiga.status, ud: antiga.ud || base.ud, _ordem_antiga: antiga.ordem || 0 });
    const l = linhaUm.get(v.id);
    if (l) novasLinhas.push({ ...l, id: `${v.destino}#1`, contratacao: v.destino, ano });
  }
  // Ordem: as que chegam entram no fim do seu nível, em cada seção; as que já estavam mantêm a sequência
  const ids = new Set(chegando.map((f) => f.id));
  const nivel = (p: number) => p || 6;
  const novaOrdem = new Map<string, number>();
  const existentes = demandasDoAno(contratacoes, fichas, ano).map((d) => d.ficha).filter((f) => !ids.has(f.id));
  for (const secao of new Set(chegando.map((f) => secaoDe(f)))) {
    if (secao === 'nao_classificadas') continue;
    const seq: (Ficha & { _ordem_antiga?: number })[] = existentes
      .filter((f) => secaoDe(f) === secao)
      .sort((a, b) => (a.ordem || 1e9) - (b.ordem || 1e9) || nivel(a.prioridade) - nivel(b.prioridade));
    chegando
      .filter((f) => secaoDe(f) === secao)
      .sort((a, b) => nivel(a.prioridade) - nivel(b.prioridade) || (a._ordem_antiga || 1e9) - (b._ordem_antiga || 1e9))
      .forEach((f) => {
        let pos = 0;
        seq.forEach((x, i) => {
          if (nivel(x.prioridade) <= nivel(f.prioridade)) pos = i + 1;
        });
        seq.splice(pos, 0, f);
      });
    seq.forEach((f, i) => novaOrdem.set(f.id, i + 1));
  }
  const prontas = chegando.map(({ _ordem_antiga: _, ...f }) => ({ ...f, ordem: secaoDe(f) === 'nao_classificadas' ? 0 : novaOrdem.get(f.id) ?? 0 }));
  const porId = new Map(prontas.map((f) => [f.id, f]));
  return {
    fichas: [
      ...fichas.filter((f) => !porId.has(f.id)).map((f) => (novaOrdem.has(f.id) ? { ...f, ordem: novaOrdem.get(f.id)! } : f)),
      ...prontas,
    ],
    linhas: [...linhas.filter((l) => !(l.linha === 1 && ids.has(l.contratacao))), ...novasLinhas],
  };
}

/** Em qual grupo a demanda entra (null = fora do calendário). */
export function grupoDe(f: Ficha): GrupoCalendario | null {
  const n = numeroStatus(f.status);
  if ([1, 2, 3, 5].includes(n)) return 'andamento';
  if (n === 4) return 'concluidas';
  // Previstas: Status 0 já com ordem de processamento (as não classificadas ficam de fora)
  if (n === 0 && f.prioridade > 0 && f.ordem > 0) return 'previstas';
  return null; // canceladas, não continuadas, levadas para o ano seguinte e não classificadas
}

function situacaoDe(grupo: GrupoCalendario, f: Ficha, linha: LinhaProducao | undefined): [string, number] {
  if (grupo === 'previstas') return [`Prevista · nº ${f.ordem}`, f.ordem];
  if (grupo === 'concluidas') return ['Concluída', 100];
  if (numeroStatus(f.status) === 5) return ['Suspensa', 99]; // depois das etapas
  return linha ? [ETAPAS[linha.etapa].rotulo, linha.etapa] : ['Em andamento', 0];
}

/** Monta os três grupos do ano. Previstas: pela ordem de processamento. Andamento e concluídas: pela UD (como antes). */
export function montarCalendario(contratacoes: Contratacao[], fichas: Ficha[], linhas: LinhaProducao[], ano: number): Calendario {
  const linhaUm = new Map(linhas.filter((l) => l.linha === 1).map((l) => [l.contratacao, l]));
  const cal: Calendario = { andamento: [], previstas: [], concluidas: [] };
  const ordem = new Map<string, number>();
  for (const { contratacao: c, ficha: f } of demandasDoAno(contratacoes, fichas, ano)) {
    const g = grupoDe(f);
    if (!g) continue;
    ordem.set(c.id, f.ordem);
    const [situacao, peso] = situacaoDe(g, f, linhaUm.get(c.id));
    cal[g].push({ id: c.id, pgc: c.pgc, ud: f.ud, objeto: c.objeto, categoria: c.categoria, situacao, peso_situacao: peso });
  }
  const porPgc = (a: ItemCalendario, b: ItemCalendario) => numeroPgc(a.pgc) - numeroPgc(b.pgc);
  const porUd = (a: ItemCalendario, b: ItemCalendario) => (a.ud || '~').localeCompare(b.ud || '~', 'pt-BR') || porPgc(a, b);
  // Em andamento abre pela etapa (pedido de 09/12/2026): a sequência da linha de produção, Suspensa por último; depois a UD
  cal.andamento.sort((a, b) => a.peso_situacao - b.peso_situacao || porUd(a, b));
  cal.concluidas.sort(porUd);
  cal.previstas.sort((a, b) => (ordem.get(a.id) ?? 0) - (ordem.get(b.id) ?? 0) || porPgc(a, b));
  return cal;
}

/* ---- Ordenar pelo título da coluna (pedido de 07/12/2026): 1º clique A→Z, 2º Z→A, 3º volta à ordem de sempre ---- */

export type ColunaCalendario = 'pgc' | 'ud' | 'objeto' | 'categoria' | 'situacao';
export interface OrdemCalendario {
  coluna: ColunaCalendario;
  crescente: boolean;
}

/** O próximo estado ao clicar no título da coluna (null = ordem de sempre). */
export function proximaOrdem(atual: OrdemCalendario | null, coluna: ColunaCalendario): OrdemCalendario | null {
  if (!atual || atual.coluna !== coluna) return { coluna, crescente: true };
  return atual.crescente ? { coluna, crescente: false } : null;
}

/**
 * Lista ordenada pela coluna escolhida (null = como veio de montarCalendario). PGC pelo número; Etapa pela sequência da
 * linha de produção; os textos em ordem alfabética (vazios por último). Empate: pelo número.
 */
export function ordenarCalendario(lista: ItemCalendario[], ordem: OrdemCalendario | null): ItemCalendario[] {
  if (!ordem) return lista;
  const porPgc = (a: ItemCalendario, b: ItemCalendario) => numeroPgc(a.pgc) - numeroPgc(b.pgc);
  const comparar = (a: ItemCalendario, b: ItemCalendario): number => {
    if (ordem.coluna === 'pgc') return porPgc(a, b);
    if (ordem.coluna === 'situacao') return a.peso_situacao - b.peso_situacao;
    return a[ordem.coluna].trim().localeCompare(b[ordem.coluna].trim(), 'pt-BR', { sensitivity: 'base' });
  };
  const sinal = ordem.crescente ? 1 : -1;
  // Sem valor (ex.: sem UD) fica sempre por último, nos dois sentidos
  const vazio = (i: ItemCalendario) => (ordem.coluna === 'pgc' || ordem.coluna === 'situacao' || i[ordem.coluna].trim() ? 0 : 1);
  return [...lista].sort((a, b) => vazio(a) - vazio(b) || sinal * comparar(a, b) || porPgc(a, b));
}

export interface FiltroCalendario {
  busca: string;
  ud: string;
  categoria: string;
}

export const FILTRO_CALENDARIO_VAZIO: FiltroCalendario = { busca: '', ud: '', categoria: '' };

export function passaNoFiltro(i: ItemCalendario, f: FiltroCalendario): boolean {
  if (f.ud && i.ud !== f.ud) return false;
  if (f.categoria && i.categoria !== f.categoria) return false;
  const termo = normalizar(f.busca);
  return !termo || normalizar(`${i.pgc} ${i.objeto}`).includes(termo);
}

/** Valores distintos de um campo (para as listas dos filtros), em ordem alfabética. */
export function distintos(cal: Calendario, campo: 'ud' | 'categoria'): string[] {
  const todos = [...cal.andamento, ...cal.previstas, ...cal.concluidas].map((i) => i[campo].trim()).filter(Boolean);
  return [...new Set(todos)].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
