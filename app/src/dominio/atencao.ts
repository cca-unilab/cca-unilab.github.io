// Pontos de atenção (ESPECIFICACAO.md, 5.8, "Tela Pontos de atenção"). Funções puras, com testes (atencao.test.ts).
// Nada é guardado para esta tela: tudo é calculado dos registros de Prazos, Linha de produção, Demandas e PNCP.
import type { Area, Usuario } from './acesso';
import { editaTudo } from './acesso';
import type { AtoPrazo, Contratacao, Ficha, HistoricoLinha, LinhaProducao, Prazo } from './tipos';
import { demandasDoAno, type Demanda } from './fichas';
import { congelada } from './virada';
import { anosDisponiveis, numeroPgc } from './contratacoes';
import { acimaDoLimite, definicao, descreverSituacao, montarListaPrazos, rotuloPrazo, type AcimaDoLimite, type LinhaPrazo } from './prazos';
import { ETAPAS, statusDiverge } from './linha';
import { montarAcompanhamento } from './acompanhamento';

export type TipoAlerta = 'prazo' | 'limite' | 'divergencia' | 'cadastro' | 'parada';

export const SECOES_ATENCAO: { id: TipoAlerta; titulo: string }[] = [
  { id: 'prazo', titulo: 'Prazos atrasados' },
  { id: 'limite', titulo: 'Acima do limite de 4 processos' },
  { id: 'divergencia', titulo: 'Divergências PNCP × ficha' },
  { id: 'cadastro', titulo: 'Cadastro incompleto' },
  { id: 'parada', titulo: 'Planejamento parado' },
];

/** Para onde vai o toque: o painel da tela de origem do alerta. */
export type DestinoAlerta = 'prazos' | 'linha' | 'demanda';

export interface Alerta {
  id: string;
  tipo: TipoAlerta;
  /** Ausente no alerta do limite de 4 (é de uma pessoa, não de uma demanda). */
  demanda?: Demanda;
  /** O motivo, em uma linha ("ETP + mapa de riscos: Atrasado 4 dias úteis"). */
  motivo: string;
  /** Áreas que cuidam do alerta; vazio = só a Coordenação. */
  areas: Area[];
  destino: DestinoAlerta;
  /** Só no limite de 4: a pessoa e as demandas dela em planejamento. */
  limite?: AcimaDoLimite & { demandas: Demanda[] };
}

const numeroStatus = (f: Ficha) => Number(f.status.match(/^(\d)/)?.[1] ?? 0);
const DILIC_SAD: Area[] = ['DILIC', 'SAD'];

/** Área do prazo pelo ato; nos "outros atos" (§ 10), a área da etapa em que o processo está (sem etapa: CCA). */
export function areasDoPrazo(ato: AtoPrazo, linha?: LinhaProducao): Area[] {
  switch (ato) {
    case 'abertura':
      return ['CCA'];
    case 'etp':
    case 'tr':
    case 'complementares':
    case 'irp':
    case 'irp_adesao':
    case 'instrucao':
      return ['DAPC'];
    case 'minuta_edital':
    case 'orientacao':
      return DILIC_SAD;
    case 'minuta_contrato':
    case 'minuta_ata':
      return ['DCCA'];
    case 'ajustes':
      return ETAPAS[5].areas;
    default:
      return linha && ETAPAS[linha.etapa].areas.length ? ETAPAS[linha.etapa].areas : ['CCA'];
  }
}

const ordemDemanda = (a: Demanda, b: Demanda) => a.contratacao.ano - b.contratacao.ano || numeroPgc(a.contratacao.pgc) - numeroPgc(b.contratacao.pgc);

/**
 * Todos os alertas, de todos os anos.
 * - Prazos atrasados: sem justificativa (prorrogado não atrasa); sem os 90 dias; sem suspensas (como na tela Prazos).
 * - Limite de 4: titular em mais de 4 demandas com Status 1 (a regra da tela Prazos).
 * - Divergências: retirada do plano no PNCP com processo andando (Status 1 a 3); Status da ficha diferente do da etapa.
 * - Cadastro incompleto: sem prioridade (fora concluídas e canceladas); Status 1 a 3 sem titular ou sem etapa.
 * - Parada: 60 dias ou mais sem documento novo, com a DAPC (a regra do Acompanhamento da DAPC).
 */
export function montarPontosAtencao(
  contratacoes: Contratacao[],
  fichas: Ficha[],
  linhas: LinhaProducao[],
  prazos: Prazo[],
  historico: HistoricoLinha[],
  hoje: string,
  feriados: ReadonlySet<string>,
): Record<TipoAlerta, Alerta[]> {
  const r: Record<TipoAlerta, Alerta[]> = { prazo: [], limite: [], divergencia: [], cadastro: [], parada: [] };
  const linhaUm = new Map<string, LinhaProducao>();
  for (const l of linhas) if (l.linha === 1) linhaUm.set(l.contratacao, l);
  const todas: Demanda[] = [];

  for (const ano of anosDisponiveis(contratacoes)) {
    // Encerradas na virada do ano (Status 7 ou 8) são só consulta: sem alertas
    const demandas = demandasDoAno(contratacoes, fichas, ano).filter((d) => !congelada(d.ficha));
    todas.push(...demandas);

    const atrasados: LinhaPrazo[] = montarListaPrazos(demandas, prazos, hoje, feriados).atrasados.filter((x) => !x.situacao.justificado);
    for (const x of atrasados) {
      r.prazo.push({
        id: `prazo:${x.prazo.id}`,
        tipo: 'prazo',
        demanda: x.demanda,
        motivo: `${rotuloPrazo(x.prazo)} (${definicao(x.prazo.ato).etapa}): ${descreverSituacao(x.situacao)}`,
        areas: areasDoPrazo(x.prazo.ato, linhaUm.get(x.demanda.contratacao.id)),
        destino: 'prazos',
      });
    }

    for (const d of demandas) {
      const n = numeroStatus(d.ficha);
      const id = d.contratacao.id;
      const linha = linhaUm.get(id);
      if (n >= 1 && n <= 3 && d.contratacao.situacao_pncp === 'retirada') {
        r.divergencia.push({ id: `retirada:${id}`, tipo: 'divergencia', demanda: d, motivo: 'Retirada do plano no PNCP, mas o processo está andando', areas: [], destino: 'demanda' });
      }
      if (linha && statusDiverge(linha, d.ficha)) {
        r.divergencia.push({
          id: `status:${id}`,
          tipo: 'divergencia',
          demanda: d,
          motivo: `Status da ficha "${d.ficha.status}", mas a etapa (${ETAPAS[linha.etapa].rotulo}) é de "${ETAPAS[linha.etapa].status}"`,
          areas: [],
          destino: 'linha',
        });
      }
      if (n === 4 || n === 6) continue;
      const faltam: string[] = [];
      if (!d.ficha.prioridade) faltam.push('prioridade');
      if (n >= 1 && n <= 3 && !d.ficha.integrante_titular.trim()) faltam.push('titular');
      if (n >= 1 && n <= 3 && !linha) faltam.push('etapa na Linha de produção');
      if (faltam.length) r.cadastro.push({ id: `cadastro:${id}`, tipo: 'cadastro', demanda: d, motivo: `Sem ${faltam.join(', sem ')}`, areas: [], destino: faltam.length === 1 && !linha && n >= 1 ? 'linha' : 'demanda' });
    }

    const acomp = montarAcompanhamento(demandas, linhas, historico, hoje);
    for (const x of [...acomp.planejamento, ...acomp.ajustes]) {
      if (!x.parada) continue;
      r.parada.push({
        id: `parada:${x.demanda.contratacao.id}`,
        tipo: 'parada',
        demanda: x.demanda,
        motivo: `${x.parada} dias sem documento novo${x.ultimo ? ` (último: ${x.ultimo.rotulo})` : ''}`,
        areas: ['DAPC'],
        destino: 'linha',
      });
    }
  }

  const porPgc = new Map(todas.map((d) => [d.contratacao.pgc, d]));
  for (const a of acimaDoLimite(contratacoes, fichas)) {
    const demandas = a.pgcs.map((p) => porPgc.get(p)).filter((d): d is Demanda => !!d);
    r.limite.push({ id: `limite:${a.servidor}`, tipo: 'limite', motivo: `${a.servidor}: ${a.pgcs.length} processos em planejamento ao mesmo tempo`, areas: [], destino: 'demanda', limite: { ...a, demandas } });
  }

  const porDemanda = (a: Alerta, b: Alerta) => (a.demanda && b.demanda ? ordemDemanda(a.demanda, b.demanda) : 0);
  for (const s of SECOES_ATENCAO) if (s.id !== 'limite') r[s.id].sort(porDemanda);
  return r;
}

/** O alerta é da área da pessoa? A Coordenação (e Administrador e substituto) cuida de todos. */
export function ehDaMinhaArea(a: Alerta, u: Usuario | null): boolean {
  if (!u) return false;
  if (editaTudo(u)) return true;
  return a.areas.some((x) => u.areas.includes(x));
}

/** Quantos alertas são da área da pessoa (o número ao lado do item no menu). */
export function contarDaMinhaArea(todos: Record<TipoAlerta, Alerta[]>, u: Usuario | null): number {
  return SECOES_ATENCAO.reduce((n, s) => n + todos[s.id].filter((a) => ehDaMinhaArea(a, u)).length, 0);
}
