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

describe('agenda no "Ver como…" (F13, 07/12/2026)', () => {
  it('quem gerencia vê a agenda como a pessoa escolhida a veria, só leitura; os outros não podem pedir', () => {
    const ausencias = nucleo.tabelaEmMemoria();
    let n = 0;
    const c = {
      pessoas: () => PESSOAS, ausencias, agora: '2026-12-03T12:00:00.000Z', hoje: '2026-12-03', novoId: () => `a${++n}`,
      pessoaComPoderes: (id: string) => PESSOAS.find((p) => p.id === id) ?? null,
    };
    const coord = PESSOAS.find((p) => p.id === 'coord')!;
    agenda.executarAgenda(c, coord, ferias('coord'));
    const admin = { ...coord, poderes: { coordena: true, gerencia: true } };
    const comoBeto = agenda.executarAgenda(c, admin, { op: 'ver', ver_como: 'beto' });
    expect(comoBeto.somente_leitura).toBe(true);
    expect(comoBeto.pessoas.map((p: { id: string }) => p.id)).toEqual(['beto']);
    expect(comoBeto.ausencias).toEqual([]); // as férias da Coordenadora não aparecem para o Beto
    expect(agenda.executarAgenda(c, coord, { op: 'ver', ver_como: 'beto' }).codigo).toBe(403);
    expect(agenda.executarAgenda(c, admin, { op: 'ver', ver_como: 'inativo' }).ok).toBe(false);
  });
});

const ferias = (pessoa: string) => ({ op: 'salvar', registro: { pessoa, tipo: 'ferias', inicio: '2026-12-01', fim: '2026-12-12', observacao: '' } });

describe('agenda da equipe: quem vê', () => {
  it('a Coordenação vê toda a equipe (ativos com área da CCA), com aniversário só em dia e mês', () => {
    const { pedir } = ambiente();
    const v = pedir('coord', { op: 'ver' });
    expect(v.ok).toBe(true);
    expect(v.ve_equipe).toBe(true);
    expect(v.pessoas.map((p: { id: string }) => p.id).sort()).toEqual(['ana', 'beto', 'chefe', 'coord']);
    expect(v.pessoas.find((p: { id: string }) => p.id === 'ana').aniversario).toBe('12-05');
    expect(JSON.stringify(v)).not.toContain('1990-12');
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

describe('aniversário no cadastro (só dia e mês, 07/12/2026)', () => {
  it('aceita dia e mês que existem; a data completa antiga perde o ano', () => {
    expect(acesso.aniversarioDe('12-05')).toBe('12-05');
    expect(acesso.aniversarioDe('02-29')).toBe('02-29');
    expect(acesso.aniversarioDe('1990-12-05')).toBe('12-05');
    expect(acesso.aniversarioDe('02-30')).toBe('');
    expect(acesso.aniversarioDe('13-01')).toBe('');
    expect(acesso.aniversarioDe('-05')).toBe('');
    expect(acesso.aniversarioDe('05/12')).toBe('');
  });

  it('o cadastro guarda só dia e mês; dia sem mês é recusado; o ano antigo some ao salvar', () => {
    const tabela = (): { linhas: () => unknown[][]; atualizar: (i: number, v: unknown[]) => void; anexar: (v: unknown[]) => void } => {
      const linhas: unknown[][] = [];
      return { linhas: () => linhas, atualizar: (i, v) => void (linhas[i] = v), anexar: (v) => void linhas.push(v) };
    };
    const ctx = {
      usuarios: tabela(), sessoes: tabela(), auditar: () => undefined, agora: '2026-12-07T12:00:00.000Z', hoje: '2026-12-07',
      cripto: { sha256: (t: string) => t, aleatorioHex: (k: number) => Math.random().toString(16).slice(2).padEnd(k, '0').slice(0, k) },
    };
    const admin = { id: 'a', login: 'admin', poderes: { coordena: true, gerencia: true } };
    const base = { nome: 'Ana', login: 'ana', nivel: 'servidor', areas: ['CCA'] };
    expect(acesso.salvarUsuario(ctx, admin, { ...base, nascimento: '-05' }).erro).toMatch(/dia e o mês/);
    const r = acesso.salvarUsuario(ctx, admin, { ...base, nascimento: '1990-12-05' });
    expect(r.usuario.nascimento).toBe('12-05');
    expect(JSON.stringify(ctx.usuarios.linhas())).not.toContain('1990-12');
    expect(acesso.salvarUsuario(ctx, admin, { ...base, id: r.usuario.id, nascimento: '03-15' }).usuario.nascimento).toBe('03-15');
  });
});
