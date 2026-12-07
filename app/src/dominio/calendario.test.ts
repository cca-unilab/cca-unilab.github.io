// Testes do Calendário de Contratações (dominio/calendario.ts).
import { describe, expect, it } from 'vitest';
import { distintos, grupoDe, montarCalendario, ordenarCalendario, passaNoFiltro, proximaOrdem } from './calendario';
import { fichaPadrao } from './fichas';
import type { Contratacao, Ficha, LinhaProducao, NumeroEtapa } from './tipos';

let n = 0;
const criar = (f: Partial<Ficha> = {}, c: Partial<Contratacao> = {}) => {
  const contratacao = { id: `c${++n}`, pgc: `${n}/2026`, ano: 2026, objeto: `Objeto ${n}`, categoria: 'Serviços', situacao_pncp: 'no_plano', ...c } as Contratacao;
  const ficha: Ficha = { ...fichaPadrao(contratacao), prioridade: 3, ordem: 1, status: '1 - Em planejamento', ud: 'PROADI', ...f };
  return { contratacao, ficha };
};
const naLinha = (c: Contratacao, etapa: number, linha = 1): LinhaProducao =>
  ({ id: `${c.id}#${linha}`, contratacao: c.id, ano: 2026, linha, caminho: 'licitacao', etapa: etapa as NumeroEtapa, desde: '2026-11-01', itens: {}, aguardando_limite: false, criado_em: 'T', atualizado_em: 'T' });
const montar = (lista: ReturnType<typeof criar>[], linhas: LinhaProducao[] = [], ano = 2026) =>
  montarCalendario(lista.map((x) => x.contratacao), lista.map((x) => x.ficha), linhas, ano);

describe('grupos', () => {
  it('Status 1, 2, 3 e 5 em andamento; 4 concluídas; 0 com ordem previstas', () => {
    expect(grupoDe(criar({ status: '2 - Preparação' }).ficha)).toBe('andamento');
    expect(grupoDe(criar({ status: '5 - Suspenso' }).ficha)).toBe('andamento');
    expect(grupoDe(criar({ status: '4 - Concluído' }).ficha)).toBe('concluidas');
    expect(grupoDe(criar({ status: '0 - Sem processo', ordem: 2 }).ficha)).toBe('previstas');
  });
  it('ficam de fora: canceladas, virada do ano e previstas sem ordem', () => {
    expect(grupoDe(criar({ status: '6 - Cancelado' }).ficha)).toBeNull();
    expect(grupoDe(criar({ status: '7 - Não continuada' }).ficha)).toBeNull();
    expect(grupoDe(criar({ status: '8 - Levada' }).ficha)).toBeNull();
    expect(grupoDe(criar({ status: '0 - Sem processo', prioridade: 0, ordem: 0 }).ficha)).toBeNull();
    expect(grupoDe(criar({ status: '0 - Sem processo', ordem: 0 }).ficha)).toBeNull();
  });
});

describe('montarCalendario', () => {
  it('previstas na ordem de processamento, com o número', () => {
    const a = criar({ status: '0 - Sem processo', ordem: 3 });
    const b = criar({ status: '0 - Sem processo', ordem: 1 });
    const cal = montar([a, b]);
    expect(cal.previstas.map((i) => i.id)).toEqual([b.contratacao.id, a.contratacao.id]);
    expect(cal.previstas[0].situacao).toBe('Prevista · nº 1');
  });
  it('andamento pela UD, com a etapa da linha 1 (ou Suspensa)', () => {
    const a = criar({ ud: 'SETI' });
    const b = criar({ ud: 'DSAU' });
    const s = criar({ ud: 'ZZZ', status: '5 - Suspenso' });
    const cal = montar([a, b, s], [naLinha(a.contratacao, 6), naLinha(a.contratacao, 2, 2)]);
    expect(cal.andamento.map((i) => i.ud)).toEqual(['DSAU', 'SETI', 'ZZZ']);
    expect(cal.andamento[0].situacao).toBe('Em andamento');
    expect(cal.andamento[1].situacao).toBe('Seleção do fornecedor');
    expect(cal.andamento[2].situacao).toBe('Suspensa');
  });
  it('só o ano pedido', () => {
    const a = criar({}, { ano: 2025 });
    expect(montar([a]).andamento).toEqual([]);
  });
});

describe('filtros', () => {
  it('busca por número ou objeto, UD e categoria', () => {
    const a = criar({ ud: 'SETI' }, { objeto: 'Café e açúcar', categoria: 'Aquisição' });
    const b = criar({ ud: 'DSAU' });
    const cal = montar([a, b]);
    const [ia] = cal.andamento.filter((i) => i.id === a.contratacao.id);
    expect(passaNoFiltro(ia, { busca: 'acucar', ud: '', categoria: '' })).toBe(true);
    expect(passaNoFiltro(ia, { busca: '', ud: 'DSAU', categoria: '' })).toBe(false);
    expect(passaNoFiltro(ia, { busca: '', ud: '', categoria: 'Aquisição' })).toBe(true);
    expect(distintos(cal, 'ud')).toEqual(['DSAU', 'SETI']);
  });
});

describe('ordenar pelo título da coluna', () => {
  it('1º clique crescente, 2º decrescente, 3º volta à ordem de sempre', () => {
    const a = proximaOrdem(null, 'ud');
    expect(a).toEqual({ coluna: 'ud', crescente: true });
    const b = proximaOrdem(a, 'ud');
    expect(b).toEqual({ coluna: 'ud', crescente: false });
    expect(proximaOrdem(b, 'ud')).toBeNull();
    expect(proximaOrdem(b, 'objeto')).toEqual({ coluna: 'objeto', crescente: true });
  });
  it('PGC pelo número, texto em ordem alfabética, Etapa pela sequência da linha', () => {
    const x = criar({ ud: 'SETI' }, { pgc: '12/2026', objeto: 'café' });
    const y = criar({ ud: 'DSAU' }, { pgc: '2/2026', objeto: 'Água' });
    const z = criar({ ud: '' , status: '5 - Suspenso' }, { pgc: '7/2026', objeto: 'Bola' });
    const cal = montar([x, y, z], [naLinha(x.contratacao, 6), naLinha(y.contratacao, 2)]);
    const pgcs = (o: Parameters<typeof ordenarCalendario>[1]) => ordenarCalendario(cal.andamento, o).map((i) => i.pgc);
    expect(pgcs({ coluna: 'pgc', crescente: true })).toEqual(['2/2026', '7/2026', '12/2026']);
    expect(pgcs({ coluna: 'pgc', crescente: false })).toEqual(['12/2026', '7/2026', '2/2026']);
    expect(pgcs({ coluna: 'objeto', crescente: true })).toEqual(['2/2026', '7/2026', '12/2026']);
    expect(pgcs({ coluna: 'ud', crescente: true })).toEqual(['2/2026', '12/2026', '7/2026']); // sem UD por último
    expect(pgcs({ coluna: 'ud', crescente: false })).toEqual(['12/2026', '2/2026', '7/2026']); // sem UD por último também
    expect(pgcs({ coluna: 'situacao', crescente: true })).toEqual(['2/2026', '12/2026', '7/2026']); // Planejamento, Seleção, Suspensa
    expect(ordenarCalendario(cal.andamento, null)).toBe(cal.andamento);
  });
});
