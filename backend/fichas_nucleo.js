// Cópia (opcional, modo de teste) dos dados de trabalho do PCA atual para as fichas do sistema novo,
// e leitura das listas de opções. JavaScript puro — roda no Apps Script e nos testes do app.
// Regras: ESPECIFICACAO.md, seção 5B ("Convivência com o sistema atual").

/** Portaria 811 → prioridade (1 Altíssima … 5 Baixíssima). Pesos 5, 3 e 1 (decidido 26/11/2026). */
const PRIORIDADE_POR_PESO_811 = { 5: 1, 3: 3, 1: 5 };

/** "TED/Serviços Contínuos (5)" → 1 · "Acadêmico/Expansão (3)" → 3 · "Demais demandas (1)" → 5 · vazio → 0. */
function prioridadeDaPortaria811(texto) {
  const m = String(texto || '').match(/\((\d)\)\s*$/);
  return m ? PRIORIDADE_POR_PESO_811[Number(m[1])] || 0 : 0;
}

/** "1.234,56", "1234.56" ou número → número (0 se vazio ou inválido). */
function numeroBR(valor) {
  if (typeof valor === 'number') return valor;
  let t = String(valor || '').replace(/[R$\s]/g, '');
  if (!t) return 0;
  if (t.indexOf(',') !== -1) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return isNaN(n) ? 0 : Math.round(n * 100) / 100;
}

/** Abas do PCA ([{cabecalho, linhas}]) → mapa PGC → dados da ficha (colunas pelo NOME). */
function indexarFichasPca(abas) {
  const mapa = {};
  (abas || []).forEach(function (aba) {
    const cab = (aba.cabecalho || []).map(function (n) { return String(n).trim(); });
    const iPgc = cab.indexOf('PGC');
    if (iPgc === -1) return;
    const pegar = function (linha, nome) {
      const i = cab.indexOf(nome);
      return i === -1 || linha[i] === null || linha[i] === undefined ? '' : String(linha[i]).trim();
    };
    const indexar = typeof indexarLinhaPca === 'function' ? indexarLinhaPca : require('./partes_nucleo.js').indexarLinhaPca;
    (aba.linhas || []).forEach(function (linha) {
      const pgc = String(linha[iPgc] || '').trim();
      if (!pgc) return;
      const id = pegar(linha, 'ID');
      if (mapa['id:' + id]) return;
      // A 1ª linha vale para o PGC; cada linha fica também pela ID (várias demandas no mesmo PGC, partes_nucleo.js)
      indexar(mapa, pgc, id, {
        status: pegar(linha, 'Status'),
        modalidade: pegar(linha, 'Modalidade'),
        integrante_titular: pegar(linha, 'Integrante administrativo do planejamento'),
        integrante_suplente: pegar(linha, 'Suplente'),
        ud: pegar(linha, 'UD Centralizadora'),
        processo_origem: pegar(linha, 'Processo de Origem da Demanda'),
        processo_contratacao: pegar(linha, 'Processo de Contratação'),
        valor_pesquisa: numeroBR(pegar(linha, 'Valor de pesquisa')),
        valor_homologado: numeroBR(pegar(linha, 'Valor homologado')),
        prioridade: prioridadeDaPortaria811(pegar(linha, 'Portaria 811')),
        gut: numeroBR(pegar(linha, 'GUT (Grau de Prioridade)')),
      });
    });
  });
  return mapa;
}

/** Ficha em branco (mesmos valores de fichaPadrao em app/src/dominio/fichas.ts). */
function fichaVazia(id, ano) {
  return {
    id: id, ano: Number(ano) || 0, prioridade: 0, ordem: 0, status: '0 - Sem processo', modalidade: '',
    integrante_titular: '', integrante_suplente: '', ud: '', processo_origem: '', processo_contratacao: '',
    valor_pesquisa: 0, valor_homologado: 0, criado_em: '', atualizado_em: '', numero_dfd: '',
  };
}

function numeroDoPgc(pgc) {
  const n = parseInt(String(pgc).split('/')[0], 10);
  return isNaN(n) ? 0 : n;
}

/** Mesma regra de secaoDe (app/src/dominio/fichas.ts): seção da tela da Coordenação. */
function secaoDaFicha(f) {
  const n = Number((String(f.status).match(/^(\d)/) || [0, 0])[1]);
  if (n === 7) return 'nao_continuadas'; // virada do ano (virada_nucleo.js)
  if (n === 8) return 'levadas';
  if (n === 4) return 'concluidas';
  if (n === 6) return 'canceladas';
  if (n === 5) return 'suspensas';
  if (!f.prioridade) return 'nao_classificadas';
  return n === 0 ? 'nao_iniciadas' : 'em_andamento';
}

/**
 * Uma ficha para CADA contratação (as que não estão no PCA ficam vazias e não classificadas).
 * Ordem de processamento numerada DENTRO DE CADA SEÇÃO do ano: prioridade, maior GUT, número.
 */
function fichasDoPca(contratacoes, mapaPca, agora) {
  const doPca = typeof linhaDoPca === 'function' ? linhaDoPca : require('./partes_nucleo.js').linhaDoPca;
  const fichas = (contratacoes || []).map(function (c) {
    const p = doPca(mapaPca, c) || {};
    return {
      id: c.id,
      ano: Number(c.ano),
      prioridade: p.prioridade || 0,
      ordem: 0,
      status: p.status || '0 - Sem processo',
      modalidade: p.modalidade || '',
      integrante_titular: p.integrante_titular || '',
      integrante_suplente: p.integrante_suplente || '',
      ud: p.ud || '',
      processo_origem: p.processo_origem || '',
      processo_contratacao: p.processo_contratacao || '',
      valor_pesquisa: p.valor_pesquisa || 0,
      valor_homologado: p.valor_homologado || 0,
      numero_dfd: '',
      criado_em: agora,
      atualizado_em: agora,
      _gut: p.gut || 0,
      _numero: numeroDoPgc(c.pgc),
    };
  });

  const grupos = {};
  fichas.forEach(function (f) {
    const secao = secaoDaFicha(f);
    if (secao === 'nao_classificadas') return;
    const chave = f.ano + '|' + secao;
    (grupos[chave] = grupos[chave] || []).push(f);
  });
  const nivel = function (p) { return p || 6; };
  Object.keys(grupos).forEach(function (chave) {
    grupos[chave]
      .sort(function (a, b) { return nivel(a.prioridade) - nivel(b.prioridade) || b._gut - a._gut || a._numero - b._numero; })
      .forEach(function (f, i) { f.ordem = i + 1; });
  });

  return fichas.map(function (f) {
    delete f._gut;
    delete f._numero;
    return f;
  });
}

/**
 * Muda campos da ficha de uma demanda e renumera a ordem, como reposicionar() de app/src/dominio/fichas.ts (um teste
 * garante que as duas dão o mesmo resultado). Usada pela linha de produção. Devolve as fichas que mudaram.
 */
function reposicionarFichas(contratacoes, fichas, c, mudancas) {
  const copia = function (f, m) {
    const r = {};
    Object.keys(f).forEach(function (k) { r[k] = f[k]; });
    Object.keys(m).forEach(function (k) { r[k] = m[k]; });
    return r;
  };
  const porId = {};
  fichas.forEach(function (f) { porId[f.id] = f; });
  const antiga = porId[c.id] || fichaVazia(c.id, c.ano);
  const ficha = copia(antiga, mudancas);
  const de = secaoDaFicha(antiga);
  const para = secaoDaFicha(ficha);
  if (de === para && antiga.prioridade === ficha.prioridade) {
    const mudou = Object.keys(mudancas).some(function (k) { return antiga[k] !== ficha[k]; });
    return mudou || !porId[c.id] ? [ficha] : [];
  }

  // As outras demandas do ano que aparecem na tela (demandasDoAno)
  const numeros = {};
  const outras = [];
  contratacoes.forEach(function (x) {
    const f = porId[x.id] || fichaVazia(x.id, x.ano);
    if (x.ano !== c.ano || x.id === c.id || (x.situacao_pncp !== 'no_plano' && !(f.prioridade > 0))) return;
    numeros[x.id] = numeroDoPgc(x.pgc);
    outras.push(f);
  });
  const nivel = function (p) { return p || 6; };
  const ordem = function (f) { return f.ordem || 1e9; };
  const sequencia = function (secao) {
    return outras
      .filter(function (f) { return secaoDaFicha(f) === secao; })
      .sort(function (a, b) { return ordem(a) - ordem(b) || nivel(a.prioridade) - nivel(b.prioridade) || numeros[a.id] - numeros[b.id]; });
  };

  const saida = [];
  const numerar = function (seq) {
    seq.forEach(function (f, i) { if (f.id === c.id || f.ordem !== i + 1) saida.push(copia(f, { ordem: i + 1 })); });
  };
  if (de !== 'nao_classificadas' && de !== para) numerar(sequencia(de));
  if (para === 'nao_classificadas') {
    saida.push(copia(ficha, { ordem: 0 }));
  } else {
    const nova = sequencia(para);
    let pos = 0;
    nova.forEach(function (f, i) { if (nivel(f.prioridade) <= nivel(ficha.prioridade)) pos = i + 1; });
    nova.splice(pos, 0, ficha);
    numerar(nova);
  }
  return saida;
}

/** Coluna de uma aba de apoio do PCA → lista de textos distintos, sem vazios. */
function colunaDistinta(aba, nomeColuna) {
  if (!aba) return [];
  const cab = (aba.cabecalho || []).map(function (n) { return String(n).trim(); });
  const i = cab.indexOf(nomeColuna);
  if (i === -1) return [];
  const vistos = {};
  const lista = [];
  (aba.linhas || []).forEach(function (linha) {
    const v = String(linha[i] || '').trim();
    if (v && !vistos[v]) {
      vistos[v] = true;
      lista.push(v);
    }
  });
  return lista;
}

/** Abas de apoio do PCA → registros da entidade "opcoes" (mesmas regras do sistema atual). Os integrantes vêm dos usuários. */
function opcoesDoPca(apoio, agora) {
  const reg = function (id, valores) { return { id: id, valores: valores, criado_em: agora, atualizado_em: agora }; };
  return [
    reg('modalidades', colunaDistinta(apoio.Modalidades, 'Nome da Modalidade')),
    reg('unidades', colunaDistinta(apoio.Unidades, 'Nome da Unidade')),
  ];
}

if (typeof module !== 'undefined') {
  module.exports = {
    prioridadeDaPortaria811: prioridadeDaPortaria811,
    secaoDaFicha: secaoDaFicha,
    numeroBR: numeroBR,
    indexarFichasPca: indexarFichasPca,
    fichasDoPca: fichasDoPca,
    opcoesDoPca: opcoesDoPca,
    fichaVazia: fichaVazia,
    reposicionarFichas: reposicionarFichas,
  };
}
