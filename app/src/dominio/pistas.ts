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

interface Regra {
  pistas: string[];
  /** Só documentos antes/depois do parecer (nos caminhos sem análise jurídica, não importa). */
  quando?: 'antes' | 'depois';
  confira?: string;
}

/** Item da lista do obrigatório → pistas. "Valor homologado" não tem pista. */
function regraDoItem(chave: string, caminho: Caminho): Regra | null {
  switch (chave) {
    case 'portaria':
      return { pistas: ['portaria'], confira: 'há portarias de outros assuntos (gestores, pregoeiro).' };
    case 'autoriza_contratacao':
      return { pistas: ['autoriza_contratacao'], quando: 'antes', confira: 'só o texto diz se autoriza esta contratação.' };
    case 'tr':
      return { pistas: ['tr'], quando: 'antes' };
    case 'minuta_contrato':
      return { pistas: caminho === 'srp' ? ['minuta_ata'] : ['minuta_contrato'], quando: 'antes' };
    case 'minuta_edital':
      return { pistas: ['minuta_edital'], quando: 'antes' };
    case 'manifestacao':
      return { pistas: ['manifestacao'], quando: 'depois' };
    case 'tr_final':
      return { pistas: ['tr'], quando: 'depois', confira: 'precisa ser o TR final, sem marcações.' };
    case 'minutas_revistas':
      return { pistas: ['minuta_contrato', 'minuta_ata'], quando: 'depois' };
    case 'publicado':
      return { pistas: ['publicado'], confira: 'veja se é a publicação deste edital ou aviso.' };
    case 'sessao':
      return { pistas: ['sessao'], confira: 'veja se é da sessão deste certame.' };
    case 'homologacao':
      return { pistas: ['homologacao'], confira: 'o termo não prova que houve vencedor.' };
    case 'publicacao':
      return { pistas: ['publicacao'], confira: 'veja se é a autorização publicada no PNCP.' };
    case 'fecho':
      if (caminho === 'srp') return { pistas: ['ata'], confira: 'veja se a ata está assinada.' };
      if (caminho === 'empenho') return { pistas: ['extrato'], confira: 'veja se é o extrato deste empenho.' };
      return { pistas: caminho === 'dispensa_eletronica' ? ['contrato', 'extrato'] : ['contrato'], confira: 'veja se está assinado e se é desta contratação.' };
    case 'etp':
    case 'mapa':
    case 'pesquisa':
    case 'dotacao':
    case 'lista':
    case 'autoriza_etp_tr':
      return { pistas: [chave], quando: 'antes' };
    case 'parecer':
    case 'nota':
      return { pistas: [chave] };
    default:
      return null;
  }
}

/** Documentos que parecem ser o item (mais recente primeiro; até 3) e o cuidado a tomar. */
export function docsDoItem(leitura: LeituraSei, chave: string, caminho: Caminho): { docs: DocumentoSei[]; confira: string } {
  const r = regraDoItem(chave, caminho);
  if (!r) return { docs: [], confira: '' };
  const temJuridica = CAMINHOS[caminho].etapas.includes(4);
  const docs = leitura.docs.filter((d) => r.pistas.includes(d.pista) && (!r.quando || !temJuridica || d.depois === (r.quando === 'depois')));
  return { docs: docs.slice(0, 3), confira: docs.length ? (r.confira ?? '') : '' };
}

/**
 * Etapa sugerida: a mais adiantada do caminho com algum documento. Se todos os itens dela (que têm pista) já têm
 * documento, sugere a seguinte. Nunca sugere a conclusão: contrato, ata ou extrato são conferidos por uma pessoa.
 */
export function etapaSugerida(leitura: LeituraSei, caminho: Caminho): { etapa: NumeroEtapa; doc: DocumentoSei } | null {
  for (const e of [...CAMINHOS[caminho].etapas].reverse()) {
    const itens = itensDaEtapa(caminho, e).map((i) => ({ i, docs: docsDoItem(leitura, i.chave, caminho).docs }));
    const achados = itens.flatMap((x) => x.docs);
    if (!achados.length) continue;
    const doc = achados.reduce((a, b) => ((b.inclusao ?? b.data) > (a.inclusao ?? a.data) ? b : a));
    const completa = itens.every((x) => x.docs.length);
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
