// CheckList da DAPC (lista de verificação do planejamento) — regras puras (sem APIs do Google).
// Roda no Apps Script (checklist.js) e nos testes do app. Regras: ESPECIFICACAO.md, seção 5.4 ("Tela CheckList da DAPC").
//
// O aparelho não grava a lista direto: pede ao servidor (ação "checklist"), que confere quem pede, guarda as respostas e,
// ao concluir, congela uma cópia do documento e marca o item "Lista de verificação" do Planejamento na Linha de produção.
// O catálogo abaixo é IGUAL ao de app/src/dominio/checklist.ts (um teste garante). Itens novos: o usuário pede (03/12/2026).

const VERSAO_CHECKLIST = '2 (dez/2026)';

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

const DISPENSAS_ELETRONICAS_CHECKLIST = ['Dispensa Eletrônica (valor)', 'Dispensa Eletrônica (demais)'];

/**
 * Catálogo enxuto (decidido em 03/12/2026; blocos SAD e DCCA em 04/12/2026). Cada item: [código, bloco, texto, ajuda,
 * tipos (vazio = todos), objeto ('' | 'Compra' | 'Serviço'), contrato ('' | 'sim' | 'nao'), campos ([chave, rótulo]:
 * o que se escreve quando a resposta é "Sim", por exemplo um prazo)]. Nunca citar número de cláusula da AGU.
 */
const CATALOGO_CHECKLIST = [
  ['EQP-01', 'Equipe de planejamento', 'Os integrantes designados deram ciência no processo?', '', [], '', ''],

  ['ETP-01', 'Estudo Técnico Preliminar', 'Há menção ao princípio da padronização?', '', [], '', ''],
  ['ETP-02', 'Estudo Técnico Preliminar', 'O parcelamento ou o não parcelamento do objeto foi justificado?', '', [], '', ''],
  ['ETP-03', 'Estudo Técnico Preliminar', 'Foi usado o catálogo eletrônico de padronização, ou justificado o não uso?', '', [], '', ''],
  ['ETP-04', 'Estudo Técnico Preliminar', 'A exigência de garantia do objeto (do produto ou do serviço) foi discutida?', '', [], '', ''],
  ['ETP-05', 'Estudo Técnico Preliminar', 'A garantia da contratação foi definida ou, se não for exigida, isso está explícito?', '', [], '', ''],
  ['ETP-06', 'Estudo Técnico Preliminar', 'Foi declarado que os serviços são atividades materiais acessórias, instrumentais ou complementares às competências do órgão?', 'As minutas não trazem essa menção: precisa constar expressamente.', [], 'Serviço', ''],
  ['ETP-07', 'Estudo Técnico Preliminar', 'Foi declarado que o objeto não é bem de luxo?', '', [], 'Compra', ''],

  ['FUN-01', 'Fundação de apoio', 'O ETP prevê a utilização de conta específica (Lei nº 8.958/1994, art. 3º, § 1º, e art. 4º-D, § 2º)?', '', ['Dispensa (Fundação de Apoio)'], '', ''],
  ['FUN-02', 'Fundação de apoio', 'Foram estabelecidos os critérios do valor a ser pago à Unilab pelo uso de bens e serviços próprios (Lei nº 8.958/1994, art. 6º; Decreto nº 7.423/2010, art. 9º, § 2º)?', '', ['Dispensa (Fundação de Apoio)'], '', ''],
  ['FUN-03', 'Fundação de apoio', 'A prestação de contas está prevista conforme o Decreto nº 7.423/2010 (relatório final, regularidade das despesas, resultados e relação dos bens adquiridos)?', '', ['Dispensa (Fundação de Apoio)'], '', ''],

  ['TR-01', 'Termo de Referência', 'A minuta do TR é a versão atualizada do modelo da AGU?', 'Conferir a versão mais recente publicada pela AGU.', [], '', ''],
  ['TR-02', 'Termo de Referência', 'Os itens da tabela estão numerados em sequência, sem subitens (1, 2, 3, e não 1, 1.1)?', '', [], '', ''],
  ['TR-04', 'Termo de Referência', 'Os valores monetários têm apenas duas casas decimais?', '', [], '', ''],
  ['TR-06', 'Termo de Referência', 'A margem de preferência foi verificada?', 'Resoluções em www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/resolucoes', [], '', ''],
  ['TR-07', 'Termo de Referência', 'A minuta do TR não traz critério de julgamento (menor preço, maior desconto)?', '', DISPENSAS_ELETRONICAS_CHECKLIST, '', ''],
  ['TR-10', 'Termo de Referência', 'O TR informa expressamente se haverá termo de contrato ou instrumento substituto?', '', [], '', ''],

  ['ATA-01', 'Ata de registro de preços', 'O TR prevê a possibilidade de prorrogação da vigência da ata (1 ano, prorrogável por igual período, desde que o preço continue vantajoso)?', 'Lei nº 14.133/2021, art. 84.', ['Pregão Eletrônico SRP'], '', ''],
  ['ATA-02', 'Ata de registro de preços', 'O TR diz se os quantitativos da ata serão renovados caso a vigência seja prorrogada?', '', ['Pregão Eletrônico SRP'], '', ''],

  ['SAD-01', 'SAD (edital e aviso)', 'A tabela de itens traz valor unitário, quantidade (e quantidade mínima, no SRP) e valor total em colunas próprias, sem células mescladas e sem grupo de um item só?', 'O sistema de compras não aceita grupo com um único item.', [], '', ''],
  ['SAD-02', 'SAD (edital e aviso)', 'O CATMAT/CATSER está ativo, a descrição de cada item confere com a dele e a unidade de medida é uma das disponíveis no Compras.gov.br, com quantidades em números inteiros?', 'Se a unidade de medida mudar, recalcular a quantidade, a quantidade mínima e os valores.', [], '', ''],
  ['SAD-03', 'SAD (edital e aviso)', 'A exclusividade ou a cota reservada para ME/EPP foi verificada e, se afastada, a justificativa diz qual motivo do art. 10 do Decreto nº 8.538/2015 se aplica e a quais itens?', 'A exclusividade vale para itens ou grupos de até R$ 80 mil. Justificativa genérica não basta: dizer o motivo (por exemplo, menos de três fornecedores ME/EPP competitivos na região, ou tratamento não vantajoso).', [], '', ''],
  ['SAD-04', 'SAD (edital e aviso)', 'Os critérios de sustentabilidade são próprios do objeto (Guia Nacional de Contratações Sustentáveis), e não só genéricos?', '', [], '', ''],
  ['SAD-05', 'SAD (edital e aviso)', 'Nenhum preço da pesquisa (sites ou cotações) terá mais de 6 meses na data prevista do edital, e os preços de compras antigas foram atualizados por índice?', 'IN SEGES/ME nº 65/2021, art. 5º. No SRP, aproveitar o prazo da IRP para atualizar a pesquisa.', [], '', ''],

  ['DCCA-01', 'DCCA (minuta do contrato)', 'O TR informa o prazo de vigência e diz que ele conta a partir da última assinatura?', '', [], '', 'sim', [['vigencia', 'Prazo de vigência (ex.: 12 meses)']]],
  ['DCCA-02', 'DCCA (minuta do contrato)', 'O TR informa os prazos para a Administração decidir requerimentos e responder a pedidos de reequilíbrio econômico-financeiro?', 'Esses prazos ficam em branco no modelo de contrato da AGU.', [], '', 'sim', [['decisao', 'Prazo para decidir requerimentos (em dias)'], ['reequilibrio', 'Prazo para responder ao reequilíbrio (em dias)']]],
  ['DCCA-03', 'DCCA (minuta do contrato)', 'As obrigações do contratante e do contratado do modelo da AGU foram conferidas, e a equipe confirma que elas valem "além daquelas previstas no TR"?', '', [], '', 'sim'],
  ['DCCA-04', 'DCCA (minuta do contrato)', 'Ficou decidido o que manter ou retirar entre as obrigações do contratado que dependem do objeto (empregados alocados, manual em português e assistência técnica, treinamento sobre a LGPD…)?', '', [], '', 'sim'],
  ['DCCA-05', 'DCCA (minuta do contrato)', 'As cláusulas do TR que precisam ir para o contrato (garantia, pagamento, reajuste…) estão identificadas?', '', [], '', 'sim'],
].map(function (l) {
  return {
    codigo: l[0], bloco: l[1], texto: l[2], ajuda: l[3], tipos: l[4], objeto: l[5], contrato: l[6],
    campos: (l[7] || []).map(function (c) { return { chave: c[0], rotulo: c[1] }; }),
  };
});

const RESPOSTAS_CHECKLIST = ['Sim', 'Não', 'N/A'];
const MAX_JUSTIFICATIVA_CHECKLIST = 1500;
const MAX_OBSERVACOES_CHECKLIST = 4000;
const MAX_CAMPO_CHECKLIST = 200;

/** Objeto da contratação pela categoria: Aquisição = Compra; Serviços e Engenharia = Serviço; TIC = o que a pessoa marca. */
function objetoDoChecklist(categoria, naturezaTic) {
  if (categoria === 'Aquisição') return 'Compra';
  if (categoria === 'Serviços' || categoria === 'Engenharia') return 'Serviço';
  if (categoria === 'TIC') return naturezaTic === 'Compra' || naturezaTic === 'Serviço' ? naturezaTic : '';
  return '';
}

/** O item vale para esta lista? ctx: { tipo, objeto, contrato }. */
function itemAplicavelChecklist(item, ctx) {
  if (item.tipos.length && item.tipos.indexOf(ctx.tipo) === -1) return false;
  if (item.objeto && item.objeto !== ctx.objeto) return false;
  if (item.contrato && item.contrato !== ctx.contrato) return false;
  return true;
}

/** Resposta completa: Sim (com os campos do item preenchidos), Não (com justificativa) ou N/A. */
function respostaCompletaChecklist(resposta, item) {
  if (!resposta || RESPOSTAS_CHECKLIST.indexOf(resposta.r) === -1) return false;
  if (resposta.r === 'Não') return String(resposta.j || '').trim() !== '';
  if (resposta.r === 'Sim' && item && item.campos.length) {
    const c = resposta.c || {};
    return item.campos.every(function (campo) { return String(c[campo.chave] || '').trim() !== ''; });
  }
  return true;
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
 * Respostas aceitas: só códigos do catálogo, só Sim/Não/N/A; a justificativa só fica com "Não"; os campos do item
 * (prazos etc.) só ficam com "Sim".
 */
function respostasLimpas(recebidas) {
  const limpas = {};
  Object.keys(recebidas && typeof recebidas === 'object' ? recebidas : {}).forEach(function (codigo) {
    const item = CATALOGO_CHECKLIST.filter(function (i) { return i.codigo === codigo; })[0];
    if (!item) return;
    const r = recebidas[codigo] || {};
    const valor = RESPOSTAS_CHECKLIST.indexOf(r.r) !== -1 ? r.r : '';
    if (!valor) return;
    const limpa = { r: valor, j: valor === 'Não' ? textoChecklist(r.j, MAX_JUSTIFICATIVA_CHECKLIST) : '' };
    if (valor === 'Sim' && item.campos.length) {
      const recebidos = r.c && typeof r.c === 'object' ? r.c : {};
      limpa.c = {};
      item.campos.forEach(function (campo) { limpa.c[campo.chave] = textoChecklist(recebidos[campo.chave], MAX_CAMPO_CHECKLIST); });
    }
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
  return { tipo: registro.tipo, contrato: registro.contrato, objeto: objetoDoChecklist(c.categoria, registro.natureza_tic) };
}

/** O que falta para concluir ('' = nada). */
function problemaParaConcluirChecklist(c, registro) {
  if (!registro.tipo) return 'Escolha o tipo de contratação.';
  if (!registro.contrato) return 'Responda se haverá contrato.';
  if (c.categoria === 'TIC' && !registro.natureza_tic) return 'Informe se a contratação de TIC é compra ou serviço.';
  const ctx = contextoDaLista(c, null, registro);
  const faltam = CATALOGO_CHECKLIST.filter(function (i) {
    return itemAplicavelChecklist(i, ctx) && !respostaCompletaChecklist(registro.respostas[i.codigo], i);
  });
  if (!faltam.length) return '';
  return 'Faltam ' + faltam.length + (faltam.length === 1 ? ' item' : ' itens') + ': ' +
    faltam.slice(0, 6).map(function (i) { return i.codigo; }).join(', ') + (faltam.length > 6 ? '…' : '') +
    '. Toda resposta "Não" precisa de justificativa, e os prazos pedidos precisam ser informados.';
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
      codigo: i.codigo, texto: i.texto, r: r.r, j: r.j || '',
      campos: r.r === 'Sim' ? i.campos.map(function (campo) { return { rotulo: campo.rotulo, valor: (r.c || {})[campo.chave] || '' }; }) : [],
    });
  });
  return {
    versao: VERSAO_CHECKLIST,
    demanda: {
      pgc: c.pgc, objeto: c.objeto, categoria: c.categoria, modalidade: ficha ? ficha.modalidade : '',
      processo: ficha ? ficha.processo_contratacao || ficha.processo_origem : '', ud: ficha ? ficha.ud : '',
      titular: ficha ? ficha.integrante_titular : '', suplente: ficha ? ficha.integrante_suplente : '',
      tipo: registro.tipo, contrato: registro.contrato, natureza_tic: c.categoria === 'TIC' ? registro.natureza_tic : '',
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
    CATALOGO_CHECKLIST: CATALOGO_CHECKLIST,
    objetoDoChecklist: objetoDoChecklist,
    itemAplicavelChecklist: itemAplicavelChecklist,
    executarChecklist: executarChecklist,
  };
}
