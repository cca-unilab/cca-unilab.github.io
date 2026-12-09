// CheckList da DAPC (03/12/2026): backend/checklist_nucleo.js (regras e permissões no servidor), a marcação do item
// "Lista de verificação" da Linha de produção (linha_nucleo.js) e dominio/checklist.ts (tela).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { CATALOGO_CHECKLIST, contratoSugerido, faltaParaConcluir, itensDaLista, papelNoChecklist, progresso, respostaCompleta, TIPOS_CHECKLIST, tipoSugerido, camposDaResposta, precisaJustificativa, modeloDoContrato } from '../dominio/checklist';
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
  /**
   * Resposta válida para todos os itens que valem: a resposta comum (ou a primeira opção), com os campos preenchidos e
   * justificativa quando pedida. O modelo de contrato vem da categoria.
   */
  const tudoSim = (tipo: string, contrato = 'sim', natureza = '') => {
    const modelo = modeloDoContrato(categoria, natureza);
    const lista = itensDaLista(categoria, { tipo, contrato: contrato as Checklist['contrato'], natureza_tic: natureza as Checklist['natureza_tic'] });
    return Object.fromEntries(
      lista.map((i) => {
        const r = i.opcoes.length ? i.comum[modelo] ?? i.opcoes[0] : '';
        const c = Object.fromEntries(camposDaResposta(i, r).map((campo) => [campo.chave, campo.opcoes[0] ?? '30 dias']));
        return [i.codigo, { r, j: precisaJustificativa(i, r, modelo) ? 'Motivo' : '', ...(Object.keys(c).length ? { c } : {}) }];
      }),
    );
  };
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
    // Roteiro da SAD (dez/2026): critério de julgamento definido no TR só na dispensa por valor
    expect(codigos('Serviços', 'Dispensa Eletrônica (valor)')).toContain('SAD-07');
    expect(codigos('Serviços', 'Dispensa Eletrônica (demais)')).not.toContain('SAD-07');
    expect(codigos('Serviços', 'Dispensa sem disputa')).not.toContain('SAD-07');
    // Cota reservada e local de entrega só em compras; instrumento substituto só sem contrato; abrangência da IRP só no SRP
    expect(codigos('Aquisição', 'Pregão Eletrônico')).toEqual(expect.arrayContaining(['SAD-08', 'SAD-11']));
    expect(codigos('Serviços', 'Pregão Eletrônico')).not.toContain('SAD-08');
    expect(codigos('Serviços', 'Pregão Eletrônico')).not.toContain('SAD-12');
    expect(itensDaLista('Serviços', { tipo: 'Pregão Eletrônico', contrato: 'nao', natureza_tic: '' }).map((i) => i.codigo)).toContain('SAD-12');
    expect(codigos('Aquisição', 'Pregão Eletrônico SRP')).toContain('ATA-03');
    expect(codigos('Aquisição', 'Pregão Eletrônico')).not.toContain('ATA-03');
    // Cota não aplicada pede justificativa; margem de preferência pede resolução, tipo e percentuais
    const cota = CATALOGO_CHECKLIST.find((i) => i.codigo === 'SAD-08')!;
    expect(respostaCompleta({ r: 'Não aplicada', j: '' }, cota, 'Compras')).toBe(false);
    expect(respostaCompleta({ r: 'Não aplicada', j: 'Justificada no item 4.3 do TR' }, cota, 'Compras')).toBe(true);
    const margem = CATALOGO_CHECKLIST.find((i) => i.codigo === 'SAD-10')!;
    expect(respostaCompleta({ r: 'Não há margem', j: '' }, margem, '')).toBe(true);
    expect(respostaCompleta({ r: 'Há margem', j: '', c: { resolucao: 'CIIA 1/2025, itens 2 e 3', tipo: 'Normal', percentual: '' } }, margem, '')).toBe(false);
    expect(respostaCompleta({ r: 'Há margem', j: '', c: { resolucao: 'CIIA 1/2025, itens 2 e 3', tipo: 'Normal', percentual: '10%' } }, margem, '')).toBe(false);
    expect(respostaCompleta({ r: 'Há margem', j: '', c: { resolucao: 'CIIA 1/2025, itens 2 e 3', tipo: 'Normal', percentual: '10%', grupo: 'Item desagrupado' } }, margem, '')).toBe(true);
    // Roteiro da SAD, 2ª versão (09/12/2026): TIC só na categoria TIC; mão de obra só em serviços; anexos do instrumento
    // substituto só nas dispensas sem contrato; a numeração saiu do TR (TR-02) para a SAD (SAD-15)
    expect(codigos('TIC', 'Pregão Eletrônico', 'Compra')).toContain('SAD-24');
    expect(codigos('Aquisição', 'Pregão Eletrônico')).not.toContain('SAD-24');
    expect(codigos('Serviços', 'Pregão Eletrônico')).toEqual(expect.arrayContaining(['SAD-21', 'SAD-22', 'SAD-23']));
    expect(codigos('Aquisição', 'Pregão Eletrônico')).not.toContain('SAD-21');
    const semContratoAq = (tipo: string) => itensDaLista('Aquisição', { tipo, contrato: 'nao', natureza_tic: '' }).map((i) => i.codigo);
    expect(semContratoAq('Dispensa sem disputa')).toContain('SAD-19');
    expect(semContratoAq('Pregão Eletrônico')).not.toContain('SAD-19');
    expect(codigos('Aquisição', 'Pregão Eletrônico')).toEqual(expect.arrayContaining(['SAD-14', 'SAD-15', 'SAD-16', 'SAD-17', 'SAD-18', 'SAD-20']));
    expect(codigos('Aquisição', 'Pregão Eletrônico')).not.toContain('TR-02');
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

  it('DCCA por inciso: modelo pelo objeto, números do modelo, prazos e Manter/Excluir com justificativa fora do comum', () => {
    const lista = (categoria: string, natureza = '') =>
      itensDaLista(categoria, { tipo: 'Pregão Eletrônico', contrato: 'sim', natureza_tic: natureza as Checklist['natureza_tic'] }).map((i) => i.codigo);
    expect(modeloDoContrato('Aquisição', '')).toBe('Compras');
    expect(modeloDoContrato('Serviços', '')).toBe('Serviços');
    expect(modeloDoContrato('TIC', 'Compra')).toBe('Compras');
    // TIC sem compra/serviço: só os incisos comuns aos dois modelos
    expect(lista('TIC')).toContain('OBR-01');
    expect(lista('TIC')).not.toContain('OBR-09');
    expect(lista('Aquisição')).toEqual(expect.arrayContaining(['OBR-09', 'OBR-12']));
    expect(lista('Aquisição')).not.toContain('OBR-13');
    expect(lista('Serviços')).toEqual(expect.arrayContaining(['OBR-13', 'OBR-16']));
    expect(lista('TIC', 'Serviço')).toContain('OBR-16');
    const prazo = CATALOGO_CHECKLIST.find((i) => i.codigo === 'DCCA-03')!;
    expect(prazo.refs).toEqual({ Compras: '8.1.8.1', 'Serviços': '8.1.10.1' });
    // Alocar empregados (9.15): no modelo de compras o comum é excluir; manter pede justificativa
    const alocar = CATALOGO_CHECKLIST.find((i) => i.codigo === 'OBR-02')!;
    expect(respostaCompleta({ r: 'Excluir', j: '' }, alocar, 'Compras')).toBe(true);
    expect(respostaCompleta({ r: 'Manter', j: '' }, alocar, 'Compras')).toBe(false);
    expect(respostaCompleta({ r: 'Manter', j: 'Há instalação' }, alocar, 'Compras')).toBe(true);
    expect(respostaCompleta({ r: 'Manter', j: '' }, alocar, 'Serviços')).toBe(true);
    // Prazo: item só de campos
    expect(respostaCompleta({ r: '', j: '', c: { prazo: ' ' } }, prazo, 'Compras')).toBe(false);
    expect(respostaCompleta({ r: '', j: '', c: { prazo: '30 dias' } }, prazo, 'Compras')).toBe(true);

    const { pedir, reg, tudoSim } = ambiente('Aquisição');
    const respostas = { ...tudoSim('Pregão Eletrônico'), 'OBR-02': { r: 'Manter', j: '' } };
    expect(pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas }).erro).toMatch(/Faltam 1 item: OBR-02/);
    // O servidor guarda só o que vale: sem resposta inventada, sem campo de outra resposta, prazo vazio descartado
    pedir(ANA, 'salvar', {
      tipo: 'Pregão Eletrônico', contrato: 'sim',
      respostas: { 'DCCA-01': { r: 'Talvez', j: '' }, 'DCCA-02': { r: 'Ratifico', j: 'sobra' }, 'DCCA-03': { r: 'x', j: '', c: { prazo: '' } }, 'DCCA-04': { r: '', j: '', c: { prazo: '60 dias', outro: 'x' } } },
    });
    expect(reg()!.respostas).toEqual({ 'DCCA-02': { r: 'Ratifico', j: '' }, 'DCCA-04': { r: '', j: '', c: { prazo: '60 dias' } } });

    expect(pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'sim', respostas: { ...respostas, 'OBR-02': { r: 'Manter', j: 'Há instalação' } } }).ok).toBe(true);
    const doc = reg()!.documento as { demanda: { modelo_contrato: string }; blocos: { itens: { codigo: string; ref: string; r: string; campos: { valor: string }[] }[] }[] };
    const itens = doc.blocos.flatMap((b) => b.itens);
    expect(doc.demanda.modelo_contrato).toMatch(/^Compras/);
    expect(itens.find((i) => i.codigo === 'DCCA-03')).toMatchObject({ ref: '8.1.8.1', campos: [{ valor: '30 dias' }] });
    expect(itens.find((i) => i.codigo === 'OBR-02')).toMatchObject({ ref: '9.15', r: 'Manter' });
  });

  it('ME/EPP afastado exige inciso do art. 10 e itens (sem justificativa)', () => {
    const memepp = CATALOGO_CHECKLIST.find((i) => i.codigo === 'SAD-03')!;
    const inciso = memepp.campos.find((c) => c.chave === 'inciso')!.opcoes[0];
    expect(inciso).toMatch(/^I – /);
    expect(respostaCompleta({ r: 'Afastado', j: '', c: { itens_afastado: '1 a 4' } }, memepp, '')).toBe(false);
    expect(respostaCompleta({ r: 'Afastado', j: '', c: { inciso, itens_afastado: '' } }, memepp, '')).toBe(false);
    // Sem justificativa (decidido em 04/12/2026): bastam o inciso e os itens
    expect(respostaCompleta({ r: 'Afastado', j: '', c: { inciso, itens_afastado: '1 a 4' } }, memepp, '')).toBe(true);
    expect(respostaCompleta({ r: 'Aplicado', j: '', c: { itens_aplicado: 'todos' } }, memepp, '')).toBe(true);
    const { pedir, reg } = ambiente();
    pedir(ANA, 'salvar', { respostas: { 'SAD-03': { r: 'Afastado', j: 'Motivo', c: { inciso: 'V – inventado', itens_afastado: '2', itens_aplicado: 'x' } } } });
    expect(reg()!.respostas['SAD-03']).toEqual({ r: 'Afastado', j: '', c: { inciso: '', itens_afastado: '2' } });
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
    expect(doc.blocos.map((b) => b.titulo)).toEqual(['Equipe de planejamento', 'Estudo Técnico Preliminar', 'Termo de Referência', 'SAD (edital e aviso)', 'DCCA (minuta do contrato)', 'DCCA (obrigações do contratado)']);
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

describe('relatório (PDF) da lista concluída', () => {
  it('sai da cópia congelada, com as seções da SAD e da DCCA, o resumo das obrigações e quem mais preencheu', () => {
    const { banco, pedir, tudoSim } = ambiente('Aquisição');
    const relatorio = () => checklist.relatorioDoChecklist({ banco }, { contratacao: 'c1' });
    expect(relatorio().ok).toBe(false); // ainda não existe
    const respostas = tudoSim('Pregão Eletrônico SRP');
    pedir(BETO, 'salvar', { tipo: 'Pregão Eletrônico SRP', contrato: 'sim', respostas });
    expect(relatorio().erro).toMatch(/concluída/); // em preenchimento: sem PDF
    expect(pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico SRP', contrato: 'sim', respostas, observacoes: 'Dados <pessoais>' }).ok).toBe(true);

    const r = relatorio();
    expect(r.ok).toBe(true);
    expect(r.nome).toBe('CheckList PGC 12-2026.pdf');
    const html: string = r.html;
    expect(html).toContain('Coordenação de Contratações e Aquisições – CCA');
    // Ordem das seções; a Ata fica na parte da SAD
    const pos = ['1. Identificação', '2. Para a SAD', 'ATA DE REGISTRO DE PREÇOS', '3. Para a DCCA', '4. Verificações do planejamento', '5. Observações'].map((t) => html.indexOf(t));
    expect(pos).not.toContain(-1);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    expect(html).toContain('modelo de Compras (AGU, dezembro/2025)');
    expect(html).toContain('manter 9.24 a 9.26 e 9.28 · excluir 9.14 a 9.23 e 9.27');
    expect(html).toContain('8.1.8.1');
    expect(html).toContain('Prazo de vigência: 30 dias'); // sem o exemplo do rótulo
    expect(html).toContain('Sim · modelo Compras (AGU, dezembro/2025)');
    expect(html).toContain('Dados &lt;pessoais&gt;'); // texto escapado
    expect(html).toContain('03/12/2026 09:00'); // horário de Fortaleza
    expect(html).toContain('Também preencheram: Beto (suplente)');
    // Sem contrato: sem a parte da DCCA
    pedir(ANA, 'reabrir');
    pedir(ANA, 'concluir', { tipo: 'Pregão Eletrônico', contrato: 'nao', respostas: tudoSim('Pregão Eletrônico', 'nao') });
    expect(relatorio().html).not.toContain('Para a DCCA');
    expect(relatorio().html).toContain('3. Verificações do planejamento');
  });
});
