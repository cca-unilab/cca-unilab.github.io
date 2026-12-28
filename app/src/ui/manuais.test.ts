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
const dapc = pessoa('servidor', ['DAPC']);
const servidor = pessoa('servidor', ['DCCA']); // área ainda sem manual

describe('manuais (F26)', () => {
  it('o Manual do Coordenador é de quem coordena (inclusive o substituto); sem manual, não há menu nem "?"', () => {
    const nomes = (u: Usuario) => manuaisDoUsuario(u).map((m) => m.arquivo);
    expect(nomes(coord)).toEqual(['coordenador.html', 'dapc.html']);
    expect(nomes(pessoa('servidor', ['CCA'], true))).toEqual(['coordenador.html', 'dapc.html']);
    expect(ajudaDaTela('dapc-itens', coord)).toMatch(/coordenador\.html#dapc-itens$/);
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

  it('a DAPC (servidor e chefe) vê só o manual dela, com "?" em toda tela que abre', () => {
    for (const u of [dapc, pessoa('chefe', ['DAPC'])]) {
      expect(manuaisDoUsuario(u).map((m) => m.arquivo)).toEqual(['dapc.html']);
      expect(TELAS.filter((t) => telaPermitida(t, u) && !ajudaDaTela(t, u))).toEqual(['manuais']);
      expect(ajudaDaTela('config', u)).toMatch(/manuais\/dapc\.html#acesso\/2$/);
    }
  });

  it('cada página apontada existe na cópia do manual', () => {
    for (const m of MANUAIS) {
      const html = readFileSync(new URL(`../../public/manuais/${m.arquivo}`, import.meta.url), 'utf8');
      // "pagina" ou "pagina/2" (3ª aba): a aba tem o id a-pagina-2
      const ids = new Set([...html.matchAll(/id="a-([\w-]+)-(\d+)"/g)].map((x) => `${x[1]}/${x[2]}`));
      for (const p of Object.values(m.paginas)) expect(ids, `${m.arquivo}#${p}`).toContain(p.includes('/') ? p : `${p}/0`);
    }
  });
});
