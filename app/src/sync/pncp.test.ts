// Testa as regras do Módulo 1 que rodam no Apps Script (backend/pncp_nucleo.js) e a proteção
// do núcleo contra gravações do app nas entidades que só o servidor alimenta.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const pncp = require('../../../backend/pncp_nucleo.js');
const nucleo = require('../../../backend/nucleo.js');

const item = (n: number, grupo: string, valor: number, extra: Record<string, unknown> = {}) => ({
  numeroItem: n,
  anoPca: Number(grupo.split('/')[1]),
  codigoUnidade: '158565',
  grupoContratacaoCodigo: grupo,
  grupoContratacaoNome: 'Objeto ' + grupo,
  categoriaItemPcaNome: 'Material',
  valorTotal: valor,
  dataDesejada: '2026-05-29',
  pdmDescricao: 'FREEZER',
  ...extra,
});

let seq = 0;
const gerarId = () => `h${++seq}`;

describe('PGC curto (compatível com o sistema PCA)', () => {
  it('remove a UASG e completa com zero', () => {
    expect(pncp.pgcCurto('158565-4/2026')).toBe('04/2026');
    expect(pncp.pgcCurto('158565-29/2026')).toBe('29/2026');
    expect(pncp.pgcCurto('158565-123/2027')).toBe('123/2027');
  });
});

describe('agrupar itens do PNCP', () => {
  it('soma valores, conta itens, usa a categoria do 1º item e ignora outra UASG e itens sem grupo', () => {
    const r = pncp.agruparItensPncp(
      [
        item(1, '158565-29/2026', 100.1),
        item(2, '158565-29/2026', 200.2, { categoriaItemPcaNome: 'Serviço' }),
        item(3, '158565-30/2026', 50, { categoriaItemPcaNome: 'Soluções de TIC' }),
        item(4, '', 999),
        item(5, '158634-1/2026', 999, { codigoUnidade: '158634' }),
      ],
      '158565',
    );
    expect(Object.keys(r.contratacoes)).toEqual(['158565-29/2026', '158565-30/2026']);
    expect(r.contratacoes['158565-29/2026']).toMatchObject({ pgc: '29/2026', ano: 2026, categoria: 'Aquisição', valor_estimado: 300.3, qtd_itens: 2 });
    expect(r.contratacoes['158565-30/2026'].categoria).toBe('TIC');
    expect(r.itens.map((i: { id: string }) => i.id)).toEqual(['2026-1', '2026-2', '2026-3']);
  });
});

describe('ponte com o PCA atual', () => {
  it('localiza as colunas pelo nome e liga pelo PGC', () => {
    const mapa = pncp.indexarPca([
      { cabecalho: ['Objeto', 'PGC', 'Status', 'ID', 'UD Centralizadora'], linhas: [['x', '29/2026', '1 - Em planejamento', 'uuid-1', 'PROAD']] },
      { cabecalho: ['PGC', 'Status'], linhas: [['30/2026', '4 - Concluído'], ['29/2026', 'duplicado']] },
    ]);
    expect(mapa['29/2026']).toMatchObject({ pca_status: '1 - Em planejamento', pca_id: 'uuid-1', pca_ud: 'PROAD', pca_modalidade: '' });
    expect(mapa['30/2026'].pca_status).toBe('4 - Concluído');
  });
});

describe('mesclar com a planilha', () => {
  const novo = (itens: object[], pca: object | null = null, anos = [2026]) => {
    const g = pncp.agruparItensPncp(itens, '158565');
    return { anos, contratacoes: g.contratacoes, itens: g.itens, pca };
  };

  it('primeira carga: tudo novo, com histórico "nova"', () => {
    const m = pncp.mesclarPncp({ contratacoes: [], itens: [] }, novo([item(1, '158565-29/2026', 10)]), 'T1', gerarId);
    expect(m.contratacoes).toHaveLength(1);
    expect(m.contratacoes[0]).toMatchObject({ id: '158565-29/2026', situacao_pncp: 'no_plano', criado_em: 'T1', atualizado_em: 'T1', pca_status: '' });
    expect(m.itens).toHaveLength(1);
    expect(m.historico.map((h: { tipo: string }) => h.tipo)).toEqual(['nova']);
    expect(pncp.descreverResumo(m.resumo, true)).toBe('Carga inicial: 1 contratações');
  });

  it('sem mudança no PNCP: não grava nada', () => {
    const n = novo([item(1, '158565-29/2026', 10)]);
    const m1 = pncp.mesclarPncp({ contratacoes: [], itens: [] }, n, 'T1', gerarId);
    const m2 = pncp.mesclarPncp(m1, n, 'T2', gerarId);
    expect(m2.contratacoes).toEqual([]);
    expect(m2.itens).toEqual([]);
    expect(m2.historico).toEqual([]);
    expect(pncp.descreverResumo(m2.resumo, false)).toBe('Nenhuma mudança');
  });

  it('valor alterado, contratação retirada e de volta; nada é apagado', () => {
    const m1 = pncp.mesclarPncp({ contratacoes: [], itens: [] }, novo([item(1, '158565-29/2026', 10), item(2, '158565-30/2026', 5)]), 'T1', gerarId);
    const m2 = pncp.mesclarPncp(m1, novo([item(1, '158565-29/2026', 15)]), 'T2', gerarId);
    expect(m2.historico.map((h: { tipo: string; campo: string; de: string; para: string }) => [h.tipo, h.campo, h.de, h.para])).toEqual([
      ['alterada', 'Valor estimado', '10', '15'],
      ['retirada', '', '', ''],
    ]);
    const retirada = m2.contratacoes.find((c: { id: string }) => c.id === '158565-30/2026');
    expect(retirada.situacao_pncp).toBe('retirada');
    expect(m2.itens.find((i: { id: string }) => i.id === '2026-2').situacao).toBe('retirado');
    expect(pncp.descreverResumo(m2.resumo, false)).toBe('1 alterada · 1 retirada');

    const atual = { contratacoes: [m2.contratacoes[0], retirada], itens: m2.itens };
    const m3 = pncp.mesclarPncp(atual, novo([item(1, '158565-29/2026', 15), item(2, '158565-30/2026', 5)]), 'T3', gerarId);
    expect(m3.historico.map((h: { tipo: string }) => h.tipo)).toEqual(['voltou']);
  });

  it('ano não consultado (ex.: PNCP fora do ar) não marca nada como retirado', () => {
    const m1 = pncp.mesclarPncp({ contratacoes: [], itens: [] }, novo([item(1, '158565-29/2026', 10)]), 'T1', gerarId);
    const m2 = pncp.mesclarPncp(m1, novo([item(1, '158565-4/2027', 10)], null, [2027]), 'T2', gerarId);
    expect(m2.contratacoes.map((c: { id: string }) => c.id)).toEqual(['158565-4/2027']);
    expect(m2.resumo.retiradas).toBe(0);
  });

  it('ponte do PCA: preenche os campos e registra mudança de status (não a primeira leitura)', () => {
    const itens = [item(1, '158565-29/2026', 10)];
    const m1 = pncp.mesclarPncp({ contratacoes: [], itens: [] }, novo(itens, { '29/2026': { pca_status: '1 - Em planejamento', pca_id: 'u1' } }), 'T1', gerarId);
    expect(m1.contratacoes[0]).toMatchObject({ pca_status: '1 - Em planejamento', pca_id: 'u1', pca_ud: '' });
    expect(m1.historico.map((h: { tipo: string }) => h.tipo)).toEqual(['nova']);

    const m2 = pncp.mesclarPncp(m1, novo(itens, { '29/2026': { pca_status: '2 - Preparação', pca_id: 'u1' } }), 'T2', gerarId);
    expect(m2.historico.map((h: { campo: string; para: string }) => [h.campo, h.para])).toEqual([['Status no PCA', '2 - Preparação']]);
    expect(pncp.descreverResumo(m2.resumo, false)).toBe('1 mudança de status no PCA');

    // Ponte indisponível (null): mantém o que havia
    const m3 = pncp.mesclarPncp({ contratacoes: m2.contratacoes, itens: m1.itens }, novo(itens, null), 'T3', gerarId);
    expect(m3.contratacoes).toEqual([]);
  });

  it('valores lidos da planilha (texto/número) não geram mudança falsa', () => {
    const n = novo([item(1, '158565-29/2026', 10.5)]);
    const m1 = pncp.mesclarPncp({ contratacoes: [], itens: [] }, n, 'T1', gerarId);
    // ida e volta pela planilha, como no Apps Script
    const ida = (ent: string, regs: object[]) => regs.map((r) => nucleo.linhaParaRegistro(ent, nucleo.registroParaLinha(ent, r, 'T1')));
    const m2 = pncp.mesclarPncp({ contratacoes: ida('contratacoes', m1.contratacoes), itens: ida('pncp_itens', m1.itens) }, n, 'T2', gerarId);
    expect(m2.contratacoes).toEqual([]);
    expect(m2.itens).toEqual([]);
  });
});

describe('núcleo: entidades do PNCP são só do servidor', () => {
  it('recusa gravação vinda do app', () => {
    const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
    const r = nucleo.processar(
      tabelas,
      { acao: 'sincronizar', operacoes: [{ id: 'op1', entidade: 'contratacoes', registro_id: 'x', operacao: 'alterar', payload: { id: 'x', atualizado_em: 'T' } }] },
      'T',
    );
    expect(r.resultados[0].ok).toBe(false);
    expect(tabelas.contratacoes.linhas()).toHaveLength(0);
  });
});
