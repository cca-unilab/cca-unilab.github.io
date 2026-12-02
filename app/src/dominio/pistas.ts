// Conferir no SEI: o que as pistas (documentos reconhecidos pelo servidor) sugerem para cada item e para a etapa.
// ESPECIFICACAO.md, 5.6: é sempre SUGESTÃO; quem confirma é uma pessoa. Funções puras, com testes (sync/pistas.test.ts).
import type { Caminho, DocumentoSei, LeituraSei, NumeroEtapa } from './tipos';
import { CAMINHOS, caminhoSugerido, itensDaEtapa, proximaEtapa } from './linha';

const PREFIXO_DOCUMENTO = 'https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_documento_consulta_externa.php?';

/** Endereço do documento na pesquisa pública ('' se os parâmetros forem estranhos). */
export const linkDocumentoSei = (d: DocumentoSei) => (/^[A-Za-z0-9_\-.~=&%]+$/.test(d.link) ? PREFIXO_DOCUMENTO + d.link : '');

/** Nome do documento na tela (nunca o texto do SEI). */
export const ROTULO_PISTA: Record<string, string> = {
  oficio: 'Ofício da CCA', dfd: 'DFD', portaria: 'Portaria', etp: 'ETP', mapa: 'Mapa de riscos', pesquisa: 'Pesquisa de preços',
  dotacao: 'Indicação de dotação', tr: 'TR', lista: 'Lista de verificação (DAPC)', autoriza_etp_tr: 'Autorização do ETP/TR',
  autoriza_contratacao: 'Aprovação motivada ou despacho da Reitoria', minuta_edital: 'Minuta do edital ou aviso', minuta_contrato: 'Minuta do contrato',
  minuta_ata: 'Minuta da ata', parecer: 'Parecer da AGU ou atestado', manifestacao: 'Manifestação ou análise da CCA', publicado: 'Edital, aviso ou publicação',
  sessao: 'Relatório ou ata da sessão', homologacao: 'Termo de homologação', publicacao: 'Ato ou publicação no PNCP', nota: 'Nota de empenho',
  contrato: 'Contrato', ata: 'Ata', extrato: 'Extrato ou publicação (DCCA)',
};

export interface RegraItem {
  pistas: string[];
  /** Só documentos antes/depois do parecer (nos caminhos sem análise jurídica, não importa). */
  quando: '' | 'antes' | 'depois';
  /** Sem análise jurídica, o 1º documento da pista não serve (o 1º TR é a minuta, não o final). */
  semPrimeira?: boolean;
  /** Só sugere; os demais o servidor preenche sozinho ao conferir (decidido em 29/11/2026). */
  duvida: boolean;
}

/** O cuidado a tomar nos itens com dúvida. */
const CONFIRA: Record<string, string> = {
  portaria: 'há portarias de outros assuntos (gestores, pregoeiro).',
  autoriza_contratacao: 'só o texto diz se autoriza esta contratação.',
  lista: 'há várias listas de verificação.',
  tr_final: 'precisa ser o TR final, sem marcações.',
  publicado: 'veja se é a publicação deste edital ou aviso.',
  sessao: 'veja se é da sessão deste certame.',
  homologacao: 'o termo não prova que houve vencedor.',
  publicacao: 'veja se é a autorização publicada no PNCP.',
  fecho: 'veja se está assinado e se é desta contratação.',
};

/** Item da lista do obrigatório → pistas (igual a regraDoItemSei, no servidor; um teste garante). */
export function regraDoItem(chave: string, caminho: Caminho): RegraItem | null {
  const regra = (pistas: string[], quando: RegraItem['quando'] = ''): RegraItem => ({ pistas, quando, duvida: chave in CONFIRA });
  switch (chave) {
    case 'etp':
    case 'mapa':
    case 'pesquisa':
    case 'dotacao':
    case 'lista':
    case 'autoriza_etp_tr':
    case 'tr':
    case 'minuta_edital':
    case 'autoriza_contratacao':
      return regra([chave], 'antes');
    case 'minuta_contrato':
      return regra([caminho === 'srp' ? 'minuta_ata' : 'minuta_contrato'], 'antes');
    case 'contrato_srp':
      return regra(['minuta_contrato'], 'antes');
    case 'manifestacao':
      return regra([chave], 'depois');
    case 'minutas_revistas':
      return regra(['minuta_contrato', 'minuta_ata'], 'depois');
    case 'tr_final':
      return { ...regra(['tr'], 'depois'), semPrimeira: true };
    case 'dfd':
    case 'parecer':
    case 'nota':
    case 'portaria':
    case 'publicado':
    case 'sessao':
    case 'homologacao':
    case 'publicacao':
      return regra([chave]);
    case 'fecho':
      if (caminho === 'srp') return regra(['ata']);
      if (caminho === 'empenho') return regra(['extrato']);
      return regra(caminho === 'dispensa_eletronica' ? ['contrato', 'extrato'] : ['contrato']);
    default:
      return null;
  }
}

/** Documentos que parecem ser o item (mais recente primeiro; até 3) e o cuidado a tomar. */
export function docsDoItem(leitura: LeituraSei, chave: string, caminho: Caminho): { docs: DocumentoSei[]; confira: string } {
  const r = regraDoItem(chave, caminho);
  if (!r) return { docs: [], confira: '' };
  const temJuridica = caminho === 'a_definir' || CAMINHOS[caminho].etapas.includes(4);
  let docs = leitura.docs.filter((d) => r.pistas.includes(d.pista) && (!r.quando || !temJuridica || d.depois === (r.quando === 'depois')));
  if (r.semPrimeira && !temJuridica && docs.length) {
    const quando = (d: DocumentoSei) => d.inclusao || d.data;
    const primeira = docs.reduce((a, b) => (quando(b) <= quando(a) ? b : a));
    docs = docs.filter((d) => d !== primeira);
  }
  const mostrados = docs.slice(0, 3);
  const extra = mostrados.some((d) => d.generico)
    ? 'o nome no SEI é genérico; abra e veja se é este.'
    : mostrados.some((d) => !d.link)
      ? 'o SEI não libera o documento na pesquisa pública; confira no processo.'
      : '';
  return { docs: mostrados, confira: [CONFIRA[chave], extra].filter(Boolean).join(' ') };
}

/** Todos os documentos lidos (reconhecidos e não reconhecidos), do mais recente ao mais antigo: "Escolher documento do SEI". */
export function todosOsDocumentos(leitura: LeituraSei): DocumentoSei[] {
  const quando = (d: DocumentoSei) => d.inclusao || d.data;
  return [...leitura.docs.filter((d) => d.numero), ...(leitura.outros ?? [])].sort((a, b) => quando(b).localeCompare(quando(a)) || b.numero.localeCompare(a.numero));
}

/**
 * Nome do documento na tela: o do SEI, sem dados pessoais (lido desde 03/12/2026: "Anexo 47/2026", "Manifestação Técnica").
 * Leituras antigas ou nome não reconhecido: o da pista. Nome genérico: com a pista sugerida ("Estudo (ETP?)").
 */
export function nomeDocumento(d: DocumentoSei): string {
  const daPista = d.pista ? (ROTULO_PISTA[d.pista] ?? d.pista) : '';
  const doSei = d.tipo && d.tipo !== 'Outro documento' ? d.tipo : '';
  if (d.generico) return `${doSei || 'Documento'} (${daPista}?)`;
  return doSei || daPista || d.tipo || 'Documento';
}

/**
 * Etapa sugerida: a mais adiantada do caminho com algum documento. Se todos os itens dela (que têm pista) já têm
 * documento, sugere a seguinte. Nunca sugere a conclusão: contrato, ata ou extrato são conferidos por uma pessoa.
 */
export function etapaSugerida(leitura: LeituraSei, caminho: Caminho): { etapa: NumeroEtapa; doc: DocumentoSei } | null {
  for (const e of [...CAMINHOS[caminho].etapas].reverse()) {
    const itens = itensDaEtapa(caminho, e).filter((i) => !i.opcional).map((i) => ({ i, docs: docsDoItem(leitura, i.chave, caminho).docs }));
    const achados = itens.flatMap((x) => x.docs);
    if (!achados.length) continue;
    const doc = achados.reduce((a, b) => ((b.inclusao ?? b.data) > (a.inclusao ?? a.data) ? b : a));
    const completa = itens.every((x) => x.docs.length || x.i.chave === 'modalidade' || x.i.chave === 'analise');
    return { etapa: (completa && e < 8 ? proximaEtapa(caminho, e) : e) as NumeroEtapa, doc };
  }
  const inicio = leitura.docs.find((d) => d.pista === 'oficio' || d.pista === 'dfd');
  return inicio ? { etapa: 1, doc: inicio } : null;
}

/** Data em que o processo foi aberto no SEI ("Data de Geração"); '' se a leitura não a traz (as antigas). */
export const aberturaDoProcesso = (leitura: LeituraSei | undefined): string => leitura?.docs.find((d) => d.pista === 'geracao')?.data ?? '';

/** Caminho sugerido pelo tipo do processo no SEI ("Licitação: Pregão Eletrônico") e pelas minutas. */
export function caminhoDaLeitura(leitura: LeituraSei): Caminho | '' {
  const tem = (p: string) => leitura.docs.some((d) => d.pista === p);
  const c = caminhoSugerido(leitura.tipo_processo);
  if (c === 'licitacao' && tem('minuta_ata')) return 'srp';
  if (c === 'direta' && !tem('minuta_contrato')) return ''; // pode ser só com empenho: a pessoa escolhe
  return c;
}
