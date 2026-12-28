// Testes da tela Prazos: backend/prazos_nucleo.js (regras e permissões no servidor) e dominio/prazos.ts (tela).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  acimaDoLimite, ATOS, contarDiasUteis, dataCompleta, definicao, descreverDuracao, descreverSituacao, feriadosNacionais, limiteDoPrazo, montarListaPrazos, pascoa, situacaoDoPrazo, somarDiasCorridos,
  somarDiasUteis, sugestoesFeriados,
} from '../dominio/prazos';
import type { Contratacao, Ficha, Prazo } from '../dominio/tipos';
import { fichaPadrao } from '../dominio/fichas';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const servidor = require('../../../backend/prazos_nucleo.js');
const acesso = require('../../../backend/acesso_nucleo.js');

const SEM = new Set<string>();

/* ---------------- Calendário ---------------- */

describe('calendário', () => {
  it('Páscoa e Sexta-feira Santa', () => {
    expect(pascoa(2026)).toBe('2026-04-05');
    expect(pascoa(2027)).toBe('2027-03-28');
    expect(feriadosNacionais(2026).map((f) => f.data)).toContain('2026-04-03');
    expect(feriadosNacionais(2026)).toHaveLength(10);
  });

  it('sugestões: Carnaval e Corpus Christi de 2026', () => {
    const datas = sugestoesFeriados(2026).map((s) => s.data);
    expect(datas).toContain('2026-02-17');
    expect(datas).toContain('2026-06-04');
  });

  it('começa no dia útil seguinte (segunda + 3 = quinta)', () => {
    expect(somarDiasUteis('2026-03-09', 3, SEM)).toBe('2026-03-12');
  });

  it('pula fim de semana, feriado nacional e a lista da CCA', () => {
    // 20/11/2026 (sexta) é feriado nacional
    expect(somarDiasUteis('2026-11-18', 3, SEM)).toBe('2026-11-24');
    expect(somarDiasUteis('2026-11-18', 3, new Set(['2026-11-23']))).toBe('2026-11-25');
    expect(contarDiasUteis('2026-11-18', '2026-11-24', SEM)).toBe(3);
  });

  it('para trás (3 dias úteis antes do certame)', () => {
    expect(somarDiasUteis('2026-11-24', -3, SEM)).toBe('2026-11-18');
  });

  it('servidor e tela calculam as mesmas datas, para todos os atos e o ano inteiro', () => {
    expect(ATOS.map((a) => a.ato).sort()).toEqual(Object.keys(servidor.ATOS_PRAZO).sort());
    for (const a of ATOS) expect({ dias: a.dias, contagem: a.contagem }).toEqual(servidor.ATOS_PRAZO[a.ato]);
    for (const ano of [2024, 2026, 2027, 2030]) expect(feriadosNacionais(ano).map((f) => f.data)).toEqual(servidor.feriadosNacionais(ano));
    const lista = ['2026-02-16', '2026-02-17', '2026-06-04', '2026-12-24'];
    const mapa = servidor.mapaFeriados(lista.map((id) => ({ id, situacao: 'ativo' })));
    for (let d = '2026-01-01'; d < '2027-01-01'; d = somarDiasCorridos(d, 1)) {
      for (const { ato } of ATOS) {
        const p = { ato, inicio: d, prorrogado_para: '' };
        expect(limiteDoPrazo(p, new Set(lista)), `${ato} ${d}`).toBe(servidor.limiteDoPrazo(p, mapa));
      }
    }
  });

  it('datas impossíveis são recusadas', () => {
    expect(servidor.dataPrazoValida('2026-02-30')).toBe(false);
    expect(servidor.dataPrazoValida('0026-02-10')).toBe(false);
    expect(servidor.dataPrazoValida('10/02/2026')).toBe(false);
    expect(servidor.dataPrazoValida('2028-02-29')).toBe(true);
  });
});

/* ---------------- Servidor ---------------- */

const C = { id: 'c1', pgc: '12/2026', ano: 2026 };

function ambiente(hoje = '2026-11-28', coordena = true) {
  const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  const banco = nucleo.bancoDeTabelas(tabelas, 'R1');
  banco.gravar('contratacoes', { ...C, criado_em: 'T', atualizado_em: 'T' });
  let n = 0;
  const ctx = { banco, coordena, usuario: 'Coordenação', agora: `${hoje}T12:00:00.000Z`, hoje, novoId: () => `id${++n}` };
  const pedir = (op: string, dados: object = {}) => servidor.executarPrazo(ctx, { op, ...dados });
  const prazos = (): Prazo[] => banco.listar('prazos');
  const historico = () => banco.listar('prazos_historico');
  const iniciar = (ato: string, inicio: string, extra: object = {}) => pedir('iniciar', { contratacao: 'c1', ato, inicio, ...extra });
  return { tabelas, banco, ctx, pedir, prazos, historico, iniciar };
}

describe('quem altera os prazos', () => {
  it('só quem coordena; os demais são recusados em todas as operações', () => {
    const a = ambiente('2026-11-28', false);
    for (const op of ['iniciar', 'corrigir_inicio', 'entregar', 'reabrir', 'prorrogar', 'justificar', 'excluir', 'feriado', 'excluir_feriado', 'xyz']) {
      expect(a.pedir(op, { contratacao: 'c1', ato: 'etp', inicio: '2026-11-03', data: '2026-12-24', nome: 'Recesso', texto: 'x' }).codigo, op).toBe(403);
    }
    expect(a.prazos()).toEqual([]);
    expect(a.banco.listar('feriados')).toEqual([]);
  });

  it('Coordenação, Administrador e substituto em exercício passam; servidor e chefe não', () => {
    const coordena = (u: object) => acesso.camposPermitidos(u, 'fichas') === '*';
    expect(coordena({ nivel: 'administrador', areas: [] })).toBe(true);
    expect(coordena({ nivel: 'coordenacao', areas: [] })).toBe(true);
    expect(coordena({ nivel: 'servidor', areas: ['DAPC'], poderes: { coordena: true } })).toBe(true);
    expect(coordena({ nivel: 'chefe', areas: ['DCCA'] })).toBe(false);
    expect(coordena({ nivel: 'servidor', areas: ['CCA', 'DAPC'], poderes: { coordena: false } })).toBe(false);
  });

  it('o aparelho não grava prazos direto na sincronização, nem a Coordenação', () => {
    const a = ambiente();
    for (const entidade of ['prazos', 'prazos_historico', 'prazos_acoes', 'feriados']) {
      const r = nucleo.aplicarOperacoes(a.tabelas, [{ id: 'o1', entidade, registro_id: 'x', operacao: 'criar', payload: { id: 'x', atualizado_em: 'T' } }], 'T9',
        acesso.filtroDePermissao({ nivel: 'coordenacao', areas: [] }, null, null));
      expect(r.resultados[0].ok, entidade).toBe(false);
      expect(a.banco.listar(entidade)).toEqual([]);
    }
  });

  it('operação com nome estranho não quebra o servidor', () => {
    const a = ambiente();
    expect(a.pedir('constructor').ok).toBe(false);
    expect(a.pedir('__proto__').ok).toBe(false);
    expect(a.iniciar('constructor', '2026-11-03').ok).toBe(false);
  });
});

describe('iniciar', () => {
  it('a portaria da equipe começa o ETP e os 90 dias', () => {
    const a = ambiente();
    expect(a.iniciar('etp', '2026-11-03').ok).toBe(true);
    expect(a.prazos().map((p) => [p.ato, p.inicio, p.linha])).toEqual([['etp', '2026-11-03', 1], ['instrucao', '2026-11-03', 1]]);
    expect(a.historico()).toHaveLength(2);
  });

  it('não repete o mesmo ato na mesma linha; aceita em outra linha da mesma demanda', () => {
    const a = ambiente();
    a.iniciar('minuta_edital', '2026-11-03');
    expect(a.iniciar('minuta_edital', '2026-11-10').erro).toMatch(/já foi iniciado/);
    expect(a.iniciar('minuta_edital', '2026-11-10', { linha: 2 }).ok).toBe(true);
    expect(a.iniciar('minuta_edital', '2026-11-10', { linha: 0 }).ok).toBe(false);
  });

  it('"O que precisa ser feito" é opcional em todo prazo e fica guardado', () => {
    const a = ambiente();
    expect(a.iniciar('tr', '2026-11-03', { descricao: '  Incluir a garantia ' }).ok).toBe(true);
    expect(a.iniciar('complementares', '2026-11-03').ok).toBe(true);
    expect(a.iniciar('irp', '2026-11-03', { descricao: 'x'.repeat(121) }).ok).toBe(false);
    expect(a.prazos().map((p) => p.descricao)).toEqual(['Incluir a garantia', '']);
  });

  it('"outro" pode repetir, com ou sem descrição', () => {
    const a = ambiente();
    expect(a.iniciar('outro', '2026-11-03').ok).toBe(true);
    expect(a.iniciar('outro', '2026-11-03', { descricao: 'Autorização do ETP' }).ok).toBe(true);
    expect(a.iniciar('outro', '2026-11-03', { descricao: 'Autorização da contratação' }).ok).toBe(true);
  });

  it('recusa data futura (menos a do certame), data inválida, demanda inexistente e ato desconhecido', () => {
    const a = ambiente();
    expect(a.iniciar('etp', '2026-11-29').ok).toBe(false);
    expect(a.iniciar('orientacao', '2026-12-10').ok).toBe(true);
    expect(a.iniciar('tr', '2026-02-30').ok).toBe(false);
    expect(a.pedir('iniciar', { contratacao: 'nao', ato: 'tr', inicio: '2026-11-03' }).ok).toBe(false);
    expect(a.iniciar('instrucao', '2026-11-03').ok).toBe(false);
    expect(a.iniciar('xyz', '2026-11-03').ok).toBe(false);
  });
});

describe('entrega e correções', () => {
  it('entregar, desfazer e datas impossíveis', () => {
    const a = ambiente();
    const id = a.iniciar('tr', '2026-11-03').prazo.id;
    expect(a.pedir('entregar', { id, data: '2026-11-29' }).erro).toMatch(/futura/);
    expect(a.pedir('entregar', { id, data: '2026-11-02' }).erro).toMatch(/antes do início/);
    expect(a.pedir('entregar', { id, data: '2026-11-10' }).ok).toBe(true);
    expect(a.prazos()[0].entregue_em).toBe('2026-11-10');
    expect(a.pedir('prorrogar', { id, nova: '2026-12-10', motivo: 'motivo bem explicado' }).erro).toMatch(/entregue/);
    expect(a.pedir('reabrir', { id }).ok).toBe(true);
    expect(a.prazos()[0].entregue_em).toBe('');
    expect(a.pedir('reabrir', { id }).ok).toBe(false);
  });

  it('corrigir a data da portaria corrige também os 90 dias', () => {
    const a = ambiente();
    const id = a.iniciar('etp', '2026-11-03').prazo.id;
    expect(a.pedir('corrigir_inicio', { id, inicio: '2026-11-05' }).ok).toBe(true);
    expect(a.prazos().map((p) => p.inicio)).toEqual(['2026-11-05', '2026-11-05']);
    const instrucao = a.prazos()[1].id;
    expect(a.pedir('corrigir_inicio', { id: instrucao, inicio: '2026-11-06' }).ok).toBe(false);
  });

  it('corrigir o início desfaz a prorrogação que ficou para trás', () => {
    const a = ambiente();
    const id = a.iniciar('minuta_contrato', '2026-11-03').prazo.id; // vence 10/11
    a.pedir('prorrogar', { id, nova: '2026-11-12', motivo: 'motivo bem explicado' });
    a.pedir('corrigir_inicio', { id, inicio: '2026-11-11' }); // passa a vencer depois de 12/11
    expect(a.prazos()[0].prorrogado_para).toBe('');
  });

  it('excluir o ETP tira também os 90 dias; nada é apagado', () => {
    const a = ambiente();
    const id = a.iniciar('etp', '2026-11-03').prazo.id;
    expect(a.pedir('excluir', { id }).ok).toBe(true);
    expect(a.prazos().map((p) => p.situacao)).toEqual(['excluido', 'excluido']);
    expect(a.pedir('entregar', { id, data: '2026-11-10' }).ok).toBe(false);
    expect(a.iniciar('etp', '2026-11-04').ok).toBe(true);
  });
});

describe('prorrogação e justificativa', () => {
  it('exige nova data depois da atual e justificativa; guarda quem, quando, de/para e por quê', () => {
    const a = ambiente();
    const id = a.iniciar('etp', '2026-11-03').prazo.id; // 15 dias úteis: 25/11 (20/11 é feriado)
    expect(a.pedir('prorrogar', { id, nova: '2026-11-25', motivo: 'motivo bem explicado' }).erro).toMatch(/25\/11\/2026/);
    expect(a.pedir('prorrogar', { id, nova: '2026-12-04', motivo: '   curto  ' }).erro).toMatch(/justificativa/i);
    expect(a.pedir('prorrogar', { id, nova: '2026-12-04' }).ok).toBe(false);
    expect(a.pedir('prorrogar', { id, nova: '', motivo: 'motivo bem explicado' }).ok).toBe(false);
    expect(a.pedir('prorrogar', { id, nova: '2026-12-04', motivo: 'x'.repeat(501) }).ok).toBe(false);
    expect(a.pedir('prorrogar', { id, nova: '2026-12-04', motivo: 'Equipe em férias' }).ok).toBe(true);
    expect(a.pedir('prorrogar', { id, nova: '2026-12-11', motivo: 'Cotações em atraso' }).ok).toBe(true);
    const h = a.historico().filter((x: { tipo: string }) => x.tipo === 'prorrogacao');
    expect(h.map((x: Record<string, string>) => [x.usuario, x.data, x.de, x.para, x.motivo])).toEqual([
      ['Coordenação', '2026-11-28T12:00:00.000Z', '2026-11-25', '2026-12-04', 'Equipe em férias'],
      ['Coordenação', '2026-11-28T12:00:00.000Z', '2026-12-04', '2026-12-11', 'Cotações em atraso'],
    ]);
  });

  it('vale também para os 90 dias', () => {
    const a = ambiente();
    a.iniciar('etp', '2026-03-02');
    const instrucao = a.prazos()[1];
    expect(limiteDoPrazo(instrucao, SEM)).toBe('2026-05-31');
    expect(a.pedir('prorrogar', { id: instrucao.id, nova: '2026-12-31', motivo: 'Primeiro ano de aplicação' }).ok).toBe(true);
  });

  it('só se justifica prazo atrasado; prorrogar depois limpa a justificativa', () => {
    const a = ambiente();
    const id = a.iniciar('tr', '2026-11-03').prazo.id; // vence 17/11
    expect(a.pedir('justificar', { id, motivo: 'curto' }).ok).toBe(false);
    expect(a.pedir('justificar', { id, motivo: 'Fornecedores não responderam' }).ok).toBe(true);
    const s = situacaoDoPrazo(a.prazos()[0], '2026-11-28', SEM);
    expect([s.tipo, s.justificado]).toEqual(['atrasado', true]);
    a.pedir('prorrogar', { id, nova: '2026-12-04', motivo: 'Fornecedores não responderam' });
    expect(a.prazos()[0].justificativa).toBe('');
    expect(a.pedir('justificar', { id, motivo: 'Fornecedores não responderam' }).ok).toBe(false);
  });

  it('os feriados da lista entram na conta do servidor', () => {
    const a = ambiente();
    expect(a.pedir('feriado', { data: '2026-11-09', nome: 'Recesso' }).ok).toBe(true);
    const id = a.iniciar('minuta_ata', '2026-11-03').prazo.id; // sem o recesso, 10/11
    a.pedir('prorrogar', { id, nova: '2026-11-30', motivo: 'motivo bem explicado' });
    expect(a.historico().find((x: { tipo: string }) => x.tipo === 'prorrogacao').de).toBe('2026-11-11');
    expect(a.pedir('excluir_feriado', { data: '2026-11-09' }).ok).toBe(true);
    expect(a.pedir('excluir_feriado', { data: '2026-11-09' }).ok).toBe(false);
    expect(a.pedir('feriado', { data: '2026-13-09', nome: 'Recesso' }).ok).toBe(false);
    expect(a.pedir('feriado', { data: '2026-11-09', nome: ' ' }).ok).toBe(false);
  });

});

describe('adesão a IRP e fase externa (17/12/2026)', () => {
  it('adesão a IRP: 60 dias corridos da data de registro, com alerta', () => {
    const a = ambiente('2026-12-17');
    expect(a.iniciar('irp_adesao', '2026-11-01').ok).toBe(true);
    const p = a.prazos()[0];
    expect(servidor.limiteDoPrazo(p, {})).toBe('2026-12-31');
    expect(situacaoDoPrazo(p, '2026-12-17', SEM).tipo).toBe('no_prazo');
    expect(situacaoDoPrazo(p, '2026-12-29', SEM).tipo).toBe('vencendo');
    expect(situacaoDoPrazo(p, '2027-01-04', SEM).tipo).toBe('atrasado');
    expect(descreverDuracao(definicao('irp_adesao'))).toBe('60 dias corridos');
  });

  it('fase externa: a data-limite é obrigatória, depois do início, e fica como limite', () => {
    const a = ambiente('2026-12-17');
    expect(a.iniciar('fase_externa', '2026-12-01').erro).toBe('Informe a data-limite.');
    expect(a.iniciar('fase_externa', '2026-12-01', { limite: '2026-12-01' }).erro).toBe('A data-limite precisa ser depois do início.');
    expect(a.prazos()).toEqual([]);
    const r = a.iniciar('fase_externa', '2026-12-01', { limite: '2027-02-15' });
    expect(r.ok).toBe(true);
    const p = a.prazos()[0];
    expect(p.prorrogado_para).toBe('2027-02-15');
    expect(limiteDoPrazo(p, SEM)).toBe('2027-02-15');
    expect(situacaoDoPrazo(p, '2026-12-17', SEM).tipo).toBe('no_prazo');
    expect(descreverDuracao(definicao('fase_externa'))).toBe('Data-limite informada');
  });

  it('fase externa: corrigir o início não passa da data-limite; prorrogar funciona', () => {
    const a = ambiente('2026-12-17');
    const id = a.iniciar('fase_externa', '2026-12-01', { limite: '2026-12-10' }).prazo.id;
    expect(a.pedir('corrigir_inicio', { id, inicio: '2026-12-10' }).erro).toBe('O início precisa ser antes da data-limite.');
    expect(a.pedir('corrigir_inicio', { id, inicio: '2026-12-05' }).ok).toBe(true);
    expect(a.prazos()[0]).toMatchObject({ inicio: '2026-12-05', prorrogado_para: '2026-12-10' });
    expect(a.pedir('prorrogar', { id, nova: '2027-01-20', motivo: 'Recurso administrativo' }).ok).toBe(true);
    expect(a.prazos()[0].prorrogado_para).toBe('2027-01-20');
  });

  it('as outras etapas não pedem data-limite', () => {
    const a = ambiente('2026-12-17');
    expect(a.iniciar('tr', '2026-12-01', { limite: '2027-05-01' }).ok).toBe(true);
    expect(a.prazos()[0].prorrogado_para).toBe('');
  });
});

/* ---------------- Tela ---------------- */

const prazo = (p: Partial<Prazo>): Prazo => ({
  id: 'p', contratacao: 'c1', ano: 2026, linha: 1, ato: 'minuta_contrato', descricao: '', inicio: '2026-11-16', prorrogado_para: '', entregue_em: '', justificativa: '',
  situacao: 'ativo', criado_em: 'T', atualizado_em: 'T', ...p,
});
const contratacao = (id: string, pgc: string, ano = 2026) => ({ id, pgc, ano, objeto: '', situacao_pncp: 'no_plano' }) as Contratacao;
const ficha = (c: Contratacao, f: Partial<Ficha>): Ficha => ({ ...fichaPadrao(c), prioridade: 1, ...f });

describe('situação', () => {
  const p = prazo({}); // 16/11 + 5 dias úteis (20/11 feriado) = 24/11

  it('no prazo, vencendo (3 dias úteis) e atrasado', () => {
    const em = (hoje: string) => situacaoDoPrazo(p, hoje, SEM);
    expect(em('2026-11-17')).toMatchObject({ tipo: 'no_prazo', limite: '2026-11-24', dias: 4 });
    expect(em('2026-11-18')).toMatchObject({ tipo: 'vencendo', dias: 3 });
    expect(em('2026-11-24')).toMatchObject({ tipo: 'vencendo', dias: 0 });
    expect(em('2026-11-25')).toMatchObject({ tipo: 'atrasado', dias: 1 });
    expect(descreverSituacao(em('2026-11-24'))).toBe('Vence hoje');
    expect(descreverSituacao(em('2026-11-23'))).toBe('Falta 1 dia útil');
    expect(descreverSituacao(em('2026-11-26'))).toBe('Atrasado 2 dias úteis');
  });

  it('entregue no prazo ou com atraso; prorrogado vale a nova data', () => {
    expect(situacaoDoPrazo(prazo({ entregue_em: '2026-11-24' }), '2026-12-30', SEM).tipo).toBe('entregue');
    expect(situacaoDoPrazo(prazo({ entregue_em: '2026-11-25' }), '2026-12-30', SEM).tipo).toBe('entregue_atraso');
    expect(situacaoDoPrazo(prazo({ prorrogado_para: '2026-12-10' }), '2026-12-01', SEM)).toMatchObject({ tipo: 'no_prazo', limite: '2026-12-10' });
  });

  it('os 90 dias nunca viram alerta', () => {
    expect(situacaoDoPrazo(prazo({ ato: 'instrucao', inicio: '2026-01-05' }), '2026-12-30', SEM)).toMatchObject({ tipo: 'informativo', justificado: false });
  });
});

describe('lista da tela', () => {
  const hoje = '2026-11-28';
  const cs = ['1', '2', '3', '4', '5', '6', '7'].map((n) => contratacao(`c${n}`, `${n}/2026`));
  const status = ['1 - Em planejamento', '2 - Preparação', '3 - Seleção de fornecedor', '4 - Concluído', '5 - Suspenso', '0 - Sem processo', '1 - Em planejamento'];
  const demandas = cs.map((c, i) => ({ contratacao: c, ficha: ficha(c, { status: status[i] }) }));
  const prazos = [
    prazo({ id: 'a', contratacao: 'c1', inicio: '2026-11-03' }),
    prazo({ id: 'b', contratacao: 'c1', ato: 'instrucao', inicio: '2026-01-02' }),
    prazo({ id: 'c', contratacao: 'c2', inicio: '2026-11-25' }),
    prazo({ id: 'd', contratacao: 'c3', ato: 'etp', inicio: '2026-11-25' }),
    prazo({ id: 'e', contratacao: 'c4', inicio: '2026-11-03' }),
    prazo({ id: 'f', contratacao: 'c5', inicio: '2026-11-03' }),
    prazo({ id: 'g', contratacao: 'c7', inicio: '2026-11-03', entregue_em: '2026-11-04' }),
    prazo({ id: 'h', contratacao: 'c2', inicio: '2026-11-03', situacao: 'excluido' }),
  ];
  const r = montarListaPrazos(demandas, prazos, hoje, SEM);
  const ids = (l: { prazo: Prazo }[]) => l.map((x) => x.prazo.id);

  it('separa por situação; 90 dias, concluídas, entregues e excluídos ficam fora', () => {
    expect(ids(r.atrasados)).toEqual(['a']);
    expect(ids(r.vencendo)).toEqual(['c']); // 25/11 + 5 dias úteis = 02/12: faltam 3
    expect(ids(r.no_prazo)).toEqual(['d']);
    expect(ids(r.suspensos)).toEqual(['f']);
    expect(r.sem_prazo.map((d) => d.contratacao.id)).toEqual(['c7']);
    expect(r.sem_processo.map((d) => d.contratacao.id)).toEqual(['c6']);
  });
});

describe('limite de 4 processos', () => {
  const montar = (n: number, f: Partial<Ficha>, ano = 2026) => {
    const cs = Array.from({ length: n }, (_, i) => contratacao(`${ano}-${i}`, `${i + 1}/${ano}`, ano));
    return { cs, fs: cs.map((c) => ficha(c, { status: '1 - Em planejamento', integrante_titular: 'Servidor A', ...f })) };
  };

  it('4 pode, 5 avisa', () => {
    const quatro = montar(4, {});
    expect(acimaDoLimite(quatro.cs, quatro.fs)).toEqual([]);
    const cinco = montar(5, {});
    expect(acimaDoLimite(cinco.cs, cinco.fs)).toEqual([{ servidor: 'Servidor A', pgcs: ['1/2026', '2/2026', '3/2026', '4/2026', '5/2026'] }]);
  });

  it('soma anos diferentes; não conta suplente nem outros status', () => {
    const a = montar(3, {}, 2026);
    const b = montar(2, {}, 2025);
    expect(acimaDoLimite([...a.cs, ...b.cs], [...a.fs, ...b.fs])[0].pgcs).toHaveLength(5);
    const suplente = montar(6, { integrante_titular: '', integrante_suplente: 'Servidor A' });
    expect(acimaDoLimite(suplente.cs, suplente.fs)).toEqual([]);
    const preparacao = montar(6, { status: '2 - Preparação' });
    expect(acimaDoLimite(preparacao.cs, preparacao.fs)).toEqual([]);
  });
});

describe('ano digitado pelo teclado (22/12/2026)', () => {
  it('data com o ano ainda incompleto não é data completa', () => {
    for (const t of ['0002-12-22', '0020-12-22', '0202-12-22', '2027-02-30', '', '2027-1-5', '20270-12-22']) expect(dataCompleta(t), t).toBe(false);
    for (const t of ['2026-12-22', '2027-12-22', '2027-01-20']) expect(dataCompleta(t), t).toBe(true);
  });
  it('a conta do vencimento não quebra com ano curto (o campo entrega assim enquanto se digita)', () => {
    for (const inicio of ['0002-12-22', '0020-12-22', '0202-12-22'])
      expect(() => limiteDoPrazo({ ato: 'orientacao', inicio, prorrogado_para: '' }, new Set())).not.toThrow();
    expect(pascoa(2)).toMatch(/^0002-/);
  });
  it('orientação com certame em 2027', () => {
    const p = { ato: 'orientacao' as const, prorrogado_para: '' };
    expect(limiteDoPrazo({ ...p, inicio: '2027-12-22' }, new Set())).toBe('2027-12-17');
    expect(limiteDoPrazo({ ...p, inicio: '2027-01-20' }, new Set())).toBe('2027-01-15');
  });
});
