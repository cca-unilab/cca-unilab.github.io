import { describe, expect, it } from 'vitest';
import { filtrarOpcoes } from './CampoBusca';

const pessoas = [
  { valor: 'João', rotulo: 'João (João Pereira Lima)' },
  { valor: 'Maria', rotulo: 'Maria (Maria da Silva)' },
  { valor: 'Ângela Souza', rotulo: 'Ângela Souza' },
];
const nomes = (t: string) => filtrarOpcoes(pessoas, t).map((o) => o.valor);

describe('campo de escolha com busca', () => {
  it('sem texto mostra todos', () => {
    expect(nomes('')).toEqual(['João', 'Maria', 'Ângela Souza']);
    expect(nomes('   ')).toHaveLength(3);
  });
  it('ignora acentos e maiúsculas', () => {
    expect(nomes('joao')).toEqual(['João']);
    expect(nomes('ANGELA')).toEqual(['Ângela Souza']);
  });
  it('acha qualquer trecho, também no nome completo, com palavras em qualquer ordem', () => {
    expect(nomes('silva')).toEqual(['Maria']);
    expect(nomes('silva maria')).toEqual(['Maria']);
    expect(nomes('lima pere')).toEqual(['João']);
    expect(nomes('sou')).toEqual(['Ângela Souza']);
  });
  it('nada combina: lista vazia', () => {
    expect(nomes('xyz')).toEqual([]);
  });
});
