// Linha de produção (ESPECIFICACAO.md, seção 5). Funções puras, com testes (sync/linha.test.ts).
// A tela usa isto para MOSTRAR; quem confere e grava é o servidor (backend/linha_nucleo.js). Um teste garante que as
// definições (etapas, caminhos e listas) são iguais.
import type { Area, Usuario } from './acesso';
import { editaTudo } from './acesso';
import type { Cadastro, Caminho, Contratacao, Ficha, HistoricoLinha, LinhaProducao, MarcacaoItem, NumeroEtapa, Prazo } from './tipos';
import { demandasDoAno, type Demanda } from './fichas';
import { congelada } from './virada';
import { anosDisponiveis, dataBR, numeroPgc } from './contratacoes';
import { contarDiasUteis, situacaoDoPrazo, type SituacaoPrazo } from './prazos';

export interface DefinicaoEtapa {
  rotulo: string;
  areas: Area[];
  status: string;
}

const DILIC_SAD: Area[] = ['DILIC', 'SAD'];
export const CONCLUIDA = 9;

export const ETAPAS: Record<NumeroEtapa, DefinicaoEtapa> = {
  1: { rotulo: 'Abertura', areas: ['CCA'], status: '1 - Em planejamento' },
  2: { rotulo: 'Planejamento', areas: ['DAPC'], status: '1 - Em planejamento' },
  3: { rotulo: 'Preparação', areas: ['DILIC', 'SAD', 'DCCA'], status: '2 - Preparação' },
  4: { rotulo: 'Análise Jurídica', areas: ['CCA'], status: '2 - Preparação' },
  5: { rotulo: 'Ajustes finais', areas: ['CCA', 'DAPC', 'DCCA'], status: '2 - Preparação' },
  6: { rotulo: 'Seleção do fornecedor', areas: DILIC_SAD, status: '3 - Seleção de fornecedor' },
  7: { rotulo: 'Empenho', areas: ['DCCA'], status: '3 - Seleção de fornecedor' },
  8: { rotulo: 'Formalização', areas: ['DCCA'], status: '3 - Seleção de fornecedor' },
  9: { rotulo: 'Concluída', areas: [], status: '4 - Concluído' },
};

export const COLUNAS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export interface DefinicaoCaminho {
  rotulo: string;
  etapas: number[];
  disputa: boolean;
}

export const CAMINHOS: Record<Caminho, DefinicaoCaminho> = {
  a_definir: { rotulo: 'A definir', etapas: [1, 2], disputa: false },
  licitacao: { rotulo: 'Licitação com contrato', etapas: [1, 2, 3, 4, 5, 6, 7, 8], disputa: true },
  srp: { rotulo: 'Registro de preços', etapas: [1, 2, 3, 4, 5, 6, 8], disputa: true },
  dispensa_eletronica: { rotulo: 'Dispensa eletrônica por valor', etapas: [1, 2, 3, 6, 7, 8], disputa: true },
  direta: { rotulo: 'Contratação direta sem disputa, com contrato', etapas: [1, 2, 3, 4, 5, 6, 7, 8], disputa: false },
  empenho: { rotulo: 'Só com empenho', etapas: [1, 2, 6, 7, 8], disputa: false },
};
/** Os caminhos que se escolhem (sem o "A definir"). */
export const LISTA_CAMINHOS: Caminho[] = (Object.keys(CAMINHOS) as Caminho[]).filter((c) => c !== 'a_definir');

export interface ItemEtapa {
  chave: string;
  rotulo: string;
  areas: Area[];
  /** Não aceita "não se aplica". */
  essencial: boolean;
  /** Não faz falta para concluir a etapa. */
  opcional?: boolean;
  /** "Não se aplica" sem motivo obrigatório (Análise dispensada). */
  dispensavel?: boolean;
  /** Outras áreas que podem marcar, sem serem as responsáveis. */
  tambem?: Area[];
}

const FECHO: Record<Caminho, string> = {
  a_definir: '',
  licitacao: 'Contrato assinado',
  direta: 'Contrato assinado',
  srp: 'Ata assinada',
  empenho: 'Extrato do empenho publicado',
  dispensa_eletronica: 'Contrato assinado ou, só com empenho, extrato publicado',
};

const item = (chave: string, rotulo: string, areas: Area[], essencial = false, extras: Partial<ItemEtapa> = {}): ItemEtapa => ({ chave, rotulo, areas, essencial, ...extras });
/** Encerra o planejamento em qualquer caminho: sem Ajustes finais, é do Planejamento. */
const TR_FINAL = item('tr_final', 'TR final (sem marcações)', ['DAPC'], true);

/** A lista do obrigatório de uma etapa, conforme o caminho (coluna "Sai quando" de 5.1). */
export function itensDaEtapa(caminho: Caminho, etapa: number): ItemEtapa[] {
  const { disputa, etapas } = CAMINHOS[caminho];
  switch (etapa) {
    case 1:
      return [
        item('dfd', 'DFD', ['CCA'], false, { opcional: true, tambem: ['DAPC'] }),
        item('portaria', 'Portaria da equipe de planejamento publicada', ['CCA'], true, { tambem: ['DAPC'] }),
      ];
    case 2:
      return [
        item('etp', 'ETP', ['DAPC']),
        item('modalidade', 'Modalidade definida', ['CCA', 'DAPC'], true),
        item('mapa', 'Mapa de riscos', ['DAPC']),
        item('pesquisa', 'Pesquisa de preços', ['DAPC']),
        item('dotacao', 'Dotação orçamentária', ['DAPC']),
        item('tr', 'TR minuta (com as marcações da AGU)', ['DAPC']),
        item('analise', 'Análise da instrução', ['DAPC'], false, { dispensavel: true }),
        ...(etapas.includes(5) || caminho === 'a_definir' ? [] : [TR_FINAL]),
        item('lista', 'Lista de verificação', ['DAPC']),
        item('autoriza_etp_tr', 'Autorização do ETP/TR', ['DAPC']),
        item('autoriza_contratacao', 'Autorização da contratação (PROADI ou Reitoria)', ['DAPC']),
        // Registro de preços não tem dotação orçamentária (29/11/2026)
      ].filter((i) => i.chave !== 'dotacao' || caminho !== 'srp');
    case 3:
      // No registro de preços, a chave minuta_contrato é a minuta da ATA; a do contrato é opcional (02/12/2026)
      return [
        ...(disputa ? [item('minuta_edital', 'Minuta do edital ou aviso', DILIC_SAD)] : []),
        item('minuta_contrato', caminho === 'srp' ? 'Minuta da ata' : 'Minuta do contrato', ['DCCA']),
        ...(caminho === 'srp' ? [item('contrato_srp', 'Minuta do contrato', ['DCCA'], false, { opcional: true })] : []),
      ];
    case 4:
      return [item('parecer', 'Parecer da AGU ou Atestado de Conformidade', ['CCA'], true)];
    case 5:
      return [
        item('manifestacao', 'Manifestação da CCA sobre os ajustes', ['CCA']),
        TR_FINAL,
        item('minutas_revistas', 'Minutas revistas', ['DCCA']),
      ];
    case 6:
      return disputa
        ? [
            item('publicado', 'Edital ou aviso publicado', DILIC_SAD),
            item('sessao', 'Sessão realizada', DILIC_SAD),
            item('homologacao', 'Homologação com item vencedor', DILIC_SAD, true),
            item('valor', 'Valor homologado lançado na ficha', DILIC_SAD),
          ]
        : [item('publicacao', 'Autorização publicada no PNCP', DILIC_SAD, true)];
    case 7:
      return [item('nota', 'Nota de empenho emitida', ['DCCA'], true)];
    case 8:
      return [item('fecho', FECHO[caminho], ['DCCA'], true)];
    default:
      return [];
  }
}

/** Nome do item pela chave (para o histórico, qualquer que seja o caminho). */
export function rotuloItem(chave: string, caminho: Caminho): string {
  for (const c of [caminho, ...LISTA_CAMINHOS]) {
    for (const e of COLUNAS) {
      const achado = itensDaEtapa(c, e).find((i) => i.chave === chave);
      if (achado) return achado.rotulo;
    }
  }
  return chave;
}

/** Igual ao mínimo do servidor. */
export const MIN_MOTIVO = 10;
/** Por quantos dias úteis o cartão mostra "chegou em…". */
export const DIAS_CHEGOU = 3;

export const rotuloAreas = (areas: Area[]) => areas.map((a) => (a === 'SAD' && areas.includes('DILIC') ? '' : a === 'DILIC' ? 'DILIC/SAD' : a)).filter(Boolean).join(' + ');

/** Etapa seguinte no caminho (a Concluída, depois da última). */
export const proximaEtapa = (caminho: Caminho, etapa: number): NumeroEtapa => (CAMINHOS[caminho].etapas.find((e) => e > etapa) ?? CONCLUIDA) as NumeroEtapa;

/** Para onde o processo vai se o caminho for trocado. */
export const etapaNoCaminho = (caminho: Caminho, etapa: NumeroEtapa): NumeroEtapa => (CAMINHOS[caminho].etapas.includes(etapa) ? etapa : proximaEtapa(caminho, etapa));

/* ---------------- Situação de um processo ---------------- */

/** Marcação de um item. Com o caminho já definido, "Modalidade definida" vale como feito. */
export function marcaDoItem(l: LinhaProducao, chave: string): MarcacaoItem | null {
  return l.itens[chave] ?? (chave === 'modalidade' && l.caminho !== 'a_definir' ? { situacao: 'feito', em: '', por: '', motivo: '' } : null);
}

/** Caminhos possíveis de uma modalidade (igual ao servidor); com um só, vem junto. */
export function caminhosDaModalidade(modalidade: string): Caminho[] {
  const c = caminhoSugerido(modalidade);
  if (!c) return LISTA_CAMINHOS;
  return c === 'direta' ? ['direta', 'empenho'] : [c];
}

/** Caminhos de uma modalidade: os da tela Cadastros ou, se ela não estiver lá, pelo texto (igual ao servidor). */
export function caminhosCadastrados(cadastros: Cadastro[], modalidade: string): Caminho[] {
  const c = cadastros.find((x) => x.tipo === 'modalidade' && x.nome === modalidade);
  const validos = c ? c.caminhos.filter((k) => LISTA_CAMINHOS.includes(k)) : [];
  return validos.length ? validos : caminhosDaModalidade(modalidade);
}

/** Caminho que a tela já traz escolhido: o único da modalidade cadastrada ou o sugerido pelo texto. */
export function caminhoInicial(cadastros: Cadastro[], modalidade: string): Caminho | '' {
  const possiveis = caminhosCadastrados(cadastros, modalidade);
  if (!modalidade) return '';
  const sugerido = caminhoSugerido(modalidade);
  return possiveis.length === 1 ? possiveis[0] : sugerido && possiveis.includes(sugerido) ? sugerido : '';
}

export interface ItemMarcado extends ItemEtapa {
  marca: MarcacaoItem | null;
}

export const itensDaLinha = (l: LinhaProducao, etapa: number = l.etapa): ItemMarcado[] =>
  itensDaEtapa(l.caminho, etapa).map((i) => ({ ...i, marca: marcaDoItem(l, i.chave) }));

/** O que falta na etapa (sem os opcionais). */
export const itensQueFaltam = (l: LinhaProducao): ItemMarcado[] => itensDaLinha(l).filter((i) => !i.marca && !i.opcional);

/** Nome da marcação: "Análise realizada" ou "Análise dispensada"; nos demais, "feito" ou "não se aplica". */
export const rotuloMarca = (chave: string, situacao: 'feito' | 'na') =>
  chave === 'analise' ? (situacao === 'feito' ? 'Análise realizada' : 'Análise dispensada') : situacao === 'feito' ? 'feito' : 'não se aplica';

/** A pessoa pode marcar o item (a área dele, uma de "tambem" ou a Coordenação). */
export const podeMarcar = (u: Usuario | null, i: ItemEtapa) => atua(u, [...i.areas, ...(i.tambem ?? [])]);

/** Áreas que ainda têm item a marcar na etapa atual (a modalidade só conta depois do ETP, ou se for o que resta). */
export function areasQueFaltam(l: LinhaProducao): Area[] {
  const faltam = itensQueFaltam(l);
  const agora = faltam.filter((i) => i.chave !== 'modalidade' || l.itens.etp);
  return [...new Set((agora.length ? agora : faltam).flatMap((i) => i.areas))];
}

/** Texto que o servidor grava no histórico da conclusão automática (F05; igual a MOTIVO_AUTOMATICA em linha_nucleo.js). */
export const MOTIVO_AUTOMATICA = 'Concluída automaticamente: todos os itens atendidos';

/** Só falta definir o caminho (modalidade) para o Planejamento concluir sozinho. */
export const soFaltaCaminho = (l: LinhaProducao) =>
  l.caminho === 'a_definir' && l.etapa === 2 && itensDaLinha(l).every((i) => i.opcional || i.chave === 'modalidade' || (i.marca && (!i.essencial || i.marca.situacao === 'feito')));

export const prontaParaConcluir = (l: LinhaProducao) =>
  l.etapa !== CONCLUIDA &&
  !(l.caminho === 'a_definir' && l.etapa >= 2) &&
  itensDaLinha(l).every((i) => i.opcional || (i.marca && (!i.essencial || i.marca.situacao === 'feito'))) &&
  itensDaLinha(l).some((i) => !i.opcional && i.marca?.situacao === 'feito');

/**
 * Data sugerida ao concluir a etapa: a do último documento obrigatório (inclusão no SEI ou, sem documento, o dia em que o
 * item foi marcado). "Não se aplica" e a definição da modalidade não contam. Nunca antes da entrada na etapa nem futura.
 */
export function dataDeConclusao(l: LinhaProducao, hoje: string): string {
  const datas = itensDaLinha(l)
    .filter((i) => i.marca?.situacao === 'feito' && i.chave !== 'modalidade' && !i.opcional)
    .map((i) => i.marca!.incluido_em || i.marca!.em)
    .filter(Boolean)
    .sort();
  const ultima = datas.at(-1) ?? hoje;
  const naoAntes = ultima < l.desde ? l.desde : ultima;
  return naoAntes > hoje ? hoje : naoAntes;
}

/** A pessoa é de uma das áreas, ou coordena (o servidor confere de novo). */
export const atua = (u: Usuario | null, areas: Area[]) => !!u && (editaTudo(u) || areas.some((a) => u.areas.includes(a)));

const numeroStatus = (f: Ficha) => Number(f.status.match(/^(\d)/)?.[1] ?? 0);

/** O Status da ficha não é o da etapa (ex.: depois de uma cópia do PCA). Só Status 1 a 4; só a linha 1. */
export function statusDiverge(l: LinhaProducao, f: Ficha): boolean {
  const n = numeroStatus(f);
  return l.linha === 1 && n >= 1 && n <= 4 && f.status !== ETAPAS[l.etapa].status;
}

/** Status que a Coordenação pode escolher em Demandas, com a demanda já na linha de produção. */
export function statusEscolhiveis(l: LinhaProducao | undefined, atual: string, todos: readonly string[]): readonly string[] {
  if (!l) return todos;
  // Do 0 só se volta pela Linha de produção (Iniciar Abertura)
  const daEtapa = atual.startsWith('0') ? '' : ETAPAS[l.etapa].status;
  return todos.filter((s) => s === atual || s === daEtapa || /^[056]/.test(s));
}

/** Caminho sugerido pela modalidade (a Coordenação confirma). */
export function caminhoSugerido(modalidade: string): Caminho | '' {
  const m = modalidade.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/srp|registro de preco/.test(m)) return 'srp';
  if (/pregao|concorrencia|^pe\b/.test(m)) return 'licitacao';
  if (/dispensa/.test(m)) return /valor/.test(m) ? 'dispensa_eletronica' : 'direta';
  if (/inexigibilidade/.test(m)) return 'direta';
  return '';
}

/** Dias corridos na etapa. */
export const diasNaEtapa = (l: LinhaProducao, hoje: string) => Math.max(0, Math.round((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${l.desde}T00:00:00Z`)) / 86_400_000));

export const acabouDeChegar = (l: LinhaProducao, hoje: string, feriados: ReadonlySet<string>) => contarDiasUteis(l.desde, hoje, feriados) <= DIAS_CHEGOU;

/** Prazo em aberto mais urgente da demanda (sem os 90 dias) e quantos outros há. */
export function prazoMaisUrgente(prazos: Prazo[], l: Pick<LinhaProducao, 'contratacao' | 'linha'>, hoje: string, feriados: ReadonlySet<string>): { prazo: Prazo; situacao: SituacaoPrazo; outros: number } | null {
  const abertos = prazos
    .filter((p) => p.contratacao === l.contratacao && p.linha === l.linha && p.situacao === 'ativo' && !p.entregue_em && p.ato !== 'instrucao')
    .map((prazo) => ({ prazo, situacao: situacaoDoPrazo(prazo, hoje, feriados) }))
    .sort((a, b) => a.situacao.limite.localeCompare(b.situacao.limite));
  return abertos.length ? { ...abertos[0], outros: abertos.length - 1 } : null;
}

/* ---------------- Quadro ---------------- */

export interface Cartao {
  demanda: Demanda;
  linha: LinhaProducao;
}

export interface Quadro {
  /** Status 1 a 3, ainda sem etapa. */
  sem_etapa: Demanda[];
  colunas: Record<number, Cartao[]>;
  sem_processo: Demanda[];
  suspensas: (Demanda & { linha?: LinhaProducao })[];
  concluidas: (Demanda & { linha?: LinhaProducao })[];
  /** Encerradas na virada do ano (Status 7 ou 8): só consulta, fora das colunas. */
  encerradas: (Demanda & { linha?: LinhaProducao })[];
  divergentes: Cartao[];
}

/** Canceladas não aparecem; com Status 1 a 4, quem manda na coluna é a etapa. */
export function montarQuadro(demandas: Demanda[], linhas: LinhaProducao[]): Quadro {
  const q: Quadro = { sem_etapa: [], colunas: Object.fromEntries(COLUNAS.map((e) => [e, []])), sem_processo: [], suspensas: [], concluidas: [], encerradas: [], divergentes: [] };
  const porDemanda = new Map<string, LinhaProducao[]>();
  for (const l of linhas) porDemanda.set(l.contratacao, [...(porDemanda.get(l.contratacao) ?? []), l]);
  for (const d of demandas) {
    const n = numeroStatus(d.ficha);
    const suas = (porDemanda.get(d.contratacao.id) ?? []).sort((a, b) => a.linha - b.linha);
    if (n === 6) continue;
    else if (n === 7 || n === 8) q.encerradas.push({ ...d, linha: suas[0] });
    else if (n === 0) q.sem_processo.push(d);
    else if (n === 5) q.suspensas.push({ ...d, linha: suas[0] });
    else if (!suas.length) (n === 4 ? q.concluidas : q.sem_etapa).push(d);
    else {
      for (const linha of suas) {
        const cartao = { demanda: d, linha };
        if (linha.etapa === CONCLUIDA) q.concluidas.push({ ...d, linha });
        else q.colunas[linha.etapa].push(cartao);
        if (statusDiverge(linha, d.ficha)) q.divergentes.push(cartao);
      }
    }
  }
  const porNumero = (a: Demanda, b: Demanda) => a.contratacao.ano - b.contratacao.ano || numeroPgc(a.contratacao.pgc) - numeroPgc(b.contratacao.pgc);
  for (const e of COLUNAS) q.colunas[e].sort((a, b) => a.linha.desde.localeCompare(b.linha.desde) || porNumero(a.demanda, b.demanda));
  for (const l of [q.sem_etapa, q.sem_processo, q.suspensas, q.concluidas, q.encerradas]) l.sort(porNumero);
  return q;
}

/* ---------------- Tela Início: "com a minha área" ---------------- */

export interface MinhaMesa {
  /** Na etapa, com item da minha área a marcar (ou pronto para concluir). */
  comigo: Cartao[];
  /** Na etapa da minha área, mas o que falta é de outra. */
  aguardando: Cartao[];
  /** A próxima etapa do caminho é da minha área. */
  a_caminho: Cartao[];
  /** Só para a Coordenação. */
  sem_etapa: number;
}

/** Todos os anos. Quem coordena vê também o que é da CCA. Com mais de uma área, soma todas. */
export function minhaMesa(contratacoes: Contratacao[], fichas: Ficha[], linhas: LinhaProducao[], u: Usuario | null): MinhaMesa {
  const areas = new Set<Area>(u?.areas ?? []);
  if (editaTudo(u)) areas.add('CCA');
  const minha = (lista: Area[]) => lista.some((a) => areas.has(a));
  const areasDaEtapa = (l: LinhaProducao, etapa: number) => itensDaEtapa(l.caminho, etapa).flatMap((i) => i.areas);
  const r: MinhaMesa = { comigo: [], aguardando: [], a_caminho: [], sem_etapa: 0 };
  for (const ano of anosDisponiveis(contratacoes)) {
    const q = montarQuadro(demandasDoAno(contratacoes, fichas, ano).filter((d) => !congelada(d.ficha)), linhas);
    if (editaTudo(u)) r.sem_etapa += q.sem_etapa.length;
    for (const e of COLUNAS) {
      for (const c of q.colunas[e]) {
        const faltam = areasQueFaltam(c.linha);
        if (minha(areasDaEtapa(c.linha, e))) (minha(faltam) || !faltam.length ? r.comigo : r.aguardando).push(c);
        else if (minha(areasDaEtapa(c.linha, proximaEtapa(c.linha.caminho, e)))) r.a_caminho.push(c);
      }
    }
  }
  const recentes = (a: Cartao, b: Cartao) => b.linha.desde.localeCompare(a.linha.desde);
  r.comigo.sort(recentes);
  r.aguardando.sort(recentes);
  r.a_caminho.sort(recentes);
  return r;
}

/* ---------------- Histórico ---------------- */

const nomeEtapa = (n: number) => ETAPAS[n as NumeroEtapa]?.rotulo ?? '—';
/** Data do fato: a informada ou, nos registros sem ela, o dia em que foi registrado. */
export const dataDoFato = (h: HistoricoLinha) => h.dia || h.data.slice(0, 10);

/** Do fato mais recente para o mais antigo; no mesmo dia, o último registrado primeiro. */
export const ordenarHistorico = (lista: HistoricoLinha[]) => [...lista].sort((a, b) => dataDoFato(b).localeCompare(dataDoFato(a)) || b.data.localeCompare(a.data));

const nomeCaminho = (c: string) => CAMINHOS[c as Caminho]?.rotulo ?? c;

export function descreverHistoricoLinha(h: HistoricoLinha, caminho: Caminho): string {
  switch (h.tipo) {
    case 'abertura':
      return `Processo ${h.para ? `${h.para} ` : ''}aberto no SEI`;
    case 'anotacao':
      return 'Observação';
    case 'inicio':
      return `Entrou na linha em ${nomeEtapa(h.etapa_para)} (caminho: ${nomeCaminho(h.para)})`;
    case 'reinicio':
      return `Recomeçou em ${nomeEtapa(h.etapa_para)} (estava em ${nomeEtapa(h.etapa_de)})`;
    case 'conclusao':
      return `${nomeEtapa(h.etapa_de)} concluída${h.motivo === MOTIVO_AUTOMATICA ? ' automaticamente' : ''} → ${nomeEtapa(h.etapa_para)}`;
    case 'desfazer':
      return `Conclusão automática desfeita: voltou para ${nomeEtapa(h.etapa_para)}`;
    case 'volta':
      return `Voltou de ${nomeEtapa(h.etapa_de)} para ${nomeEtapa(h.etapa_para)}`;
    case 'pulo':
      return `${nomeEtapa(h.etapa_de)} pulada → ${nomeEtapa(h.etapa_para)}`;
    case 'caminho':
      return `Caminho: de ${nomeCaminho(h.de)} para ${nomeCaminho(h.para)}${h.etapa_de !== h.etapa_para ? ` (foi para ${nomeEtapa(h.etapa_para)})` : ''}`;
    case 'limite':
      return h.para === 'sim' ? 'Aguardando limite orçamentário' : 'Deixou de aguardar limite orçamentário';
    case 'correcao_etapa':
      return `Etapa corrigida: de ${nomeEtapa(h.etapa_de)} para ${nomeEtapa(h.etapa_para)}`;
    case 'correcao_data':
      return `Entrada em ${nomeEtapa(h.etapa_para)} corrigida de ${dataBR(h.de)} para ${dataBR(h.para)}`;
    case 'status':
      return `Status acertado: de ${h.de} para ${h.para}`;
    case 'item':
      if (h.item === 'analise' && h.para) return rotuloMarca('analise', h.para as 'feito' | 'na');
      return `${rotuloItem(h.item, caminho)}: ${h.para ? rotuloMarca(h.item, h.para as 'feito' | 'na') : 'desmarcado'}`;
  }
}
