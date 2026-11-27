// Login, sessões e usuários no Apps Script (as regras ficam em acesso_nucleo.js).
// As abas Usuarios, Sessoes e Auditoria são SÓ DO SERVIDOR: não fazem parte do ESQUEMA e nunca vão aos aparelhos.

var ABA_USUARIOS = 'Usuarios';
var ABA_SESSOES = 'Sessoes';
var ABA_AUDITORIA = 'Auditoria';
var MAX_LINHAS_AUDITORIA = 5000;

/**
 * ► EXECUTE NO EDITOR na primeira vez: cria a conta do administrador (usuário = início do seu e-mail)
 *   e mostra a senha provisória no registro de execução. Vale 48 horas, para um único login.
 *   Também serve de RECUPERAÇÃO de último recurso: se o administrador esquecer a senha, executar de
 *   novo gera outra senha provisória (só quem é dono do Drive consegue abrir o editor).
 */
function acessoDoAdministrador() {
  var email = Session.getEffectiveUser().getEmail();
  var login = String(email).split('@')[0];
  var nome = login.charAt(0).toUpperCase() + login.slice(1);
  var trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    var r = prepararAdministrador(contextoAcesso(abrirPlanilha()), login, nome);
    Logger.log('================ ACESSO DO ADMINISTRADOR ================');
    Logger.log('Usuário: ' + r.login);
    Logger.log('Senha provisória: ' + r.senha + '   (vale 48 horas, para um único login)');
    Logger.log('Entre no app com estes dados; ele vai pedir para você criar a sua senha.');
  } finally {
    trava.releaseLock();
  }
}

/** Tabela simples sobre uma aba (cabeçalho na linha 1). */
function tabelaDaAba(planilha, nome, campos) {
  var aba = planilha.getSheetByName(nome) || prepararAba(planilha, nome, campos);
  // Colunas novas (ex.: Etapa 2B): acrescenta no cabeçalho antes de ler
  if (aba.getLastColumn() < campos.length) aba = prepararAba(planilha, nome, campos);
  var cache = null;
  var ler = function () {
    if (cache === null) {
      var n = aba.getLastRow() - 1;
      cache = n > 0 ? aba.getRange(2, 1, n, campos.length).getDisplayValues() : [];
    }
    return cache;
  };
  return {
    aba: aba,
    linhas: ler,
    atualizar: function (i, valores) {
      ler()[i] = valores;
      aba.getRange(i + 2, 1, 1, campos.length).setValues([valores]);
    },
    anexar: function (valores) {
      ler().push(valores);
      aba.getRange(cache.length + 1, 1, 1, campos.length).setValues([valores]);
    },
  };
}

function contextoAcesso(planilha) {
  var auditoria = tabelaDaAba(planilha, ABA_AUDITORIA, CAMPOS_AUDITORIA);
  var agora = new Date();
  return {
    usuarios: tabelaDaAba(planilha, ABA_USUARIOS, CAMPOS_USUARIO),
    sessoes: tabelaDaAba(planilha, ABA_SESSOES, CAMPOS_SESSAO),
    auditar: function (linha) {
      var aba = auditoria.aba;
      aba.getRange(aba.getLastRow() + 1, 1, 1, linha.length).setValues([linha]);
      var excesso = aba.getLastRow() - 1 - MAX_LINHAS_AUDITORIA;
      if (excesso > 500) aba.deleteRows(2, excesso);
    },
    lerAuditoria: auditoria.linhas,
    cripto: criptoDoGoogle(),
    agora: agora.toISOString(),
    hoje: Utilities.formatDate(agora, Session.getScriptTimeZone(), 'yyyy-MM-dd'),
  };
}

function criptoDoGoogle() {
  var hex = function (bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += ('0' + (bytes[i] & 0xff).toString(16)).slice(-2);
    return s;
  };
  return {
    sha256: function (texto) {
      return hex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8));
    },
    // UUIDs do Google vêm de um gerador seguro; tiramos os traços e os dígitos fixos da versão
    aleatorioHex: function (n) {
      var s = '';
      while (s.length < n) {
        var u = Utilities.getUuid().replace(/-/g, '');
        s += u.slice(0, 12) + u.slice(13, 16) + u.slice(17);
      }
      return s.slice(0, n);
    },
  };
}

/** Ficha "em branco" (base para quem só pode gravar alguns campos de uma demanda ainda sem ficha). */
function registroVazio(entidade, novo) {
  return entidade === 'fichas' ? fichaVazia(novo.id, novo.ano) : null;
}

/** Ações que exigem login válido (doPost já conferiu a sessão). */
function atenderComSessao(planilha, ctx, sessao, req) {
  var u = sessao.usuario;
  if (req.acao === 'sair') return sair(ctx, sessao);
  if (req.acao === 'trocar_senha') return trocarSenha(ctx, sessao, req.atual, req.nova);
  if (sessao.trocar_senha) return { ok: false, erro: 'Crie a sua senha antes de continuar.', codigo: 403, trocar_senha: true };

  // Etapa 2B
  if (req.acao === 'eu') return { ok: true, usuario: usuarioPublico(u, ctx.agora, ctx, sessao.sessao) };
  if (req.acao === 'senha_admin') return definirSenhaAdmin(ctx, sessao, req.senha_comum, req.admin_atual, req.nova);
  if (req.acao === 'modo_admin') return entrarModoAdmin(ctx, sessao, req.senha);
  if (req.acao === 'sair_modo_admin') return sairModoAdmin(ctx, sessao);
  if (req.acao === 'substituto') return definirSubstituto(ctx, u, req.id, req.ate);
  if (req.acao === 'delegar') return delegarAdministrador(ctx, u, req.id, req.ate);
  if (req.acao === 'auditoria') return listarAuditoria(ctx, u, req.limite);
  if (req.acao === 'ver_como') return registrarVerComo(ctx, u, req.id);

  if (req.acao === 'usuarios') return listarUsuarios(ctx, u);
  if (req.acao === 'salvar_usuario') return salvarUsuario(ctx, u, req.usuario);
  if (req.acao === 'resetar_senha') return resetarSenha(ctx, u, req.id);
  if (req.acao === 'encerrar_sessoes') return encerrarSessoesDe(ctx, u, req.id);

  var tudo = camposPermitidos(u, 'fichas') === '*';
  if (req.acao === 'sincronizar_pncp') return tudo ? { ok: true, pncp: sincronizarPncp(planilha, 'manual (' + u.login + ')') } : negar();
  if (req.acao === 'copiar_pca') return tudo ? { ok: true, copia: copiarDadosPca(planilha) } : negar();
  if (req.acao === 'zerar_pncp') {
    if (!tudo) return negar();
    zerarDadosPncp(planilha);
    return { ok: true, geracao_pncp: geracaoPncp() };
  }

  var tabelas = tabelasDaPlanilha(planilha);
  var resposta = processar(tabelas, req, ctx.agora, filtroDePermissao(u, registroVazio));
  if (resposta.log && resposta.log.length) {
    resposta.log.forEach(function (l) { l.push(u.login); });
    registrarLog(planilha, resposta.log);
  }
  delete resposta.log;
  resposta.usuario = usuarioPublico(u, ctx.agora, ctx, sessao.sessao);
  if (u.nivel === 'administrador') resposta.planilha = planilha.getUrl();
  resposta.geracao_pncp = geracaoPncp();
  resposta.modo_teste_pncp = MODO_TESTE_PNCP;
  return resposta;
}
