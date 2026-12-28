// F26: quem vê os manuais e se cada "?" aponta para uma página que existe na cópia publicada.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Usuario } from '../dominio/acesso';
import { ajudaDaTela, MANUAIS, manuaisDoUsuario } from './manuais';
import { telaPermitida, TELAS } from './rotas';

const pessoa = (nivel: Usuario['nivel'], areas: Usuario['areas'], coordena = false): Usuario => ({
  id: 'x', login: 'x', nome: 'X', nivel, areas, ativo: true, senha_pendente: false, bloqueado: false,
  poderes: { coordena, gerencia: false },
});
const coord = pessoa('coordenacao', ['CCA'], true);
const servidor = pessoa('servidor', ['DAPC']);

describe('manuais (F26)', () => {
  it('o Manual do Coordenador é de quem coordena (inclusive o substituto); sem manual, não há menu nem "?"', () => {
    expect(manuaisDoUsuario(coord)).toHaveLength(1);
    expect(manuaisDoUsuario(pessoa('servidor', ['CCA'], true))).toHaveLength(1);
    expect(telaPermitida('manuais', coord)).toBe(true);
    expect(telaPermitida('manuais', servidor)).toBe(false);
    expect(ajudaDaTela('demandas', servidor)).toBeNull();
    expect(telaPermitida('manuais', null)).toBe(false);
  });

  it('toda tela que o Coordenador abre tem "?" (menos a própria tela Manuais)', () => {
    const sem = TELAS.filter((t) => telaPermitida(t, coord) && !ajudaDaTela(t, coord));
    expect(sem).toEqual(['manuais']);
    expect(ajudaDaTela('config', coord)).toMatch(/manuais\/coordenador\.html#ajustes$/);
  });

  it('cada página apontada existe na cópia do manual', () => {
    for (const m of MANUAIS) {
      const html = readFileSync(new URL(`../../public/manuais/${m.arquivo}`, import.meta.url), 'utf8');
      const ids = new Set([...html.matchAll(/<article id="p-([\w-]+)"/g)].map((x) => x[1]));
      for (const p of Object.values(m.paginas)) expect(ids, `${m.arquivo}#${p}`).toContain(p);
    }
  });
});
