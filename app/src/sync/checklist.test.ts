// CheckList da DAPC (03/12/2026): backend/checklist_nucleo.js (regras e permissões no servidor), a marcação do item
// "Lista de verificação" da Linha de produção (linha_nucleo.js) e dominio/checklist.ts (tela).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { CATALOGO_CHECKLIST, contratoSugerido, faltaParaConcluir, itensDaLista, papelNoChecklist, progresso, respostaCompleta, TIPOS_CHECKLIST, tipoSugerido } from '../dominio/checklist';
import { fichaPadrao } from '../dominio/fichas';
import type { Usuario } from '../dominio/acesso';
import type { Checklist, Contratacao, Ficha, LinhaProducao } from '../dominio/tipos';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const checklist = require('../../../backend/checklist_nucleo.js');
const linha = require('../../../backend/linha_nucleo.js');
const fichasServidor = require('../../../backend/fichas_nucleo.js');

const HOJE = '2026-12-03';

type Quem = { nome: string; areas?: string[]; coordena?: boolean };

function ambiente(categoria = 'Serviços', status = '1 - Em planejamento') {
  const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  const banco = nucleo.bancoDeTabelas(tabelas, 'R1');
  const c = { id: 'c1', pgc: '12/2026', ano: 2026, objeto: 'Limpeza', categoria, situacao_pncp: 'no_plano' } as Contratacao;
  banco.gravar('contratacoes', { ...c, criado_em: 'T', atualizado_em: 'T' });
  banco.gravar('fichas', { ...fichaPadrao(c), criado_em: 'T', atualizado_em: 'T', prioridade: 2, ordem: 1, status, integrante_titular: 'Ana', integrante_suplente: 'Beto', modalidade: 'Pregão' });
  let n = 0;
  const ctxDe = (q: Quem) => {
    const ctx: Record<string, unknown> = {
      banco, coordena: !!q.coordena, areas: q.areas ?? [], usuario: q.nome, agora: `${HOJE}T12:00:00.000Z`, hoje: HOJE,
      novoId: () => `h${++n}`, reposicionar: fichasServidor.reposicionarFichas,
    };
    ctx.marcarLista = (contratacao: string, ligar: boolean) => linha.marcarListaPeloChecklist(ctx, contratacao, ligar);
    return ctx;
  };
  const pedir = (q: Quem, op: string, dados: object = {}) => checklist.executarChecklist(ctxDe(q), { op, contratacao: 'c1', ...dados });
  const linhaComo = (q: Quem, op: string, dados: object = {}) => linha.executarLinha(ctxDe(q), { op, ...dados });
  const reg = (): Checklist | undefined => banco.listar('checklists')[0];
  const l = (): LinhaProducao => banco.listar('linhas')[0];
  /** Respostas "Sim" para todos os itens que valem (com os prazos preenchidos). */
  const tudoSim = (tipo: string, contrato = 'sim', natureza = '') =>
    Object.fromEntries(
      itensDaLista(categoria, { tipo, contrato: contrato as Checklist['contrato'], natureza_tic: natureza as Checklist['natureza_tic'] }).map((i) => [
        i.codigo,
        i.campos.length ? { r: 'Sim', j: '', c: Object.fromEntries(i.campos.map((c) => [c.chave, '30 dias'])) } : { r: 'Sim', j: '' },
      ]),
    );
  return { banco, pedir, linhaComo, reg, l, tudoSim };
}

const ANA = { nome: 'Ana', areas: ['DAPC'] };
const BETO = { nome: 'Beto', areas: ['DAPC'] };
const COORD = { nome: 'Coordenação', coordena: true };

describe('catálogo igual no servidor e na tela', () => {
  it('tipos e itens', () => {
    expect(checklist.TIPOS_CHECKLIST).toEqual([...TIPOS_CHECKLIST]);
    expect(checklist.CATALOGO_CHECKLIST).toEqual(CATALOGO_CHECKLIST);
    expect(new Set(CATALOGO_CHECKLIST.map((i) => i.codigo)).size).toBe(CATALOGO_CHECKLIST.length);
    for (const i of CATALOGO_CHECKLIST) for (const t of i.tipos) expect(TIPOS_CHECKLIST, i.codigo).toContain(t);
  });

  it('os itens se ajustam ao tipo e ao objeto', () => {
    const codigos = (categoria: string, tipo: string, natureza = '') => itensDaLista(categoria, { tipo, contrato: 'sim', natureza_tic: natureza as Checklist['natureza_tic'] }).map((i) => i.codigo);
    expect(codigos('Serviços', 'Pregão Eletrônico')).toContain('ETP-06');
    expect(codigos('Serviços', 'Pregão Eletrônico')).not.toContain('ETP-07');
    expect(codigos('Aquisição', 'Pregão Eletrônico')).toContain('ETP-07');
    expect(codigos('Aquisição', 'Pregão Eletrônico')).not.toContain('ATA-01');
    expect(codigos('Aquisição', 'Pregão Eletrônico SRP')).toEqual(expect.arrayContaining(['ATA-01', 'ATA-02']));
    expect(codigos('Serviços', 'Dispensa Eletrônica (valor)')).toContain('TR-07');
    expect(codigos('Serviços', 'Dispensa sem disputa')).not.toContain('TR-07');
    expect(codigos('Serviços', 'Pregão Eletrônico')).toContain('SAD-03');
    expect(codigos('Serviços', 'Pregão Eletrônico')).toContain('DCCA-02');
    const semContrato = itensDaLista('Serviços', { tipo: 'Pregão Eletrônico', contrato: 'nao', natureza_tic: '' }).map((i) => i.codigo);
    expect(semContrato.some((c) => c.startsWith('DCCA'))).toBe(false);
    expect(codigos('Serviços', 'Dispensa (Fundação de Apoio)')).toEqual(expect.arrayContaining(['FUN-01', 'FUN-02', 'FUN-03']));
    expect(codigos('Serviços', 'Credenciamento')).not.toContain('FUN-01');
    // TIC: até escolher compra ou serviço, nenhum dos dois itens aparece
    expect(codigos('TIC', 'Pregão Eletrônico')).not.toContain('ETP-06');
    expect(codigos('TIC', 'Pregão Eletrônico', 'Compra')).toContain('ETP-07');
  });

  it('sugestões: tipo pela modalidade e contrato pelo caminho', () => {
    expect(tipoSugerido('Pregão')).toBe('Pregão Eletrônico');
    expect(tipoSugerido('Pregão (SRP)')).toBe('Pregão Eletrônico SRP');
    expect(tipoSugerido('Dispensa (valor)')).toBe('Dispensa Eletrônica (valor)');
    expect(tipoSugerido('Dispensa (demais)')).toBe('Dispensa Eletrônica (demais)');
    expect(tipoSugerido('Inexigibilidade')).toBe('');
    expect(tipoSugerido('')).toBe('');
    expect(contratoSugerido('empenho')).toBe('nao');
    expect(contratoSugerido('licitacao')).toBe('sim');
    expect(contratoSugerido('srp')).toBe('');
  });

  it('papel na tela igual ao do servidor', () => {
    const f = { integrante_titular: 'Ana', integrante_suplente: 'Beto' } as Ficha;
    const u = (nome: string, areas: string[] = [], nivel = 'usuario') => ({ nome, areas, nivel, poderes: { coordena: nivel === 'coordenacao' } }) as unknown as Usuario;
    expect(papelNoChecklist(u('Ana', ['DAPC']), f)).toBe('Titular');
    expect(papelNoChecklist(u('Beto', ['DAPC']), f)).toBe('Suplente');
    expect(papelNoChecklist(u('Carla', ['CCA']), f)).toBe('CCA');
    expect(papelNoChecklist(u('Duda', ['DAPC']), f)).toBe('');
    expect(papelNoChecklist(u('Eva', [], 'coordenacao'), f)).toBe('Coordenação');
  });
});

describe('quem edita', () => {
  it('titular, suplente, CCA e Coordenação editam; os demais não', () => {
    const { pedir } = ambiente();
    expect(pedir(ANA, 'salvar', { tipo: 'Pregão Eletrônico' }).ok).toBe(true);
    expect(pedir(BETO, 'salvar', { tipo: 'Pregão Eletrônico' }).ok).toBe(true);
    expect(pedir({ nome: 'Carla', areas: ['CCA'] }, 'salvar', {}).ok).toBe(true);
    expect(pedir(COORD, 'salvar', {}).ok).toBe(true);
    expect(pedir({ nome: 'Duda', areas: ['DAPC'] }, 'salvar', {}).codigo).toBe(403);
    expect(pedir({ nome: 'Eva', areas: ['DILIC'] }, 'salvar', {}).codigo).toBe(403);
  });

  it('o histórico guarda a última edição de cada pessoa', () => {
    const { pedir, reg } = ambiente();
    pedir(ANA, 'salvar', {});
    pedir(ANA, 'salvar', {});
    pedir(BETO, 'salvar', {});
    expect(reg()!.historico.map((h) => `${h.nome} ${h.papel} ${h.acao}`)).toEqual(['Ana Titular edição', 'Beto Suplente edição']);
  });
});

describe('gravar e concluir', () => {
  it('guarda só códigos do catálogo e respostas válidas; justificativa só no "Não"', () => {
    const { pedir, reg } = ambiente();
    pedir(ANA, 'salvar', {
      tipo: 'Inventado', contrato: 'talvez',
      respostas: { 'EQP-01': { r: 'Sim', j: 'sobra' }, 'ETP-01': { r: 'Não', j: '  sem menção ' }, 'XX-99': { r: 'Sim', j: '' }, 'ETP-02': { r: 'Talvez', j: '' } },
    });
    const r = reg()!;
    expect(r.tipo).toBe('');
    expect(r.contrato).toBe('');
    expect(r.respostas).toEqual({ 'EQP-01': { r: 'Sim', j: '' }, 'ETP-01': { r: 'Não', j: 'sem menção' } });
  });

  it('os prazos da DCCA: obrigatórios no "Sim", guardados e levados à cópia congelada', () => {
    const { pedir, reg, tudoSim } = ambiente();
    const respostas = tudoSim('Pregão Eletrônico');
    // Sem o prazo de reequilíbrio, não conclui
    const incompleta = { ...respostas, 'DCCA-02': { r: 'Sim', j: 'sobra', c: { decisao: '30 dias', reequilibrio: ' ', outro: 'x' } } };
    expect(pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: incompleta }).erro).toMatch(/Faltam 1 item: DCCA-02/);
    expect(reg()).toBeUndefined();
    pedir(ANA, 'salvar', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: incompleta });
    expect(reg()!.respostas['DCCA-02']).toEqual({ r: 'Sim', j: '', c: { decisao: '30 dias', reequilibrio: '' } });
    // No "Não", o prazo não fica; a justificativa basta
    pedir(ANA, 'salvar', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: { 'DCCA-01': { r: 'Não', j: 'Sem vigência', c: { vigencia: '12 meses' } } } });
    expect(reg()!.respostas['DCCA-01']).toEqual({ r: 'Não', j: 'Sem vigência' });
    const completa = { ...respostas, 'DCCA-02': { r: 'Sim', j: '', c: { decisao: '30 dias', reequilibrio: '60 dias' } } };
    expect(pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: completa }).ok).toBe(true);
    const doc = reg()!.documento as { blocos: { itens: { codigo: string; campos: { rotulo: string; valor: string }[] }[] }[] };
    const item = doc.blocos.flatMap((b) => b.itens).find((i) => i.codigo === 'DCCA-02')!;
    expect(item.campos.map((c) => c.valor)).toEqual(['30 dias', '60 dias']);
    // Na tela, a mesma regra
    const dcca02 = CATALOGO_CHECKLIST.find((i) => i.codigo === 'DCCA-02')!;
    expect(respostaCompleta({ r: 'Sim', j: '', c: { decisao: '30 dias' } }, dcca02)).toBe(false);
    expect(respostaCompleta({ r: 'Sim', j: '', c: { decisao: '30 dias', reequilibrio: '60' } }, dcca02)).toBe(true);
    expect(respostaCompleta({ r: 'N/A', j: '' }, dcca02)).toBe(true);
  });

  it('concluir exige tipo, contrato, todos os itens e justificativa no "Não"; congela a cópia', () => {
    const { pedir, reg, tudoSim } = ambiente();
    expect(pedir(ANA, 'concluir', {}).erro).toMatch(/tipo/);
    expect(pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico' }).erro).toMatch(/contrato/);
    const respostas = tudoSim('Pregão Eletrônico');
    expect(pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: { ...respostas, 'TR-01': { r: 'Não', j: '' } } }).erro).toMatch(/Faltam 1 item: TR-01/);
    const r = pedir(BETO, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: { ...respostas, 'TR-01': { r: 'Não', j: 'Modelo de 2025' } }, observacoes: 'ok' });
    expect(r.ok).toBe(true);
    expect(reg()!.situacao).toBe('concluido');
    expect(reg()!.concluido_por).toBe('Beto');
    expect(reg()!.papel_conclusao).toBe('Suplente');
    const doc = reg()!.documento as { demanda: { tipo: string; titular: string }; blocos: { titulo: string; itens: { codigo: string; j: string }[] }[]; conclusao: { nome: string } };
    expect(doc.demanda).toMatchObject({ tipo: 'Pregão Eletrônico', titular: 'Ana' });
    expect(doc.blocos.map((b) => b.titulo)).toEqual(['Equipe de planejamento', 'Estudo Técnico Preliminar', 'Termo de Referência', 'SAD (edital e aviso)', 'DCCA (minuta do contrato)']);
    expect(doc.blocos[2].itens.find((i) => i.codigo === 'TR-01')!.j).toBe('Modelo de 2025');
    expect(doc.conclusao.nome).toBe('Beto');
    // Concluída, não se edita; só reabrindo
    expect(pedir(ANA, 'salvar', {}).erro).toMatch(/Reabra/);
    expect(pedir(ANA, 'concluir', {}).erro).toMatch(/já está concluída/);
    expect(pedir({ nome: 'Duda', areas: ['DAPC'] }, 'reabrir').codigo).toBe(403);
    expect(pedir(ANA, 'reabrir').ok).toBe(true);
    expect(reg()!.situacao).toBe('preenchimento');
    expect(reg()!.respostas['TR-01'].j).toBe('Modelo de 2025');
    expect(reg()!.historico.map((h) => h.acao)).toEqual(['conclusão', 'reabertura']);
  });

  it('a tela calcula o progresso e o que falta como o servidor', () => {
    const d = { tipo: 'Pregão Eletrônico', contrato: 'sim' as const, natureza_tic: '' as const, respostas: { 'EQP-01': { r: 'Sim' as const, j: '' }, 'ETP-01': { r: 'Não' as const, j: '' } }, observacoes: '' };
    expect(progresso('Serviços', d)).toEqual({ feitos: 1, total: itensDaLista('Serviços', d).length });
    expect(faltaParaConcluir('Serviços', d)).toMatch(/^Faltam/);
    expect(faltaParaConcluir('Serviços', { ...d, tipo: '' })).toMatch(/tipo/);
    expect(faltaParaConcluir('TIC', d)).toMatch(/TIC/);
  });
});

describe('ligação com a Linha de produção', () => {
  it('concluir marca "Lista de verificação" no Planejamento; reabrir desmarca', () => {
    const { pedir, linhaComo, l, tudoSim, banco } = ambiente();
    linhaComo(COORD, 'registrar', { contratacao: 'c1', caminho: 'licitacao', etapa: 2, desde: '2026-11-02' });
    const r = pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: tudoSim('Pregão Eletrônico') });
    expect(r.marcou_linha).toBe(true);
    expect(l().itens.lista).toMatchObject({ situacao: 'feito', por: 'Ana', incluido_em: HOJE });
    expect(banco.listar('linha_historico').some((h: { item: string; motivo: string }) => h.item === 'lista' && h.motivo === 'CheckList concluído')).toBe(true);
    expect(pedir(ANA, 'reabrir').desmarcou_linha).toBe(true);
    expect(l().itens.lista).toBeUndefined();
  });

  it('não mexe em item já marcado à mão, nem antes do Planejamento', () => {
    const a = ambiente();
    a.linhaComo(COORD, 'registrar', { contratacao: 'c1', caminho: 'licitacao', etapa: 2, desde: '2026-11-02' });
    a.linhaComo(COORD, 'marcar', { id: 'c1#1', etapa: 2, item: 'lista', situacao: 'feito' });
    expect(a.pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: a.tudoSim('Pregão Eletrônico') }).marcou_linha).toBe(false);
    a.pedir(ANA, 'reabrir');
    expect(a.l().itens.lista).toMatchObject({ situacao: 'feito', por: 'Coordenação' });

    const b = ambiente();
    b.linhaComo(COORD, 'registrar', { contratacao: 'c1', caminho: 'licitacao', etapa: 1, desde: '2026-11-02' });
    expect(b.pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: b.tudoSim('Pregão Eletrônico') }).marcou_linha).toBe(false);
    expect(b.l().itens.lista).toBeUndefined();
  });

  it('o último item que faltava conclui o Planejamento sozinho', () => {
    const { pedir, linhaComo, l, tudoSim, banco } = ambiente();
    linhaComo(COORD, 'registrar', { contratacao: 'c1', caminho: 'licitacao', etapa: 2, desde: '2026-11-02' });
    const itens = Object.fromEntries(['etp', 'mapa', 'pesquisa', 'dotacao', 'tr', 'analise', 'autoriza_etp_tr', 'autoriza_contratacao'].map((k) => [k, { situacao: 'feito', em: HOJE, por: 'x', motivo: '' }]));
    banco.gravar('linhas', { ...l(), itens });
    const r = pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: tudoSim('Pregão Eletrônico') });
    expect(r.automaticas).toEqual([{ de: 2, para: 3 }]);
    expect(l().etapa).toBe(3);
  });
});
