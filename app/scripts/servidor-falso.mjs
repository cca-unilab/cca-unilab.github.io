// Servidor local que imita o Apps Script (mesmos núcleos: backend/nucleo.js e backend/acesso_nucleo.js), para testes.
// Uso: node scripts/servidor-falso.mjs   e, em outro terminal:  VITE_URL_BACKEND=http://localhost:8787 npm run dev
// Ao iniciar, cria o administrador ("admin") e mostra a senha provisória. Tudo fica só na memória.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const nucleo = require('../../backend/nucleo.js');
const acesso = require('../../backend/acesso_nucleo.js');
const prazos = require('../../backend/prazos_nucleo.js');
const { fichaVazia } = require('../../backend/fichas_nucleo.js');
const PORTA = 8787;

const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
const usuarios = nucleo.tabelaEmMemoria();
const sessoes = nucleo.tabelaEmMemoria();

const auditoria = [];

function contexto() {
  const agora = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return {
    usuarios,
    sessoes,
    auditar: (l) => {
      auditoria.push(l);
      console.log('[auditoria]', l.slice(1).filter(Boolean).join(' · '));
    },
    lerAuditoria: () => auditoria,
    cripto: {
      sha256: (t) => createHash('sha256').update(t, 'utf8').digest('hex'),
      aleatorioHex: (n) => randomBytes(n).toString('hex').slice(0, n),
    },
    agora: agora.toISOString(),
    hoje: `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`,
  };
}

// Algumas demandas de exemplo
const T = new Date().toISOString();
const contratacoes = [
  ['158565-1/2026', '1/2026', 'Serviço de limpeza e conservação', 1],
  ['158565-2/2026', '2/2026', 'Aquisição de material de expediente', 3],
  ['158565-3/2026', '3/2026', 'Manutenção predial preventiva', 0],
];
for (const [id, pgc, objeto, prioridade] of contratacoes) {
  tabelas.contratacoes.anexar(
    nucleo.registroParaLinha('contratacoes', {
      id, pgc, ano: 2026, objeto, categoria: 'Serviço', valor_estimado: 100000, previsao_inicio: '2026-03-01', qtd_itens: 1,
      situacao_pncp: 'no_plano', pca_status: '', pca_ud: '', pca_integrante: '', pca_processo: '', pca_modalidade: '', pca_id: '',
      criado_em: T, atualizado_em: T,
    }, T),
  );
  if (prioridade) tabelas.fichas.anexar(nucleo.registroParaLinha('fichas', { ...fichaVazia(id, 2026), prioridade, ordem: prioridade === 1 ? 1 : 2, criado_em: T, atualizado_em: T }, T));
}

// Demandas em planejamento com o mesmo titular (aviso do limite de 4) e alguns prazos, para a tela Prazos
const banco = nucleo.bancoDeTabelas(tabelas, T);
for (let n = 4; n <= 8; n++) {
  const id = `158565-${n}/2026`;
  banco.gravar('contratacoes', {
    id, pgc: `${n}/2026`, ano: 2026, objeto: `Demanda de exemplo nº ${n}`, categoria: 'Serviço', valor_estimado: 50000, previsao_inicio: '2026-05-01', qtd_itens: 1,
    situacao_pncp: 'no_plano', pca_status: '', pca_ud: '', pca_integrante: '', pca_processo: '', pca_modalidade: '', pca_id: '', criado_em: T, atualizado_em: T,
  });
  banco.gravar('fichas', { ...fichaVazia(id, 2026), prioridade: 2, ordem: n - 3, status: '1 - Em planejamento', integrante_titular: 'Servidor A', criado_em: T, atualizado_em: T });
}
const diasAtras = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
for (const [n, ato, dias] of [[4, 'etp', 40], [5, 'minuta_contrato', 4], [6, 'etp', 2], [6, 'minuta_ata', 15]]) {
  const ctxPrazo = { banco, coordena: true, usuario: 'Exemplo', agora: T, hoje: T.slice(0, 10), novoId: () => randomUUID() };
  prazos.executarPrazo(ctxPrazo, { op: 'iniciar', contratacao: `158565-${n}/2026`, ato, inicio: diasAtras(dias) });
}

const adm = acesso.prepararAdministrador(contexto(), 'admin', 'Administrador');
console.log(`\nServidor falso em http://localhost:${PORTA}\nAdministrador: ${adm.login} · senha provisória: ${adm.senha}\n`);

const sei = require('../../backend/sei_nucleo.js');
const vazio = (e, novo) => (e === 'fichas' ? fichaVazia(novo.id, novo.ano) : e === 'sei' ? sei.seiVazio(novo.id, novo.ano) : null);
const validar = (e, r) => (e === 'sei' ? sei.problemaDoLinkSei(r.link) : '');

/** "Testar link" do SEI: igual ao do Apps Script (sei.js), mas abrindo o link daqui do computador. */
async function testarSeiFalso(u, id, agora) {
  if (!acesso.camposPermitidos(u, 'sei').length) return { ok: false, erro: 'Você não tem permissão para isso.', codigo: 403 };
  const linhas = tabelas.sei.linhas();
  const idx = linhas.findIndex((l) => String(l[0]) === String(id));
  const registro = idx === -1 ? null : nucleo.linhaParaRegistro('sei', linhas[idx]);
  if (!registro || !registro.link) return { ok: false, erro: 'Salve o link antes de testar.' };
  const problema = sei.problemaDoLinkSei(registro.link);
  if (problema) return { ok: false, erro: problema };
  const ficha = tabelas.fichas.linhas().find((l) => String(l[0]) === String(id));
  const processo = ficha ? nucleo.linhaParaRegistro('fichas', ficha).processo_contratacao : '';
  let analise;
  try {
    const resp = await fetch(registro.link);
    const html = new TextDecoder('latin1').decode(await resp.arrayBuffer());
    analise = sei.analisarPaginaSei(resp.status, html, processo);
  } catch (e) {
    analise = { resultado: 'nao_abriu', processo: '', detalhe: 'Não consegui acessar o SEI (' + String(e.message || e).slice(0, 150) + ').' };
  }
  const atualizado = sei.seiComTeste(registro, analise, agora);
  tabelas.sei.atualizar(idx, nucleo.registroParaLinha('sei', atualizado, agora));
  return { ok: true, sei: atualizado };
}

function atender(req) {
  const ctx = contexto();
  if (req.acao === 'login') return acesso.entrar(ctx, req.usuario, req.senha);
  const sessao = acesso.validarSessao(ctx, req.token, req.ativo === true);
  if (!sessao.ok) return sessao;
  const u = sessao.usuario;
  if (req.acao === 'sair') return acesso.sair(ctx, sessao);
  if (req.acao === 'trocar_senha') return acesso.trocarSenha(ctx, sessao, req.atual, req.nova);
  if (sessao.trocar_senha) return { ok: false, erro: 'Crie a sua senha antes de continuar.', codigo: 403, trocar_senha: true };
  if (req.acao === 'eu') return { ok: true, usuario: acesso.usuarioPublico(u, ctx.agora, ctx, sessao.sessao) };
  if (req.acao === 'senha_admin') return acesso.definirSenhaAdmin(ctx, sessao, req.senha_comum, req.admin_atual, req.nova);
  if (req.acao === 'modo_admin') return acesso.entrarModoAdmin(ctx, sessao, req.senha);
  if (req.acao === 'sair_modo_admin') return acesso.sairModoAdmin(ctx, sessao);
  if (req.acao === 'substituto') return acesso.definirSubstituto(ctx, u, req.id, req.ate);
  if (req.acao === 'delegar') return acesso.delegarAdministrador(ctx, u, req.id, req.ate);
  if (req.acao === 'auditoria') return acesso.listarAuditoria(ctx, u, req.limite);
  if (req.acao === 'ver_como') return acesso.registrarVerComo(ctx, u, req.id);
  if (req.acao === 'usuarios') return acesso.listarUsuarios(ctx, u);
  if (req.acao === 'salvar_usuario') return acesso.salvarUsuario(ctx, u, req.usuario);
  if (req.acao === 'resetar_senha') return acesso.resetarSenha(ctx, u, req.id);
  if (req.acao === 'encerrar_sessoes') return acesso.encerrarSessoesDe(ctx, u, req.id);
  if (req.acao === 'testar_sei') return testarSeiFalso(u, req.id, ctx.agora);
  if (req.acao === 'prazo') {
    return prazos.executarPrazo(
      { banco: nucleo.bancoDeTabelas(tabelas, ctx.agora), coordena: acesso.camposPermitidos(u, 'fichas') === '*', usuario: u.nome, agora: ctx.agora, hoje: ctx.hoje, novoId: () => randomUUID() },
      req,
    );
  }
  const r = nucleo.processar(tabelas, req, ctx.agora, acesso.filtroDePermissao(u, vazio, validar));
  delete r.log;
  return { ...r, usuario: acesso.usuarioPublico(u, ctx.agora, ctx, sessao.sessao), modo_teste_pncp: true, geracao_pncp: '1' };
}

createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') return res.end('API (falsa) ativa');
  let corpo = '';
  req.on('data', (c) => (corpo += c));
  req.on('end', async () => {
    let resposta;
    try {
      resposta = await atender(JSON.parse(corpo));
    } catch (e) {
      resposta = { ok: false, erro: String(e.message || e) };
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(resposta));
  });
}).listen(PORTA);
