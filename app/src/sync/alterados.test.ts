// F09 (03/12/2026): a resposta de uma ação leva o que o servidor gravou ("alterados"), para o app mostrar na hora.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const linha = require('../../../backend/linha_nucleo.js');
const fichas = require('../../../backend/fichas_nucleo.js');

/** Tabelas em memória que anotam cada gravação, como tabelasDaPlanilha (backend/api.js). */
function tabelasAnotadas(gravados: { entidade: string; valores: unknown[] }[]) {
  return Object.fromEntries(
    Object.keys(nucleo.ESQUEMA).map((entidade) => {
      const t = nucleo.tabelaEmMemoria();
      return [entidade, {
        linhas: t.linhas,
        atualizar: (i: number, v: unknown[]) => (gravados.push({ entidade, valores: v }), t.atualizar(i, v)),
        anexar: (v: unknown[]) => (gravados.push({ entidade, valores: v }), t.anexar(v)),
      }];
    }),
  );
}

describe('o que o servidor gravou volta na resposta', () => {
  it('marcar devolve o processo e o histórico; a mesma linha gravada duas vezes vem uma vez', () => {
    const gravados: { entidade: string; valores: unknown[] }[] = [];
    const tabelas = tabelasAnotadas(gravados);
    const banco = nucleo.bancoDeTabelas(tabelas, 'T');
    banco.gravar('contratacoes', { id: 'c1', pgc: '1/2026', ano: 2026, situacao_pncp: 'no_plano' });
    banco.gravar('fichas', { ...fichas.fichaVazia('c1', 2026), status: '1 - Em planejamento' });
    let n = 0;
    const ctx = { banco, coordena: true, areas: [], usuario: 'Fulano', agora: '2026-12-03T12:00:00.000Z', hoje: '2026-12-03', novoId: () => `h${++n}`, reposicionar: fichas.reposicionarFichas };
    linha.executarLinha(ctx, { op: 'registrar', contratacao: 'c1', caminho: 'licitacao', etapa: 3, desde: '2026-12-01' });
    gravados.length = 0; // só o que o próximo pedido gravar
    linha.executarLinha(ctx, { op: 'marcar', id: 'c1#1', etapa: 3, item: 'minuta_edital', situacao: 'feito' });
    const r = linha.executarLinha(ctx, { op: 'marcar', id: 'c1#1', etapa: 3, item: 'minuta_contrato', situacao: 'feito' });
    expect(r.ok).toBe(true);
    const alterados = nucleo.registrosGravados(gravados);
    expect(alterados.linhas).toHaveLength(1); // gravada várias vezes (marcas e conclusão): vem a última
    expect(alterados.linhas[0]).toMatchObject({ id: 'c1#1', etapa: 4 });
    expect(alterados.linha_historico.map((h: { tipo: string }) => h.tipo)).toEqual(['item', 'item', 'conclusao']);
    expect(alterados.fichas).toBeUndefined(); // Preparação e Análise Jurídica têm o mesmo Status: a ficha não muda
  });

  it('observação: devolve o registro novo do histórico', () => {
    const gravados: { entidade: string; valores: unknown[] }[] = [];
    const banco = nucleo.bancoDeTabelas(tabelasAnotadas(gravados), 'T');
    banco.gravar('contratacoes', { id: 'c1', pgc: '1/2026', ano: 2026, situacao_pncp: 'no_plano' });
    gravados.length = 0;
    const ctx = { banco, coordena: true, areas: [], usuario: 'Fulano', agora: '2026-12-03T12:00:00.000Z', hoje: '2026-12-03', novoId: () => 'h1', reposicionar: fichas.reposicionarFichas };
    expect(linha.executarLinha(ctx, { op: 'hist_anotar', contratacao: 'c1', dia: '2026-12-03', motivo: 'Unidade vai revisar' }).ok).toBe(true);
    expect(nucleo.registrosGravados(gravados)).toEqual({ linha_historico: [expect.objectContaining({ id: 'h1', tipo: 'anotacao', motivo: 'Unidade vai revisar' })] });
  });
});
