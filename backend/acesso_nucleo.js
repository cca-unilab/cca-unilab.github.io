// Usuários, senhas, sessões e permissões (Etapas 2A e 2B). JavaScript puro — roda no Apps Script e nos testes.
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

const NIVEIS = ['administrador', 'coordenacao', 'chefe', 'servidor'];
const ROTULO_NIVEL = { administrador: 'Administrador', coordenacao: 'Coordenação', chefe: 'Chefe de Divisão', servidor: 'Servidor' };
const AREAS = ['CCA', 'DAPC', 'DILIC', 'SAD', 'DCCA'];

const CAMPOS_USUARIO = [
  'id', 'login', 'nome', 'nivel', 'areas', 'ativo', 'senha_sal', 'senha_hash', 'provisoria', 'provisoria_expira',
  'erros', 'bloqueado_ate', 'sessoes_desde', 'criado_em', 'atualizado_em',
  // Etapa 2B (campos novos sempre no fim)
  'admin_sal', 'admin_hash', 'admin_erros', 'admin_bloqueado_ate', 'substituto_ate', 'delegado_ate',
  // Cadastros (30/11/2026): nunca entram em usuarioPublico. integrante: '' (pela área), 'SIM' ou 'NAO'
  'siape', 'cpf', 'integrante',
  // Pessoas (F10, 03/12/2026). nome = o Vocativo (usado nas fichas e nas telas). acesso: '' (entra no sistema) ou 'NAO'
  // (pessoa de outra unidade, só integrante: sem usuário nem senha). unidade: da lista de Unidades do Cadastro.
  'nome_completo', 'email', 'unidade', 'acesso',
  // Agenda da equipe (F11, 03/12/2026): 'AAAA-MM-DD'. Só o Administrador vê; a Agenda mostra só dia e mês.
  'nascimento',
];
const CAMPOS_SESSAO = ['token_hash', 'usuario_id', 'criada_em', 'ultimo_uso', 'dia', 'encerrada', 'admin_ate'];
const CAMPOS_AUDITORIA = ['data', 'usuario', 'acao', 'alvo', 'detalhe'];

const ITERACOES_SENHA = 2000;
const MIN_SENHA = 8;
const LIMITE_ERROS = 5;
const BLOQUEIO_MIN = 15;
const PROVISORIA_HORAS = 48;
const OCIOSO_MIN = 120;
const USO_GRAVADO_A_CADA_MIN = 5;

const ERRO_LOGIN = 'Usuário ou senha incorretos.';

// Etapa 2B — modo administrador
const MODO_ADMIN_MIN = 15;
const LIMITE_ERROS_ADMIN = 3;
const BLOQUEIO_ADMIN_MIN = 60;
/** Coordenador substituto sem data de término. */
const SEM_PRAZO = 'SEM_PRAZO';

/* ---------------- Linhas ↔ objetos ---------------- */

function linhaParaObjeto(campos, linha) {
  const o = {};
  campos.forEach(function (c, i) { o[c] = linha[i] === null || linha[i] === undefined ? '' : String(linha[i]); });
  return o;
}

function objetoParaLinha(campos, o) {
  return campos.map(function (c) { return o[c] === null || o[c] === undefined ? '' : String(o[c]); });
}

function lerUsuario(linha) {
  const u = linhaParaObjeto(CAMPOS_USUARIO, linha);
  try { u.areas = u.areas ? JSON.parse(u.areas) : []; } catch (e) { u.areas = []; }
  u.ativo = u.ativo === 'SIM';
  u.erros = Number(u.erros) || 0;
  u.admin_erros = Number(u.admin_erros) || 0;
  return u;
}

function gravarUsuario(ctx, i, u) {
  const copia = {};
  Object.keys(u).forEach(function (k) { copia[k] = u[k]; });
  copia.areas = JSON.stringify(u.areas || []);
  copia.ativo = u.ativo ? 'SIM' : 'NÃO';
  const linha = objetoParaLinha(CAMPOS_USUARIO, copia);
  if (i === -1) ctx.usuarios.anexar(linha);
  else ctx.usuarios.atualizar(i, linha);
}

function todosUsuarios(ctx) {
  return ctx.usuarios.linhas().map(lerUsuario).filter(function (u) { return u.id; });
}

function acharUsuario(ctx, teste) {
  const linhas = ctx.usuarios.linhas();
  for (let i = 0; i < linhas.length; i++) {
    const u = lerUsuario(linhas[i]);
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
  let h = cripto.sha256(sal + ':' + senha);
  for (let i = 1; i < ITERACOES_SENHA; i++) h = cripto.sha256(h + sal);
  return h;
}

/** Comparação que leva o mesmo tempo acerte ou erre (não dá pistas a quem tenta adivinhar). */
function iguais(a, b) {
  a = String(a); b = String(b);
  let dif = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) dif |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return dif === 0;
}

const SENHAS_OBVIAS = ['password', 'senha', 'qwerty', 'abcdefgh', 'abc12345', 'unilab', 'mudar', 'trocar', 'admin', 'nova'];

/** '' se a senha serve; senão, o motivo (texto para o usuário). */
function problemaDaSenha(senha, login, nome) {
  const s = String(senha || '');
  if (s.length < MIN_SENHA) return 'A senha precisa ter pelo menos ' + MIN_SENHA + ' caracteres.';
  const b = s.toLowerCase();
  if (/^(.)\1+$/.test(b)) return 'A senha não pode repetir um único caractere.';
  const seq = '0123456789012345678909876543210abcdefghijklmnopqrstuvwxyz';
  if (seq.indexOf(b) !== -1) return 'A senha não pode ser uma sequência (como 12345678).';
  const semNumeros = b.replace(/[\d\s.\-_!@#]+/g, '');
  for (let i = 0; i < SENHAS_OBVIAS.length; i++) {
    if (semNumeros === SENHAS_OBVIAS[i] || b.indexOf(SENHAS_OBVIAS[i] + '20') === 0) return 'Essa senha é muito fácil de adivinhar.';
  }
  if (/^nova-?\d+$/.test(b)) return 'Crie uma senha sua, diferente da provisória.';
  const l = normalizarLogin(login);
  if (l && l.length >= 4 && b.indexOf(l) !== -1) return 'A senha não pode conter o seu usuário.';
  const partes = String(nome || '').toLowerCase().split(/\s+/).filter(function (p) { return p.length >= 4; });
  for (let j = 0; j < partes.length; j++) if (b.indexOf(partes[j]) !== -1) return 'A senha não pode conter o seu nome.';
  return '';
}

/** "NOVA-123456": 6 números sorteados (um milhão de combinações; com o bloqueio, impossível adivinhar em 48h). */
function gerarProvisoria(cripto) {
  const n = parseInt(cripto.aleatorioHex(10), 16) % 1000000;
  return 'NOVA-' + ('000000' + n).slice(-6);
}

function somarMinutos(iso, min) {
  return new Date(new Date(iso).getTime() + min * 60000).toISOString();
}

function definirProvisoria(ctx, u) {
  const senha = gerarProvisoria(ctx.cripto);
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

/* ---------------- Poderes (Etapa 2B) ---------------- */

/** A função vale até o fim do dia `ate` (inclusive); SEM_PRAZO vale até alguém desligar. */
function funcaoAtiva(ate, hoje) {
  return ate === SEM_PRAZO || (!!ate && ate >= hoje);
}

/**
 * O que a pessoa pode fazer AGORA:
 *  coordena — edita tudo (Coordenação, Administrador, coordenador substituto em exercício);
 *  gerencia — gestão de usuários (Administrador com o modo administrador ligado, ou o administrador delegado).
 * `sessao` (opcional) = linha da sessão atual, para saber se o modo administrador está ligado.
 */
function poderes(u, ctx, sessao) {
  const admin = u.nivel === 'administrador';
  const substituto = funcaoAtiva(u.substituto_ate, ctx.hoje);
  const delegado = !admin && funcaoAtiva(u.delegado_ate, ctx.hoje) && u.delegado_ate !== SEM_PRAZO;
  const modoAdminAte = admin && sessao && sessao.admin_ate && sessao.admin_ate > ctx.agora ? sessao.admin_ate : '';
  // Temporário (07/12/2026): até liberar o sistema, o modo administrador fica sempre ligado (ctx.adminSempreLigado)
  const sempre = admin && !!ctx.adminSempreLigado;
  return {
    coordena: admin || u.nivel === 'coordenacao' || substituto,
    gerencia: sempre || !!modoAdminAte || delegado,
    modo_admin_sempre: sempre,
    substituto: substituto,
    delegado: delegado,
    modo_admin_ate: modoAdminAte,
  };
}

function usuarioPublico(u, agora, ctx, sessao) {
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
    substituto_ate: u.substituto_ate || '',
    delegado_ate: u.delegado_ate || '',
    admin_senha_definida: !!u.admin_hash,
    poderes: ctx ? poderes(u, ctx, sessao) : u.poderes,
  };
}

/**
 * Pessoa na tela Usuários (F10): os dados públicos e o cadastro. SIAPE: todos que veem a tela. CPF: só quem gerencia
 * usuários (o Administrador); para os demais, só se há CPF (03/12/2026).
 */
function pessoaDaLista(u, ctx, autor) {
  const p = usuarioPublico(u, ctx.agora, ctx);
  p.nome_completo = u.nome_completo || '';
  p.email = u.email || '';
  p.unidade = u.unidade || '';
  p.sem_acesso = u.acesso === 'NAO';
  p.siape = u.siape || '';
  p.integrante = u.integrante || '';
  p.tem_cpf = !!u.cpf;
  if (gerencia(autor)) {
    p.cpf = u.cpf || '';
    p.nascimento = aniversarioDe(u.nascimento); // 'MM-DD': o ano nunca sai do servidor
  }
  return p;
}

/** CPF com os dígitos verificadores certos (11 números). */
function cpfValido(cpf) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = function (n) {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(cpf.charAt(i)) * (n + 1 - i);
    return ((soma * 10) % 11) % 10;
  };
  return digito(9) === Number(cpf.charAt(9)) && digito(10) === Number(cpf.charAt(10));
}

/**
 * Aniversário (07/12/2026; antes, data de nascimento da F11): só dia e mês, 'MM-DD'. Fica na coluna "nascimento" da aba
 * Usuarios. Aceita também a data completa antiga ('AAAA-MM-DD') e tira o ano. Devolve '' se não for uma data que existe
 * (29/02 vale).
 */
function aniversarioDe(valor) {
  const t = String(valor || '').trim();
  const md = /^\d{4}-\d{2}-\d{2}$/.test(t) ? t.slice(5) : t;
  if (!/^\d{2}-\d{2}$/.test(md)) return '';
  const p = md.split('-').map(Number);
  const dt = new Date(Date.UTC(2000, p[0] - 1, p[1])); // 2000 é bissexto: 29/02 existe
  return dt.getUTCMonth() === p[0] - 1 && dt.getUTCDate() === p[1] ? md : '';
}

/* ---------------- Login e sessão ---------------- */

/** Usuário e senha → sessão nova. Sempre calcula o hash (mesmo sem usuário) para não revelar quem existe. */
function entrar(ctx, login, senha) {
  const achado = acharUsuario(ctx, function (u) { return u.login === normalizarLogin(login); });
  const u = achado && achado.u;
  const hash = hashSenha(ctx.cripto, String(senha || ''), u ? u.senha_sal : 'x');
  if (!u || !u.ativo || !u.senha_hash || u.acesso === 'NAO' || !u.login) {
    auditar(ctx, normalizarLogin(login), 'login_recusado', '', u ? 'usuário desativado ou sem acesso' : 'usuário inexistente');
    return { ok: false, erro: ERRO_LOGIN, codigo: 401 };
  }
  if (u.bloqueado_ate && u.bloqueado_ate > ctx.agora) {
    const min = Math.ceil((new Date(u.bloqueado_ate).getTime() - new Date(ctx.agora).getTime()) / 60000);
    return { ok: false, erro: 'Conta bloqueada por excesso de tentativas. Tente de novo em ' + min + ' min.', codigo: 423 };
  }
  if (!iguais(hash, u.senha_hash)) {
    u.erros += 1;
    let detalhe = 'erro ' + u.erros + ' de ' + LIMITE_ERROS;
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

  const token = ctx.cripto.aleatorioHex(64);
  const sessao = { token_hash: ctx.cripto.sha256(token), usuario_id: u.id, criada_em: ctx.agora, ultimo_uso: ctx.agora, dia: ctx.hoje, encerrada: '' };
  // Reaproveita a linha de uma sessão vencida (a aba não cresce sem fim)
  const linhas = ctx.sessoes.linhas();
  let livre = -1;
  for (let i = 0; i < linhas.length && livre === -1; i++) {
    const s = linhaParaObjeto(CAMPOS_SESSAO, linhas[i]);
    if (!s.token_hash || s.encerrada === 'SIM' || s.dia < ctx.hoje) livre = i;
  }
  if (livre === -1) ctx.sessoes.anexar(objetoParaLinha(CAMPOS_SESSAO, sessao));
  else ctx.sessoes.atualizar(livre, objetoParaLinha(CAMPOS_SESSAO, sessao));

  auditar(ctx, u.login, 'login', '', u.provisoria === 'USADA' ? 'senha provisória' : '');
  return { ok: true, token: token, usuario: usuarioPublico(u, ctx.agora, ctx), trocar_senha: u.provisoria === 'USADA' };
}

/**
 * Senha conferida errada DENTRO de uma sessão (trocar senha, criar senha de administrador): conta no mesmo
 * limite do login (5 erros → conta bloqueada 15 min e esta sessão encerrada). Sem isso, quem pegasse uma sessão
 * aberta poderia tentar senhas sem limite por esses formulários.
 */
function erroDeSenhaNaSessao(ctx, sessao, acao, detalhe) {
  const u = sessao.usuario;
  u.erros += 1;
  let msg = '';
  if (u.erros >= LIMITE_ERROS) {
    u.erros = 0;
    u.bloqueado_ate = somarMinutos(ctx.agora, BLOQUEIO_MIN);
    encerrarSessaoNaLinha(ctx, sessao.i_sessao, sessao.sessao);
    msg = ' Erros demais: conta bloqueada por ' + BLOQUEIO_MIN + ' minutos.';
    detalhe += ' · conta bloqueada';
  }
  gravarUsuario(ctx, sessao.i_usuario, u);
  auditar(ctx, u.login, acao, '', detalhe);
  return msg;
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
  const th = ctx.cripto.sha256(String(token));
  const linhas = ctx.sessoes.linhas();
  for (let i = 0; i < linhas.length; i++) {
    if (!iguais(linhas[i][0], th)) continue;
    const s = linhaParaObjeto(CAMPOS_SESSAO, linhas[i]);
    const fim = function (msg) { return { ok: false, erro: msg, codigo: 401 }; };
    if (s.encerrada === 'SIM') return fim('A sessão foi encerrada. Entre novamente.');
    if (s.dia !== ctx.hoje) return fim('A sessão termina no fim de cada dia. Entre novamente.');
    if (new Date(ctx.agora).getTime() - new Date(s.ultimo_uso).getTime() > OCIOSO_MIN * 60000) {
      encerrarSessaoNaLinha(ctx, i, s);
      return fim('A sessão terminou depois de 2 horas sem uso. Entre novamente.');
    }
    const achado = acharUsuario(ctx, function (u) { return u.id === s.usuario_id; });
    if (!achado || !achado.u.ativo) return fim('Este usuário foi desativado.');
    if (achado.u.sessoes_desde && s.criada_em < achado.u.sessoes_desde) return fim('A sessão foi encerrada pela Coordenação ou pelo administrador. Entre novamente.');
    // 09/12/2026: grava o "último uso" no máximo a cada 5 minutos (cada gravação custa tempo, com a trava presa). A sessão
    // pode terminar até 5 minutos ANTES das 2 horas sem uso, nunca depois.
    if (ativo && new Date(ctx.agora).getTime() - new Date(s.ultimo_uso).getTime() >= USO_GRAVADO_A_CADA_MIN * 60000) {
      s.ultimo_uso = ctx.agora;
      ctx.sessoes.atualizar(i, objetoParaLinha(CAMPOS_SESSAO, s));
    }
    achado.u.poderes = poderes(achado.u, ctx, s);
    return { ok: true, usuario: achado.u, i_usuario: achado.i, i_sessao: i, sessao: s, trocar_senha: achado.u.provisoria === 'USADA' };
  }
  return { ok: false, erro: 'A sessão não é mais válida. Entre novamente.', codigo: 401 };
}

function sair(ctx, sessao) {
  const s = linhaParaObjeto(CAMPOS_SESSAO, ctx.sessoes.linhas()[sessao.i_sessao]);
  encerrarSessaoNaLinha(ctx, sessao.i_sessao, s);
  auditar(ctx, sessao.usuario.login, 'sair');
  return { ok: true };
}

/** Troca de senha. Com a provisória (primeiro acesso / reset) não pede a senha atual: o login já a conferiu. */
function trocarSenha(ctx, sessao, atual, nova) {
  const u = sessao.usuario;
  if (u.provisoria !== 'USADA' && !iguais(hashSenha(ctx.cripto, String(atual || ''), u.senha_sal), u.senha_hash)) {
    const extra = erroDeSenhaNaSessao(ctx, sessao, 'troca_senha_recusada', 'senha atual incorreta');
    return { ok: false, erro: 'A senha atual está incorreta.' + extra, codigo: extra ? 401 : 400 };
  }
  const problema = problemaDaSenha(nova, u.login, u.nome);
  if (problema) return { ok: false, erro: problema, codigo: 400 };
  if (atual && atual === nova) return { ok: false, erro: 'A senha nova precisa ser diferente da atual.', codigo: 400 };
  if (u.admin_hash && iguais(hashSenha(ctx.cripto, String(nova), u.admin_sal), u.admin_hash)) {
    return { ok: false, erro: 'A senha do dia a dia precisa ser diferente da senha de administrador.', codigo: 400 };
  }
  u.erros = 0;
  u.senha_sal = ctx.cripto.aleatorioHex(32);
  u.senha_hash = hashSenha(ctx.cripto, String(nova), u.senha_sal);
  u.provisoria = '';
  u.provisoria_expira = '';
  u.atualizado_em = ctx.agora;
  gravarUsuario(ctx, sessao.i_usuario, u);
  // Encerra as OUTRAS sessões desta pessoa (outros aparelhos entram de novo com a senha nova)
  ctx.sessoes.linhas().forEach(function (l, i) {
    const s = linhaParaObjeto(CAMPOS_SESSAO, l);
    if (i !== sessao.i_sessao && s.usuario_id === u.id && s.encerrada !== 'SIM') encerrarSessaoNaLinha(ctx, i, s);
  });
  auditar(ctx, u.login, 'troca_senha');
  return { ok: true, usuario: usuarioPublico(u, ctx.agora, ctx, sessao.sessao) };
}

/* ---------------- Gestão de usuários ---------------- */

/** Gestão de usuários: modo administrador ligado, ou administrador delegado (poderes calculados em validarSessao). */
const gerencia = (u) => !!(u.poderes && u.poderes.gerencia);
/** Ver a lista e encerrar sessões: quem coordena (inclui o substituto) ou quem gerencia. */
const encerraSessoes = (u) => !!(u.poderes && (u.poderes.coordena || u.poderes.gerencia));
/** Protegidos: o administrador principal e quem está com a delegação. */
const protegido = (alvo, ctx) => alvo.nivel === 'administrador' || poderes(alvo, ctx).delegado;

function negar(msg) { return { ok: false, erro: msg || 'Você não tem permissão para isso.', codigo: 403 }; }

function listarUsuarios(ctx, autor) {
  if (!encerraSessoes(autor)) return negar();
  return {
    ok: true,
    usuarios: todosUsuarios(ctx).map(function (u) { return pessoaDaLista(u, ctx, autor); }).sort(function (a, b) { return a.nome.localeCompare(b.nome); }),
  };
}

/** Acesso aos usuários para a tela Cadastros (cadastros_nucleo.js). */
function usuariosParaCadastro(ctx) {
  return {
    todos: function () { return todosUsuarios(ctx); },
    gravar: function (u) {
      const achado = acharUsuario(ctx, function (x) { return x.id === u.id; });
      if (achado) gravarUsuario(ctx, achado.i, u);
    },
    auditar: function (quem, acao, alvo, detalhe) { auditar(ctx, quem, acao, alvo, detalhe); },
  };
}

/** Nome de um usuário pelo id ('' se não existir). */
function nomeDoUsuario(ctx, id) {
  const achado = id ? acharUsuario(ctx, function (u) { return u.id === id; }) : null;
  return achado ? achado.u.nome : '';
}

function nomeComparavel(nome) {
  return String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Áreas cujas pessoas podem ser integrante administrativo (titular ou suplente). */
const AREAS_INTEGRANTES = ['CCA', 'DAPC'];

/**
 * Lista "integrantes" (titular e suplente): os nomes dos usuários ativos da CCA e da DAPC, salvo o que a Coordenação marcou
 * em Cadastros ("pode ser integrante"). Devolve o registro a gravar em "opcoes", ou null se a lista não mudou.
 */
function opcoesIntegrantes(ctx, atual) {
  const nomes = todosUsuarios(ctx)
    .filter(function (u) {
      if (!u.ativo || u.integrante === 'NAO') return false;
      return u.integrante === 'SIM' || u.areas.some(function (a) { return AREAS_INTEGRANTES.indexOf(a) !== -1; });
    })
    .map(function (u) { return u.nome; })
    .sort(function (a, b) { return a.localeCompare(b); });
  if (atual && JSON.stringify(atual.valores) === JSON.stringify(nomes)) return null;
  return { id: 'integrantes', valores: nomes, criado_em: atual ? atual.criado_em : ctx.agora, atualizado_em: ctx.agora };
}

/**
 * Lista "pessoas" (F10): todas as pessoas ativas, de qualquer unidade, para a equipe de planejamento da demanda
 * (demandante, técnico, requisitante). Mesmo formato de opcoesIntegrantes.
 */
function opcoesPessoas(ctx, atual) {
  const nomes = todosUsuarios(ctx).filter(function (u) { return u.ativo; }).map(function (u) { return u.nome; }).sort(function (a, b) { return a.localeCompare(b); });
  if (atual && JSON.stringify(atual.valores) === JSON.stringify(nomes)) return null;
  return { id: 'pessoas', valores: nomes, criado_em: atual ? atual.criado_em : ctx.agora, atualizado_em: ctx.agora };
}

/**
 * Lista "pessoas_nomes" (10/12/2026): "vocativo<TAB>nome completo" de cada pessoa ativa que tem o nome completo, para a
 * lista da equipe de planejamento mostrar "Ana (Ana Maria de Souza)" — há muitos homônimos na Unilab. O que se grava na
 * equipe continua sendo o vocativo (lista "pessoas"). Os nomes não têm TAB (cadastroDaPessoa troca espaços por um só).
 * Aprovado pelo usuário: o nome completo chega ao aparelho de todos os usuários (nome de servidor não é dado sensível).
 */
function opcoesPessoasNomes(ctx, atual) {
  const valores = todosUsuarios(ctx)
    .filter(function (u) { return u.ativo && u.nome_completo; })
    .map(function (u) { return u.nome + '\t' + u.nome_completo; })
    .sort(function (a, b) { return a.localeCompare(b); });
  if (atual && JSON.stringify(atual.valores) === JSON.stringify(valores)) return null;
  return { id: 'pessoas_nomes', valores: valores, criado_em: atual ? atual.criado_em : ctx.agora, atualizado_em: ctx.agora };
}

/**
 * Confere e limpa os dados de cadastro da pessoa (F10). Devolve { erro } ou os campos prontos. Campo que não veio no
 * pedido mantém o valor atual (ex.: o CPF, que só o Administrador vê e envia).
 */
function cadastroDaPessoa(ctx, dados, id, atual) {
  const valor = function (c) { return dados[c] === undefined ? (atual && atual[c]) || '' : dados[c]; };
  const texto = function (t, max) { return String(t || '').trim().replace(/\s+/g, ' ').slice(0, max); };
  const nomeCompleto = texto(valor('nome_completo'), 120);
  const email = texto(valor('email'), 120).toLowerCase();
  const unidade = texto(valor('unidade'), 80);
  const siape = String(valor('siape')).replace(/\D/g, '');
  const cpf = String(valor('cpf')).replace(/\D/g, '');
  const integrante = String(valor('integrante'));
  const aniversario = String(valor('nascimento') || '').trim();
  const nascimento = aniversarioDe(aniversario); // ao salvar, a data antiga perde o ano
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { erro: 'E-mail inválido.' };
  if (siape && !/^\d{5,8}$/.test(siape)) return { erro: 'SIAPE inválido: use de 5 a 8 números.' };
  if (cpf && !cpfValido(cpf)) return { erro: 'CPF inválido. Confira os números.' };
  if (aniversario && !nascimento) return { erro: 'Aniversário inválido: escolha o dia e o mês.' };
  if (['', 'SIM', 'NAO'].indexOf(integrante) === -1) return { erro: 'Escolha se a pessoa pode ser integrante administrativo.' };
  const outro = acharUsuario(ctx, function (u) { return u.id !== id && ((cpf && u.cpf === cpf) || (siape && u.siape === siape)); });
  if (outro) return { erro: (cpf && outro.u.cpf === cpf ? 'Este CPF' : 'Este SIAPE') + ' já está em ' + outro.u.nome + '.' };
  return { nome_completo: nomeCompleto, email: email, unidade: unidade, siape: siape, cpf: cpf, integrante: integrante, nascimento: nascimento };
}

/** Cria (sem id) ou altera um usuário. Ao criar, devolve a senha provisória (mostrada UMA vez ao administrador). */
function salvarUsuario(ctx, autor, dados) {
  if (!gerencia(autor)) return negar();
  dados = dados || {};
  const nome = String(dados.nome || '').trim().replace(/\s+/g, ' ');
  const login = normalizarLogin(dados.login);
  let nivel = String(dados.nivel || '');
  const areas = (dados.areas || []).filter(function (a, i, l) { return AREAS.indexOf(a) !== -1 && l.indexOf(a) === i; });
  const alvo = dados.id ? acharUsuario(ctx, function (u) { return u.id === dados.id; }) : null;
  // Sem "sem_acesso" no pedido: continua como está
  const semAcesso = dados.sem_acesso === undefined ? !!(alvo && alvo.u.acesso === 'NAO') : dados.sem_acesso === true;
  if (nome.length < 3) return negar('Informe o vocativo (o nome usado nas telas).');
  if (nome.length > 80) return negar('Vocativo longo demais (máximo de 80 caracteres).');
  if (login || !semAcesso) {
    if (!/^[a-z0-9._-]{3,40}$/.test(login)) return negar('Usuário inválido: use letras, números, ponto ou hífen (ex.: o início do e-mail institucional).');
  }
  if (semAcesso) nivel = 'servidor'; // sem acesso: o nível não vale
  if (NIVEIS.indexOf(nivel) === -1) return negar('Nível inválido.');
  const cadastro = cadastroDaPessoa(ctx, dados, dados.id || '', alvo && alvo.u);
  if (cadastro.erro) return negar(cadastro.erro);
  if (semAcesso && !areas.length && !cadastro.unidade) return negar('Escolha a área da CCA ou a unidade da pessoa.');
  const mudouCadastro = function (u) {
    return ['nome_completo', 'email', 'unidade', 'siape', 'cpf', 'integrante', 'nascimento'].filter(function (c) { return (c === 'nascimento' ? aniversarioDe(u[c]) : u[c] || '') !== cadastro[c]; })
      .map(function (c) { return { nome_completo: 'nome completo', email: 'e-mail', unidade: 'unidade', siape: 'SIAPE', cpf: 'CPF', integrante: 'integrante', nascimento: 'aniversário' }[c]; });
  };
  if (nivel === 'administrador' && !(alvo && alvo.u.nivel === 'administrador')) {
    return negar('Só existe um administrador. Para ausências, use a delegação (em breve).');
  }

  const repetido = login && acharUsuario(ctx, function (u) { return u.login === login && u.id !== dados.id; });
  if (repetido) return negar('Já existe um usuário "' + login + '".');

  // O integrante da demanda e o autor da observação são o NOME do usuário: não pode repetir (29/11/2026)
  const homonimo = acharUsuario(ctx, function (u) { return nomeComparavel(u.nome) === nomeComparavel(nome) && u.id !== dados.id; });
  if (homonimo) return negar('Já existe um usuário com o nome "' + homonimo.u.nome + '".');

  if (!dados.id) {
    const novo = {
      id: ctx.cripto.aleatorioHex(16), login: login, nome: nome, nivel: nivel, areas: areas, ativo: true,
      erros: 0, bloqueado_ate: '', criado_em: ctx.agora, atualizado_em: ctx.agora, acesso: semAcesso ? 'NAO' : '',
    };
    Object.keys(cadastro).forEach(function (c) { novo[c] = cadastro[c]; });
    const senha = semAcesso ? '' : definirProvisoria(ctx, novo);
    gravarUsuario(ctx, -1, novo);
    auditar(ctx, autor.login, 'usuario_criado', login || nome, semAcesso ? 'sem acesso · ' + (cadastro.unidade || areas.join(', ')) : ROTULO_NIVEL[nivel] + ' · ' + areas.join(', '));
    const r = { ok: true, usuario: pessoaDaLista(novo, ctx, autor) };
    if (senha) r.senha_provisoria = senha;
    return r;
  }

  const achado = alvo;
  if (!achado) return negar('Usuário não encontrado.');
  const u = achado.u;
  if (protegido(u, ctx)) {
    // Administrador principal e delegado: só a própria pessoa altera, e só nome e áreas (nunca nível nem desativação)
    if (u.id !== autor.id) {
      return negar(u.nivel === 'administrador' ? 'Ninguém pode alterar o administrador principal.' : 'Ninguém pode alterar quem está com a delegação de administrador.');
    }
    nivel = u.nivel;
    dados.ativo = true;
    if (semAcesso) return negar('O administrador e o delegado precisam ter acesso ao sistema.');
  }
  if (u.id === autor.id && dados.ativo === false) return negar('Você não pode desativar a sua própria conta.');
  if (u.id === autor.id && semAcesso) return negar('Você não pode tirar o seu próprio acesso.');
  const tirouAcesso = semAcesso && u.acesso !== 'NAO';
  const deuAcesso = !semAcesso && u.acesso === 'NAO';
  const mudancasCadastro = mudouCadastro(u);
  const antes = ROTULO_NIVEL[u.nivel] + ' · ' + u.areas.join(', ') + (u.ativo ? '' : ' · desativado');
  const desativou = u.ativo && dados.ativo === false;
  u.nome = nome;
  u.login = login;
  u.nivel = nivel;
  u.areas = areas;
  u.ativo = dados.ativo !== false;
  Object.keys(cadastro).forEach(function (c) { u[c] = cadastro[c]; });
  u.acesso = semAcesso ? 'NAO' : '';
  if (desativou || tirouAcesso) {
    u.sessoes_desde = ctx.agora;
    u.substituto_ate = ''; // desativado (ou sem acesso) não exerce função temporária
    u.delegado_ate = '';
  }
  if (tirouAcesso) {
    // Sem acesso: a senha deixa de existir (para voltar, o administrador gera uma provisória)
    u.senha_sal = '';
    u.senha_hash = '';
    u.provisoria = '';
    u.provisoria_expira = '';
  }
  const senha = deuAcesso ? definirProvisoria(ctx, u) : '';
  u.atualizado_em = ctx.agora;
  gravarUsuario(ctx, achado.i, u);
  const depois = semAcesso ? 'sem acesso' : ROTULO_NIVEL[nivel] + ' · ' + areas.join(', ');
  // A auditoria diz QUE o CPF ou o SIAPE mudou, nunca o número
  auditar(ctx, autor.login, 'usuario_alterado', login || nome, antes + ' → ' + depois + (u.ativo ? '' : ' · desativado') + (mudancasCadastro.length ? ' · ' + mudancasCadastro.join(', ') : ''));
  const r = { ok: true, usuario: pessoaDaLista(u, ctx, autor) };
  if (senha) r.senha_provisoria = senha;
  return r;
}

function resetarSenha(ctx, autor, id) {
  if (!gerencia(autor)) return negar();
  const achado = acharUsuario(ctx, function (u) { return u.id === id; });
  if (!achado) return negar('Usuário não encontrado.');
  if (achado.u.nivel === 'administrador') return negar('A senha do administrador só é recuperada pelo editor do Apps Script.');
  if (achado.u.acesso === 'NAO') return negar('Esta pessoa não tem acesso ao sistema. Para dar acesso, ligue "Tem acesso ao sistema" e salve.');
  if (protegido(achado.u, ctx)) return negar('Ninguém pode alterar quem está com a delegação de administrador.');
  const senha = definirProvisoria(ctx, achado.u);
  gravarUsuario(ctx, achado.i, achado.u);
  auditar(ctx, autor.login, 'senha_resetada', achado.u.login);
  return { ok: true, usuario: pessoaDaLista(achado.u, ctx, autor), senha_provisoria: senha };
}

function encerrarSessoesDe(ctx, autor, id) {
  if (!encerraSessoes(autor)) return negar();
  const achado = acharUsuario(ctx, function (u) { return u.id === id; });
  if (!achado) return negar('Usuário não encontrado.');
  if (protegido(achado.u, ctx) && autor.id !== achado.u.id) return negar('Ninguém pode alterar o administrador principal nem quem está com a delegação.');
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
  const achado = acharUsuario(ctx, function (u) { return u.nivel === 'administrador'; });
  const u = achado ? achado.u : {
    id: ctx.cripto.aleatorioHex(16), login: normalizarLogin(login), nome: nome, nivel: 'administrador', areas: ['CCA'],
    ativo: true, erros: 0, bloqueado_ate: '', criado_em: ctx.agora, atualizado_em: ctx.agora,
  };
  u.ativo = true;
  const senha = definirProvisoria(ctx, u);
  // Recuperação de último recurso ("esqueci as duas senhas"): a senha de administrador também é apagada
  // e será criada de novo na tela Modo administrador.
  u.admin_sal = '';
  u.admin_hash = '';
  u.admin_erros = 0;
  u.admin_bloqueado_ate = '';
  gravarUsuario(ctx, achado ? achado.i : -1, u);
  auditar(ctx, u.login, achado ? 'administrador_recuperado' : 'administrador_criado', '', 'pelo editor do Apps Script');
  return { login: u.login, senha: senha };
}

/* ---------------- Modo administrador (Etapa 2B) ---------------- */

/**
 * Cria ou troca a senha de administrador (só o Administrador). Ela precisa ser DIFERENTE da senha do dia a dia.
 * Criar pede a senha do dia a dia (protege uma sessão deixada aberta); trocar pede a senha de administrador atual.
 */
function definirSenhaAdmin(ctx, sessao, senhaComum, adminAtual, nova) {
  const u = sessao.usuario;
  if (u.nivel !== 'administrador') return negar();
  if (u.admin_hash) {
    // Trocar: conta no limite do MODO administrador (3 erros → bloqueado 1 hora)
    if (u.admin_bloqueado_ate && u.admin_bloqueado_ate > ctx.agora) {
      return { ok: false, erro: 'Modo administrador bloqueado por excesso de tentativas. Tente mais tarde.', codigo: 423 };
    }
    if (!iguais(hashSenha(ctx.cripto, String(adminAtual || ''), u.admin_sal), u.admin_hash)) {
      u.admin_erros += 1;
      let extra = '';
      if (u.admin_erros >= LIMITE_ERROS_ADMIN) {
        u.admin_erros = 0;
        u.admin_bloqueado_ate = somarMinutos(ctx.agora, BLOQUEIO_ADMIN_MIN);
        extra = ' Erros demais: modo administrador bloqueado por 1 hora.';
      }
      gravarUsuario(ctx, sessao.i_usuario, u);
      auditar(ctx, u.login, 'senha_admin_recusada', '', 'senha de administrador atual incorreta' + (extra ? ' · bloqueado' : ''));
      return { ok: false, erro: 'A senha de administrador atual está incorreta.' + extra, codigo: 400 };
    }
  } else if (!iguais(hashSenha(ctx.cripto, String(senhaComum || ''), u.senha_sal), u.senha_hash)) {
    const extra = erroDeSenhaNaSessao(ctx, sessao, 'senha_admin_recusada', 'senha do dia a dia incorreta');
    return { ok: false, erro: 'A sua senha do dia a dia está incorreta.' + extra, codigo: extra ? 401 : 400 };
  }
  const problema = problemaDaSenha(nova, u.login, u.nome);
  if (problema) return { ok: false, erro: problema, codigo: 400 };
  if (iguais(hashSenha(ctx.cripto, String(nova), u.senha_sal), u.senha_hash)) {
    return { ok: false, erro: 'A senha de administrador precisa ser diferente da senha do dia a dia.', codigo: 400 };
  }
  u.admin_sal = ctx.cripto.aleatorioHex(32);
  u.admin_hash = hashSenha(ctx.cripto, String(nova), u.admin_sal);
  u.admin_erros = 0;
  u.admin_bloqueado_ate = '';
  u.atualizado_em = ctx.agora;
  gravarUsuario(ctx, sessao.i_usuario, u);
  auditar(ctx, u.login, adminAtual ? 'senha_admin_trocada' : 'senha_admin_criada');
  return { ok: true, usuario: usuarioPublico(u, ctx.agora, ctx, sessao.sessao) };
}

/** Liga o modo administrador nesta sessão por 15 minutos. 3 erros bloqueiam o modo por 1 hora. */
function entrarModoAdmin(ctx, sessao, senha) {
  const u = sessao.usuario;
  if (u.nivel !== 'administrador') return negar();
  if (!u.admin_hash) return { ok: false, erro: 'Crie a senha de administrador primeiro.', codigo: 400 };
  if (u.admin_bloqueado_ate && u.admin_bloqueado_ate > ctx.agora) {
    const min = Math.ceil((new Date(u.admin_bloqueado_ate).getTime() - new Date(ctx.agora).getTime()) / 60000);
    return { ok: false, erro: 'Modo administrador bloqueado por excesso de tentativas. Tente de novo em ' + min + ' min.', codigo: 423 };
  }
  if (!iguais(hashSenha(ctx.cripto, String(senha || ''), u.admin_sal), u.admin_hash)) {
    u.admin_erros += 1;
    let detalhe = 'erro ' + u.admin_erros + ' de ' + LIMITE_ERROS_ADMIN;
    let erro = 'Senha de administrador incorreta.';
    if (u.admin_erros >= LIMITE_ERROS_ADMIN) {
      u.admin_erros = 0;
      u.admin_bloqueado_ate = somarMinutos(ctx.agora, BLOQUEIO_ADMIN_MIN);
      detalhe = 'modo administrador bloqueado por 1 hora';
      erro = 'Senha incorreta ' + LIMITE_ERROS_ADMIN + ' vezes: modo administrador bloqueado por 1 hora.';
    }
    gravarUsuario(ctx, sessao.i_usuario, u);
    auditar(ctx, u.login, 'modo_admin_recusado', '', detalhe);
    return { ok: false, erro: erro, codigo: u.admin_bloqueado_ate > ctx.agora ? 423 : 400 };
  }
  u.admin_erros = 0;
  gravarUsuario(ctx, sessao.i_usuario, u);
  const s = sessao.sessao;
  s.admin_ate = somarMinutos(ctx.agora, MODO_ADMIN_MIN);
  ctx.sessoes.atualizar(sessao.i_sessao, objetoParaLinha(CAMPOS_SESSAO, s));
  auditar(ctx, u.login, 'modo_admin_ligado', '', 'até ' + s.admin_ate);
  return { ok: true, usuario: usuarioPublico(u, ctx.agora, ctx, s) };
}

function sairModoAdmin(ctx, sessao) {
  const s = sessao.sessao;
  if (s.admin_ate) {
    s.admin_ate = '';
    ctx.sessoes.atualizar(sessao.i_sessao, objetoParaLinha(CAMPOS_SESSAO, s));
    auditar(ctx, sessao.usuario.login, 'modo_admin_desligado');
  }
  return { ok: true, usuario: usuarioPublico(sessao.usuario, ctx.agora, ctx, s) };
}

/* ---------------- Funções temporárias (Etapa 2B) ---------------- */

/** "AAAA-MM-DD" válido e não no passado. */
const dataValida = (d, hoje) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && d >= hoje;

/**
 * Coordenador substituto: liga (id + data de término opcional) ou desliga (id vazio). Um por vez.
 * Só o Coordenador e o Administrador (ESPECIFICACAO.md 3.3).
 */
function definirSubstituto(ctx, autor, id, ate) {
  if (autor.nivel !== 'coordenacao' && autor.nivel !== 'administrador') return negar('Só o Coordenador e o Administrador definem o substituto.');
  const fim = ate ? String(ate) : SEM_PRAZO;
  if (id && fim !== SEM_PRAZO && !dataValida(fim, ctx.hoje)) return negar('A data de término precisa ser hoje ou depois.');
  const alvo = id ? acharUsuario(ctx, (u) => u.id === id) : null;
  if (id && (!alvo || !alvo.u.ativo || alvo.u.acesso === 'NAO')) return negar('Usuário não encontrado, desativado ou sem acesso ao sistema.');
  if (alvo && alvo.u.nivel === 'coordenacao') return negar('Quem já é da Coordenação não precisa ser substituto.');
  // Um substituto por vez: desliga o anterior
  todosUsuarios(ctx).forEach((u) => {
    if (u.substituto_ate && (!alvo || u.id !== alvo.u.id)) {
      const a = acharUsuario(ctx, (x) => x.id === u.id);
      a.u.substituto_ate = '';
      a.u.atualizado_em = ctx.agora;
      gravarUsuario(ctx, a.i, a.u);
      auditar(ctx, autor.login, 'substituto_desligado', u.login);
    }
  });
  if (alvo) {
    alvo.u.substituto_ate = fim;
    alvo.u.atualizado_em = ctx.agora;
    gravarUsuario(ctx, alvo.i, alvo.u);
    auditar(ctx, autor.login, 'substituto_ligado', alvo.u.login, fim === SEM_PRAZO ? 'sem data de término' : 'até ' + fim);
  }
  return listarUsuarios(ctx, autor);
}

/**
 * Delegação de administrador: liga (id + data de término OBRIGATÓRIA) ou desliga (id vazio). Uma por vez.
 * Só o Administrador, com o modo administrador ligado (quem está com a delegação não delega).
 */
function delegarAdministrador(ctx, autor, id, ate) {
  if (autor.nivel !== 'administrador' || !gerencia(autor)) return negar('Só o Administrador, com o modo administrador ligado, delega a função.');
  const alvo = id ? acharUsuario(ctx, (u) => u.id === id) : null;
  if (id && (!alvo || !alvo.u.ativo || alvo.u.acesso === 'NAO')) return negar('Usuário não encontrado, desativado ou sem acesso ao sistema.');
  if (alvo && alvo.u.nivel === 'administrador') return negar('O administrador não delega para si mesmo.');
  if (alvo && !dataValida(ate, ctx.hoje)) return negar('Informe a data de término da delegação (hoje ou depois).');
  todosUsuarios(ctx).forEach((u) => {
    if (u.delegado_ate && (!alvo || u.id !== alvo.u.id)) {
      const a = acharUsuario(ctx, (x) => x.id === u.id);
      a.u.delegado_ate = '';
      a.u.atualizado_em = ctx.agora;
      gravarUsuario(ctx, a.i, a.u);
      auditar(ctx, autor.login, 'delegacao_desligada', u.login);
    }
  });
  if (alvo) {
    alvo.u.delegado_ate = String(ate);
    alvo.u.atualizado_em = ctx.agora;
    gravarUsuario(ctx, alvo.i, alvo.u);
    auditar(ctx, autor.login, 'delegacao_ligada', alvo.u.login, 'até ' + ate);
  }
  return listarUsuarios(ctx, autor);
}

/* ---------------- Auditoria e "Ver como…" (Etapa 2B) ---------------- */

/** Últimos registros da auditoria, do mais novo para o mais antigo (só quem gerencia). */
function listarAuditoria(ctx, autor, limite) {
  if (!gerencia(autor)) return negar('Ligue o modo administrador para ver a auditoria.');
  const linhas = ctx.lerAuditoria ? ctx.lerAuditoria() : [];
  const n = Math.min(Number(limite) || 500, 2000);
  return {
    ok: true,
    registros: linhas.slice(-n).reverse().map((l) => linhaParaObjeto(CAMPOS_AUDITORIA, l)),
  };
}

/** Registra o início de um "Ver como…" (a tela fica só para leitura no aparelho). */
function registrarVerComo(ctx, autor, id) {
  if (!gerencia(autor)) return negar('Ligue o modo administrador para usar o "Ver como…".');
  const alvo = acharUsuario(ctx, (u) => u.id === id);
  if (!alvo) return negar('Usuário não encontrado.');
  if (alvo.u.acesso === 'NAO' || !alvo.u.login) return negar('Esta pessoa não tem acesso ao sistema.');
  auditar(ctx, autor.login, 'ver_como', alvo.u.login);
  return { ok: true, usuario: usuarioPublico(alvo.u, ctx.agora, ctx) };
}

/* ---------------- Permissões de gravação (o servidor confere; a tela só ajuda) ---------------- */

/**
 * Campos que o usuário pode gravar em cada entidade: '*' (todos) ou lista.
 * Coordenação e Administrador editam tudo; nas demais, cada área edita a sua fase.
 * (Mesma tabela em app/src/dominio/acesso.ts — um teste garante que as duas são iguais.)
 */
function camposPermitidos(u, entidade) {
  if (!u) return [];
  const coordena = u.poderes ? u.poderes.coordena : u.nivel === 'administrador' || u.nivel === 'coordenacao';
  const areas = u.areas || [];
  // Link do SEI: por enquanto todas as unidades colam e testam (decidido 28/11/2026). Nem a Coordenação grava
  // o resultado do teste pelo app: quem grava teste_* é o servidor, depois de abrir o link (sei.js).
  if (entidade === 'sei') return coordena || areas.length ? ['link'] : [];
  if (coordena) return '*';
  if (entidade !== 'fichas') return [];
  const campos = [];
  if (areas.indexOf('DAPC') !== -1) campos.push('valor_pesquisa', 'numero_dfd');
  if (areas.indexOf('DILIC') !== -1 || areas.indexOf('SAD') !== -1) campos.push('valor_homologado');
  return campos;
}

const CAMPOS_DE_CONTROLE = ['id', 'criado_em', 'atualizado_em'];

/** Valores em dinheiro aceitos: número de 0 a 1 trilhão. */
const VALOR_MAXIMO = 1e12;
/** Nº do DFD: "37/2026" (o mesmo formato que o painel da demanda pede). */
const DFD_VALIDO = /^\d{1,6}\/\d{4}$/;

/**
 * Confere os campos que quem edita só parte da ficha pode mandar (achado B da revisão de 07/12/2026).
 * Devolve '' (ok) ou o motivo da recusa. Vazio é aceito (apagar o valor).
 */
function problemaDosCamposParciais(entidade, r, campos) {
  if (entidade !== 'fichas') return '';
  for (let i = 0; i < campos.length; i++) {
    const campo = campos[i];
    const valor = r[campo];
    if (valor === '' || valor === null || valor === undefined) continue;
    if (campo === 'valor_pesquisa' || campo === 'valor_homologado') {
      const n = typeof valor === 'number' ? valor : NaN;
      if (!isFinite(n) || n < 0 || n > VALOR_MAXIMO) return 'Valor inválido: use um número entre 0 e 1 trilhão.';
    }
    if (campo === 'numero_dfd' && !DFD_VALIDO.test(String(valor))) return 'Nº do DFD inválido. Use o formato 37/2026.';
  }
  return '';
}

/**
 * Filtro usado por aplicarOperacoes: devolve o registro a gravar ({registro}) ou a recusa ({erro}).
 * Para quem edita só alguns campos, parte do que JÁ ESTÁ no servidor (ou da ficha vazia) e aplica só
 * os campos permitidos — o resto que veio do aparelho é ignorado.
 * validar(entidade, registro) → '' (ok) ou o motivo da recusa (opcional; ex.: link do SEI fora do padrão).
 * ajustar(entidade, registro, existente) → registro (opcional; ex.: o Status da ficha segue a etapa — linha_nucleo.js).
 * agora (opcional): hora do servidor. Para quem edita só alguns campos, criado_em/atualizado_em passam a ser a hora do
 * servidor, e não a do aparelho (achado B da revisão de 07/12/2026: uma data no futuro travava as edições da Coordenação).
 */
function filtroDePermissao(u, vazio, validar, ajustar, agora) {
  return function (entidade, novo, existente) {
    const campos = camposPermitidos(u, entidade);
    let r;
    if (campos === '*') {
      r = novo;
    } else {
      if (!campos.length) return { erro: 'Você não tem permissão para alterar estes dados.' };
      const base = existente || (vazio && vazio(entidade, novo));
      if (!base) return { erro: 'Você não tem permissão para criar estes dados.' };
      r = {};
      Object.keys(base).forEach(function (k) { r[k] = base[k]; });
      campos.concat(CAMPOS_DE_CONTROLE).forEach(function (k) { if (k in novo) r[k] = novo[k]; });
      if (!existente) r.criado_em = agora || novo.criado_em;
      if (agora) r.atualizado_em = agora;
      const invalido = problemaDosCamposParciais(entidade, r, campos);
      if (invalido) return { erro: invalido };
    }
    // SEI: trocar o link apaga o resultado do teste anterior (ele valia para o link antigo)
    if (entidade === 'sei' && existente && existente.link !== r.link) {
      r.teste_em = '';
      r.teste_resultado = '';
      r.teste_processo = '';
      r.teste_detalhe = '';
    }
    const problema = validar ? validar(entidade, r) : '';
    if (problema) return { erro: problema };
    return { registro: ajustar ? ajustar(entidade, r, existente) : r };
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    NIVEIS: NIVEIS, AREAS: AREAS, CAMPOS_USUARIO: CAMPOS_USUARIO, CAMPOS_SESSAO: CAMPOS_SESSAO, CAMPOS_AUDITORIA: CAMPOS_AUDITORIA,
    normalizarLogin: normalizarLogin, problemaDaSenha: problemaDaSenha, gerarProvisoria: gerarProvisoria, hashSenha: hashSenha,
    entrar: entrar, validarSessao: validarSessao, sair: sair, trocarSenha: trocarSenha,
    listarUsuarios: listarUsuarios, salvarUsuario: salvarUsuario, resetarSenha: resetarSenha, encerrarSessoesDe: encerrarSessoesDe,
    prepararAdministrador: prepararAdministrador, camposPermitidos: camposPermitidos, filtroDePermissao: filtroDePermissao,
    usuarioPublico: usuarioPublico, poderes: poderes, SEM_PRAZO: SEM_PRAZO,
    definirSenhaAdmin: definirSenhaAdmin, entrarModoAdmin: entrarModoAdmin, sairModoAdmin: sairModoAdmin,
    definirSubstituto: definirSubstituto, delegarAdministrador: delegarAdministrador,
    aniversarioDe: aniversarioDe, opcoesIntegrantes: opcoesIntegrantes, opcoesPessoas: opcoesPessoas, opcoesPessoasNomes: opcoesPessoasNomes, pessoaDaLista: pessoaDaLista, cpfValido: cpfValido, usuariosParaCadastro: usuariosParaCadastro, nomeDoUsuario: nomeDoUsuario, listarAuditoria: listarAuditoria, registrarVerComo: registrarVerComo,
  };
}
