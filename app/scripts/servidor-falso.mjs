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
const linha = require('../../backend/linha_nucleo.js');
const checklist = require('../../backend/checklist_nucleo.js');
const dapc = require('../../backend/dapc_nucleo.js');
const cadastros = require('../../backend/cadastros_nucleo.js');
const recomecar = require('../../backend/recomecar_nucleo.js');
const pcaNucleo = require('../../backend/pca_nucleo.js');
const conexoes = require('../../backend/conexoes_nucleo.js');
const agenda = require('../../backend/agenda_nucleo.js');
const backup = require('../../backend/backup_nucleo.js');
const virada = require('../../backend/virada_nucleo.js');
const partes = require('../../backend/partes_nucleo.js');
const itensTr = require('../../backend/itens_tr_nucleo.js');
const relatoriosDapc = require('../../backend/relatorios_dapc_nucleo.js');
const { fichaVazia, reposicionarFichas, indexarFichasPca, fichasDoPca } = require('../../backend/fichas_nucleo.js');
const PORTA = Number(process.argv[2]) || 8787;

const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
// F09: anota o que cada pedido grava, para a resposta devolver ("alterados"), como o servidor de verdade
let gravados = null;
for (const [entidade, tabela] of Object.entries(tabelas)) {
  const { atualizar, anexar } = tabela;
  tabela.atualizar = (i, valores) => (gravados?.push({ entidade, valores }), atualizar(i, valores));
  tabela.anexar = (valores) => (gravados?.push({ entidade, valores }), anexar(valores));
}
const COM_ALTERADOS = new Set(['itens_tr', 'relatorio_dapc', 'virada', 'linha', 'checklist', 'prazo', 'cadastro', 'conferir_sei', 'testar_sei']);
const usuarios = nucleo.tabelaEmMemoria();
const ausencias = nucleo.tabelaEmMemoria(); // F11: aba Ausencias (só do servidor)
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

// Linha de produção: um processo em cada situação (as demandas 1 a 3 ficam fora; a 4 fica "sem etapa")
const ctxLinha = { banco, coordena: true, areas: [], usuario: 'Exemplo', agora: T, hoje: T.slice(0, 10), novoId: () => randomUUID(), reposicionar: reposicionarFichas };
const naLinha = (n, caminho, etapa, dias) => linha.executarLinha(ctxLinha, { op: 'registrar', contratacao: `158565-${n}/2026`, caminho, etapa, desde: diasAtras(dias) });
for (let n = 9; n <= 16; n++) {
  const id = `158565-${n}/2026`;
  banco.gravar('contratacoes', {
    id, pgc: `${n}/2026`, ano: 2026, objeto: `Contratação de serviço continuado de exemplo, com nome comprido, nº ${n}`, categoria: 'Serviço', valor_estimado: 50000,
    previsao_inicio: '2026-05-01', qtd_itens: 1, situacao_pncp: 'no_plano', pca_status: '', pca_ud: '', pca_integrante: '', pca_processo: '', pca_modalidade: '', pca_id: '',
    criado_em: T, atualizado_em: T,
  });
  banco.gravar('fichas', { ...fichaVazia(id, 2026), prioridade: 3, ordem: n, status: '2 - Preparação', modalidade: n === 9 ? 'Pregão (SRP)' : '', integrante_titular: 'Servidor B', criado_em: T, atualizado_em: T });
}
naLinha(5, 'licitacao', 2, 20);
naLinha(6, 'licitacao', 3, 1);
naLinha(10, 'srp', 4, 6);
naLinha(11, 'direta', 5, 2);
naLinha(12, 'licitacao', 6, 30);
naLinha(13, 'licitacao', 7, 12);
linha.executarLinha(ctxLinha, { op: 'limite', id: '158565-13/2026#1', etapa: 7, ligado: true });
naLinha(14, 'empenho', 8, 0);
naLinha(15, 'licitacao', 3, 40);
// 15: Status diferente da etapa (como depois de uma cópia do PCA) · 16: suspensa na Preparação
banco.gravar('fichas', { ...banco.listar('fichas').find((f) => f.id === '158565-15/2026'), status: '1 - Em planejamento' });
naLinha(16, 'licitacao', 3, 40);
banco.gravar('fichas', { ...banco.listar('fichas').find((f) => f.id === '158565-16/2026'), status: '5 - Suspenso' });

// Relatórios da DAPC: documentos e observações com data no mês passado, para a prévia ter números
{
  const doc = (dias) => ({ situacao: 'feito', em: diasAtras(dias), por: 'Exemplo', motivo: '', incluido_em: diasAtras(dias) });
  const mexer = (n, itens, processo, titular) => {
    const id = `158565-${n}/2026`;
    const l = banco.listar('linhas').find((x) => x.contratacao === id);
    if (l) banco.gravar('linhas', { ...l, itens: { ...l.itens, ...itens } });
    const f = banco.listar('fichas').find((x) => x.id === id);
    banco.gravar('fichas', { ...f, processo_contratacao: processo, integrante_titular: titular, ud: 'PROADI' });
    banco.gravar('linha_historico', { id: `rel-ab-${n}`, contratacao: id, linha: 1, data: T, usuario: 'Exemplo', tipo: 'abertura', etapa_de: 0, etapa_para: 0, dia: diasAtras(120), item: '', de: '', para: processo, motivo: '', criado_em: T, atualizado_em: T });
    banco.gravar('linha_historico', { id: `rel-obs-${n}`, contratacao: id, linha: 1, data: T, usuario: 'Servidor A', tipo: 'anotacao', etapa_de: 0, etapa_para: 0, dia: diasAtras(35), item: '', de: '', para: '', motivo: 'Aguardando a pesquisa de preços da unidade.', criado_em: T, atualizado_em: T });
  };
  mexer(5, { portaria: doc(40), etp: doc(95) }, '23282.001234/2026-11', 'Servidor A');
  mexer(11, { etp: doc(80), tr: doc(38), tr_final: doc(33) }, '23282.004321/2026-22', 'Servidor B');
  mexer(12, { tr_final: doc(150) }, '', 'Servidor B');
}

const adm = acesso.prepararAdministrador(contexto(), 'admin', 'Administrador');

// Acompanhamento da DAPC: um integrante (Servidor A, DAPC) e um da DCCA; demanda parada, com TR final e sem titular
const gestor = { id: 'x', login: 'exemplo', nivel: 'administrador', areas: [], poderes: { gerencia: true, coordena: true } };
for (const [nome, login, areas] of [['Servidor A', 'servidora', ['DAPC']], ['Servidor B', 'servidorb', ['DAPC']], ['Servidor C', 'servidorc', ['DCCA']]]) {
  const r = acesso.salvarUsuario(contexto(), gestor, { nome, login, nivel: 'servidor', areas });
  console.log(`${nome} (${areas}): ${login} · senha provisória: ${r.senha_provisoria}`);
}
// F11: agenda da equipe — um chefe, uma pessoa da DILIC, aniversário hoje e alguns registros
{
  const c = contexto();
  const somar = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  for (const [nome, login, areas, nivel] of [['Chefe DAPC', 'chefedapc', ['DAPC'], 'chefe'], ['Servidor D', 'servidord', ['DILIC'], 'servidor']]) {
    const r = acesso.salvarUsuario(c, gestor, { nome, login, nivel, areas });
    console.log(`${nome} (${areas}): ${login} · senha provisória: ${r.senha_provisoria}`);
  }
  const nascer = { 'Servidor A': c.hoje.slice(5), 'Servidor C': somar(4).slice(5), 'Servidor D': '02-29' }; // aniversário: 'MM-DD'
  const lista = acesso.listarUsuarios(c, gestor).usuarios;
  for (const u of lista) {
    if (!nascer[u.nome]) continue;
    acesso.salvarUsuario(c, gestor, { id: u.id, nome: u.nome, login: u.login, nivel: u.nivel, areas: u.areas, nascimento: nascer[u.nome] });
  }
  const id = (nome) => lista.find((u) => u.nome === nome).id;
  const coord = { ...gestor, nome: 'Administrador' };
  const reg = (nome, tipo, de, ate, observacao = '') => agenda.executarAgenda({ pessoas: () => acesso.usuariosParaCadastro(c).todos(), ausencias, agora: c.agora, hoje: c.hoje, novoId: randomUUID }, coord, { op: 'salvar', registro: { pessoa: id(nome), tipo, inicio: somar(de), fim: somar(ate), observacao } });
  reg('Servidor B', 'ferias', -3, 9);
  reg('Servidor C', 'recesso', -1, 1);
  reg('Servidor D', 'ausencia', 0, 0, 'Curso na reitoria');
  reg('Chefe DAPC', 'ferias', 12, 21);
}
naLinha(7, 'a_definir', 2, 100);
naLinha(8, 'a_definir', 1, 5);
const marcarEx = (n, item, dias, etapa) => linha.executarLinha(ctxLinha, { op: 'marcar', id: `158565-${n}/2026#1`, etapa, item, situacao: 'feito', data: diasAtras(dias) });
marcarEx(5, 'etp', 10, 2);
marcarEx(7, 'etp', 64, 2);
marcarEx(12, 'tr_final', 33, 6);
banco.gravar('fichas', { ...banco.listar('fichas').find((f) => f.id === '158565-8/2026'), integrante_titular: '' });
linha.executarLinha(ctxLinha, { op: 'dados_dapc', contratacao: '158565-5/2026', sintese: 'Cadeiras de escritório', valor_pesquisa: 120000 });
// Virada do ano: o PCA 2027 já publicado (a 3/2027 é a 5/2026 no PCA antigo: mesmo ID)
banco.gravar('contratacoes', { ...banco.listar('contratacoes').find((c) => c.id === '158565-5/2026'), pca_id: 'uuid-exemplo-5' });
for (let n = 1; n <= 12; n++) {
  const id = `158565-${n}/2027`;
  banco.gravar('contratacoes', {
    id, pgc: `${n}/2027`, ano: 2027, objeto: n === 3 ? 'Aquisição de cadeiras de escritório (continuação)' : `Demanda do PCA 2027 nº ${n}`, categoria: 'Serviço', valor_estimado: 80000,
    previsao_inicio: '2027-03-01', qtd_itens: 1, situacao_pncp: 'no_plano', pca_status: '', pca_ud: '', pca_integrante: '', pca_processo: '', pca_modalidade: '',
    pca_id: n === 3 ? 'uuid-exemplo-5' : '', criado_em: T, atualizado_em: T,
  });
}
let geracaoTrabalho = 1;
let geracaoDados = 1;
// Planilha e backups: as cópias ficam só na memória (fotografia das tabelas)
const copias = [];
function copiarTabelas(nome) {
  if (copias.some((c) => c.nome === nome)) return;
  const id = randomUUID();
  copias.push({ id, nome, criado: new Date().toISOString(), url: 'https://drive.google.com/#' + id, dados: Object.fromEntries(Object.entries(tabelas).map(([e, t]) => [e, t.linhas().map((l) => [...l])])) });
}
function atenderBackups(ctx, u, req) {
  if (!backup.podeVerBackups(u)) return { ok: false, erro: 'Você não tem permissão para isso.', codigo: 403 };
  const agora = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const dia = `${p(agora.getDate())}/${p(agora.getMonth() + 1)}/${agora.getFullYear()}`;
  const hora = `${p(agora.getHours())}h${p(agora.getMinutes())}`;
  const extra = {};
  if (req.operacao === 'copiar') {
    extra.feita = backup.nomeBackupManual('Sistema CCA - dados', dia, hora);
    copiarTabelas(extra.feita);
    ctx.auditar([ctx.agora, u.login, 'backup_criado', extra.feita, '']);
  } else if (req.operacao === 'restaurar') {
    const problema = backup.problemaParaRestaurar(u, req.palavra);
    if (problema) return { ok: false, erro: problema, codigo: 403 };
    const origem = copias.find((c) => c.id === req.id);
    if (!origem) return { ok: false, erro: 'Cópia não encontrada na pasta Backups.' };
    const salvaguarda = backup.nomeAntesDeRestaurar('Sistema CCA - dados', dia, hora);
    copiarTabelas(salvaguarda);
    for (const [e, t] of Object.entries(tabelas)) {
      t.linhas().length = 0;
      (origem.dados[e] ?? []).forEach((l) => t.linhas().push([...l]));
    }
    geracaoDados++;
    extra.restaurada = { de: origem.nome, salvaguarda };
  }
  return { ok: true, backups: backup.listaDeBackups(copias), pasta: copias.length ? 'https://drive.google.com/#backups' : '', planilha: 'https://docs.google.com/', automatica: true, hora: 12, manter: backup.QTD_BACKUPS_AUTO_MANTER, ...extra };
}
const abasPca = {
  Acompanhamento_PCA: { cabecalho: ['PGC', 'ID', 'Síntese do Objeto', 'Status', 'UD Centralizadora', 'Valor de pesquisa', 'Integrante administrativo do planejamento'], linhas: [['6/2026', 'u6', 'Material de laboratório', '3 - Seleção de fornecedor', 'PROAD', '', 'Servidor B'], ['5/2026', 'u5', 'não deve trocar', '5 - Suspenso', 'SGP', '130.000,00', 'Servidor A']] },
  Integrantes: { cabecalho: ['SIAPE', 'Vocativo'], linhas: [['1', 'Servidor A']] },
  DAPC_Entregas: { cabecalho: ['ID Entrega', 'ID', 'Tipo de Entrega', 'Data', 'SIAPE Responsável'], linhas: [['ENT-1', 'u6', 'ETP', '01/09/2026', '1'], ['ENT-2', 'u6', 'Análise realizada', '05/10/2026', '1'], ['ENT-3', 'u6', 'TR - versão final', '05/11/2026', '1']] },
  DAPC_Observacoes: { cabecalho: ['ID Observação', 'ID', 'Texto', 'SIAPE Autor', 'Data'], linhas: [['OBS-1', 'u6', 'Unidade vai revisar as quantidades.', '1', '10/10/2026']] },
};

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
  let html = '';
  try {
    const resp = await fetch(registro.link);
    html = new TextDecoder('latin1').decode(await resp.arrayBuffer());
    analise = sei.analisarPaginaSei(resp.status, html, processo);
  } catch (e) {
    analise = { resultado: 'nao_abriu', processo: '', detalhe: 'Não consegui acessar o SEI (' + String(e.message || e).slice(0, 150) + ').' };
  }
  agora = new Date().toISOString(); // depois da leitura: outro pedido pode ter sido atendido enquanto isso
  const atualizado = sei.seiComTeste(registro, analise, agora);
  tabelas.sei.atualizar(idx, nucleo.registroParaLinha('sei', atualizado, agora));
  return { ok: true, sei: atualizado, html };
}

/** "Conferir no SEI": igual ao do Apps Script (conferirSei, em sei.js). */
async function conferirSeiFalso(u, id, agora) {
  const aberto = await testarSeiFalso(u, id, agora);
  if (!aberto.ok) return aberto;
  if (aberto.sei.teste_resultado !== 'abriu') return { ok: false, erro: aberto.sei.teste_detalhe || 'O link do SEI não abriu.' };
  const lida = sei.lerDocumentosSei(aberto.html);
  if (lida.erro) return { ok: false, erro: lida.erro };
  agora = aberto.sei.teste_em;
  const b = nucleo.bancoDeTabelas(tabelas, agora);
  const leitura = sei.leituraSei(aberto.sei, lida, u.nome, agora, b.listar('sei_leituras').find((x) => x.id === id));
  b.gravar('sei_leituras', leitura);
  const c = contexto();
  const coordena = acesso.camposPermitidos(u, 'fichas') === '*';
  return { ok: true, leitura, ...linha.aplicarLeituraSei({ ...ctxLinha, banco: b, coordena, areas: u.areas || [], usuario: u.nome, agora, hoje: c.hoje }, id, aberto.sei.teste_processo) };
}

/** Verificação de conexões (F02/F03): consulta de verdade o PNCP e o SEI, com as mesmas regras do servidor. */
async function conexoesFalso() {
  const inicio = Date.now();
  const servicos = await Promise.all(Object.entries(conexoes.ENDERECOS_CONEXOES).map(async ([chave, url]) => {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      return conexoes.avaliarConexao(chave, r.status, await r.text());
    } catch {
      return conexoes.avaliarConexao(chave, null, '');
    }
  }));
  return { ok: true, tudo_ok: servicos.every((s) => s.ok), resumo: conexoes.resumoConexoes(servicos), servicos, verificado_em: new Date().toISOString(), duracao_ms: Date.now() - inicio };
}

// F20: como backend/itens_tr.js (o catálogo é o do Compras.gov.br de verdade)
const catalogoGuardado = new Map();
async function buscarCatalogo(caminho) {
  try {
    const r = await fetch('https://dadosabertos.compras.gov.br' + caminho, { signal: AbortSignal.timeout(30000) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}
async function consultarCatalogo(tipo, codigo) {
  const chave = tipo + codigo;
  if (catalogoGuardado.has(chave)) return catalogoGuardado.get(chave);
  const servico = tipo === 'servico';
  const item = itensTr.lerItemCatalogoTr(tipo, codigo, await buscarCatalogo(servico
    ? `/modulo-servico/6_consultarItemServico?pagina=1&tamanhoPagina=10&codigoServico=${codigo}`
    : `/modulo-material/4_consultarItemMaterial?pagina=1&tamanhoPagina=10&codigoItem=${codigo}`));
  if (item.situacao === 'ativo' || item.situacao === 'inativo') {
    item.unidades = itensTr.lerUnidadesCatalogoTr(tipo, await buscarCatalogo(servico
      ? `/modulo-servico/7_consultarUndMedidaServico?pagina=1&codigoServico=${codigo}`
      : `/modulo-material/6_consultarMaterialUnidadeFornecimento?pagina=1&tamanhoPagina=500&codigoPdm=${item.pdm}`));
  }
  delete item.pdm;
  if (item.situacao !== 'nao_conferido') catalogoGuardado.set(chave, item);
  return item;
}
function contextoItensTr(ctx, u) {
  return {
    banco: nucleo.bancoDeTabelas(tabelas, ctx.agora), coordena: !!u && acesso.camposPermitidos(u, 'fichas') === '*', areas: u?.areas || [], usuario: u?.nome || '',
    agora: ctx.agora, hoje: ctx.hoje, novoId: () => randomUUID(), sha256: ctx.cripto.sha256, aleatorio: ctx.cripto.aleatorioHex,
  };
}
async function catalogoDoPedido(dados) {
  const codigo = String(dados?.codigo || '').trim();
  const problema = itensTr.problemaDoCodigoTr(dados?.tipo, codigo);
  return problema ? { recusa: { ok: false, erro: problema } } : { catalogo: await consultarCatalogo(dados.tipo, codigo) };
}
async function atenderLinkTr(req) {
  const ctx = contextoItensTr(contexto(), null);
  let catalogo = null;
  if (req.op === 'catalogo' || req.op === 'salvar_item') {
    if (!itensTr.listaDoLinkTr(ctx, req.chave)) return { ok: false, erro: itensTr.ERRO_LINK_TR, codigo: 410 };
    const consulta = await catalogoDoPedido(req.op === 'catalogo' ? req : req.item);
    if (consulta.recusa) return consulta.recusa;
    if (req.op === 'catalogo') return { ok: true, catalogo: consulta.catalogo };
    catalogo = consulta.catalogo;
  }
  return itensTr.executarLinkTr(ctx, req, catalogo, (contratacao) => virada.problemaCongelada(ctx.banco, { contratacao }));
}

async function atender(req) {
  if (req.acao === 'publico_tr') return atenderLinkTr(req);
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
  if (req.acao === 'agenda') return agenda.executarAgenda({ pessoas: () => acesso.usuariosParaCadastro(ctx).todos(), ausencias, agora: ctx.agora, hoje: ctx.hoje, novoId: randomUUID }, u, req);
  if (req.acao === 'salvar_usuario') {
    const antes = acesso.nomeDoUsuario(ctx, req.usuario?.id);
    const salvo = acesso.salvarUsuario(ctx, u, req.usuario);
    if (salvo.ok && antes && antes !== salvo.usuario.nome) salvo.fichas = cadastros.renomearIntegrante({ banco: nucleo.bancoDeTabelas(tabelas, ctx.agora), agora: ctx.agora }, antes, salvo.usuario.nome);
    return salvo;
  }
  if (req.acao === 'resetar_senha') return acesso.resetarSenha(ctx, u, req.id);
  if (req.acao === 'encerrar_sessoes') return acesso.encerrarSessoesDe(ctx, u, req.id);
  if (req.acao === 'backups') return atenderBackups(ctx, u, req);
  if (req.acao === 'recomecar') {
    const problema = recomecar.problemaParaRecomecar(u, true, req.palavra);
    if (problema) return { ok: false, erro: problema, codigo: 403 };
    const b = nucleo.bancoDeTabelas(tabelas, ctx.agora);
    const fichas = fichasDoPca(b.listar('contratacoes'), indexarFichasPca([abasPca.Acompanhamento_PCA]), ctx.agora);
    recomecar.ENTIDADES_TRABALHO.forEach((e) => (tabelas[e].linhas().length = 0));
    geracaoTrabalho++;
    fichas.forEach((f) => b.gravar('fichas', f));
    return { ok: true, fichas: fichas.length };
  }
  if (req.acao === 'pca') {
    if (acesso.camposPermitidos(u, 'fichas') !== '*') return { ok: false, erro: 'Você não tem permissão para isso.', codigo: 403 };
    const b = nucleo.bancoDeTabelas(tabelas, ctx.agora);
    const c = { usuario: u.nome, agora: ctx.agora, hoje: ctx.hoje, novoId: () => randomUUID() };
    const regras = { ...linha, fichaVazia, reposicionar: reposicionarFichas };
    const gravar = (e, lista) => lista.forEach((x) => b.gravar(e, x));
    if (req.op === 'manter') {
      gravar('pca_mantidos', [pcaNucleo.manterDaqui(req, c)]);
      return { ok: true };
    }
    const ler = () => Object.fromEntries(['contratacoes', 'fichas', 'linhas', 'linha_historico', 'dapc', 'pca_mantidos'].map((e) => [e, b.listar(e)]));
    const pca = indexarFichasPca([abasPca.Acompanhamento_PCA]);
    if (req.op === 'aceitar') {
      const r = pcaNucleo.aceitarDoPca(pca, ler(), c, regras, req);
      if (r.ok) gravar('fichas', r.fichas);
      return r.ok ? { ok: true } : r;
    }
    const comparado = pcaNucleo.compararComPca(pca, ler(), c, regras);
    gravar('fichas', comparado.fichas);
    const d = dapc.importarDapc(abasPca, ler(), c, linha);
    Object.keys(d.gravar).forEach((e) => gravar(e, d.gravar[e]));
    return { ok: true, diferencas: comparado.diferencas, campos: comparado.campos, fichas: comparado.fichas.length, dapc: { itens: d.itens, observacoes: d.observacoes, sinteses: d.sinteses, fora: d.fora } };
  }
  const bIntegrantes = nucleo.bancoDeTabelas(tabelas, ctx.agora);
  const integrantes = acesso.opcoesIntegrantes(ctx, bIntegrantes.listar('opcoes').find((o) => o.id === 'integrantes'));
  if (integrantes) bIntegrantes.gravar('opcoes', integrantes);
  const pessoas = acesso.opcoesPessoas(ctx, bIntegrantes.listar('opcoes').find((o) => o.id === 'pessoas'));
  if (pessoas) bIntegrantes.gravar('opcoes', pessoas);
  // Caminhos e itens cadastrados (Cadastros → Caminhos e Documentos e marcos), como em contextoLinha (backend/linha.js)
  linha.aplicarCatalogoLinha(bIntegrantes.listar('cadastros'));
  if (req.acao === 'cadastro') {
    const c = {
      banco: nucleo.bancoDeTabelas(tabelas, ctx.agora), coordena: acesso.camposPermitidos(u, 'fichas') === '*', areas: u.areas || [], usuario: u.nome, agora: ctx.agora, hoje: ctx.hoje,
      novoId: () => randomUUID(), reposicionar: reposicionarFichas,
      lerPca: (tipo) => (tipo === 'unidade' ? [{ nome: 'PROAD', descricao: 'Pró-Reitoria de Administração' }, { nome: 'SGP', descricao: 'Superintendência de Gestão de Pessoas' }] : ['Concorrência', 'Dispensa (demais)', 'Dispensa (valor)', 'Inexigibilidade', 'PE - Pregão Eletrônico', 'Pregão (SRP)', 'Adesão a Ata Vigente'].map((nome) => ({ nome }))),
      caminhosValidos: linha.caminhosAtivosLinha(), caminhosPadrao: linha.caminhosDaModalidade,
    };
    c.salvarItemLinha = (r) => linha.salvarItemLinha(c, r);
    c.salvarCaminhoLinha = (r) => linha.salvarCaminhoLinha(c, r);
    return cadastros.executarCadastro(c, req);
  }
  if (req.acao === 'partes') {
    const c = { coordena: acesso.camposPermitidos(u, 'fichas') === '*', usuario: u.nome, agora: ctx.agora };
    const b = nucleo.bancoDeTabelas(tabelas, ctx.agora);
    const lista = b.listar('contratacoes');
    const r = req.op === 'dividir' ? partes.dividirDemanda(lista, c, req) : req.op === 'editar' ? partes.editarParte(lista, c, req) : { ok: false, erro: 'Operação desconhecida.' };
    if (!r.ok) return r;
    r.gravar.forEach((x) => b.gravar('contratacoes', x));
    return { ok: true, alterados: { contratacoes: b.listar('contratacoes').filter((x) => r.gravar.some((g) => g.id === x.id)) }, id: r.gravar[0].id };
  }
  if (req.acao === 'virada') {
    const c = { coordena: acesso.camposPermitidos(u, 'fichas') === '*', usuario: u.nome, agora: ctx.agora, hoje: ctx.hoje, novoId: () => randomUUID() };
    const b = nucleo.bancoDeTabelas(tabelas, ctx.agora);
    const dados = Object.fromEntries(['contratacoes', ...virada.ENTIDADES_VIRADA].map((e) => [e, b.listar(e)]));
    if (req.op === 'situacao') return { ok: true, situacao: virada.situacaoVirada(dados) };
    if (req.op === 'anotar' || req.op === 'nao_continuar_varias') {
      const r = req.op === 'anotar' ? virada.anotarVirada(dados, c, req) : virada.naoContinuarVarias(dados, c, req.ids);
      if (!r.ok) return r;
      (r.registros || [r.registro]).forEach((x) => b.gravar('viradas', x));
      return { ok: true, situacao: virada.situacaoVirada({ ...dados, viradas: b.listar('viradas') }) };
    }
    if (req.op === 'simular') {
      const plano = virada.planoDaVirada(dados, c, true);
      return plano.ok ? { ok: true, resumo: plano.resumo } : plano;
    }
    if (req.op === 'virar') {
      const problema = virada.problemaParaVirar(c, req.palavra);
      if (problema) return { ok: false, erro: problema, codigo: 403 };
      const plano = virada.planoDaVirada(dados, c);
      if (!plano.ok) return plano;
      const nome = virada.nomeAntesDaVirada('Sistema CCA - dados', plano.resumo.destino, new Date().toLocaleString('pt-BR'));
      copiarTabelas(nome);
      for (const [e, regs] of Object.entries(plano.gravar)) regs.forEach((x) => b.gravar(e, x));
      return { ok: true, resumo: plano.resumo, copia: nome };
    }
    return { ok: false, erro: 'Operação desconhecida.' };
  }
  if (['testar_sei', 'conferir_sei', 'prazo', 'linha', 'checklist', 'itens_tr'].includes(req.acao)) {
    const congelada = virada.problemaCongelada(nucleo.bancoDeTabelas(tabelas, ctx.agora), req);
    if (congelada) return { ok: false, erro: congelada };
  }
  if (req.acao === 'conferir_sei') return conferirSeiFalso(u, req.id, ctx.agora);
  if (req.acao === 'testar_sei') return testarSeiFalso(u, req.id, ctx.agora);
  if (req.acao === 'conexoes') return conexoesFalso();
  if (req.acao === 'prazo') {
    return prazos.executarPrazo(
      { banco: nucleo.bancoDeTabelas(tabelas, ctx.agora), coordena: acesso.camposPermitidos(u, 'fichas') === '*', usuario: u.nome, agora: ctx.agora, hoje: ctx.hoje, novoId: () => randomUUID() },
      req,
    );
  }
  if (req.acao === 'linha') {
    return linha.executarLinha(
      {
        banco: nucleo.bancoDeTabelas(tabelas, ctx.agora), coordena: acesso.camposPermitidos(u, 'fichas') === '*', areas: u.areas || [], usuario: u.nome,
        agora: ctx.agora, hoje: ctx.hoje, novoId: () => randomUUID(), reposicionar: reposicionarFichas,
      },
      req,
    );
  }
  if (req.acao === 'checklist') {
    const c = {
      banco: nucleo.bancoDeTabelas(tabelas, ctx.agora), coordena: acesso.camposPermitidos(u, 'fichas') === '*', areas: u.areas || [], usuario: u.nome,
      agora: ctx.agora, hoje: ctx.hoje, novoId: () => randomUUID(), reposicionar: reposicionarFichas,
    };
    c.marcarLista = (contratacao, ligar) => linha.marcarListaPeloChecklist(c, contratacao, ligar);
    return checklist.executarChecklist(c, req);
  }
  if (req.acao === 'itens_tr') {
    const c = contextoItensTr(ctx, u);
    if (req.op !== 'catalogo' && req.op !== 'salvar_item') return itensTr.executarItensTr(c, req, null);
    if (!itensTr.podeItensTr(c)) return { ok: false, erro: 'Você não tem permissão para isso.', codigo: 403 };
    const consulta = await catalogoDoPedido(req.op === 'catalogo' ? req : req.item);
    if (consulta.recusa) return consulta.recusa;
    return req.op === 'catalogo' ? { ok: true, catalogo: consulta.catalogo } : itensTr.executarItensTr(c, req, consulta.catalogo);
  }
  if (req.acao === 'relatorio_dapc' || req.acao === 'relatorio_dapc_pdf') {
    const c = {
      banco: nucleo.bancoDeTabelas(tabelas, ctx.agora), coordena: acesso.camposPermitidos(u, 'fichas') === '*', nivel: u.nivel, areas: u.areas || [],
      usuario: u.nome, agora: ctx.agora, hoje: ctx.hoje,
    };
    if (req.acao === 'relatorio_dapc_pdf') {
      const r = relatoriosDapc.relatorioDapcPdf(c, req);
      return r.ok ? { ok: true, nome: r.nome.replace(/\.pdf$/, '.html'), html: r.html } : r;
    }
    // Aqui não há PCA: "importar" traz um relatório de exemplo
    if (req.op === 'importar') {
      const exemplo = { indicadoresGerais: { processosEmAcompanhamento: { atual: 9, anterior: null } }, statusPorArtefato: [], pontosAtencao: [], listaProcessos: [], distribuicaoPorServidor: [] };
      return relatoriosDapc.importarRelatoriosDapcDoPca(c, { linhas: [['REL-2026-06', '2026-06', '03/07/2026 10:00:00', '1', JSON.stringify(exemplo)]] });
    }
    return relatoriosDapc.executarRelatorioDapc(c, req);
  }
  if (req.acao === 'checklist_pdf') {
    // Aqui não há conversor de PDF (o Apps Script converte): devolve o HTML do relatório para conferir na tela
    const r = checklist.relatorioDoChecklist({ banco: nucleo.bancoDeTabelas(tabelas, ctx.agora) }, req);
    return r.ok ? { ok: true, nome: r.nome.replace(/\.pdf$/, '.html'), html: r.html } : r;
  }
  const ajustar = (e, r, existente) => (e === 'fichas' ? linha.ajustarStatusDaFicha(nucleo.bancoDeTabelas(tabelas, '').listar('linhas'), r, existente) : r);
  const r = nucleo.processar(tabelas, req, ctx.agora, acesso.filtroDePermissao(u, vazio, validar, ajustar));
  delete r.log;
  return { ...r, usuario: acesso.usuarioPublico(u, ctx.agora, ctx, sessao.sessao), modo_teste_pncp: true, geracao_pncp: '1', geracao_trabalho: String(geracaoTrabalho), geracao_dados: String(geracaoDados) };
}

createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') return res.end('API (falsa) ativa');
  let corpo = '';
  req.on('data', (c) => (corpo += c));
  req.on('end', async () => {
    let resposta;
    try {
      const pedido = JSON.parse(corpo);
      gravados = [];
      resposta = await atender(pedido);
      if (resposta?.ok && COM_ALTERADOS.has(pedido.acao)) resposta.alterados = nucleo.registrosGravados(gravados);
      gravados = null;
    } catch (e) {
      resposta = { ok: false, erro: String(e.message || e) };
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(resposta));
  });
}).listen(PORTA);
