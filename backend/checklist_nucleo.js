// CheckList da DAPC (lista de verificação do planejamento) — regras puras (sem APIs do Google).
// Roda no Apps Script (checklist.js) e nos testes do app. Regras: ESPECIFICACAO.md, seção 5.4 ("Tela CheckList da DAPC").
//
// O aparelho não grava a lista direto: pede ao servidor (ação "checklist"), que confere quem pede, guarda as respostas e,
// ao concluir, congela uma cópia do documento e marca o item "Lista de verificação" do Planejamento na Linha de produção.
// O catálogo abaixo é IGUAL ao de app/src/dominio/checklist.ts (um teste garante). Itens novos: o usuário pede (03/12/2026).

const VERSAO_CHECKLIST = '3 (dez/2026)';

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

/** Modelos de termo de contrato da AGU (resposta do item DCCA-00): os números dos itens da DCCA seguem o modelo. */
const MODELOS_CONTRATO_CHECKLIST = ['Compras', 'Serviços'];

/**
 * Catálogo (decidido em 03/12/2026; SAD e DCCA em 04/12/2026; DCCA por inciso e ME/EPP com inciso em 04/12/2026).
 * Cada item: código, bloco, texto, ajuda, tipos (vazio = todos), objeto ('' | 'Compra' | 'Serviço'), contrato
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

/** Modelo de contrato escolhido no item DCCA-00 ('' = ainda não escolhido). */
function modeloDoChecklist(respostas) {
  const r = (respostas || {})['DCCA-00'];
  return r && MODELOS_CONTRATO_CHECKLIST.indexOf(r.r) !== -1 ? r.r : '';
}

/** O item vale para esta lista? ctx: { tipo, objeto, contrato, modelo }. */
function itemAplicavelChecklist(item, ctx) {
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
  return {
    tipo: registro.tipo, contrato: registro.contrato, objeto: objetoDoChecklist(c.categoria, registro.natureza_tic),
    modelo: modeloDoChecklist(registro.respostas),
  };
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

if (typeof module !== 'undefined') {
  module.exports = {
    VERSAO_CHECKLIST: VERSAO_CHECKLIST,
    TIPOS_CHECKLIST: TIPOS_CHECKLIST,
    MODELOS_CONTRATO_CHECKLIST: MODELOS_CONTRATO_CHECKLIST,
    CATALOGO_CHECKLIST: CATALOGO_CHECKLIST,
    objetoDoChecklist: objetoDoChecklist,
    itemAplicavelChecklist: itemAplicavelChecklist,
    executarChecklist: executarChecklist,
  };
}
