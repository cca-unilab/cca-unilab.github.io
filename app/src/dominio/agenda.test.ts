import { describe, expect, it } from 'vitest';
import {
  aniversariantesDoDia, ausentesNoDia, diaDaVolta, periodoCurto, problemaDaAusencia, proximosAniversarios, registrosAtuaisDe, resumoDaEquipe,
  type VisaoAgenda,
} from './agenda';

const visao: VisaoAgenda = {
  hoje: '2026-12-03',
  ve_equipe: true,
  coordena: true,
  pessoas: [
    { id: 'ana', nome: 'Ana', areas: ['DAPC'], aniversario: '12-03' },
    { id: 'beto', nome: 'Beto', areas: ['DILIC'], aniversario: '12-09' },
    { id: 'carla', nome: 'Carla', areas: ['CCA'], aniversario: '02-29' },
    { id: 'davi', nome: 'Davi', areas: ['DCCA'], aniversario: '' },
  ],
  ausencias: [
    { id: '1', pessoa: 'beto', tipo: 'ferias', inicio: '2026-12-01', fim: '2026-12-11', observacao: '' },
    { id: '2', pessoa: 'beto', tipo: 'ausencia', inicio: '2026-12-03', fim: '2026-12-03', observacao: 'Curso' },
    { id: '3', pessoa: 'davi', tipo: 'recesso', inicio: '2026-12-03', fim: '2026-12-04', observacao: '' },
    { id: '4', pessoa: 'ana', tipo: 'ferias', inicio: '2026-11-01', fim: '2026-11-10', observacao: '' },
  ],
};

describe('agenda da equipe', () => {
  it('ausentes no dia: cada pessoa uma vez, com o registro que termina por último', () => {
    const lista = ausentesNoDia(visao, '2026-12-03');
    expect(lista.map((x) => x.pessoa.id)).toEqual(['beto', 'davi']);
    expect(lista[0].ausencia.id).toBe('1');
  });

  it('resumo: membros, em atividade e ausentes', () => {
    expect(resumoDaEquipe(visao, '2026-12-03')).toEqual({ membros: 4, emAtividade: 2, ausentes: 2 });
  });

  it('aniversariantes do dia e próximos da semana; 29/02 vira 28/02 em ano comum', () => {
    expect(aniversariantesDoDia(visao.pessoas, '2026-12-03').map((p) => p.id)).toEqual(['ana']);
    expect(proximosAniversarios(visao.pessoas, '2026-12-03').map((x) => [x.pessoa.id, x.dia])).toEqual([['beto', '2026-12-09']]);
    expect(aniversariantesDoDia(visao.pessoas, '2027-02-28').map((p) => p.id)).toEqual(['carla']);
    expect(aniversariantesDoDia(visao.pessoas, '2028-02-28')).toEqual([]);
  });

  it('volta ao trabalho pula o fim de semana', () => {
    expect(diaDaVolta('2026-12-04')).toBe('2026-12-07'); // sexta → segunda
    expect(diaDaVolta('2026-12-03')).toBe('2026-12-04');
  });

  it('registros atuais da pessoa (os que ainda não acabaram)', () => {
    expect(registrosAtuaisDe(visao, 'ana', '2026-12-03')).toEqual([]);
    expect(registrosAtuaisDe(visao, 'beto', '2026-12-03').map((a) => a.id)).toEqual(['1', '2']);
  });

  it('confere o formulário', () => {
    const base = { pessoa: 'ana', tipo: 'ferias' as const, inicio: '2026-12-10', fim: '2026-12-20', observacao: '' };
    expect(problemaDaAusencia(base)).toBe('');
    expect(problemaDaAusencia({ ...base, fim: '2026-12-01' })).toMatch(/antes/);
    expect(problemaDaAusencia({ ...base, pessoa: '' })).toMatch(/pessoa/);
    expect(problemaDaAusencia({ ...base, fim: '2027-12-20' })).toMatch(/ano/);
  });

  it('período curto', () => {
    expect(periodoCurto({ inicio: '2026-12-03', fim: '2026-12-03' })).toBe('03/12');
    expect(periodoCurto({ inicio: '2026-12-01', fim: '2026-12-11' })).toBe('01/12 a 11/12');
  });
});
