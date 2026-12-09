// Painéis CCA (ESPECIFICACAO.md, seção 8, decidido em 09/12/2026): números e gráficos do ano, derivados do Dashboard do
// sistema antigo, com os nomes de Status do sistema novo. Regras puras (com testes). Servem à equipe (dados sincronizados)
// e ao visitante (pedido público "publico_paineis", que NÃO traz o valor pesquisado — chega 0 e a tela o esconde).
import { numeroPgc } from './contratacoes';
import { demandasDoAno } from './fichas';
import type { Contratacao, Ficha } from './tipos';

/** Situação no painel: o número do Status (0 a 6). Não continuadas (7) e levadas ao ano seguinte (8) ficam de fora. */
export type FasePainel = 0 | 1 | 2 | 3 | 5 | 4 | 6;

/** Ordem de exibição: o caminho da demanda, depois Suspensas, Concluídas e Canceladas. */
export const FASES_PAINEL: { id: FasePainel; nome: string; curto: string }[] = [
  { id: 0, nome: 'Sem processo', curto: 'Sem processo' },
  { id: 1, nome: 'Em planejamento', curto: 'Planejamento' },
  { id: 2, nome: 'Preparação', curto: 'Preparação' },
  { id: 3, nome: 'Seleção de fornecedor', curto: 'Seleção' },
  { id: 5, nome: 'Suspensas', curto: 'Suspensas' },
  { id: 4, nome: 'Concluídas', curto: 'Concluídas' },
  { id: 6, nome: 'Canceladas', curto: 'Canceladas' },
];

/** Uma demanda do ano, só com o que o painel usa. */
export interface DemandaPainel {
  id: string;
  pgc: string;
  objeto: string;
  ud: string;
  categoria: string;
  modalidade: string;
  fase: FasePainel;
  valor_estimado: number;
  /** 0 = não informado (o visitante nunca recebe este valor). */
  valor_pesquisa: number;
  valor_homologado: number;
  previsao_inicio: string | null;
}

const numeroStatus = (status: string) => Number(status.match(/^(\d)/)?.[1] ?? -1);
const valor = (v: unknown) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : 0);

/** As demandas do ano (as mesmas da tela Demandas), sem as da virada do ano (Status 7 e 8). */
export function demandasDoPainel(contratacoes: Contratacao[], fichas: Ficha[], ano: number): DemandaPainel[] {
  const lista: DemandaPainel[] = [];
  for (const { contratacao: c, ficha: f } of demandasDoAno(contratacoes, fichas, ano)) {
    const n = numeroStatus(f.status);
    if (![0, 1, 2, 3, 4, 5, 6].includes(n)) continue;
    lista.push({
      id: c.id, pgc: c.pgc, objeto: c.objeto, ud: (f.ud ?? '').trim(), categoria: (c.categoria ?? '').trim(),
      modalidade: (f.modalidade ?? '').trim(), fase: n as FasePainel, valor_estimado: valor(c.valor_estimado),
      valor_pesquisa: valor(f.valor_pesquisa), valor_homologado: valor(f.valor_homologado), previsao_inicio: c.previsao_inicio || null,
    });
  }
  return lista.sort((a, b) => numeroPgc(a.pgc) - numeroPgc(b.pgc));
}

/* ---------------- Números do topo ---------------- */

export interface ResumoPainel {
  total: number;
  porFase: Record<FasePainel, number>;
  /** Concluídas sobre o total sem as canceladas (0 a 100), como no sistema antigo. */
  executado: number;
  baseExecutado: number;
}

export function resumir(demandas: DemandaPainel[]): ResumoPainel {
  const porFase = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 } as Record<FasePainel, number>;
  for (const d of demandas) porFase[d.fase]++;
  const base = demandas.length - porFase[6];
  return { total: demandas.length, porFase, executado: base > 0 ? (porFase[4] / base) * 100 : 0, baseExecutado: base };
}

export type CampoValor = 'valor_estimado' | 'valor_pesquisa' | 'valor_homologado';

export interface ParValores {
  id: 'ep' | 'ph' | 'eh';
  de: CampoValor;
  para: CampoValor;
  nomeDe: string;
  nomePara: string;
}

export const PARES: ParValores[] = [
  { id: 'ep', de: 'valor_estimado', para: 'valor_pesquisa', nomeDe: 'Estimado', nomePara: 'Pesquisado' },
  { id: 'ph', de: 'valor_pesquisa', para: 'valor_homologado', nomeDe: 'Pesquisado', nomePara: 'Homologado' },
  { id: 'eh', de: 'valor_estimado', para: 'valor_homologado', nomeDe: 'Estimado', nomePara: 'Homologado' },
];

/** Os pares que aparecem: o visitante (sem o valor pesquisado) vê só Estimado → Homologado. */
export const paresVisiveis = (comPesquisa: boolean) => (comPesquisa ? PARES : PARES.filter((p) => p.id === 'eh'));

export interface ResumoPar {
  /** Demandas com os dois valores. */
  n: number;
  de: number;
  para: number;
  delta: number;
  /** Variação em % (null sem demandas). Negativo = economia. */
  pct: number | null;
}

/** Compara só as demandas que têm os dois valores (sem as canceladas). */
export function resumoPar(demandas: DemandaPainel[], par: ParValores): ResumoPar {
  const sub = demandas.filter((d) => d.fase !== 6 && d[par.de] > 0 && d[par.para] > 0);
  const de = sub.reduce((s, d) => s + d[par.de], 0);
  const para = sub.reduce((s, d) => s + d[par.para], 0);
  return { n: sub.length, de, para, delta: para - de, pct: de > 0 ? ((para - de) / de) * 100 : null };
}

/** Variação de uma demanda entre dois valores (null se faltar um deles). */
export function variacao(d: DemandaPainel, par: ParValores): number | null {
  return d[par.de] > 0 && d[par.para] > 0 ? ((d[par.para] - d[par.de]) / d[par.de]) * 100 : null;
}

export interface Monitoramento {
  estimado: number;
  comEstimado: number;
  homologado: number;
  comHomologado: number;
  estimadoHomologado: ResumoPar;
  /** Sem processo (Status 0) com a previsão de início já passada. */
  vencidas: number;
}

export function monitorar(demandas: DemandaPainel[], hoje: string): Monitoramento {
  const ativas = demandas.filter((d) => d.fase !== 6);
  return {
    estimado: ativas.reduce((s, d) => s + d.valor_estimado, 0),
    comEstimado: ativas.filter((d) => d.valor_estimado > 0).length,
    homologado: ativas.reduce((s, d) => s + d.valor_homologado, 0),
    comHomologado: ativas.filter((d) => d.valor_homologado > 0).length,
    estimadoHomologado: resumoPar(demandas, PARES[2]),
    vencidas: demandas.filter((d) => d.fase === 0 && d.previsao_inicio && d.previsao_inicio < hoje).length,
  };
}

/* ---------------- Contagens para os gráficos ---------------- */

export interface Contagem {
  nome: string;
  valor: number;
}

export const NAO_INFORMADO = '(não informado)';

/** Quantas demandas por valor do campo, da maior para a menor (empate: alfabética). */
export function contarPor(demandas: DemandaPainel[], campo: 'categoria' | 'ud' | 'modalidade'): Contagem[] {
  const m = new Map<string, number>();
  for (const d of demandas) {
    const k = d[campo] || NAO_INFORMADO;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m].map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** As N maiores e o resto somado em "Outras (k)" — para o gráfico não virar uma lista sem fim (a tabela mostra todas). */
export function maioresEOutras(lista: Contagem[], n: number, rotulo = 'Outras'): (Contagem & { outras?: number })[] {
  if (lista.length <= n + 1) return lista;
  const resto = lista.slice(n);
  return [...lista.slice(0, n), { nome: `${rotulo} (${resto.length})`, valor: resto.reduce((s, c) => s + c.valor, 0), outras: resto.length }];
}

export interface MesPrevisao {
  /** "AAAA-MM" */
  mes: string;
  andamento: number;
  semProcesso: number;
}

/** Demandas ainda não concluídas (Status 0, 1, 2, 3 e 5), pelo mês da previsão de início. */
export function previsaoPorMes(demandas: DemandaPainel[]): MesPrevisao[] {
  const m = new Map<string, MesPrevisao>();
  for (const d of demandas) {
    if (d.fase === 4 || d.fase === 6 || !d.previsao_inicio) continue;
    const mes = d.previsao_inicio.slice(0, 7);
    const item = m.get(mes) ?? { mes, andamento: 0, semProcesso: 0 };
    if (d.fase === 0) item.semProcesso++;
    else item.andamento++;
    m.set(mes, item);
  }
  return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}

/** Soma do valor estimado em cada situação (sem as canceladas). */
export function valorPorFase(demandas: DemandaPainel[]): { fase: FasePainel; nome: string; n: number; valor: number }[] {
  return FASES_PAINEL.filter((f) => f.id !== 6).map((f) => {
    const lista = demandas.filter((d) => d.fase === f.id);
    return { fase: f.id, nome: f.nome, n: lista.length, valor: lista.reduce((s, d) => s + d.valor_estimado, 0) };
  });
}

/** Demandas com pelo menos dois valores (sem as canceladas). Sem o valor pesquisado (visitante), só estimado e homologado. */
export function demandasComValores(demandas: DemandaPainel[]): DemandaPainel[] {
  return demandas.filter(
    (d) => d.fase !== 6 && Number(d.valor_estimado > 0) + Number(d.valor_pesquisa > 0) + Number(d.valor_homologado > 0) >= 2,
  );
}

/* ---------------- Tabela de variação: ordenar pelo título da coluna (como no Calendário) ---------------- */

export type ColunaVariacao = 'pgc' | 'objeto' | 'ud' | CampoValor | ParValores['id'];
export interface OrdemVariacao {
  coluna: ColunaVariacao;
  crescente: boolean;
}

export function proximaOrdemVariacao(atual: OrdemVariacao, coluna: ColunaVariacao): OrdemVariacao {
  return atual.coluna === coluna ? { coluna, crescente: !atual.crescente } : { coluna, crescente: true };
}

/** Ordena a tabela. Vazios (sem o valor) ficam sempre no fim; empate pelo número. */
export function ordenarVariacao(lista: DemandaPainel[], ordem: OrdemVariacao): DemandaPainel[] {
  const chave = (d: DemandaPainel): number | string | null => {
    const par = PARES.find((p) => p.id === ordem.coluna);
    if (par) return variacao(d, par);
    if (ordem.coluna === 'pgc') return numeroPgc(d.pgc);
    if (ordem.coluna === 'objeto' || ordem.coluna === 'ud') return d[ordem.coluna] || null;
    const campo = ordem.coluna as CampoValor;
    return d[campo] > 0 ? d[campo] : null;
  };
  const sinal = ordem.crescente ? 1 : -1;
  return [...lista].sort((a, b) => {
    const va = chave(a);
    const vb = chave(b);
    if (va === null || vb === null) return (va === null ? 1 : 0) - (vb === null ? 1 : 0) || numeroPgc(a.pgc) - numeroPgc(b.pgc);
    const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR', { sensitivity: 'base' });
    return sinal * c || numeroPgc(a.pgc) - numeroPgc(b.pgc);
  });
}
