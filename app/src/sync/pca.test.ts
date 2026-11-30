// Testes do "Atualizar pelo PCA" (backend/pca_nucleo.js).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { fichaPadrao } from '../dominio/fichas';
import type { Contratacao, Ficha, LinhaProducao } from '../dominio/tipos';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const pcaNucleo = require('../../../backend/pca_nucleo.js');
const linhaServidor = require('../../../backend/linha_nucleo.js');
const fichasServidor = require('../../../backend/fichas_nucleo.js');

const c = { id: 'c1', pgc: '7/2026', ano: 2026, objeto: '', situacao_pncp: 'no_plano' } as Contratacao;
const regras = { ...linhaServidor, fichaVazia: fichasServidor.fichaVazia, reposicionar: fichasServidor.reposicionarFichas };
const ctx = { usuario: 'Coord', agora: 'T2' };
const noPca = (d: object = {}) => ({
  '7/2026': { status: '', modalidade: '', integrante_titular: '', integrante_suplente: '', ud: '', processo_origem: '', processo_contratacao: '', valor_pesquisa: 0, valor_homologado: 0, prioridade: 5, gut: 9, ...d },
});
const ficha = (d: Partial<Ficha> = {}): Ficha => ({ ...fichaPadrao(c), criado_em: 'T', atualizado_em: 'T', prioridade: 2, ordem: 1, status: '1 - Em planejamento', ...d });
const linha = (etapa: number) => ({ id: 'c1#1', contratacao: 'c1', linha: 1, etapa, caminho: 'licitacao', itens: {} }) as unknown as LinhaProducao;
const atuais = (f: Ficha | null, l: LinhaProducao | null = null, mantidos: object[] = []) => ({ contratacoes: [c], fichas: f ? [f] : [], linhas: l ? [l] : [], pca_mantidos: mantidos });
const comparar = (pca: object, f: Ficha | null, l: LinhaProducao | null = null, mantidos: object[] = []) => pcaNucleo.compararComPca(noPca(pca), atuais(f, l, mantidos), ctx, regras);

describe('Atualizar pelo PCA', () => {
  it('preenche só o que está vazio; prioridade e ordem não mudam', () => {
    const r = comparar({ ud: 'PROAD', valor_pesquisa: 10, processo_contratacao: '23282.1/2026-11', modalidade: 'Pregão' }, ficha({ modalidade: 'Pregão' }));
    expect(r).toMatchObject({ campos: 3, diferencas: [] });
    expect(r.fichas).toMatchObject([{ id: 'c1', ud: 'PROAD', valor_pesquisa: 10, prioridade: 2, ordem: 1, status: '1 - Em planejamento', atualizado_em: 'T2', criado_em: 'T' }]);
  });

  it('o que está vazio no PCA não apaga nem vira diferença; demanda fora do PCA não entra', () => {
    expect(comparar({}, ficha({ ud: 'SGP', valor_pesquisa: 5 }))).toEqual({ fichas: [], campos: 0, diferencas: [] });
    expect(pcaNucleo.compararComPca({}, atuais(ficha()), ctx, regras).diferencas).toEqual([]);
  });

  it('valores diferentes não mudam sozinhos: viram diferença', () => {
    const r = comparar({ ud: 'PROAD', valor_pesquisa: 20, status: '2 - Preparação' }, ficha({ ud: 'SGP', valor_pesquisa: 10 }));
    expect(r.fichas).toEqual([]);
    expect(r.diferencas).toEqual([
      { contratacao: 'c1', campo: 'status', pca: '2 - Preparação', aqui: '1 - Em planejamento', aceita: true },
      { contratacao: 'c1', campo: 'ud', pca: 'PROAD', aqui: 'SGP', aceita: true },
      { contratacao: 'c1', campo: 'valor_pesquisa', pca: 20, aqui: 10, aceita: true },
    ]);
  });

  it('pontuação do processo e centavos iguais não são diferença', () => {
    expect(comparar({ processo_contratacao: '23282007674202669', valor_pesquisa: 10.001 }, ficha({ processo_contratacao: '23282.007674/2026-69', valor_pesquisa: 10 })).diferencas).toEqual([]);
  });

  it('demanda sem ficha: cria com o que há no PCA; o Status fica para a pessoa aceitar', () => {
    const r = comparar({ ud: 'PROAD', status: '1 - Em planejamento' }, null);
    expect(r.fichas).toMatchObject([{ id: 'c1', ud: 'PROAD', status: '0 - Sem processo', criado_em: 'T2' }]);
    expect(r.diferencas).toMatchObject([{ campo: 'status', aqui: '0 - Sem processo', aceita: true }]);
  });

  it('com etapa, o Status só vem se for 0, 5, 6 ou o da etapa', () => {
    const aceita = (status: string) => comparar({ status }, ficha(), linha(2)).diferencas[0]?.aceita;
    expect(aceita('2 - Preparação')).toBe(false);
    expect(aceita('4 - Concluído')).toBe(false);
    expect(aceita('5 - Suspenso')).toBe(true);
    expect(aceita('6 - Cancelado')).toBe(true);
    expect(comparar({ status: '1 - Em planejamento' }, ficha({ status: '5 - Suspenso' }), linha(2)).diferencas[0].aceita).toBe(true);
  });

  it('titular e suplente nunca ficam iguais', () => {
    const r = comparar({ integrante_titular: 'Ana', integrante_suplente: 'Ana' }, ficha());
    expect(r.fichas[0]).toMatchObject({ integrante_titular: 'Ana', integrante_suplente: '' });
    expect(r.diferencas).toMatchObject([{ campo: 'integrante_suplente', aceita: false }]);
    expect(comparar({ integrante_titular: 'Ana' }, ficha({ integrante_titular: 'Bruno', integrante_suplente: 'Ana' })).diferencas).toMatchObject([{ aceita: false }]);
  });

  it('aceitar grava só aquele campo e renumera se o Status mudar', () => {
    const f = ficha({ ud: 'SGP', valor_pesquisa: 10 });
    const aceitar = (pedido: object, pca: object = { ud: 'PROAD', valor_pesquisa: 20, status: '5 - Suspenso' }, l: LinhaProducao | null = null) =>
      pcaNucleo.aceitarDoPca(noPca(pca), atuais(f, l), ctx, regras, { contratacao: 'c1', ...pedido });
    expect(aceitar({ campo: 'ud', mostrado: 'PROAD' }).fichas).toMatchObject([{ ud: 'PROAD', valor_pesquisa: 10, status: '1 - Em planejamento', ordem: 1 }]);
    expect(aceitar({ campo: 'status', mostrado: '5 - Suspenso' }).fichas).toMatchObject([{ status: '5 - Suspenso', ud: 'SGP' }]);
    // o PCA mudou depois que a pessoa viu; diferença inexistente; Status preso à etapa; campo estranho
    expect(aceitar({ campo: 'ud', mostrado: 'PROEX' }).erro).toContain('mudou');
    expect(aceitar({ campo: 'modalidade', mostrado: 'x' }).ok).toBe(false);
    expect(aceitar({ campo: 'status', mostrado: '3 - Seleção de fornecedor' }, { status: '3 - Seleção de fornecedor' }, linha(2)).erro).toContain('Linha de produção');
    for (const campo of ['prioridade', 'ordem', 'id', '__proto__']) expect(aceitar({ campo, mostrado: '5' }).ok).toBe(false);
  });

  it('"manter o daqui" esconde até o valor do PCA mudar', () => {
    const m = pcaNucleo.manterDaqui({ contratacao: 'c1', campo: 'ud', mostrado: 'PROAD' }, ctx);
    expect(comparar({ ud: 'PROAD' }, ficha({ ud: 'SGP' }), null, [m]).diferencas).toEqual([]);
    expect(comparar({ ud: 'PROEX' }, ficha({ ud: 'SGP' }), null, [m]).diferencas).toHaveLength(1);
    expect(pcaNucleo.manterDaqui({ contratacao: 'c1', campo: 'x', mostrado: 'a' }, ctx)).toBeNull();
  });

  it('o aparelho não grava as diferenças mantidas; os campos comparados existem na ficha', () => {
    expect(nucleo.ESQUEMA.pca_mantidos.somenteServidor).toBe(true);
    for (const k of pcaNucleo.CAMPOS_FICHA_PCA) expect(Object.keys(ficha())).toContain(k);
  });
});
