// Login, sessões e usuários no Apps Script (as regras ficam em acesso_nucleo.js).
// As abas Usuarios, Sessoes e Auditoria são SÓ DO SERVIDOR: não fazem parte do ESQUEMA e nunca vão aos aparelhos.

const ABA_USUARIOS = 'Usuarios';
const ABA_SESSOES = 'Sessoes';
const ABA_AUDITORIA = 'Auditoria';
const MAX_LINHAS_AUDITORIA = 5000;

/**
 * TEMPORÁRIO (pedido do usuário em 07/12/2026): até o sistema ser liberado aos servidores, o Administrador fica com o
 * modo administrador SEMPRE LIGADO (sem a senha separada e sem desligar sozinho). Ao liberar o sistema, mude para false
 * e publique: volta a regra de antes (ESPECIFICACAO.md 3.4).
 */
const ADMIN_SEMPRE_LIGADO = true;

/**
 * ► EXECUTE NO EDITOR na primeira vez: cria a conta do administrador (usuário = início do seu e-mail)
 *   e mostra a senha provisória no registro de execução. Vale 48 horas, para um único login.
 *   Também serve de RECUPERAÇÃO de último recurso: se o administrador esquecer a senha, executar de
 *   novo gera outra senha provisória (só quem é dono do Drive consegue abrir o editor).
 */
function acessoDoAdministrador() {
  const email = Session.getEffectiveUser().getEmail();
  const login = String(email).split('@')[0];
  const nome = login.charAt(0).toUpperCase() + login.slice(1);
  const trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    const r = prepararAdministrador(contextoAcesso(abrirPlanilha()), login, nome);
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
  let aba = planilha.getSheetByName(nome) || prepararAba(planilha, nome, campos);
  // Colunas novas (ex.: Etapa 2B): acrescenta no cabeçalho antes de ler
  if (aba.getLastColumn() < campos.length) aba = prepararAba(planilha, nome, campos);
  let cache = null;
  const ler = function () {
    if (cache === null) {
      const n = aba.getLastRow() - 1;
      cache = n > 0 ? linhasLidas(aba.getRange(2, 1, n, campos.length).getDisplayValues()) : [];
      anotarLeitura(nome, cache.length);
    }
    return cache;
  };
  return {
    aba: aba,
    linhas: ler,
    atualizar: function (i, valores) {
      ler()[i] = valores;
      aba.getRange(i + 2, 1, 1, campos.length).setValues(linhasSeguras([valores]));
    },
    anexar: function (valores) {
      ler().push(valores);
      aba.getRange(cache.length + 1, 1, 1, campos.length).setValues(linhasSeguras([valores]));
    },
  };
}

function contextoAcesso(planilha) {
  // A aba Auditoria só é aberta quando o pedido grava ou lê a auditoria (09/12/2026: antes abria em todo pedido)
  let auditoria = null;
  const abrirAuditoria = function () {
    if (!auditoria) auditoria = tabelaDaAba(planilha, ABA_AUDITORIA, CAMPOS_AUDITORIA);
    return auditoria;
  };
  const agora = new Date();
  return {
    usuarios: tabelaDaAba(planilha, ABA_USUARIOS, CAMPOS_USUARIO),
    sessoes: tabelaDaAba(planilha, ABA_SESSOES, CAMPOS_SESSAO),
    auditar: function (linha) {
      const aba = abrirAuditoria().aba;
      aba.getRange(aba.getLastRow() + 1, 1, 1, linha.length).setValues(linhasSeguras([linha]));
      const excesso = aba.getLastRow() - 1 - MAX_LINHAS_AUDITORIA;
      if (excesso > 500) aba.deleteRows(2, excesso);
    },
    lerAuditoria: function () { return abrirAuditoria().linhas(); }, // já passa por linhasLidas
    cripto: criptoDoGoogle(),
    agora: agora.toISOString(),
    hoje: Utilities.formatDate(agora, Session.getScriptTimeZone(), 'yyyy-MM-dd'),
    adminSempreLigado: ADMIN_SEMPRE_LIGADO,
  };
}

function criptoDoGoogle() {
  const hex = function (bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += ('0' + (bytes[i] & 0xff).toString(16)).slice(-2);
    return s;
  };
  return {
    sha256: function (texto) {
      return hex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8));
    },
    // UUIDs do Google vêm de um gerador seguro; tiramos os traços e os dígitos fixos da versão
    aleatorioHex: function (n) {
      let s = '';
      while (s.length < n) {
        const u = Utilities.getUuid().replace(/-/g, '');
        s += u.slice(0, 12) + u.slice(13, 16) + u.slice(17);
      }
      return s.slice(0, n);
    },
  };
}

/** Ficha "em branco" (base para quem só pode gravar alguns campos de uma demanda ainda sem ficha). */
function registroVazio(entidade, novo) {
  if (entidade === 'fichas') return fichaVazia(novo.id, novo.ano);
  if (entidade === 'sei') return seiVazio(novo.id, novo.ano);
  return null;
}

/**
 * Gravações do app (fichas e link do SEI): as regras de sempre (validarRegistro, sei.js) e, depois da virada do ano, a demanda
 * encerrada (Status 7 ou 8) fica só para consulta. Ninguém escolhe 7 ou 8 à mão: só a virada grava esses Status.
 */
function validarComVirada(tabelas) {
  let fichas = null;
  return function (entidade, registro) {
    const problema = validarRegistro(entidade, registro);
    if (problema) return problema;
    if (entidade !== 'fichas' && entidade !== 'sei') return '';
    if (!fichas) {
      fichas = {};
      bancoDeTabelas(tabelas, '').listar('fichas').forEach(function (f) { fichas[f.id] = f; });
    }
    const gravada = fichas[registro.id];
    if (gravada && fichaCongelada(gravada)) return 'A demanda foi encerrada na virada do ano: é só para consulta.';
    if (entidade === 'fichas' && fichaCongelada(registro)) return 'Este Status só é dado pela virada do ano.';
    return '';
  };
}

/**
 * As listas de integrantes e de pessoas (F10) acompanham o cadastro de pessoas (acesso_nucleo.js).
 * 09/12/2026: a aba Opcoes só é aberta quando os nomes mudaram desde a última conferência (guardada nas propriedades);
 * antes, todo pedido abria a aba para comparar (cerca de 0,7 s).
 */
const PROP_NOMES_OPCOES = 'NOMES_OPCOES';

function atualizarIntegrantes(tabelas, ctx) {
  const nomes = JSON.stringify(todosUsuarios(ctx).map(function (u) { return [u.nome, u.ativo, u.integrante, u.areas, u.nome_completo]; }));
  const assinatura = ctx.cripto.sha256(nomes);
  if (propriedade(PROP_NOMES_OPCOES) === assinatura) return;
  const banco = bancoDeTabelas(tabelas, ctx.agora);
  const opcoes = banco.listar('opcoes');
  const atual = function (id) { return opcoes.filter(function (o) { return o.id === id; })[0]; };
  const integrantes = opcoesIntegrantes(ctx, atual('integrantes'));
  if (integrantes) banco.gravar('opcoes', integrantes);
  const pessoas = opcoesPessoas(ctx, atual('pessoas'));
  if (pessoas) banco.gravar('opcoes', pessoas);
  const nomesCompletos = opcoesPessoasNomes(ctx, atual('pessoas_nomes'));
  if (nomesCompletos) banco.gravar('opcoes', nomesCompletos);
  gravarPropriedade(PROP_NOMES_OPCOES, assinatura);
}

/** O mesmo contexto, com a data e hora de agora (para gravar depois de pegar a trava de novo). */
function contextoComHoraNova(ctx) {
  const agora = new Date();
  return Object.assign({}, ctx, { agora: agora.toISOString(), hoje: Utilities.formatDate(agora, Session.getScriptTimeZone(), 'yyyy-MM-dd') });
}

/** Ações que exigem login válido (doPost já conferiu a sessão). */
function atenderComSessao(planilha, ctx, sessao, req) {
  const u = sessao.usuario;
  if (req.acao === 'sair') return sair(ctx, sessao);
  if (req.acao === 'trocar_senha') return trocarSenha(ctx, sessao, req.atual, req.nova);
  if (sessao.trocar_senha) return { ok: false, erro: 'Crie a sua senha antes de continuar.', codigo: 403, trocar_senha: true };

  // Etapa 2B
  if (req.acao === 'uso_sistema') return estatisticasUso(planilha, ctx); // rodapé da tela Início (uso.js)
  if (req.acao === 'eu') return { ok: true, usuario: usuarioPublico(u, ctx.agora, ctx, sessao.sessao) };
  if (req.acao === 'senha_admin') return definirSenhaAdmin(ctx, sessao, req.senha_comum, req.admin_atual, req.nova);
  if (req.acao === 'modo_admin') return entrarModoAdmin(ctx, sessao, req.senha);
  if (req.acao === 'sair_modo_admin') return sairModoAdmin(ctx, sessao);
  if (req.acao === 'substituto') return definirSubstituto(ctx, u, req.id, req.ate);
  if (req.acao === 'delegar') return delegarAdministrador(ctx, u, req.id, req.ate);
  if (req.acao === 'auditoria') return listarAuditoria(ctx, u, req.limite);
  if (req.acao === 'ver_como') return registrarVerComo(ctx, u, req.id);

  if (req.acao === 'usuarios') return listarUsuarios(ctx, u);
  if (req.acao === 'salvar_usuario') {
    const nomeAntes = nomeDoUsuario(ctx, req.usuario && req.usuario.id);
    const salvo = salvarUsuario(ctx, u, req.usuario);
    // Mudou de nome: as fichas e as observações acompanham
    if (salvo.ok && nomeAntes && nomeAntes !== salvo.usuario.nome) {
      salvo.fichas = renomearIntegrante(contextoCadastros(tabelasDaPlanilha(planilha), ctx, u), nomeAntes, salvo.usuario.nome);
    }
    return salvo;
  }
  if (req.acao === 'resetar_senha') return resetarSenha(ctx, u, req.id);
  if (req.acao === 'encerrar_sessoes') return encerrarSessoesDe(ctx, u, req.id);

  const tudo = camposPermitidos(u, 'fichas') === '*';
  // Consulta o PNCP fora da trava; pega a trava de novo só para gravar (pncp.js)
  if (req.acao === 'sincronizar_pncp') {
    if (!tudo) return negar();
    return { foraDaTrava: function () { return { ok: true, pncp: sincronizarPncp(planilha, 'manual (' + u.login + ')') }; } };
  }
  if (req.acao === 'recomecar') return recomecarDados(planilha, ctx, u, req);
  if (req.acao === 'zerar_pncp') {
    if (!tudo) return negar();
    zerarDadosPncp(planilha);
    return { ok: true, geracao_pncp: geracaoPncp() };
  }

  // "Atualizar pelo PCA" (ação "pca") retirado em 22/12/2026: o sistema antigo foi desativado em 10/12/2026.
  // F02/F03: PNCP e SEI público no ar? Só o administrador força uma nova verificação.
  // (não grava na planilha: a consulta corre toda fora da trava)
  if (req.acao === 'conexoes') {
    const forcar = !!req.forcar && u.nivel === 'administrador';
    return { foraDaTrava: function () { return verificarConexoes(forcar); } };
  }
  // F11: agenda da equipe (aba só do servidor; cada pessoa recebe só o que pode ver)
  if (req.acao === 'agenda') return atenderAgenda(planilha, ctx, u, req);
  // Administração → Planilha e backups (backup.js): listar, fazer cópia agora e restaurar
  if (req.acao === 'backups') return atenderBackups(planilha, ctx, u, req);
  // CCA · Coordenação → Virada do ano (virada.js): situação, anotar, simular e virar
  if (req.acao === 'virada') return atenderVirada(planilha, ctx, u, req);
  // Várias demandas no mesmo PGC (partes.js): dividir uma demanda e alterar uma parte (só a Coordenação)
  if (req.acao === 'partes') return atenderPartes(planilha, ctx, u, req);

  const gravados = [];
  const tabelas = tabelasDaPlanilha(planilha, gravados);
  marcarTempo('acesso_antes');
  atualizarIntegrantes(tabelas, ctx);
  marcarTempo('integrantes');
  // F09: estas ações devolvem o que gravaram ("alterados"); o app mostra na hora, sem baixar tudo de novo
  const comAlterados = function (r) {
    if (r && r.ok) r.alterados = registrosGravados(gravados);
    return r;
  };
  // Demanda encerrada na virada do ano (Status 7 ou 8): só consulta (virada_nucleo.js)
  if (['testar_sei', 'conferir_sei', 'prazo', 'linha', 'checklist', 'itens_tr'].indexOf(req.acao) !== -1) {
    const congelada = problemaCongelada(bancoDeTabelas(tabelas, ctx.agora), req);
    if (congelada) return { ok: false, erro: congelada };
  }
  // O SEI é consultado fora da trava; a gravação do resultado pega a trava de novo (sei.js)
  if (req.acao === 'testar_sei' || req.acao === 'conferir_sei') {
    return { foraDaTrava: function () { return consultarSeiForaDaTrava(planilha, ctx, u, req); } };
  }
  if (req.acao === 'prazo') return comAlterados(atenderPrazo(tabelas, ctx, u, req));
  if (req.acao === 'cadastro') return comAlterados(executarCadastro(contextoCadastros(tabelas, ctx, u), req));
  if (req.acao === 'linha') return comAlterados(atenderLinha(tabelas, ctx, u, req));
  if (req.acao === 'checklist') return comAlterados(atenderChecklist(tabelas, ctx, u, req));
  if (req.acao === 'checklist_pdf') return atenderRelatorioChecklist(tabelas, ctx, u, req);
  // DAPC → Relatórios (relatorios_dapc.js): congelar, corrigir os textos, trazer do PCA e o PDF
  if (req.acao === 'relatorio_dapc') return comAlterados(atenderRelatorioDapc(tabelas, ctx, u, req));
  if (req.acao === 'relatorio_dapc_pdf') return atenderRelatorioDapcPdf(tabelas, ctx, u, req);
  // DAPC → Itens do TR (itens_tr.js). O catálogo do Compras.gov.br é consultado fora da trava
  if (req.acao === 'itens_tr') {
    if (req.op === 'catalogo' || req.op === 'salvar_item') return { foraDaTrava: function () { return itensTrForaDaTrava(planilha, ctx, u, req); } };
    return comAlterados(atenderItensTr(tabelas, ctx, u, req));
  }
  const filtro = filtroDePermissao(u, registroVazio, validarComVirada(tabelas), ajustarRegistro(tabelas), ctx.agora);
  const resposta = processar(tabelas, req, ctx.agora, filtro, abaSemMudancaDesde());
  marcarTempo('aplicar_e_ler_abas');
  if (resposta.log && resposta.log.length) {
    resposta.log.forEach(function (l) { l.push(u.login); });
    registrarLog(planilha, resposta.log);
    marcarTempo('registro_log');
  }
  delete resposta.log;
  resposta.usuario = usuarioPublico(u, ctx.agora, ctx, sessao.sessao);
  if (u.nivel === 'administrador') resposta.planilha = planilha.getUrl();
  resposta.geracao_pncp = geracaoPncp();
  resposta.geracao_trabalho = geracaoTrabalho();
  resposta.geracao_dados = geracaoDados();
  resposta.modo_teste_pncp = MODO_TESTE_PNCP;
  marcarTempo('usuario_e_geracoes');
  return resposta;
}

/**
 * ► Teste da revisão de segurança (27/11/2026) — execute no editor UMA vez e veja o registro de execução.
 *   Grava textos "perigosos" (que a planilha leria como fórmula) numa aba temporária, lê de volta e apaga a aba.
 *   Resultado esperado: "OK — nenhuma fórmula foi criada".
 */
function testarProtecaoFormulas() {
  const planilha = abrirPlanilha();
  const aba = planilha.insertSheet('_teste_formulas_' + Date.now());
  try {
    const perigosos = ['=1+1', '+1+1', '-1+1', '@SOMA(1)'];
    aba.getRange(1, 1, 1, perigosos.length).setValues(linhasSeguras([perigosos]));
    SpreadsheetApp.flush();
    const formulas = aba.getRange(1, 1, 1, perigosos.length).getFormulas()[0].filter(String);
    const lidos = linhasLidas(aba.getRange(1, 1, 1, perigosos.length).getDisplayValues())[0];
    const iguais = JSON.stringify(lidos) === JSON.stringify(perigosos);
    Logger.log(!formulas.length && iguais ? 'OK — nenhuma fórmula foi criada e os textos voltaram iguais.' : 'ATENÇÃO — fórmulas: ' + JSON.stringify(formulas) + ' · lidos: ' + JSON.stringify(lidos));
  } finally {
    planilha.deleteSheet(aba);
  }
}
