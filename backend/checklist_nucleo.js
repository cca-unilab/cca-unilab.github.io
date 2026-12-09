// CheckList da DAPC (lista de verificação do planejamento) — regras puras (sem APIs do Google).
// Roda no Apps Script (checklist.js) e nos testes do app. Regras: ESPECIFICACAO.md, seção 5.4 ("Tela CheckList da DAPC").
//
// O aparelho não grava a lista direto: pede ao servidor (ação "checklist"), que confere quem pede, guarda as respostas e,
// ao concluir, congela uma cópia do documento e marca o item "Lista de verificação" do Planejamento na Linha de produção.
// O catálogo abaixo é IGUAL ao de app/src/dominio/checklist.ts (um teste garante). Itens novos: o usuário pede (03/12/2026).

const VERSAO_CHECKLIST = '5 (dez/2026)';

/** Tipos de contratação (lista aberta: novos tipos entram aqui e em app/src/dominio/checklist.ts). */
const TIPOS_CHECKLIST = [
  'Pregão Eletrônico',
  'Pregão Eletrônico SRP',
  'Dispensa Eletrônica (valor)',
  'Dispensa Eletrônica (demais)',
  'Dispensa sem disputa',
  'Dispensa (Fundação de Apoio)',
  'Credenciamento',
];

/**
 * Catálogo (decidido em 03/12/2026; SAD e DCCA em 04/12/2026; DCCA por inciso e ME/EPP com inciso em 04/12/2026).
 * Cada item: código, bloco, texto, ajuda, tipos (vazio = todos), categorias (vazio = todas), objeto ('' | 'Compra' | 'Serviço'), contrato
 * ('' | 'sim' | 'nao'), modelo ('' = qualquer | 'Compras' | 'Serviços'), refs (número do inciso em cada modelo), opcoes
 * (respostas; vazio = só os campos), justificar (respostas que pedem justificativa), comum (a resposta comum em cada
 * modelo: outra resposta pede justificativa) e campos (o que se escreve; quando = com que respostas; opcoes = lista).
 * O texto do catálogo (de "const EQUIPE" até o fim da lista) é o mesmo em app/src/dominio/checklist.ts.
 */
const CATALOGO_CHECKLIST = (function () {
  function item(codigo, bloco, texto, extra) {
    const e = extra || {};
    return {
      codigo: codigo,
      bloco: bloco,
      texto: texto,
      ajuda: e.ajuda || '',
      tipos: e.tipos || [],
      categorias: e.categorias || [],
      objeto: e.objeto || '',
      contrato: e.contrato || '',
      modelo: e.modelo || '',
      refs: e.refs || {},
      opcoes: e.opcoes || ['Sim', 'Não', 'N/A'],
      justificar: e.justificar || (e.opcoes ? [] : ['Não']),
      comum: e.comum || {},
      campos: (e.campos || []).map(function (c) {
        return { chave: c.chave, rotulo: c.rotulo, quando: c.quando || [], opcoes: c.opcoes || [] };
      }),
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

const MAX_JUSTIFICATIVA_CHECKLIST = 1500;
const MAX_OBSERVACOES_CHECKLIST = 4000;
const MAX_CAMPO_CHECKLIST = 300;

/** Objeto da contratação pela categoria: Aquisição = Compra; Serviços e Engenharia = Serviço; TIC = o que a pessoa marca. */
function objetoDoChecklist(categoria, naturezaTic) {
  if (categoria === 'Aquisição') return 'Compra';
  if (categoria === 'Serviços' || categoria === 'Engenharia') return 'Serviço';
  if (categoria === 'TIC') return naturezaTic === 'Compra' || naturezaTic === 'Serviço' ? naturezaTic : '';
  return '';
}

/**
 * Modelo de termo de contrato da AGU (dez/2025), definido pelo objeto (decidido em 04/12/2026): Compra = Compras;
 * Serviço = Serviços; '' = ainda não se sabe (TIC sem compra/serviço). Os números dos itens da DCCA seguem o modelo.
 */
function modeloDoChecklist(objeto) {
  if (objeto === 'Compra') return 'Compras';
  if (objeto === 'Serviço') return 'Serviços';
  return '';
}

/** O item vale para esta lista? ctx: { tipo, categoria, objeto, contrato, modelo }. */
function itemAplicavelChecklist(item, ctx) {
  if (item.categorias.length && item.categorias.indexOf(ctx.categoria) === -1) return false;
  if (item.tipos.length && item.tipos.indexOf(ctx.tipo) === -1) return false;
  if (item.objeto && item.objeto !== ctx.objeto) return false;
  if (item.contrato && item.contrato !== ctx.contrato) return false;
  if (item.modelo && item.modelo !== ctx.modelo) return false;
  return true;
}

/** A resposta pede justificativa? (está em "justificar" ou foge do comum no modelo escolhido) */
function precisaJustificativaChecklist(item, valor, modelo) {
  if (!valor) return false;
  if (item.justificar.indexOf(valor) !== -1) return true;
  const comum = item.comum[modelo];
  return !!comum && valor !== comum;
}

/** Os campos que valem para a resposta dada (quando vazio = sempre). */
function camposDaRespostaChecklist(item, valor) {
  return item.campos.filter(function (c) { return !c.quando.length || c.quando.indexOf(valor) !== -1; });
}

/** Resposta completa: uma das opções, com justificativa quando pedida e os campos preenchidos. */
function respostaCompletaChecklist(resposta, item, modelo) {
  if (!resposta) return false;
  const valor = resposta.r || '';
  if (item.opcoes.length && item.opcoes.indexOf(valor) === -1) return false;
  if (precisaJustificativaChecklist(item, valor, modelo) && String(resposta.j || '').trim() === '') return false;
  const c = resposta.c || {};
  return camposDaRespostaChecklist(item, valor).every(function (campo) { return String(c[campo.chave] || '').trim() !== ''; });
}

/**
 * Quem pode editar (decidido em 03/12/2026): o titular e o suplente (integrante Administrativo da ficha), qualquer
 * pessoa da CCA e a Coordenação. Os demais só leem. Os mesmos podem reabrir. papel: rótulo que vai no histórico.
 */
function papelNoChecklist(ctx, ficha) {
  const nome = String(ctx.usuario || '').trim();
  if (nome && ficha && nome === ficha.integrante_titular) return 'Titular';
  if (nome && ficha && nome === ficha.integrante_suplente) return 'Suplente';
  if (ctx.coordena) return 'Coordenação';
  if (ctx.areas.indexOf('CCA') !== -1) return 'CCA';
  return '';
}

function erroChecklist(msg, codigo) {
  return codigo ? { ok: false, erro: msg, codigo: codigo } : { ok: false, erro: msg };
}

function textoChecklist(t, max) {
  return String(t === null || t === undefined ? '' : t).trim().slice(0, max);
}

/**
 * Respostas aceitas: só códigos do catálogo e opções do item; a justificativa só fica quando o item pode pedi-la; ficam
 * só os campos da resposta dada (e, nos campos com lista, só valores da lista). Item só de campos: guardado se tiver algo.
 */
function respostasLimpas(recebidas) {
  const limpas = {};
  Object.keys(recebidas && typeof recebidas === 'object' ? recebidas : {}).forEach(function (codigo) {
    const item = CATALOGO_CHECKLIST.filter(function (i) { return i.codigo === codigo; })[0];
    if (!item) return;
    const r = recebidas[codigo] || {};
    const valor = item.opcoes.indexOf(r.r) !== -1 ? r.r : '';
    if (item.opcoes.length && !valor) return;
    const podeJustificar = item.justificar.indexOf(valor) !== -1 || Object.keys(item.comum).length > 0;
    const limpa = { r: valor, j: podeJustificar ? textoChecklist(r.j, MAX_JUSTIFICATIVA_CHECKLIST) : '' };
    const campos = camposDaRespostaChecklist(item, valor);
    if (campos.length) {
      const recebidos = r.c && typeof r.c === 'object' ? r.c : {};
      limpa.c = {};
      campos.forEach(function (campo) {
        const v = textoChecklist(recebidos[campo.chave], MAX_CAMPO_CHECKLIST);
        limpa.c[campo.chave] = campo.opcoes.length && campo.opcoes.indexOf(v) === -1 ? '' : v;
      });
    }
    if (!item.opcoes.length && !campos.some(function (campo) { return limpa.c[campo.chave]; })) return;
    limpas[codigo] = limpa;
  });
  return limpas;
}

/** Histórico: só a última "edição" de cada pessoa; conclusões e reaberturas ficam todas (até 60). */
function comHistoricoChecklist(historico, ctx, papel, acao) {
  const lista = (historico || []).filter(function (h) { return !(acao === 'edição' && h.acao === 'edição' && h.nome === ctx.usuario); });
  lista.push({ nome: ctx.usuario, papel: papel, acao: acao, data: ctx.agora });
  return lista.slice(-60);
}

function contextoDaLista(c, ficha, registro) {
  const objeto = objetoDoChecklist(c.categoria, registro.natureza_tic);
  return { tipo: registro.tipo, categoria: c.categoria, contrato: registro.contrato, objeto: objeto, modelo: modeloDoChecklist(objeto) };
}

/** O que falta para concluir ('' = nada). */
function problemaParaConcluirChecklist(c, registro) {
  if (!registro.tipo) return 'Escolha o tipo de contratação.';
  if (!registro.contrato) return 'Responda se haverá contrato.';
  if (c.categoria === 'TIC' && !registro.natureza_tic) return 'Informe se a contratação de TIC é compra ou serviço.';
  const ctx = contextoDaLista(c, null, registro);
  const faltam = CATALOGO_CHECKLIST.filter(function (i) {
    return itemAplicavelChecklist(i, ctx) && !respostaCompletaChecklist(registro.respostas[i.codigo], i, ctx.modelo);
  });
  if (!faltam.length) return '';
  return 'Faltam ' + faltam.length + (faltam.length === 1 ? ' item' : ' itens') + ': ' +
    faltam.slice(0, 6).map(function (i) { return i.codigo; }).join(', ') + (faltam.length > 6 ? '…' : '') +
    '. Confira as justificativas pedidas e os campos a preencher.';
}

/** Cópia congelada do documento na conclusão (o futuro PDF sai dela; mudar o catálogo não muda listas concluídas). */
function documentoDoChecklist(c, ficha, registro, papel, ctx) {
  const lista = contextoDaLista(c, ficha, registro);
  const blocos = [];
  CATALOGO_CHECKLIST.filter(function (i) { return itemAplicavelChecklist(i, lista); }).forEach(function (i) {
    let bloco = blocos.length && blocos[blocos.length - 1].titulo === i.bloco ? blocos[blocos.length - 1] : null;
    if (!bloco) {
      bloco = { titulo: i.bloco, itens: [] };
      blocos.push(bloco);
    }
    const r = registro.respostas[i.codigo];
    bloco.itens.push({
      codigo: i.codigo, ref: i.refs[lista.modelo] || '', texto: i.texto, r: r.r, j: r.j || '',
      campos: camposDaRespostaChecklist(i, r.r).map(function (campo) { return { rotulo: campo.rotulo, valor: (r.c || {})[campo.chave] || '' }; }),
    });
  });
  return {
    versao: VERSAO_CHECKLIST,
    demanda: {
      pgc: c.pgc, objeto: c.objeto, categoria: c.categoria, modalidade: ficha ? ficha.modalidade : '',
      processo: ficha ? ficha.processo_contratacao || ficha.processo_origem : '', ud: ficha ? ficha.ud : '',
      titular: ficha ? ficha.integrante_titular : '', suplente: ficha ? ficha.integrante_suplente : '',
      tipo: registro.tipo, contrato: registro.contrato, natureza_tic: c.categoria === 'TIC' ? registro.natureza_tic : '',
      modelo_contrato: lista.modelo ? lista.modelo + ' (AGU, dezembro/2025)' : '',
    },
    blocos: blocos,
    observacoes: registro.observacoes,
    conclusao: { nome: ctx.usuario, papel: papel, data: ctx.agora },
  };
}

/** Junta o que veio da tela com o registro (ou começa um). */
function registroComDados(ctx, c, antes, req) {
  const base = antes || {
    id: c.id, ano: c.ano, situacao: 'preenchimento', tipo: '', contrato: '', natureza_tic: '', respostas: {}, observacoes: '',
    historico: [], concluido_por: '', papel_conclusao: '', concluido_em: '', documento: {}, criado_em: ctx.agora, atualizado_em: ctx.agora,
  };
  const r = {};
  Object.keys(base).forEach(function (k) { r[k] = base[k]; });
  r.tipo = TIPOS_CHECKLIST.indexOf(req.tipo) !== -1 ? req.tipo : '';
  r.contrato = req.contrato === 'sim' || req.contrato === 'nao' ? req.contrato : '';
  r.natureza_tic = req.natureza_tic === 'Compra' || req.natureza_tic === 'Serviço' ? req.natureza_tic : '';
  r.respostas = respostasLimpas(req.respostas);
  r.observacoes = textoChecklist(req.observacoes, MAX_OBSERVACOES_CHECKLIST);
  r.atualizado_em = ctx.agora;
  return r;
}

const OPERACOES_CHECKLIST = {
  /** Gravação automática das respostas (a tela manda a lista inteira). */
  salvar: function (ctx, req, c, ficha, antes, papel) {
    if (antes && antes.situacao === 'concluido') return erroChecklist('Esta lista já foi concluída. Reabra-a para editar.');
    const novo = registroComDados(ctx, c, antes, req);
    novo.historico = comHistoricoChecklist(novo.historico, ctx, papel, 'edição');
    ctx.banco.gravar('checklists', novo);
    return { ok: true, checklist: novo };
  },

  /** Grava, confere se está tudo respondido, congela a cópia e marca o item "Lista de verificação" da Linha. */
  concluir: function (ctx, req, c, ficha, antes, papel) {
    if (antes && antes.situacao === 'concluido') return erroChecklist('Esta lista já está concluída.');
    const novo = registroComDados(ctx, c, antes, req);
    const falta = problemaParaConcluirChecklist(c, novo);
    if (falta) return erroChecklist(falta);
    novo.situacao = 'concluido';
    novo.historico = comHistoricoChecklist(novo.historico, ctx, papel, 'conclusão');
    novo.concluido_por = ctx.usuario;
    novo.papel_conclusao = papel;
    novo.concluido_em = ctx.agora;
    novo.documento = documentoDoChecklist(c, ficha, novo, papel, ctx);
    ctx.banco.gravar('checklists', novo);
    const linha = ctx.marcarLista ? ctx.marcarLista(c.id, true) : null;
    return { ok: true, checklist: novo, marcou_linha: !!linha, linha: linha ? linha.linha : undefined, automaticas: linha ? linha.automaticas : [] };
  },

  /** Volta para "em preenchimento" (as respostas ficam). Desmarca o item da Linha, se foi o CheckList que marcou. */
  reabrir: function (ctx, req, c, ficha, antes, papel) {
    if (!antes || antes.situacao !== 'concluido') return erroChecklist('Esta lista não está concluída.');
    const novo = {};
    Object.keys(antes).forEach(function (k) { novo[k] = antes[k]; });
    novo.situacao = 'preenchimento';
    novo.concluido_por = '';
    novo.papel_conclusao = '';
    novo.concluido_em = '';
    novo.documento = {};
    novo.historico = comHistoricoChecklist(antes.historico, ctx, papel, 'reabertura');
    novo.atualizado_em = ctx.agora;
    ctx.banco.gravar('checklists', novo);
    const linha = ctx.marcarLista ? ctx.marcarLista(c.id, false) : null;
    return { ok: true, checklist: novo, desmarcou_linha: !!linha, linha: linha ? linha.linha : undefined };
  },
};

/**
 * Ação "checklist" { op: 'salvar' | 'concluir' | 'reabrir', contratacao, tipo, contrato, natureza_tic, respostas, observacoes }.
 * ctx: { banco, coordena, areas, usuario (nome), agora, hoje, marcarLista(contratacao, ligar) }.
 */
function executarChecklist(ctx, req) {
  if (!Object.prototype.hasOwnProperty.call(OPERACOES_CHECKLIST, String(req.op))) return erroChecklist('Operação desconhecida.');
  const c = ctx.banco.listar('contratacoes').filter(function (x) { return x.id === req.contratacao; })[0];
  if (!c) return erroChecklist('Demanda não encontrada.');
  const ficha = ctx.banco.listar('fichas').filter(function (x) { return x.id === c.id; })[0] || null;
  const papel = papelNoChecklist(ctx, ficha);
  if (!papel) return erroChecklist('Somente leitura: editam esta lista o titular, o suplente, a CCA e a Coordenação.', 403);
  const antes = ctx.banco.listar('checklists').filter(function (x) { return x.id === c.id; })[0] || null;
  return OPERACOES_CHECKLIST[req.op](ctx, req, c, ficha, antes, papel);
}

/* ---------------- Relatório (PDF) — formato aprovado em 04/12/2026 ---------------- */

const CABECALHO_RELATORIO_CHECKLIST = [
  'UNIVERSIDADE DA INTEGRAÇÃO INTERNACIONAL DA LUSOFONIA AFRO-BRASILEIRA – UNILAB',
  'Pró-Reitoria de Administração e Infraestrutura – Proadi',
  'Coordenação de Contratações e Aquisições – CCA',
  'Divisão de Apoio e Acompanhamento do Planejamento das Contratações Comuns – DAPC',
];

/** Seções do relatório: cada bloco do catálogo vai para uma delas (a Ata fica com a SAD). */
const SECOES_RELATORIO_CHECKLIST = [
  { titulo: 'Para a SAD', sub: 'edital e aviso', blocos: ['SAD (edital e aviso)', 'Ata de registro de preços'] },
  { titulo: 'Para a DCCA', sub: 'minuta do contrato', blocos: ['DCCA (minuta do contrato)', 'DCCA (obrigações do contratado)'], dcca: true },
  { titulo: 'Verificações do planejamento', sub: 'DAPC', blocos: ['Equipe de planejamento', 'Estudo Técnico Preliminar', 'Fundação de apoio', 'Termo de Referência'], plan: true },
];

function escHtmlChecklist(t) {
  return String(t === null || t === undefined ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Data e hora de Fortaleza (UTC−3, sem horário de verão) a partir do ISO gravado: "03/12/2026 15:42". */
function dataHoraChecklist(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso || '');
  const f = new Date(d.getTime() - 3 * 3600 * 1000);
  const dois = function (n) { return (n < 10 ? '0' : '') + n; };
  return dois(f.getUTCDate()) + '/' + dois(f.getUTCMonth() + 1) + '/' + f.getUTCFullYear() + ' ' + dois(f.getUTCHours()) + ':' + dois(f.getUTCMinutes());
}

/** "9.20 a 9.23" → { prefixo: '9', ini: 20, fim: 23 } (null se não for número de item). */
function faixaDoItemChecklist(ref) {
  const m = /^(\d+(?:\.\d+)*)\.(\d+)(?: a \1\.(\d+))?$/.exec(String(ref || '').trim());
  return m ? { prefixo: m[1], ini: Number(m[2]), fim: Number(m[3] || m[2]) } : null;
}

/**
 * Linha-resumo das obrigações para a DCCA: "manter 9.24 a 9.26 e 9.28 · excluir 9.14 a 9.23 e 9.27".
 * Junta em faixa só itens seguidos com a mesma resposta e números consecutivos.
 */
function resumoObrigacoesChecklist(itens) {
  const grupos = { Manter: [], Excluir: [] };
  itens.forEach(function (i) {
    const g = grupos[i.r];
    if (!g) return;
    const f = faixaDoItemChecklist(i.ref);
    const ult = g[g.length - 1];
    if (f && ult && ult.f && ult.seguido && ult.f.prefixo === f.prefixo && ult.f.fim + 1 === f.ini) {
      ult.f = { prefixo: f.prefixo, ini: ult.f.ini, fim: f.fim };
    } else {
      g.push({ f: f, ref: i.ref });
    }
    Object.keys(grupos).forEach(function (k) { grupos[k].forEach(function (x) { x.seguido = k === i.r; }); });
  });
  const texto = function (g) {
    const partes = [];
    g.forEach(function (x) {
      if (!x.f) return partes.push(x.ref);
      const p = x.f.prefixo + '.';
      if (x.f.fim === x.f.ini) partes.push(p + x.f.ini);
      else if (x.f.fim === x.f.ini + 1 && x.ref.indexOf(' a ') === -1) partes.push(p + x.f.ini, p + x.f.fim);
      else partes.push(p + x.f.ini + ' a ' + p + x.f.fim);
    });
    return partes.length > 1 ? partes.slice(0, -1).join(', ') + ' e ' + partes[partes.length - 1] : partes.join('');
  };
  const out = [];
  if (grupos.Manter.length) out.push('manter ' + texto(grupos.Manter));
  if (grupos.Excluir.length) out.push('excluir ' + texto(grupos.Excluir));
  return out.join(' · ');
}

/** Nome do arquivo: "CheckList PGC 58-2026.pdf" (sem caracteres que o Windows recusa). */
function nomeDoRelatorioChecklist(documento, id) {
  const pgc = String((documento.demanda || {}).pgc || id || '').replace(/[\\/:*?"<>|]+/g, '-').trim();
  return 'CheckList ' + (pgc ? 'PGC ' + pgc : 'DAPC') + '.pdf';
}

/**
 * HTML do relatório (o servidor converte em PDF). Sai da cópia congelada (documento) e do histórico (quem mais preencheu).
 * Estilos em linha: o conversor de PDF do Google ignora parte do CSS em <style>.
 */
function htmlDoRelatorioChecklist(documento, historico) {
  const d = documento.demanda || {};
  const e = escHtmlChecklist;
  const BORDA = 'border:1px solid #9a9a9a;padding:4px 6px;vertical-align:top;font-size:10pt;';
  const TAB = 'width:100%;border-collapse:collapse;margin:0 0 4px 0;';
  const H2 = 'font-size:11.5pt;margin:14px 0 6px 0;padding:4px 7px;background:#ececec;border-left:3px solid #000;';
  const H3 = 'font-size:9.5pt;margin:10px 0 4px 0;color:#333;';
  const TH = BORDA + 'background:#ececec;font-size:8.5pt;text-align:left;';
  const RESP = BORDA + 'width:150px;font-weight:bold;';
  const NUM = BORDA + 'width:70px;';
  const N = BORDA + 'width:34px;';

  const linhaId = function (rot, valor) {
    return valor ? '<tr><td style="' + BORDA + 'background:#f4f4f4;font-weight:bold;width:32%;">' + e(rot) + '</td><td style="' + BORDA + '">' + e(valor) + '</td></tr>' : '';
  };
  const resposta = function (i) {
    const extras = (i.campos || []).filter(function (c) { return c.valor; });
    const soCampos = !i.r && extras.length === 1;
    const topo = i.r ? e(i.r) : soCampos ? e(extras[0].valor) : '';
    const notas = (soCampos ? [] : extras.map(function (c) { return e(String(c.rotulo).replace(/\s*\(ex\.:[^)]*\)/, '')) + ': ' + e(c.valor); }));
    if (i.j) notas.push(e(i.j));
    return '<td style="' + RESP + '">' + topo +
      (notas.length ? '<div style="margin-top:3px;padding-left:6px;border-left:2px solid #bbb;font-style:italic;color:#333;font-weight:normal;">' + notas.join('<br>') + '</div>' : '') + '</td>';
  };

  const contrato = d.contrato === 'sim' ? 'Sim' + (d.modelo_contrato ? ' · modelo ' + d.modelo_contrato : '') : d.contrato === 'nao' ? 'Não' : '';
  const integrantes = [d.titular ? d.titular + ' (titular)' : '', d.suplente ? d.suplente + ' (suplente)' : ''].filter(Boolean).join(' · ');
  const partes = [];
  partes.push('<div style="text-align:center;font-family:\'Times New Roman\',serif;font-weight:bold;font-size:10pt;border-bottom:1.5px solid #000;padding-bottom:6px;">' +
    CABECALHO_RELATORIO_CHECKLIST.map(function (l) { return '<div>' + e(l) + '</div>'; }).join('') + '</div>');
  partes.push('<div style="text-align:center;font-family:\'Times New Roman\',serif;font-size:14pt;font-weight:bold;margin:12px 0 2px 0;">Lista de Verificação do Planejamento da Contratação</div>');
  partes.push('<div style="text-align:center;font-size:8.5pt;color:#444;margin-bottom:8px;">Versão do catálogo: ' + e(documento.versao) + '</div>');
  partes.push('<div style="' + H2 + '">1. Identificação</div><table style="' + TAB + '">' +
    linhaId('Processo SEI', d.processo) + linhaId('Objeto', d.objeto) +
    linhaId('Categoria · PGC', [d.categoria + (d.natureza_tic ? ' (' + d.natureza_tic.toLowerCase() + ')' : ''), d.pgc ? 'PGC ' + d.pgc : ''].filter(Boolean).join(' · ')) +
    linhaId('Tipo de contratação', d.tipo) + linhaId('Haverá termo de contrato', contrato) +
    linhaId('Unidade demandante', d.ud) + linhaId('Integrante administrativo', integrantes) + '</table>');

  let numSecao = 1;
  SECOES_RELATORIO_CHECKLIST.forEach(function (sec) {
    // Na ordem da seção (no catálogo a Ata vem antes do bloco da SAD)
    const blocos = sec.blocos.map(function (t) { return (documento.blocos || []).filter(function (b) { return b.titulo === t; })[0]; })
      .filter(Boolean);
    if (!blocos.length) return;
    numSecao += 1;
    let n = 0;
    const sub = sec.dcca && d.modelo_contrato ? 'minuta do contrato · modelo de ' + d.modelo_contrato : sec.sub;
    partes.push('<div style="' + H2 + '">' + numSecao + '. ' + e(sec.titulo) + ' <span style="font-weight:normal;color:#333;">— ' + e(sub) + '</span></div>');
    const plan = !!sec.plan;
    const obrigacoes = blocos.filter(function (b) { return b.titulo === 'DCCA (obrigações do contratado)'; })[0];
    const resumo = obrigacoes ? resumoObrigacoesChecklist(obrigacoes.itens) : '';
    if (resumo) partes.push('<div style="margin:0 0 6px 0;padding:5px 8px;border:1px solid #9a9a9a;background:#fafafa;font-size:10pt;"><b>Obrigações do contratado:</b> ' + e(resumo) + '</div>');
    blocos.forEach(function (b, k) {
      const titulo = b.titulo === 'DCCA (obrigações do contratado)' ? 'Obrigações do contratado' : b.titulo;
      if (k > 0 || plan) partes.push('<div style="' + H3 + '">' + e(titulo.toUpperCase()) + '</div>');
      const cabeca = k > 0 || plan ? '' : sec.dcca
        ? '<tr><th style="' + TH + 'width:70px;">Item da minuta</th><th style="' + TH + '">Assunto</th><th style="' + TH + 'width:150px;">Resposta</th></tr>'
        : '<tr><th style="' + TH + 'width:34px;">Item</th><th style="' + TH + '">Verificação</th><th style="' + TH + 'width:150px;">Resposta</th></tr>';
      partes.push('<table style="' + TAB + '">' + cabeca + b.itens.map(function (i) {
        n += 1;
        const rotulo = sec.dcca ? '<td style="' + NUM + '">' + e(i.ref || '—') + '</td>' : '<td style="' + N + '">' + numSecao + '.' + n + '</td>';
        return '<tr>' + rotulo + '<td style="' + BORDA + '">' + e(i.texto) + '</td>' + resposta(i) + '</tr>';
      }).join('') + '</table>');
    });
  });

  numSecao += 1;
  partes.push('<div style="' + H2 + '">' + numSecao + '. Observações</div><div style="font-size:10pt;white-space:pre-wrap;">' +
    (documento.observacoes ? e(documento.observacoes) : 'Sem observações.') + '</div>');

  const conc = documento.conclusao || {};
  const outros = {};
  (historico || []).forEach(function (h) {
    if (h.acao === 'edição' && h.nome && h.nome !== conc.nome && (!h.data || !conc.data || h.data <= conc.data)) outros[h.nome] = h;
  });
  const tambem = Object.keys(outros).map(function (k) {
    const h = outros[k];
    return e(h.nome) + (h.papel ? ' (' + e(String(h.papel).toLowerCase()) + ')' : '') + (h.data ? ', última edição em ' + e(dataHoraChecklist(h.data).slice(0, 10)) : '');
  });
  const DC = 'border:0;padding:2px 8px 2px 0;font-size:10pt;vertical-align:top;';
  const R = '<div style="font-size:7.5pt;color:#444;">';
  partes.push('<div style="margin-top:16px;border:1px solid #000;padding:8px 10px;">' +
    '<div style="font-size:10pt;margin-bottom:6px;">Declaro que realizei as verificações acima no processo identificado, com base nos documentos constantes dos autos até a data de conclusão desta lista.</div>' +
    '<table style="width:100%;border-collapse:collapse;"><tr>' +
    '<td style="' + DC + '">' + R + 'CONCLUÍDO POR</div>' + e(conc.nome) + '</td>' +
    '<td style="' + DC + '">' + R + 'ATUAÇÃO NO PROCESSO</div>' + e(conc.papel) + '</td>' +
    '<td style="' + DC + '">' + R + 'DATA E HORA DA CONCLUSÃO</div>' + e(dataHoraChecklist(conc.data)) + '</td></tr></table>' +
    (tambem.length ? '<div style="margin-top:5px;font-size:8.5pt;color:#333;">Também preencheram: ' + tambem.join('; ') + '.</div>' : '') + '</div>');
  partes.push('<div style="margin-top:12px;padding-top:4px;border-top:1px solid #bbb;font-size:7.5pt;color:#555;">Gerado pelo Sistema CCA · DAPC/CCA/Unilab</div>');

  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + e(nomeDoRelatorioChecklist(documento, '')) + '</title></head>' +
    '<body style="font-family:Arial,sans-serif;font-size:10pt;color:#000;margin:0;">' + partes.join('') + '</body></html>';
}

/**
 * Ação "checklist_pdf" { contratacao }: todos podem baixar (todos veem tudo). Só lista concluída (sai da cópia congelada).
 * Devolve { ok, nome, html }; checklist.js converte o HTML em PDF.
 */
function relatorioDoChecklist(ctx, req) {
  const r = ctx.banco.listar('checklists').filter(function (x) { return x.id === req.contratacao; })[0];
  if (!r) return erroChecklist('Lista não encontrada.');
  if (r.situacao !== 'concluido' || !r.documento || !r.documento.blocos) return erroChecklist('O PDF sai quando a lista estiver concluída.');
  return { ok: true, nome: nomeDoRelatorioChecklist(r.documento, r.id), html: htmlDoRelatorioChecklist(r.documento, r.historico) };
}

if (typeof module !== 'undefined') {
  module.exports = {
    VERSAO_CHECKLIST: VERSAO_CHECKLIST,
    TIPOS_CHECKLIST: TIPOS_CHECKLIST,
    CATALOGO_CHECKLIST: CATALOGO_CHECKLIST,
    objetoDoChecklist: objetoDoChecklist,
    itemAplicavelChecklist: itemAplicavelChecklist,
    executarChecklist: executarChecklist,
    relatorioDoChecklist: relatorioDoChecklist,
    resumoObrigacoesChecklist: resumoObrigacoesChecklist,
    dataHoraChecklist: dataHoraChecklist,
  };
}
