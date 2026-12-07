// Agenda da equipe (F11, 03/12/2026): férias, recessos, ausências e aniversários. JavaScript puro (Apps Script e testes).
// Regras: ESPECIFICACAO.md, seção 6, "Agenda da equipe".
//
// Os registros ficam na aba Ausencias, SÓ DO SERVIDOR (não está no ESQUEMA): cada pessoa recebe só o que pode ver.
//   Coordenação, substituto e Administrador (poderes.coordena): toda a equipe.
//   Chefe de Divisão: as pessoas que têm alguma área em comum com ele.
//   Servidor: só ele mesmo.
// Equipe = pessoas ativas com pelo menos uma área da CCA.
//
// c = {
//   pessoas(): usuários já lidos (acesso_nucleo.js, todosUsuarios),
//   ausencias: tabela { linhas(), atualizar(i, valores), anexar(valores) },
//   agora: ISO, hoje: 'AAAA-MM-DD', novoId(): texto
// }

const CAMPOS_AUSENCIA = ['id', 'pessoa', 'tipo', 'inicio', 'fim', 'observacao', 'situacao', 'registrado_por', 'criado_em', 'atualizado_em'];
const TIPOS_AUSENCIA = ['ferias', 'recesso', 'ausencia'];
const MAX_DIAS_AUSENCIA = 366;
const MAX_OBSERVACAO_AUSENCIA = 300;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

function ausenciaDaLinha(linha) {
  const a = {};
  CAMPOS_AUSENCIA.forEach(function (c, i) { a[c] = linha[i] === null || linha[i] === undefined ? '' : String(linha[i]); });
  return a;
}

function linhaDaAusencia(a) {
  return CAMPOS_AUSENCIA.map(function (c) { return a[c] === null || a[c] === undefined ? '' : String(a[c]); });
}

/** Aniversário 'MM-DD' do cadastro (07/12/2026: só dia e mês; a data completa antiga também vale, sem o ano). '' = sem. */
function aniversarioDaPessoa(valor) {
  const t = String(valor || '');
  const md = /^\d{4}-\d{2}-\d{2}$/.test(t) ? t.slice(5) : t;
  return /^\d{2}-\d{2}$/.test(md) && dataExiste('2000-' + md) ? md : ''; // 2000: 29/02 existe
}

/** Data 'AAAA-MM-DD' que existe no calendário (ex.: 2026-02-30 não existe). */
function dataExiste(d) {
  if (!DATA_ISO.test(String(d))) return false;
  const p = d.split('-').map(Number);
  const dt = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return dt.getUTCFullYear() === p[0] && dt.getUTCMonth() === p[1] - 1 && dt.getUTCDate() === p[2];
}

function diasEntre(a, b) {
  const ms = function (d) { const p = d.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); };
  return Math.round((ms(b) - ms(a)) / 86400000);
}

const coordenaAgenda = (u) => !!(u && u.poderes && u.poderes.coordena);

/** Membros da equipe: ativos e com pelo menos uma área da CCA. */
function equipeDaAgenda(pessoas) {
  return pessoas.filter(function (p) { return p.ativo && (p.areas || []).length > 0; });
}

/** Pessoas que o autor vê (e pode registrar) na agenda. */
function pessoasDaAgenda(pessoas, autor) {
  if (coordenaAgenda(autor)) return equipeDaAgenda(pessoas);
  if (autor.nivel === 'chefe') {
    const minhas = autor.areas || [];
    return equipeDaAgenda(pessoas).filter(function (p) {
      return p.id === autor.id || p.areas.some(function (a) { return minhas.indexOf(a) !== -1; });
    });
  }
  return pessoas.filter(function (p) { return p.id === autor.id; });
}

/** O que a tela recebe: pessoas visíveis (aniversário só com dia e mês) e os registros ativos delas. */
function visaoDaAgenda(c, autor) {
  const visiveis = pessoasDaAgenda(c.pessoas(), autor);
  const ids = {};
  visiveis.forEach(function (p) { ids[p.id] = true; });
  const ausencias = c.ausencias.linhas().map(ausenciaDaLinha)
    .filter(function (a) { return a.id && a.situacao !== 'excluido' && ids[a.pessoa]; })
    .map(function (a) {
      return { id: a.id, pessoa: a.pessoa, tipo: a.tipo, inicio: a.inicio, fim: a.fim, observacao: a.observacao, registrado_por: a.registrado_por, atualizado_em: a.atualizado_em };
    })
    .sort(function (a, b) { return a.inicio.localeCompare(b.inicio); });
  return {
    ok: true,
    hoje: c.hoje,
    ve_equipe: coordenaAgenda(autor) || autor.nivel === 'chefe',
    coordena: coordenaAgenda(autor),
    pessoas: visiveis
      .map(function (p) {
        return { id: p.id, nome: p.nome, areas: p.areas || [], aniversario: aniversarioDaPessoa(p.nascimento) };
      })
      .sort(function (a, b) { return a.nome.localeCompare(b.nome); }),
    ausencias: ausencias,
  };
}

/**
 * "Ver como…" (F13, 07/12/2026): a agenda como a pessoa escolhida a veria, só para leitura. Só para quem gerencia (o mesmo
 * que pode usar o "Ver como…"). c.pessoaComPoderes(id) devolve a pessoa com os poderes dela calculados (ou null).
 */
function visaoComo(c, autor, id) {
  if (!(autor && autor.poderes && autor.poderes.gerencia)) return negarAgenda('Ligue o modo administrador para usar o "Ver como…".');
  const alvo = c.pessoaComPoderes ? c.pessoaComPoderes(id) : null;
  if (!alvo || !alvo.ativo) return negarAgenda('Usuário não encontrado.');
  const v = visaoDaAgenda(c, alvo);
  v.somente_leitura = true;
  return v;
}

function negarAgenda(msg) { return { ok: false, erro: msg || 'Você não tem permissão para isso.', codigo: 403 }; }

function acharAusencia(c, id) {
  const linhas = c.ausencias.linhas();
  for (let i = 0; i < linhas.length; i++) if (String(linhas[i][0]) === String(id)) return { i: i, a: ausenciaDaLinha(linhas[i]) };
  return null;
}

/** Confere um registro enviado pela tela. Devolve { erro } ou os campos limpos. */
function conferirAusencia(dados) {
  const tipo = String(dados.tipo || '');
  const inicio = String(dados.inicio || '');
  const fim = String(dados.fim || inicio);
  const observacao = String(dados.observacao || '').trim().replace(/\s+/g, ' ');
  if (TIPOS_AUSENCIA.indexOf(tipo) === -1) return { erro: 'Escolha o tipo: férias, recesso ou ausência.' };
  if (!dataExiste(inicio)) return { erro: 'Informe a data de início.' };
  if (!dataExiste(fim)) return { erro: 'Informe a data de fim.' };
  if (fim < inicio) return { erro: 'O fim não pode ser antes do início.' };
  if (diasEntre(inicio, fim) >= MAX_DIAS_AUSENCIA) return { erro: 'O período passa de um ano. Divida em mais de um registro.' };
  if (observacao.length > MAX_OBSERVACAO_AUSENCIA) return { erro: 'Observação longa demais (máximo de ' + MAX_OBSERVACAO_AUSENCIA + ' caracteres).' };
  return { tipo: tipo, inicio: inicio, fim: fim, observacao: observacao };
}

/**
 * Ação "agenda": { op: 'ver' } | { op: 'salvar', registro: { id?, pessoa, tipo, inicio, fim, observacao } }
 *   | { op: 'excluir', id } | { op: 'restaurar', id }.
 * Toda resposta leva a visão inteira (a tela troca a sua cópia: uma ida ao servidor por clique).
 */
function executarAgenda(c, autor, req) {
  const op = req && req.op;
  if (op === 'ver' && req.ver_como) return visaoComo(c, autor, req.ver_como);
  if (op === 'ver') return visaoDaAgenda(c, autor);
  const permitidas = {};
  pessoasDaAgenda(c.pessoas(), autor).forEach(function (p) { permitidas[p.id] = p; });

  if (op === 'salvar') {
    const dados = req.registro || {};
    if (!permitidas[dados.pessoa]) return negarAgenda('Você não pode registrar ausências desta pessoa.');
    const conferido = conferirAusencia(dados);
    if (conferido.erro) return negarAgenda(conferido.erro);
    if (dados.id) {
      const achado = acharAusencia(c, dados.id);
      if (!achado || achado.a.situacao === 'excluido') return negarAgenda('Registro não encontrado. Atualize a tela.');
      if (!permitidas[achado.a.pessoa]) return negarAgenda('Você não pode alterar este registro.');
      const a = achado.a;
      a.pessoa = dados.pessoa;
      Object.keys(conferido).forEach(function (k) { a[k] = conferido[k]; });
      a.registrado_por = autor.nome;
      a.atualizado_em = c.agora;
      c.ausencias.atualizar(achado.i, linhaDaAusencia(a));
    } else {
      const novo = { id: c.novoId(), pessoa: dados.pessoa, situacao: 'ativo', registrado_por: autor.nome, criado_em: c.agora, atualizado_em: c.agora };
      Object.keys(conferido).forEach(function (k) { novo[k] = conferido[k]; });
      c.ausencias.anexar(linhaDaAusencia(novo));
    }
    return visaoDaAgenda(c, autor);
  }

  if (op === 'excluir' || op === 'restaurar') {
    const achado = acharAusencia(c, req.id);
    if (!achado) return negarAgenda('Registro não encontrado. Atualize a tela.');
    if (!permitidas[achado.a.pessoa]) return negarAgenda('Você não pode alterar este registro.');
    achado.a.situacao = op === 'excluir' ? 'excluido' : 'ativo';
    achado.a.registrado_por = autor.nome;
    achado.a.atualizado_em = c.agora;
    c.ausencias.atualizar(achado.i, linhaDaAusencia(achado.a));
    return visaoDaAgenda(c, autor);
  }
  return negarAgenda('Operação desconhecida na agenda.');
}

if (typeof module !== 'undefined') {
  module.exports = {
    CAMPOS_AUSENCIA: CAMPOS_AUSENCIA, TIPOS_AUSENCIA: TIPOS_AUSENCIA, executarAgenda: executarAgenda,
    pessoasDaAgenda: pessoasDaAgenda, conferirAusencia: conferirAusencia, dataExiste: dataExiste,
  };
}
