// Visão de visitante (F14): o servidor só entrega ao visitante os campos do Calendário (backend/publico_nucleo.js).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { montarCalendario } from '../dominio/calendario';
import type { Contratacao, Ficha, LinhaProducao } from '../dominio/tipos';

const require = createRequire(import.meta.url);
const publico = require('../../../backend/publico_nucleo.js');

const contratacao = {
  id: '158565-29/2026', pgc: '29/2026', ano: 2026, objeto: 'Eletrônicos', categoria: 'Material', valor_estimado: 150000,
  previsao_inicio: null, qtd_itens: 3, situacao_pncp: 'no_plano', pca_status: '', pca_ud: '', pca_integrante: 'Fulano de Tal',
  pca_processo: '23282.000001/2026-11', pca_modalidade: '', pca_id: '', criado_em: '', atualizado_em: '',
};
const ficha = {
  id: '158565-29/2026', ano: 2026, prioridade: 1, ordem: 2, status: '3 - Em licitação', modalidade: 'Pregão',
  integrante_titular: 'Fulano de Tal', integrante_suplente: 'Beltrana', ud: 'PROAD', processo_origem: '23282.000001/2026-11',
  processo_contratacao: '23282.000002/2026-11', valor_pesquisa: 140000, valor_homologado: 0, numero_dfd: '37/2026',
  criado_em: '', atualizado_em: '',
};
const linha = {
  id: 'l1', contratacao: '158565-29/2026', ano: 2026, linha: 1, caminho: 'licitacao', etapa: 3, desde: '2026-11-01',
  itens: [{ obs: 'observação interna' }], aguardando_limite: false, criado_em: '', atualizado_em: '',
};

describe('pedido público do Calendário (visitante)', () => {
  const r = publico.calendarioPublico({ contratacoes: [contratacao], fichas: [ficha], linhas: [linha, { ...linha, id: 'l2', linha: 2 }] }, 2026);

  it('devolve só os campos liberados', () => {
    expect(r.ok).toBe(true);
    expect(r.ano_em_uso).toBe(2026);
    expect(Object.keys(r.contratacoes[0]).sort()).toEqual(['ano', 'categoria', 'id', 'objeto', 'pgc', 'situacao_pncp']);
    expect(Object.keys(r.fichas[0]).sort()).toEqual(['id', 'ordem', 'prioridade', 'status', 'ud']);
    expect(r.linhas).toEqual([{ contratacao: '158565-29/2026', linha: 1, etapa: 3 }]);
  });

  it('nunca leva nomes, processos, valores nem observações', () => {
    const texto = JSON.stringify(r);
    for (const proibido of ['Fulano', 'Beltrana', '23282', '150000', '140000', 'observação', '37/2026', 'Pregão']) {
      expect(texto).not.toContain(proibido);
    }
  });

  it('Painéis CCA: estimado e homologado, mas nunca o valor pesquisado nem nomes', () => {
    const p = publico.paineisPublico({ contratacoes: [contratacao], fichas: [{ ...ficha, valor_homologado: 120000 }] }, 2026);
    expect(Object.keys(p.contratacoes[0]).sort()).toEqual(
      ['ano', 'categoria', 'id', 'objeto', 'pgc', 'previsao_inicio', 'situacao_pncp', 'valor_estimado'],
    );
    expect(Object.keys(p.fichas[0]).sort()).toEqual(['id', 'modalidade', 'prioridade', 'status', 'ud', 'valor_homologado']);
    const texto = JSON.stringify(p);
    for (const proibido of ['Fulano', 'Beltrana', '23282', '140000', 'valor_pesquisa', '37/2026']) expect(texto).not.toContain(proibido);
  });

  it('basta para montar o Calendário de Contratações', () => {
    const cal = montarCalendario(r.contratacoes as Contratacao[], r.fichas as Ficha[], r.linhas as LinhaProducao[], 2026);
    expect(cal.andamento).toHaveLength(1);
    expect(cal.andamento[0]).toMatchObject({ pgc: '29/2026', ud: 'PROAD', objeto: 'Eletrônicos', categoria: 'Material' });
  });
});
