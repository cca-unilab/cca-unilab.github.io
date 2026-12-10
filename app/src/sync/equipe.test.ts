// F10 (03/12/2026): equipe de planejamento da demanda (backend/linha_nucleo.js, equipe_incluir e equipe_retirar).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const linha = require('../../../backend/linha_nucleo.js');
const fichas = require('../../../backend/fichas_nucleo.js');

function ambiente(quem: { coordena?: boolean; areas?: string[] } = { coordena: true }) {
  const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  const banco = nucleo.bancoDeTabelas(tabelas, 'T');
  banco.gravar('contratacoes', { id: 'c1', pgc: '1/2026', ano: 2026, situacao_pncp: 'no_plano' });
  banco.gravar('opcoes', { id: 'pessoas', valores: ['Ana', 'Beto', 'Carla'] });
  let n = 0;
  const ctx = {
    banco, coordena: !!quem.coordena, areas: quem.areas || [], usuario: 'Fulano', agora: '2026-12-03T12:00:00.000Z', hoje: '2026-12-03',
    novoId: () => `e${++n}`, reposicionar: fichas.reposicionarFichas,
  };
  const pedir = (req: object) => linha.executarLinha(ctx, req);
  const ativos = () => banco.listar('equipes').filter((e: { situacao: string }) => e.situacao === 'ativo');
  return { banco, pedir, ativos };
}

describe('equipe de planejamento da demanda', () => {
  it('Coordenação inclui titulares e suplentes em cada papel, sem a demanda estar na linha', () => {
    const { pedir, ativos } = ambiente();
    expect(pedir({ op: 'equipe_incluir', contratacao: 'c1', papel: 'demandante', funcao: 'titular', pessoa: 'Ana' }).ok).toBe(true);
    expect(pedir({ op: 'equipe_incluir', contratacao: 'c1', papel: 'demandante', funcao: 'titular', pessoa: 'Beto' }).ok).toBe(true);
    expect(pedir({ op: 'equipe_incluir', contratacao: 'c1', papel: 'tecnico', funcao: 'suplente', pessoa: 'Ana' }).ok).toBe(true);
    expect(ativos()).toHaveLength(3);
  });

  it('10/12/2026: Administrativo também na equipe, para pessoas de fora da CCA', () => {
    const { pedir, ativos } = ambiente();
    expect(pedir({ op: 'equipe_incluir', contratacao: 'c1', papel: 'administrativo', funcao: 'titular', pessoa: 'Carla' }).ok).toBe(true);
    expect(pedir({ op: 'equipe_incluir', contratacao: 'c1', papel: 'administrativo', funcao: 'suplente', pessoa: 'Ana' }).ok).toBe(true);
    expect(ativos().map((e: { papel: string }) => e.papel)).toEqual(['administrativo', 'administrativo']);
  });

  it('confere papel, função, pessoa da lista e repetição', () => {
    const { pedir } = ambiente();
    const base = { op: 'equipe_incluir', contratacao: 'c1', papel: 'requisitante', funcao: 'titular', pessoa: 'Carla' };
    expect(pedir({ ...base, papel: 'chefe' }).ok).toBe(false);
    expect(pedir({ ...base, funcao: 'chefe' }).ok).toBe(false);
    expect(pedir({ ...base, pessoa: 'Desconhecido' }).erro).toMatch(/lista/);
    expect(pedir({ ...base, contratacao: 'x' }).ok).toBe(false);
    expect(pedir(base).ok).toBe(true);
    expect(pedir({ ...base, funcao: 'suplente' }).erro).toMatch(/já está/);
  });

  it('DAPC pode; outras áreas não', () => {
    const base = { op: 'equipe_incluir', contratacao: 'c1', papel: 'tecnico', funcao: 'titular', pessoa: 'Ana' };
    expect(ambiente({ areas: ['DAPC'] }).pedir(base).ok).toBe(true);
    expect(ambiente({ areas: ['DILIC'] }).pedir(base).codigo).toBe(403);
  });

  it('retirar guarda o registro; a pessoa pode voltar depois', () => {
    const { banco, pedir, ativos } = ambiente();
    const r = pedir({ op: 'equipe_incluir', contratacao: 'c1', papel: 'tecnico', funcao: 'titular', pessoa: 'Ana' });
    expect(pedir({ op: 'equipe_retirar', equipe: r.equipe.id }).ok).toBe(true);
    expect(pedir({ op: 'equipe_retirar', equipe: r.equipe.id }).ok).toBe(false);
    expect(ativos()).toHaveLength(0);
    expect(banco.listar('equipes')).toHaveLength(1);
    expect(pedir({ op: 'equipe_incluir', contratacao: 'c1', papel: 'tecnico', funcao: 'titular', pessoa: 'Ana' }).ok).toBe(true);
  });
});
