// Várias demandas no mesmo PGC (09/12/2026): backend/partes_nucleo.js e o que muda na ponte com o PCA antigo.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { pgcDoCodigo } from '../dominio/virada';
import type { Contratacao } from '../dominio/tipos';

const require = createRequire(import.meta.url);
const pncp = require('../../../backend/pncp_nucleo.js');
const partes = require('../../../backend/partes_nucleo.js');
const fichasNucleo = require('../../../backend/fichas_nucleo.js');
const pcaNucleo = require('../../../backend/pca_nucleo.js');
const viradaNucleo = require('../../../backend/virada_nucleo.js');

let seq = 0;
const gerarId = () => `h${++seq}`;
const item = (n: number, valor: number) => ({
  numeroItem: n, anoPca: 2026, codigoUnidade: '158565', grupoContratacaoCodigo: '158565-52/2026', grupoContratacaoNome: 'Equipar laboratório anatomia',
  categoriaItemPcaNome: 'Material', valorTotal: valor, dataDesejada: '2026-05-29', pdmDescricao: 'MODELO',
});

/** A planilha do PCA antigo com a 52/2026 em três linhas (como na vida real). */
const CAB = ['PGC', 'UD Centralizadora', 'Objeto', 'Categoria', 'Valor estimado', 'Valor de pesquisa', 'Status', 'Portaria 811', 'Processo de Contratação', 'Modalidade', 'Integrante administrativo do planejamento', 'ID'];
const ABA = {
  cabecalho: CAB,
  linhas: [
    ['52/2026', 'ICS', 'Equipar Laboratório de Anatomia', 'Aquisição', '5.443.906,69', '', '3 - Seleção de fornecedor', 'Acadêmico/Expansão (3)', '23282.010924/2025-67', 'Pregão (SRP)', 'Lanna', 'u-equipar'],
    ['52/2026', 'ICS', 'Cadáver sintético', 'Aquisição', '749.980,00', '551.565,00', '5 - Suspenso', 'Acadêmico/Expansão (3)', '23282.005918/2026-79', 'Inexigibilidade', 'Lanna', 'u-cadaver'],
    ['52/2026', 'ICS', 'Mesa de Anatomia 3D', 'Aquisição', '2.148.881,00', '1.431.645,00', '5 - Suspenso', 'Acadêmico/Expansão (3)', '23282.005669/2026-11', 'PE - Pregão Eletrônico', 'Lanna', 'u-mesa'],
    ['29/2026', 'PROADI', 'Eletro', 'Aquisição', '10,00', '', '1 - Em planejamento', '', '', '', '', 'u-29'],
  ],
};

function sincronizar(atual: { contratacoes: Contratacao[]; itens: object[] }) {
  const g = pncp.agruparItensPncp([item(313, 3295025.69), item(314, 2148881)], '158565');
  const m = pncp.mesclarPncp(atual, { anos: [2026], contratacoes: g.contratacoes, itens: g.itens, pca: pncp.indexarPca([ABA]) }, 'T' + ++seq, gerarId);
  // Junta o que mudou com o que já havia (como gravarRegistros)
  const porId = new Map(atual.contratacoes.map((c) => [c.id, c]));
  m.contratacoes.forEach((c: Contratacao) => porId.set(c.id, c));
  return { contratacoes: [...porId.values()], itens: m.itens, m };
}

describe('várias demandas no mesmo PGC', () => {
  it('a sincronização cria as partes que o PCA antigo tem, e o valor delas sai da original (a soma = PNCP)', () => {
    const { contratacoes, m } = sincronizar({ contratacoes: [], itens: [] });
    expect(contratacoes).toHaveLength(3);
    const [orig, p2, p3] = contratacoes;
    expect(orig).toMatchObject({ id: '158565-52/2026', pca_id: 'u-equipar', pca_status: '3 - Seleção de fornecedor', valor_estimado: 2545045.69 });
    expect(p2).toMatchObject({ id: '158565-52/2026~2', pgc: '52/2026', parte_de: '158565-52/2026', objeto: 'Cadáver sintético', valor_estimado: 749980, pca_id: 'u-cadaver', pca_processo: '23282.005918/2026-79' });
    expect(p3).toMatchObject({ id: '158565-52/2026~3', objeto: 'Mesa de Anatomia 3D', valor_estimado: 2148881, pca_id: 'u-mesa' });
    expect(contratacoes.reduce((s, c) => s + c.valor_estimado, 0)).toBeCloseTo(5443906.69, 2);
    expect(m.historico.filter((h: { tipo: string }) => h.tipo === 'nova')).toHaveLength(3);
  });

  it('a sincronização seguinte não muda nada (não duplica as partes nem desconta de novo)', () => {
    const primeira = sincronizar({ contratacoes: [], itens: [] });
    const { m } = sincronizar(primeira);
    expect(m.contratacoes).toHaveLength(0);
    expect(m.historico).toHaveLength(0);
  });

  it('o "Atualizar pelo PCA" e a cópia inicial leem a linha de cada parte (pela ID)', () => {
    const { contratacoes } = sincronizar({ contratacoes: [], itens: [] });
    const mapa = fichasNucleo.indexarFichasPca([ABA]);
    const fichas = fichasNucleo.fichasDoPca(contratacoes, mapa, 'T');
    const f = (id: string) => fichas.find((x: { id: string }) => x.id === id);
    expect(f('158565-52/2026').processo_contratacao).toBe('23282.010924/2025-67');
    expect(f('158565-52/2026~2')).toMatchObject({ processo_contratacao: '23282.005918/2026-79', status: '5 - Suspenso', modalidade: 'Inexigibilidade', valor_pesquisa: 551565 });
    const regras = { ETAPAS_LINHA: {}, fichaVazia: fichasNucleo.fichaVazia };
    const r = pcaNucleo.compararComPca(mapa, { contratacoes, fichas: [], linhas: [], pca_mantidos: [] }, { agora: 'T' }, regras);
    const daParte = r.fichas.find((x: { id: string }) => x.id === '158565-52/2026~3');
    expect(daParte.processo_contratacao).toBe('23282.005669/2026-11');
  });

  it('quando as partes do PCA antigo passam do valor do PNCP, a original fica em R$ 0 (nunca negativa) e não muda mais', () => {
    const r = partes.partesDoPca(
      [{ id: 'o', pgc: '12/2026', ano: 2026, valor_estimado: 50000, pca_id: 'a', situacao_pncp: 'no_plano' }],
      { 'linhas:12/2026': [{ pca_id: 'a' }, { pca_id: 'b', objeto: 'Baterias', valor_estimado: 60000 }] },
      'T',
    );
    expect(r.originais[0].valor_estimado).toBe(0);
    const g = pncp.agruparItensPncp([item(1, 50000)], '158565');
    const atual = { contratacoes: [{ ...g.contratacoes['158565-52/2026'], id: '158565-52/2026', situacao_pncp: 'no_plano', valor_estimado: 0, pca_id: '' }, { id: '158565-52/2026~2', pgc: '52/2026', ano: 2026, parte_de: '158565-52/2026', valor_estimado: 60000, situacao_pncp: 'no_plano', pca_id: '' }], itens: [] };
    const m = pncp.mesclarPncp(atual, { anos: [2026], contratacoes: g.contratacoes, itens: [], pca: null }, 'T', gerarId);
    expect(m.historico.filter((h: { campo: string }) => h.campo === 'Valor estimado')).toHaveLength(0);
  });

  it('dividir e alterar (só a Coordenação): o valor sai da original e a diferença volta', () => {
    const { contratacoes } = sincronizar({ contratacoes: [], itens: [] });
    const ctx = { coordena: true, usuario: 'Coord', agora: 'T9' };
    expect(partes.dividirDemanda(contratacoes, { ...ctx, coordena: false }, {}).codigo).toBe(403);
    expect(partes.dividirDemanda(contratacoes, ctx, { contratacao: '158565-52/2026', objeto: 'X', categoria: 'Aquisição', valor_estimado: 9e9 }).ok).toBe(false);
    const r = partes.dividirDemanda(contratacoes, ctx, { contratacao: '158565-52/2026~2', objeto: ' Bancada ', categoria: 'Aquisição', valor_estimado: 45045.69 });
    expect(r.ok).toBe(true);
    const [nova, original] = r.gravar;
    expect(nova).toMatchObject({ id: '158565-52/2026~4', pgc: '52/2026', parte_de: '158565-52/2026', objeto: 'Bancada', valor_estimado: 45045.69, pca_id: '' });
    expect(original).toMatchObject({ id: '158565-52/2026', valor_estimado: 2500000 });

    const depois = contratacoes.map((c) => (c.id === original.id ? original : c)).concat([nova]);
    const e = partes.editarParte(depois, ctx, { id: nova.id, objeto: 'Bancada', categoria: 'Aquisição', valor_estimado: 1000 });
    expect(e.gravar[0].valor_estimado).toBe(1000);
    expect(e.gravar[1].valor_estimado).toBeCloseTo(2544045.69, 2);
    expect(partes.editarParte(depois, ctx, { id: '158565-52/2026', objeto: 'x', categoria: 'Aquisição', valor_estimado: 1 }).ok).toBe(false);
  });

  it('o número que aparece é o PGC (no app e no servidor)', () => {
    expect(pgcDoCodigo('158565-52/2026~2')).toBe('52/2026');
    expect(viradaNucleo.problemaCongelada({ listar: () => [] }, { acao: 'x' })).toBe(''); // o núcleo da virada carrega com o pgcDoCodigo novo
  });
});
