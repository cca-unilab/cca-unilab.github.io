// Prazos da Portaria Normativa 811/Reitoria/2026 (ESPECIFICACAO.md, seção 5.5). Funções puras, com testes.
// A tela usa isto para MOSTRAR; quem confere e grava é o servidor (backend/prazos_nucleo.js). Um teste garante que
// os dois calculam as mesmas datas (sync/prazos.test.ts).
import type { AtoPrazo, Contratacao, Feriado, Ficha, HistoricoPrazo, Prazo } from './tipos';
import type { Demanda } from './fichas';
import { demandasDoAno } from './fichas';
import { anosDisponiveis } from './contratacoes';

export interface DefinicaoAto {
  ato: AtoPrazo;
  etapa: string;
  rotulo: string;
  /** O que a data de início representa (rótulo do campo). */
  inicio: string;
  dias: number;
  /**
   * 'uteis' = depois do início · 'antes' = dias úteis antes da data · 'corridos' = dias corridos depois do início (só os
   * 90 dias da instrução são informativos) · 'livre' = a data-limite é informada ao iniciar (fica em prorrogado_para).
   */
  contagem: 'uteis' | 'antes' | 'corridos' | 'livre';
  /** Artigo da Portaria 811 ('' = ainda sem base). */
  base: string;
}

/** Na ordem da linha de produção. */
export const ATOS: DefinicaoAto[] = [
  { ato: 'abertura', etapa: 'Abertura', rotulo: 'Devolução do processo instruído', inicio: 'Unidade recebeu o ofício e o DFD em', dias: 3, contagem: 'uteis', base: 'art. 7º, § 2º' },
  { ato: 'instrucao', etapa: 'Instrução', rotulo: 'Instrução processual', inicio: 'Portaria da equipe em', dias: 90, contagem: 'corridos', base: 'art. 9º' },
  { ato: 'etp', etapa: 'Planejamento', rotulo: 'ETP + 1ª versão do mapa de riscos', inicio: 'Portaria da equipe em', dias: 15, contagem: 'uteis', base: 'art. 8º, § 1º' },
  { ato: 'tr', etapa: 'Planejamento', rotulo: 'TR + 2ª versão do mapa + pesquisa de preços', inicio: 'Início em', dias: 10, contagem: 'uteis', base: 'art. 8º, § 2º' },
  { ato: 'complementares', etapa: 'Planejamento', rotulo: 'Documentos complementares', inicio: 'Início em', dias: 5, contagem: 'uteis', base: 'art. 8º, § 4º' },
  { ato: 'irp', etapa: 'Planejamento', rotulo: 'Intenção de Registro de Preços (IRP)', inicio: 'Início em', dias: 15, contagem: 'uteis', base: 'art. 8º, § 5º' },
  // 17/12/2026, pedido da Coordenação: adesão a IRP de outro órgão e fase externa (sem base na portaria, por enquanto)
  { ato: 'irp_adesao', etapa: 'Planejamento', rotulo: 'Participação em IRP (órgão participante)', inicio: 'Data de registro', dias: 60, contagem: 'corridos', base: '' },
  { ato: 'minuta_edital', etapa: 'Preparação', rotulo: 'Minuta do edital', inicio: 'DILIC/SAD recebeu em', dias: 5, contagem: 'uteis', base: 'art. 8º, § 6º' },
  { ato: 'minuta_contrato', etapa: 'Preparação', rotulo: 'Minuta do contrato', inicio: 'DCCA recebeu em', dias: 5, contagem: 'uteis', base: 'art. 8º, § 7º' },
  { ato: 'minuta_ata', etapa: 'Preparação', rotulo: 'Minuta da ata', inicio: 'DCCA recebeu em', dias: 5, contagem: 'uteis', base: 'art. 8º, § 8º' },
  { ato: 'ajustes', etapa: 'Ajustes finais', rotulo: 'Ajustes decorrentes do parecer', inicio: 'Início em', dias: 5, contagem: 'uteis', base: 'art. 8º, § 9º' },
  { ato: 'orientacao', etapa: 'Seleção', rotulo: 'Orientação à equipe técnica antes do certame', inicio: 'Data do certame', dias: 3, contagem: 'antes', base: 'art. 15' },
  { ato: 'fase_externa', etapa: 'Seleção', rotulo: 'Fase externa', inicio: 'Início em', dias: 0, contagem: 'livre', base: '' },
  { ato: 'outro', etapa: 'Qualquer etapa', rotulo: 'Autorização, despacho ou manifestação', inicio: 'Início em', dias: 5, contagem: 'uteis', base: 'art. 8º, § 10' },
];

const POR_ATO = new Map(ATOS.map((a) => [a.ato, a]));
export const definicao = (ato: AtoPrazo): DefinicaoAto => POR_ATO.get(ato)!;

/** Nome do prazo na tela (no ato "outro", o que foi escrito). */
export const rotuloPrazo = (p: Pick<Prazo, 'ato' | 'descricao'>) => (p.ato === 'outro' && p.descricao ? p.descricao : definicao(p.ato).rotulo);

/** "15 dias úteis (art. 8º, § 1º)" · "60 dias corridos" · "Data-limite informada". */
export function descreverDuracao(a: DefinicaoAto): string {
  if (a.contagem === 'livre') return 'Data-limite informada';
  const dias = a.contagem === 'corridos' ? 'dias corridos' : a.contagem === 'antes' ? 'dias úteis antes' : 'dias úteis';
  return `${a.dias} ${dias}${a.base ? ` (${a.base})` : ''}`;
}

/** Data-limite livre (fase externa): informada ao iniciar, e não calculada. */
export const limiteLivre = (ato: AtoPrazo) => definicao(ato).contagem === 'livre';

/** Prazo seguinte na ordem, oferecido quando um é entregue (a Coordenação confirma ou não). */
export function proximoAto(ato: AtoPrazo): AtoPrazo | null {
  if (ato === 'etp') return 'tr';
  if (ato === 'tr') return 'complementares';
  return null;
}

/** Faltando até este número de dias úteis, o prazo está "vencendo". */
export const DIAS_VENCENDO = 3;
export const DILACAO_TR = 10;
export const LIMITE_PROCESSOS = 4;
/** Igual ao mínimo do servidor. */
export const MIN_JUSTIFICATIVA = 10;

/* ---------------- Calendário ---------------- */

const emUTC = (data: string) => new Date(`${data}T00:00:00Z`);
const deUTC = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Data completa e plausível (22/12/2026): o campo de data entrega "0002-12-22", "0020-12-22"… enquanto se digita o ano, e a conta
 * do vencimento não pode rodar com isso. Mesma regra de dataPrazoValida (backend/prazos_nucleo.js): AAAA-MM-DD, ano 2020 a 2100.
 */
export function dataCompleta(t: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const ano = Number(t.slice(0, 4));
  if (ano < 2020 || ano > 2100) return false;
  const d = emUTC(t);
  return !Number.isNaN(d.getTime()) && deUTC(d) === t;
}

export function somarDiasCorridos(data: string, n: number): string {
  const d = emUTC(data);
  d.setUTCDate(d.getUTCDate() + n);
  return deUTC(d);
}

/** Domingo de Páscoa (algoritmo de Meeus/Butcher). */
export function pascoa(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${String(ano).padStart(4, '0')}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
}

export interface DataFeriado {
  data: string;
  nome: string;
}

/** Feriados nacionais (calculados; ninguém precisa digitar). */
export function feriadosNacionais(ano: number): DataFeriado[] {
  const fixos: [string, string][] = [
    ['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência'],
    ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'], ['11-15', 'Proclamação da República'],
    ['11-20', 'Consciência Negra'], ['12-25', 'Natal'],
  ];
  return [
    ...fixos.map(([d, nome]) => ({ data: `${String(ano).padStart(4, '0')}-${d}`, nome })),
    { data: somarDiasCorridos(pascoa(ano), -2), nome: 'Sexta-feira Santa' },
  ].sort((a, b) => a.data.localeCompare(b.data));
}

/** Datas comuns que NÃO são feriado nacional: a Coordenação escolhe quais entram na lista. */
export function sugestoesFeriados(ano: number): DataFeriado[] {
  const p = pascoa(ano);
  return [
    { data: somarDiasCorridos(p, -48), nome: 'Carnaval (segunda)' },
    { data: somarDiasCorridos(p, -47), nome: 'Carnaval (terça)' },
    { data: somarDiasCorridos(p, -46), nome: 'Quarta-feira de Cinzas' },
    { data: `${ano}-03-19`, nome: 'São José (Ceará)' },
    { data: `${ano}-03-25`, nome: 'Data Magna do Ceará' },
    { data: somarDiasCorridos(p, 60), nome: 'Corpus Christi' },
    { data: `${ano}-10-28`, nome: 'Dia do Servidor Público' },
    { data: `${ano}-12-24`, nome: 'Véspera de Natal' },
    { data: `${ano}-12-31`, nome: 'Véspera de Ano-Novo' },
  ];
}

/** Feriados ativos da lista da CCA. */
export const datasDaLista = (feriados: Feriado[]): ReadonlySet<string> => new Set(feriados.filter((f) => f.situacao === 'ativo').map((f) => f.id));

const nacionaisDoAno = new Map<number, Set<string>>();
function ehNacional(data: string): boolean {
  const ano = Number(data.slice(0, 4));
  if (!nacionaisDoAno.has(ano)) nacionaisDoAno.set(ano, new Set(feriadosNacionais(ano).map((f) => f.data)));
  return nacionaisDoAno.get(ano)!.has(data);
}

export function ehDiaUtil(data: string, lista: ReadonlySet<string>): boolean {
  const semana = emUTC(data).getUTCDay();
  return semana !== 0 && semana !== 6 && !lista.has(data) && !ehNacional(data);
}

/** n dias úteis para a frente (n > 0) ou para trás (n < 0), sem contar o próprio dia (Lei 9.784, art. 66). */
export function somarDiasUteis(data: string, n: number, lista: ReadonlySet<string>): string {
  const passo = n < 0 ? -1 : 1;
  let d = data;
  for (let faltam = Math.abs(n); faltam > 0; ) {
    d = somarDiasCorridos(d, passo);
    if (ehDiaUtil(d, lista)) faltam--;
  }
  return d;
}

/** Dias úteis depois de "de", até "ate" (inclusive); 0 se "ate" não vier depois. */
export function contarDiasUteis(de: string, ate: string, lista: ReadonlySet<string>): number {
  let n = 0;
  for (let d = somarDiasCorridos(de, 1); d <= ate; d = somarDiasCorridos(d, 1)) if (ehDiaUtil(d, lista)) n++;
  return n;
}

/* ---------------- Situação de cada prazo ---------------- */

/** Data limite: a da última prorrogação ou a calculada (mesma conta de limiteDoPrazo, no servidor). */
export function limiteDoPrazo(p: Pick<Prazo, 'ato' | 'inicio' | 'prorrogado_para'>, lista: ReadonlySet<string>): string {
  if (p.prorrogado_para) return p.prorrogado_para;
  const a = definicao(p.ato);
  if (a.contagem === 'livre') return p.inicio; // sem data-limite gravada (não deveria acontecer)
  if (a.contagem === 'corridos') return somarDiasCorridos(p.inicio, a.dias);
  return somarDiasUteis(p.inicio, a.contagem === 'antes' ? -a.dias : a.dias, lista);
}

export type TipoSituacao = 'entregue' | 'entregue_atraso' | 'informativo' | 'atrasado' | 'vencendo' | 'no_prazo';

export interface SituacaoPrazo {
  tipo: TipoSituacao;
  limite: string;
  /** Dias úteis que faltam (ou de atraso); nos 90 dias, dias corridos que faltam (negativo = passou). */
  dias: number;
  /** Atrasado, mas com justificativa registrada: não conta como pendência. */
  justificado: boolean;
}

export function situacaoDoPrazo(p: Prazo, hoje: string, lista: ReadonlySet<string>): SituacaoPrazo {
  const limite = limiteDoPrazo(p, lista);
  if (p.ato === 'instrucao') {
    const dias = Math.round((emUTC(limite).getTime() - emUTC(hoje).getTime()) / 86_400_000);
    return { tipo: p.entregue_em ? 'entregue' : 'informativo', limite, dias, justificado: false };
  }
  if (p.entregue_em) return { tipo: p.entregue_em > limite ? 'entregue_atraso' : 'entregue', limite, dias: 0, justificado: false };
  if (hoje > limite) return { tipo: 'atrasado', limite, dias: contarDiasUteis(limite, hoje, lista), justificado: !!p.justificativa };
  const dias = contarDiasUteis(hoje, limite, lista);
  return { tipo: dias <= DIAS_VENCENDO ? 'vencendo' : 'no_prazo', limite, dias, justificado: false };
}

/** Texto curto da situação ("Faltam 2 dias úteis", "Vence hoje"…). */
export function descreverSituacao(s: SituacaoPrazo): string {
  const uteis = (n: number) => (n === 1 ? '1 dia útil' : `${n} dias úteis`);
  switch (s.tipo) {
    case 'entregue':
      return 'Entregue';
    case 'entregue_atraso':
      return 'Entregue com atraso';
    case 'informativo':
      return 'Informativo';
    case 'atrasado':
      return `Atrasado${s.dias ? ` ${uteis(s.dias)}` : ''}${s.justificado ? ' · justificado' : ''}`;
    default:
      return s.dias === 0 ? 'Vence hoje' : s.dias === 1 ? 'Falta 1 dia útil' : `Faltam ${uteis(s.dias)}`;
  }
}

/* ---------------- Lista da tela ---------------- */

const numeroStatus = (f: Ficha) => Number(f.status.match(/^(\d)/)?.[1] ?? 0);

export interface LinhaPrazo {
  demanda: Demanda;
  prazo: Prazo;
  situacao: SituacaoPrazo;
}

export interface ListaPrazos {
  atrasados: LinhaPrazo[];
  vencendo: LinhaPrazo[];
  no_prazo: LinhaPrazo[];
  /** Demandas com Status 5: sem alerta, com a data mantida. */
  suspensos: LinhaPrazo[];
  /** Status 1 a 3, sem nenhum prazo em aberto. */
  sem_prazo: Demanda[];
  /** Status 0, sem nenhum prazo em aberto. */
  sem_processo: Demanda[];
}

/** Só prazos em aberto, um por linha; concluídas e canceladas ficam fora; os 90 dias não entram (informativos). */
export function montarListaPrazos(demandas: Demanda[], prazos: Prazo[], hoje: string, lista: ReadonlySet<string>): ListaPrazos {
  const r: ListaPrazos = { atrasados: [], vencendo: [], no_prazo: [], suspensos: [], sem_prazo: [], sem_processo: [] };
  const abertos = new Map<string, Prazo[]>();
  for (const p of prazos) {
    if (p.situacao !== 'ativo' || p.entregue_em || p.ato === 'instrucao') continue;
    const atual = abertos.get(p.contratacao);
    if (atual) atual.push(p);
    else abertos.set(p.contratacao, [p]);
  }
  for (const demanda of demandas) {
    const n = numeroStatus(demanda.ficha);
    if (n === 4 || n === 6) continue;
    const daDemanda = abertos.get(demanda.contratacao.id) ?? [];
    if (!daDemanda.length && n === 0) r.sem_processo.push(demanda);
    if (!daDemanda.length && n >= 1 && n <= 3) r.sem_prazo.push(demanda);
    for (const prazo of daDemanda) {
      const situacao = situacaoDoPrazo(prazo, hoje, lista);
      const linha = { demanda, prazo, situacao };
      if (n === 5) r.suspensos.push(linha);
      else if (situacao.tipo === 'atrasado') r.atrasados.push(linha);
      else if (situacao.tipo === 'vencendo') r.vencendo.push(linha);
      else r.no_prazo.push(linha);
    }
  }
  for (const l of [r.atrasados, r.vencendo, r.no_prazo, r.suspensos]) l.sort((a, b) => a.situacao.limite.localeCompare(b.situacao.limite));
  return r;
}

/* ---------------- Limite de 4 processos (art. 10) ---------------- */

export interface AcimaDoLimite {
  servidor: string;
  pgcs: string[];
}

/** Titulares com mais de 4 demandas em planejamento (Status 1) ao mesmo tempo, somando todos os anos. */
export function acimaDoLimite(contratacoes: Contratacao[], fichas: Ficha[]): AcimaDoLimite[] {
  const porServidor = new Map<string, string[]>();
  for (const ano of anosDisponiveis(contratacoes)) {
    for (const { contratacao, ficha } of demandasDoAno(contratacoes, fichas, ano)) {
      const servidor = ficha.integrante_titular.trim();
      if (!servidor || numeroStatus(ficha) !== 1) continue;
      porServidor.set(servidor, [...(porServidor.get(servidor) ?? []), contratacao.pgc]);
    }
  }
  return [...porServidor]
    .filter(([, pgcs]) => pgcs.length > LIMITE_PROCESSOS)
    .map(([servidor, pgcs]) => ({ servidor, pgcs }))
    .sort((a, b) => b.pgcs.length - a.pgcs.length || a.servidor.localeCompare(b.servidor));
}

/* ---------------- Histórico ---------------- */

const dataBR = (d: string) => d.split('-').reverse().join('/');

/** "ETP + mapa: prorrogado de 24/11/2026 para 04/12/2026". */
export function descreverHistorico(h: HistoricoPrazo, descricao: string): string {
  const nome = rotuloPrazo({ ato: h.ato, descricao });
  switch (h.tipo) {
    case 'inicio':
      return `${nome}: início em ${dataBR(h.para)}`;
    case 'correcao_inicio':
      return `${nome}: início corrigido de ${dataBR(h.de)} para ${dataBR(h.para)}`;
    case 'entrega':
      return h.de ? `${nome}: entrega corrigida de ${dataBR(h.de)} para ${dataBR(h.para)}` : `${nome}: entregue em ${dataBR(h.para)}`;
    case 'reabertura':
      return `${nome}: entrega desfeita (estava ${dataBR(h.de)})`;
    case 'prorrogacao':
      return `${nome}: prorrogado de ${dataBR(h.de)} para ${dataBR(h.para)}`;
    case 'justificativa':
      return `${nome}: atraso justificado (vencia em ${dataBR(h.de)})`;
    case 'exclusao':
      return `${nome}: excluído`;
  }
}
