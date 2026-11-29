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

/** Ação "testar_sei" { id }: abre o link gravado, guarda só data + resultado e devolve o registro atualizado. */
function testarLinkSei(tabelas, u, id, agora) {
  return abrirLinkSei(tabelas, u, id, agora).resposta;
}

/**
 * Ação "conferir_sei" { id }: abre o link gravado, guarda as pistas (aba SEI_Leituras) e registra a etapa de quem ainda não
 * tem e preenche os itens sem dúvida (aplicarLeituraSei, em linha_nucleo.js). Nunca muda uma etapa já registrada.
 * Só guarda se a página abriu e o número do processo não diverge da ficha.
 */
function conferirSei(tabelas, ctx, u, id) {
  const agora = ctx.agora;
  const aberto = abrirLinkSei(tabelas, u, id, agora);
  if (!aberto.resposta.ok) return aberto.resposta;
  const registro = aberto.resposta.sei;
  if (registro.teste_resultado !== 'abriu') return { ok: false, erro: registro.teste_detalhe || 'O link do SEI não abriu.' };
  const lida = lerDocumentosSei(aberto.html);
  if (lida.erro) return { ok: false, erro: lida.erro };
  const banco = bancoDeTabelas(tabelas, agora);
  const anterior = banco.listar('sei_leituras').filter(function (x) { return x.id === id; })[0];
  const leitura = leituraSei(registro, lida, u.nome, agora, anterior);
  banco.gravar('sei_leituras', leitura);
  const r = aplicarLeituraSei(contextoLinha(tabelas, ctx, u), id, registro.teste_processo);
  return { ok: true, leitura: leitura, preenchidos: r.preenchidos, registrada: r.registrada };
}

/** Abre o link GRAVADO e guarda o resultado do teste. Devolve { resposta, html }. */
function abrirLinkSei(tabelas, u, id, agora) {
  const recusa = function (r) { return { resposta: r, html: '' }; };
  if (!camposPermitidos(u, 'sei').length) return recusa(negar());
  const tabela = tabelas.sei;
  const linhas = tabela.linhas();
  let idx = -1;
  for (let i = 0; i < linhas.length; i++) if (String(linhas[i][0]) === String(id)) idx = i;
  const registro = idx === -1 ? null : linhaParaRegistro('sei', linhas[idx]);
  if (!registro || !registro.link) return recusa({ ok: false, erro: 'Salve o link antes de testar.' });
  const problema = problemaDoLinkSei(registro.link);
  if (problema) return recusa({ ok: false, erro: problema });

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

  const atualizado = seiComTeste(registro, analise, agora);
  tabela.atualizar(idx, registroParaLinha('sei', atualizado, agora));
  return { resposta: { ok: true, sei: atualizado }, html: html };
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
