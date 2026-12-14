// Falha de 14/12/2026: processo num caminho cadastrado chegava à tela antes do caminho, e o Início ficava duplicado.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { abrirBanco, fecharBanco, NOME_BANCO } from './db';
import { lerParaATela } from './ganchos';
import { aplicarCatalogo, CAMINHOS, etapaNoCaminho, minhaMesa, proximaEtapa } from '../dominio/linha';
import { fichaPadrao } from '../dominio/fichas';
import type { Usuario } from '../dominio/acesso';
import type { Cadastro, Contratacao, LinhaProducao } from '../dominio/tipos';

const ID = '158565-88/2026';
const contratacao = { id: ID, pgc: '88/2026', ano: 2026, objeto: 'Van', situacao_pncp: 'no_plano' } as Contratacao;
const ficha = { ...fichaPadrao(contratacao), status: '1 - Em planejamento' };
const linha = { id: `${ID}#1`, contratacao: ID, linha: 1, caminho: 'adesao_a_ata', etapa: 2, desde: '2026-12-01', itens: {} } as unknown as LinhaProducao;
const caminho = {
  id: 'caminho:adesao_a_ata', tipo: 'caminho_linha', nome: 'Adesão a ata', descricao: '', situacao: 'ativo', atualizado_em: '2026-12-11',
  dados: { chave: 'adesao_a_ata', etapas: { 2: [{ chave: 'etp', nivel: 'obrigatorio' }], 8: [{ chave: 'fecho', nivel: 'essencial' }] } },
} as unknown as Cadastro;
const coordenacao = { id: 'u', nome: 'Pessoa', nivel: 'coordenacao', areas: [] } as unknown as Usuario;

beforeEach(async () => {
  aplicarCatalogo([]);
  await fecharBanco();
  await new Promise<void>((ok) => {
    const req = indexedDB.deleteDatabase(NOME_BANCO);
    req.onsuccess = req.onerror = req.onblocked = () => ok();
  });
});
afterEach(() => void aplicarCatalogo([]));

it('os processos só chegam à tela com o catálogo de caminhos já aplicado', async () => {
  const db = await abrirBanco();
  await db.put('linhas', linha);
  await db.put('cadastros', caminho);
  expect(CAMINHOS.adesao_a_ata).toBeUndefined();
  const linhas = await lerParaATela('linhas');
  expect(CAMINHOS.adesao_a_ata.etapas).toEqual([2, 8]);
  expect(linhas).toHaveLength(1);
});

it('caminho fora do catálogo não quebra as contas da tela', () => {
  expect(proximaEtapa('adesao_a_ata', 2)).toBe(9);
  expect(etapaNoCaminho('adesao_a_ata', 2)).toBe(2);
  expect(() => minhaMesa([contratacao], [ficha], [linha], coordenacao)).not.toThrow();
});
