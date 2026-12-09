// DAPC > Relatórios (ESPECIFICACAO.md, seção 5.4, "Tela Relatórios da DAPC"): o Relatório Mensal de Acompanhamento, que veio do
// sistema antigo (SISTEMA PCA/pagina_dapc_relatorios.js). Funções puras, com testes (relatoriosDapc.test.ts).
// Os números saem dos MESMOS registros da Linha de produção (itens com a data do documento, abertura e observações do
// histórico, titular da ficha): nada é lançado só para o relatório. O formato dos dados é o do sistema antigo, para os
// relatórios congelados lá poderem ser lidos aqui.
import type { Contratacao, DadosDapc, Ficha, HistoricoLinha, LinhaProducao, MarcacaoItem } from './tipos';
import { fichaPadrao, type Demanda } from './fichas';
import { CONCLUIDA } from './linha';
import { DIAS_PARADA } from './acompanhamento';

/** Artefatos acompanhados, na ordem em que são feitos (chave do item da Linha de produção). */
export const ARTEFATOS_DAPC = [
  { chave: 'etp', rotulo: 'ETP' },
  { chave: 'pesquisa', rotulo: 'Pesquisa de preços' },
  { chave: 'tr', rotulo: 'TR minuta' },
  { chave: 'tr_final', rotulo: 'TR final' },
] as const;

export interface Indicador {
  atual: number | null;
  anterior: number | null;
}

export interface IndicadoresDapc {
  processosEmAcompanhamento: Indicador;
  processosConcluidosNoMes: Indicador;
  processosNovosRecebidos: Indicador;
  tempoMedioConcluidos: Indicador;
}

export interface ProcessoRelatorio {
  idDemanda: string;
  pgc: string;
  processoSei: string;
  sinteseObjeto: string;
  objeto: string;
  unidade: string;
  /** Dias desde a abertura do processo (até o fim do mês, ou até o TR final se o planejamento se encerrou no mês). */
  tempoProcessual: number | null;
  /** Síntese do estado: a última observação até o fim do mês (pode ser corrigida antes e depois de congelar). */
  sintese: string;
  responsavel: string;
}

export interface PontoAtencao {
  tipo: 'automatico' | 'manual';
  texto: string;
}

export interface DadosRelatorioDapc {
  indicadoresGerais: IndicadoresDapc;
  statusPorArtefato: { artefato: string; emElaboracao: number; concluido: number }[];
  pontosAtencao: PontoAtencao[];
  listaProcessos: ProcessoRelatorio[];
  distribuicaoPorServidor: { servidor: string; emAndamento: number; iniciados: number; concluidos: number }[];
}

export interface AvisoRelatorio {
  tipo: 'sem-sei' | 'sem-abertura';
  texto: string;
}

export interface EntradaRelatorio {
  contratacoes: Contratacao[];
  fichas: Ficha[];
  linhas: LinhaProducao[];
  historico: HistoricoLinha[];
  /** Registros do histórico retirados pela Coordenação (não contam). */
  retirados: ReadonlySet<string>;
  dapc: DadosDapc[];
}

/* ---------------- Meses ---------------- */

const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export const mesValido = (mes: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(mes);

/** Primeiro e último dia do mês (AAAA-MM-DD). */
export function limitesDoMes(mes: string): { inicio: string; fim: string } {
  const [a, m] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(ultimo).padStart(2, '0')}` };
}

export function mesAnterior(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
}

/** "dezembro de 2026". */
export function rotuloMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return `${NOMES_MES[m - 1]} de ${a}`;
}

/** Os meses que se podem escolher: o atual e os 12 anteriores, do mais recente ao mais antigo, mais os já congelados. */
export function mesesParaEscolher(hoje: string, congelados: string[]): string[] {
  const r: string[] = [];
  let mes = hoje.slice(0, 7);
  for (let i = 0; i < 13; i++) {
    r.push(mes);
    mes = mesAnterior(mes);
  }
  return [...new Set([...r, ...congelados])].sort().reverse();
}

/** O mês que a tela abre: o anterior ao de hoje (o mês corrente ainda não terminou). */
export const mesInicial = (hoje: string) => mesAnterior(hoje.slice(0, 7));

/* ---------------- Cálculo ---------------- */

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
const dataDoItem = (m: MarcacaoItem) => m.incluido_em || m.em;
const numStatus = (f: Ficha) => Number(f.status.charAt(0));
/** Tipos do histórico que mudam a etapa (etapa_para = a etapa depois do fato). */
const MUDAM_ETAPA = new Set(['inicio', 'reinicio', 'conclusao', 'volta', 'pulo', 'correcao_etapa']);

interface Info {
  d: Demanda;
  l: LinhaProducao;
  /** Abertura do processo: a do histórico; sem ela, o 1º documento registrado. */
  abertura: string;
  aberturaRegistrada: boolean;
  /** Data do documento de cada item feito. */
  datas: Record<string, string>;
  /** Itens marcados "não se aplica" (data da marcação). */
  na: Record<string, string>;
  /** Data do TR final ('' = planejamento não encerrado). */
  encerrado: string;
  cancelada: boolean;
  /** Fora do acompanhamento hoje: Status 0, 5 (suspensa), 7 e 8 (virada do ano), ou concluída sem TR final (processo antigo). */
  fora: boolean;
  sinteseObjeto: string;
  sei: string;
  /** Etapas pelo histórico: [dia, etapa], em ordem. */
  etapas: [string, number][];
  observacoes: { dia: string; data: string; texto: string }[];
}

function montarInfos(e: EntradaRelatorio): Info[] {
  const fichaDe = new Map(e.fichas.map((f) => [f.id, f]));
  const sintese = new Map(e.dapc.map((x) => [x.id, x.sintese]));
  const contratacao = new Map(e.contratacoes.map((c) => [c.id, c]));
  const hist = new Map<string, HistoricoLinha[]>();
  for (const h of e.historico) {
    if (e.retirados.has(h.id)) continue;
    hist.set(h.contratacao, [...(hist.get(h.contratacao) ?? []), h]);
  }
  const r: Info[] = [];
  for (const l of e.linhas) {
    if (l.linha !== 1) continue; // a 2ª linha (5.10) é do mesmo processo
    const c = contratacao.get(l.contratacao);
    if (!c) continue;
    const ficha = fichaDe.get(c.id) ?? fichaPadrao(c);
    const st = numStatus(ficha);
    const datas: Record<string, string> = {};
    const na: Record<string, string> = {};
    for (const [chave, m] of Object.entries(l.itens)) {
      if (!m) continue;
      if (m.situacao === 'feito' && chave !== 'modalidade' && dataDoItem(m)) datas[chave] = dataDoItem(m);
      if (m.situacao === 'na') na[chave] = m.em;
    }
    const doHist = (hist.get(c.id) ?? []).slice().sort((a, b) => a.dia.localeCompare(b.dia) || a.data.localeCompare(b.data));
    const aberturaHist = doHist.find((h) => h.tipo === 'abertura' && h.dia)?.dia ?? '';
    const primeiroDoc = Object.values(datas).sort()[0] ?? '';
    const encerrado = datas.tr_final ?? '';
    r.push({
      d: { contratacao: c, ficha },
      l,
      abertura: aberturaHist || primeiroDoc,
      aberturaRegistrada: !!aberturaHist,
      datas,
      na,
      encerrado,
      cancelada: st === 6,
      fora: [0, 5, 7, 8].includes(st) || (!encerrado && (st === 4 || l.etapa === CONCLUIDA)),
      sinteseObjeto: sintese.get(c.id) ?? '',
      sei: ficha.processo_contratacao.trim() || ficha.processo_origem.trim(),
      etapas: doHist.filter((h) => MUDAM_ETAPA.has(h.tipo) && h.dia).map((h) => [h.dia, h.etapa_para]),
      observacoes: doHist.filter((h) => h.tipo === 'anotacao').map((h) => ({ dia: h.dia, data: h.data, texto: h.motivo })),
    });
  }
  return r;
}

/** Planejamento em andamento no fim do dia `fim`: já aberto e sem TR final até lá. */
const ativa = (i: Info, fim: string) => !i.cancelada && !i.fora && !!i.abertura && i.abertura <= fim && (!i.encerrado || i.encerrado > fim);
const concluidaNo = (i: Info, inicio: string, fim: string) => !i.cancelada && !!i.encerrado && i.encerrado >= inicio && i.encerrado <= fim;

/** Etapa em que o processo estava no dia (pelo histórico; sem registro até lá, a etapa atual). */
export function etapaNoDia(etapas: [string, number][], dia: string, atual: number): number {
  let r = 0;
  for (const [d, e] of etapas) if (d <= dia) r = e;
  return r || atual;
}

/** Com a DAPC: Abertura, Planejamento ou Ajustes finais (as mesmas seções do Acompanhamento). */
const comDapc = (etapa: number) => etapa === 1 || etapa === 2 || etapa === 5;

const rotuloDemanda = (i: Info) => `${i.d.contratacao.pgc ? `PGC ${i.d.contratacao.pgc} — ` : ''}${i.sinteseObjeto || i.d.contratacao.objeto}`;

function media(numeros: number[]): number | null {
  return numeros.length ? Math.round(numeros.reduce((a, b) => a + b, 0) / numeros.length) : null;
}

/** Indicadores gerais de um mês (sem a comparação). */
function indicadores(infos: Info[], mes: string): Record<keyof IndicadoresDapc, number | null> {
  const { inicio, fim } = limitesDoMes(mes);
  const concluidas = infos.filter((i) => concluidaNo(i, inicio, fim));
  const tempos = concluidas.filter((i) => i.abertura && i.abertura <= i.encerrado).map((i) => diasEntre(i.abertura, i.encerrado));
  return {
    processosEmAcompanhamento: infos.filter((i) => ativa(i, fim)).length + concluidas.length,
    processosConcluidosNoMes: concluidas.length,
    processosNovosRecebidos: infos.filter((i) => !i.cancelada && i.datas.portaria >= inicio && i.datas.portaria <= fim).length,
    tempoMedioConcluidos: media(tempos),
  };
}

/**
 * Calcula o relatório do mês (nada é gravado). `anterior` = os indicadores do mês anterior: os do relatório congelado, se
 * houver; senão, os calculados agora (null = sem comparação).
 */
export function gerarRelatorioDapc(e: EntradaRelatorio, mes: string, anterior?: IndicadoresDapc | Record<keyof IndicadoresDapc, number | null> | null): { dados: DadosRelatorioDapc; avisos: AvisoRelatorio[] } {
  const infos = montarInfos(e);
  const { inicio, fim } = limitesDoMes(mes);
  const ativas = infos.filter((i) => ativa(i, fim));
  const concluidas = infos.filter((i) => concluidaNo(i, inicio, fim));

  const atual = indicadores(infos, mes);
  const valorAnterior = (chave: keyof IndicadoresDapc): number | null => {
    if (!anterior) return null;
    const v = anterior[chave];
    return v && typeof v === 'object' ? v.atual : (v ?? null);
  };
  const ind = (chave: keyof IndicadoresDapc): Indicador => ({ atual: atual[chave], anterior: valorAnterior(chave) });

  // Situação por artefato: "concluído" = documento do mês; "em elaboração" = o próximo depois do último feito (só processos em andamento)
  const statusPorArtefato = ARTEFATOS_DAPC.map((a) => ({ artefato: a.rotulo, emElaboracao: 0, concluido: 0 }));
  for (const i of infos) {
    if (i.cancelada) continue;
    let ultimo = -1;
    ARTEFATOS_DAPC.forEach((a, idx) => {
      const data = i.datas[a.chave];
      if (data && data >= inicio && data <= fim) statusPorArtefato[idx].concluido++;
      if ((data && data <= fim) || (i.na[a.chave] && i.na[a.chave] <= fim)) ultimo = idx;
    });
    if (ativa(i, fim) && ultimo + 1 < ARTEFATOS_DAPC.length) statusPorArtefato[ultimo + 1].emElaboracao++;
  }

  // Pontos de atenção: com a DAPC e sem documento novo há 60 dias ou mais (a mesma regra do Acompanhamento; observação não conta)
  const pontosAtencao: PontoAtencao[] = [];
  for (const i of ativas) {
    if (!comDapc(etapaNoDia(i.etapas, fim, i.l.etapa))) continue;
    const ultimo = Object.values(i.datas).filter((d) => d <= fim).sort().pop() || i.abertura;
    const dias = diasEntre(ultimo, fim);
    if (dias >= DIAS_PARADA) {
      pontosAtencao.push({ tipo: 'automatico', texto: `Processo ${i.sei || '(sem nº SEI)'} (${i.sinteseObjeto || i.d.contratacao.objeto}) — parado há ${dias} dias sem documento novo.` });
    }
  }

  // Processos acompanhados: em andamento no fim do mês e os que encerraram o planejamento no mês
  const universo = [...ativas, ...concluidas.filter((i) => !ativas.includes(i))];
  const listaProcessos: ProcessoRelatorio[] = universo
    .map((i) => {
      const ate = i.encerrado && i.encerrado <= fim ? i.encerrado : fim;
      const obs = i.observacoes.filter((o) => o.dia <= fim).sort((a, b) => a.dia.localeCompare(b.dia) || a.data.localeCompare(b.data)).pop();
      return {
        idDemanda: i.d.contratacao.id,
        pgc: i.d.contratacao.pgc,
        processoSei: i.sei,
        sinteseObjeto: i.sinteseObjeto,
        objeto: i.d.contratacao.objeto,
        unidade: i.d.ficha.ud,
        tempoProcessual: i.abertura && i.abertura <= ate ? diasEntre(i.abertura, ate) : null,
        sintese: obs?.texto ?? '',
        responsavel: i.d.ficha.integrante_titular,
      };
    })
    .sort((a, b) => (b.tempoProcessual ?? -1) - (a.tempoProcessual ?? -1) || a.pgc.localeCompare(b.pgc, 'pt-BR', { numeric: true }));

  // Distribuição por titular
  const porServidor = new Map<string, { emAndamento: number; iniciados: number; concluidos: number }>();
  const de = (nome: string) => {
    if (!porServidor.has(nome)) porServidor.set(nome, { emAndamento: 0, iniciados: 0, concluidos: 0 });
    return porServidor.get(nome)!;
  };
  for (const i of infos) {
    const nome = i.d.ficha.integrante_titular.trim();
    if (!nome || i.cancelada) continue;
    if (ativa(i, fim)) de(nome).emAndamento++;
    if (i.abertura >= inicio && i.abertura <= fim) de(nome).iniciados++;
    if (concluidaNo(i, inicio, fim)) de(nome).concluidos++;
  }
  const distribuicaoPorServidor = [...porServidor.entries()]
    .map(([servidor, n]) => ({ servidor, ...n }))
    .sort((a, b) => b.emAndamento - a.emAndamento || a.servidor.localeCompare(b.servidor, 'pt-BR'));

  const avisos: AvisoRelatorio[] = [];
  for (const i of universo) {
    if (!i.sei) avisos.push({ tipo: 'sem-sei', texto: rotuloDemanda(i) });
    if (!i.aberturaRegistrada) avisos.push({ tipo: 'sem-abertura', texto: rotuloDemanda(i) });
  }

  return {
    dados: {
      indicadoresGerais: {
        processosEmAcompanhamento: ind('processosEmAcompanhamento'),
        processosConcluidosNoMes: ind('processosConcluidosNoMes'),
        processosNovosRecebidos: ind('processosNovosRecebidos'),
        tempoMedioConcluidos: ind('tempoMedioConcluidos'),
      },
      statusPorArtefato,
      pontosAtencao,
      listaProcessos,
      distribuicaoPorServidor,
    },
    avisos,
  };
}

/** Só os números do mês (para comparar com o seguinte quando o mês não foi congelado). */
export function indicadoresDoMes(e: EntradaRelatorio, mes: string) {
  return indicadores(montarInfos(e), mes);
}

/** Variação em % entre o mês e o anterior (null = sem comparação). */
export function variacao(i: Indicador | undefined): number | null {
  if (!i || i.atual === null || i.atual === undefined || !i.anterior) return null;
  return ((i.atual - i.anterior) / i.anterior) * 100;
}

/** Até onde a tela deixa escrever (a célula da planilha aceita uns 50 mil caracteres por relatório). */
export const MAX_TEXTO_RELATORIO = 1000;
