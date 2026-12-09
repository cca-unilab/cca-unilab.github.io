// Testes do Calendário de Contratações (dominio/calendario.ts).
import { describe, expect, it } from 'vitest';
import { comPreviaDaVirada, distintos, origensDaPrevia, grupoDe, montarCalendario, ordenarCalendario, passaNoFiltro, proximaOrdem } from './calendario';
import { fichaPadrao } from './fichas';
import type { Contratacao, Ficha, LinhaProducao, NumeroEtapa, Virada } from './tipos';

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
  it('andamento pela etapa (depois a UD), com a etapa da linha 1 (ou Suspensa, por último)', () => {
    const a = criar({ ud: 'AAA' });
    const b = criar({ ud: 'DSAU' });
    const s = criar({ ud: 'ABC', status: '5 - Suspenso' });
    const cal = montar([a, b, s], [naLinha(a.contratacao, 6), naLinha(a.contratacao, 2, 2)]);
    expect(cal.andamento.map((i) => i.ud)).toEqual(['DSAU', 'AAA', 'ABC']);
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

describe('prévia da virada (09/12/2026)', () => {
  const nota = (de: string, para: string, extra: Partial<Virada> = {}): Virada =>
    ({ id: de, tipo: 'demanda', ano: 2026, destino: para, decisao: 'levar', usuario: 'C', feita_em: '', detalhe: '', criado_em: 'T', atualizado_em: 'T', ...extra });
  it('antes da virada, a de 2026 anotada "Continua em…" aparece no número de 2027 como ficará (etapa, UD, fim do nível)', () => {
    const velha = criar({ status: '2 - Preparação', ud: 'ICS' });
    const previstaVelha = criar({ status: '0 - Sem processo', prioridade: 2, ordem: 5 });
    const nova = criar({ status: '0 - Sem processo', prioridade: 0, ordem: 0, ud: '' }, { ano: 2027 });
    const novaPrev = criar({ status: '0 - Sem processo', prioridade: 0, ordem: 0 }, { ano: 2027 });
    const ja2027 = criar({ status: '0 - Sem processo', prioridade: 3, ordem: 1 }, { ano: 2027 });
    const lista = [velha, previstaVelha, nova, novaPrev, ja2027];
    const c = lista.map((x) => x.contratacao);
    const f = lista.map((x) => x.ficha);
    const linhas = [naLinha(velha.contratacao, 3)];
    const viradas = [nota(velha.contratacao.id, nova.contratacao.id), nota(previstaVelha.contratacao.id, novaPrev.contratacao.id)];
    const p = comPreviaDaVirada(c, f, linhas, viradas, 2027);
    const cal = montarCalendario(c, p.fichas, p.linhas, 2027);
    expect(cal.andamento.map((i) => [i.id, i.ud, i.situacao])).toEqual([[nova.contratacao.id, 'ICS', 'Preparação']]);
    // A prevista (Alta) entra antes da que já estava (Média): fim do seu nível
    expect(cal.previstas.map((i) => [i.id, i.situacao])).toEqual([[novaPrev.contratacao.id, 'Prevista · nº 1'], [ja2027.contratacao.id, 'Prevista · nº 2']]);
    // 2026 continua igual (as antigas seguem ativas até a virada)
    expect(montarCalendario(c, p.fichas, p.linhas, 2026).andamento.map((i) => i.id)).toContain(velha.contratacao.id);
  });
  it('origensDaPrevia: destino → origem, só antes da virada (usada também na tela Demandas)', () => {
    expect([...origensDaPrevia([nota('a', 'b'), nota('c', 'd', { decisao: 'terminar' })], 2027)]).toEqual([['b', 'a']]);
    expect(origensDaPrevia([nota('a', 'b'), { ...nota('ano|2027', ''), tipo: 'ano', ano: 2027, feita_em: 'T' }], 2027).size).toBe(0);
  });
  it('depois da virada (ou sem anotação), nada muda', () => {
    const velha = criar({});
    const nova = criar({ status: '0 - Sem processo', prioridade: 0, ordem: 0 }, { ano: 2027 });
    const c = [velha.contratacao, nova.contratacao];
    const f = [velha.ficha, nova.ficha];
    const feita: Virada = { ...nota('ano|2027', ''), tipo: 'ano', ano: 2027, feita_em: 'T' };
    expect(comPreviaDaVirada(c, f, [], [nota(velha.contratacao.id, nova.contratacao.id), feita], 2027).fichas).toBe(f);
    expect(comPreviaDaVirada(c, f, [], [nota(velha.contratacao.id, nova.contratacao.id, { decisao: 'terminar' })], 2027).fichas).toBe(f);
  });
});
