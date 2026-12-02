// CheckList da DAPC (ESPECIFICACAO.md, 5.4 "Tela CheckList da DAPC"): catálogo, tipos e regras usadas pela tela.
// O catálogo e os tipos são IGUAIS aos de backend/checklist_nucleo.js (um teste garante): o servidor confere tudo.
// Itens novos entram aqui e lá, a pedido do usuário (decidido em 03/12/2026: por enquanto, sem tela de catálogo).
import type { Usuario } from './acesso';
import { editaTudo } from './acesso';
import { dataBR, normalizar } from './contratacoes';
import { hojeISO } from './datas';
import type { Caminho, Checklist, Ficha, RespostaChecklist } from './tipos';

/** Tipos de contratação (lista aberta). */
export const TIPOS_CHECKLIST = [
  'Pregão Eletrônico',
  'Pregão Eletrônico SRP',
  'Dispensa Eletrônica (valor)',
  'Dispensa Eletrônica (demais)',
  'Dispensa sem disputa',
  'Dispensa (Fundação de Apoio)',
  'Credenciamento',
] as const;

const DISPENSAS_ELETRONICAS = ['Dispensa Eletrônica (valor)', 'Dispensa Eletrônica (demais)'];

export interface ItemChecklist {
  codigo: string;
  bloco: string;
  texto: string;
  ajuda: string;
  /** Vazio = vale para todos os tipos. */
  tipos: string[];
  objeto: '' | 'Compra' | 'Serviço';
  contrato: '' | 'sim' | 'nao';
}

const item = (codigo: string, bloco: string, texto: string, ajuda = '', tipos: string[] = [], objeto: ItemChecklist['objeto'] = '', contrato: ItemChecklist['contrato'] = ''): ItemChecklist =>
  ({ codigo, bloco, texto, ajuda, tipos, objeto, contrato });

const EQUIPE = 'Equipe de planejamento';
const ETP = 'Estudo Técnico Preliminar';
const FUNDACAO = 'Fundação de apoio';
const TR = 'Termo de Referência';
const SO_FUNDACAO = ['Dispensa (Fundação de Apoio)'];

/** Catálogo enxuto (decidido em 03/12/2026). Nunca citar número de cláusula da AGU. */
export const CATALOGO_CHECKLIST: ItemChecklist[] = [
  item('EQP-01', EQUIPE, 'Os integrantes designados deram ciência no processo?'),

  item('ETP-01', ETP, 'Há menção ao princípio da padronização?'),
  item('ETP-02', ETP, 'O parcelamento ou o não parcelamento do objeto foi justificado?'),
  item('ETP-03', ETP, 'Foi usado o catálogo eletrônico de padronização, ou justificado o não uso?'),
  item('ETP-04', ETP, 'A exigência de garantia do objeto (do produto ou do serviço) foi discutida?'),
  item('ETP-05', ETP, 'A garantia da contratação foi definida ou, se não for exigida, isso está explícito?'),
  item('ETP-06', ETP, 'Foi declarado que os serviços são atividades materiais acessórias, instrumentais ou complementares às competências do órgão?', 'As minutas não trazem essa menção: precisa constar expressamente.', [], 'Serviço'),
  item('ETP-07', ETP, 'Foi declarado que o objeto não é bem de luxo?', '', [], 'Compra'),

  item('FUN-01', FUNDACAO, 'O ETP prevê a utilização de conta específica (Lei nº 8.958/1994, art. 3º, § 1º, e art. 4º-D, § 2º)?', '', SO_FUNDACAO),
  item('FUN-02', FUNDACAO, 'Foram estabelecidos os critérios do valor a ser pago à Unilab pelo uso de bens e serviços próprios (Lei nº 8.958/1994, art. 6º; Decreto nº 7.423/2010, art. 9º, § 2º)?', '', SO_FUNDACAO),
  item('FUN-03', FUNDACAO, 'A prestação de contas está prevista conforme o Decreto nº 7.423/2010 (relatório final, regularidade das despesas, resultados e relação dos bens adquiridos)?', '', SO_FUNDACAO),

  item('TR-01', TR, 'A minuta do TR é a versão atualizada do modelo da AGU?', 'Conferir a versão mais recente publicada pela AGU.'),
  item('TR-02', TR, 'Os itens da tabela estão numerados em sequência, sem subitens (1, 2, 3, e não 1, 1.1)?'),
  item('TR-03', TR, 'O CATMAT/CATSER está ativo e a unidade de medida corresponde ao catálogo do Compras.gov.br?'),
  item('TR-04', TR, 'Os valores monetários têm apenas duas casas decimais?'),
  item('TR-05', TR, 'As condições de exclusividade ou de cota reservada para ME/EPP foram verificadas (definidas ou afastadas com o enquadramento legal)?', 'Decreto nº 8.538/2015.'),
  item('TR-06', TR, 'A margem de preferência foi verificada?', 'Resoluções em www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/resolucoes'),
  item('TR-07', TR, 'A minuta do TR não traz critério de julgamento (menor preço, maior desconto)?', '', DISPENSAS_ELETRONICAS),
  item('TR-08', TR, 'Há cláusula de renovação do quantitativo da ata de registro de preços?', '', ['Pregão Eletrônico SRP']),
  item('TR-09', TR, 'O TR informa os prazos para a decisão da Administração sobre requerimentos e para a resposta a pedidos de reequilíbrio econômico-financeiro?'),
  item('TR-10', TR, 'O TR informa expressamente se haverá termo de contrato ou instrumento substituto?'),
];

/** O que a pessoa escolhe no topo da lista (vai junto em toda gravação). */
export interface DadosChecklist {
  tipo: string;
  contrato: Checklist['contrato'];
  natureza_tic: Checklist['natureza_tic'];
  respostas: Record<string, RespostaChecklist>;
  observacoes: string;
}

/** Objeto pela categoria: Aquisição = Compra; Serviços e Engenharia = Serviço; TIC = o que a pessoa marca. */
export function objetoDoChecklist(categoria: string, naturezaTic: string): '' | 'Compra' | 'Serviço' {
  if (categoria === 'Aquisição') return 'Compra';
  if (categoria === 'Serviços' || categoria === 'Engenharia') return 'Serviço';
  if (categoria === 'TIC') return naturezaTic === 'Compra' || naturezaTic === 'Serviço' ? naturezaTic : '';
  return '';
}

/** Os itens que valem para esta lista (tipo, objeto e "Haverá contrato?"). */
export function itensDaLista(categoria: string, d: Pick<DadosChecklist, 'tipo' | 'contrato' | 'natureza_tic'>): ItemChecklist[] {
  const objeto = objetoDoChecklist(categoria, d.natureza_tic);
  return CATALOGO_CHECKLIST.filter(
    (i) => (!i.tipos.length || i.tipos.includes(d.tipo)) && (!i.objeto || i.objeto === objeto) && (!i.contrato || i.contrato === d.contrato),
  );
}

/** Sim, Não (com justificativa) ou N/A. */
export const respostaCompleta = (r: RespostaChecklist | undefined) => !!r && (r.r !== 'Não' || r.j.trim() !== '');

/** Quantos itens já estão respondidos, de quantos (só os que valem). */
export function progresso(categoria: string, d: DadosChecklist): { feitos: number; total: number } {
  const lista = itensDaLista(categoria, d);
  return { feitos: lista.filter((i) => respostaCompleta(d.respostas[i.codigo])).length, total: lista.length };
}

/** O que falta para concluir ('' = nada). Igual à conferência do servidor. */
export function faltaParaConcluir(categoria: string, d: DadosChecklist): string {
  if (!d.tipo) return 'Escolha o tipo de contratação.';
  if (!d.contrato) return 'Responda se haverá contrato.';
  if (categoria === 'TIC' && !d.natureza_tic) return 'Informe se a contratação de TIC é compra ou serviço.';
  const { feitos, total } = progresso(categoria, d);
  const n = total - feitos;
  return n ? `Falta${n === 1 ? '' : 'm'} ${n} ${n === 1 ? 'item' : 'itens'}. Toda resposta "Não" precisa de justificativa.` : '';
}

/**
 * Tipo sugerido pela modalidade da demanda (decidido em 03/12/2026: sugere e a pessoa confirma). '' = sem sugestão.
 * Inexigibilidade, "sem disputa" e Fundação de apoio só aparecem quando a modalidade os nomeia.
 */
export function tipoSugerido(modalidade: string): string {
  const m = normalizar(modalidade);
  if (!m) return '';
  if (m.includes('fundacao')) return 'Dispensa (Fundação de Apoio)';
  if (m.includes('credenciamento')) return 'Credenciamento';
  if (m.includes('pregao')) return m.includes('srp') || m.includes('registro') ? 'Pregão Eletrônico SRP' : 'Pregão Eletrônico';
  if (m.includes('dispensa')) {
    if (m.includes('sem disputa')) return 'Dispensa sem disputa';
    if (m.includes('valor')) return 'Dispensa Eletrônica (valor)';
    if (m.includes('demais')) return 'Dispensa Eletrônica (demais)';
  }
  return '';
}

/** "Haverá contrato?" sugerido pelo caminho da Linha de produção, quando não há dúvida. */
export function contratoSugerido(caminho: Caminho | undefined): Checklist['contrato'] {
  if (caminho === 'empenho') return 'nao';
  if (caminho === 'licitacao' || caminho === 'direta') return 'sim';
  return '';
}

/** Papel de quem edita (titular, suplente, CCA ou Coordenação); '' = só leitura. Igual a papelNoChecklist (servidor). */
export function papelNoChecklist(u: Usuario | null, ficha: Ficha | undefined): string {
  if (!u) return '';
  if (u.nome && ficha && u.nome === ficha.integrante_titular) return 'Titular';
  if (u.nome && ficha && u.nome === ficha.integrante_suplente) return 'Suplente';
  if (editaTudo(u)) return 'Coordenação';
  if (u.areas.includes('CCA')) return 'CCA';
  return '';
}

/** Aviso do topo da lista, conforme o papel. */
export function avisoDoPapel(papel: string, ficha: Ficha | undefined): string {
  if (papel === 'Suplente') return `Você é o suplente desta demanda${ficha?.integrante_titular ? ` (titular: ${ficha.integrante_titular})` : ''}. Pode editar normalmente.`;
  if (papel === 'Coordenação' || papel === 'CCA') return `Você não é titular nem suplente desta demanda. Está editando como ${papel}.`;
  if (!papel) return 'Somente leitura: editam esta lista o titular, o suplente, a CCA e a Coordenação.';
  return '';
}

/** Situação para a lista de demandas. */
export function situacaoDoChecklist(c: Checklist | undefined): 'nao_iniciado' | 'preenchimento' | 'concluido' {
  return !c ? 'nao_iniciado' : c.situacao;
}

/** Data (dd/mm/aaaa) de um carimbo do servidor (ISO, em UTC), no fuso do aparelho. */
export const diaLocal = (iso: string) => (iso ? dataBR(hojeISO(new Date(iso))) : '');
