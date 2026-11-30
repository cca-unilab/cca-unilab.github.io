// Tela Cadastros: unidades, modalidades e integrantes — regras puras (sem APIs do Google). Roda no Apps Script (cadastros.js)
// e nos testes do app. Regras: ESPECIFICACAO.md, seção 6 ("Tela Cadastros").
//
// Nada é apagado: o item fica inativo. Renomear atualiza as fichas. CPF e SIAPE ficam só na aba Usuarios (só do servidor):
// vão para a tela de quem coordena, quando ela é aberta, e nunca para a sincronização dos aparelhos.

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

/** O usuário mudou de nome: as fichas (titular e suplente) e as observações que ele escreveu acompanham. */
function renomearIntegrante(ctx, de, para) {
  if (!de || de === para) return 0;
  ctx.banco.listar('linha_historico').forEach(function (h) {
    if (h.tipo === 'anotacao' && h.usuario === de) ctx.banco.gravar('linha_historico', copiaCadastro(h, { usuario: para, atualizado_em: ctx.agora }));
  });
  return trocarNasFichas(ctx, ['integrante_titular', 'integrante_suplente'], de, para);
}

/**
 * Ação "cadastro" { op, … }. ctx: { banco, coordena, usuario (nome), agora, novoId(), lerPca(), caminhosValidos, caminhosPadrao(nome) }.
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

/* ---------------- Integrantes: CPF e SIAPE (aba Usuarios, só do servidor) ---------------- */

function cpfValido(cpf) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = function (n) {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(cpf.charAt(i)) * (n + 1 - i);
    return ((soma * 10) % 11) % 10;
  };
  return digito(9) === Number(cpf.charAt(9)) && digito(10) === Number(cpf.charAt(10));
}

/** Só o que vai para a tela de quem coordena. */
function integranteDaTela(u) {
  return { id: u.id, nome: u.nome, login: u.login, areas: u.areas || [], ativo: !!u.ativo, integrante: u.integrante || '', siape: u.siape || '', cpf: u.cpf || '' };
}

/**
 * Ação "integrantes" { op } (op vazio = listar). Só quem coordena. ctx = o de acesso_nucleo.js; usuarios: { todos(), gravar(u) }.
 * lerPca() → [{ login, vocativo, siape, cpf }] (aba Integrantes do PCA, só leitura).
 */
function executarIntegrantes(ctx, autor, usuarios, req, lerPca) {
  if (!autor.poderes || !autor.poderes.coordena) return erroCadastro('Só a Coordenação e o Administrador veem estes dados.', 403);
  const lista = function () { return { ok: true, integrantes: usuarios.todos().map(integranteDaTela).sort(function (a, b) { return a.nome.localeCompare(b.nome); }) }; };
  if (!req.op) return lista();

  if (req.op === 'salvar') {
    const u = usuarios.todos().filter(function (x) { return x.id === req.id; })[0];
    if (!u) return erroCadastro('Usuário não encontrado.');
    const siape = String(req.siape || '').replace(/\D/g, '');
    const cpf = String(req.cpf || '').replace(/\D/g, '');
    if (siape && !/^\d{5,8}$/.test(siape)) return erroCadastro('SIAPE inválido: use de 5 a 8 números.');
    if (cpf && !cpfValido(cpf)) return erroCadastro('CPF inválido. Confira os números.');
    if (['', 'SIM', 'NAO'].indexOf(String(req.integrante || '')) === -1) return erroCadastro('Escolha se a pessoa pode ser integrante.');
    const outro = usuarios.todos().filter(function (x) { return x.id !== u.id && ((cpf && x.cpf === cpf) || (siape && x.siape === siape)); })[0];
    if (outro) return erroCadastro((cpf && outro.cpf === cpf ? 'Este CPF' : 'Este SIAPE') + ' já está em ' + outro.nome + '.');
    const mudou = [];
    if ((u.siape || '') !== siape) mudou.push('SIAPE');
    if ((u.cpf || '') !== cpf) mudou.push('CPF');
    if ((u.integrante || '') !== String(req.integrante || '')) mudou.push('pode ser integrante');
    if (mudou.length) {
      u.siape = siape;
      u.cpf = cpf;
      u.integrante = String(req.integrante || '');
      u.atualizado_em = ctx.agora;
      usuarios.gravar(u);
      usuarios.auditar(autor.login, 'integrante_alterado', u.login, mudou.join(', ')); // nunca o número
    }
    return lista();
  }

  if (req.op === 'trazer_pca') {
    // Acha a pessoa pelo início do e-mail (login) e, na falta, pelo vocativo. Só preenche o que está vazio.
    const doPca = lerPca();
    let total = 0;
    usuarios.todos().forEach(function (u) {
      const p = doPca.filter(function (x) { return x.login && x.login === u.login; })[0] ||
        doPca.filter(function (x) { return x.vocativo && comparavelCadastro(x.vocativo) === comparavelCadastro(u.nome); })[0];
      if (!p) return;
      const siape = String(p.siape || '').replace(/\D/g, '');
      let cpf = String(p.cpf || '').replace(/\D/g, '');
      if (cpf.length > 8 && cpf.length < 11) cpf = ('000' + cpf).slice(-11); // a planilha antiga come o zero da frente
      const usado = function (campo, valor) { return usuarios.todos().some(function (x) { return x.id !== u.id && x[campo] === valor; }); };
      let mudou = false;
      if (!u.siape && /^\d{5,8}$/.test(siape) && !usado('siape', siape)) { u.siape = siape; mudou = true; }
      if (!u.cpf && cpfValido(cpf) && !usado('cpf', cpf)) { u.cpf = cpf; mudou = true; }
      if (!mudou) return;
      u.atualizado_em = ctx.agora;
      usuarios.gravar(u);
      total++;
    });
    if (total) usuarios.auditar(autor.login, 'integrantes_do_pca', '', total + ' usuários');
    const r = lista();
    r.quantidade = total;
    return r;
  }
  return erroCadastro('Operação desconhecida.');
}

if (typeof module !== 'undefined') {
  module.exports = { executarCadastro: executarCadastro, executarIntegrantes: executarIntegrantes, renomearIntegrante: renomearIntegrante, cpfValido: cpfValido };
}
