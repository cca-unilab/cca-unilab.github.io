// Regras da tela da Coordenação (ESPECIFICACAO.md, seção 5B): prioridade, ordem de processamento e seções.
// Funções puras, com testes (fichas.test.ts).
import type { Contratacao, Ficha, Prioridade } from './tipos';
import { numeroPgc } from './contratacoes';

export const PRIORIDADES: { valor: Exclude<Prioridade, 0>; rotulo: string }[] = [
  { valor: 1, rotulo: 'Altíssima' },
  { valor: 2, rotulo: 'Alta' },
  { valor: 3, rotulo: 'Média' },
  { valor: 4, rotulo: 'Baixa' },
  { valor: 5, rotulo: 'Baixíssima' },
];

export const rotuloPrioridade = (p: Prioridade) => PRIORIDADES.find((x) => x.valor === p)?.rotulo ?? 'Não classificada';

export type Secao = 'nao_classificadas' | 'nao_iniciadas' | 'em_andamento' | 'suspensas' | 'concluidas' | 'canceladas';

/** Seções na ordem da tela; "aberta" = como vem quando tem demandas (vazia vem sempre fechada). */
export const SECOES: { id: Secao; titulo: string; aberta: boolean }[] = [
  { id: 'nao_classificadas', titulo: 'Não classificadas', aberta: true },
  { id: 'nao_iniciadas', titulo: 'Não iniciadas', aberta: true },
  { id: 'em_andamento', titulo: 'Em andamento', aberta: true },
  { id: 'suspensas', titulo: 'Suspensas', aberta: false },
  { id: 'concluidas', titulo: 'Concluídas', aberta: false },
  { id: 'canceladas', titulo: 'Canceladas', aberta: false },
];

const numeroStatus = (status: string) => Number(status.match(/^(\d)/)?.[1] ?? 0);

/** Suspensas/concluídas/canceladas vão pelo status; as demais, sem prioridade, ficam em "Não classificadas". */
export function secaoDe(f: Ficha): Secao {
  const n = numeroStatus(f.status);
  if (n === 4) return 'concluidas';
  if (n === 6) return 'canceladas';
  if (n === 5) return 'suspensas';
  if (!f.prioridade) return 'nao_classificadas';
  return n === 0 ? 'nao_iniciadas' : 'em_andamento';
}

/** Ficha de uma contratação que ainda não tem nenhuma (não classificada, "0 - Sem processo"). */
export function fichaPadrao(c: Contratacao): Ficha {
  return {
    id: c.id,
    ano: c.ano,
    prioridade: 0,
    ordem: 0,
    status: '0 - Sem processo',
    modalidade: '',
    integrante_titular: '',
    integrante_suplente: '',
    ud: '',
    processo_origem: '',
    processo_contratacao: '',
    valor_pesquisa: 0,
    valor_homologado: 0,
    criado_em: '',
    atualizado_em: '',
  };
}

export interface Demanda {
  contratacao: Contratacao;
  ficha: Ficha;
}

/**
 * Demandas de um ano: cada contratação com sua ficha (ou a padrão). Contratações retiradas do PNCP
 * só aparecem se já tinham ficha classificada.
 */
export function demandasDoAno(contratacoes: Contratacao[], fichas: Ficha[], ano: number): Demanda[] {
  const porId = new Map(fichas.map((f) => [f.id, f]));
  return contratacoes
    .filter((c) => c.ano === ano)
    .map((c) => ({ contratacao: c, ficha: porId.get(c.id) ?? fichaPadrao(c) }))
    .filter((d) => d.contratacao.situacao_pncp === 'no_plano' || d.ficha.prioridade > 0);
}

/** Classificadas, na ordem de processamento (empates/sem número: prioridade e número da contratação). */
function sequencia(demandas: Demanda[]): Demanda[] {
  return demandas
    .filter((d) => d.ficha.prioridade > 0)
    .sort(
      (a, b) =>
        (a.ficha.ordem || Infinity) - (b.ficha.ordem || Infinity) ||
        a.ficha.prioridade - b.ficha.prioridade ||
        numeroPgc(a.contratacao.pgc) - numeroPgc(b.contratacao.pgc),
    );
}

/** Numera 1..n e devolve só as fichas que mudaram (ordem ou prioridade). */
function renumerar(seq: Demanda[], alvo: Ficha | null, originais: Map<string, Ficha>): Ficha[] {
  const novas = seq.map((d, i) => ({ ...(alvo && d.ficha.id === alvo.id ? alvo : d.ficha), ordem: i + 1 }));
  if (alvo && !alvo.prioridade) novas.push({ ...alvo, ordem: 0 });
  return novas.filter((f) => {
    const o = originais.get(f.id);
    return !o || !o.criado_em || o.ordem !== f.ordem || o.prioridade !== f.prioridade;
  });
}

/**
 * Muda a prioridade de uma demanda. Ela vai para o FIM do seu novo nível e as seguintes andam uma
 * posição; sem prioridade (0), sai da sequência e as demais fecham o buraco.
 */
export function classificar(demandas: Demanda[], id: string, prioridade: Prioridade): Ficha[] {
  const alvo = demandas.find((d) => d.ficha.id === id);
  if (!alvo || alvo.ficha.prioridade === prioridade) return [];
  const originais = new Map(demandas.map((d) => [d.ficha.id, d.ficha]));
  const ficha: Ficha = { ...alvo.ficha, prioridade };
  const seq = sequencia(demandas).filter((d) => d.ficha.id !== id);
  if (prioridade) {
    let pos = 0;
    seq.forEach((d, i) => {
      if (d.ficha.prioridade <= prioridade) pos = i + 1;
    });
    seq.splice(pos, 0, { ...alvo, ficha });
  }
  return renumerar(seq, ficha, originais);
}

export interface Movimento {
  alteradas: Ficha[];
  /** Nova prioridade, se a posição escolhida fica no meio de outro nível (o app avisa antes). */
  prioridadeNova: Prioridade | null;
}

/**
 * Leva uma demanda classificada para a posição `novaOrdem` (1 = primeira); as outras se ajustam.
 * Se ela cair no meio de outro nível, a prioridade muda para manter a sequência coerente
 * (nunca uma Baixa entre Altas).
 */
export function moverPara(demandas: Demanda[], id: string, novaOrdem: number): Movimento {
  const alvo = demandas.find((d) => d.ficha.id === id);
  if (!alvo || !alvo.ficha.prioridade) return { alteradas: [], prioridadeNova: null };
  const originais = new Map(demandas.map((d) => [d.ficha.id, d.ficha]));
  const seq = sequencia(demandas).filter((d) => d.ficha.id !== id);
  const pos = Math.min(Math.max(1, Math.round(novaOrdem) || 1), seq.length + 1) - 1;
  const antes = seq[pos - 1]?.ficha.prioridade;
  const depois = seq[pos]?.ficha.prioridade;
  let p: Prioridade = alvo.ficha.prioridade;
  if (antes !== undefined && antes > p) p = antes;
  else if (depois !== undefined && depois < p) p = depois;
  const ficha: Ficha = { ...alvo.ficha, prioridade: p };
  seq.splice(pos, 0, { ...alvo, ficha });
  return { alteradas: renumerar(seq, ficha, originais), prioridadeNova: p !== alvo.ficha.prioridade ? p : null };
}

/** Separa as demandas nas seções, cada uma na ordem de processamento (sem ordem: pelo número). */
export function separarEmSecoes(demandas: Demanda[]): Record<Secao, Demanda[]> {
  const grupos = Object.fromEntries(SECOES.map((s) => [s.id, [] as Demanda[]])) as Record<Secao, Demanda[]>;
  demandas.forEach((d) => grupos[secaoDe(d.ficha)].push(d));
  for (const s of SECOES) {
    grupos[s.id].sort(
      (a, b) =>
        (a.ficha.ordem || Infinity) - (b.ficha.ordem || Infinity) || numeroPgc(a.contratacao.pgc) - numeroPgc(b.contratacao.pgc),
    );
  }
  return grupos;
}
