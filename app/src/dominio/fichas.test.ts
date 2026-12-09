import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import type { Contratacao, Ficha, Prioridade } from './tipos';
import { classificar, demandasDoAno, fichaPadrao, mostraIniciarAbertura, moverPara, processoSeiValido, reposicionar, secaoDe, separarEmSecoes, usaClassificacao, type Demanda } from './fichas';

const require = createRequire(import.meta.url);
const copia = require('../../../backend/fichas_nucleo.js');

const contratacao = (n: number, ano = 2026, campos: Partial<Contratacao> = {}): Contratacao => ({
  id: `158565-${n}/${ano}`,
  pgc: `${String(n).padStart(2, '0')}/${ano}`,
  ano,
  objeto: `Objeto ${n}`,
  categoria: 'Aquisição',
  valor_estimado: 1,
  previsao_inicio: null,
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

/** Demandas a partir de [número, prioridade, ordem, status?]. */
function montar(lista: [number, Prioridade, number, string?][]): Demanda[] {
  return lista.map(([n, prioridade, ordem, status]) => {
    const c = contratacao(n);
    return { contratacao: c, ficha: { ...fichaPadrao(c), prioridade, ordem, status: status ?? '0 - Sem processo', criado_em: 'T' } };
  });
}

/** Aplica as alterações e devolve "número:prioridade:ordem" na ordem de processamento. */
function estado(demandas: Demanda[], alteradas: Ficha[]): string[] {
  const por = new Map(alteradas.map((f) => [f.id, f]));
  return demandas
    .map((d) => por.get(d.ficha.id) ?? d.ficha)
    .filter((f) => f.prioridade)
    .sort((a, b) => a.ordem - b.ordem)
    .map((f) => `${f.id.split('-')[1].split('/')[0]}:${f.prioridade}:${f.ordem}`);
}

describe('seções', () => {
  it('status 4/5/6 mandam; sem prioridade = não classificada; 0 = não iniciada; 1-3 = em andamento', () => {
    const f = (prioridade: Prioridade, status: string) => ({ ...fichaPadrao(contratacao(1)), prioridade, status });
    expect(secaoDe(f(0, '0 - Sem processo'))).toBe('nao_classificadas');
    expect(secaoDe(f(0, '2 - Preparação'))).toBe('nao_classificadas');
    expect(secaoDe(f(2, '0 - Sem processo'))).toBe('nao_iniciadas');
    expect(secaoDe(f(2, '3 - Seleção de fornecedor'))).toBe('em_andamento');
    expect(secaoDe(f(0, '5 - Suspenso'))).toBe('suspensas');
    expect(secaoDe(f(1, '4 - Concluído'))).toBe('concluidas');
    expect(secaoDe(f(1, '6 - Cancelado'))).toBe('canceladas');
  });

  it('prioridade e ordem só nas não classificadas, não iniciadas e em andamento (09/12/2026)', () => {
    const f = (prioridade: Prioridade, status: string) => ({ ...fichaPadrao(contratacao(1)), prioridade, status });
    expect(usaClassificacao(f(0, '0 - Sem processo'))).toBe(true);
    expect(usaClassificacao(f(2, '0 - Sem processo'))).toBe(true);
    expect(usaClassificacao(f(2, '3 - Seleção de fornecedor'))).toBe(true);
    expect(usaClassificacao(f(2, '5 - Suspenso'))).toBe(false);
    expect(usaClassificacao(f(1, '4 - Concluído'))).toBe(false);
    expect(usaClassificacao(f(1, '6 - Cancelado'))).toBe(false);
  });

  it('separa e ordena pela ordem de processamento; toda seção existe, mesmo vazia', () => {
    const s = separarEmSecoes(montar([[10, 2, 2], [11, 1, 1], [12, 0, 0], [13, 3, 3, '1 - Em planejamento']]));
    expect(s.nao_iniciadas.map((d) => d.contratacao.pgc)).toEqual(['11/2026', '10/2026']);
    expect(s.nao_classificadas).toHaveLength(1);
    expect(s.em_andamento).toHaveLength(1);
    expect(s.canceladas).toEqual([]);
  });

  it('ano separado; retirada do PNCP só aparece se já estava classificada', () => {
    const cs = [contratacao(1), contratacao(2, 2027), contratacao(3, 2026, { situacao_pncp: 'retirada' })];
    expect(demandasDoAno(cs, [], 2026).map((d) => d.contratacao.id)).toEqual(['158565-1/2026']);
    const fichaRetirada = { ...fichaPadrao(cs[2]), prioridade: 2 as Prioridade, ordem: 1 };
    expect(demandasDoAno(cs, [fichaRetirada], 2026)).toHaveLength(2);
  });
});

describe('classificar', () => {
  const base = () => montar([[1, 1, 1], [2, 2, 2], [3, 2, 3], [4, 3, 4], [5, 0, 0]]);

  it('nova "Alta" vira a última das Altas e as seguintes andam uma posição', () => {
    const d = base();
    const alt = classificar(d, '158565-5/2026', 2);
    expect(estado(d, alt)).toEqual(['1:1:1', '2:2:2', '3:2:3', '5:2:4', '4:3:5']);
    expect(alt.map((f) => f.id).sort()).toEqual(['158565-4/2026', '158565-5/2026']); // só o que mudou
  });

  it('mudar de nível leva para o fim do novo nível e fecha o buraco', () => {
    const d = base();
    expect(estado(d, classificar(d, '158565-1/2026', 3))).toEqual(['2:2:1', '3:2:2', '4:3:3', '1:3:4']);
  });

  it('tirar a classificação: sai da sequência', () => {
    const d = base();
    const alt = classificar(d, '158565-2/2026', 0);
    expect(estado(d, alt)).toEqual(['1:1:1', '3:2:2', '4:3:3']);
    expect(alt.find((f) => f.id === '158565-2/2026')).toMatchObject({ prioridade: 0, ordem: 0 });
  });

  it('mesma prioridade: nada muda', () => {
    expect(classificar(base(), '158565-2/2026', 2)).toEqual([]);
  });
});

describe('mudar a ordem', () => {
  const base = () => montar([[1, 1, 1], [2, 2, 2], [3, 2, 3], [4, 4, 4], [5, 5, 5]]);

  it('dentro do mesmo nível: só troca as posições', () => {
    const d = base();
    const m = moverPara(d, '158565-3/2026', 2);
    expect(m.prioridadeNova).toBeNull();
    expect(estado(d, m.alteradas)).toEqual(['1:1:1', '3:2:2', '2:2:3', '4:4:4', '5:5:5']);
  });

  it('uma Baixa levada para o meio das Altas vira Alta (o app avisa antes)', () => {
    const d = base();
    const m = moverPara(d, '158565-4/2026', 3);
    expect(m.prioridadeNova).toBe(2);
    expect(estado(d, m.alteradas)).toEqual(['1:1:1', '2:2:2', '4:2:3', '3:2:4', '5:5:5']);
  });

  it('uma Altíssima levada para o fim vira Baixíssima', () => {
    const d = base();
    const m = moverPara(d, '158565-1/2026', 99);
    expect(m.prioridadeNova).toBe(5);
    expect(estado(d, m.alteradas)).toEqual(['2:2:1', '3:2:2', '4:4:3', '5:5:4', '1:5:5']);
  });

  it('na fronteira entre dois níveis, mantém a própria prioridade se couber', () => {
    const d = base();
    const m = moverPara(d, '158565-5/2026', 4); // Baixíssima posta antes da única Baixa vira Baixa
    expect(m.prioridadeNova).toBe(4);
  });

  it('não classificada não se move', () => {
    const d = montar([[1, 0, 0]]);
    expect(moverPara(d, '158565-1/2026', 1).alteradas).toEqual([]);
  });
});

describe('numeração por seção', () => {
  const ANDAMENTO = '1 - Em planejamento';
  // Não iniciadas: 1, 2, 3 · Em andamento: 1, 2 (cada seção com a sua sequência)
  const base = () =>
    montar([
      [1, 1, 1],
      [2, 2, 2],
      [3, 3, 3],
      [4, 1, 1, ANDAMENTO],
      [5, 3, 2, ANDAMENTO],
    ]);
  const daSecao = (d: Demanda[], alt: Ficha[], status: string) =>
    estado(
      d.filter((x) => x.ficha.status.startsWith(status)),
      alt,
    );

  it('mover dentro da seção não mexe na outra', () => {
    const d = base();
    const m = moverPara(d, '158565-3/2026', 2);
    expect(daSecao(d, m.alteradas, '0')).toEqual(['1:1:1', '3:2:2', '2:2:3']);
    expect(m.alteradas.map((f) => f.id)).not.toContain('158565-4/2026');
  });

  it('mudar o status leva para o fim do nível na seção nova e fecha o buraco na antiga', () => {
    const d = base();
    const alt = reposicionar(d, '158565-2/2026', { status: ANDAMENTO });
    const nova = alt.find((f) => f.id === '158565-2/2026');
    expect(nova).toMatchObject({ status: ANDAMENTO, ordem: 2 }); // depois da Altíssima (4), antes da Média (5)
    expect(alt.find((f) => f.id === '158565-5/2026')?.ordem).toBe(3);
    expect(alt.find((f) => f.id === '158565-3/2026')?.ordem).toBe(2); // fechou o buraco em Não iniciadas
  });

  it('concluir: vai para Concluídas com número próprio', () => {
    const d = base();
    const alt = reposicionar(d, '158565-4/2026', { status: '4 - Concluído' });
    expect(alt.find((f) => f.id === '158565-4/2026')).toMatchObject({ ordem: 1 });
    expect(alt.find((f) => f.id === '158565-5/2026')?.ordem).toBe(1);
  });

  it('tirar a classificação: vai para Não classificadas, sem ordem', () => {
    const d = base();
    const alt = reposicionar(d, '158565-1/2026', { prioridade: 0 });
    expect(alt.find((f) => f.id === '158565-1/2026')).toMatchObject({ prioridade: 0, ordem: 0 });
    expect(secaoDe(alt.find((f) => f.id === '158565-1/2026')!)).toBe('nao_classificadas');
  });

  it('mudar outro campo (ex.: modalidade) não mexe na ordem', () => {
    const d = base();
    expect(reposicionar(d, '158565-2/2026', { modalidade: 'Pregão (SRP)' })).toEqual([{ ...d[1].ficha, modalidade: 'Pregão (SRP)' }]);
    expect(reposicionar(d, '158565-2/2026', {})).toEqual([]);
  });
});

describe('cópia do PCA (backend/fichas_nucleo.js)', () => {
  it('Portaria 811: pesos 5, 3 e 1 → Altíssima, Média e Baixíssima', () => {
    expect(copia.prioridadeDaPortaria811('TED/Serviços Contínuos (5)')).toBe(1);
    expect(copia.prioridadeDaPortaria811('Acadêmico/Expansão (3)')).toBe(3);
    expect(copia.prioridadeDaPortaria811('Demais demandas (1)')).toBe(5);
    expect(copia.prioridadeDaPortaria811('')).toBe(0);
  });

  it('valores no formato brasileiro', () => {
    expect(copia.numeroBR('1.234,56')).toBe(1234.56);
    expect(copia.numeroBR('R$ 10,00')).toBe(10);
    expect(copia.numeroBR('')).toBe(0);
  });

  it('gera uma ficha por contratação, numerada por seção (prioridade, GUT e número); integrante vira titular e suplente vem da coluna Suplente', () => {
    const mapa = copia.indexarFichasPca([
      {
        cabecalho: ['PGC', 'Status', 'Portaria 811', 'GUT (Grau de Prioridade)', 'Integrante administrativo do planejamento', 'Valor de pesquisa', 'Suplente'],
        linhas: [
          ['01/2026', '1 - Em planejamento', 'Demais demandas (1)', '10', 'Lanna', '1.000,00'],
          ['02/2026', '0 - Sem processo', 'TED/Serviços Contínuos (5)', '20', '', ''],
          ['03/2026', '2 - Preparação', 'TED/Serviços Contínuos (5)', '90', 'Iristenio', '', 'Lanna'],
        ],
      },
    ]);
    const fichas = copia.fichasDoPca([contratacao(1), contratacao(2), contratacao(3), contratacao(4)], mapa, 'T');
    const por = Object.fromEntries(fichas.map((f: Ficha) => [f.id.split('-')[1], f]));
    // numeração por seção: 03 e 01 estão Em andamento; 02 está Não iniciada
    expect(por['3/2026']).toMatchObject({ prioridade: 1, ordem: 1, integrante_titular: 'Iristenio', integrante_suplente: 'Lanna', status: '2 - Preparação' });
    expect(por['1/2026']).toMatchObject({ prioridade: 5, ordem: 2, valor_pesquisa: 1000, integrante_suplente: '' });
    expect(por['2/2026']).toMatchObject({ prioridade: 1, ordem: 1 });
    expect(por['4/2026']).toMatchObject({ prioridade: 0, ordem: 0, status: '0 - Sem processo' });
  });

  it('listas de opções sem repetir (os integrantes vêm dos usuários, não do PCA)', () => {
    const op = copia.opcoesDoPca(
      {
        Integrantes: { cabecalho: ['Nome', 'Vocativo', 'Perfil'], linhas: [['A', 'Ana', 'Todos'], ['B', 'Beto', 'Licitação'], ['C', 'Ana', 'Planejamento']] },
        Unidades: { cabecalho: ['Nome da Unidade'], linhas: [['PROAD'], ['SGP'], ['PROAD']] },
      },
      'T',
    );
    expect(op.map((o: { id: string; valores: string[] }) => [o.id, o.valores])).toEqual([
      ['modalidades', []],
      ['unidades', ['PROAD', 'SGP']],
    ]);
  });
});

describe('botão Iniciar Abertura da ficha', () => {
  const base = { ...fichaPadrao(contratacao(1)), status: '0 - Sem processo' } as Ficha;
  const comNumero = { ...base, processo_contratacao: '23282.000001/2026-11' };

  it('aparece para a Coordenação com Status 0 e o número digitado (mesmo sem salvar)', () => {
    expect(mostraIniciarAbertura(base, comNumero, true)).toBe(true);
    expect(mostraIniciarAbertura(base, comNumero, false)).toBe(false);
    expect(mostraIniciarAbertura(base, { ...base, processo_contratacao: '  ' }, true)).toBe(false);
    const andando = { ...comNumero, status: '1 - Abertura' };
    expect(mostraIniciarAbertura(andando, andando, true)).toBe(false);
  });

  it('o número precisa estar no formato do SEI', () => {
    expect(processoSeiValido('23282.000001/2026-11')).toBe(true);
    expect(processoSeiValido(' 23282.123456/2026-07 ')).toBe(true);
    expect(processoSeiValido('23282.1/2026-1')).toBe(false);
    expect(processoSeiValido('23282000001202611')).toBe(false);
    expect(processoSeiValido('12345.000001/2026-11')).toBe(false);
  });
});
