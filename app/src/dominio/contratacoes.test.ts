import { describe, expect, it } from 'vitest';
import type { Contratacao, EventoHistorico } from './tipos';
import { anoPadrao, descreverEvento, FILTRO_INICIAL, filtrarContratacoes, ordenarContratacoes, resumirPlano } from './contratacoes';

const c = (pgc: string, campos: Partial<Contratacao> = {}): Contratacao => ({
  id: '158565-' + pgc.replace(/^0/, ''),
  pgc,
  ano: Number(pgc.split('/')[1]),
  objeto: 'Objeto ' + pgc,
  categoria: 'Aquisição',
  valor_estimado: 100,
  previsao_inicio: '2026-05-29',
  qtd_itens: 1,
  situacao_pncp: 'no_plano',
  pca_status: '',
  pca_ud: '',
  pca_integrante: '',
  pca_processo: '',
  pca_modalidade: '',
  pca_id: '',
  criado_em: 'T',
  atualizado_em: 'T',
  ...campos,
});

describe('plano de contratações', () => {
  const lista = [
    c('10/2026', { categoria: 'TIC', valor_estimado: 50.25, pca_status: '1 - Em planejamento' }),
    c('02/2026', { objeto: 'Eletroeletrônicos', pca_ud: 'PROAD' }),
    c('04/2027', { categoria: 'Engenharia', valor_estimado: 1000 }),
    c('03/2026', { situacao_pncp: 'retirada' }),
  ];

  it('ordena por ano (mais recente) e número', () => {
    expect(ordenarContratacoes(lista).map((x) => x.pgc)).toEqual(['04/2027', '02/2026', '03/2026', '10/2026']);
  });

  it('ano padrão = ano atual quando existe', () => {
    expect(anoPadrao(lista, null, new Date(2026, 10, 26))).toBe(2026);
    expect(anoPadrao(lista, null, new Date(2030, 0, 1))).toBe(2027);
    expect(anoPadrao([], null, new Date())).toBeNull();
  });

  it('filtros: ano, situação, categoria, status do PCA e busca sem acento', () => {
    const f = { ...FILTRO_INICIAL, ano: 2026 };
    expect(filtrarContratacoes(lista, f).map((x) => x.pgc)).toEqual(['10/2026', '02/2026']);
    expect(filtrarContratacoes(lista, { ...f, situacao: '' })).toHaveLength(3);
    expect(filtrarContratacoes(lista, { ...f, categoria: 'TIC' }).map((x) => x.pgc)).toEqual(['10/2026']);
    expect(filtrarContratacoes(lista, { ...f, statusPca: 'sem_pca' }).map((x) => x.pgc)).toEqual(['02/2026']);
    expect(filtrarContratacoes(lista, { ...f, statusPca: '1 - Em planejamento' }).map((x) => x.pgc)).toEqual(['10/2026']);
    expect(filtrarContratacoes(lista, { ...f, busca: 'eletronicos' }).map((x) => x.pgc)).toEqual(['02/2026']);
    expect(filtrarContratacoes(lista, { ...f, busca: 'proad' }).map((x) => x.pgc)).toEqual(['02/2026']);
  });

  it('resumo: total, valor e as 4 categorias na ordem do PCA', () => {
    const r = resumirPlano(lista.slice(0, 3));
    expect(r.total).toBe(3);
    expect(r.valor).toBe(1150.25);
    expect(r.porCategoria.map((p) => [p.categoria, p.quantidade])).toEqual([
      ['Aquisição', 1],
      ['Serviços', 0],
      ['TIC', 1],
      ['Engenharia', 1],
    ]);
  });

  it('descreve eventos do histórico', () => {
    const e = (campos: Partial<EventoHistorico>): EventoHistorico => ({ id: 'e', contratacao: 'x', data: 'T', tipo: 'alterada', campo: '', de: '', para: '', criado_em: 'T', atualizado_em: 'T', ...campos });
    expect(descreverEvento(e({ tipo: 'nova' }))).toBe('Incluída no plano do PNCP');
    expect(descreverEvento(e({ campo: 'Valor estimado', de: '10', para: '15.5' }))).toMatch(/^Valor estimado: R\$\s10,00 → R\$\s15,50$/);
    expect(descreverEvento(e({ campo: 'Previsão de início', de: '2026-05-29', para: '' }))).toBe('Previsão de início: 29/05/2026 → (vazio)');
  });
});
