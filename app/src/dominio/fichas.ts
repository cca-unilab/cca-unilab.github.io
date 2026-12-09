// Regras da tela da Coordenação (ESPECIFICACAO.md, seção 5B): prioridade, ordem de processamento e seções.
// Funções puras, com testes (fichas.test.ts).
import type { Contratacao, Ficha, Prioridade, Virada } from './tipos';
import { numeroPgc } from './contratacoes';

export const PRIORIDADES: { valor: Exclude<Prioridade, 0>; rotulo: string }[] = [
  { valor: 1, rotulo: 'Altíssima' },
  { valor: 2, rotulo: 'Alta' },
  { valor: 3, rotulo: 'Média' },
  { valor: 4, rotulo: 'Baixa' },
  { valor: 5, rotulo: 'Baixíssima' },
];

export const rotuloPrioridade = (p: Prioridade) => PRIORIDADES.find((x) => x.valor === p)?.rotulo ?? 'Não classificada';

export type Secao = 'nao_classificadas' | 'nao_iniciadas' | 'em_andamento' | 'suspensas' | 'concluidas' | 'canceladas' | 'nao_continuadas' | 'levadas';

/** Seções na ordem da tela; "aberta" = como vem quando tem demandas (vazia vem sempre fechada). */
export const SECOES: { id: Secao; titulo: string; aberta: boolean }[] = [
  { id: 'nao_classificadas', titulo: 'Não classificadas', aberta: true },
  { id: 'nao_iniciadas', titulo: 'Não iniciadas', aberta: true },
  { id: 'em_andamento', titulo: 'Em andamento', aberta: true },
  { id: 'suspensas', titulo: 'Suspensas', aberta: false },
  { id: 'concluidas', titulo: 'Concluídas', aberta: false },
  { id: 'canceladas', titulo: 'Canceladas', aberta: false },
  // Virada do ano (07/12/2026): encerradas, só consulta
  { id: 'nao_continuadas', titulo: 'Não continuadas', aberta: false },
  { id: 'levadas', titulo: 'Levadas para o ano seguinte', aberta: false },
];

const numeroStatus = (status: string) => Number(status.match(/^(\d)/)?.[1] ?? 0);

/** Suspensas/concluídas/canceladas vão pelo status; as demais, sem prioridade, ficam em "Não classificadas". */
export function secaoDe(f: Ficha): Secao {
  const n = numeroStatus(f.status);
  if (n === 7) return 'nao_continuadas';
  if (n === 8) return 'levadas';
  if (n === 4) return 'concluidas';
  if (n === 6) return 'canceladas';
  if (n === 5) return 'suspensas';
  if (!f.prioridade) return 'nao_classificadas';
  return n === 0 ? 'nao_iniciadas' : 'em_andamento';
}

/**
 * Prioridade e ordem só aparecem para quem ainda vai ser processada (09/12/2026): não classificadas, não iniciadas e
 * em andamento. Nas demais seções o valor fica guardado (volta se a demanda voltar a andar), mas não aparece.
 */
export function usaClassificacao(f: Ficha): boolean {
  const s = secaoDe(f);
  return s === 'nao_classificadas' || s === 'nao_iniciadas' || s === 'em_andamento';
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
    numero_dfd: '',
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

/**
 * Virada do ano (09/12/2026): demandas de anos anteriores marcadas "Termina em AAAA" na virada, ainda em andamento
 * (Status 0, 1, 2, 3 ou 5). Aparecem também nas telas dos anos seguintes até serem concluídas ou canceladas; depois, só no ano delas.
 */
export function demandasQueTerminamNoAnoDeOrigem(contratacoes: Contratacao[], fichas: Ficha[], viradas: Virada[], ano: number): Demanda[] {
  const ids = new Set(viradas.filter((v) => v.tipo === 'demanda' && v.decisao === 'terminar' && v.feita_em && v.ano < ano).map((v) => v.id));
  if (!ids.size) return [];
  const porId = new Map(fichas.map((f) => [f.id, f]));
  return contratacoes
    .filter((c) => ids.has(c.id))
    .map((c) => ({ contratacao: c, ficha: porId.get(c.id) ?? fichaPadrao(c) }))
    .filter((d) => [0, 1, 2, 3, 5].includes(numeroStatus(d.ficha.status)));
}

/** O que as telas do ano mostram: as demandas do ano e as de anos anteriores que terminam com o número antigo. */
export function demandasDaTela(contratacoes: Contratacao[], fichas: Ficha[], viradas: Virada[], ano: number): Demanda[] {
  return [...demandasDoAno(contratacoes, fichas, ano), ...demandasQueTerminamNoAnoDeOrigem(contratacoes, fichas, viradas, ano)];
}

/* ---------------- Ordem de processamento: numerada DENTRO DE CADA SEÇÃO (decidido 26/11/2026) ----------------
   "Não classificadas" não tem ordem. Nas demais, 1..N na seção, e a prioridade nunca "desce" ao longo da
   sequência (uma Baixa nunca fica entre Altas). */

/** Para comparar níveis: não classificada (0) conta como depois da Baixíssima. */
const nivel = (p: Prioridade) => p || 6;

/** A seção que tem numeração (todas menos "Não classificadas"). */
const temOrdem = (s: Secao) => s !== 'nao_classificadas' && s !== 'nao_continuadas' && s !== 'levadas';

/** Demandas de uma seção, na ordem atual (sem número / empate: prioridade e número da contratação). */
function sequencia(demandas: Demanda[], secao: Secao): Demanda[] {
  return demandas
    .filter((d) => secaoDe(d.ficha) === secao)
    .sort(
      (a, b) =>
        (a.ficha.ordem || Infinity) - (b.ficha.ordem || Infinity) ||
        nivel(a.ficha.prioridade) - nivel(b.ficha.prioridade) ||
        numeroPgc(a.contratacao.pgc) - numeroPgc(b.contratacao.pgc),
    );
}

/** Posição de entrada no FIM do nível `prioridade` (depois da última de prioridade igual ou maior). */
function fimDoNivel(seq: Demanda[], prioridade: Prioridade): number {
  let pos = 0;
  seq.forEach((d, i) => {
    if (nivel(d.ficha.prioridade) <= nivel(prioridade)) pos = i + 1;
  });
  return pos;
}

/** Numera 1..N e junta as fichas que mudaram (ordem, prioridade ou qualquer outro campo do alvo). */
function coletar(seqs: Demanda[][], alvo: Ficha, originais: Map<string, Ficha>): Ficha[] {
  const saida = new Map<string, Ficha>();
  for (const seq of seqs) {
    seq.forEach((d, i) => {
      const f = d.ficha.id === alvo.id ? alvo : d.ficha;
      saida.set(f.id, { ...f, ordem: i + 1 });
    });
  }
  if (!saida.has(alvo.id)) saida.set(alvo.id, { ...alvo, ordem: 0 });
  return [...saida.values()].filter((f) => {
    const o = originais.get(f.id);
    return f.id === alvo.id ? !o || !o.criado_em || JSON.stringify(o) !== JSON.stringify(f) : !o || o.ordem !== f.ordem;
  });
}

/**
 * Aplica mudanças na ficha de uma demanda (prioridade, status ou outros campos). Se ela mudar de seção
 * ou de prioridade, vai para o FIM do seu nível na seção nova e a seção antiga fecha o buraco.
 * Devolve as fichas que mudaram (vazio se nada mudou).
 */
export function reposicionar(demandas: Demanda[], id: string, mudancas: Partial<Ficha>): Ficha[] {
  const alvo = demandas.find((d) => d.ficha.id === id);
  if (!alvo) return [];
  const originais = new Map(demandas.map((d) => [d.ficha.id, d.ficha]));
  const antiga = alvo.ficha;
  const ficha: Ficha = { ...antiga, ...mudancas };
  const secaoAntiga = secaoDe(antiga);
  const secaoNova = secaoDe(ficha);
  const mudouLugar = secaoAntiga !== secaoNova || antiga.prioridade !== ficha.prioridade;
  if (!mudouLugar) return JSON.stringify(antiga) === JSON.stringify(ficha) && antiga.criado_em ? [] : [ficha];

  const seqAntiga = temOrdem(secaoAntiga) ? sequencia(demandas, secaoAntiga).filter((d) => d.ficha.id !== id) : [];
  const seqNova =
    secaoNova === secaoAntiga ? seqAntiga : temOrdem(secaoNova) ? sequencia(demandas, secaoNova).filter((d) => d.ficha.id !== id) : [];
  if (temOrdem(secaoNova)) seqNova.splice(fimDoNivel(seqNova, ficha.prioridade), 0, { ...alvo, ficha });
  return coletar(seqNova === seqAntiga ? [seqNova] : [seqAntiga, seqNova], ficha, originais);
}

/** Muda só a prioridade (atalho de reposicionar). */
export function classificar(demandas: Demanda[], id: string, prioridade: Prioridade): Ficha[] {
  return reposicionar(demandas, id, { prioridade });
}

export interface Movimento {
  alteradas: Ficha[];
  /** Nova prioridade, se a posição escolhida fica no meio de outro nível (o app avisa antes). */
  prioridadeNova: Prioridade | null;
}

/**
 * Leva uma demanda para a posição `novaOrdem` DENTRO DA SUA SEÇÃO (1 = primeira); as outras se ajustam.
 * Se ela cair no meio de outro nível, a prioridade muda para manter a sequência coerente.
 */
export function moverPara(demandas: Demanda[], id: string, novaOrdem: number): Movimento {
  const alvo = demandas.find((d) => d.ficha.id === id);
  const secao = alvo && secaoDe(alvo.ficha);
  if (!alvo || !secao || !temOrdem(secao)) return { alteradas: [], prioridadeNova: null };
  const originais = new Map(demandas.map((d) => [d.ficha.id, d.ficha]));
  const seq = sequencia(demandas, secao).filter((d) => d.ficha.id !== id);
  const pos = Math.min(Math.max(1, Math.round(novaOrdem) || 1), seq.length + 1) - 1;
  const antes = seq[pos - 1]?.ficha.prioridade;
  const depois = seq[pos]?.ficha.prioridade;
  let p: Prioridade = alvo.ficha.prioridade;
  // Não classificadas (só existem nas seções por status: suspensas, concluídas, canceladas) não mudam de nível
  if (p) {
    if (antes && antes > p) p = antes;
    else if (depois && depois < p) p = depois;
  }
  const ficha: Ficha = { ...alvo.ficha, prioridade: p };
  seq.splice(pos, 0, { ...alvo, ficha });
  return { alteradas: coletar([seq], ficha, originais), prioridadeNova: p !== alvo.ficha.prioridade ? p : null };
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

/** Número de processo do SEI da Unilab: 23282.XXXXXX/AAAA-XX (ex.: 23282.000001/2026-11). */
export const PROCESSO_SEI = /^23282\.\d{6}\/\d{4}-\d{2}$/;
export const processoSeiValido = (t: string) => PROCESSO_SEI.test(t.trim());

/**
 * Botão "Iniciar Abertura" da ficha (09/12/2026): demanda em Não iniciadas (Status 0) e com o Processo de contratação
 * digitado (mesmo antes de salvar). Quem pode: Coordenação, substituto em exercício e Administrador (editaTudo).
 */
export const mostraIniciarAbertura = (original: Ficha, form: Ficha, coordena: boolean) =>
  coordena && original.status.startsWith('0') && form.status.startsWith('0') && !!form.processo_contratacao.trim();
