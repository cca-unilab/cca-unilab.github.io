// Usuários, senhas, sessões e permissões (Etapa 2A). JavaScript puro — roda no Apps Script e nos testes.
// Regras: ESPECIFICACAO.md, seções 3 e 4.
//
// Estes dados ficam em abas SÓ DO SERVIDOR (Usuarios, Sessoes, Auditoria): nunca vão para os aparelhos.
// A planilha guarda só a "impressão embaralhada" da senha (hash com sal, repetido milhares de vezes) — nunca a senha.
// O código de sessão também é guardado só como hash: quem lê a planilha não consegue se passar por ninguém.
//
// ctx = {
//   usuarios, sessoes: tabelas { linhas(), atualizar(i, valores), anexar(valores) },
//   auditar(linha), cripto: { sha256(texto) → hex, aleatorioHex(n) → n caracteres hex },
//   agora: ISO, hoje: 'AAAA-MM-DD' (no fuso do órgão)
// }

var NIVEIS = ['administrador', 'coordenacao', 'chefe', 'servidor'];
var ROTULO_NIVEL = { administrador: 'Administrador', coordenacao: 'Coordenação', chefe: 'Chefe de Divisão', servidor: 'Servidor' };
var AREAS = ['CCA', 'DAPC', 'DILIC', 'SAD', 'DCCA'];

var CAMPOS_USUARIO = [
  'id', 'login', 'nome', 'nivel', 'areas', 'ativo', 'senha_sal', 'senha_hash', 'provisoria', 'provisoria_expira',
  'erros', 'bloqueado_ate', 'sessoes_desde', 'criado_em', 'atualizado_em',
];
var CAMPOS_SESSAO = ['token_hash', 'usuario_id', 'criada_em', 'ultimo_uso', 'dia', 'encerrada'];
var CAMPOS_AUDITORIA = ['data', 'usuario', 'acao', 'alvo', 'detalhe'];

var ITERACOES_SENHA = 2000;
var MIN_SENHA = 8;
var LIMITE_ERROS = 5;
var BLOQUEIO_MIN = 15;
var PROVISORIA_HORAS = 48;
var OCIOSO_MIN = 120;

var ERRO_LOGIN = 'Usuário ou senha incorretos.';

/* ---------------- Linhas ↔ objetos ---------------- */

function linhaParaObjeto(campos, linha) {
  var o = {};
  campos.forEach(function (c, i) { o[c] = linha[i] === null || linha[i] === undefined ? '' : String(linha[i]); });
  return o;
}

function objetoParaLinha(campos, o) {
  return campos.map(function (c) { return o[c] === null || o[c] === undefined ? '' : String(o[c]); });
}

function lerUsuario(linha) {
  var u = linhaParaObjeto(CAMPOS_USUARIO, linha);
  try { u.areas = u.areas ? JSON.parse(u.areas) : []; } catch (e) { u.areas = []; }
  u.ativo = u.ativo === 'SIM';
  u.erros = Number(u.erros) || 0;
  return u;
}

function gravarUsuario(ctx, i, u) {
  var copia = {};
  Object.keys(u).forEach(function (k) { copia[k] = u[k]; });
  copia.areas = JSON.stringify(u.areas || []);
  copia.ativo = u.ativo ? 'SIM' : 'NÃO';
  var linha = objetoParaLinha(CAMPOS_USUARIO, copia);
  if (i === -1) ctx.usuarios.anexar(linha);
  else ctx.usuarios.atualizar(i, linha);
}

function todosUsuarios(ctx) {
  return ctx.usuarios.linhas().map(lerUsuario).filter(function (u) { return u.id; });
}

function acharUsuario(ctx, teste) {
  var linhas = ctx.usuarios.linhas();
  for (var i = 0; i < linhas.length; i++) {
    var u = lerUsuario(linhas[i]);
    if (u.id && teste(u)) return { i: i, u: u };
  }
  return null;
}

function auditar(ctx, quem, acao, alvo, detalhe) {
  if (ctx.auditar) ctx.auditar(objetoParaLinha(CAMPOS_AUDITORIA, { data: ctx.agora, usuario: quem || '', acao: acao, alvo: alvo || '', detalhe: detalhe || '' }));
}

/* ---------------- Senhas ---------------- */

/** "Fulano@unilab.edu.br", " fulano " → "fulano". */
function normalizarLogin(t) {
  return String(t || '').trim().toLowerCase().split('@')[0].replace(/\s+/g, '');
}

function hashSenha(cripto, senha, sal) {
  var h = cripto.sha256(sal + ':' + senha);
  for (var i = 1; i < ITERACOES_SENHA; i++) h = cripto.sha256(h + sal);
  return h;
}

/** Comparação que leva o mesmo tempo acerte ou erre (não dá pistas a quem tenta adivinhar). */
function iguais(a, b) {
  a = String(a); b = String(b);
  var dif = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) dif |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return dif === 0;
}

var SENHAS_OBVIAS = ['password', 'senha', 'qwerty', 'abcdefgh', 'abc12345', 'unilab', 'mudar', 'trocar', 'admin', 'nova'];

/** '' se a senha serve; senão, o motivo (texto para o usuário). */
function problemaDaSenha(senha, login, nome) {
  var s = String(senha || '');
  if (s.length < MIN_SENHA) return 'A senha precisa ter pelo menos ' + MIN_SENHA + ' caracteres.';
  var b = s.toLowerCase();
  if (/^(.)\1+$/.test(b)) return 'A senha não pode repetir um único caractere.';
  var seq = '0123456789012345678909876543210abcdefghijklmnopqrstuvwxyz';
  if (seq.indexOf(b) !== -1) return 'A senha não pode ser uma sequência (como 12345678).';
  var semNumeros = b.replace(/[\d\s.\-_!@#]+/g, '');
  for (var i = 0; i < SENHAS_OBVIAS.length; i++) {
    if (semNumeros === SENHAS_OBVIAS[i] || b.indexOf(SENHAS_OBVIAS[i] + '20') === 0) return 'Essa senha é muito fácil de adivinhar.';
  }
  if (/^nova-?\d+$/.test(b)) return 'Crie uma senha sua, diferente da provisória.';
  var l = normalizarLogin(login);
  if (l && l.length >= 4 && b.indexOf(l) !== -1) return 'A senha não pode conter o seu usuário.';
  var partes = String(nome || '').toLowerCase().split(/\s+/).filter(function (p) { return p.length >= 4; });
  for (var j = 0; j < partes.length; j++) if (b.indexOf(partes[j]) !== -1) return 'A senha não pode conter o seu nome.';
  return '';
}

/** "NOVA-123456": 6 números sorteados (um milhão de combinações; com o bloqueio, impossível adivinhar em 48h). */
function gerarProvisoria(cripto) {
  var n = parseInt(cripto.aleatorioHex(10), 16) % 1000000;
  return 'NOVA-' + ('000000' + n).slice(-6);
}

function somarMinutos(iso, min) {
  return new Date(new Date(iso).getTime() + min * 60000).toISOString();
}

function definirProvisoria(ctx, u) {
  var senha = gerarProvisoria(ctx.cripto);
  u.senha_sal = ctx.cripto.aleatorioHex(32);
  u.senha_hash = hashSenha(ctx.cripto, senha, u.senha_sal);
  u.provisoria = 'SIM';
  u.provisoria_expira = somarMinutos(ctx.agora, PROVISORIA_HORAS * 60);
  u.erros = 0;
  u.bloqueado_ate = '';
  u.sessoes_desde = ctx.agora; // derruba as sessões abertas
  u.atualizado_em = ctx.agora;
  return senha;
}

/* ---------------- O que o app pode saber do usuário ---------------- */

function usuarioPublico(u, agora) {
  return {
    id: u.id,
    login: u.login,
    nome: u.nome,
    nivel: u.nivel,
    areas: u.areas || [],
    ativo: !!u.ativo,
    /** Tem senha provisória ainda não trocada. */
    senha_pendente: u.provisoria === 'SIM' || u.provisoria === 'USADA',
    bloqueado: !!(u.bloqueado_ate && agora && u.bloqueado_ate > agora),
  };
}

/* ---------------- Login e sessão ---------------- */

/** Usuário e senha → sessão nova. Sempre calcula o hash (mesmo sem usuário) para não revelar quem existe. */
function entrar(ctx, login, senha) {
  var achado = acharUsuario(ctx, function (u) { return u.login === normalizarLogin(login); });
  var u = achado && achado.u;
  var hash = hashSenha(ctx.cripto, String(senha || ''), u ? u.senha_sal : 'x');
  if (!u || !u.ativo || !u.senha_hash) {
    auditar(ctx, normalizarLogin(login), 'login_recusado', '', u ? 'usuário desativado' : 'usuário inexistente');
    return { ok: false, erro: ERRO_LOGIN, codigo: 401 };
  }
  if (u.bloqueado_ate && u.bloqueado_ate > ctx.agora) {
    var min = Math.ceil((new Date(u.bloqueado_ate).getTime() - new Date(ctx.agora).getTime()) / 60000);
    return { ok: false, erro: 'Conta bloqueada por excesso de tentativas. Tente de novo em ' + min + ' min.', codigo: 423 };
  }
  if (!iguais(hash, u.senha_hash)) {
    u.erros += 1;
    var detalhe = 'erro ' + u.erros + ' de ' + LIMITE_ERROS;
    if (u.erros >= LIMITE_ERROS) {
      u.erros = 0;
      u.bloqueado_ate = somarMinutos(ctx.agora, BLOQUEIO_MIN);
      detalhe = 'conta bloqueada por ' + BLOQUEIO_MIN + ' min';
    }
    gravarUsuario(ctx, achado.i, u);
    auditar(ctx, u.login, 'login_recusado', '', detalhe);
    if (u.bloqueado_ate > ctx.agora) {
      return { ok: false, erro: 'Senha incorreta ' + LIMITE_ERROS + ' vezes: conta bloqueada por ' + BLOQUEIO_MIN + ' minutos.', codigo: 423 };
    }
    return { ok: false, erro: ERRO_LOGIN, codigo: 401 };
  }
  if (u.provisoria === 'USADA') {
    auditar(ctx, u.login, 'login_recusado', '', 'provisória já usada');
    return { ok: false, erro: 'Esta senha provisória já foi usada. Peça uma nova ao administrador.', codigo: 401 };
  }
  if (u.provisoria === 'SIM' && u.provisoria_expira < ctx.agora) {
    auditar(ctx, u.login, 'login_recusado', '', 'provisória expirada');
    return { ok: false, erro: 'A senha provisória expirou (vale 48 horas). Peça uma nova ao administrador.', codigo: 401 };
  }

  u.erros = 0;
  u.bloqueado_ate = '';
  if (u.provisoria === 'SIM') u.provisoria = 'USADA'; // uso único: daqui só dá para trocar a senha
  gravarUsuario(ctx, achado.i, u);

  var token = ctx.cripto.aleatorioHex(64);
  var sessao = { token_hash: ctx.cripto.sha256(token), usuario_id: u.id, criada_em: ctx.agora, ultimo_uso: ctx.agora, dia: ctx.hoje, encerrada: '' };
  // Reaproveita a linha de uma sessão vencida (a aba não cresce sem fim)
  var linhas = ctx.sessoes.linhas();
  var livre = -1;
  for (var i = 0; i < linhas.length && livre === -1; i++) {
    var s = linhaParaObjeto(CAMPOS_SESSAO, linhas[i]);
    if (!s.token_hash || s.encerrada === 'SIM' || s.dia < ctx.hoje) livre = i;
  }
  if (livre === -1) ctx.sessoes.anexar(objetoParaLinha(CAMPOS_SESSAO, sessao));
  else ctx.sessoes.atualizar(livre, objetoParaLinha(CAMPOS_SESSAO, sessao));

  auditar(ctx, u.login, 'login', '', u.provisoria === 'USADA' ? 'senha provisória' : '');
  return { ok: true, token: token, usuario: usuarioPublico(u, ctx.agora), trocar_senha: u.provisoria === 'USADA' };
}

function encerrarSessaoNaLinha(ctx, i, s) {
  s.encerrada = 'SIM';
  ctx.sessoes.atualizar(i, objetoParaLinha(CAMPOS_SESSAO, s));
}

/**
 * Confere o código de sessão de uma requisição. `ativo` = a pessoa mexeu no app desde a última chamada
 * (sincronizações automáticas em segundo plano NÃO contam como uso, senão a sessão nunca ficaria ociosa).
 */
function validarSessao(ctx, token, ativo) {
  if (!token) return { ok: false, erro: 'Entre com seu usuário e senha.', codigo: 401 };
  var th = ctx.cripto.sha256(String(token));
  var linhas = ctx.sessoes.linhas();
  for (var i = 0; i < linhas.length; i++) {
    if (!iguais(linhas[i][0], th)) continue;
    var s = linhaParaObjeto(CAMPOS_SESSAO, linhas[i]);
    var fim = function (msg) { return { ok: false, erro: msg, codigo: 401 }; };
    if (s.encerrada === 'SIM') return fim('A sessão foi encerrada. Entre novamente.');
    if (s.dia !== ctx.hoje) return fim('A sessão termina no fim de cada dia. Entre novamente.');
    if (new Date(ctx.agora).getTime() - new Date(s.ultimo_uso).getTime() > OCIOSO_MIN * 60000) {
      encerrarSessaoNaLinha(ctx, i, s);
      return fim('A sessão terminou depois de 2 horas sem uso. Entre novamente.');
    }
    var achado = acharUsuario(ctx, function (u) { return u.id === s.usuario_id; });
    if (!achado || !achado.u.ativo) return fim('Este usuário foi desativado.');
    if (achado.u.sessoes_desde && s.criada_em < achado.u.sessoes_desde) return fim('A sessão foi encerrada pela Coordenação ou pelo administrador. Entre novamente.');
    if (ativo) {
      s.ultimo_uso = ctx.agora;
      ctx.sessoes.atualizar(i, objetoParaLinha(CAMPOS_SESSAO, s));
    }
    return { ok: true, usuario: achado.u, i_usuario: achado.i, i_sessao: i, trocar_senha: achado.u.provisoria === 'USADA' };
  }
  return { ok: false, erro: 'A sessão não é mais válida. Entre novamente.', codigo: 401 };
}

function sair(ctx, sessao) {
  var s = linhaParaObjeto(CAMPOS_SESSAO, ctx.sessoes.linhas()[sessao.i_sessao]);
  encerrarSessaoNaLinha(ctx, sessao.i_sessao, s);
  auditar(ctx, sessao.usuario.login, 'sair');
  return { ok: true };
}

/** Troca de senha. Com a provisória (primeiro acesso / reset) não pede a senha atual: o login já a conferiu. */
function trocarSenha(ctx, sessao, atual, nova) {
  var u = sessao.usuario;
  if (u.provisoria !== 'USADA' && !iguais(hashSenha(ctx.cripto, String(atual || ''), u.senha_sal), u.senha_hash)) {
    auditar(ctx, u.login, 'troca_senha_recusada', '', 'senha atual incorreta');
    return { ok: false, erro: 'A senha atual está incorreta.', codigo: 400 };
  }
  var problema = problemaDaSenha(nova, u.login, u.nome);
  if (problema) return { ok: false, erro: problema, codigo: 400 };
  if (atual && atual === nova) return { ok: false, erro: 'A senha nova precisa ser diferente da atual.', codigo: 400 };
  u.senha_sal = ctx.cripto.aleatorioHex(32);
  u.senha_hash = hashSenha(ctx.cripto, String(nova), u.senha_sal);
  u.provisoria = '';
  u.provisoria_expira = '';
  u.atualizado_em = ctx.agora;
  gravarUsuario(ctx, sessao.i_usuario, u);
  // Encerra as OUTRAS sessões desta pessoa (outros aparelhos entram de novo com a senha nova)
  ctx.sessoes.linhas().forEach(function (l, i) {
    var s = linhaParaObjeto(CAMPOS_SESSAO, l);
    if (i !== sessao.i_sessao && s.usuario_id === u.id && s.encerrada !== 'SIM') encerrarSessaoNaLinha(ctx, i, s);
  });
  auditar(ctx, u.login, 'troca_senha');
  return { ok: true, usuario: usuarioPublico(u, ctx.agora) };
}

/* ---------------- Gestão de usuários ---------------- */

var gerencia = function (u) { return u.nivel === 'administrador'; };
var encerraSessoes = function (u) { return u.nivel === 'administrador' || u.nivel === 'coordenacao'; };

function negar(msg) { return { ok: false, erro: msg || 'Você não tem permissão para isso.', codigo: 403 }; }

function listarUsuarios(ctx, autor) {
  if (!encerraSessoes(autor)) return negar();
  return {
    ok: true,
    usuarios: todosUsuarios(ctx).map(function (u) { return usuarioPublico(u, ctx.agora); }).sort(function (a, b) { return a.nome.localeCompare(b.nome); }),
  };
}

/** Cria (sem id) ou altera um usuário. Ao criar, devolve a senha provisória (mostrada UMA vez ao administrador). */
function salvarUsuario(ctx, autor, dados) {
  if (!gerencia(autor)) return negar();
  dados = dados || {};
  var nome = String(dados.nome || '').trim().replace(/\s+/g, ' ');
  var login = normalizarLogin(dados.login);
  var nivel = String(dados.nivel || '');
  var areas = (dados.areas || []).filter(function (a, i, l) { return AREAS.indexOf(a) !== -1 && l.indexOf(a) === i; });
  if (nome.length < 3) return negar('Informe o nome.');
  if (!/^[a-z0-9._-]{3,40}$/.test(login)) return negar('Usuário inválido: use letras, números, ponto ou hífen (ex.: o início do e-mail institucional).');
  if (NIVEIS.indexOf(nivel) === -1) return negar('Nível inválido.');
  var alvo = dados.id ? acharUsuario(ctx, function (u) { return u.id === dados.id; }) : null;
  if (nivel === 'administrador' && !(alvo && alvo.u.nivel === 'administrador')) {
    return negar('Só existe um administrador. Para ausências, use a delegação (em breve).');
  }

  var repetido = acharUsuario(ctx, function (u) { return u.login === login && u.id !== dados.id; });
  if (repetido) return negar('Já existe um usuário "' + login + '".');

  if (!dados.id) {
    var novo = {
      id: ctx.cripto.aleatorioHex(16), login: login, nome: nome, nivel: nivel, areas: areas, ativo: true,
      erros: 0, bloqueado_ate: '', criado_em: ctx.agora, atualizado_em: ctx.agora,
    };
    var senha = definirProvisoria(ctx, novo);
    gravarUsuario(ctx, -1, novo);
    auditar(ctx, autor.login, 'usuario_criado', login, ROTULO_NIVEL[nivel] + ' · ' + areas.join(', '));
    return { ok: true, usuario: usuarioPublico(novo, ctx.agora), senha_provisoria: senha };
  }

  var achado = alvo;
  if (!achado) return negar('Usuário não encontrado.');
  var u = achado.u;
  if (u.nivel === 'administrador') {
    // O administrador principal só pode ter o próprio nome e áreas alterados (nunca nível nem desativação)
    if (u.id !== autor.id) return negar('Ninguém pode alterar o administrador principal.');
    nivel = 'administrador';
    dados.ativo = true;
  }
  if (u.id === autor.id && dados.ativo === false) return negar('Você não pode desativar a sua própria conta.');
  var antes = ROTULO_NIVEL[u.nivel] + ' · ' + u.areas.join(', ') + (u.ativo ? '' : ' · desativado');
  var desativou = u.ativo && dados.ativo === false;
  u.nome = nome;
  u.login = login;
  u.nivel = nivel;
  u.areas = areas;
  u.ativo = dados.ativo !== false;
  if (desativou) u.sessoes_desde = ctx.agora;
  u.atualizado_em = ctx.agora;
  gravarUsuario(ctx, achado.i, u);
  auditar(ctx, autor.login, 'usuario_alterado', login, antes + ' → ' + ROTULO_NIVEL[nivel] + ' · ' + areas.join(', ') + (u.ativo ? '' : ' · desativado'));
  return { ok: true, usuario: usuarioPublico(u, ctx.agora) };
}

function resetarSenha(ctx, autor, id) {
  if (!gerencia(autor)) return negar();
  var achado = acharUsuario(ctx, function (u) { return u.id === id; });
  if (!achado) return negar('Usuário não encontrado.');
  if (achado.u.nivel === 'administrador') return negar('A senha do administrador só é recuperada pelo editor do Apps Script.');
  var senha = definirProvisoria(ctx, achado.u);
  gravarUsuario(ctx, achado.i, achado.u);
  auditar(ctx, autor.login, 'senha_resetada', achado.u.login);
  return { ok: true, usuario: usuarioPublico(achado.u, ctx.agora), senha_provisoria: senha };
}

function encerrarSessoesDe(ctx, autor, id) {
  if (!encerraSessoes(autor)) return negar();
  var achado = acharUsuario(ctx, function (u) { return u.id === id; });
  if (!achado) return negar('Usuário não encontrado.');
  if (achado.u.nivel === 'administrador' && autor.id !== achado.u.id) return negar('Ninguém pode alterar o administrador principal.');
  achado.u.sessoes_desde = ctx.agora;
  achado.u.atualizado_em = ctx.agora;
  gravarUsuario(ctx, achado.i, achado.u);
  auditar(ctx, autor.login, 'sessoes_encerradas', achado.u.login);
  return { ok: true };
}

/**
 * Executada pelo dono da planilha no editor do Apps Script: cria a conta do administrador ou, se já existe,
 * gera uma nova senha provisória para ela (recuperação de último recurso). Devolve a senha provisória.
 */
function prepararAdministrador(ctx, login, nome) {
  var achado = acharUsuario(ctx, function (u) { return u.nivel === 'administrador'; });
  var u = achado ? achado.u : {
    id: ctx.cripto.aleatorioHex(16), login: normalizarLogin(login), nome: nome, nivel: 'administrador', areas: ['CCA'],
    ativo: true, erros: 0, bloqueado_ate: '', criado_em: ctx.agora, atualizado_em: ctx.agora,
  };
  u.ativo = true;
  var senha = definirProvisoria(ctx, u);
  gravarUsuario(ctx, achado ? achado.i : -1, u);
  auditar(ctx, u.login, achado ? 'administrador_recuperado' : 'administrador_criado', '', 'pelo editor do Apps Script');
  return { login: u.login, senha: senha };
}

/* ---------------- Permissões de gravação (o servidor confere; a tela só ajuda) ---------------- */

/**
 * Campos que o usuário pode gravar em cada entidade: '*' (todos) ou lista.
 * Coordenação e Administrador editam tudo; nas demais, cada área edita a sua fase.
 * (Mesma tabela em app/src/dominio/acesso.ts — um teste garante que as duas são iguais.)
 */
function camposPermitidos(u, entidade) {
  if (!u) return [];
  if (u.nivel === 'administrador' || u.nivel === 'coordenacao') return '*';
  if (entidade !== 'fichas') return [];
  var campos = [];
  var areas = u.areas || [];
  if (areas.indexOf('DAPC') !== -1) campos.push('valor_pesquisa');
  if (areas.indexOf('DILIC') !== -1 || areas.indexOf('SAD') !== -1) campos.push('valor_homologado');
  return campos;
}

var CAMPOS_DE_CONTROLE = ['id', 'criado_em', 'atualizado_em'];

/**
 * Filtro usado por aplicarOperacoes: devolve o registro a gravar ({registro}) ou a recusa ({erro}).
 * Para quem edita só alguns campos, parte do que JÁ ESTÁ no servidor (ou da ficha vazia) e aplica só
 * os campos permitidos — o resto que veio do aparelho é ignorado.
 */
function filtroDePermissao(u, vazio) {
  return function (entidade, novo, existente) {
    var campos = camposPermitidos(u, entidade);
    if (campos === '*') return { registro: novo };
    if (!campos.length) return { erro: 'Você não tem permissão para alterar estes dados.' };
    var base = existente || (vazio && vazio(entidade, novo));
    if (!base) return { erro: 'Você não tem permissão para criar estes dados.' };
    var r = {};
    Object.keys(base).forEach(function (k) { r[k] = base[k]; });
    campos.concat(CAMPOS_DE_CONTROLE).forEach(function (k) { if (k in novo) r[k] = novo[k]; });
    if (!existente) r.criado_em = novo.criado_em;
    return { registro: r };
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    NIVEIS: NIVEIS, AREAS: AREAS, CAMPOS_USUARIO: CAMPOS_USUARIO, CAMPOS_SESSAO: CAMPOS_SESSAO, CAMPOS_AUDITORIA: CAMPOS_AUDITORIA,
    normalizarLogin: normalizarLogin, problemaDaSenha: problemaDaSenha, gerarProvisoria: gerarProvisoria, hashSenha: hashSenha,
    entrar: entrar, validarSessao: validarSessao, sair: sair, trocarSenha: trocarSenha,
    listarUsuarios: listarUsuarios, salvarUsuario: salvarUsuario, resetarSenha: resetarSenha, encerrarSessoesDe: encerrarSessoesDe,
    prepararAdministrador: prepararAdministrador, camposPermitidos: camposPermitidos, filtroDePermissao: filtroDePermissao,
    usuarioPublico: usuarioPublico,
  };
}
