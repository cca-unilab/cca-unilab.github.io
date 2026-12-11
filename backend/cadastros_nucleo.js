// Tela Cadastros: unidades e modalidades (os integrantes passaram para a tela Usuários, F10) — regras puras (sem APIs do Google). Roda no Apps Script (cadastros.js)
// e nos testes do app. Regras: ESPECIFICACAO.md, seção 6 ("Tela Cadastros").
//
// Nada é apagado: o item fica inativo. Renomear atualiza as fichas.

const TIPOS_CADASTRO = { unidade: { opcao: 'unidades', campo: 'ud', nome: 'unidade' }, modalidade: { opcao: 'modalidades', campo: 'modalidade', nome: 'modalidade' } };
const MAX_NOME_CADASTRO = 80;
const MAX_DESCRICAO_CADASTRO = 160;

function erroCadastro(msg, codigo) {
  return codigo ? { ok: false, erro: msg, codigo: codigo } : { ok: false, erro: msg };
}

function textoCadastro(t) {
  return String(t === null || t === undefined ? '' : t).trim().replace(/\s+/g, ' ');
}

function comparavelCadastro(t) {
  return textoCadastro(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function copiaCadastro(registro, mudancas) {
  const r = {};
  Object.keys(registro).forEach(function (k) { r[k] = registro[k]; });
  Object.keys(mudancas).forEach(function (k) { r[k] = mudancas[k]; });
  return r;
}

function doTipo(ctx, tipo) {
  return ctx.banco.listar('cadastros').filter(function (c) { return c.tipo === tipo; });
}

/** A lista usada nos formulários (entidade "opcoes") acompanha o cadastro: só os ativos, em ordem. */
function atualizarOpcoesDoCadastro(ctx, tipo) {
  const id = TIPOS_CADASTRO[tipo].opcao;
  const atual = ctx.banco.listar('opcoes').filter(function (o) { return o.id === id; })[0];
  const valores = doTipo(ctx, tipo)
    .filter(function (c) { return c.situacao === 'ativo'; })
    .map(function (c) { return c.nome; })
    .sort(function (a, b) { return a.localeCompare(b); });
  ctx.banco.gravar('opcoes', { id: id, valores: valores, criado_em: atual ? atual.criado_em : ctx.agora, atualizado_em: ctx.agora });
}

/** Troca um texto em campos das fichas. Devolve quantas fichas mudaram. */
function trocarNasFichas(ctx, campos, de, para) {
  let total = 0;
  if (!de || de === para) return 0;
  ctx.banco.listar('fichas').forEach(function (f) {
    const mudancas = {};
    campos.forEach(function (c) { if (f[c] === de) mudancas[c] = para; });
    if (!Object.keys(mudancas).length) return;
    mudancas.atualizado_em = ctx.agora;
    ctx.banco.gravar('fichas', copiaCadastro(f, mudancas));
    total++;
  });
  return total;
}

/** O usuário mudou de nome: as fichas (titular e suplente), a equipe de planejamento (F10) e as observações acompanham. */
function renomearIntegrante(ctx, de, para) {
  if (!de || de === para) return 0;
  ctx.banco.listar('linha_historico').forEach(function (h) {
    if (h.tipo === 'anotacao' && h.usuario === de) ctx.banco.gravar('linha_historico', copiaCadastro(h, { usuario: para, atualizado_em: ctx.agora }));
  });
  ctx.banco.listar('equipes').forEach(function (e) {
    if (e.pessoa === de) ctx.banco.gravar('equipes', copiaCadastro(e, { pessoa: para, atualizado_em: ctx.agora }));
  });
  return trocarNasFichas(ctx, ['integrante_titular', 'integrante_suplente'], de, para);
}

/**
 * Ação "cadastro" { op, … }. ctx: { banco, coordena, usuario (nome), agora, novoId(), lerPca(), caminhosValidos, caminhosPadrao(nome),
 * salvarItemLinha(req), salvarCaminhoLinha(req) }.
 */
function executarCadastro(ctx, req) {
  if (!ctx.coordena) return erroCadastro('Só a Coordenação altera os cadastros.', 403);
  if (!Object.prototype.hasOwnProperty.call(OPERACOES_CADASTRO, String(req.op))) return erroCadastro('Operação desconhecida.');
  return OPERACOES_CADASTRO[req.op](ctx, req);
}

const OPERACOES_CADASTRO = {
  /** Começa com as listas do PCA atual (só leitura). Uma vez por tipo: depois, o PCA não muda mais o cadastro. */
  copiar: function (ctx, req) {
    const tipo = String(req.tipo);
    if (!Object.prototype.hasOwnProperty.call(TIPOS_CADASTRO, tipo)) return erroCadastro('Cadastro desconhecido.');
    if (doTipo(ctx, tipo).length) return erroCadastro('Este cadastro já foi começado.');
    const vistos = {};
    const novos = ctx.lerPca(tipo).map(function (x) { return { nome: textoCadastro(x.nome).slice(0, MAX_NOME_CADASTRO), descricao: textoCadastro(x.descricao).slice(0, MAX_DESCRICAO_CADASTRO) }; })
      .filter(function (x) {
        const k = comparavelCadastro(x.nome);
        if (!k || vistos[k]) return false;
        vistos[k] = true;
        return true;
      });
    if (!novos.length) return erroCadastro('A lista do PCA está vazia ou não pôde ser lida.');
    novos.forEach(function (x) {
      ctx.banco.gravar('cadastros', {
        id: ctx.novoId(), tipo: tipo, nome: x.nome, descricao: x.descricao, caminhos: tipo === 'modalidade' ? ctx.caminhosPadrao(x.nome) : [],
        situacao: 'ativo', usuario: ctx.usuario, criado_em: ctx.agora, atualizado_em: ctx.agora,
      });
    });
    atualizarOpcoesDoCadastro(ctx, tipo);
    return { ok: true, quantidade: novos.length };
  },

  /** Inclui (sem id) ou altera. Renomear atualiza as fichas que usam o nome antigo. */
  salvar: function (ctx, req) {
    const tipo = String(req.tipo);
    if (!Object.prototype.hasOwnProperty.call(TIPOS_CADASTRO, tipo)) return erroCadastro('Cadastro desconhecido.');
    const todos = doTipo(ctx, tipo);
    const antes = req.id ? todos.filter(function (c) { return c.id === req.id; })[0] : null;
    if (req.id && !antes) return erroCadastro('Item não encontrado.');
    const nome = textoCadastro(req.nome);
    if (nome.length < 2 || nome.length > MAX_NOME_CADASTRO) return erroCadastro('Informe o nome (até ' + MAX_NOME_CADASTRO + ' letras).');
    const descricao = textoCadastro(req.descricao);
    if (descricao.length > MAX_DESCRICAO_CADASTRO) return erroCadastro('Descrição longa demais (até ' + MAX_DESCRICAO_CADASTRO + ' letras).');
    const repetido = todos.filter(function (c) { return c.id !== req.id && comparavelCadastro(c.nome) === comparavelCadastro(nome); })[0];
    if (repetido) return erroCadastro('Já existe "' + repetido.nome + '"' + (repetido.situacao === 'ativo' ? '.' : ' (inativa). Reative-a em vez de criar outra.'));
    const caminhos = tipo !== 'modalidade' ? [] : (Array.isArray(req.caminhos) ? req.caminhos : []).filter(function (c, i, l) {
      return ctx.caminhosValidos.indexOf(c) !== -1 && l.indexOf(c) === i;
    });
    if (tipo === 'modalidade' && !caminhos.length) return erroCadastro('Escolha pelo menos um caminho.');
    ctx.banco.gravar('cadastros', {
      id: antes ? antes.id : ctx.novoId(), tipo: tipo, nome: nome, descricao: descricao, caminhos: caminhos,
      situacao: req.situacao === 'inativo' ? 'inativo' : 'ativo', usuario: ctx.usuario, criado_em: antes ? antes.criado_em : ctx.agora, atualizado_em: ctx.agora,
    });
    const fichas = antes ? trocarNasFichas(ctx, [TIPOS_CADASTRO[tipo].campo], antes.nome, nome) : 0;
    atualizarOpcoesDoCadastro(ctx, tipo);
    return { ok: true, fichas: fichas };
  },

  /** Linha de produção (11/12/2026): aba "Documentos e marcos" (salvarItemLinha, em linha_nucleo.js). */
  item_linha: function (ctx, req) {
    return ctx.salvarItemLinha(req);
  },

  /** Linha de produção (11/12/2026): aba "Caminhos" (salvarCaminhoLinha, em linha_nucleo.js). */
  caminho_linha: function (ctx, req) {
    return ctx.salvarCaminhoLinha(req);
  },

  /** Nome das fichas que não é de nenhum usuário: passa a ser o de um integrante da lista. */
  trocar_nome: function (ctx, req) {
    const de = String(req.de || '');
    const para = String(req.para || '');
    const lista = ctx.banco.listar('opcoes').filter(function (o) { return o.id === 'integrantes'; })[0];
    const nomes = lista ? lista.valores : [];
    if (!de || nomes.indexOf(de) !== -1) return erroCadastro('Este nome já é de um usuário.');
    if (nomes.indexOf(para) === -1) return erroCadastro('Escolha um integrante da lista.');
    const conflito = ctx.banco.listar('fichas').filter(function (f) {
      return (f.integrante_titular === de && f.integrante_suplente === para) || (f.integrante_titular === para && f.integrante_suplente === de);
    });
    if (conflito.length) return erroCadastro(para + ' já é titular ou suplente junto com ' + de + ' em ' + conflito.length + (conflito.length === 1 ? ' demanda' : ' demandas') + '. Acerte antes em Demandas.');
    return { ok: true, fichas: trocarNasFichas(ctx, ['integrante_titular', 'integrante_suplente'], de, para) };
  },
};

if (typeof module !== 'undefined') {
  module.exports = { executarCadastro: executarCadastro, renomearIntegrante: renomearIntegrante };
}
