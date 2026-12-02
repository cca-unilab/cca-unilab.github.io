// Testes dos Pontos de atenção (dominio/atencao.ts).
import { describe, expect, it } from 'vitest';
import { areasDoPrazo, contarDaMinhaArea, ehDaMinhaArea, montarPontosAtencao } from './atencao';
import { fichaPadrao } from './fichas';
import type { Usuario } from './acesso';
import type { Caminho, Contratacao, Ficha, LinhaProducao, MarcacaoItem, NumeroEtapa, Prazo } from './tipos';

const HOJE = '2026-12-02';
const SEM_FERIADOS: ReadonlySet<string> = new Set();
let n = 0;

const criar = (f: Partial<Ficha> = {}, c: Partial<Contratacao> = {}) => {
  const contratacao = { id: `c${++n}`, pgc: `${n}/2026`, ano: 2026, objeto: `Objeto ${n}`, situacao_pncp: 'no_plano', ...c } as Contratacao;
  const ficha: Ficha = { ...fichaPadrao(contratacao), prioridade: 3, status: '1 - Em planejamento', integrante_titular: 'Ana', ...f };
  return { contratacao, ficha };
};
const naLinha = (c: Contratacao, etapa: number, itens: LinhaProducao['itens'] = {}, caminho: Caminho = 'licitacao', desde = '2026-11-25'): LinhaProducao =>
  ({ id: `${c.id}#1`, contratacao: c.id, ano: 2026, linha: 1, caminho, etapa: etapa as NumeroEtapa, desde, itens, aguardando_limite: false, criado_em: 'T', atualizado_em: 'T' });
const prazo = (c: Contratacao, p: Partial<Prazo> = {}): Prazo =>
  ({ id: `p${++n}`, contratacao: c.id, ano: 2026, linha: 1, ato: 'etp', descricao: '', inicio: '2026-10-01', prorrogado_para: '', entregue_em: '', justificativa: '', situacao: 'ativo', criado_em: 'T', atualizado_em: 'T', ...p });
const feito = (dia: string): MarcacaoItem => ({ situacao: 'feito', em: dia, por: 'x', motivo: '', incluido_em: dia });
const usuario = (u: Partial<Usuario>): Usuario => ({ id: 'u', login: 'u', nome: 'U', nivel: 'servidor', areas: [], ativo: true, ...u }) as Usuario;

const montar = (lista: ReturnType<typeof criar>[], linhas: LinhaProducao[] = [], prazos: Prazo[] = []) =>
  montarPontosAtencao(lista.map((x) => x.contratacao), lista.map((x) => x.ficha), linhas, prazos, [], HOJE, SEM_FERIADOS);

describe('prazos atrasados', () => {
  it('entram só os atrasados sem justificativa, sem os 90 dias e sem suspensas', () => {
    const a = criar();
    const b = criar({ status: '5 - Suspenso' });
    const linhas = [naLinha(a.contratacao, 2, { etp: feito('2026-11-20') }), naLinha(b.contratacao, 2)];
    const r = montar([a, b], linhas, [
      prazo(a.contratacao), // atrasado
      prazo(a.contratacao, { ato: 'tr', justificativa: 'Pesquisa demorada' }),
      prazo(a.contratacao, { ato: 'complementares', prorrogado_para: '2026-12-20' }),
      prazo(a.contratacao, { ato: 'instrucao', inicio: '2026-01-01' }),
      prazo(b.contratacao),
    ]);
    expect(r.prazo).toHaveLength(1);
    expect(r.prazo[0].motivo).toMatch(/^ETP \+ 1ª versão do mapa de riscos \(Planejamento\): Atrasado/);
    expect(r.prazo[0].areas).toEqual(['DAPC']);
    expect(r.prazo[0].destino).toBe('prazos');
  });

  it('área pelo ato; "outro ato" pela etapa em que o processo está', () => {
    const c = criar().contratacao;
    expect(areasDoPrazo('minuta_edital')).toEqual(['DILIC', 'SAD']);
    expect(areasDoPrazo('minuta_ata')).toEqual(['DCCA']);
    expect(areasDoPrazo('outro', naLinha(c, 4))).toEqual(['CCA']);
    expect(areasDoPrazo('outro', naLinha(c, 7))).toEqual(['DCCA']);
    expect(areasDoPrazo('outro')).toEqual(['CCA']);
  });
});

describe('limite de 4 processos', () => {
  it('avisa quem tem mais de 4 com Status 1, com as demandas', () => {
    const cinco = [1, 2, 3, 4, 5].map(() => criar({ integrante_titular: 'Bia' }));
    const quatro = [1, 2, 3, 4].map(() => criar({ integrante_titular: 'Caio' }));
    const r = montar([...cinco, ...quatro], [...cinco, ...quatro].map((x) => naLinha(x.contratacao, 2)));
    expect(r.limite).toHaveLength(1);
    expect(r.limite[0].limite?.servidor).toBe('Bia');
    expect(r.limite[0].limite?.demandas).toHaveLength(5);
    expect(r.limite[0].areas).toEqual([]);
  });
});

describe('divergências PNCP × ficha', () => {
  it('retirada do PNCP com processo andando e Status diferente do da etapa', () => {
    const retirada = criar({ prioridade: 2 }, { situacao_pncp: 'retirada' });
    const retiradaSemProcesso = criar({ prioridade: 2, status: '0 - Sem processo' }, { situacao_pncp: 'retirada' });
    const errada = criar({ status: '1 - Em planejamento' });
    const r = montar([retirada, retiradaSemProcesso, errada], [naLinha(retirada.contratacao, 2), naLinha(errada.contratacao, 6)]);
    expect(r.divergencia.map((a) => a.id)).toEqual([`retirada:${retirada.contratacao.id}`, `status:${errada.contratacao.id}`]);
    expect(r.divergencia[1].destino).toBe('linha');
  });
});

describe('cadastro incompleto', () => {
  it('sem prioridade, sem titular, sem etapa; concluídas e canceladas fora', () => {
    const semPrioridade = criar({ prioridade: 0, status: '0 - Sem processo' });
    const semTudo = criar({ prioridade: 0, integrante_titular: '' });
    const soEtapa = criar();
    const concluida = criar({ prioridade: 0, status: '4 - Concluído' });
    const ok = criar();
    const r = montar([semPrioridade, semTudo, soEtapa, concluida, ok], [naLinha(ok.contratacao, 2)]);
    expect(r.cadastro.map((a) => a.motivo)).toEqual(['Sem prioridade', 'Sem prioridade, sem titular, sem etapa na Linha de produção', 'Sem etapa na Linha de produção']);
    expect(r.cadastro.map((a) => a.destino)).toEqual(['demanda', 'demanda', 'linha']);
  });
});

describe('planejamento parado', () => {
  it('60 dias ou mais sem documento, com a DAPC', () => {
    const parada = criar();
    const andando = criar();
    const outraArea = criar({ status: '2 - Preparação' });
    const r = montar(
      [parada, andando, outraArea],
      [
        naLinha(parada.contratacao, 2, { etp: feito('2026-09-01') }),
        naLinha(andando.contratacao, 2, { etp: feito('2026-11-01') }),
        naLinha(outraArea.contratacao, 3, { etp: feito('2026-06-01') }),
      ],
    );
    expect(r.parada).toHaveLength(1);
    expect(r.parada[0].motivo).toMatch(/^92 dias sem documento novo/);
    expect(r.parada[0].areas).toEqual(['DAPC']);
  });
});

describe('área da pessoa', () => {
  it('cada área vê os seus; a Coordenação vê todos', () => {
    const a = criar({ prioridade: 0 });
    const r = montar([a], [naLinha(a.contratacao, 2)], [prazo(a.contratacao)]);
    const dapc = usuario({ areas: ['DAPC'] });
    const dcca = usuario({ areas: ['DCCA'] });
    const coord = usuario({ nivel: 'coordenacao' });
    expect(ehDaMinhaArea(r.prazo[0], dapc)).toBe(true);
    expect(ehDaMinhaArea(r.cadastro[0], dapc)).toBe(false);
    expect(contarDaMinhaArea(r, dapc)).toBe(1);
    expect(contarDaMinhaArea(r, dcca)).toBe(0);
    expect(contarDaMinhaArea(r, coord)).toBe(2);
    expect(contarDaMinhaArea(r, null)).toBe(0);
  });
});
