// Núcleo do backend (JavaScript puro, sem APIs do Google).
// Roda no Google Apps Script e também nos testes automáticos do app (Node).
//
// Cada entidade é uma aba da planilha: cabeçalho na linha 1, um registro por linha.
// A última coluna (_recebido_em) marca quando o servidor recebeu a versão — é o que
// permite a cada aparelho baixar "só o que mudou desde a última vez".

var VERSAO_API = 1;

// Tipos: s = texto, s? = texto ou vazio (null), n = número, b = sim/não, j = lista/objeto (JSON)
// Campos novos entram SEMPRE no fim da lista (antes de _recebido_em), com migração em garantirEstrutura().
var ESQUEMA = {
  // ► Nova entidade: acrescente aqui (mesmos campos do tipo em app/src/dominio/tipos.ts).
  itens: {
    aba: 'ITENS',
    campos: [
      ['id', 's'], ['titulo', 's'], ['descricao', 's'], ['data', 's?'], ['hora', 's?'], ['status', 's'],
      ['criado_em', 's'], ['atualizado_em', 's'],
    ],
  },
  // ---- Módulo 1: Plano de Contratações (PNCP). Gravadas SÓ pelo backend (pncp.js); o app só lê. ----
  contratacoes: {
    aba: 'Contratacoes',
    somenteServidor: true,
    campos: [
      ['id', 's'], ['pgc', 's'], ['ano', 'n'], ['objeto', 's'], ['categoria', 's'], ['valor_estimado', 'n'],
      ['previsao_inicio', 's?'], ['qtd_itens', 'n'], ['situacao_pncp', 's'],
      ['pca_status', 's'], ['pca_ud', 's'], ['pca_integrante', 's'], ['pca_processo', 's'], ['pca_modalidade', 's'], ['pca_id', 's'],
      ['criado_em', 's'], ['atualizado_em', 's'],
    ],
  },
  pncp_itens: {
    aba: 'PNCP_Itens',
    somenteServidor: true,
    campos: [
      ['id', 's'], ['contratacao', 's'], ['ano', 'n'], ['numero_item', 'n'], ['descricao', 's'], ['classificacao', 's'],
      ['categoria_pncp', 's'], ['quantidade', 'n'], ['valor_unitario', 'n'], ['valor_total', 'n'], ['data_desejada', 's?'],
      ['situacao', 's'], ['criado_em', 's'], ['atualizado_em', 's'],
    ],
  },
  historico: {
    aba: 'Historico',
    somenteServidor: true,
    campos: [
      ['id', 's'], ['contratacao', 's'], ['data', 's'], ['tipo', 's'], ['campo', 's'], ['de', 's'], ['para', 's'],
      ['criado_em', 's'], ['atualizado_em', 's'],
    ],
  },
  sincronizacoes: {
    aba: 'Sincronizacoes',
    somenteServidor: true,
    campos: [
      ['id', 's'], ['inicio', 's'], ['fim', 's'], ['origem', 's'], ['resultado', 's'], ['resumo', 's'], ['detalhes', 's'],
      ['criado_em', 's'], ['atualizado_em', 's'],
    ],
  },
  // ---- Tela da Coordenação: dados de trabalho da CCA (o app grava). id = código da contratação. ----
  fichas: {
    aba: 'Fichas',
    campos: [
      ['id', 's'], ['ano', 'n'], ['prioridade', 'n'], ['ordem', 'n'], ['status', 's'], ['modalidade', 's'],
      ['integrante_titular', 's'], ['integrante_suplente', 's'], ['ud', 's'], ['processo_origem', 's'],
      ['processo_contratacao', 's'], ['valor_pesquisa', 'n'], ['valor_homologado', 'n'],
      ['criado_em', 's'], ['atualizado_em', 's'],
    ],
  },
  // Listas de opções lidas do PCA atual (modalidades, integrantes, unidades). Só o servidor grava.
  opcoes: {
    aba: 'Opcoes',
    somenteServidor: true,
    campos: [['id', 's'], ['valores', 'j'], ['criado_em', 's'], ['atualizado_em', 's']],
  },
};

var COLUNA_RECEBIDO = '_recebido_em';

/** Posição (0 = primeira) de um campo na aba da entidade. */
function colunaDe(entidade, campo) {
  var campos = ESQUEMA[entidade].campos;
  for (var i = 0; i < campos.length; i++) if (campos[i][0] === campo) return i;
  return -1;
}

function cabecalho(entidade) {
  return ESQUEMA[entidade].campos.map(function (c) { return c[0]; }).concat([COLUNA_RECEBIDO]);
}

/** Registro do app → linha da planilha (tudo como texto, para a planilha não "converter" datas). */
function registroParaLinha(entidade, registro, recebidoEm) {
  var linha = ESQUEMA[entidade].campos.map(function (c) {
    var valor = registro[c[0]];
    if (valor === null || valor === undefined) return '';
    if (c[1] === 'j') return JSON.stringify(valor);
    if (c[1] === 'b') return valor ? 'SIM' : 'NÃO';
    return String(valor);
  });
  linha.push(recebidoEm);
  return linha;
}

/** Linha da planilha → registro do app. */
function linhaParaRegistro(entidade, linha) {
  var registro = {};
  ESQUEMA[entidade].campos.forEach(function (c, i) {
    var bruto = linha[i];
    var texto = bruto === null || bruto === undefined ? '' : String(bruto);
    switch (c[1]) {
      case 's?': registro[c[0]] = texto === '' ? null : texto; break;
      case 'n': registro[c[0]] = texto === '' ? 0 : Number(texto); break;
      case 'b': registro[c[0]] = texto === 'SIM' || texto === 'TRUE' || texto === 'true' || bruto === true; break;
      case 'j':
        try { registro[c[0]] = texto ? JSON.parse(texto) : []; } catch (e) { registro[c[0]] = []; }
        break;
      default: registro[c[0]] = texto;
    }
  });
  return registro;
}

/**
 * Aplica as operações enviadas por um aparelho.
 * tabelas[entidade] = { linhas(): valores[][] (sem cabeçalho), atualizar(i, valores), anexar(valores) }
 * Regra: uma versão mais antiga (atualizado_em menor) nunca sobrescreve uma mais nova.
 * filtro(entidade, novo, existente|null) → {registro} | {erro}: permissões de quem enviou (acesso_nucleo.js).
 *   Se o registro gravado difere do enviado, o resultado leva "ajustado" (o aparelho troca a sua cópia);
 *   se é recusado, leva "negado" e "atual" (a versão do servidor, ou null), para o aparelho desfazer.
 */
function aplicarOperacoes(tabelas, operacoes, agora, filtro) {
  var indices = {};
  var resultados = [];
  var log = [];

  operacoes.forEach(function (op) {
    var r = { id: op.id, ok: true };
    try {
      if (!ESQUEMA[op.entidade]) throw new Error('Entidade desconhecida: ' + op.entidade);
      if (ESQUEMA[op.entidade].somenteServidor) throw new Error('Estes dados vêm do PNCP e não podem ser alterados pelo app');
      var reg = op.payload;
      if (!reg || reg.id !== op.registro_id) throw new Error('Registro inválido');
      var tabela = tabelas[op.entidade];

      if (!indices[op.entidade]) {
        indices[op.entidade] = {};
        tabela.linhas().forEach(function (l, i) { indices[op.entidade][String(l[0])] = i; });
      }
      var idx = indices[op.entidade][reg.id];
      var colAtualizado = colunaDe(op.entidade, 'atualizado_em');
      if (filtro) {
        var existenteReg = idx !== undefined ? linhaParaRegistro(op.entidade, tabela.linhas()[idx]) : null;
        var f = filtro(op.entidade, reg, existenteReg);
        if (f.erro) {
          r.negado = true;
          r.atual = existenteReg;
          throw new Error(f.erro);
        }
        if (JSON.stringify(registroParaLinha(op.entidade, f.registro, '')) !== JSON.stringify(registroParaLinha(op.entidade, reg, ''))) r.ajustado = f.registro;
        reg = f.registro;
      }

      if (idx !== undefined) {
        var existente = tabela.linhas()[idx];
        if (String(existente[colAtualizado]) > String(reg.atualizado_em)) {
          r.ignorado = true; // o servidor já tem uma versão mais nova
        } else {
          tabela.atualizar(idx, registroParaLinha(op.entidade, reg, agora));
        }
      } else {
        tabela.anexar(registroParaLinha(op.entidade, reg, agora));
        indices[op.entidade][reg.id] = tabela.linhas().length - 1;
      }
    } catch (e) {
      r.ok = false;
      r.erro = String(e && e.message ? e.message : e);
    }
    resultados.push(r);
    log.push([agora, op.entidade, op.registro_id, op.operacao, r.ok ? (r.ignorado ? 'ignorado' : 'ok') : 'erro', r.erro || '']);
  });

  return { resultados: resultados, log: log };
}

/** Registros recebidos pelo servidor depois do cursor (todos, se cursor vazio). */
function alteracoesDesde(tabelas, cursor) {
  var dados = {};
  Object.keys(ESQUEMA).forEach(function (entidade) {
    var col = ESQUEMA[entidade].campos.length; // coluna _recebido_em
    dados[entidade] = tabelas[entidade]
      .linhas()
      .filter(function (l) { return l[0] !== '' && (!cursor || String(l[col]) > cursor); })
      .map(function (l) { return linhaParaRegistro(entidade, l); });
  });
  return dados;
}

/** Processa uma requisição já autenticada (filtro = permissões de quem enviou; sem filtro, grava tudo). */
function processar(tabelas, req, agora, filtro) {
  if (req.acao === 'ping') return { ok: true, versao: VERSAO_API, agora: agora };
  if (req.acao === 'sincronizar') {
    var aplicado = aplicarOperacoes(tabelas, req.operacoes || [], agora, filtro);
    return {
      ok: true,
      versao: VERSAO_API,
      resultados: aplicado.resultados,
      log: aplicado.log,
      dados: alteracoesDesde(tabelas, req.cursor || null),
      cursor: agora,
    };
  }
  return { ok: false, erro: 'Ação desconhecida: ' + req.acao };
}

/** Tabela em memória (para testes e simulação). */
function tabelaEmMemoria() {
  var linhas = [];
  return {
    linhas: function () { return linhas; },
    atualizar: function (i, valores) { linhas[i] = valores; },
    anexar: function (valores) { linhas.push(valores); },
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    VERSAO_API: VERSAO_API,
    ESQUEMA: ESQUEMA,
    cabecalho: cabecalho,
    registroParaLinha: registroParaLinha,
    linhaParaRegistro: linhaParaRegistro,
    aplicarOperacoes: aplicarOperacoes,
    alteracoesDesde: alteracoesDesde,
    processar: processar,
    tabelaEmMemoria: tabelaEmMemoria,
  };
}
