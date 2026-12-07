// Agenda da equipe (F11, 03/12/2026): férias, recessos, ausências e aniversários. Regras puras (com testes).
// Os dados vêm da ação "agenda" do servidor (backend/agenda_nucleo.js), já filtrados pelo que a pessoa pode ver.
import type { Area } from './acesso';
import { deDataISO, diferencaDias, somarDias } from './datas';

export type TipoAusencia = 'ferias' | 'recesso' | 'ausencia';

export const TIPOS_AUSENCIA: { valor: TipoAusencia; rotulo: string }[] = [
  { valor: 'ferias', rotulo: 'Férias' },
  { valor: 'recesso', rotulo: 'Recesso' },
  { valor: 'ausencia', rotulo: 'Ausência' },
];
export const rotuloTipo = (t: TipoAusencia) => TIPOS_AUSENCIA.find((x) => x.valor === t)?.rotulo ?? t;

export interface PessoaAgenda {
  id: string;
  nome: string;
  areas: Area[];
  /** 'MM-DD' ('' = sem data de nascimento no cadastro). */
  aniversario: string;
}

export interface Ausencia {
  id: string;
  pessoa: string;
  tipo: TipoAusencia;
  inicio: string;
  fim: string;
  observacao: string;
  registrado_por?: string;
  atualizado_em?: string;
}

export interface VisaoAgenda {
  hoje: string;
  /** Coordenação, substituto, Administrador e Chefe de Divisão: veem a equipe (os outros, só a si). */
  ve_equipe: boolean;
  /** F13: visão do "Ver como…" (só leitura). */
  somente_leitura?: boolean;
  coordena: boolean;
  pessoas: PessoaAgenda[];
  ausencias: Ausencia[];
}

export const cobreODia = (a: Ausencia, dia: string) => a.inicio <= dia && dia <= a.fim;

/** Registros que cobrem o dia, por pessoa (ordem: tipo e nome). */
export function ausenciasDoDia(v: VisaoAgenda, dia: string): Ausencia[] {
  const nome = nomes(v);
  return v.ausencias.filter((a) => cobreODia(a, dia)).sort((a, b) => a.tipo.localeCompare(b.tipo) || (nome.get(a.pessoa) ?? '').localeCompare(nome.get(b.pessoa) ?? ''));
}

/** Pessoas ausentes no dia (cada uma uma vez, com o registro que termina por último). */
export function ausentesNoDia(v: VisaoAgenda, dia: string): { pessoa: PessoaAgenda; ausencia: Ausencia }[] {
  const porPessoa = new Map<string, Ausencia>();
  for (const a of v.ausencias) {
    if (!cobreODia(a, dia)) continue;
    const atual = porPessoa.get(a.pessoa);
    if (!atual || a.fim > atual.fim) porPessoa.set(a.pessoa, a);
  }
  return v.pessoas.filter((p) => porPessoa.has(p.id)).map((p) => ({ pessoa: p, ausencia: porPessoa.get(p.id)! }));
}

/** Dia de volta ao trabalho: o dia seguinte ao fim, pulando sábado e domingo (feriados não entram). */
export function diaDaVolta(fim: string): string {
  let d = somarDias(fim, 1);
  while ([0, 6].includes(deDataISO(d).getDay())) d = somarDias(d, 1);
  return d;
}

/** Aniversariantes do dia ('AAAA-MM-DD'). 29/02 comemora em 28/02 nos anos que não são bissextos. */
export function aniversariantesDoDia(pessoas: PessoaAgenda[], dia: string): PessoaAgenda[] {
  const md = dia.slice(5);
  const ano = Number(dia.slice(0, 4));
  const bissexto = (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
  return pessoas.filter((p) => p.aniversario && (p.aniversario === md || (!bissexto && p.aniversario === '02-29' && md === '02-28')));
}

/** Aniversários dos próximos `dias` dias, depois de hoje (para "Próximos: …"). */
export function proximosAniversarios(pessoas: PessoaAgenda[], hoje: string, dias = 7): { pessoa: PessoaAgenda; dia: string }[] {
  const lista: { pessoa: PessoaAgenda; dia: string }[] = [];
  for (let i = 1; i <= dias; i++) {
    const dia = somarDias(hoje, i);
    for (const p of aniversariantesDoDia(pessoas, dia)) lista.push({ pessoa: p, dia });
  }
  return lista;
}

/** Resumo do topo: membros da equipe, em atividade e ausentes hoje. */
export function resumoDaEquipe(v: VisaoAgenda, dia: string): { membros: number; emAtividade: number; ausentes: number } {
  const ausentes = ausentesNoDia(v, dia).length;
  return { membros: v.pessoas.length, emAtividade: v.pessoas.length - ausentes, ausentes };
}

export function nomes(v: VisaoAgenda): Map<string, string> {
  return new Map(v.pessoas.map((p) => [p.id, p.nome]));
}

/** Registros da pessoa que ainda não acabaram (cartão "Minhas férias e ausências"). */
export function registrosAtuaisDe(v: VisaoAgenda, pessoa: string, hoje: string): Ausencia[] {
  return v.ausencias.filter((a) => a.pessoa === pessoa && a.fim >= hoje).sort((a, b) => a.inicio.localeCompare(b.inicio));
}

/** Confere antes de enviar (o servidor confere de novo). '' = ok. */
export function problemaDaAusencia(a: Pick<Ausencia, 'pessoa' | 'tipo' | 'inicio' | 'fim' | 'observacao'>): string {
  if (!a.pessoa) return 'Escolha a pessoa.';
  if (!a.inicio) return 'Informe a data de início.';
  if (!a.fim) return 'Informe a data de fim.';
  if (a.fim < a.inicio) return 'O fim não pode ser antes do início.';
  if (diferencaDias(a.inicio, a.fim) >= 366) return 'O período passa de um ano. Divida em mais de um registro.';
  if (a.observacao.length > 300) return 'Observação longa demais (máximo de 300 caracteres).';
  return '';
}

const fmtCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });

/** "03/12" ou "03/12 a 12/12". */
export function periodoCurto(a: Pick<Ausencia, 'inicio' | 'fim'>): string {
  const i = fmtCurta.format(deDataISO(a.inicio));
  return a.inicio === a.fim ? i : `${i} a ${fmtCurta.format(deDataISO(a.fim))}`;
}

/** "12-05" → "05/12". */
export const aniversarioCurto = (md: string) => (md ? `${md.slice(3)}/${md.slice(0, 2)}` : '');
