// Testes da Linha de produção: backend/linha_nucleo.js (regras e permissões no servidor) e dominio/linha.ts (tela).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  acabouDeChegar, areasQueFaltam, CAMINHOS, caminhoSugerido, caminhosDaModalidade, COLUNAS, dataDeConclusao, descreverHistoricoLinha, diasNaEtapa, ETAPAS, itensDaEtapa, LISTA_CAMINHOS, minhaMesa,
  montarQuadro, MOTIVO_AUTOMATICA, prazoMaisUrgente, prontaParaConcluir, rotuloAreas, statusDiverge, statusEscolhiveis,
} from '../dominio/linha';
import { STATUS_PCA } from '../dominio/contratacoes';
import { demandasDoAno, fichaPadrao, reposicionar } from '../dominio/fichas';
import type { Usuario } from '../dominio/acesso';
import type { Caminho, Contratacao, Ficha, HistoricoLinha, LinhaProducao, Prazo } from '../dominio/tipos';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const servidor = require('../../../backend/linha_nucleo.js');
const fichasServidor = require('../../../backend/fichas_nucleo.js');
const acesso = require('../../../backend/acesso_nucleo.js');

const HOJE = '2026-11-28';
const MOTIVO = 'motivo bem explicado';
const SEM = new Set<string>();

const contratacao = (id: string, pgc: string, ano = 2026) => ({ id, pgc, ano, objeto: '', situacao_pncp: 'no_plano' }) as Contratacao;
const ficha = (c: Contratacao, f: Partial<Ficha> = {}): Ficha => ({ ...fichaPadrao(c), criado_em: 'T', atualizado_em: 'T', ...f });

type Quem = string[] | 'coordenacao';

function ambiente(status = '1 - Em planejamento') {
  const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  const banco = nucleo.bancoDeTabelas(tabelas, 'R1');
  const c = contratacao('c1', '12/2026');
  banco.gravar('contratacoes', { ...c, criado_em: 'T', atualizado_em: 'T' });
  banco.gravar('fichas', ficha(c, { prioridade: 2, ordem: 1, status }));
  let n = 0;
  const pedirComo = (quem: Quem, op: string, dados: object = {}) =>
    servidor.executarLinha(
      {
        banco, coordena: quem === 'coordenacao', areas: quem === 'coordenacao' ? [] : quem, usuario: quem === 'coordenacao' ? 'Coordenação' : quem.join('+'),
        agora: `${HOJE}T12:00:00.000Z`, hoje: HOJE, novoId: () => `h${++n}`, reposicionar: fichasServidor.reposicionarFichas,
      },
      { op, ...dados },
    );
  const l = (): LinhaProducao => banco.listar('linhas')[0];
  const f = (): Ficha => banco.listar('fichas').find((x: Ficha) => x.id === 'c1');
  const historico = (): HistoricoLinha[] => banco.listar('linha_historico');
  const registrar = (caminho: string, etapa: number, desde = '2026-11-02') => pedirComo('coordenacao', 'registrar', { contratacao: 'c1', caminho, etapa, desde });
  /** Pede sobre a linha atual (id e etapa certos). */
  const pedir = (quem: Quem, op: string, dados: object = {}) => pedirComo(quem, op, { id: 'c1#1', etapa: l().etapa, ...dados });
  const marcarTudo = (quem: Quem = 'coordenacao') => itensDaEtapa(l().caminho, l().etapa).forEach((i) => pedir(quem, 'marcar', { item: i.chave, situacao: 'feito' }));
  /** Grava os itens marcados direto na planilha (sem passar pelo servidor, logo sem conclusão automática). */
  const gravarItens = (chaves: string[] = itensDaEtapa(l().caminho, l().etapa).map((i) => i.chave)) =>
    banco.gravar('linhas', { ...l(), itens: { ...l().itens, ...Object.fromEntries(chaves.map((k) => [k, { situacao: 'feito', em: HOJE, por: 'x', motivo: '' }])) } });
  const status_ = (s: string) => banco.gravar('fichas', { ...f(), status: s });
  return { tabelas, banco, c, pedirComo, pedir, registrar, marcarTudo, gravarItens, l, f, historico, mudarStatus: status_ };
}

/* ---------------- Definições ---------------- */

describe('definições iguais no servidor e na tela', () => {
  it('etapas, caminhos e listas', () => {
    expect(servidor.ETAPAS_LINHA).toEqual(ETAPAS);
    expect(servidor.CAMINHOS_LINHA).toEqual(CAMINHOS);
    for (const c of [...LISTA_CAMINHOS, 'a_definir' as Caminho]) for (const e of [...COLUNAS, 9]) expect(servidor.itensDaEtapa(c, e), `${c} ${e}`).toEqual(itensDaEtapa(c, e));
  });

  it('toda etapa de um caminho tem lista, e as áreas dos itens são da etapa', () => {
    for (const c of LISTA_CAMINHOS) {
      for (const e of CAMINHOS[c].etapas) {
        const itens = itensDaEtapa(c, e);
        expect(itens.length, `${c} ${e}`).toBeGreaterThan(0);
        itens.filter((i) => i.chave !== 'modalidade').forEach((i) => i.areas.forEach((a) => expect(ETAPAS[e as 1].areas).toContain(a)));
      }
    }
  });

  it('os Status das etapas existem na lista do PCA', () => {
    Object.values(ETAPAS).forEach((e) => expect(STATUS_PCA).toContain(e.status));
  });

  it('caminho sugerido pela modalidade', () => {
    expect(caminhoSugerido('PE - Pregão Eletrônico')).toBe('licitacao');
    expect(caminhoSugerido('Concorrência')).toBe('licitacao');
    expect(caminhoSugerido('Pregão (SRP)')).toBe('srp');
    expect(caminhoSugerido('Dispensa (valor)')).toBe('dispensa_eletronica');
    expect(caminhoSugerido('Dispensa (demais)')).toBe('direta');
    expect(caminhoSugerido('Inexigibilidade')).toBe('direta');
    expect(caminhoSugerido('')).toBe('');
  });
});

/* ---------------- Permissões ---------------- */

describe('quem registra', () => {
  it('só a Coordenação coloca a demanda na linha, pula, troca o caminho, corrige a data e acerta o Status', () => {
    const a = ambiente();
    expect(a.pedirComo(['CCA'], 'registrar', { contratacao: 'c1', caminho: 'licitacao', etapa: 1, desde: HOJE }).codigo).toBe(403);
    a.registrar('licitacao', 2);
    for (const op of ['pular', 'caminho', 'corrigir_data', 'acertar_status']) expect(a.pedir(['DAPC'], op, { motivo: MOTIVO, caminho: 'srp', desde: HOJE }).codigo, op).toBe(403);
    expect(a.l().etapa).toBe(2);
  });

  it('cada área marca os seus itens; DILIC e SAD valem uma pela outra', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    expect(a.pedir(['DCCA'], 'marcar', { item: 'minuta_edital', situacao: 'feito' }).codigo).toBe(403);
    expect(a.pedir(['DAPC'], 'marcar', { item: 'minuta_edital', situacao: 'feito' }).codigo).toBe(403);
    expect(a.pedir(['DILIC'], 'marcar', { item: 'minuta_edital', situacao: 'feito' }).ok).toBe(true);
    expect(areasQueFaltam(a.l())).toEqual(['DCCA']);
    expect(a.pedir(['SAD'], 'marcar', { item: 'minuta_edital', situacao: '' }).ok).toBe(true);
    expect(areasQueFaltam(a.l())).toEqual(['DILIC', 'SAD', 'DCCA']);
    expect(a.pedir(['DCCA'], 'marcar', { item: 'minuta_contrato', situacao: 'feito' }).ok).toBe(true);
    expect(a.pedir(['CCA'], 'concluir', { data: HOJE }).codigo).toBe(403);
  });

  it('sem área (e sem coordenar), nada', () => {
    const a = ambiente();
    a.registrar('licitacao', 1);
    for (const op of ['registrar', 'marcar', 'concluir', 'voltar', 'pular', 'caminho', 'limite', 'corrigir_data', 'acertar_status']) expect(a.pedir([], op).codigo, op).toBe(403);
  });

  it('o aparelho não grava a linha pela sincronização, nem a Coordenação', () => {
    const a = ambiente();
    for (const entidade of ['linhas', 'linha_historico']) {
      const r = nucleo.aplicarOperacoes(a.tabelas, [{ id: 'o1', entidade, registro_id: 'x', operacao: 'criar', payload: { id: 'x', atualizado_em: 'T' } }], 'T9',
        acesso.filtroDePermissao({ nivel: 'coordenacao', areas: [] }, null, null));
      expect(r.resultados[0].ok, entidade).toBe(false);
    }
  });

  it('operação, caminho ou item com nome estranho não quebra o servidor', () => {
    const a = ambiente();
    expect(a.pedirComo('coordenacao', 'constructor').ok).toBe(false);
    expect(a.pedirComo('coordenacao', '__proto__').ok).toBe(false);
    expect(a.registrar('constructor', 1).ok).toBe(false);
    a.registrar('licitacao', 2);
    expect(a.pedir('coordenacao', 'marcar', { item: '__proto__', situacao: 'feito' }).ok).toBe(false);
    expect(a.pedir('coordenacao', 'marcar', { item: 'etp', situacao: 'talvez' }).ok).toBe(false);
  });

  it('quem viu a etapa antiga não age sobre a nova', () => {
    const a = ambiente();
    a.registrar('licitacao', 1);
    a.marcarTudo();
    a.pedir('coordenacao', 'concluir', { data: HOJE });
    expect(a.pedirComo('coordenacao', 'concluir', { id: 'c1#1', etapa: 1, data: HOJE }).erro).toMatch(/mudou/);
    expect(a.pedirComo('coordenacao', 'concluir', { id: 'nao', etapa: 1, data: HOJE }).ok).toBe(false);
  });
});

/* ---------------- Passagens ---------------- */

describe('registrar', () => {
  it('Iniciar Abertura: do Status 0 para o 1', () => {
    const a = ambiente('0 - Sem processo');
    expect(a.registrar('licitacao', 1, HOJE).ok).toBe(true);
    expect(a.f().status).toBe('1 - Em planejamento');
    expect(a.historico().map((h) => [h.tipo, h.etapa_para, h.para])).toEqual([['inicio', 1, 'licitacao']]);
  });

  it('processo em andamento: a etapa corrige o Status (casos 35, 37 e 57)', () => {
    const a = ambiente('2 - Preparação');
    a.registrar('licitacao', 7);
    expect(a.f().status).toBe('3 - Seleção de fornecedor');
  });

  it('recusa etapa fora do caminho, data ruim, demanda inexistente e quem já está na linha', () => {
    const a = ambiente();
    expect(a.registrar('srp', 7).ok).toBe(false);
    expect(a.registrar('empenho', 4).ok).toBe(false);
    expect(a.registrar('licitacao', 9).ok).toBe(false);
    expect(a.registrar('licitacao', 2, '2026-11-29').erro).toMatch(/futura/);
    expect(a.registrar('licitacao', 2, '2026-02-30').ok).toBe(false);
    expect(a.pedirComo('coordenacao', 'registrar', { contratacao: 'nao', caminho: 'licitacao', etapa: 1, desde: HOJE }).ok).toBe(false);
    expect(a.registrar('licitacao', 2).ok).toBe(true);
    expect(a.registrar('licitacao', 3).erro).toMatch(/já está/);
  });

  it('concluída, suspensa ou cancelada não entra', () => {
    for (const s of ['4 - Concluído', '5 - Suspenso', '6 - Cancelado']) expect(ambiente(s).registrar('licitacao', 2).ok, s).toBe(false);
  });

  it('processo devolvido (voltou ao Status 0) recomeça, com o histórico guardado', () => {
    const a = ambiente();
    a.registrar('licitacao', 2);
    a.pedir('coordenacao', 'marcar', { item: 'etp', situacao: 'feito' });
    a.mudarStatus('0 - Sem processo');
    expect(a.pedir('coordenacao', 'marcar', { item: 'mapa', situacao: 'feito' }).erro).toMatch(/sem processo/);
    expect(a.registrar('licitacao', 1, HOJE).ok).toBe(true);
    expect(a.l()).toMatchObject({ etapa: 1, itens: {} });
    expect(a.historico().at(-1)).toMatchObject({ tipo: 'reinicio', etapa_de: 2, etapa_para: 1 });
  });

  it('aceita uma segunda linha da mesma demanda, que não mexe no Status (5.10)', () => {
    const a = ambiente();
    a.registrar('licitacao', 8);
    const r = a.pedirComo('coordenacao', 'registrar', { contratacao: 'c1', caminho: 'licitacao', etapa: 3, desde: HOJE, linha: 2 });
    expect(r.ok).toBe(true);
    expect(a.f().status).toBe('3 - Seleção de fornecedor');
    expect(a.banco.listar('linhas').map((x: LinhaProducao) => [x.id, x.etapa])).toEqual([['c1#1', 8], ['c1#2', 3]]);
    expect(a.pedirComo('coordenacao', 'registrar', { contratacao: 'c1', caminho: 'licitacao', etapa: 3, desde: HOJE, linha: 0 }).ok).toBe(false);
  });
});

describe('lista do obrigatório e conclusão', () => {
  it('só conclui com tudo marcado; a área da etapa conclui', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    expect(a.pedir(['SAD'], 'concluir', { data: HOJE }).erro).toMatch(/Falta marcar: Minuta do edital ou aviso; Minuta do contrato/);
    a.gravarItens(['minuta_edital', 'minuta_contrato']);
    expect(prontaParaConcluir(a.l())).toBe(true);
    expect(a.pedir(['SAD'], 'concluir', { data: '2026-11-20' }).ok).toBe(true);
    expect(a.l()).toMatchObject({ etapa: 4, desde: '2026-11-20' });
    expect(a.historico().at(-1)).toMatchObject({ tipo: 'conclusao', usuario: 'SAD', etapa_de: 3, etapa_para: 4, dia: '2026-11-20' });
  });

  it('data da conclusão: nem futura, nem antes da entrada na etapa', () => {
    const a = ambiente();
    a.registrar('licitacao', 1, '2026-11-10');
    a.gravarItens();
    expect(a.pedir('coordenacao', 'concluir', { data: '2026-11-29' }).erro).toMatch(/futura/);
    expect(a.pedir('coordenacao', 'concluir', { data: '2026-11-09' }).erro).toMatch(/10\/11\/2026/);
    expect(a.pedir('coordenacao', 'concluir', {}).ok).toBe(false);
  });

  it('"não se aplica" pede motivo, não vale no essencial, e tudo "não se aplica" não conclui', () => {
    const a = ambiente();
    a.registrar('direta', 3);
    const na = (item: string, motivo = MOTIVO) => a.pedir('coordenacao', 'marcar', { item, situacao: 'na', motivo });
    expect(na('minuta_contrato', 'curto').ok).toBe(false);
    expect(na('minuta_contrato').ok).toBe(true);
    expect(a.l().itens.minuta_contrato).toMatchObject({ situacao: 'na', motivo: MOTIVO, em: HOJE });
    expect(prontaParaConcluir(a.l())).toBe(false);
    expect(a.pedir('coordenacao', 'concluir', { data: HOJE }).erro).toMatch(/pular/);
    a.pedir('coordenacao', 'pular', { motivo: MOTIVO });
    expect(na('parecer').ok).toBe(false);
  });

  it('só marca item da etapa atual', () => {
    const a = ambiente();
    a.registrar('licitacao', 2);
    expect(a.pedir('coordenacao', 'marcar', { item: 'minuta_edital', situacao: 'feito' }).ok).toBe(false);
  });

  it('valor homologado: precisa estar na ficha', () => {
    const a = ambiente();
    a.registrar('licitacao', 6);
    expect(a.pedir(['DILIC'], 'marcar', { item: 'valor', situacao: 'feito' }).erro).toMatch(/valor homologado/);
    a.banco.gravar('fichas', { ...a.f(), valor_homologado: 10 });
    expect(a.pedir(['DILIC'], 'marcar', { item: 'valor', situacao: 'feito' }).ok).toBe(true);
  });

  it('homologação não conclui: só a Formalização', () => {
    const a = ambiente();
    a.banco.gravar('fichas', { ...a.f(), valor_homologado: 10 });
    a.registrar('licitacao', 6);
    a.marcarTudo();
    a.pedir('coordenacao', 'concluir', { data: HOJE });
    expect(a.l().etapa).toBe(7);
    expect(a.f().status).toBe('3 - Seleção de fornecedor');
  });

  it('desmarcar e marcar ficam no histórico', () => {
    const a = ambiente();
    a.registrar('licitacao', 2);
    a.pedir(['DAPC'], 'marcar', { item: 'etp', situacao: 'feito' });
    a.pedir(['DAPC'], 'marcar', { item: 'etp', situacao: '' });
    expect(a.l().itens).toEqual({});
    expect(a.historico().filter((h) => h.tipo === 'item').map((h) => [h.item, h.de, h.para])).toEqual([['etp', '', 'feito'], ['etp', 'feito', '']]);
  });
});

describe('conclusão automática (F05, 02/12/2026)', () => {
  it('ao marcar o último item, conclui sozinha, com o motivo no histórico e a data de hoje', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    a.pedir(['SAD'], 'marcar', { item: 'minuta_edital', situacao: 'feito' });
    expect(a.l().etapa).toBe(3);
    const r = a.pedir(['DCCA'], 'marcar', { item: 'minuta_contrato', situacao: 'feito' });
    expect(r).toMatchObject({ ok: true, automaticas: [{ de: 3, para: 4 }] });
    expect(r.linha).toMatchObject({ etapa: 4 });
    expect(a.l()).toMatchObject({ etapa: 4, desde: HOJE });
    expect(a.historico().at(-1)).toMatchObject({ tipo: 'conclusao', usuario: 'DCCA', etapa_de: 3, etapa_para: 4, dia: HOJE, motivo: MOTIVO_AUTOMATICA });
    expect(descreverHistoricoLinha(a.historico().at(-1)!, 'licitacao')).toContain('automaticamente');
  });

  it('só com o Status em andamento (1 a 3); suspensa não avança', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    a.mudarStatus('5 - Suspenso');
    a.marcarTudo();
    expect(a.l().etapa).toBe(3);
  });

  it('caminho a definir para no Planejamento até haver modalidade', () => {
    const a = ambiente();
    a.registrar('a_definir', 2);
    a.marcarTudo();
    expect(a.l().etapa).toBe(2);
  });

  it('desfazer: volta a etapa e desmarca o item; só quem marcou, só o último item, em 10 minutos', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    a.pedir(['SAD'], 'marcar', { item: 'minuta_edital', situacao: 'feito' });
    a.pedir(['DCCA'], 'marcar', { item: 'minuta_contrato', situacao: 'feito' });
    expect(a.pedir(['SAD'], 'desfazer', { item: 'minuta_contrato' }).ok).toBe(false); // outra pessoa
    expect(a.pedir(['DCCA'], 'desfazer', { item: 'minuta_edital' }).ok).toBe(false); // outro item
    const r = a.pedir(['DCCA'], 'desfazer', { item: 'minuta_contrato' });
    expect(r.ok).toBe(true);
    expect(a.l()).toMatchObject({ etapa: 3, desde: '2026-11-02' });
    expect(a.l().itens.minuta_contrato).toBeUndefined();
    expect(a.l().itens.minuta_edital).toBeTruthy();
    expect(a.historico().some((h) => h.tipo === 'desfazer')).toBe(true);
    expect(a.pedir(['DCCA'], 'desfazer', { item: 'minuta_contrato' }).ok).toBe(false); // nada mais a desfazer
  });

  it('desfazer depois de 10 minutos é recusado', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    a.pedir(['SAD'], 'marcar', { item: 'minuta_edital', situacao: 'feito' });
    a.pedir(['DCCA'], 'marcar', { item: 'minuta_contrato', situacao: 'feito' });
    for (const h of a.historico()) a.banco.gravar('linha_historico', { ...h, data: '2026-11-28T11:00:00.000Z' });
    expect(a.pedir(['DCCA'], 'desfazer', { item: 'minuta_contrato' }).ok).toBe(false);
    expect(a.l().etapa).toBe(4);
  });

  it('Minuta do contrato no registro de preços: opcional (F08)', () => {
    const itens = itensDaEtapa('srp', 3);
    expect(itens.map((i) => i.chave)).toContain('contrato_srp');
    expect(itens.find((i) => i.chave === 'contrato_srp')).toMatchObject({ opcional: true });
    expect(itensDaEtapa('licitacao', 3).map((i) => i.chave)).not.toContain('contrato_srp');
    const a = ambiente();
    a.registrar('srp', 3);
    itens.filter((i) => !i.opcional).forEach((i) => a.pedir('coordenacao', 'marcar', { item: i.chave, situacao: 'feito' }));
    expect(a.l().etapa).toBe(4);
  });
});

describe('caminhos', () => {
  /** Etapas por onde o processo passa, concluindo tudo desde a Abertura. */
  function percorrer(caminho: Caminho) {
    const a = ambiente('0 - Sem processo');
    a.banco.gravar('fichas', { ...a.f(), valor_homologado: 10 });
    a.registrar(caminho, 1, '2026-01-05');
    const passos: [number, string][] = [];
    while (a.l().etapa !== 9) {
      passos.push([a.l().etapa, a.f().status.charAt(0)]);
      const antes = a.l().etapa;
      a.marcarTudo(); // a etapa conclui sozinha
      expect(a.l().etapa, `${caminho} ${antes}`).not.toBe(antes);
    }
    expect(a.f().status).toBe('4 - Concluído');
    expect(a.pedir('coordenacao', 'concluir', { data: HOJE }).ok).toBe(false);
    return passos;
  }

  it('cada caminho passa só pelas suas etapas, e o Status acompanha', () => {
    for (const c of LISTA_CAMINHOS) expect(percorrer(c).map((p) => p[0]), c).toEqual(CAMINHOS[c].etapas);
    expect(percorrer('licitacao').map((p) => p[1]).join('')).toBe('11222333');
    expect(percorrer('empenho').map((p) => p[1]).join('')).toBe('11333');
  });

  it('o fecho é o do caminho: contrato, ata ou extrato', () => {
    const fecho = (c: Caminho) => itensDaEtapa(c, 8)[0].rotulo;
    expect(fecho('srp')).toBe('Ata assinada');
    expect(fecho('empenho')).toBe('Extrato do empenho publicado');
    expect(itensDaEtapa('direta', 3).map((i) => i.chave)).toEqual(['minuta_contrato']);
    expect(itensDaEtapa('direta', 6).map((i) => i.chave)).toEqual(['publicacao']);
  });

  it('registro de preços não tem dotação orçamentária; os demais caminhos têm', () => {
    const tem = (c: Caminho) => itensDaEtapa(c, 2).some((i) => i.chave === 'dotacao');
    expect(tem('srp')).toBe(false);
    for (const c of ['a_definir', 'licitacao', 'dispensa_eletronica', 'direta', 'empenho'] as Caminho[]) expect(tem(c), c).toBe(true);
    // Com a modalidade definida como SRP, a dotação deixa de ser pendência
    const a = ambiente();
    a.registrar('a_definir', 2);
    itensDaEtapa('a_definir', 2).filter((i) => i.chave !== 'dotacao').forEach((i) => a.pedir('coordenacao', 'marcar', { item: i.chave, situacao: 'feito' }));
    a.pedir('coordenacao', 'modalidade', { modalidade: 'Pregão (SRP)', caminho: 'srp' });
    expect(a.l().etapa).toBe(3); // concluiu sozinha
  });

  it('trocar o caminho no meio (caso 40): fica na etapa, ou vai para a seguinte do novo', () => {
    const a = ambiente();
    a.registrar('licitacao', 4);
    expect(a.pedir('coordenacao', 'caminho', { caminho: 'direta', motivo: 'curto' }).ok).toBe(false);
    expect(a.pedir('coordenacao', 'caminho', { caminho: 'licitacao', motivo: MOTIVO }).ok).toBe(false);
    expect(a.pedir('coordenacao', 'caminho', { caminho: 'direta', motivo: MOTIVO }).ok).toBe(true);
    expect(a.l()).toMatchObject({ caminho: 'direta', etapa: 4, desde: '2026-11-02' });
    a.pedir('coordenacao', 'caminho', { caminho: 'empenho', motivo: MOTIVO });
    expect(a.l()).toMatchObject({ caminho: 'empenho', etapa: 6, desde: HOJE });
    expect(a.f().status).toBe('3 - Seleção de fornecedor');
  });

  it('pular: com motivo, e nunca a Formalização', () => {
    const a = ambiente();
    a.registrar('licitacao', 7);
    expect(a.pedir('coordenacao', 'pular', { motivo: '' }).ok).toBe(false);
    expect(a.pedir('coordenacao', 'pular', { motivo: MOTIVO }).ok).toBe(true);
    expect(a.l().etapa).toBe(8);
    expect(a.pedir('coordenacao', 'pular', { motivo: MOTIVO }).erro).toMatch(/Formalização/);
  });
});

describe('voltar', () => {
  it('quem está com o processo volta, com motivo; as marcações da etapa em diante são refeitas', () => {
    const a = ambiente();
    a.registrar('licitacao', 1, '2026-01-05');
    for (let i = 0; i < 4; i++) {
      a.marcarTudo();
      a.pedir('coordenacao', 'concluir', { data: '2026-11-10' });
    }
    expect(a.l().etapa).toBe(5);
    expect(a.pedir(['DILIC'], 'voltar', { para: 3, motivo: MOTIVO }).codigo).toBe(403);
    expect(a.pedir(['DCCA'], 'voltar', { para: 3, motivo: 'curto' }).ok).toBe(false);
    expect(a.pedir(['DCCA'], 'voltar', { para: 6, motivo: MOTIVO }).ok).toBe(false);
    expect(a.pedir(['DCCA'], 'voltar', { para: 3, motivo: MOTIVO }).ok).toBe(true);
    expect(a.l()).toMatchObject({ etapa: 3, desde: HOJE });
    expect(Object.keys(a.l().itens)).toContain('etp');
    expect(Object.keys(a.l().itens)).not.toContain('minuta_edital');
    expect(Object.keys(a.l().itens)).not.toContain('parecer');
    expect(a.historico().at(-1)).toMatchObject({ tipo: 'volta', etapa_de: 5, etapa_para: 3, motivo: MOTIVO, usuario: 'DCCA' });
  });

  it('não volta para etapa fora do caminho; reabrir a concluída é só da Coordenação e devolve o Status', () => {
    const a = ambiente();
    a.registrar('empenho', 8);
    expect(a.pedir(['DCCA'], 'voltar', { para: 4, motivo: MOTIVO }).ok).toBe(false);
    a.marcarTudo();
    a.pedir(['DCCA'], 'concluir', { data: HOJE });
    expect(a.f().status).toBe('4 - Concluído');
    expect(a.pedir(['DCCA'], 'voltar', { para: 8, motivo: MOTIVO }).codigo).toBe(403);
    expect(a.pedir('coordenacao', 'voltar', { para: 8, motivo: MOTIVO }).ok).toBe(true);
    expect(a.f().status).toBe('3 - Seleção de fornecedor');
    expect(a.l().itens.fecho).toBeUndefined();
  });
});

describe('empenho e data', () => {
  it('aguardando limite é só aviso: continua no Empenho, e some ao sair', () => {
    const a = ambiente();
    a.registrar('licitacao', 7);
    expect(a.pedir(['DILIC'], 'limite', { ligado: true }).codigo).toBe(403);
    expect(a.pedir(['DCCA'], 'limite', { ligado: true }).ok).toBe(true);
    expect(a.l()).toMatchObject({ etapa: 7, aguardando_limite: true });
    a.marcarTudo();
    a.pedir(['DCCA'], 'concluir', { data: HOJE });
    expect(a.l()).toMatchObject({ etapa: 8, aguardando_limite: false });
    expect(a.pedir(['DCCA'], 'limite', { ligado: true }).ok).toBe(false);
  });

  it('corrigir a data de entrada', () => {
    const a = ambiente();
    a.registrar('licitacao', 2);
    expect(a.pedir('coordenacao', 'corrigir_data', { desde: '2026-12-01' }).ok).toBe(false);
    expect(a.pedir('coordenacao', 'corrigir_data', { desde: '2026-11-05' }).ok).toBe(true);
    expect(a.historico().at(-1)).toMatchObject({ tipo: 'correcao_data', de: '2026-11-02', para: '2026-11-05' });
  });
});

/* ---------------- Status e Demandas ---------------- */

describe('Status × etapa', () => {
  const naDemanda = (a: ReturnType<typeof ambiente>, status: string) => {
    const ajustar = (e: string, r: Ficha, existente: Ficha) => (e === 'fichas' ? servidor.ajustarStatusDaFicha(a.banco.listar('linhas'), r, existente) : r);
    const payload = { ...a.f(), status, integrante_titular: 'Servidor A', atualizado_em: 'U' };
    return nucleo.aplicarOperacoes(a.tabelas, [{ id: 'o', entidade: 'fichas', registro_id: 'c1', operacao: 'alterar', payload }], 'R2',
      acesso.filtroDePermissao({ nivel: 'coordenacao', areas: [] }, null, null, ajustar)).resultados[0];
  };

  it('sem etapa, o Status é livre em Demandas', () => {
    const a = ambiente();
    naDemanda(a, '3 - Seleção de fornecedor');
    expect(a.f().status).toBe('3 - Seleção de fornecedor');
  });

  it('com etapa: 1 a 4 não mudam por Demandas (o resto da ficha grava); suspender, cancelar, 0 e retomar, sim', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    const r = naDemanda(a, '4 - Concluído');
    expect(r.ajustado.status).toBe('2 - Preparação');
    expect(a.f()).toMatchObject({ status: '2 - Preparação', integrante_titular: 'Servidor A' });
    for (const s of ['5 - Suspenso', '2 - Preparação', '6 - Cancelado', '2 - Preparação', '0 - Sem processo']) {
      naDemanda(a, s);
      expect(a.f().status).toBe(s);
    }
  });

  it('suspensa ou cancelada: a etapa fica guardada e ninguém mexe nela', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    for (const s of ['5 - Suspenso', '6 - Cancelado']) {
      a.mudarStatus(s);
      for (const op of ['marcar', 'concluir', 'voltar', 'pular', 'caminho', 'corrigir_data', 'acertar_status']) {
        expect(a.pedir('coordenacao', op, { item: 'minuta_edital', situacao: 'feito', para: 1, motivo: MOTIVO, caminho: 'srp', desde: HOJE, data: HOJE }).ok, `${s} ${op}`).toBe(false);
      }
    }
    expect(a.l().etapa).toBe(3);
  });

  it('cópia do PCA com outro Status: avisa, não muda a etapa, e a Coordenação acerta', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    a.mudarStatus('1 - Em planejamento');
    expect(statusDiverge(a.l(), a.f())).toBe(true);
    expect(a.l().etapa).toBe(3);
    expect(a.pedir('coordenacao', 'acertar_status').ok).toBe(true);
    expect(a.f().status).toBe('2 - Preparação');
    expect(statusDiverge(a.l(), a.f())).toBe(false);
    expect(a.historico().at(-1)).toMatchObject({ tipo: 'status', de: '1 - Em planejamento', para: '2 - Preparação' });
  });

  it('opções do campo Status em Demandas', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    const opcoes = (atual: string) => statusEscolhiveis(a.l(), atual, STATUS_PCA).map((s) => s.charAt(0)).join('');
    expect(opcoes('2 - Preparação')).toBe('0256');
    expect(opcoes('5 - Suspenso')).toBe('0256');
    expect(opcoes('0 - Sem processo')).toBe('056');
    expect(opcoes('1 - Em planejamento')).toBe('01256');
    expect(statusEscolhiveis(undefined, '1 - Em planejamento', STATUS_PCA)).toBe(STATUS_PCA);
  });

  it('a ordem em Demandas é renumerada igual à da tela (reposicionar)', () => {
    const status = ['0 - Sem processo', '1 - Em planejamento', '3 - Seleção de fornecedor', '4 - Concluído', '5 - Suspenso', '6 - Cancelado'];
    // Sequência pseudoaleatória fixa (o teste é sempre o mesmo)
    let s = 7;
    const sorteio = (n: number) => (s = (s * 1103515245 + 12345) % 2147483648) % n;
    for (let rodada = 0; rodada < 60; rodada++) {
      const cs = Array.from({ length: 14 }, (_, i) => ({ ...contratacao(`k${i}`, `${i + 1}/2026`), situacao_pncp: sorteio(6) ? 'no_plano' : 'retirada' }) as Contratacao);
      const fs = cs.filter(() => sorteio(8)).map((c, i) => ficha(c, { prioridade: sorteio(6) as 0, ordem: i % 3 ? sorteio(6) : 0, status: status[sorteio(status.length)] }));
      const demandas = demandasDoAno(cs, fs, 2026);
      const alvo = demandas[sorteio(demandas.length)].contratacao;
      const mudancas = { status: status[sorteio(status.length)] };
      const ordenar = (l: Ficha[]) => [...l].sort((x, y) => x.id.localeCompare(y.id));
      expect(ordenar(fichasServidor.reposicionarFichas(cs, fs, alvo, mudancas))).toEqual(ordenar(reposicionar(demandas, alvo.id, mudancas)));
    }
  });
});

/* ---------------- Tela ---------------- */

const linha = (c: string, l: Partial<LinhaProducao> = {}): LinhaProducao => ({
  id: `${c}#1`, contratacao: c, ano: 2026, linha: 1, caminho: 'licitacao', etapa: 3, desde: '2026-11-20', itens: {}, aguardando_limite: false, criado_em: 'T', atualizado_em: 'T', ...l,
});
const feito = { situacao: 'feito' as const, em: HOJE, por: 'x', motivo: '' };

describe('quadro', () => {
  const cs = Array.from({ length: 9 }, (_, i) => contratacao(`c${i}`, `${i + 1}/2026`));
  const st = ['0 - Sem processo', '1 - Em planejamento', '2 - Preparação', '1 - Em planejamento', '5 - Suspenso', '6 - Cancelado', '4 - Concluído', '4 - Concluído', '4 - Concluído'];
  const fs = cs.map((c, i) => ficha(c, { prioridade: 1, status: st[i] }));
  const linhas = [linha('c0'), linha('c2'), linha('c2', { id: 'c2#2', linha: 2, etapa: 6 }), linha('c3'), linha('c4'), linha('c5'), linha('c7', { etapa: 9 }), linha('c8', { etapa: 8 })];
  const q = montarQuadro(demandasDoAno(cs, fs, 2026), linhas);
  const ids = (l: { contratacao: Contratacao }[]) => l.map((d) => d.contratacao.id);

  it('separa colunas, sem etapa, sem processo, suspensas e concluídas; canceladas ficam fora', () => {
    expect(ids(q.sem_processo)).toEqual(['c0']); // voltou ao 0: sai das colunas mesmo com a linha guardada
    expect(ids(q.sem_etapa)).toEqual(['c1']);
    expect(q.colunas[3].map((c) => c.linha.id)).toEqual(['c2#1', 'c3#1']);
    expect(q.colunas[6].map((c) => c.linha.id)).toEqual(['c2#2']);
    expect(ids(q.suspensas)).toEqual(['c4']);
    expect(ids(q.concluidas)).toEqual(['c6', 'c7']);
  });

  it('Status diferente da etapa: fica na coluna da etapa e entra no aviso', () => {
    expect(q.colunas[8].map((c) => c.linha.id)).toEqual(['c8#1']);
    expect(q.divergentes.map((c) => c.linha.id)).toEqual(['c3#1', 'c8#1']);
  });
});

describe('data sugerida ao concluir', () => {
  const doc = (incluido_em: string, em = HOJE) => ({ situacao: 'feito' as const, em, por: 'x', motivo: '', incluido_em });
  const data = (itens: LinhaProducao['itens'], l: Partial<LinhaProducao> = {}) => dataDeConclusao(linha('c', { etapa: 2, desde: '2025-03-17', itens, ...l }), HOJE);

  it('a do último documento obrigatório da etapa', () => {
    expect(dataDeConclusao(linha('c', { etapa: 1, desde: '2025-03-17', itens: { portaria: doc('2025-05-08') } }), HOJE)).toBe('2025-05-08');
    expect(data({ etp: doc('2025-06-01'), tr: doc('2025-09-10'), mapa: doc('2025-06-02'), parecer: doc('2026-01-01') })).toBe('2025-09-10');
  });

  it('modalidade e "não se aplica" não contam; item marcado à mão conta pelo dia da marcação', () => {
    expect(data({ etp: doc('2025-06-01'), modalidade: doc('', HOJE), mapa: { situacao: 'na', em: HOJE, por: 'x', motivo: 'm' } })).toBe('2025-06-01');
    expect(data({ etp: doc('2025-06-01'), tr: doc('', '2026-11-20') })).toBe('2026-11-20');
  });

  it('nunca antes da entrada na etapa nem futura; sem datas, hoje', () => {
    expect(data({ etp: doc('2025-01-01') })).toBe('2025-03-17');
    expect(data({ etp: doc('2027-01-01') })).toBe(HOJE);
    expect(data({})).toBe(HOJE);
  });
});

describe('cartão', () => {
  it('dias na etapa e "chegou" por 3 dias úteis', () => {
    expect(diasNaEtapa(linha('c', { desde: '2026-11-20' }), HOJE)).toBe(8);
    const chegou = (hoje: string) => acabouDeChegar(linha('c', { desde: '2026-11-20' }), hoje, SEM); // sexta, feriado
    expect(chegou('2026-11-25')).toBe(true);
    expect(chegou('2026-11-26')).toBe(false);
  });

  it('áreas sem repetir DILIC e SAD', () => {
    expect(rotuloAreas(['DILIC', 'SAD', 'DCCA'])).toBe('DILIC/SAD + DCCA');
  });

  it('só o prazo em aberto mais urgente, sem os 90 dias, com quantos outros', () => {
    const p = (id: string, x: Partial<Prazo>) => ({ id, contratacao: 'c', ano: 2026, linha: 1, ato: 'minuta_contrato', descricao: '', inicio: '2026-11-16', prorrogado_para: '', entregue_em: '', justificativa: '', situacao: 'ativo', criado_em: 'T', atualizado_em: 'T', ...x }) as Prazo;
    const prazos = [p('a', {}), p('b', { inicio: '2026-11-10' }), p('c', { ato: 'instrucao', inicio: '2026-01-02' }), p('d', { inicio: '2026-01-02', entregue_em: '2026-01-03' }), p('e', { contratacao: 'z', inicio: '2026-01-02' }), p('f', { inicio: '2026-01-02', situacao: 'excluido' })];
    expect(prazoMaisUrgente(prazos, linha('c'), HOJE, SEM)).toMatchObject({ prazo: { id: 'b' }, outros: 1 });
    expect(prazoMaisUrgente([], linha('c'), HOJE, SEM)).toBeNull();
  });
});

describe('minha mesa (Início)', () => {
  const cs = ['1', '2', '3', '4'].map((n) => contratacao(`c${n}`, `${n}/2026`));
  const st = ['2 - Preparação', '1 - Em planejamento', '2 - Preparação', '2 - Preparação'];
  const fs = cs.map((c, i) => ficha(c, { prioridade: 1, status: st[i] }));
  const linhas = [linha('c1'), linha('c2', { etapa: 2 }), linha('c3', { itens: { minuta_edital: feito } })];
  const de = (u: Partial<Usuario>) => minhaMesa(cs, fs, linhas, { nivel: 'servidor', areas: [], ...u } as Usuario);
  const ids = (l: { linha: LinhaProducao }[]) => l.map((c) => c.linha.contratacao).sort();

  it('para fazer, esperando outra área e a caminho', () => {
    const dilic = de({ areas: ['DILIC'] });
    expect(ids(dilic.comigo)).toEqual(['c1']);
    expect(ids(dilic.aguardando)).toEqual(['c3']);
    expect(ids(dilic.a_caminho)).toEqual(['c2']);
    expect(ids(de({ areas: ['DCCA'] }).comigo)).toEqual(['c1', 'c3']);
    expect(ids(de({ areas: ['DAPC'] }).comigo)).toEqual(['c2']);
    expect(dilic.sem_etapa).toBe(0);
  });

  it('mais de uma área soma; a Coordenação vê o da CCA e quantos estão sem etapa', () => {
    expect(ids(de({ areas: ['DAPC', 'DILIC'] }).comigo)).toEqual(['c1', 'c2']);
    const coord = de({ nivel: 'coordenacao' });
    expect(coord.sem_etapa).toBe(1);
    expect(ids(coord.a_caminho)).toEqual(['c1', 'c3']); // a seguir vem a Análise Jurídica (CCA)
  });

  it('pula etapas conforme o caminho: só com empenho, do Planejamento vai para a Seleção', () => {
    const m = minhaMesa(cs, fs, [linha('c2', { etapa: 2, caminho: 'empenho' })], { nivel: 'servidor', areas: ['DCCA'] } as unknown as Usuario);
    expect(m.a_caminho).toEqual([]);
  });
});

describe('histórico', () => {
  it('textos', () => {
    const h = (x: Partial<HistoricoLinha>) => descreverHistoricoLinha({ id: 'h', contratacao: 'c', linha: 1, data: '', usuario: '', tipo: 'conclusao', etapa_de: 3, etapa_para: 4, dia: '2026-11-20', item: '', de: '', para: '', motivo: '', criado_em: '', atualizado_em: '', ...x }, 'srp');
    expect(h({})).toBe('Preparação concluída → Análise Jurídica');
    expect(h({ tipo: 'item', item: 'fecho', para: 'feito' })).toBe('Ata assinada: feito');
    expect(h({ tipo: 'item', item: 'minuta_edital', para: 'na' })).toBe('Minuta do edital ou aviso: não se aplica');
    expect(h({ tipo: 'caminho', de: 'licitacao', para: 'direta', etapa_para: 3 })).toBe('Caminho: de Licitação com contrato para Contratação direta sem disputa, com contrato');
  });
});

/* ---------------- Caminho a definir e modalidade (29/11/2026) ---------------- */

describe('caminho a definir', () => {
  function noPlanejamento() {
    const a = ambiente();
    a.registrar('a_definir', 2);
    return a;
  }
  const definir = (a: ReturnType<typeof ambiente>, quem: Quem, modalidade: string, caminho: string) => a.pedir(quem, 'modalidade', { modalidade, caminho });

  it('vale só até o Planejamento', () => {
    expect(ambiente().registrar('a_definir', 1).ok).toBe(true);
    expect(ambiente().registrar('a_definir', 3).ok).toBe(false);
    expect(LISTA_CAMINHOS).not.toContain('a_definir');
  });

  it('modalidade: depois do ETP, por CCA, DAPC ou Coordenação; o caminho vem junto e a ficha recebe', () => {
    const a = noPlanejamento();
    expect(definir(a, ['DAPC'], 'PE - Pregão Eletrônico', 'licitacao').erro).toMatch(/depois do ETP/);
    a.pedir(['DAPC'], 'marcar', { item: 'etp', situacao: 'feito' });
    expect(definir(a, ['DILIC'], 'PE - Pregão Eletrônico', 'licitacao').codigo).toBe(403);
    expect(definir(a, ['CCA'], 'PE - Pregão Eletrônico', 'srp').ok).toBe(false);
    expect(definir(a, ['CCA'], '', 'licitacao').ok).toBe(false);
    expect(definir(a, ['CCA'], 'PE - Pregão Eletrônico', 'a_definir').ok).toBe(false);
    expect(definir(a, ['CCA'], 'PE - Pregão Eletrônico', 'licitacao').ok).toBe(true);
    expect(a.l()).toMatchObject({ caminho: 'licitacao', etapa: 2 });
    expect(a.f().modalidade).toBe('PE - Pregão Eletrônico');
    expect(a.historico().at(-1)).toMatchObject({ tipo: 'caminho', de: 'a_definir', para: 'licitacao', motivo: 'PE - Pregão Eletrônico' });
    expect(definir(a, 'coordenacao', 'Pregão (SRP)', 'srp').erro).toMatch(/Trocar caminho/);
  });

  it('DAPC também define; inexigibilidade aceita com contrato ou só com empenho', () => {
    const a = noPlanejamento();
    a.pedir(['DAPC'], 'marcar', { item: 'etp', situacao: 'feito' });
    expect(definir(a, ['DAPC'], 'Inexigibilidade', 'licitacao').ok).toBe(false);
    expect(definir(a, ['DAPC'], 'Inexigibilidade', 'empenho').ok).toBe(true);
  });

  it('sem modalidade não conclui nem pula o Planejamento; não vira "concluída"', () => {
    const a = noPlanejamento();
    a.marcarTudo();
    expect(prontaParaConcluir(a.l())).toBe(false);
    expect(a.pedir('coordenacao', 'concluir', { data: HOJE }).ok).toBe(false);
    expect(a.pedir('coordenacao', 'pular', { motivo: MOTIVO }).erro).toMatch(/modalidade/);
    expect(a.l().etapa).toBe(2);
    definir(a, 'coordenacao', 'Pregão (SRP)', 'srp');
    expect(a.l()).toMatchObject({ etapa: 3, caminho: 'srp' }); // concluiu sozinha
  });

  it('desmarcar a modalidade volta para a definir (só no Planejamento); marcar direto é recusado', () => {
    const a = noPlanejamento();
    a.pedir(['DAPC'], 'marcar', { item: 'etp', situacao: 'feito' });
    expect(a.pedir('coordenacao', 'marcar', { item: 'modalidade', situacao: 'feito' }).ok).toBe(false);
    definir(a, 'coordenacao', 'Pregão (SRP)', 'srp');
    // Achado A (07/12/2026): outra área não desmarca a modalidade
    expect(a.pedir(['DILIC'], 'marcar', { item: 'modalidade', situacao: '' }).ok).toBe(false);
    expect(a.l().caminho).toBe('srp');
    expect(a.pedir(['DAPC'], 'marcar', { item: 'modalidade', situacao: '' }).ok).toBe(true);
    expect(a.l().caminho).toBe('a_definir');
    const b = ambiente();
    b.registrar('licitacao', 3);
    expect(b.pedir('coordenacao', 'marcar', { item: 'modalidade', situacao: '' }).ok).toBe(false);
  });

  it('a modalidade só aparece como pendência depois do ETP', () => {
    const a = noPlanejamento();
    expect(areasQueFaltam(a.l())).toEqual(['DAPC']);
    a.pedir(['DAPC'], 'marcar', { item: 'etp', situacao: 'feito' });
    expect(areasQueFaltam(a.l())).toEqual(['CCA', 'DAPC']);
  });

  it('caminhos por modalidade iguais no servidor e na tela', () => {
    for (const m of ['PE - Pregão Eletrônico', 'Pregão (SRP)', 'Concorrência', 'Dispensa (valor)', 'Dispensa (demais)', 'Inexigibilidade', 'Adesão', ''])
      expect(servidor.caminhosDaModalidade(m), m).toEqual(caminhosDaModalidade(m));
  });

  it('marca item de etapa já passada, não de etapa futura', () => {
    const a = ambiente();
    a.registrar('licitacao', 3);
    expect(a.pedir(['DAPC'], 'marcar', { item: 'etp', situacao: 'feito' }).ok).toBe(true);
    expect(a.pedir(['CCA'], 'marcar', { item: 'parecer', situacao: 'feito' }).ok).toBe(false);
  });
});

/* ---------------- Histórico editável ---------------- */

describe('edição do histórico', () => {
  function comPassagem() {
    const a = ambiente();
    a.registrar('licitacao', 1, '2026-11-02');
    a.gravarItens();
    a.pedir('coordenacao', 'concluir', { data: '2026-11-10' });
    const de = (tipo: string) => a.historico().filter((h) => h.tipo === tipo).at(-1)!;
    const edicoes = () => a.banco.listar('linha_edicoes');
    return { ...a, de, edicoes };
  }

  it('os registros do sistema, só a Coordenação', () => {
    const a = comPassagem();
    for (const op of ['hist_editar', 'hist_retirar']) {
      expect(a.pedirComo(['CCA', 'DAPC'], op, { historico: a.de('conclusao').id, dia: HOJE, motivo: MOTIVO, contratacao: 'c1' }).codigo, op).toBe(403);
    }
  });

  it('editar guarda a versão anterior e corrige a entrada na etapa, sem mudar a etapa', () => {
    const a = comPassagem();
    const h = a.de('conclusao');
    expect(a.pedirComo('coordenacao', 'hist_editar', { historico: h.id, dia: '2026-11-12', motivo: 'data do despacho' }).ok).toBe(true);
    expect(a.de('conclusao')).toMatchObject({ dia: '2026-11-12', motivo: 'data do despacho', usuario: h.usuario, data: h.data });
    expect(a.edicoes()).toMatchObject([{ historico: h.id, acao: 'edicao', dia_antes: '2026-11-10', motivo_antes: '', dia: '2026-11-12' }]);
    expect(a.l()).toMatchObject({ etapa: 2, desde: '2026-11-12' });
    // Um registro que não é a última passagem não mexe na etapa atual
    a.pedirComo('coordenacao', 'hist_editar', { historico: a.de('inicio').id, dia: '2026-10-01', motivo: '' });
    expect(a.l().desde).toBe('2026-11-12');
  });

  it('corrigir a data de um item corrige a data do artefato', () => {
    const a = comPassagem();
    a.pedir('coordenacao', 'marcar', { item: 'etp', situacao: 'feito' });
    a.pedirComo('coordenacao', 'hist_editar', { historico: a.de('item').id, dia: '2025-12-01', motivo: '' });
    expect(a.l().itens.etp).toMatchObject({ situacao: 'feito', incluido_em: '2025-12-01' });
  });

  it('datas e textos ruins são recusados', () => {
    const a = comPassagem();
    const editar = (d: object) => a.pedirComo('coordenacao', 'hist_editar', { historico: a.de('conclusao').id, dia: '2026-11-10', motivo: '', ...d }).ok;
    expect(editar({ dia: '2026-11-29' })).toBe(false);
    expect(editar({ dia: '' })).toBe(false);
    expect(editar({ motivo: 'x'.repeat(501) })).toBe(false);
    expect(editar({ historico: 'nao' })).toBe(false);
    expect(a.edicoes()).toEqual([]);
  });

  it('retirar exige motivo, guarda o registro e não mexe na etapa; retirado não se edita', () => {
    const a = comPassagem();
    const id = a.de('conclusao').id;
    expect(a.pedirComo('coordenacao', 'hist_retirar', { historico: id, motivo: 'curto' }).ok).toBe(false);
    expect(a.pedirComo('coordenacao', 'hist_retirar', { historico: id, motivo: MOTIVO }).ok).toBe(true);
    expect(a.historico().some((h) => h.id === id)).toBe(true);
    expect(a.l().etapa).toBe(2);
    expect(a.pedirComo('coordenacao', 'hist_editar', { historico: id, dia: '2026-11-11', motivo: '' }).ok).toBe(false);
  });

  it('anotação com data, até em demanda fora da linha', () => {
    const a = ambiente('0 - Sem processo');
    expect(a.pedirComo('coordenacao', 'hist_anotar', { contratacao: 'c1', dia: '2025-11-04', motivo: 'Processo devolvido' }).ok).toBe(true);
    expect(a.pedirComo('coordenacao', 'hist_anotar', { contratacao: 'nao', dia: HOJE, motivo: 'texto' }).ok).toBe(false);
    expect(a.pedirComo('coordenacao', 'hist_anotar', { contratacao: 'c1', dia: '2027-01-01', motivo: 'texto' }).ok).toBe(false);
    expect(a.historico()).toMatchObject([{ tipo: 'anotacao', dia: '2025-11-04', motivo: 'Processo devolvido' }]);
  });
});

/* ---------------- DAPC (29/11/2026) ---------------- */

describe('itens da DAPC', () => {
  it('portaria e DFD: CCA ou DAPC marcam, mas quem conclui a Abertura é a CCA; o DFD não é obrigatório', () => {
    const a = ambiente();
    a.registrar('a_definir', 1);
    expect(a.pedir(['DCCA'], 'marcar', { item: 'portaria', situacao: 'feito' }).codigo).toBe(403);
    expect(a.pedir(['DAPC'], 'marcar', { item: 'dfd', situacao: 'feito' }).ok).toBe(true);
    expect(a.pedir(['DAPC'], 'marcar', { item: 'dfd', situacao: '' }).ok).toBe(true);
    a.gravarItens(['portaria']);
    expect(areasQueFaltam(a.l())).toEqual([]);
    expect(prontaParaConcluir(a.l())).toBe(true);
    expect(a.pedir(['DAPC'], 'concluir', { data: HOJE }).codigo).toBe(403);
    expect(a.pedir(['CCA'], 'concluir', { data: HOJE }).ok).toBe(true);
    // Marcando pelo servidor, a Abertura conclui sozinha (mesmo marcada pela DAPC)
    const b = ambiente();
    b.registrar('a_definir', 1);
    expect(b.pedir(['DAPC'], 'marcar', { item: 'portaria', situacao: 'feito' }).ok).toBe(true);
    expect(b.l().etapa).toBe(2);
  });

  it('só o DFD não conclui a Abertura', () => {
    const a = ambiente();
    a.registrar('a_definir', 1);
    a.pedir(['CCA'], 'marcar', { item: 'dfd', situacao: 'feito' });
    expect(prontaParaConcluir(a.l())).toBe(false);
    expect(a.pedir(['CCA'], 'concluir', { data: HOJE }).erro).toContain('Portaria');
  });

  it('TR final: da DAPC, sem "não se aplica"; em Ajustes finais ou, sem essa etapa, no Planejamento', () => {
    const onde = (c: Caminho) => CAMINHOS[c].etapas.filter((e) => itensDaEtapa(c, e).some((i) => i.chave === 'tr_final'));
    expect(onde('licitacao')).toEqual([5]);
    expect(onde('srp')).toEqual([5]);
    expect(onde('direta')).toEqual([5]);
    expect(onde('dispensa_eletronica')).toEqual([2]);
    expect(onde('empenho')).toEqual([2]);
    expect(onde('a_definir')).toEqual([]);
    const a = ambiente();
    a.registrar('licitacao', 5);
    expect(a.pedir(['CCA'], 'marcar', { item: 'tr_final', situacao: 'feito' }).codigo).toBe(403);
    expect(a.pedir(['DAPC'], 'marcar', { item: 'tr_final', situacao: 'na', motivo: MOTIVO }).ok).toBe(false);
    a.pedir(['CCA'], 'marcar', { item: 'manifestacao', situacao: 'feito' });
    a.pedir(['DCCA'], 'marcar', { item: 'minutas_revistas', situacao: 'na', motivo: MOTIVO });
    expect(a.pedir(['DAPC'], 'concluir', { data: HOJE }).erro).toContain('TR final');
    expect(a.pedir(['DAPC'], 'marcar', { item: 'tr_final', situacao: 'feito' }).ok).toBe(true);
    expect(a.l().etapa).toBe(6); // concluiu sozinha
  });

  it('TR final marcado como "não se aplica" antes da regra: pede para remarcar', () => {
    const a = ambiente();
    a.registrar('licitacao', 5);
    const marca = { situacao: 'na' as const, em: HOJE, por: 'x', motivo: MOTIVO };
    a.banco.gravar('linhas', { ...a.l(), itens: { tr_final: marca, manifestacao: { ...marca, situacao: 'feito' }, minutas_revistas: marca } });
    expect(a.pedir(['DAPC'], 'concluir', { data: HOJE }).erro).toContain('não aceita');
  });

  it('Análise da instrução: realizada ou dispensada (motivo opcional); sem uma delas o Planejamento não conclui', () => {
    const a = ambiente();
    a.registrar('licitacao', 2);
    a.gravarItens(itensDaEtapa('licitacao', 2).map((i) => i.chave).filter((k) => k !== 'analise'));
    expect(a.pedir(['DAPC'], 'concluir', { data: HOJE }).erro).toContain('Análise');
    expect(a.pedir(['DAPC'], 'marcar', { item: 'analise', situacao: 'na', motivo: 'x'.repeat(501) }).ok).toBe(false);
    expect(a.pedir(['DAPC'], 'marcar', { item: 'analise', situacao: 'na' }).ok).toBe(true);
    expect(descreverHistoricoLinha(a.historico().find((h) => h.item === 'analise')!, 'licitacao')).toBe('Análise dispensada');
    expect(a.l().etapa).toBe(3); // concluiu sozinha
  });

  it('a data do documento pode ser informada ao marcar (e mudada depois); futura ou inválida é recusada', () => {
    const a = ambiente();
    a.registrar('licitacao', 2);
    expect(a.pedir(['DAPC'], 'marcar', { item: 'etp', situacao: 'feito', data: '2026-10-05' }).ok).toBe(true);
    expect(a.l().itens.etp).toMatchObject({ incluido_em: '2026-10-05', em: HOJE });
    expect(a.historico().at(-1)).toMatchObject({ item: 'etp', dia: '2026-10-05' });
    a.pedir(['DAPC'], 'marcar', { item: 'etp', situacao: 'feito', data: '2026-10-06' });
    expect(a.l().itens.etp!.incluido_em).toBe('2026-10-06');
    expect(a.pedir(['DAPC'], 'marcar', { item: 'mapa', situacao: 'feito', data: '2026-12-01' }).ok).toBe(false);
    expect(a.pedir(['DAPC'], 'marcar', { item: 'mapa', situacao: 'feito', data: 'ontem' }).ok).toBe(false);
  });

  it('voltar etapa não apaga o TR final que, no caminho, é do Planejamento', () => {
    const a = ambiente();
    a.registrar('dispensa_eletronica', 2);
    a.marcarTudo();
    a.pedir(['DAPC'], 'concluir', { data: HOJE });
    a.marcarTudo();
    a.pedir('coordenacao', 'concluir', { data: HOJE });
    expect(a.l().etapa).toBe(6);
    a.pedir(['SAD'], 'voltar', { para: 3, motivo: MOTIVO });
    expect(a.l().itens.tr_final?.situacao).toBe('feito');
    expect(a.l().itens.minuta_edital).toBeUndefined();
    a.pedir(['SAD'], 'voltar', { para: 2, motivo: MOTIVO });
    expect(a.l().itens.tr_final).toBeUndefined();
  });
});

describe('dados da DAPC', () => {
  const com = () => {
    const a = ambiente();
    a.banco.gravar('opcoes', { id: 'integrantes', valores: ['Ana', 'Bruno'], criado_em: 'T', atualizado_em: 'T' });
    a.banco.gravar('fichas', { ...a.f(), integrante_titular: 'Ana', integrante_suplente: 'Antigo' });
    return a;
  };
  it('só a DAPC e a Coordenação; não precisa de etapa registrada', () => {
    const a = com();
    expect(a.pedirComo(['CCA', 'DILIC', 'DCCA'], 'dados_dapc', { contratacao: 'c1', sintese: 'x' }).codigo).toBe(403);
    expect(a.pedirComo(['DAPC'], 'dados_dapc', { contratacao: 'c1', sintese: '  Cadeiras   novas ', valor_pesquisa: 10.005, suplente: 'Bruno' }).ok).toBe(true);
    expect(a.banco.listar('dapc')[0]).toMatchObject({ id: 'c1', sintese: 'Cadeiras novas', usuario: 'DAPC' });
    expect(a.f()).toMatchObject({ valor_pesquisa: 10.01, integrante_suplente: 'Bruno', integrante_titular: 'Ana', prioridade: 2, ordem: 1, status: '1 - Em planejamento' });
    expect(a.pedirComo('coordenacao', 'dados_dapc', { contratacao: 'c1', sintese: '' }).ok).toBe(true);
    expect(a.banco.listar('dapc')[0].sintese).toBe('');
    expect(a.f().valor_pesquisa).toBe(10.01);
  });
  it('só mexe no que veio: não dá para mudar outro campo da ficha', () => {
    const a = com();
    a.pedirComo(['DAPC'], 'dados_dapc', { contratacao: 'c1', status: '4 - Concluído', integrante_titular: 'Bruno', valor_homologado: 5, sintese: 'x' });
    expect(a.f()).toMatchObject({ status: '1 - Em planejamento', integrante_titular: 'Ana', valor_homologado: 0, integrante_suplente: 'Antigo' });
  });
  it('recusa suplente fora da lista ou igual ao titular, valor e síntese ruins, demanda cancelada ou inexistente', () => {
    const a = com();
    const pede = (d: object) => a.pedirComo(['DAPC'], 'dados_dapc', { contratacao: 'c1', ...d }).ok;
    expect(pede({ suplente: 'Zé' })).toBe(false);
    expect(pede({ suplente: 'Ana' })).toBe(false);
    expect(pede({ suplente: 'Antigo' })).toBe(true); // já estava
    expect(pede({ suplente: '' })).toBe(true);
    for (const v of [-1, NaN, Infinity, '10', null]) expect(pede({ valor_pesquisa: v })).toBe(false);
    expect(pede({ sintese: 'x'.repeat(121) })).toBe(false);
    expect(pede({ contratacao: 'zz', sintese: 'x' })).toBe(false);
    a.mudarStatus('6 - Cancelado');
    expect(pede({ sintese: 'x' })).toBe(false);
  });
});

describe('observações', () => {
  it('qualquer área inclui; cada pessoa altera as suas; a Coordenação, todas; a versão anterior fica guardada', () => {
    const a = ambiente();
    a.registrar('licitacao', 2);
    expect(a.pedirComo([], 'hist_anotar', { contratacao: 'c1', dia: HOJE, motivo: 'sem área' }).codigo).toBe(403);
    expect(a.pedirComo(['DCCA'], 'hist_anotar', { contratacao: 'c1', dia: HOJE, motivo: 'da DCCA' }).ok).toBe(true);
    const obs = a.historico().at(-1)!;
    expect(a.pedirComo(['DAPC'], 'hist_editar', { historico: obs.id, dia: HOJE, motivo: 'mudei' }).codigo).toBe(403);
    expect(a.pedirComo(['DAPC'], 'hist_retirar', { historico: obs.id, motivo: MOTIVO }).codigo).toBe(403);
    expect(a.pedirComo(['DCCA'], 'hist_editar', { historico: obs.id, dia: HOJE, motivo: 'corrigida' }).ok).toBe(true);
    expect(a.banco.listar('linha_edicoes')[0]).toMatchObject({ historico: obs.id, motivo_antes: 'da DCCA' });
    expect(a.pedirComo('coordenacao', 'hist_retirar', { historico: obs.id, motivo: MOTIVO }).ok).toBe(true);
    // Outro registro da própria pessoa (item marcado) não é observação
    a.pedir(['DAPC'], 'marcar', { item: 'etp', situacao: 'feito' });
    expect(a.pedirComo(['DAPC'], 'hist_editar', { historico: a.historico().at(-1)!.id, dia: HOJE, motivo: '' }).codigo).toBe(403);
  });
});
