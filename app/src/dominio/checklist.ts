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
  /** Vazio = vale para todas as categorias da demanda (ex.: ['TIC']). */
  categorias: string[];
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
  categorias?: string[];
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
      categorias: e.categorias ?? [],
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
  const SO_DISPENSA_VALOR = ['Dispensa Eletrônica (valor)'];
  const SO_DISPENSAS = ['Dispensa Eletrônica (valor)', 'Dispensa Eletrônica (demais)', 'Dispensa sem disputa', 'Dispensa (Fundação de Apoio)'];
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
    item('TR-10', TR, 'O TR informa expressamente se haverá termo de contrato ou instrumento substituto?'),

    // Bloco SAD na ordem do "Roteiro dos apontamentos recorrentes para saneamento prévio da DAPC" (SAD; 2ª versão em 09/12/2026)
    // Seção do objeto
    item('SAD-02', SAD, 'A unidade de medida da tabela de itens é compatível com a do CATMAT/CATSER adotado, o código está ativo no catálogo do Compras.gov.br e a descrição do item condiz com a do código?', { ajuda: 'Se a unidade de medida mudar, recalcular a quantidade, a requisição mínima e os valores.' }),
    item('SAD-06', SAD, 'Os valores estão consistentes: valor unitário com no máximo duas casas decimais, total de cada item igual à quantidade × valor unitário já arredondado, valor global igual à soma dos itens, e o mesmo valor da contratação no item 10.1 do TR, em algarismos e por extenso?', { ajuda: 'Na planilha (Excel), arredondar o valor unitário para duas casas (ARRED(valor; 2)) antes de multiplicar pela quantidade, para os valores mostrados serem os mesmos usados nos cálculos.' }),
    item('SAD-01', SAD, 'A tabela de itens é sintética: um só campo para a quantidade e um só para o valor unitário de cada item, valor total em coluna própria, sem células mescladas e, no SRP, com a requisição mínima por pedido preenchida?'),
    item('SAD-14', SAD, 'Nenhum grupo é formado por um único item?', { ajuda: 'O sistema não agrupa item único: um grupo precisa de pelo menos 2 itens.' }),
    item('SAD-15', SAD, 'A numeração dos itens e as quantidades são números inteiros (1, 2, 3, sem subitens como 1.1 e sem frações ou decimais)?', { ajuda: 'O sistema não aceita fração nem decimais. Se necessário, trocar a unidade de medida.' }),
    item('SAD-07', SAD, 'O critério de julgamento está definido no TR (menor preço por item, por grupo ou maior desconto)?', { tipos: SO_DISPENSA_VALOR }),
    item('SAD-16', SAD, 'Consta no processo se a contratação é ou não do Programa de Aceleração do Crescimento (PAC)?'),
    // Seção requisitos da contratação
    item('SAD-04', SAD, 'Foi verificado se se aplica algum critério de sustentabilidade do Guia Nacional de Contratações Sustentáveis, próprio do objeto (e não só genérico)?', { ajuda: 'Guia em www.gov.br/secretariageral/pt-br/cnods (Cursos, cartilhas e materiais).' }),
    item('SAD-03', SAD, 'Tratamento exclusivo para ME/EPP nos itens ou grupos de até R$ 130.984,20: foi aplicado ou afastado?', {
      ajuda: 'Se afastado: indicar o inciso do art. 10 do Decreto nº 8.538/2015 e os itens. No inciso II, a contratação não é vantajosa quando o preço fica acima da referência ou a natureza do objeto é incompatível com os benefícios.',
      opcoes: ['Aplicado', 'Afastado', 'N/A'],
      campos: [
        { chave: 'itens_aplicado', rotulo: 'Itens ou grupos com exclusividade', quando: ['Aplicado'] },
        { chave: 'inciso', rotulo: 'Inciso do art. 10 do Decreto nº 8.538/2015', quando: ['Afastado'], opcoes: INCISOS_ART10 },
        { chave: 'itens_afastado', rotulo: 'Itens ou grupos em que foi afastado', quando: ['Afastado'] },
      ],
    }),
    item('SAD-08', SAD, 'Cota reservada para ME/EPP nos bens de natureza divisível com valor acima de R$ 130.984,20: foi aplicada? Se não, há justificativa no TR?', {
      objeto: 'Compra',
      opcoes: ['Aplicada', 'Não aplicada', 'N/A'],
      justificar: ['Não aplicada'],
      campos: [{ chave: 'itens', rotulo: 'Itens com cota reservada', quando: ['Aplicada'] }],
    }),
    item('SAD-09', SAD, 'Se há critérios de aceitabilidade ou exigência de catálogos, laudos ou outros documentos técnicos ou legais, o TR diz a quais itens se aplica cada exigência, a forma de comprovação e o momento de apresentação?'),
    item('SAD-17', SAD, 'Se há exigência de amostra, foram indicados a forma de comprovação, o momento de apresentação e os critérios objetivos de avaliação?'),
    item('SAD-10', SAD, 'Margem de preferência: algum item está sujeito a ela, conforme as Resoluções da CIIA ou da CICS?', {
      ajuda: 'Resoluções em www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/resolucoes. Item com margem dentro de um grupo: todos os itens do grupo precisam ter a margem; se não tiverem e o benefício for imprescindível, desagrupar o item.',
      opcoes: ['Há margem', 'Não há margem'],
      campos: [
        { chave: 'resolucao', rotulo: 'Resolução e itens', quando: ['Há margem'] },
        { chave: 'tipo', rotulo: 'Margem', quando: ['Há margem'], opcoes: ['Normal', 'Adicional', 'Normal e adicional'] },
        { chave: 'percentual', rotulo: 'Percentuais e condições', quando: ['Há margem'] },
        { chave: 'grupo', rotulo: 'Item com margem e grupos', quando: ['Há margem'], opcoes: ['Não está em grupo', 'Todo o grupo tem margem', 'Item desagrupado', 'Mantido no grupo (benefício avaliado)'] },
      ],
    }),
    // Seção modelo de execução do objeto
    item('SAD-11', SAD, 'O local de entrega considerou a logística de recebimento e o local de uso dos bens, com os serviços associados quando houver (adequação do ambiente, instalação, montagem, testes e treinamento)?', { objeto: 'Compra' }),
    item('SAD-18', SAD, 'Havendo mais de um local de entrega, foram indicados os itens e as quantidades de cada local?', { objeto: 'Compra' }),
    item('SAD-12', SAD, 'Com instrumento substituto do contrato: a entrega será imediata e integral, sem obrigações futuras do contratado (garantia, assistência técnica ou outros serviços acessórios)?', { contrato: 'nao' }),
    item('SAD-19', SAD, 'Dispensa com instrumento substituto: o TR traz os anexos "Regras Aplicáveis ao Instrumento Substitutivo ao Contrato" e "Termo de Ciência e Concordância", ajustados, e no "Modelo de Gestão do Contrato" as referências a contrato foram completadas com "ou instrumento equivalente ao contrato"?', { tipos: SO_DISPENSAS, contrato: 'nao' }),
    // Seção forma e critérios de seleção do fornecedor
    item('SAD-13', SAD, 'Se o TR exige que os índices econômicos sejam atestados por declaração de profissional habilitado da área contábil, essa exigência está justificada?'),
    // Validade da pesquisa de mercado
    item('SAD-20', SAD, 'Painel de Preços: os preços com homologação perto de 1 ano (ou mais) foram avaliados e, se preciso, atualizados por índice, mesmo dentro da validade da pesquisa?', { ajuda: 'IN SEGES/ME nº 65/2021, art. 5º, inciso I.' }),
    item('SAD-05', SAD, 'Sites especializados e fornecedores: nenhuma cotação terá mais de 6 meses na data prevista do edital e, se a pesquisa foi atualizada, os valores foram revistos no TR?', { ajuda: 'No SRP, aproveitar o prazo da IRP para atualizar a pesquisa.' }),
    // Serviços com dedicação de mão de obra (N/A quando não houver dedicação de mão de obra)
    item('SAD-21', SAD, 'Serviço contínuo com valor anual acima de R$ 330.000,00: há manifestação sobre a aplicação do Decreto nº 9.450/2018?', { objeto: 'Serviço', ajuda: 'Serviços com dedicação de mão de obra. Marque N/A se não houver dedicação de mão de obra ou se o valor anual for menor.' }),
    item('SAD-22', SAD, 'O TR e o ETP informam se foi observado o Manual de procedimentos de segurança do trabalho para empresas contratadas/terceirizadas pela Unilab?', { objeto: 'Serviço', ajuda: 'Serviços com dedicação de mão de obra. Marque N/A se não houver.' }),
    item('SAD-23', SAD, 'A planilha de custos e formação de preços está clara, confere com o mapa de preços e foi juntada em Excel, com a convenção coletiva usada nos autos?', { objeto: 'Serviço', ajuda: 'Serviços com dedicação de mão de obra. Marque N/A se não houver.' }),
    // Contratações de TIC
    item('SAD-24', SAD, 'O TR informa se a licitação será restrita a empresas que cumprem o Processo Produtivo Básico (Lei nº 8.248/1991, art. 3º, § 3º) e se haverá prova de conceito, com critérios objetivos de avaliação?', { categorias: ['TIC'] }),

    item('ATA-01', ATA, 'O TR prevê a possibilidade de prorrogação da vigência da ata (1 ano, prorrogável por igual período, desde que o preço continue vantajoso)?', { ajuda: 'Lei nº 14.133/2021, art. 84.', tipos: SO_SRP }),
    item('ATA-02', ATA, 'A renovação dos quantitativos em caso de prorrogação da ata foi analisada no planejamento e, se adotada, está prevista no TR?', { ajuda: 'Ver o PARECER n. 00015/2024/CPLC/SUBCONSU/PGF/AGU e o PARECER n. 00075/2024/DECOR/CGU/AGU (NUP 71000.062490/2024-61, seq. 58 e 61).', tipos: SO_SRP }),
    item('ATA-03', ATA, 'Abrangência regional para aceitar órgãos participantes na IRP (pela pesquisa de mercado e pelas características do fornecimento)', { tipos: SO_SRP, opcoes: ['Região metropolitana/Maciço de Baturité', 'Estadual', 'Nacional'] }),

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

/**
 * Modelo de termo de contrato da AGU (dez/2025), definido pelo objeto (decidido em 04/12/2026): Compra = Compras;
 * Serviço = Serviços; '' = ainda não se sabe (TIC sem compra/serviço). Igual a modeloDoChecklist (servidor).
 */
export function modeloDoContrato(categoria: string, naturezaTic: string): string {
  const objeto = objetoDoChecklist(categoria, naturezaTic);
  return objeto === 'Compra' ? 'Compras' : objeto === 'Serviço' ? 'Serviços' : '';
}

/** Os itens que valem para esta lista (tipo, objeto, "Haverá contrato?" e modelo de contrato). */
export function itensDaLista(categoria: string, d: Pick<DadosChecklist, 'tipo' | 'contrato' | 'natureza_tic'>): ItemChecklist[] {
  const objeto = objetoDoChecklist(categoria, d.natureza_tic);
  const modelo = modeloDoContrato(categoria, d.natureza_tic);
  return CATALOGO_CHECKLIST.filter(
    (i) =>
      (!i.tipos.length || i.tipos.includes(d.tipo)) &&
      (!i.categorias.length || i.categorias.includes(categoria)) &&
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
  const modelo = modeloDoContrato(categoria, d.natureza_tic);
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
