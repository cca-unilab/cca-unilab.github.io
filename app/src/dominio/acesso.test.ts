// Seções da tela Usuários (F10, 07/12/2026): separarPorAcesso, em dominio/acesso.ts.
import { describe, expect, it } from 'vitest';
import { separarPorAcesso } from './acesso';

describe('tela Usuários em seções', () => {
  it('com acesso, sem acesso e, à parte, os desativados de qualquer tipo', () => {
    const pessoas = [
      { nome: 'Ana', ativo: true },
      { nome: 'Beto', ativo: true, sem_acesso: true },
      { nome: 'Carla', ativo: false },
      { nome: 'Davi', ativo: false, sem_acesso: true },
      { nome: 'Edna', ativo: true, sem_acesso: false },
    ];
    const s = separarPorAcesso(pessoas);
    expect(s.comAcesso.map((p) => p.nome)).toEqual(['Ana', 'Edna']);
    expect(s.semAcesso.map((p) => p.nome)).toEqual(['Beto']);
    expect(s.desativados.map((p) => p.nome)).toEqual(['Carla', 'Davi']);
  });
});
