// F13 (07/12/2026): menu por perfil — o que cada pessoa vê e pode abrir (ui/rotas.ts).
import { describe, expect, it } from 'vitest';
import type { Usuario } from '../dominio/acesso';
import { gruposDoUsuario, telaPermitida } from './rotas';

const pessoa = (nivel: Usuario['nivel'], areas: Usuario['areas'], coordena = false): Usuario => ({
  id: nivel + areas.join(), login: 'x', nome: 'X', nivel, areas, ativo: true, senha_pendente: false, bloqueado: false,
  poderes: { coordena, gerencia: false },
});

describe('menu por perfil (F13)', () => {
  it('Demandas, Agenda e Painéis externos estão no Acompanhamento, para todos', () => {
    const daniel = pessoa('servidor', ['DCCA']);
    const acompanhamento = gruposDoUsuario(daniel).find((g) => g.id === 'acompanhamento')!;
    expect(acompanhamento.trancado).toBe(false);
    expect(acompanhamento.itens.map((i) => i.tela)).toEqual(expect.arrayContaining(['demandas', 'agenda', 'externos', 'linha']));
    for (const t of ['demandas', 'agenda', 'externos'] as const) expect(telaPermitida(t, daniel)).toBe(true);
  });

  it('quem não coordena: o grupo da sua área abre; os outros (e o da CCA) aparecem trancados e não abrem', () => {
    const daniel = pessoa('servidor', ['DCCA']);
    const grupos = gruposDoUsuario(daniel);
    const trancado = Object.fromEntries(grupos.map((g) => [g.id, !!g.trancado]));
    expect(trancado).toMatchObject({ dcca: false, dapc: true, dilic: true, cca: true });
    expect(telaPermitida('dcca-vigencias', daniel)).toBe(true);
    expect(telaPermitida('dapc-checklist', daniel)).toBe(false);
    expect(telaPermitida('prazos', daniel)).toBe(false);
    // Os trancados ficam no fim, antes da Administração
    expect(grupos.map((g) => g.id).indexOf('dcca')).toBeLessThan(grupos.map((g) => g.id).indexOf('dapc'));
  });

  it('servidor da CCA não vê as telas da Coordenação; Chefe de Divisão abre só a sua área', () => {
    const ccaServidor = pessoa('servidor', ['CCA']);
    for (const t of ['plano', 'prazos', 'cadastros', 'virada'] as const) expect(telaPermitida(t, ccaServidor)).toBe(false);
    const fabiula = pessoa('chefe', ['DILIC']);
    expect(telaPermitida('dilic-licitacoes', fabiula)).toBe(true);
    expect(telaPermitida('dapc-acompanhamento', fabiula)).toBe(false);
    expect(telaPermitida('agenda', fabiula)).toBe(true);
  });

  it('quem coordena abre tudo', () => {
    const coord = pessoa('coordenacao', ['CCA'], true);
    expect(gruposDoUsuario(coord).some((g) => g.trancado)).toBe(false);
    for (const t of ['plano', 'prazos', 'cadastros', 'virada', 'dapc-checklist', 'dcca-vigencias', 'dilic-resultados'] as const) expect(telaPermitida(t, coord)).toBe(true);
  });
});
