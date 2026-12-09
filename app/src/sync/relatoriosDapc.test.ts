// Relatórios da DAPC no servidor (backend/relatorios_dapc_nucleo.js): quem congela, correção só dos textos, relatórios
// trazidos do PCA antigo (só leitura) e o HTML do PDF.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import type { DadosRelatorioDapc } from '../dominio/relatoriosDapc';
import type { RelatorioDapc } from '../dominio/tipos';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const rel = require('../../../backend/relatorios_dapc_nucleo.js');

const AGORA = '2026-12-09T15:00:00.000Z';

const dados = (): DadosRelatorioDapc => ({
  indicadoresGerais: {
    processosEmAcompanhamento: { atual: 12, anterior: 10 },
    processosConcluidosNoMes: { atual: 2, anterior: null },
    processosNovosRecebidos: { atual: 3, anterior: 1 },
    tempoMedioConcluidos: { atual: 95, anterior: 120 },
  },
  statusPorArtefato: [{ artefato: 'ETP', emElaboracao: 4, concluido: 1 }],
  pontosAtencao: [{ tipo: 'automatico', texto: 'Processo X — parado há 70 dias sem documento novo.' }],
  listaProcessos: [
    { idDemanda: 'c1', pgc: '1/2026', processoSei: '23000.001/2026-00', sinteseObjeto: 'Limpeza', objeto: 'Serviço de limpeza', unidade: 'PROGRAD', tempoProcessual: 80, sintese: 'Na pesquisa', responsavel: 'Ana' },
    { idDemanda: 'c2', pgc: '2/2026', processoSei: '', sinteseObjeto: '', objeto: '<b>Obra</b>', unidade: '', tempoProcessual: null, sintese: '', responsavel: 'Beto' },
  ],
  distribuicaoPorServidor: [{ servidor: 'Ana', emAndamento: 1, iniciados: 0, concluidos: 0 }],
});

function ambiente() {
  const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  const banco = nucleo.bancoDeTabelas(tabelas, AGORA);
  const como = (q: { coordena?: boolean; nivel?: string; areas?: string[]; nome?: string }) => ({
    banco, coordena: !!q.coordena, nivel: q.nivel ?? 'servidor', areas: q.areas ?? [], usuario: q.nome ?? 'Fulano', agora: AGORA, hoje: '2026-12-09',
  });
  const lista = (): RelatorioDapc[] => banco.listar('relatorios_dapc');
  return { como, lista };
}

const CHEFE = { nivel: 'chefe', areas: ['DAPC'], nome: 'Chefe' };
const COORD = { coordena: true, nivel: 'coordenacao', nome: 'Coord' };

describe('congelar', () => {
  it('Coordenação e Chefe da DAPC congelam; servidor da DAPC e chefe de outra área não', () => {
    const { como, lista } = ambiente();
    expect(rel.executarRelatorioDapc(como({ nivel: 'servidor', areas: ['DAPC'] }), { op: 'congelar', mes: '2026-11', dados: dados() })).toMatchObject({ ok: false, codigo: 403 });
    expect(rel.executarRelatorioDapc(como({ nivel: 'chefe', areas: ['DILIC'] }), { op: 'congelar', mes: '2026-11', dados: dados() })).toMatchObject({ ok: false, codigo: 403 });
    const r = rel.executarRelatorioDapc(como(CHEFE), { op: 'congelar', mes: '2026-11', dados: dados() });
    expect(r).toMatchObject({ ok: true, relatorio: { id: '2026-11', origem: 'sistema', congelado_por: 'Chefe', congelado_em: AGORA } });
    expect(lista()[0].dados).toEqual(dados());
    // Uma vez só por mês
    expect(rel.executarRelatorioDapc(como(COORD), { op: 'congelar', mes: '2026-11', dados: dados() })).toMatchObject({ ok: false, codigo: 409 });
  });

  it('recusa mês inválido, mês futuro e dados incompletos; limpa campos desconhecidos', () => {
    const { como, lista } = ambiente();
    expect(rel.executarRelatorioDapc(como(COORD), { op: 'congelar', mes: '2026-13', dados: dados() }).ok).toBe(false);
    expect(rel.executarRelatorioDapc(como(COORD), { op: 'congelar', mes: '2027-01', dados: dados() }).ok).toBe(false);
    expect(rel.executarRelatorioDapc(como(COORD), { op: 'congelar', mes: '2026-11', dados: { indicadoresGerais: {} } }).ok).toBe(false);
    const sujo = { ...dados(), extra: 'x', listaProcessos: [{ ...dados().listaProcessos[0], senha: '123', sintese: '  a  \n b ' }] };
    expect(rel.executarRelatorioDapc(como(COORD), { op: 'congelar', mes: '2026-11', dados: sujo }).ok).toBe(true);
    const guardado = lista()[0].dados as DadosRelatorioDapc & { extra?: string };
    expect(guardado.extra).toBeUndefined();
    expect(guardado.listaProcessos[0]).not.toHaveProperty('senha');
    expect(guardado.listaProcessos[0].sintese).toBe('a b');
  });

  it('recusa relatório grande demais para a célula da planilha', () => {
    const { como } = ambiente();
    const grande = dados();
    grande.listaProcessos = Array.from({ length: 60 }, (_, i) => ({ ...grande.listaProcessos[0], idDemanda: `c${i}`, sintese: 'x'.repeat(1000) }));
    expect(rel.executarRelatorioDapc(como(COORD), { op: 'congelar', mes: '2026-11', dados: grande })).toMatchObject({ ok: false, erro: expect.stringContaining('grande demais') });
  });
});

describe('corrigir os textos', () => {
  it('muda só sínteses e pontos; os números ficam', () => {
    const { como, lista } = ambiente();
    rel.executarRelatorioDapc(como(COORD), { op: 'congelar', mes: '2026-11', dados: dados() });
    expect(rel.executarRelatorioDapc(como(CHEFE), { op: 'corrigir', mes: '2026-11', sinteses: ['só uma'], pontos: [] })).toMatchObject({ ok: false, codigo: 409 });
    const r = rel.executarRelatorioDapc(como(CHEFE), { op: 'corrigir', mes: '2026-11', sinteses: ['Pesquisa concluída', 'Aguardando ETP'], pontos: [{ tipo: 'manual', texto: 'Novo ponto' }, { texto: '  ' }] });
    expect(r).toMatchObject({ ok: true, relatorio: { corrigido_por: 'Chefe' } });
    const d = lista()[0].dados as DadosRelatorioDapc;
    expect(d.listaProcessos.map((p) => p.sintese)).toEqual(['Pesquisa concluída', 'Aguardando ETP']);
    expect(d.pontosAtencao).toEqual([{ tipo: 'manual', texto: 'Novo ponto' }]);
    expect(d.indicadoresGerais).toEqual(dados().indicadoresGerais);
    expect(lista()[0].congelado_por).toBe('Coord');
  });
});

describe('trazidos do PCA antigo', () => {
  const aba = {
    cabecalho: ['ID', 'Mês de Referência', 'Data de Geração', 'SIAPE', 'JSON'],
    linhas: [
      ['REL-2026-09', '2026-09', '05/10/2026 10:00:00', '123', JSON.stringify(dados())],
      ['REL-2026-10', '01/10/2026', '04/11/2026 09:00:00', '123', JSON.stringify(dados())],
      ['REL-2026-11', '2026-11', '03/12/2026', '123', '{quebrado'],
    ],
  };

  it('só a Coordenação; traz os meses que faltam, sem o SIAPE; pode repetir', () => {
    const { como, lista } = ambiente();
    expect(rel.importarRelatoriosDapcDoPca(como(CHEFE), aba)).toMatchObject({ ok: false, codigo: 403 });
    rel.executarRelatorioDapc(como(COORD), { op: 'congelar', mes: '2026-10', dados: dados() });
    expect(rel.importarRelatoriosDapcDoPca(como(COORD), aba)).toEqual({ ok: true, trazidos: 1, ja: 1, falhas: 1 });
    const pca = lista().find((r) => r.id === '2026-09')!;
    expect(pca).toMatchObject({ origem: 'pca', congelado_em: '05/10/2026 10:00:00', congelado_por: 'sistema antigo (PCA)' });
    expect(JSON.stringify(pca)).not.toContain('123"');
    expect(lista().find((r) => r.id === '2026-10')!.origem).toBe('sistema');
    expect(rel.importarRelatoriosDapcDoPca(como(COORD), aba)).toEqual({ ok: true, trazidos: 0, ja: 2, falhas: 1 });
  });

  it('os do PCA são só para consulta', () => {
    const { como } = ambiente();
    rel.importarRelatoriosDapcDoPca(como(COORD), aba);
    expect(rel.executarRelatorioDapc(como(COORD), { op: 'corrigir', mes: '2026-09', sinteses: ['a', 'b'], pontos: [] }).ok).toBe(false);
  });

  it('mês em vários formatos', () => {
    expect(rel.mesDoPcaRelatorioDapc('2026-06', '')).toBe('2026-06');
    expect(rel.mesDoPcaRelatorioDapc('01/06/2026', '')).toBe('2026-06');
    expect(rel.mesDoPcaRelatorioDapc('6/2026', '')).toBe('2026-06');
    expect(rel.mesDoPcaRelatorioDapc('', 'REL-2026-07')).toBe('2026-07');
  });
});

describe('PDF', () => {
  it('HTML com as 5 partes, textos escapados e o rodapé de quem congelou', () => {
    const { como } = ambiente();
    expect(rel.relatorioDapcPdf(como({}), { mes: '2026-11' })).toMatchObject({ ok: false });
    rel.executarRelatorioDapc(como(COORD), { op: 'congelar', mes: '2026-11', dados: dados() });
    const r = rel.relatorioDapcPdf(como({}), { mes: '2026-11' });
    expect(r).toMatchObject({ ok: true, nome: 'Relatorio DAPC 2026-11.pdf' });
    for (const t of ['novembro de 2026', 'Indicadores Gerais', 'Situação por Artefato', 'Pontos de Atenção', 'Processos Acompanhados', 'Distribuição de Processos', '+20,0%', 'Congelado em 09/12/2026 por Coord']) {
      expect(r.html).toContain(t);
    }
    expect(r.html).toContain('&lt;b&gt;Obra&lt;/b&gt;');
    expect(r.html).not.toContain('<b>Obra</b>');
  });
});
