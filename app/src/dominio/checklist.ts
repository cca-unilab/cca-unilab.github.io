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
  /** O que se escreve quando a resposta é "Sim" (por exemplo, um prazo). Vazio = nada. */
  campos: { chave: string; rotulo: string }[];
}

const item = (
  codigo: string,
  bloco: string,
  texto: string,
  ajuda = '',
  tipos: string[] = [],
  objeto: ItemChecklist['objeto'] = '',
  contrato: ItemChecklist['contrato'] = '',
  campos: [string, string][] = [],
): ItemChecklist => ({ codigo, bloco, texto, ajuda, tipos, objeto, contrato, campos: campos.map(([chave, rotulo]) => ({ chave, rotulo })) });

const EQUIPE = 'Equipe de planejamento';
const ETP = 'Estudo Técnico Preliminar';
const FUNDACAO = 'Fundação de apoio';
const TR = 'Termo de Referência';
const ATA = 'Ata de registro de preços';
const SO_SRP = ['Pregão Eletrônico SRP'];
const SAD = 'SAD (edital e aviso)';
const DCCA = 'DCCA (minuta do contrato)';
const SO_FUNDACAO = ['Dispensa (Fundação de Apoio)'];

/** Catálogo enxuto (decidido em 03/12/2026; blocos SAD e DCCA em 04/12/2026). Nunca citar número de cláusula da AGU. */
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
  item('TR-04', TR, 'Os valores monetários têm apenas duas casas decimais?'),
  item('TR-06', TR, 'A margem de preferência foi verificada?', 'Resoluções em www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/resolucoes'),
  item('TR-07', TR, 'A minuta do TR não traz critério de julgamento (menor preço, maior desconto)?', '', DISPENSAS_ELETRONICAS),
  item('TR-10', TR, 'O TR informa expressamente se haverá termo de contrato ou instrumento substituto?'),

  item('ATA-01', ATA, 'O TR prevê a possibilidade de prorrogação da vigência da ata (1 ano, prorrogável por igual período, desde que o preço continue vantajoso)?', 'Lei nº 14.133/2021, art. 84.', SO_SRP),
  item('ATA-02', ATA, 'O TR diz se os quantitativos da ata serão renovados caso a vigência seja prorrogada?', '', SO_SRP),

  item('SAD-01', SAD, 'A tabela de itens traz valor unitário, quantidade (e quantidade mínima, no SRP) e valor total em colunas próprias, sem células mescladas e sem grupo de um item só?', 'O sistema de compras não aceita grupo com um único item.'),
  item('SAD-02', SAD, 'O CATMAT/CATSER está ativo, a descrição de cada item confere com a dele e a unidade de medida é uma das disponíveis no Compras.gov.br, com quantidades em números inteiros?', 'Se a unidade de medida mudar, recalcular a quantidade, a quantidade mínima e os valores.'),
  item('SAD-03', SAD, 'A exclusividade ou a cota reservada para ME/EPP foi verificada e, se afastada, a justificativa diz qual motivo do art. 10 do Decreto nº 8.538/2015 se aplica e a quais itens?', 'A exclusividade vale para itens ou grupos de até R$ 80 mil. Justificativa genérica não basta: dizer o motivo (por exemplo, menos de três fornecedores ME/EPP competitivos na região, ou tratamento não vantajoso).'),
  item('SAD-04', SAD, 'Os critérios de sustentabilidade são próprios do objeto (Guia Nacional de Contratações Sustentáveis), e não só genéricos?'),
  item('SAD-05', SAD, 'Nenhum preço da pesquisa (sites ou cotações) terá mais de 6 meses na data prevista do edital, e os preços de compras antigas foram atualizados por índice?', 'IN SEGES/ME nº 65/2021, art. 5º. No SRP, aproveitar o prazo da IRP para atualizar a pesquisa.'),

  item('DCCA-01', DCCA, 'O TR informa o prazo de vigência e diz que ele conta a partir da última assinatura?', '', [], '', 'sim', [['vigencia', 'Prazo de vigência (ex.: 12 meses)']]),
  item('DCCA-02', DCCA, 'O TR informa os prazos para a Administração decidir requerimentos e responder a pedidos de reequilíbrio econômico-financeiro?', 'Esses prazos ficam em branco no modelo de contrato da AGU.', [], '', 'sim', [['decisao', 'Prazo para decidir requerimentos (em dias)'], ['reequilibrio', 'Prazo para responder ao reequilíbrio (em dias)']]),
  item('DCCA-03', DCCA, 'As obrigações do contratante e do contratado do modelo da AGU foram conferidas, e a equipe confirma que elas valem "além daquelas previstas no TR"?', '', [], '', 'sim'),
  item('DCCA-04', DCCA, 'Ficou decidido o que manter ou retirar entre as obrigações do contratado que dependem do objeto (empregados alocados, manual em português e assistência técnica, treinamento sobre a LGPD…)?', '', [], '', 'sim'),
  item('DCCA-05', DCCA, 'As cláusulas do TR que precisam ir para o contrato (garantia, pagamento, reajuste…) estão identificadas?', '', [], '', 'sim'),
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

/** Sim (com os campos do item preenchidos), Não (com justificativa) ou N/A. Igual a respostaCompletaChecklist (servidor). */
export function respostaCompleta(r: RespostaChecklist | undefined, item?: ItemChecklist): boolean {
  if (!r) return false;
  if (r.r === 'Não') return r.j.trim() !== '';
  if (r.r === 'Sim' && item?.campos.length) return item.campos.every((c) => (r.c?.[c.chave] ?? '').trim() !== '');
  return true;
}

/** Quantos itens já estão respondidos, de quantos (só os que valem). */
export function progresso(categoria: string, d: DadosChecklist): { feitos: number; total: number } {
  const lista = itensDaLista(categoria, d);
  return { feitos: lista.filter((i) => respostaCompleta(d.respostas[i.codigo], i)).length, total: lista.length };
}

/** O que falta para concluir ('' = nada). Igual à conferência do servidor. */
export function faltaParaConcluir(categoria: string, d: DadosChecklist): string {
  if (!d.tipo) return 'Escolha o tipo de contratação.';
  if (!d.contrato) return 'Responda se haverá contrato.';
  if (categoria === 'TIC' && !d.natureza_tic) return 'Informe se a contratação de TIC é compra ou serviço.';
  const { feitos, total } = progresso(categoria, d);
  const n = total - feitos;
  return n ? `Falta${n === 1 ? '' : 'm'} ${n} ${n === 1 ? 'item' : 'itens'}. Toda resposta "Não" precisa de justificativa, e os prazos pedidos precisam ser informados.` : '';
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
