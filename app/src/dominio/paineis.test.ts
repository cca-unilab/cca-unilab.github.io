import { describe, expect, it } from 'vitest';
import {
  contarPor, demandasComValores, demandasDoPainel, maioresEOutras, monitorar, ordenarVariacao, PARES, previsaoPorMes,
  resumir, resumoPar, valorPorFase, variacao, type DemandaPainel,
} from './paineis';
import type { Contratacao, Ficha } from './tipos';

const contratacao = (n: number, extra: Partial<Contratacao> = {}): Contratacao => ({
  id: `158565-${n}/2026`, pgc: `${n}/2026`, ano: 2026, objeto: `Objeto ${n}`, categoria: 'Serviços', valor_estimado: 1000,
  previsao_inicio: '2026-03-10', qtd_itens: 1, situacao_pncp: 'no_plano', pca_status: '', pca_ud: '', pca_integrante: '',
  pca_processo: '', pca_modalidade: '', pca_id: '', criado_em: '', atualizado_em: '', ...extra,
});
const ficha = (n: number, extra: Partial<Ficha> = {}): Ficha => ({
  id: `158565-${n}/2026`, ano: 2026, prioridade: 1, ordem: n, status: '0 - Sem processo', modalidade: '', integrante_titular: '',
  integrante_suplente: '', ud: 'PROADI', processo_origem: '', processo_contratacao: '', valor_pesquisa: 0, valor_homologado: 0,
  numero_dfd: '', criado_em: '', atualizado_em: '', ...extra,
});

const d = (extra: Partial<DemandaPainel>): DemandaPainel => ({
  id: 'x', pgc: '1/2026', objeto: 'O', ud: '', categoria: '', modalidade: '', fase: 0, valor_estimado: 0, valor_pesquisa: 0,
  valor_homologado: 0, previsao_inicio: null, ...extra,
});

describe('demandas do painel', () => {
  it('usa o Status da ficha e deixa de fora as da virada do ano (7 e 8) e as de outro ano', () => {
    const lista = demandasDoPainel(
      [contratacao(1), contratacao(2), contratacao(3), contratacao(4, { ano: 2025 }), contratacao(5)],
      [ficha(1, { status: '3 - Seleção de fornecedor' }), ficha(2, { status: '7 - Não continuada' }), ficha(3, { status: '8 - Levada para o ano seguinte' })],
      2026,
    );
    expect(lista.map((x) => [x.pgc, x.fase])).toEqual([['1/2026', 3], ['5/2026', 0]]);
  });
});

describe('resumo e monitoramento', () => {
  const lista = [
    d({ fase: 4, valor_estimado: 100, valor_homologado: 80 }),
    d({ fase: 4, valor_estimado: 200 }),
    d({ fase: 6, valor_estimado: 999, valor_homologado: 1 }),
    d({ fase: 0, valor_estimado: 50, previsao_inicio: '2026-01-01' }),
    d({ fase: 0, previsao_inicio: '2026-12-31' }),
    d({ fase: 1, previsao_inicio: '2026-01-01' }),
  ];

  it('executado = concluídas sobre o total sem as canceladas', () => {
    const r = resumir(lista);
    expect(r.total).toBe(6);
    expect(r.porFase[4]).toBe(2);
    expect(r.baseExecutado).toBe(5);
    expect(r.executado).toBeCloseTo(40);
  });

  it('valores sem as canceladas; vencidas = sem processo com previsão passada', () => {
    const m = monitorar(lista, '2026-12-09');
    expect(m.estimado).toBe(350);
    expect(m.comEstimado).toBe(3);
    expect(m.homologado).toBe(80);
    expect(m.estimadoHomologado).toMatchObject({ n: 1, de: 100, para: 80, delta: -20 });
    expect(m.estimadoHomologado.pct).toBeCloseTo(-20);
    expect(m.vencidas).toBe(1);
  });
});

describe('gráficos', () => {
  it('conta por campo, da maior para a menor, com "(não informado)"', () => {
    expect(contarPor([d({ ud: 'B' }), d({ ud: 'A' }), d({ ud: 'B' }), d({})], 'ud')).toEqual([
      { nome: 'B', valor: 2 }, { nome: '(não informado)', valor: 1 }, { nome: 'A', valor: 1 },
    ]);
  });

  it('junta o resto em "Outras"', () => {
    const lista = [5, 4, 3, 2, 1].map((v, i) => ({ nome: `U${i}`, valor: v }));
    expect(maioresEOutras(lista, 2).map((c) => [c.nome, c.valor])).toEqual([['U0', 5], ['U1', 4], ['Outras (3)', 6]]);
    expect(maioresEOutras(lista, 4)).toHaveLength(5); // um só no resto: mostra ele mesmo
  });

  it('previsão por mês: só as não concluídas, separando sem processo', () => {
    const r = previsaoPorMes([
      d({ fase: 0, previsao_inicio: '2026-03-01' }), d({ fase: 2, previsao_inicio: '2026-03-20' }),
      d({ fase: 4, previsao_inicio: '2026-03-01' }), d({ fase: 5, previsao_inicio: '2026-01-05' }), d({ fase: 1 }),
    ]);
    expect(r).toEqual([{ mes: '2026-01', andamento: 1, semProcesso: 0 }, { mes: '2026-03', andamento: 1, semProcesso: 1 }]);
  });

  it('valor por fase sem as canceladas', () => {
    const r = valorPorFase([d({ fase: 1, valor_estimado: 10 }), d({ fase: 1, valor_estimado: 5 }), d({ fase: 6, valor_estimado: 9 })]);
    expect(r.find((x) => x.fase === 1)).toMatchObject({ n: 2, valor: 15 });
    expect(r.some((x) => x.fase === 6)).toBe(false);
  });
});

describe('variação por demanda', () => {
  const a = d({ pgc: '1/2026', valor_estimado: 100, valor_pesquisa: 90, valor_homologado: 70 });
  const b = d({ pgc: '2/2026', valor_estimado: 100, valor_homologado: 95 });
  const c = d({ pgc: '3/2026', valor_estimado: 100 });

  it('só as que têm dois valores; variação nula quando falta um', () => {
    expect(demandasComValores([a, b, c, d({ fase: 6, valor_estimado: 1, valor_homologado: 1 })])).toEqual([a, b]);
    expect(variacao(b, PARES[0])).toBeNull();
    expect(variacao(a, PARES[2])).toBeCloseTo(-30);
    expect(resumoPar([a, b], PARES[2])).toMatchObject({ n: 2, de: 200, para: 165 });
  });

  it('ordena pela coluna, com os vazios sempre no fim', () => {
    expect(ordenarVariacao([b, a], { coluna: 'eh', crescente: true }).map((x) => x.pgc)).toEqual(['1/2026', '2/2026']);
    expect(ordenarVariacao([a, b], { coluna: 'valor_pesquisa', crescente: false }).map((x) => x.pgc)).toEqual(['1/2026', '2/2026']);
    expect(ordenarVariacao([b, a], { coluna: 'valor_pesquisa', crescente: true }).map((x) => x.pgc)).toEqual(['1/2026', '2/2026']);
  });
});
