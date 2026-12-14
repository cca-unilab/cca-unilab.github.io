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

/* ---------------- Caminhos e itens: Cadastros → "Documentos e marcos" e "Caminhos" (11/12/2026) ----------------
 * Iguais a backend/linha_nucleo.js (um teste garante): os padrões são os 5 caminhos de 5.2; o que a Coordenação cadastra
 * (cadastros dos tipos item_linha e caminho_linha) vale por cima. aplicarCatalogo monta ITENS e CAMINHOS; a tela o chama
 * sempre que os cadastros mudam (useCatalogoLinha, em ui/App.tsx).
 */

export const AREAS_LINHA: Area[] = ['CCA', 'DAPC', 'DILIC', 'SAD', 'DCCA'];
export type NivelItem = 'essencial' | 'obrigatorio' | 'opcional';
export const NIVEIS: { id: NivelItem; rotulo: string; ajuda: string }[] = [
  { id: 'essencial', rotulo: 'Essencial', ajuda: 'não aceita “não se aplica”' },
  { id: 'obrigatorio', rotulo: 'Obrigatório', ajuda: 'feito ou “não se aplica”, com motivo' },
  { id: 'opcional', rotulo: 'Opcional', ajuda: 'não faz falta para concluir' },
];
/** Documentos que o SEI reconhece (REGRAS_PISTAS_SEI, em backend/sei_nucleo.js), na ordem do processo. */
export const PISTAS_LINHA = [
  'dfd', 'portaria', 'etp', 'mapa', 'pesquisa', 'dotacao', 'tr', 'lista', 'autoriza_etp_tr', 'autoriza_contratacao', 'minuta_edital',
  'minuta_ata', 'minuta_contrato', 'parecer', 'manifestacao', 'publicado', 'sessao', 'homologacao', 'publicacao', 'nota', 'extrato',
  'contrato', 'ata',
];

/** Um documento ou marco (aba "Documentos e marcos"). */
export interface DefinicaoItem {
  rotulo: string;
  areas: Area[];
  tambem: Area[];
  /** Documentos do SEI que o reconhecem ([] = o SEI não ajuda). */
  pistas: string[];
  /** Só documentos antes/depois do parecer. */
  quando: '' | 'antes' | 'depois';
  /** Só sugere; sem dúvida, o servidor preenche sozinho ao conferir no SEI. */
  duvida: boolean;
  semPrimeira?: boolean;
  dispensavel?: boolean;
  /** Usado por outras telas: renomeia-se, não se desativa. */
  sistema: boolean;
  ativo: boolean;
}

/** Item numa etapa de um caminho. rotulo e pistas: só neste caminho (ex.: "Minuta da ata" no registro de preços). */
export interface EntradaCaminho {
  chave: string;
  nivel: NivelItem;
  rotulo?: string;
  pistas?: string[];
}

export interface DefinicaoCaminho {
  rotulo: string;
  descricao: string;
  etapas: number[];
  itens: Record<number, EntradaCaminho[]>;
  ativo: boolean;
  /** Um dos 5 caminhos de 5.2. */
  sistema: boolean;
}

const itemPadrao = (rotulo: string, areas: Area[], pistas: string[], quando: DefinicaoItem['quando'], duvida: boolean, extras: Partial<DefinicaoItem> = {}): DefinicaoItem =>
  ({ rotulo, areas, tambem: [], pistas, quando, duvida, sistema: true, ativo: true, ...extras });

export const ITENS_PADRAO: Record<string, DefinicaoItem> = {
  dfd: itemPadrao('DFD', ['CCA'], ['dfd'], '', false, { tambem: ['DAPC'] }),
  portaria: itemPadrao('Portaria da equipe de planejamento publicada', ['CCA'], ['portaria'], '', true, { tambem: ['DAPC'] }),
  etp: itemPadrao('ETP', ['DAPC'], ['etp'], 'antes', false),
  modalidade: itemPadrao('Modalidade definida', ['CCA', 'DAPC'], [], '', false),
  mapa: itemPadrao('Mapa de riscos', ['DAPC'], ['mapa'], 'antes', false),
  pesquisa: itemPadrao('Pesquisa de preços', ['DAPC'], ['pesquisa'], 'antes', false),
  dotacao: itemPadrao('Dotação orçamentária', ['DAPC'], ['dotacao'], 'antes', false),
  tr: itemPadrao('TR minuta (com as marcações da AGU)', ['DAPC'], ['tr'], 'antes', false),
  analise: itemPadrao('Análise da instrução', ['DAPC'], [], '', false, { dispensavel: true }),
  tr_final: itemPadrao('TR final (sem marcações)', ['DAPC'], ['tr'], 'depois', true, { semPrimeira: true }),
  lista: itemPadrao('Lista de verificação', ['DAPC'], ['lista'], 'antes', true),
  autoriza_etp_tr: itemPadrao('Autorização do ETP/TR', ['DAPC'], ['autoriza_etp_tr'], 'antes', false),
  autoriza_contratacao: itemPadrao('Autorização da contratação (PROADI ou Reitoria)', ['DAPC'], ['autoriza_contratacao'], 'antes', true),
  minuta_edital: itemPadrao('Minuta do edital ou aviso', DILIC_SAD, ['minuta_edital'], 'antes', false),
  minuta_contrato: itemPadrao('Minuta do contrato', ['DCCA'], ['minuta_contrato'], 'antes', false),
  contrato_srp: itemPadrao('Minuta do contrato (registro de preços)', ['DCCA'], ['minuta_contrato'], 'antes', false),
  parecer: itemPadrao('Parecer da AGU ou Atestado de Conformidade', ['CCA'], ['parecer'], '', false),
  manifestacao: itemPadrao('Manifestação da CCA sobre os ajustes', ['CCA'], ['manifestacao'], 'depois', false),
  minutas_revistas: itemPadrao('Minutas revistas', ['DCCA'], ['minuta_contrato', 'minuta_ata'], 'depois', false),
  publicado: itemPadrao('Edital ou aviso publicado', DILIC_SAD, ['publicado'], '', true),
  sessao: itemPadrao('Sessão realizada', DILIC_SAD, ['sessao'], '', true),
  homologacao: itemPadrao('Homologação com item vencedor', DILIC_SAD, ['homologacao'], '', true),
  valor: itemPadrao('Valor homologado lançado na ficha', DILIC_SAD, [], '', false),
  publicacao: itemPadrao('Autorização publicada no PNCP', DILIC_SAD, ['publicacao'], '', true),
  nota: itemPadrao('Nota de empenho emitida', ['DCCA'], ['nota'], '', false),
  fecho: itemPadrao('Fecho: contrato, ata ou extrato', ['DCCA'], ['contrato'], '', true),
};

/** Os caminhos de 5.2 (iguais a caminhosPadraoLinha, no servidor). */
export function caminhosPadrao(): Record<string, { rotulo: string; etapas: Record<number, EntradaCaminho[]> }> {
  const e = (chave: string, nivel: NivelItem = 'obrigatorio', extras: Partial<EntradaCaminho> = {}): EntradaCaminho => ({ chave, nivel, ...extras });
  const planejamento = (semDotacao: boolean, comTrFinal: boolean) => [
    e('etp'), e('modalidade', 'essencial'), e('mapa'), e('pesquisa'), ...(semDotacao ? [] : [e('dotacao')]), e('tr'), e('analise'),
    ...(comTrFinal ? [e('tr_final', 'essencial')] : []), e('lista'), e('autoriza_etp_tr'), e('autoriza_contratacao'),
  ];
  const abertura = () => [e('dfd', 'opcional'), e('portaria', 'essencial')];
  const juridica = () => [e('parecer', 'essencial')];
  const ajustes = () => [e('manifestacao'), e('tr_final', 'essencial'), e('minutas_revistas')];
  const disputa = () => [e('publicado'), e('sessao'), e('homologacao', 'essencial'), e('valor')];
  const semDisputa = () => [e('publicacao', 'essencial')];
  const empenho = () => [e('nota', 'essencial')];
  const fecho = (rotulo: string, pistas?: string[]) => [e('fecho', 'essencial', pistas ? { rotulo, pistas } : { rotulo })];
  return {
    a_definir: { rotulo: 'A definir', etapas: { 1: abertura(), 2: planejamento(false, false) } },
    licitacao: {
      rotulo: 'Licitação com contrato',
      etapas: { 1: abertura(), 2: planejamento(false, false), 3: [e('minuta_edital'), e('minuta_contrato')], 4: juridica(), 5: ajustes(), 6: disputa(), 7: empenho(), 8: fecho('Contrato assinado') },
    },
    srp: {
      rotulo: 'Registro de preços',
      etapas: {
        1: abertura(), 2: planejamento(true, false),
        3: [e('minuta_edital'), e('minuta_contrato', 'obrigatorio', { rotulo: 'Minuta da ata', pistas: ['minuta_ata'] }), e('contrato_srp', 'opcional', { rotulo: 'Minuta do contrato' })],
        4: juridica(), 5: ajustes(), 6: disputa(), 8: fecho('Ata assinada', ['ata']),
      },
    },
    dispensa_eletronica: {
      rotulo: 'Dispensa eletrônica por valor',
      etapas: {
        1: abertura(), 2: planejamento(false, true), 3: [e('minuta_edital'), e('minuta_contrato')], 6: disputa(), 7: empenho(),
        8: fecho('Contrato assinado ou, só com empenho, extrato publicado', ['contrato', 'extrato']),
      },
    },
    direta: {
      rotulo: 'Contratação direta sem disputa, com contrato',
      etapas: { 1: abertura(), 2: planejamento(false, false), 3: [e('minuta_contrato')], 4: juridica(), 5: ajustes(), 6: semDisputa(), 7: empenho(), 8: fecho('Contrato assinado') },
    },
    empenho: {
      rotulo: 'Só com empenho',
      etapas: { 1: abertura(), 2: planejamento(false, true), 6: semDisputa(), 7: empenho(), 8: fecho('Extrato do empenho publicado', ['extrato']) },
    },
  };
}

/** Itens em uso (padrão + cadastrados). */
export const ITENS: Record<string, DefinicaoItem> = {};
/** Caminhos em uso (padrão + cadastrados). */
export const CAMINHOS: Record<Caminho, DefinicaoCaminho> = {};
/** Os caminhos que se escolhem: os ativos, sem o "A definir". */
export const LISTA_CAMINHOS: Caminho[] = [];

const soValidos = <T extends string>(v: unknown, validos: readonly T[]): T[] =>
  (Array.isArray(v) ? v : []).filter((x, i, l): x is T => validos.includes(x as T) && l.indexOf(x) === i);

function etapasLimpas(etapas: unknown): Record<number, EntradaCaminho[]> {
  const r: Record<number, EntradaCaminho[]> = {};
  if (!etapas || typeof etapas !== 'object') return r;
  for (const [k, lista] of Object.entries(etapas as Record<string, unknown>)) {
    const n = Number(k);
    if (!(n >= 1 && n <= 8 && Number.isInteger(n)) || !Array.isArray(lista)) continue;
    r[n] = lista
      .filter((x): x is EntradaCaminho => !!x && typeof x.chave === 'string' && NIVEIS.some((v) => v.id === x.nivel))
      .map((x) => ({ chave: x.chave, nivel: x.nivel, ...(x.rotulo ? { rotulo: String(x.rotulo) } : {}), ...(Array.isArray(x.pistas) && x.pistas.length ? { pistas: soValidos(x.pistas, PISTAS_LINHA) } : {}) }));
  }
  return r;
}

const trocarConteudo = <T>(alvo: Record<string, T>, novo: Record<string, T>) => {
  for (const k of Object.keys(alvo)) delete alvo[k];
  Object.assign(alvo, novo);
};

let assinaturaCatalogo = '';

/** Monta ITENS, CAMINHOS e LISTA_CAMINHOS (igual a aplicarCatalogoLinha, no servidor). Devolve true se mudou algo. */
export function aplicarCatalogo(cadastros: Cadastro[]): boolean {
  const relevantes = cadastros.filter((r) => r.tipo === 'item_linha' || r.tipo === 'caminho_linha');
  const assinatura = JSON.stringify(relevantes.map((r) => [r.id, r.atualizado_em, r.nome, r.situacao]));
  if (assinatura === assinaturaCatalogo) return false;
  assinaturaCatalogo = assinatura;
  const itens: Record<string, DefinicaoItem> = {};
  for (const [k, v] of Object.entries(ITENS_PADRAO)) itens[k] = { ...v };
  for (const r of relevantes) {
    const d = r.tipo === 'item_linha' ? (r.dados as Partial<DefinicaoItem> & { chave?: string } | undefined) : undefined;
    if (!d || typeof d.chave !== 'string' || !d.chave) continue;
    const base = ITENS_PADRAO[d.chave];
    const areas = soValidos(d.areas, AREAS_LINHA);
    itens[d.chave] = {
      ...(base ?? { sistema: false }),
      rotulo: r.nome.trim() || (base ? base.rotulo : d.chave),
      areas: areas.length ? areas : base ? base.areas : ['CCA'],
      tambem: soValidos(d.tambem, AREAS_LINHA).filter((a) => !areas.includes(a)),
      pistas: soValidos(d.pistas, PISTAS_LINHA),
      quando: d.quando === 'antes' || d.quando === 'depois' ? d.quando : '',
      duvida: d.duvida !== false,
      ativo: !!base || r.situacao !== 'inativo',
    } as DefinicaoItem;
  }
  const montar = (rotulo: string, descricao: string, etapas: Record<number, EntradaCaminho[]>, ativo: boolean, sistema: boolean): DefinicaoCaminho => {
    const numeros = Object.keys(etapas).map(Number).filter((n) => etapas[n].length).sort((a, b) => a - b);
    return { rotulo, descricao, etapas: numeros, itens: Object.fromEntries(numeros.map((n) => [n, etapas[n]])), ativo, sistema };
  };
  const padrao = caminhosPadrao();
  const caminhos: Record<string, DefinicaoCaminho> = {};
  for (const [k, v] of Object.entries(padrao)) caminhos[k] = montar(v.rotulo, '', v.etapas, true, true);
  for (const r of relevantes) {
    const d = r.tipo === 'caminho_linha' ? (r.dados as { chave?: string; etapas?: unknown } | undefined) : undefined;
    if (!d || typeof d.chave !== 'string' || !d.chave || d.chave === 'a_definir') continue;
    const etapas = etapasLimpas(d.etapas);
    if (!Object.keys(etapas).length) continue;
    caminhos[d.chave] = montar(r.nome.trim() || d.chave, (r.descricao ?? '').trim(), etapas, r.situacao !== 'inativo', d.chave in padrao);
  }
  trocarConteudo(ITENS, itens);
  trocarConteudo(CAMINHOS, caminhos);
  LISTA_CAMINHOS.length = 0;
  LISTA_CAMINHOS.push(...Object.keys(CAMINHOS).filter((c) => c !== 'a_definir' && CAMINHOS[c].ativo));
  return true;
}

aplicarCatalogo([]);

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

function itemDoCaminho(x: EntradaCaminho): ItemEtapa | null {
  const d = ITENS[x.chave];
  if (!d || !d.ativo) return null;
  return {
    chave: x.chave, rotulo: x.rotulo || d.rotulo, areas: [...d.areas], essencial: x.nivel === 'essencial',
    ...(x.nivel === 'opcional' ? { opcional: true } : {}), ...(d.dispensavel ? { dispensavel: true } : {}), ...(d.tambem.length ? { tambem: [...d.tambem] } : {}),
  };
}

/** A lista do obrigatório de uma etapa, conforme o caminho (coluna "Sai quando" de 5.1). */
export function itensDaEtapa(caminho: Caminho, etapa: number): ItemEtapa[] {
  const c = CAMINHOS[caminho];
  if (!c) return [];
  return (c.itens[etapa] ?? []).map(itemDoCaminho).filter((i): i is ItemEtapa => !!i);
}

/** Nome do item pela chave (para o histórico, qualquer que seja o caminho). */
export function rotuloItem(chave: string, caminho: Caminho): string {
  for (const c of [caminho, ...LISTA_CAMINHOS]) {
    for (const e of COLUNAS) {
      const achado = itensDaEtapa(c, e).find((i) => i.chave === chave);
      if (achado) return achado.rotulo;
    }
  }
  return ITENS[chave]?.rotulo ?? chave;
}

/** Igual ao mínimo do servidor. */
export const MIN_MOTIVO = 10;
/** Por quantos dias úteis o cartão mostra "chegou em…". */
export const DIAS_CHEGOU = 3;

export const rotuloAreas = (areas: Area[]) => areas.map((a) => (a === 'SAD' && areas.includes('DILIC') ? '' : a === 'DILIC' ? 'DILIC/SAD' : a)).filter(Boolean).join(' + ');

/** Etapas de um caminho; [] se ele não está no catálogo (14/12/2026: antes, um caminho desconhecido quebrava a tela). */
export const etapasDoCaminho = (caminho: Caminho): number[] => CAMINHOS[caminho]?.etapas ?? [];

/** Etapa seguinte no caminho (a Concluída, depois da última). */
export const proximaEtapa = (caminho: Caminho, etapa: number): NumeroEtapa => (etapasDoCaminho(caminho).find((e) => e > etapa) ?? CONCLUIDA) as NumeroEtapa;

/** Para onde o processo vai se o caminho for trocado. */
export const etapaNoCaminho = (caminho: Caminho, etapa: NumeroEtapa): NumeroEtapa => (!CAMINHOS[caminho] || etapasDoCaminho(caminho).includes(etapa) ? etapa : proximaEtapa(caminho, etapa));

/* ---------------- Situação de um processo ---------------- */

/** Marcação de um item. Com o caminho já definido, "Modalidade definida" vale como feito. */
export function marcaDoItem(l: LinhaProducao, chave: string): MarcacaoItem | null {
  return l.itens[chave] ?? (chave === 'modalidade' && l.caminho !== 'a_definir' ? { situacao: 'feito', em: '', por: '', motivo: '' } : null);
}

/** Caminhos possíveis de uma modalidade (igual ao servidor); com um só, vem junto. */
export function caminhosDaModalidade(modalidade: string): Caminho[] {
  const c = caminhoSugerido(modalidade);
  const r = (!c ? [] : c === 'direta' ? ['direta', 'empenho'] : [c]).filter((k) => LISTA_CAMINHOS.includes(k));
  return r.length ? r : [...LISTA_CAMINHOS];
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
