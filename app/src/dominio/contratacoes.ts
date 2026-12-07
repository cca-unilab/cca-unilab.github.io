// Regras de exibição do Plano de Contratações (Módulo 1). Funções puras, com testes.
import type { Contratacao, EventoHistorico, Sincronizacao } from './tipos';

/** As 4 categorias do sistema PCA atual, na mesma ordem. */
export const CATEGORIAS = ['Aquisição', 'Serviços', 'TIC', 'Engenharia'] as const;

/** Status do sistema PCA atual (OPCOES_STATUS em CriarEstrutura_PCA2027.js). */
export const STATUS_PCA = [
  '0 - Sem processo',
  '1 - Em planejamento',
  '2 - Preparação',
  '3 - Seleção de fornecedor',
  '4 - Concluído',
  '5 - Suspenso',
  '6 - Cancelado',
] as const;

/** Filtro de status: um dos STATUS_PCA, "sem_pca" (não está na planilha do PCA) ou "" (todos). */
export interface FiltroPlano {
  ano: number | null;
  categoria: string;
  situacao: '' | 'no_plano' | 'retirada';
  statusPca: string;
  busca: string;
}

export const FILTRO_INICIAL: FiltroPlano = { ano: null, categoria: '', situacao: 'no_plano', statusPca: '', busca: '' };

const fmtMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtMoedaCurta = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 });

export const moeda = (v: number) => fmtMoeda.format(v || 0);
export const moedaCurta = (v: number) => fmtMoedaCurta.format(v || 0);

/** "2026-05-29" → "29/05/2026". */
export const dataBR = (iso: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');

/** Minúsculas e sem acentos, para a busca achar "eletronicos" em "Eletroeletrônicos". */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Número da contratação dentro do ano ("29/2026" → 29), para ordenar. */
export function numeroPgc(pgc: string): number {
  const n = parseInt(pgc.split('/')[0], 10);
  return isNaN(n) ? 0 : n;
}

/** Ano mais recente primeiro; dentro do ano, pelo número da contratação. */
export function ordenarContratacoes(lista: Contratacao[]): Contratacao[] {
  return [...lista].sort((a, b) => b.ano - a.ano || numeroPgc(a.pgc) - numeroPgc(b.pgc));
}

export function anosDisponiveis(lista: Contratacao[]): number[] {
  return [...new Set(lista.map((c) => c.ano))].sort((a, b) => b - a);
}

/**
 * Ano padrão da tela: o ano em uso (o da última virada do ano; dominio/virada.ts), se houver contratações nele; sem ele, o
 * atual; senão o mais recente.
 */
export function anoPadrao(lista: Contratacao[], anoUso: number | null = null, hoje = new Date()): number | null {
  const anos = anosDisponiveis(lista);
  if (anoUso !== null && anos.includes(anoUso)) return anoUso;
  return anos.includes(hoje.getFullYear()) ? hoje.getFullYear() : (anos[0] ?? null);
}

export function filtrarContratacoes(lista: Contratacao[], f: FiltroPlano): Contratacao[] {
  const termo = normalizar(f.busca);
  return lista.filter((c) => {
    if (f.ano !== null && c.ano !== f.ano) return false;
    if (f.categoria && c.categoria !== f.categoria) return false;
    if (f.situacao && c.situacao_pncp !== f.situacao) return false;
    if (f.statusPca === 'sem_pca' ? c.pca_status !== '' : f.statusPca && c.pca_status !== f.statusPca) return false;
    if (termo) {
      const alvo = normalizar([c.pgc, c.id, c.objeto, c.pca_ud, c.pca_processo, c.pca_integrante].join(' '));
      if (!alvo.includes(termo)) return false;
    }
    return true;
  });
}

export interface ResumoPlano {
  total: number;
  valor: number;
  porCategoria: { categoria: string; quantidade: number; valor: number }[];
}

/** Totais para os cartões: quantidade, valor e divisão por categoria (sempre as 4, na ordem do PCA). */
export function resumirPlano(lista: Contratacao[]): ResumoPlano {
  const porCategoria: ResumoPlano['porCategoria'] = CATEGORIAS.map((categoria) => {
    const daCategoria = lista.filter((c) => c.categoria === categoria);
    return { categoria, quantidade: daCategoria.length, valor: somar(daCategoria) };
  });
  const semCategoria = lista.filter((c) => !CATEGORIAS.includes(c.categoria as never));
  if (semCategoria.length) porCategoria.push({ categoria: 'Sem categoria', quantidade: semCategoria.length, valor: somar(semCategoria) });
  return { total: lista.length, valor: somar(lista), porCategoria };
}

function somar(lista: Contratacao[]): number {
  return Math.round(lista.reduce((s, c) => s + (c.valor_estimado || 0), 0) * 100) / 100;
}

/** Texto de um evento do histórico, em português. */
export function descreverEvento(e: EventoHistorico): string {
  switch (e.tipo) {
    case 'nova':
      return 'Incluída no plano do PNCP';
    case 'retirada':
      return 'Retirada do plano do PNCP';
    case 'voltou':
      return 'Voltou ao plano do PNCP';
    case 'alterada': {
      const ehValor = e.campo === 'Valor estimado';
      const fmt = (v: string) => (v === '' ? '(vazio)' : ehValor ? moeda(Number(v)) : e.campo === 'Previsão de início' ? dataBR(v) : v);
      return `${e.campo}: ${fmt(e.de)} → ${fmt(e.para)}`;
    }
  }
}

/** Histórico de uma contratação, do mais recente para o mais antigo. */
export function historicoDe(eventos: EventoHistorico[], idContratacao: string): EventoHistorico[] {
  return eventos.filter((e) => e.contratacao === idContratacao).sort((a, b) => b.data.localeCompare(a.data));
}

/** A sincronização com o PNCP mais recente (ou null). */
export function ultimaSincronizacao(lista: Sincronizacao[]): Sincronizacao | null {
  return lista.reduce<Sincronizacao | null>((ult, s) => (!ult || s.fim > ult.fim ? s : ult), null);
}
