// F20 (14/12/2026): Itens do Termo de Referência — regras puras (sem APIs do Google). Roda no Apps Script (itens_tr.js) e nos
// testes do app (app/src/sync/itensTr.test.ts).
//
// A DAPC gera um link pessoal para o demandante (aba Listas_TR); ele preenche os itens (aba Itens_TR) sem login; a DAPC
// confere, corrige, devolve ou valida. A planilha guarda só o HASH da chave do link: quem lê a planilha (ou o aparelho da
// equipe) não consegue abrir o link de ninguém, e a chave aparece uma única vez, ao ser gerada.

const DIAS_LINK_TR = 15;
const MAX_ITENS_TR = 300;
/** Registros guardados por demanda, contando os excluídos: um link não enche a planilha incluindo e excluindo sem parar. */
const MAX_REGISTROS_TR = 1000;
const MAX_DESCRICAO_TR = 5000;
const MAX_OBSERVACAO_TR = 1000;
const MAX_QUANTIDADE_TR = 1e9;
const MAX_VALOR_TR = 1e9;
const TAMANHO_CHAVE_TR = 40; // dígitos hexadecimais (160 bits)
/** Papéis da equipe de planejamento que podem receber o link. */
const PAPEIS_LINK_TR = ['demandante', 'tecnico', 'requisitante'];
/** Mesma resposta para link desconhecido, cancelado ou vencido: não conta nada a quem tenta adivinhar. */
const ERRO_LINK_TR = 'Este link não está mais valendo. Peça um novo à DAPC.';

/** O que o demandante recebe de cada item. ► Antes de acrescentar um campo, pense em quem abre o link. */
const CAMPOS_ITEM_LINK_TR = [
  'id', 'ordem', 'grupo', 'tipo', 'codigo', 'descricao_oficial', 'descricao', 'unidade', 'quantidade', 'valor_unitario', 'ncm',
  'margem', 'catalogo', 'correcao', 'observacao',
];

function erroTr(mensagem, codigo) {
  return codigo ? { ok: false, erro: mensagem, codigo: codigo } : { ok: false, erro: mensagem };
}

function textoTr(valor, max) {
  // Tira caracteres de controle (menos a quebra de linha): estragariam o documento do Word
  return String(valor === null || valor === undefined ? '' : valor)
    .replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function copiaTr(r, mudancas) {
  return Object.assign({}, r, mudancas);
}

function somarDiasTr(dia, dias) {
  const p = String(dia).split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + dias)).toISOString().slice(0, 10);
}

function acharTr(ctx, entidade, id) {
  return ctx.banco.listar(entidade).filter(function (r) { return r.id === id; })[0] || null;
}

/** Ordem da tabela: os grupos (1, 2, 3…) e depois os itens sem grupo. Igual a ordenarItens, em app/src/dominio/itensTr.ts. */
function ordenarItensTr(itens) {
  return itens.slice().sort(function (a, b) {
    return (Number(a.grupo) || 1e9) - (Number(b.grupo) || 1e9) || a.ordem - b.ordem || (a.id < b.id ? -1 : 1);
  });
}

/** Itens da demanda (sem os retirados), na ordem da tabela. */
function itensDaListaTr(ctx, contratacao) {
  return ordenarItensTr(ctx.banco.listar('itens_tr').filter(function (i) { return i.contratacao === contratacao && i.situacao !== 'retirado'; }));
}

function listaVaziaTr(ctx, contratacao, ano) {
  return {
    id: contratacao, ano: Number(ano) || 0, situacao: 'preenchimento', observacao: '', enviada_por: '', enviada_em: '', validada_por: '',
    validada_em: '', link_hash: '', link_pessoa: '', link_validade: '', link_por: '', link_em: '', criado_em: ctx.agora, atualizado_em: ctx.agora,
  };
}

function gravarListaTr(ctx, lista, mudancas) {
  const nova = copiaTr(lista, copiaTr(mudancas, { atualizado_em: ctx.agora }));
  ctx.banco.gravar('listas_tr', nova);
  return nova;
}

function historicoTr(ctx, contratacao, acao, item, detalhe) {
  ctx.banco.gravar('itens_tr_historico', {
    id: ctx.novoId(), contratacao: contratacao, item: item || '', data: ctx.agora, usuario: ctx.usuario, acao: acao, detalhe: detalhe || '',
    criado_em: ctx.agora, atualizado_em: ctx.agora,
  });
}

/* ---------------- Catálogo do Compras.gov.br (CATMAT/CATSER) ---------------- */

const CATALOGO_NAO_CONFERIDO = { situacao: 'nao_conferido', descricao: '', ncm: '', margem: 'sem_informacao', unidades: [] };

/** '' = código aceito; senão, o motivo. */
function problemaDoCodigoTr(tipo, codigo) {
  if (tipo !== 'material' && tipo !== 'servico') return 'Escolha se o item é material ou serviço.';
  if (!/^\d{1,9}$/.test(String(codigo || ''))) return 'Informe o código do ' + (tipo === 'servico' ? 'CATSER' : 'CATMAT') + ' (só números).';
  return '';
}

/** Resposta da consulta do item → { situacao, descricao, ncm, margem, pdm }. json = null quando o catálogo não respondeu. */
function lerItemCatalogoTr(tipo, codigo, json) {
  if (!json || !Array.isArray(json.resultado)) return copiaTr(CATALOGO_NAO_CONFERIDO, { pdm: '' });
  const campo = tipo === 'servico' ? 'codigoServico' : 'codigoItem';
  const r = json.resultado.filter(function (x) { return String(x[campo]) === String(codigo); })[0];
  if (!r) return { situacao: 'nao_encontrado', descricao: '', ncm: '', margem: 'sem_informacao', unidades: [], pdm: '' };
  return {
    situacao: (tipo === 'servico' ? r.statusServico : r.statusItem) === true ? 'ativo' : 'inativo',
    descricao: textoTr(tipo === 'servico' ? r.nomeServico : r.descricaoItem, MAX_DESCRICAO_TR).replace(/\s+,/g, ',').replace(/[ \t]+/g, ' '),
    ncm: tipo === 'servico' ? '' : textoTr(r.codigo_ncm, 12),
    // O catálogo de serviços não informa a margem; no de materiais, o campo vem vazio em muitos itens
    margem: tipo === 'servico' ? 'sem_informacao' : r.aplica_margem_preferencia === true ? 'sim' : r.aplica_margem_preferencia === false ? 'nao' : 'sem_informacao',
    unidades: [],
    pdm: r.codigoPdm ? String(r.codigoPdm) : '',
  };
}

/** Unidades de fornecimento: "LITRO", "FRASCO 1,7 KG"… (um material pode ter várias). Só as ativas, sem repetir. */
function lerUnidadesCatalogoTr(tipo, json) {
  if (!json || !Array.isArray(json.resultado)) return [];
  const nomes = json.resultado
    .filter(function (u) { return tipo === 'servico' ? u.statusUnidadeMedida !== false : u.statusUnidadeFornecimentoPdm !== false && u.statusUnidadeFornecimento !== false; })
    .map(function (u) {
      if (tipo === 'servico') return textoTr(u.nomeUnidadeMedida || u.siglaUnidadeMedida, 60);
      const capacidade = Number(u.capacidadeUnidadeFornecimento) || 0;
      const nome = textoTr(u.nomeUnidadeFornecimento || u.siglaUnidadeFornecimento, 60);
      return capacidade ? nome + ' ' + String(capacidade).replace('.', ',') + (u.siglaUnidadeMedida ? ' ' + textoTr(u.siglaUnidadeMedida, 12) : '') : nome;
    })
    .filter(Boolean);
  return nomes.filter(function (n, i) { return nomes.indexOf(n) === i; });
}

/* ---------------- Conferência dos itens ---------------- */

/** Campos digitados → { erro } ou { item } (só os campos do preenchimento). catalogo = resultado da consulta no servidor. */
function conferirItemTr(dados, catalogo) {
  const d = dados || {};
  const tipo = String(d.tipo || '');
  const codigo = String(d.codigo || '').trim();
  const doCodigo = problemaDoCodigoTr(tipo, codigo);
  if (doCodigo) return { erro: doCodigo };
  if (catalogo.situacao === 'nao_encontrado') return { erro: 'O código ' + codigo + ' não existe no catálogo do Compras.gov.br.' };
  const grupo = String(d.grupo === null || d.grupo === undefined ? '' : d.grupo).trim();
  if (grupo && !/^[1-9]\d?$/.test(grupo)) return { erro: 'O grupo é um número de 1 a 99 (ou vazio, para item sem grupo).' };
  const descricao = textoTr(d.descricao, MAX_DESCRICAO_TR + 1);
  if (!descricao) return { erro: 'Informe a descrição do item.' };
  if (descricao.length > MAX_DESCRICAO_TR) return { erro: 'A descrição passa de ' + MAX_DESCRICAO_TR + ' letras.' };
  const unidade = textoTr(d.unidade, 80);
  if (!unidade) return { erro: 'Escolha a unidade.' };
  if (catalogo.unidades.length && catalogo.unidades.indexOf(unidade) === -1) return { erro: 'Escolha uma das unidades do catálogo para este código.' };
  const quantidade = Number(d.quantidade);
  if (!(quantidade >= 1 && quantidade <= MAX_QUANTIDADE_TR && Math.floor(quantidade) === quantidade)) return { erro: 'A quantidade é um número inteiro, a partir de 1 (o Compras.gov.br não aceita fração).' };
  // O valor pode ficar para depois (0); para enviar ou validar, precisa estar preenchido
  const valor = d.valor_unitario === '' || d.valor_unitario === null || d.valor_unitario === undefined ? 0 : Number(d.valor_unitario);
  if (!(valor >= 0 && valor <= MAX_VALOR_TR)) return { erro: 'Valor unitário inválido.' };
  if (Math.abs(valor * 100 - Math.round(valor * 100)) > 1e-4) return { erro: 'O valor unitário aceita no máximo duas casas decimais.' };
  return {
    item: {
      tipo: tipo, codigo: codigo, grupo: grupo, descricao: descricao, unidade: unidade, quantidade: quantidade,
      valor_unitario: Math.round(valor * 100) / 100, descricao_oficial: catalogo.descricao, ncm: catalogo.ncm, margem: catalogo.margem,
      catalogo: catalogo.situacao,
    },
  };
}

/** O que impede enviar ou validar a lista (igual a impedimentos, em app/src/dominio/itensTr.ts; um teste garante). */
function impedimentosTr(itens) {
  if (!itens.length) return ['A lista ainda não tem itens.'];
  const r = [];
  const porGrupo = {};
  itens.forEach(function (i) { if (i.grupo) porGrupo[i.grupo] = (porGrupo[i.grupo] || 0) + 1; });
  itens.forEach(function (i, n) {
    if (i.catalogo === 'inativo') r.push('Item ' + (n + 1) + ': o código ' + i.codigo + ' está inativo no catálogo.');
    if (!(i.valor_unitario > 0)) r.push('Item ' + (n + 1) + ': falta o valor unitário.');
  });
  Object.keys(porGrupo).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (g) {
    if (porGrupo[g] === 1) r.push('Grupo ' + g + ': um grupo precisa de pelo menos 2 itens.');
  });
  return r;
}

/* ---------------- Gravações comuns (demandante e DAPC) ---------------- */

const ROTULOS_CAMPO_TR = { tipo: 'tipo', codigo: 'código', grupo: 'grupo', descricao: 'descrição', unidade: 'unidade', quantidade: 'quantidade', valor_unitario: 'valor unitário' };

function diferencasTr(antes, depois) {
  return Object.keys(ROTULOS_CAMPO_TR)
    .filter(function (c) { return String(antes[c]) !== String(depois[c]); })
    .map(function (c) {
      return c === 'descricao' ? 'descrição alterada' : ROTULOS_CAMPO_TR[c] + ': ' + (antes[c] === '' || antes[c] === 0 ? '—' : antes[c]) + ' → ' + (depois[c] === '' || depois[c] === 0 ? '—' : depois[c]);
    })
    .join('; ');
}

/**
 * Inclui ou altera um item. O id vem do aparelho: se a internet falhar e o pedido for repetido, o item não é incluído duas
 * vezes. daDapc: registra no histórico o que a DAPC mudou.
 */
function salvarItemTr(ctx, lista, req, catalogo, daDapc) {
  const dados = req.item || {};
  const id = String(dados.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return erroTr('Item inválido.');
  const conferido = conferirItemTr(dados, catalogo);
  if (conferido.erro) return erroTr(conferido.erro);
  const antes = acharTr(ctx, 'itens_tr', id);
  if (antes && antes.contratacao !== lista.id) return erroTr('Item inválido.');
  if (antes && antes.situacao === 'retirado') return erroTr('Este item foi excluído. Atualize a página.');
  const itens = itensDaListaTr(ctx, lista.id);
  if (!antes && itens.length >= MAX_ITENS_TR) return erroTr('A lista chegou ao limite de ' + MAX_ITENS_TR + ' itens.');
  if (!antes && ctx.banco.listar('itens_tr').filter(function (i) { return i.contratacao === lista.id; }).length >= MAX_REGISTROS_TR) {
    return erroTr('Esta demanda chegou ao limite de itens incluídos e excluídos. Altere um item existente.');
  }
  const base = antes || {
    id: id, contratacao: lista.id, ordem: itens.reduce(function (m, i) { return Math.max(m, Math.floor(i.ordem)); }, 0) + 1, situacao: 'ativo', correcao: '',
    observacao: '', criado_por: ctx.usuario, criado_em: ctx.agora,
  };
  const novo = copiaTr(base, copiaTr(conferido.item, { alterado_por: ctx.usuario, atualizado_em: ctx.agora }));
  // O catálogo não respondeu agora, mas o código é o mesmo: vale o que já se sabia dele
  if (antes && catalogo.situacao === 'nao_conferido' && antes.codigo === novo.codigo && antes.tipo === novo.tipo) {
    ['descricao_oficial', 'ncm', 'margem', 'catalogo'].forEach(function (c) { novo[c] = antes[c]; });
  }
  // O demandante atendeu à correção pedida: a observação fica, para a DAPC conferir. Corrigido pela própria DAPC: sai a marca
  if (daDapc) Object.assign(novo, { correcao: '', observacao: '' });
  else if (base.correcao === 'pedida') novo.correcao = 'feita';
  ctx.banco.gravar('itens_tr', novo);
  if (daDapc && antes) {
    const mudou = diferencasTr(antes, novo);
    if (mudou) historicoTr(ctx, lista.id, 'item_corrigido', id, mudou);
  }
  if (daDapc && !antes) historicoTr(ctx, lista.id, 'item_incluido', id, novo.codigo);
  return { ok: true, item: novo };
}

/** O item sai da lista, mas o registro fica guardado na planilha ("retirado"). */
function retirarItemTr(ctx, lista, req, daDapc) {
  const i = acharTr(ctx, 'itens_tr', String(req.item || ''));
  if (!i || i.contratacao !== lista.id) return erroTr('Item não encontrado.');
  if (i.situacao === 'retirado') return { ok: true };
  ctx.banco.gravar('itens_tr', copiaTr(i, { situacao: 'retirado', alterado_por: ctx.usuario, atualizado_em: ctx.agora }));
  if (daDapc) historicoTr(ctx, lista.id, 'item_retirado', i.id, i.codigo + ' · ' + String(i.descricao).slice(0, 80));
  return { ok: true };
}

/** Muda o item de lugar dentro do grupo dele (posicao: 0 = primeiro). Grava só ele: a ordem nova fica entre a dos vizinhos. */
function moverItemTr(ctx, lista, req) {
  const todos = itensDaListaTr(ctx, lista.id);
  const item = todos.filter(function (i) { return i.id === req.item; })[0];
  if (!item) return erroTr('Item não encontrado.');
  const itens = todos.filter(function (i) { return i.grupo === item.grupo; });
  const outros = itens.filter(function (i) { return i.id !== item.id; });
  const pos = Math.max(0, Math.min(outros.length, Math.floor(Number(req.posicao)) || 0));
  if (itens.indexOf(item) === pos) return { ok: true };
  const antes = outros[pos - 1];
  const depois = outros[pos];
  const ordem = antes && depois ? (antes.ordem + depois.ordem) / 2 : depois ? depois.ordem - 1 : antes.ordem + 1;
  ctx.banco.gravar('itens_tr', copiaTr(item, { ordem: ordem, atualizado_em: ctx.agora }));
  return { ok: true };
}

/** '' = a demanda aceita mudanças; senão, o motivo. (A encerrada na virada do ano é conferida por problemaCongelada.) */
function problemaDaDemandaTr(ctx, contratacao) {
  const ficha = acharTr(ctx, 'fichas', contratacao);
  return ficha && String(ficha.status).charAt(0) === '6' ? 'A demanda está cancelada.' : '';
}

/* ---------------- Demandante (pelo link, sem login) ---------------- */

/** A chave tem o formato certo? (conferido antes de abrir a planilha) */
function chaveValidaTr(chave) {
  return new RegExp('^[0-9a-f]{' + TAMANHO_CHAVE_TR + '}$').test(String(chave || ''));
}

/**
 * A lista de um link que está valendo, ou null. Depois da virada do ano, o link vale só para a demanda do ano novo: a encerrada
 * (Status 7 ou 8) guarda uma cópia do hash, que não pode voltar a valer se a DAPC cancelar o link na nova.
 */
function listaDoLinkTr(ctx, chave) {
  if (!chaveValidaTr(chave)) return null;
  const hash = ctx.sha256(String(chave));
  return ctx.banco.listar('listas_tr').filter(function (l) {
    if (!l.link_hash || l.link_hash !== hash || l.link_validade < ctx.hoje) return false;
    const ficha = acharTr(ctx, 'fichas', l.id);
    return !ficha || ['7', '8'].indexOf(String(ficha.status).charAt(0)) === -1;
  })[0] || null;
}

/** O que o demandante vê: só a demanda do link, sem nada da equipe nem do histórico. */
function respostaDoLinkTr(ctx, lista) {
  const c = acharTr(ctx, 'contratacoes', lista.id) || {};
  const f = acharTr(ctx, 'fichas', lista.id) || {};
  return {
    ok: true,
    pgc: c.pgc || '', objeto: c.objeto || '', processo: f.processo_contratacao || f.processo_origem || '',
    pessoa: lista.link_pessoa, validade: lista.link_validade, situacao: lista.situacao, observacao: lista.observacao, enviada_em: lista.enviada_em,
    itens: itensDaListaTr(ctx, lista.id).map(function (i) {
      const r = {};
      CAMPOS_ITEM_LINK_TR.forEach(function (campo) { r[campo] = i[campo]; });
      return r;
    }),
  };
}

const OPERACOES_LINK_TR = {
  salvar_item: function (ctx, lista, req, catalogo) { return salvarItemTr(ctx, lista, req, catalogo, false); },
  retirar_item: function (ctx, lista, req) { return retirarItemTr(ctx, lista, req, false); },
  mover_item: function (ctx, lista, req) { return moverItemTr(ctx, lista, req); },
  enviar: function (ctx, lista) {
    const itens = itensDaListaTr(ctx, lista.id);
    const impede = impedimentosTr(itens);
    if (impede.length) return erroTr(impede[0]);
    const falta = itens.filter(function (i) { return i.correcao === 'pedida'; }).length;
    if (falta) return erroTr('Falta corrigir ' + falta + (falta === 1 ? ' item' : ' itens') + ' que a DAPC devolveu.');
    gravarListaTr(ctx, lista, { situacao: 'enviada', observacao: '', enviada_por: ctx.usuario, enviada_em: ctx.agora });
    historicoTr(ctx, lista.id, 'enviada', '', itens.length + (itens.length === 1 ? ' item' : ' itens'));
    return { ok: true };
  },
};

/**
 * Pedido público "publico_tr" { chave, op, … }. ctx.usuario é a pessoa do link (definida aqui, nunca pelo aparelho).
 * congelada(contratacao) → motivo ou '' (virada_nucleo.js). catalogo: só no salvar_item (consultado pelo servidor).
 */
function executarLinkTr(ctx, req, catalogo, congelada) {
  const lista = listaDoLinkTr(ctx, req.chave);
  if (!lista) return erroTr(ERRO_LINK_TR, 410);
  const c = copiaTr(ctx, { usuario: lista.link_pessoa });
  if (req.op === 'abrir') return respostaDoLinkTr(c, lista);
  if (!Object.prototype.hasOwnProperty.call(OPERACOES_LINK_TR, String(req.op))) return erroTr('Pedido desconhecido.');
  const problema = congelada(lista.id) || problemaDaDemandaTr(c, lista.id);
  if (problema) return erroTr(problema);
  if (lista.situacao === 'enviada' || lista.situacao === 'validada') {
    if (req.op === 'enviar') return respostaDoLinkTr(c, lista); // pedido repetido por falha de internet
    return erroTr('A lista já foi enviada. Para mudar algo, peça à DAPC que a devolva.');
  }
  const r = OPERACOES_LINK_TR[req.op](c, lista, req, catalogo);
  return r.ok ? respostaDoLinkTr(c, listaDoLinkTr(c, req.chave)) : r;
}

/* ---------------- DAPC (com login) ---------------- */

const OPERACOES_TR = {
  /** Cria (ou troca) o link da demanda. Devolve a chave uma única vez; o link anterior deixa de valer. */
  gerar_link: function (ctx, lista, req) {
    if (lista.situacao === 'validada') return erroTr('A lista já foi validada. Reabra antes de gerar um link.');
    const pessoa = textoTr(req.pessoa, 120);
    const naEquipe = ctx.banco.listar('equipes').some(function (e) {
      return e.contratacao === lista.id && e.situacao !== 'retirado' && e.pessoa === pessoa && PAPEIS_LINK_TR.indexOf(e.papel) !== -1;
    });
    if (!pessoa || !naEquipe) return erroTr('Escolha uma pessoa da equipe de planejamento desta demanda.');
    const chave = ctx.aleatorio(TAMANHO_CHAVE_TR);
    const nova = gravarListaTr(ctx, lista, {
      link_hash: ctx.sha256(chave), link_pessoa: pessoa, link_validade: somarDiasTr(ctx.hoje, DIAS_LINK_TR), link_por: ctx.usuario, link_em: ctx.agora,
    });
    historicoTr(ctx, lista.id, 'link_gerado', '', pessoa);
    return { ok: true, lista: nova, chave: chave };
  },

  /** Mais 15 dias, a partir de hoje, para o mesmo link. */
  renovar_link: function (ctx, lista) {
    if (!lista.link_hash) return erroTr('Esta demanda não tem link. Gere um.');
    const nova = gravarListaTr(ctx, lista, { link_validade: somarDiasTr(ctx.hoje, DIAS_LINK_TR) });
    historicoTr(ctx, lista.id, 'link_renovado', '', nova.link_validade);
    return { ok: true, lista: nova };
  },

  cancelar_link: function (ctx, lista) {
    if (!lista.link_hash) return { ok: true, lista: lista };
    const nova = gravarListaTr(ctx, lista, { link_hash: '', link_validade: '' });
    historicoTr(ctx, lista.id, 'link_cancelado', '', lista.link_pessoa);
    return { ok: true, lista: nova };
  },

  salvar_item: function (ctx, lista, req, catalogo) { return salvarItemTr(ctx, lista, req, catalogo, true); },
  retirar_item: function (ctx, lista, req) { return retirarItemTr(ctx, lista, req, true); },
  mover_item: function (ctx, lista, req) { return moverItemTr(ctx, lista, req); },

  /** Marca um item para o demandante corrigir (observação) ou tira a marca (observação vazia). */
  pedir_correcao: function (ctx, lista, req) {
    const i = acharTr(ctx, 'itens_tr', String(req.item || ''));
    if (!i || i.contratacao !== lista.id || i.situacao === 'retirado') return erroTr('Item não encontrado.');
    const observacao = textoTr(req.observacao, MAX_OBSERVACAO_TR);
    const novo = copiaTr(i, { correcao: observacao ? 'pedida' : '', observacao: observacao, atualizado_em: ctx.agora });
    ctx.banco.gravar('itens_tr', novo);
    return { ok: true, item: novo };
  },

  /** Volta para o demandante, com os itens marcados e/ou uma observação geral. O link ganha 15 dias. */
  devolver: function (ctx, lista, req) {
    if (lista.situacao !== 'enviada') return erroTr('Só dá para devolver uma lista enviada.');
    if (!lista.link_hash) return erroTr('O link foi cancelado. Gere outro antes de devolver.');
    const observacao = textoTr(req.observacao, MAX_OBSERVACAO_TR);
    const marcados = itensDaListaTr(ctx, lista.id).filter(function (i) { return i.correcao === 'pedida'; }).length;
    if (!observacao && !marcados) return erroTr('Escreva o que precisa mudar ou marque os itens a corrigir.');
    const nova = gravarListaTr(ctx, lista, { situacao: 'devolvida', observacao: observacao, link_validade: somarDiasTr(ctx.hoje, DIAS_LINK_TR) });
    historicoTr(ctx, lista.id, 'devolvida', '', [marcados ? marcados + (marcados === 1 ? ' item a corrigir' : ' itens a corrigir') : '', observacao].filter(Boolean).join(' · '));
    return { ok: true, lista: nova };
  },

  /** A lista fica pronta (documento liberado) e ninguém mais altera, até reabrir. */
  validar: function (ctx, lista) {
    if (lista.situacao === 'validada') return { ok: true, lista: lista };
    const itens = itensDaListaTr(ctx, lista.id);
    const impede = impedimentosTr(itens);
    if (impede.length) return erroTr(impede[0]);
    if (itens.some(function (i) { return i.correcao === 'pedida'; })) return erroTr('Há item marcado para correção. Corrija, tire a marca ou devolva ao demandante.');
    const nova = gravarListaTr(ctx, lista, { situacao: 'validada', observacao: '', validada_por: ctx.usuario, validada_em: ctx.agora });
    historicoTr(ctx, lista.id, 'validada', '', itens.length + (itens.length === 1 ? ' item' : ' itens'));
    return { ok: true, lista: nova };
  },

  /** A lista validada volta para a conferência da DAPC. */
  reabrir: function (ctx, lista) {
    if (lista.situacao !== 'validada') return erroTr('A lista não está validada.');
    const nova = gravarListaTr(ctx, lista, { situacao: 'enviada', validada_por: '', validada_em: '' });
    historicoTr(ctx, lista.id, 'reaberta', '', '');
    return { ok: true, lista: nova };
  },
};

/** Operações que mexem no conteúdo: só quando a lista não está com o demandante. */
const MUDAM_ITENS_TR = ['salvar_item', 'retirar_item', 'mover_item', 'pedir_correcao', 'validar'];

function podeItensTr(ctx) {
  return !!ctx.coordena || ctx.areas.indexOf('DAPC') !== -1;
}

/**
 * Ação "itens_tr" { op, contratacao, … }: só a Coordenação e a DAPC.
 * ctx: { banco, coordena, areas, usuario, agora, hoje, novoId(), sha256(t), aleatorio(n) }.
 */
function executarItensTr(ctx, req, catalogo) {
  if (!podeItensTr(ctx)) return erroTr('Só a Coordenação e a DAPC cuidam dos itens do Termo de Referência.', 403);
  if (!Object.prototype.hasOwnProperty.call(OPERACOES_TR, String(req.op))) return erroTr('Operação desconhecida.');
  const c = acharTr(ctx, 'contratacoes', String(req.contratacao || ''));
  if (!c) return erroTr('Demanda não encontrada.');
  const problema = problemaDaDemandaTr(ctx, c.id);
  if (problema && req.op !== 'cancelar_link') return erroTr(problema);
  const lista = acharTr(ctx, 'listas_tr', c.id) || listaVaziaTr(ctx, c.id, c.ano);
  if (MUDAM_ITENS_TR.indexOf(req.op) !== -1) {
    if (lista.situacao === 'validada' && req.op !== 'validar') return erroTr('A lista está validada. Reabra para alterar.');
    // Enquanto está com o demandante (link valendo), só ele mexe: evita que um desfaça o que o outro está digitando
    if (['preenchimento', 'devolvida'].indexOf(lista.situacao) !== -1 && lista.link_hash && lista.link_validade >= ctx.hoje) {
      return erroTr('A lista está com o demandante. Espere o envio ou cancele o link para continuar por aqui.');
    }
    // Primeira gravação sem link: cria a lista (a DAPC também pode preencher sozinha)
    if (!acharTr(ctx, 'listas_tr', c.id)) ctx.banco.gravar('listas_tr', lista);
  }
  return OPERACOES_TR[req.op](ctx, lista, req, catalogo);
}

if (typeof module !== 'undefined') {
  module.exports = {
    DIAS_LINK_TR: DIAS_LINK_TR, MAX_ITENS_TR: MAX_ITENS_TR, CAMPOS_ITEM_LINK_TR: CAMPOS_ITEM_LINK_TR, ERRO_LINK_TR: ERRO_LINK_TR, PAPEIS_LINK_TR: PAPEIS_LINK_TR,
    CATALOGO_NAO_CONFERIDO: CATALOGO_NAO_CONFERIDO, problemaDoCodigoTr: problemaDoCodigoTr, lerItemCatalogoTr: lerItemCatalogoTr, lerUnidadesCatalogoTr: lerUnidadesCatalogoTr,
    conferirItemTr: conferirItemTr, impedimentosTr: impedimentosTr, ordenarItensTr: ordenarItensTr, chaveValidaTr: chaveValidaTr, podeItensTr: podeItensTr, listaDoLinkTr: listaDoLinkTr, executarLinkTr: executarLinkTr, executarItensTr: executarItensTr,
  };
}
