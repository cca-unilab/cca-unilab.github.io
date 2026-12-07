// Calendário de Contratações (ESPECIFICACAO.md, seção 6, "Calendário de Contratações"): o mesmo padrão do sistema
// antigo — Demandas em andamento, Demandas previstas e Demandas concluídas. Regras puras (com testes).
// É também a lista que o visitante verá no futuro (decisão em aberto 2, seção 10): nada de nomes nem prazos aqui.
import { normalizar, numeroPgc } from './contratacoes';
import { demandasDoAno } from './fichas';
import { ETAPAS } from './linha';
import type { Contratacao, Ficha, LinhaProducao } from './tipos';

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
}

export type Calendario = Record<GrupoCalendario, ItemCalendario[]>;

const numeroStatus = (status: string) => Number(status.match(/^(\d)/)?.[1] ?? -1);

/** Em qual grupo a demanda entra (null = fora do calendário). */
export function grupoDe(f: Ficha): GrupoCalendario | null {
  const n = numeroStatus(f.status);
  if ([1, 2, 3, 5].includes(n)) return 'andamento';
  if (n === 4) return 'concluidas';
  // Previstas: Status 0 já com ordem de processamento (as não classificadas ficam de fora)
  if (n === 0 && f.prioridade > 0 && f.ordem > 0) return 'previstas';
  return null; // canceladas, não continuadas, levadas para o ano seguinte e não classificadas
}

function situacaoDe(grupo: GrupoCalendario, f: Ficha, linha: LinhaProducao | undefined): string {
  if (grupo === 'previstas') return `Prevista · nº ${f.ordem}`;
  if (grupo === 'concluidas') return 'Concluída';
  if (numeroStatus(f.status) === 5) return 'Suspensa';
  return linha ? ETAPAS[linha.etapa].rotulo : 'Em andamento';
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
    cal[g].push({ id: c.id, pgc: c.pgc, ud: f.ud, objeto: c.objeto, categoria: c.categoria, situacao: situacaoDe(g, f, linhaUm.get(c.id)) });
  }
  const porPgc = (a: ItemCalendario, b: ItemCalendario) => numeroPgc(a.pgc) - numeroPgc(b.pgc);
  const porUd = (a: ItemCalendario, b: ItemCalendario) => (a.ud || '~').localeCompare(b.ud || '~', 'pt-BR') || porPgc(a, b);
  cal.andamento.sort(porUd);
  cal.concluidas.sort(porUd);
  cal.previstas.sort((a, b) => (ordem.get(a.id) ?? 0) - (ordem.get(b.id) ?? 0) || porPgc(a, b));
  return cal;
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
