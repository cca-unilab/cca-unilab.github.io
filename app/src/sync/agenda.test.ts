// F11 (03/12/2026): agenda da equipe (backend/agenda_nucleo.js) e data de nascimento no cadastro (acesso_nucleo.js).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const agenda = require('../../../backend/agenda_nucleo.js');
const acesso = require('../../../backend/acesso_nucleo.js');

interface Pessoa { id: string; nome: string; nivel: string; areas: string[]; ativo: boolean; nascimento?: string; poderes?: { coordena: boolean } }

const PESSOAS: Pessoa[] = [
  { id: 'coord', nome: 'Coordenadora', nivel: 'coordenacao', areas: ['CCA'], ativo: true, nascimento: '1980-12-03', poderes: { coordena: true } },
  { id: 'chefe', nome: 'Chefe DAPC', nivel: 'chefe', areas: ['DAPC'], ativo: true, poderes: { coordena: false } },
  { id: 'ana', nome: 'Ana', nivel: 'servidor', areas: ['DAPC'], ativo: true, nascimento: '1990-12-05', poderes: { coordena: false } },
  { id: 'beto', nome: 'Beto', nivel: 'servidor', areas: ['DILIC'], ativo: true, poderes: { coordena: false } },
  { id: 'inativo', nome: 'Inativo', nivel: 'servidor', areas: ['DILIC'], ativo: false },
  { id: 'fora', nome: 'De fora', nivel: 'servidor', areas: [], ativo: true },
];

function ambiente() {
  const ausencias = nucleo.tabelaEmMemoria();
  let n = 0;
  const c = { pessoas: () => PESSOAS, ausencias, agora: '2026-12-03T12:00:00.000Z', hoje: '2026-12-03', novoId: () => `a${++n}` };
  const quem = (id: string) => PESSOAS.find((p) => p.id === id)!;
  const pedir = (id: string, req: object) => agenda.executarAgenda(c, quem(id), req);
  return { pedir };
}

const ferias = (pessoa: string) => ({ op: 'salvar', registro: { pessoa, tipo: 'ferias', inicio: '2026-12-01', fim: '2026-12-12', observacao: '' } });

describe('agenda da equipe: quem vê', () => {
  it('a Coordenação vê toda a equipe (ativos com área da CCA), com aniversário só em dia e mês', () => {
    const { pedir } = ambiente();
    const v = pedir('coord', { op: 'ver' });
    expect(v.ok).toBe(true);
    expect(v.ve_equipe).toBe(true);
    expect(v.pessoas.map((p: { id: string }) => p.id).sort()).toEqual(['ana', 'beto', 'chefe', 'coord']);
    expect(v.pessoas.find((p: { id: string }) => p.id === 'ana').aniversario).toBe('12-05');
    expect(JSON.stringify(v)).not.toContain('1990');
  });

  it('o Chefe de Divisão vê só as pessoas da sua área', () => {
    const { pedir } = ambiente();
    expect(pedir('chefe', { op: 'ver' }).pessoas.map((p: { id: string }) => p.id).sort()).toEqual(['ana', 'chefe']);
  });

  it('o servidor vê só a si mesmo e não recebe os registros dos colegas', () => {
    const { pedir } = ambiente();
    pedir('coord', ferias('beto'));
    pedir('coord', ferias('ana'));
    const v = pedir('ana', { op: 'ver' });
    expect(v.ve_equipe).toBe(false);
    expect(v.pessoas.map((p: { id: string }) => p.id)).toEqual(['ana']);
    expect(v.ausencias.map((a: { pessoa: string }) => a.pessoa)).toEqual(['ana']);
  });
});

describe('agenda da equipe: quem registra', () => {
  it('cada um registra as próprias; o servidor não registra as de outro', () => {
    const { pedir } = ambiente();
    expect(pedir('ana', ferias('ana')).ok).toBe(true);
    expect(pedir('ana', ferias('beto')).ok).toBe(false);
  });

  it('o chefe registra as da sua área, mas não as de outra', () => {
    const { pedir } = ambiente();
    expect(pedir('chefe', ferias('ana')).ok).toBe(true);
    expect(pedir('chefe', ferias('beto')).ok).toBe(false);
  });

  it('confere tipo, datas, período e observação', () => {
    const { pedir } = ambiente();
    const base = { pessoa: 'ana', tipo: 'ausencia', inicio: '2026-12-03', fim: '2026-12-03', observacao: 'Curso' };
    expect(pedir('coord', { op: 'salvar', registro: base }).ok).toBe(true);
    expect(pedir('coord', { op: 'salvar', registro: { ...base, tipo: 'folga' } }).ok).toBe(false);
    expect(pedir('coord', { op: 'salvar', registro: { ...base, fim: '2026-12-01' } }).erro).toMatch(/antes/);
    expect(pedir('coord', { op: 'salvar', registro: { ...base, inicio: '2026-02-30' } }).ok).toBe(false);
    expect(pedir('coord', { op: 'salvar', registro: { ...base, fim: '2028-01-01' } }).erro).toMatch(/ano/);
    expect(pedir('coord', { op: 'salvar', registro: { ...base, observacao: 'x'.repeat(301) } }).ok).toBe(false);
  });

  it('altera, exclui (sem apagar) e restaura', () => {
    const { pedir } = ambiente();
    const id = pedir('ana', ferias('ana')).ausencias[0].id;
    const alterado = pedir('ana', { op: 'salvar', registro: { id, pessoa: 'ana', tipo: 'recesso', inicio: '2026-12-21', fim: '2026-12-31' } });
    expect(alterado.ausencias[0]).toMatchObject({ tipo: 'recesso', inicio: '2026-12-21', registrado_por: 'Ana' });
    expect(pedir('beto', { op: 'excluir', id }).ok).toBe(false);
    expect(pedir('ana', { op: 'excluir', id }).ausencias).toHaveLength(0);
    expect(pedir('ana', { op: 'restaurar', id }).ausencias).toHaveLength(1);
  });
});

describe('data de nascimento no cadastro', () => {
  it('aceita só datas que existem, até hoje', () => {
    expect(acesso.nascimentoValido('1990-12-05', '2026-12-03')).toBe(true);
    expect(acesso.nascimentoValido('1990-02-30', '2026-12-03')).toBe(false);
    expect(acesso.nascimentoValido('2030-01-01', '2026-12-03')).toBe(false);
    expect(acesso.nascimentoValido('05/12/1990', '2026-12-03')).toBe(false);
  });
});
