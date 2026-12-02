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

/** Modelos de termo de contrato da AGU (resposta do item DCCA-00): os números dos itens da DCCA seguem o modelo. */
export const MODELOS_CONTRATO_CHECKLIST = ['Compras', 'Serviços'];

export interface CampoChecklist {
  chave: string;
  rotulo: string;
  /** Com que respostas o campo aparece (vazio = sempre). */
  quando: string[];
  /** Lista para escolher (vazio = texto livre). */
  opcoes: string[];
}

export interface ItemChecklist {
  codigo: string;
  bloco: string;
  texto: string;
  ajuda: string;
  /** Vazio = vale para todos os tipos. */
  tipos: string[];
  objeto: '' | 'Compra' | 'Serviço';
  contrato: '' | 'sim' | 'nao';
  /** '' = qualquer modelo de contrato; senão, só aparece com esse modelo. */
  modelo: string;
  /** Número do inciso em cada modelo de contrato. */
  refs: Record<string, string>;
  /** Respostas possíveis (vazio = o item só tem campos). */
  opcoes: string[];
  /** Respostas que pedem justificativa. */
  justificar: string[];
  /** Resposta comum em cada modelo: outra resposta pede justificativa. */
  comum: Record<string, string>;
  campos: CampoChecklist[];
}

interface ExtraItem {
  ajuda?: string;
  tipos?: string[];
  objeto?: ItemChecklist['objeto'];
  contrato?: ItemChecklist['contrato'];
  modelo?: string;
  refs?: Record<string, string>;
  opcoes?: string[];
  justificar?: string[];
  comum?: Record<string, string>;
  campos?: { chave: string; rotulo: string; quando?: string[]; opcoes?: string[] }[];
}

/**
 * Catálogo (decidido em 03/12/2026; SAD e DCCA em 04/12/2026; DCCA por inciso e ME/EPP com inciso em 04/12/2026).
 * O texto do catálogo (de "const EQUIPE" até o fim da lista) é o mesmo em backend/checklist_nucleo.js.
 */
export const CATALOGO_CHECKLIST: ItemChecklist[] = (() => {
  function item(codigo: string, bloco: string, texto: string, extra?: ExtraItem): ItemChecklist {
    const e = extra ?? {};
    return {
      codigo,
      bloco,
      texto,
      ajuda: e.ajuda ?? '',
      tipos: e.tipos ?? [],
      objeto: e.objeto ?? '',
      contrato: e.contrato ?? '',
      modelo: e.modelo ?? '',
      refs: e.refs ?? {},
      opcoes: e.opcoes ?? ['Sim', 'Não', 'N/A'],
      justificar: e.justificar ?? (e.opcoes ? [] : ['Não']),
      comum: e.comum ?? {},
      campos: (e.campos ?? []).map((c) => ({ chave: c.chave, rotulo: c.rotulo, quando: c.quando ?? [], opcoes: c.opcoes ?? [] })),
    };
  }

  const EQUIPE = 'Equipe de planejamento';
  const ETP = 'Estudo Técnico Preliminar';
  const FUNDACAO = 'Fundação de apoio';
  const TR = 'Termo de Referência';
  const ATA = 'Ata de registro de preços';
  const SAD = 'SAD (edital e aviso)';
  const DCCA = 'DCCA (minuta do contrato)';
  const OBR = 'DCCA (obrigações do contratado)';
  const SO_FUNDACAO = ['Dispensa (Fundação de Apoio)'];
  const SO_SRP = ['Pregão Eletrônico SRP'];
  const DISPENSAS_ELETRONICAS = ['Dispensa Eletrônica (valor)', 'Dispensa Eletrônica (demais)'];
  const RATIFICO = ['Ratifico', 'Não ratifico'];
  const NAO_RATIFICO = ['Não ratifico'];
  const MANTER = ['Manter', 'Excluir'];
  /** Obrigações próprias de serviços: no modelo de compras o comum é excluir; no de serviços, manter. */
  const DE_SERVICO = { Compras: 'Excluir', 'Serviços': 'Manter' };
  const INCISOS_ART10 = [
    'I – não há o mínimo de três fornecedores competitivos ME/EPP sediados local ou regionalmente e capazes de cumprir as exigências',
    'II – o tratamento diferenciado não é vantajoso para a Administração ou prejudica o conjunto ou complexo do objeto',
    'III – a contratação é dispensável ou inexigível',
    'IV – o tratamento diferenciado não alcança nenhum dos objetivos do art. 1º (desenvolvimento local e regional, eficiência das políticas públicas, inovação tecnológica)',
  ];
  const PRAZO = [{ chave: 'prazo', rotulo: 'Prazo (ex.: 30 dias)' }];

  return [
    item('EQP-01', EQUIPE, 'Os integrantes designados deram ciência no processo?'),

    item('ETP-01', ETP, 'Há menção ao princípio da padronização?'),
    item('ETP-02', ETP, 'O parcelamento ou o não parcelamento do objeto foi justificado?'),
    item('ETP-03', ETP, 'Foi usado o catálogo eletrônico de padronização, ou justificado o não uso?'),
    item('ETP-04', ETP, 'A exigência de garantia do objeto (do produto ou do serviço) foi discutida?'),
    item('ETP-05', ETP, 'A garantia da contratação foi definida ou, se não for exigida, isso está explícito?'),
    item('ETP-06', ETP, 'Foi declarado que os serviços são atividades materiais acessórias, instrumentais ou complementares às competências do órgão?', { ajuda: 'As minutas não trazem essa menção: precisa constar expressamente.', objeto: 'Serviço' }),
    item('ETP-07', ETP, 'Foi declarado que o objeto não é bem de luxo?', { objeto: 'Compra' }),

    item('FUN-01', FUNDACAO, 'O ETP prevê a utilização de conta específica (Lei nº 8.958/1994, art. 3º, § 1º, e art. 4º-D, § 2º)?', { tipos: SO_FUNDACAO }),
    item('FUN-02', FUNDACAO, 'Foram estabelecidos os critérios do valor a ser pago à Unilab pelo uso de bens e serviços próprios (Lei nº 8.958/1994, art. 6º; Decreto nº 7.423/2010, art. 9º, § 2º)?', { tipos: SO_FUNDACAO }),
    item('FUN-03', FUNDACAO, 'A prestação de contas está prevista conforme o Decreto nº 7.423/2010 (relatório final, regularidade das despesas, resultados e relação dos bens adquiridos)?', { tipos: SO_FUNDACAO }),

    item('TR-01', TR, 'A minuta do TR é a versão atualizada do modelo da AGU?', { ajuda: 'Conferir a versão mais recente publicada pela AGU.' }),
    item('TR-02', TR, 'Os itens da tabela estão numerados em sequência, sem subitens (1, 2, 3, e não 1, 1.1)?'),
    item('TR-04', TR, 'Os valores monetários têm apenas duas casas decimais?'),
    item('TR-06', TR, 'A margem de preferência foi verificada?', { ajuda: 'Resoluções em www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/resolucoes' }),
    item('TR-07', TR, 'A minuta do TR não traz critério de julgamento (menor preço, maior desconto)?', { tipos: DISPENSAS_ELETRONICAS }),
    item('TR-10', TR, 'O TR informa expressamente se haverá termo de contrato ou instrumento substituto?'),

    item('ATA-01', ATA, 'O TR prevê a possibilidade de prorrogação da vigência da ata (1 ano, prorrogável por igual período, desde que o preço continue vantajoso)?', { ajuda: 'Lei nº 14.133/2021, art. 84.', tipos: SO_SRP }),
    item('ATA-02', ATA, 'O TR diz se os quantitativos da ata serão renovados caso a vigência seja prorrogada?', { tipos: SO_SRP }),

    item('SAD-01', SAD, 'A tabela de itens traz valor unitário, quantidade (e quantidade mínima, no SRP) e valor total em colunas próprias, sem células mescladas e sem grupo de um item só?', { ajuda: 'O sistema de compras não aceita grupo com um único item.' }),
    item('SAD-02', SAD, 'O CATMAT/CATSER está ativo, a descrição de cada item confere com a dele e a unidade de medida é uma das disponíveis no Compras.gov.br, com quantidades em números inteiros?', { ajuda: 'Se a unidade de medida mudar, recalcular a quantidade, a quantidade mínima e os valores.' }),
    item('SAD-03', SAD, 'Tratamento para ME/EPP (exclusividade nos itens ou grupos de até R$ 80 mil, ou cota reservada): foi aplicado ou afastado?', {
      ajuda: 'Se afastado: indicar o inciso do art. 10 do Decreto nº 8.538/2015, os itens e uma justificativa própria do caso (justificativa genérica não basta). No inciso II, a contratação não é vantajosa quando o preço fica acima da referência ou a natureza do objeto é incompatível com os benefícios.',
      opcoes: ['Aplicado', 'Afastado', 'N/A'],
      justificar: ['Afastado'],
      campos: [
        { chave: 'itens_aplicado', rotulo: 'Itens ou grupos com exclusividade ou cota reservada', quando: ['Aplicado'] },
        { chave: 'inciso', rotulo: 'Inciso do art. 10 do Decreto nº 8.538/2015', quando: ['Afastado'], opcoes: INCISOS_ART10 },
        { chave: 'itens_afastado', rotulo: 'Itens ou grupos em que foi afastado', quando: ['Afastado'] },
      ],
    }),
    item('SAD-04', SAD, 'Os critérios de sustentabilidade são próprios do objeto (Guia Nacional de Contratações Sustentáveis), e não só genéricos?'),
    item('SAD-05', SAD, 'Nenhum preço da pesquisa (sites ou cotações) terá mais de 6 meses na data prevista do edital, e os preços de compras antigas foram atualizados por índice?', { ajuda: 'IN SEGES/ME nº 65/2021, art. 5º. No SRP, aproveitar o prazo da IRP para atualizar a pesquisa.' }),

    item('DCCA-00', DCCA, 'Modelo de termo de contrato da AGU usado (versão de dezembro/2025)', {
      ajuda: 'Os números dos itens abaixo seguem este modelo. Obras e serviços de engenharia e serviços com dedicação exclusiva de mão de obra têm modelos próprios: escolha o mais próximo e confira os números.',
      contrato: 'sim',
      opcoes: ['Compras', 'Serviços'],
    }),
    item('DCCA-01', DCCA, 'Vigência contada da última assinatura do contrato', {
      contrato: 'sim',
      refs: { Compras: 'Cláusula 2ª', 'Serviços': 'Cláusula 2ª' },
      opcoes: RATIFICO,
      justificar: NAO_RATIFICO,
      campos: [{ chave: 'vigencia', rotulo: 'Prazo de vigência (ex.: 12 meses, prorrogável)', quando: RATIFICO }],
    }),
    item('DCCA-02', DCCA, 'Obrigações do contratante: o caput traz "além daquelas previstas no Termo de Referência"', {
      contrato: 'sim',
      refs: { Compras: '8.1', 'Serviços': '8.1' },
      opcoes: RATIFICO,
      justificar: NAO_RATIFICO,
    }),
    item('DCCA-03', DCCA, 'Prazo para a Administração decidir requerimentos do contratado', {
      ajuda: 'No modelo, fica "XXXXXXX".',
      contrato: 'sim',
      refs: { Compras: '8.1.8.1', 'Serviços': '8.1.10.1' },
      opcoes: [],
      campos: PRAZO,
    }),
    item('DCCA-04', DCCA, 'Prazo máximo para responder a pedidos de reequilíbrio econômico-financeiro', {
      ajuda: 'No modelo, fica "XXXXXX".',
      contrato: 'sim',
      refs: { Compras: '8.1.9', 'Serviços': '8.1.11' },
      opcoes: [],
      campos: PRAZO,
    }),
    item('DCCA-05', DCCA, 'Obrigações do contratado: o caput termina com "além daquelas previstas no Termo de Referência"', {
      contrato: 'sim',
      refs: { Compras: '9.1', 'Serviços': '9.1' },
      opcoes: RATIFICO,
      justificar: NAO_RATIFICO,
    }),
    item('DCCA-06', DCCA, 'Itens do TR que devem ser levados para a minuta do contrato', {
      contrato: 'sim',
      opcoes: [],
      campos: [{ chave: 'itens', rotulo: 'Quais itens do TR (ex.: 5.3.1.7 a 5.3.1.7.9 e tabela 7), ou "nenhum"' }],
    }),

    item('OBR-01', OBR, 'Cumprir as normas de segurança do contratante', { contrato: 'sim', refs: { Compras: '9.14', 'Serviços': '9.14' }, opcoes: MANTER, comum: DE_SERVICO }),
    item('OBR-02', OBR, 'Alocar os empregados necessários, com habilitação e conhecimento adequados', { contrato: 'sim', refs: { Compras: '9.15', 'Serviços': '9.15' }, opcoes: MANTER, comum: DE_SERVICO }),
    item('OBR-03', OBR, 'Prestar os serviços dentro dos parâmetros e rotinas estabelecidos', { contrato: 'sim', refs: { Compras: '9.16', 'Serviços': '9.16' }, opcoes: MANTER, comum: DE_SERVICO }),
    item('OBR-04', OBR, 'Fornecer materiais, equipamentos, ferramentas e utensílios', { contrato: 'sim', refs: { Compras: '9.17', 'Serviços': '9.17' }, opcoes: MANTER, comum: DE_SERVICO }),
    item('OBR-05', OBR, 'Conduzir os trabalhos mantendo o local limpo e em condições de segurança e higiene', { contrato: 'sim', refs: { Compras: '9.18', 'Serviços': '9.18' }, opcoes: MANTER, comum: DE_SERVICO }),
    item('OBR-06', OBR, 'Submeter à aprovação do contratante mudanças nos métodos executivos', { contrato: 'sim', refs: { Compras: '9.19', 'Serviços': '9.19' }, opcoes: MANTER, comum: DE_SERVICO }),
    item('OBR-07', OBR, 'Normas de proteção ao trabalho, trabalho degradante e trabalho de menores', { contrato: 'sim', refs: { Compras: '9.20 a 9.23', 'Serviços': '9.20 a 9.23' }, opcoes: MANTER, comum: DE_SERVICO }),
    item('OBR-08', OBR, 'Receber e tratar denúncias de discriminação, violência e assédio no ambiente de trabalho', { contrato: 'sim', refs: { Compras: '9.24', 'Serviços': '9.24' }, opcoes: MANTER, comum: { Compras: 'Manter', 'Serviços': 'Manter' } }),
    item('OBR-09', OBR, 'Entregar o objeto com manual do usuário em português e a relação da rede de assistência técnica', { contrato: 'sim', modelo: 'Compras', refs: { Compras: '9.25' }, opcoes: MANTER, comum: { Compras: 'Manter' } }),
    item('OBR-10', OBR, 'Responder pelos vícios e danos do objeto conforme o Código de Defesa do Consumidor', { contrato: 'sim', modelo: 'Compras', refs: { Compras: '9.26' }, opcoes: MANTER, comum: { Compras: 'Manter' } }),
    item('OBR-11', OBR, 'Comunicar, até 24 horas antes da entrega, os motivos que impeçam o cumprimento do prazo', { contrato: 'sim', modelo: 'Compras', refs: { Compras: '9.27' }, opcoes: MANTER, comum: { Compras: 'Excluir' } }),
    item('OBR-12', OBR, 'Orientar e treinar os empregados sobre a LGPD', { contrato: 'sim', modelo: 'Compras', refs: { Compras: '9.28' }, opcoes: MANTER }),
    item('OBR-13', OBR, 'Manter preposto aceito pela Administração no local do serviço', { contrato: 'sim', modelo: 'Serviços', refs: { 'Serviços': '9.25' }, opcoes: MANTER }),
    item('OBR-14', OBR, 'Realizar manutenção e assistência técnica em local definido (com a distância máxima do técnico)', { contrato: 'sim', modelo: 'Serviços', refs: { 'Serviços': '9.35' }, opcoes: MANTER }),
    item('OBR-15', OBR, 'Fazer a transição contratual com transferência de conhecimento, tecnologia e técnicas', { contrato: 'sim', modelo: 'Serviços', refs: { 'Serviços': '9.36' }, opcoes: MANTER }),
    item('OBR-16', OBR, 'Ceder ao contratante os direitos patrimoniais sobre o objeto', { contrato: 'sim', modelo: 'Serviços', refs: { 'Serviços': '9.37' }, opcoes: MANTER }),
  ];
})();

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

/** Modelo de contrato escolhido no item DCCA-00 ('' = ainda não escolhido). Igual a modeloDoChecklist (servidor). */
export function modeloDaLista(respostas: Record<string, RespostaChecklist> | undefined): string {
  const r = respostas?.['DCCA-00'];
  return r && MODELOS_CONTRATO_CHECKLIST.includes(r.r) ? r.r : '';
}

/** Modelo sugerido pelo objeto (a pessoa confirma). */
export function modeloSugerido(categoria: string, naturezaTic: string): string {
  const objeto = objetoDoChecklist(categoria, naturezaTic);
  return objeto === 'Compra' ? 'Compras' : objeto === 'Serviço' ? 'Serviços' : '';
}

/** Os itens que valem para esta lista (tipo, objeto, "Haverá contrato?" e modelo de contrato). */
export function itensDaLista(categoria: string, d: Pick<DadosChecklist, 'tipo' | 'contrato' | 'natureza_tic'> & { respostas?: Record<string, RespostaChecklist> }): ItemChecklist[] {
  const objeto = objetoDoChecklist(categoria, d.natureza_tic);
  const modelo = modeloDaLista(d.respostas);
  return CATALOGO_CHECKLIST.filter(
    (i) =>
      (!i.tipos.length || i.tipos.includes(d.tipo)) &&
      (!i.objeto || i.objeto === objeto) &&
      (!i.contrato || i.contrato === d.contrato) &&
      (!i.modelo || i.modelo === modelo),
  );
}

/** A resposta pede justificativa? (está em "justificar" ou foge do comum no modelo escolhido) */
export function precisaJustificativa(item: ItemChecklist, valor: string | undefined, modelo: string): boolean {
  if (!valor) return false;
  if (item.justificar.includes(valor)) return true;
  const comum = item.comum[modelo];
  return !!comum && valor !== comum;
}

/** Os campos que valem para a resposta dada (quando vazio = sempre). */
export const camposDaResposta = (item: ItemChecklist, valor: string | undefined) =>
  item.campos.filter((c) => !c.quando.length || c.quando.includes(valor ?? ''));

/** Resposta completa: uma das opções, com justificativa quando pedida e os campos preenchidos. Igual ao servidor. */
export function respostaCompleta(r: RespostaChecklist | undefined, item: ItemChecklist, modelo: string): boolean {
  if (!r) return false;
  const valor = r.r || '';
  if (item.opcoes.length && !item.opcoes.includes(valor)) return false;
  if (precisaJustificativa(item, valor, modelo) && r.j.trim() === '') return false;
  return camposDaResposta(item, valor).every((c) => (r.c?.[c.chave] ?? '').trim() !== '');
}

/** Quantos itens já estão respondidos, de quantos (só os que valem). */
export function progresso(categoria: string, d: DadosChecklist): { feitos: number; total: number } {
  const lista = itensDaLista(categoria, d);
  const modelo = modeloDaLista(d.respostas);
  return { feitos: lista.filter((i) => respostaCompleta(d.respostas[i.codigo], i, modelo)).length, total: lista.length };
}

/** O que falta para concluir ('' = nada). Igual à conferência do servidor. */
export function faltaParaConcluir(categoria: string, d: DadosChecklist): string {
  if (!d.tipo) return 'Escolha o tipo de contratação.';
  if (!d.contrato) return 'Responda se haverá contrato.';
  if (categoria === 'TIC' && !d.natureza_tic) return 'Informe se a contratação de TIC é compra ou serviço.';
  const { feitos, total } = progresso(categoria, d);
  const n = total - feitos;
  return n ? `Falta${n === 1 ? '' : 'm'} ${n} ${n === 1 ? 'item' : 'itens'}. Confira as justificativas pedidas e os campos a preencher.` : '';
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
