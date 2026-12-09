// Botão "Testar link" do SEI (pesquisa pública): o servidor do Google abre o link e diz se abriu.
// As regras (link aceito, leitura do número do processo) ficam em sei_nucleo.js.
//
// O link testado é SEMPRE o que está gravado na planilha (aba SEI) — nunca um endereço enviado pelo aparelho —
// e passa de novo pela validação: o servidor só abre páginas da pesquisa pública do SEI da Unilab.

/** Validação extra das gravações vindas do app (usada no filtro de permissões, acesso.js). */
function validarRegistro(entidade, registro) {
  if (entidade === 'sei') return problemaDoLinkSei(registro.link);
  return '';
}

/**
 * Ações "testar_sei" e "conferir_sei" { id } (09/12/2026: o SEI é consultado SEM a trava do servidor).
 *  1. sem a trava: lê o link gravado e abre a página do SEI (pode levar vários segundos; ninguém fica na fila);
 *  2. com a trava (comTrava, api.js): relê a aba, confere que o link é o mesmo e grava só data + resultado do teste;
 *     no "conferir_sei", também as pistas (aba SEI_Leituras) e a etapa de quem ainda não tem (aplicarLeituraSei, em
 *     linha_nucleo.js), que nunca muda uma etapa já registrada. Só guarda se a página abriu e o número do processo não
 *     diverge da ficha. Se alguém trocou o link enquanto o SEI era consultado, nada é gravado (a pessoa tenta de novo).
 * Devolve o que gravou ("alterados"), como as outras ações.
 */
function consultarSeiForaDaTrava(planilha, ctx, u, req) {
  const id = req.id;
  const busca = buscarNoSei(tabelasDaPlanilha(planilha), u, id);
  if (busca.recusa) return busca.recusa;
  const conferir = req.acao === 'conferir_sei';
  const lida = conferir && busca.analise.resultado === 'abriu' ? lerDocumentosSei(busca.html) : null;
  marcarTempo('consultar_sei');

  return comTrava(function () {
    const c = contextoComHoraNova(ctx);
    const gravados = [];
    const tabelas = tabelasDaPlanilha(planilha, gravados);
    const congelada = problemaCongelada(bancoDeTabelas(tabelas, c.agora), req);
    if (congelada) return { ok: false, erro: congelada };
    const teste = gravarTesteSei(tabelas, id, busca, c.agora);
    const resposta = teste.ok && conferir ? registrarLeituraSei(tabelas, c, u, id, teste.sei, lida) : teste;
    if (resposta.ok) resposta.alterados = registrosGravados(gravados);
    return resposta;
  });
}

/** Conferir no SEI, depois do teste gravado: guarda as pistas e registra a etapa (com a trava). */
function registrarLeituraSei(tabelas, ctx, u, id, registro, lida) {
  if (registro.teste_resultado !== 'abriu') return { ok: false, erro: registro.teste_detalhe || 'O link do SEI não abriu.' };
  if (!lida || lida.erro) return { ok: false, erro: (lida && lida.erro) || 'Não foi possível ler a página do SEI.' };
  const banco = bancoDeTabelas(tabelas, ctx.agora);
  const anterior = banco.listar('sei_leituras').filter(function (x) { return x.id === id; })[0];
  const leitura = leituraSei(registro, lida, u.nome, ctx.agora, anterior);
  banco.gravar('sei_leituras', leitura);
  const r = aplicarLeituraSei(contextoLinha(tabelas, ctx, u), id, registro.teste_processo);
  return { ok: true, leitura: leitura, preenchidos: r.preenchidos, registrada: r.registrada };
}

/**
 * Sem gravar nada: confere a permissão, lê o link GRAVADO, valida e abre a página.
 * Devolve { recusa } ou { link, analise, html }.
 */
function buscarNoSei(tabelas, u, id) {
  if (!camposPermitidos(u, 'sei').length) return { recusa: negar() };
  const linha = tabelas.sei.linhas().filter(function (l) { return String(l[0]) === String(id); })[0];
  const registro = linha ? linhaParaRegistro('sei', linha) : null;
  if (!registro || !registro.link) return { recusa: { ok: false, erro: 'Salve o link antes de testar.' } };
  const problema = problemaDoLinkSei(registro.link);
  if (problema) return { recusa: { ok: false, erro: problema } };

  const ficha = tabelas.fichas.linhas().filter(function (l) { return String(l[0]) === String(id); })[0];
  const processoFicha = ficha ? linhaParaRegistro('fichas', ficha).processo_contratacao : '';

  let analise;
  let html = '';
  try {
    const resposta = UrlFetchApp.fetch(registro.link, { muteHttpExceptions: true, followRedirects: true });
    html = resposta.getContentText('ISO-8859-1');
    analise = analisarPaginaSei(resposta.getResponseCode(), html, processoFicha);
  } catch (e) {
    analise = { resultado: 'nao_abriu', processo: '', detalhe: 'O servidor do Google não conseguiu acessar o SEI (' + String(e && e.message ? e.message : e).slice(0, 150) + ').' };
  }
  return { link: registro.link, analise: analise, html: html };
}

/** Com a trava: grava data + resultado do teste, se o link gravado ainda é o que foi consultado. Devolve { ok, sei }. */
function gravarTesteSei(tabelas, id, busca, agora) {
  const linhas = tabelas.sei.linhas();
  let idx = -1;
  for (let i = 0; i < linhas.length; i++) if (String(linhas[i][0]) === String(id)) idx = i;
  const registro = idx === -1 ? null : linhaParaRegistro('sei', linhas[idx]);
  if (!registro || registro.link !== busca.link) {
    return { ok: false, erro: 'O link do SEI foi trocado enquanto o servidor consultava. Tente de novo.' };
  }
  const atualizado = seiComTeste(registro, busca.analise, agora);
  tabelas.sei.atualizar(idx, registroParaLinha('sei', atualizado, agora));
  return { ok: true, sei: atualizado };
}

/**
 * ► Para testar no editor: abre o link de exemplo e mostra o resultado no registro de execução
 *   (não grava nada). Serve para conferir se o SEI aceita acessos vindos do servidor do Google.
 */
function testarAcessoSeiNoEditor() {
  const link = 'https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_processo_exibir.php?iI3OtHvPArITY997V09rhsSkbDKbaYSycOHqqF2xsM0IaDkkEyJpus7kCPb435VNEAb16AAxmJKUdrsNWVIqQ2ED-T4nm-SuOYTnI5Rzk_68AlIfW4EJuCVbe8qyH1nH';
  const resposta = UrlFetchApp.fetch(link, { muteHttpExceptions: true, followRedirects: true });
  const r = analisarPaginaSei(resposta.getResponseCode(), resposta.getContentText('ISO-8859-1'), '23282.007674/2026-69');
  Logger.log('Código HTTP: ' + resposta.getResponseCode() + ' · ' + JSON.stringify(r));
}
