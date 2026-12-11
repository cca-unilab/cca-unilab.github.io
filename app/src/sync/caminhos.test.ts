// Caminhos e itens editáveis da Linha de produção (Cadastros → "Documentos e marcos" e "Caminhos", 11/12/2026):
// backend/linha_nucleo.js (aplicarCatalogoLinha, salvarItemLinha, salvarCaminhoLinha, ajustarLinhasAoCaminho) e dominio/linha.ts.
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';
import { aplicarCatalogo, CAMINHOS, caminhosCadastrados, COLUNAS, ITENS, itensDaEtapa, LISTA_CAMINHOS, prontaParaConcluir, rotuloItem } from '../dominio/linha';
import { regraDoItem } from '../dominio/pistas';
import { fichaPadrao } from '../dominio/fichas';
import type { Cadastro, Contratacao, Ficha, LinhaProducao } from '../dominio/tipos';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const servidor = require('../../../backend/linha_nucleo.js');
const fichasServidor = require('../../../backend/fichas_nucleo.js');
const cadastrosServidor = require('../../../backend/cadastros_nucleo.js');

const HOJE = '2026-12-11';

afterEach(() => {
  servidor.aplicarCatalogoLinha([]);
  aplicarCatalogo([]);
});

/* ---------------- As regras fixas de antes (até 11/12/2026), para comparar ---------------- */

const DILIC_SAD = ['DILIC', 'SAD'];
const ANTIGOS: Record<string, { etapas: number[]; disputa: boolean }> = {
  a_definir: { etapas: [1, 2], disputa: false },
  licitacao: { etapas: [1, 2, 3, 4, 5, 6, 7, 8], disputa: true },
  srp: { etapas: [1, 2, 3, 4, 5, 6, 8], disputa: true },
  dispensa_eletronica: { etapas: [1, 2, 3, 6, 7, 8], disputa: true },
  direta: { etapas: [1, 2, 3, 4, 5, 6, 7, 8], disputa: false },
  empenho: { etapas: [1, 2, 6, 7, 8], disputa: false },
};
const FECHO_ANTIGO: Record<string, string> = {
  a_definir: '', licitacao: 'Contrato assinado', direta: 'Contrato assinado', srp: 'Ata assinada', empenho: 'Extrato do empenho publicado',
  dispensa_eletronica: 'Contrato assinado ou, só com empenho, extrato publicado',
};

function itensAntigos(caminho: string, etapa: number) {
  const c = ANTIGOS[caminho];
  const item = (chave: string, rotulo: string, areas: string[], essencial = false, extras: object = {}) => ({ chave, rotulo, areas, essencial, ...extras });
  const trFinal = item('tr_final', 'TR final (sem marcações)', ['DAPC'], true);
  const temAjustes = c.etapas.includes(5);
  switch (etapa) {
    case 1:
      return [item('dfd', 'DFD', ['CCA'], false, { opcional: true, tambem: ['DAPC'] }), item('portaria', 'Portaria da equipe de planejamento publicada', ['CCA'], true, { tambem: ['DAPC'] })];
    case 2:
      return [
        item('etp', 'ETP', ['DAPC']), item('modalidade', 'Modalidade definida', ['CCA', 'DAPC'], true), item('mapa', 'Mapa de riscos', ['DAPC']),
        item('pesquisa', 'Pesquisa de preços', ['DAPC']), item('dotacao', 'Dotação orçamentária', ['DAPC']), item('tr', 'TR minuta (com as marcações da AGU)', ['DAPC']),
        item('analise', 'Análise da instrução', ['DAPC'], false, { dispensavel: true }),
        ...(temAjustes || caminho === 'a_definir' ? [] : [trFinal]),
        item('lista', 'Lista de verificação', ['DAPC']), item('autoriza_etp_tr', 'Autorização do ETP/TR', ['DAPC']),
        item('autoriza_contratacao', 'Autorização da contratação (PROADI ou Reitoria)', ['DAPC']),
      ].filter((i) => i.chave !== 'dotacao' || caminho !== 'srp');
    case 3:
      return [
        ...(c.disputa ? [item('minuta_edital', 'Minuta do edital ou aviso', DILIC_SAD)] : []),
        item('minuta_contrato', caminho === 'srp' ? 'Minuta da ata' : 'Minuta do contrato', ['DCCA']),
        ...(caminho === 'srp' ? [item('contrato_srp', 'Minuta do contrato', ['DCCA'], false, { opcional: true })] : []),
      ];
    case 4:
      return [item('parecer', 'Parecer da AGU ou Atestado de Conformidade', ['CCA'], true)];
    case 5:
      return [item('manifestacao', 'Manifestação da CCA sobre os ajustes', ['CCA']), trFinal, item('minutas_revistas', 'Minutas revistas', ['DCCA'])];
    case 6:
      return c.disputa
        ? [item('publicado', 'Edital ou aviso publicado', DILIC_SAD), item('sessao', 'Sessão realizada', DILIC_SAD), item('homologacao', 'Homologação com item vencedor', DILIC_SAD, true), item('valor', 'Valor homologado lançado na ficha', DILIC_SAD)]
        : [item('publicacao', 'Autorização publicada no PNCP', DILIC_SAD, true)];
    case 7:
      return [item('nota', 'Nota de empenho emitida', ['DCCA'], true)];
    case 8:
      return [item('fecho', FECHO_ANTIGO[caminho], ['DCCA'], true)];
    default:
      return [];
  }
}

function regraAntiga(chave: string, caminho: string) {
  switch (chave) {
    case 'etp': case 'mapa': case 'pesquisa': case 'dotacao': case 'autoriza_etp_tr': case 'tr': case 'minuta_edital':
      return { pistas: [chave], quando: 'antes', duvida: false };
    case 'lista':
      return { pistas: ['lista'], quando: 'antes', duvida: true };
    case 'dfd':
      return { pistas: ['dfd'], quando: '', duvida: false };
    case 'minuta_contrato':
      return { pistas: [caminho === 'srp' ? 'minuta_ata' : 'minuta_contrato'], quando: 'antes', duvida: false };
    case 'contrato_srp':
      return { pistas: ['minuta_contrato'], quando: 'antes', duvida: false };
    case 'parecer': case 'nota':
      return { pistas: [chave], quando: '', duvida: false };
    case 'manifestacao':
      return { pistas: ['manifestacao'], quando: 'depois', duvida: false };
    case 'minutas_revistas':
      return { pistas: ['minuta_contrato', 'minuta_ata'], quando: 'depois', duvida: false };
    case 'tr_final':
      return { pistas: ['tr'], quando: 'depois', duvida: true, semPrimeira: true };
    case 'autoriza_contratacao':
      return { pistas: ['autoriza_contratacao'], quando: 'antes', duvida: true };
    case 'portaria': case 'publicado': case 'sessao': case 'homologacao': case 'publicacao':
      return { pistas: [chave], quando: '', duvida: true };
    case 'fecho':
      if (caminho === 'srp') return { pistas: ['ata'], quando: '', duvida: true };
      if (caminho === 'empenho') return { pistas: ['extrato'], quando: '', duvida: true };
      return { pistas: caminho === 'dispensa_eletronica' ? ['contrato', 'extrato'] : ['contrato'], quando: '', duvida: true };
    default:
      return null;
  }
}

describe('os 5 caminhos de antes continuam idênticos', () => {
  it('mesmas etapas e mesmas listas, no servidor e na tela', () => {
    expect(Object.keys(servidor.CAMINHOS_LINHA)).toEqual(Object.keys(ANTIGOS));
    for (const [c, antigo] of Object.entries(ANTIGOS)) {
      expect(servidor.CAMINHOS_LINHA[c].etapas, c).toEqual(antigo.etapas);
      expect(CAMINHOS[c].etapas, c).toEqual(antigo.etapas);
      for (const e of antigo.etapas) {
        expect(servidor.itensDaEtapa(c, e), `${c} ${e}`).toEqual(itensAntigos(c, e));
        expect(itensDaEtapa(c, e), `${c} ${e}`).toEqual(itensAntigos(c, e));
      }
    }
    expect(LISTA_CAMINHOS).toEqual(['licitacao', 'srp', 'dispensa_eletronica', 'direta', 'empenho']);
  });

  it('mesmas pistas do SEI para cada item, no servidor e na tela', () => {
    const chaves = [...Object.keys(servidor.ITENS_LINHA), 'desconhecido'];
    for (const c of Object.keys(ANTIGOS)) {
      for (const k of chaves) {
        expect(servidor.regraDoItemSei(k, c), `${c} ${k}`).toEqual(regraAntiga(k, c));
        expect(regraDoItem(k, c), `${c} ${k}`).toEqual(regraAntiga(k, c));
      }
    }
  });

  it('as pistas dos itens existem no SEI', () => {
    const doSei = require('../../../backend/sei_nucleo.js');
    const reconhecidas = new Set(doSei.REGRAS_PISTAS_SEI.map((r: { pista: string }) => r.pista));
    servidor.PISTAS_LINHA.forEach((p: string) => expect(reconhecidas.has(p), p).toBe(true));
    for (const d of Object.values(servidor.ITENS_PADRAO_LINHA) as { pistas: string[] }[]) d.pistas.forEach((p) => expect(servidor.PISTAS_LINHA).toContain(p));
  });
});

/* ---------------- Cadastro ---------------- */

const contratacao = (id: string): Contratacao => ({ id, pgc: '88/2026', ano: 2026, objeto: 'Van', situacao_pncp: 'no_plano' }) as Contratacao;

function ambiente() {
  const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  const banco = nucleo.bancoDeTabelas(tabelas, 'R1');
  const c = contratacao('c1');
  banco.gravar('contratacoes', { ...c, criado_em: 'T', atualizado_em: 'T' });
  banco.gravar('fichas', { ...fichaPadrao(c), criado_em: 'T', atualizado_em: 'T', prioridade: 2, ordem: 1, status: '1 - Em planejamento' } as Ficha);
  let n = 0;
  const ctx = (coordena = true) => ({
    banco, coordena, areas: coordena ? [] : ['DAPC'], usuario: coordena ? 'Coordenação' : 'DAPC', agora: `${HOJE}T12:00:00.000Z`, hoje: HOJE,
    novoId: () => `h${++n}`, reposicionar: fichasServidor.reposicionarFichas,
  });
  /** Ação "cadastro", como em backend/cadastros.js. */
  const cadastro = (req: object, coordena = true) => {
    const c2 = { ...ctx(coordena), lerPca: () => [], caminhosValidos: servidor.caminhosAtivosLinha(), caminhosPadrao: servidor.caminhosDaModalidade } as Record<string, unknown>;
    c2.salvarItemLinha = (r: object) => servidor.salvarItemLinha(c2, r);
    c2.salvarCaminhoLinha = (r: object) => servidor.salvarCaminhoLinha(c2, r);
    return cadastrosServidor.executarCadastro(c2, req);
  };
  const linha = (req: object, coordena = true) => servidor.executarLinha(ctx(coordena), req);
  const l = (): LinhaProducao => banco.listar('linhas')[0];
  const f = (): Ficha => banco.listar('fichas')[0];
  /** Os cadastros, como o aparelho os recebe: a tela aplica o mesmo catálogo. */
  const naTela = () => aplicarCatalogo(banco.listar('cadastros') as Cadastro[]);
  return { banco, cadastro, linha, l, f, naTela };
}

/** Etapas de um caminho no formato do pedido, a partir de um caminho existente. */
const etapasDe = (c: string) => Object.fromEntries(servidor.CAMINHOS_LINHA[c].etapas.map((e: number) => [e, servidor.CAMINHOS_LINHA[c].itens[e]]));

/** Adesão a ata: sem Preparação de edital; a minuta do contrato é obrigatória (o caso da Van, 88/2026). */
const ADESAO_ATA = {
  1: [{ chave: 'dfd', nivel: 'opcional' }, { chave: 'portaria', nivel: 'essencial' }],
  2: [{ chave: 'etp', nivel: 'obrigatorio' }, { chave: 'modalidade', nivel: 'essencial' }, { chave: 'pesquisa', nivel: 'obrigatorio' }, { chave: 'tr_final', nivel: 'essencial' }],
  3: [{ chave: 'minuta_contrato', nivel: 'obrigatorio' }],
  4: [{ chave: 'parecer', nivel: 'essencial' }],
  7: [{ chave: 'nota', nivel: 'essencial' }],
  8: [{ chave: 'fecho', nivel: 'essencial', rotulo: 'Contrato assinado' }],
};

describe('aba Caminhos', () => {
  it('só a Coordenação cadastra', () => {
    const a = ambiente();
    expect(a.cadastro({ op: 'caminho_linha', nome: 'Adesão a ata', etapas: ADESAO_ATA }, false)).toMatchObject({ ok: false, codigo: 403 });
    expect(a.cadastro({ op: 'item_linha', nome: 'Ofício de adesão', areas: ['CCA'] }, false)).toMatchObject({ ok: false, codigo: 403 });
  });

  it('cria um caminho novo, com chave pelo nome; a tela e o servidor veem igual', () => {
    const a = ambiente();
    const r = a.cadastro({ op: 'caminho_linha', nome: 'Adesão a ata', descricao: 'Carona em ata de outro órgão', etapas: ADESAO_ATA });
    expect(r).toMatchObject({ ok: true, chave: 'adesao_a_ata', movidos: 0 });
    expect(servidor.CAMINHOS_LINHA.adesao_a_ata.etapas).toEqual([1, 2, 3, 4, 7, 8]);
    expect(servidor.caminhosAtivosLinha()).toContain('adesao_a_ata');
    a.naTela();
    expect(CAMINHOS.adesao_a_ata.etapas).toEqual([1, 2, 3, 4, 7, 8]);
    expect(LISTA_CAMINHOS).toEqual(servidor.caminhosAtivosLinha());
    for (const c of Object.keys(servidor.CAMINHOS_LINHA)) for (const e of COLUNAS) expect(itensDaEtapa(c, e), `${c} ${e}`).toEqual(servidor.itensDaEtapa(c, e));
    // Nome repetido (sem acento e maiúsculas contam igual)
    expect(a.cadastro({ op: 'caminho_linha', nome: 'ADESAO A ATA', etapas: ADESAO_ATA })).toMatchObject({ ok: false });
  });

  it('regras fixas: Abertura, Planejamento e Formalização; modalidade, parecer e fecho essenciais; item em uma etapa só', () => {
    const a = ambiente();
    const sem = (n: number) => Object.fromEntries(Object.entries(ADESAO_ATA).filter(([e]) => Number(e) !== n));
    for (const n of [1, 2, 8]) expect(a.cadastro({ op: 'caminho_linha', nome: 'Teste', etapas: sem(n) }).erro).toMatch(/Abertura, pelo Planejamento e pela Formalização/);
    expect(a.cadastro({ op: 'caminho_linha', nome: 'Teste', etapas: { ...ADESAO_ATA, 2: [{ chave: 'etp', nivel: 'obrigatorio' }] } }).erro).toMatch(/Modalidade definida/);
    expect(a.cadastro({ op: 'caminho_linha', nome: 'Teste', etapas: { ...ADESAO_ATA, 8: [{ chave: 'fecho', nivel: 'obrigatorio' }] } }).erro).toMatch(/fecho/);
    expect(a.cadastro({ op: 'caminho_linha', nome: 'Teste', etapas: { ...ADESAO_ATA, 4: [{ chave: 'parecer', nivel: 'opcional' }, { chave: 'manifestacao', nivel: 'obrigatorio' }] } }).erro).toMatch(/parecer/);
    expect(a.cadastro({ op: 'caminho_linha', nome: 'Teste', etapas: { ...ADESAO_ATA, 3: [{ chave: 'contrato_srp', nivel: 'opcional' }] } }).erro).toMatch(/não seja opcional/);
    expect(a.cadastro({ op: 'caminho_linha', nome: 'Teste', etapas: { ...ADESAO_ATA, 3: [{ chave: 'etp', nivel: 'obrigatorio' }] } }).erro).toMatch(/mais de uma etapa/);
    expect(a.cadastro({ op: 'caminho_linha', nome: 'Teste', etapas: { ...ADESAO_ATA, 3: [{ chave: 'inventado', nivel: 'obrigatorio' }] } }).erro).toMatch(/desconhecido/);
    expect(a.cadastro({ op: 'caminho_linha', nome: 'Teste', etapas: { ...ADESAO_ATA, 3: [{ chave: 'minuta_contrato', nivel: 'urgente' }] } }).erro).toMatch(/essencial, obrigatório ou opcional/);
    expect(a.cadastro({ op: 'caminho_linha', id: 'caminho:a_definir', nome: 'A definir', etapas: ADESAO_ATA }).ok).toBe(false);
  });

  it('duplicar um caminho padrão dá uma cópia idêntica, com outro nome', () => {
    const a = ambiente();
    expect(a.cadastro({ op: 'caminho_linha', nome: 'Registro de preços (cópia)', etapas: etapasDe('srp') })).toMatchObject({ ok: true, chave: 'registro_de_precos_copia' });
    for (const e of COLUNAS) expect(servidor.itensDaEtapa('registro_de_precos_copia', e)).toEqual(servidor.itensDaEtapa('srp', e));
    expect(servidor.regraDoItemSei('minuta_contrato', 'registro_de_precos_copia')).toEqual(servidor.regraDoItemSei('minuta_contrato', 'srp'));
  });

  it('caminho desativado sai das escolhas e não é aceito em processo novo', () => {
    const a = ambiente();
    a.cadastro({ op: 'caminho_linha', nome: 'Adesão a ata', etapas: ADESAO_ATA });
    a.cadastro({ op: 'caminho_linha', id: 'caminho:adesao_a_ata', nome: 'Adesão a ata', etapas: ADESAO_ATA, situacao: 'inativo' });
    expect(servidor.caminhosAtivosLinha()).not.toContain('adesao_a_ata');
    expect(a.linha({ op: 'registrar', contratacao: 'c1', caminho: 'adesao_a_ata', etapa: 1, desde: '2026-12-01' }).erro).toMatch(/desativado/);
  });

  it('a modalidade aponta para o caminho novo, e a pessoa o escolhe no Planejamento', () => {
    const a = ambiente();
    a.cadastro({ op: 'caminho_linha', nome: 'Adesão a ata', etapas: ADESAO_ATA });
    expect(a.cadastro({ op: 'salvar', tipo: 'modalidade', nome: 'Adesão a Ata Vigente', descricao: '', caminhos: ['adesao_a_ata'] })).toMatchObject({ ok: true });
    a.naTela();
    expect(caminhosCadastrados(a.banco.listar('cadastros'), 'Adesão a Ata Vigente')).toEqual(['adesao_a_ata']);
    a.linha({ op: 'registrar', contratacao: 'c1', caminho: 'a_definir', etapa: 2, desde: '2026-12-01' });
    a.linha({ op: 'marcar', id: 'c1#1', etapa: 2, item: 'etp', situacao: 'feito' });
    expect(a.linha({ op: 'modalidade', id: 'c1#1', etapa: 2, modalidade: 'Adesão a Ata Vigente', caminho: 'srp' }).ok).toBe(false);
    expect(a.linha({ op: 'modalidade', id: 'c1#1', etapa: 2, modalidade: 'Adesão a Ata Vigente', caminho: 'adesao_a_ata' }).ok).toBe(true);
    expect(a.l().caminho).toBe('adesao_a_ata');
  });

  it('o caso da Van: na adesão, a minuta do contrato feita conclui a Preparação', () => {
    const a = ambiente();
    a.cadastro({ op: 'caminho_linha', nome: 'Adesão a ata', etapas: ADESAO_ATA });
    a.linha({ op: 'registrar', contratacao: 'c1', caminho: 'adesao_a_ata', etapa: 3, desde: '2026-12-09' });
    const r = a.linha({ op: 'marcar', id: 'c1#1', etapa: 3, item: 'minuta_contrato', situacao: 'feito' });
    expect(r.automaticas).toEqual([{ de: 3, para: 4 }]);
    expect(a.l().etapa).toBe(4);
  });
});

describe('a mudança vale na hora para os processos (11/12/2026)', () => {
  it('etapa atual retirada do caminho: o processo vai para a seguinte; as marcações ficam', () => {
    const a = ambiente();
    a.cadastro({ op: 'caminho_linha', nome: 'Adesão a ata', etapas: ADESAO_ATA });
    a.linha({ op: 'registrar', contratacao: 'c1', caminho: 'adesao_a_ata', etapa: 3, desde: '2026-12-09' });
    a.banco.gravar('linhas', { ...a.l(), itens: { etp: { situacao: 'feito', em: HOJE, por: 'x', motivo: '' } } });
    const semPreparacao = Object.fromEntries(Object.entries(ADESAO_ATA).filter(([e]) => e !== '3'));
    const r = a.cadastro({ op: 'caminho_linha', id: 'caminho:adesao_a_ata', nome: 'Adesão a ata', etapas: semPreparacao });
    expect(r).toMatchObject({ ok: true, movidos: 1 });
    expect(a.l()).toMatchObject({ etapa: 4, desde: HOJE });
    expect(a.l().itens.etp).toBeTruthy();
    expect(a.f().status).toBe('2 - Preparação');
    const ultimo = a.banco.listar('linha_historico').at(-1);
    expect(ultimo).toMatchObject({ tipo: 'pulo', etapa_de: 3, etapa_para: 4 });
  });

  it('item obrigatório novo na etapa atual: a etapa espera por ele; nada conclui nem reabre sozinho', () => {
    const a = ambiente();
    a.cadastro({ op: 'caminho_linha', nome: 'Adesão a ata', etapas: ADESAO_ATA });
    a.linha({ op: 'registrar', contratacao: 'c1', caminho: 'adesao_a_ata', etapa: 3, desde: '2026-12-09' });
    a.banco.gravar('linhas', { ...a.l(), itens: { minuta_contrato: { situacao: 'feito', em: HOJE, por: 'x', motivo: '' } } });
    a.cadastro({ op: 'caminho_linha', id: 'caminho:adesao_a_ata', nome: 'Adesão a ata', etapas: { ...ADESAO_ATA, 3: [{ chave: 'minuta_contrato', nivel: 'obrigatorio' }, { chave: 'minutas_revistas', nivel: 'obrigatorio' }] } });
    expect(a.l().etapa).toBe(3);
    a.naTela();
    expect(prontaParaConcluir(a.l())).toBe(false);
    expect(a.linha({ op: 'concluir', id: 'c1#1', etapa: 3, data: HOJE }).erro).toMatch(/Minutas revistas/);
  });

  it('suspensa: a etapa muda, o Status fica', () => {
    const a = ambiente();
    a.cadastro({ op: 'caminho_linha', nome: 'Adesão a ata', etapas: ADESAO_ATA });
    a.linha({ op: 'registrar', contratacao: 'c1', caminho: 'adesao_a_ata', etapa: 3, desde: '2026-12-09' });
    a.banco.gravar('fichas', { ...a.f(), status: '5 - Suspenso' });
    a.cadastro({ op: 'caminho_linha', id: 'caminho:adesao_a_ata', nome: 'Adesão a ata', etapas: Object.fromEntries(Object.entries(ADESAO_ATA).filter(([e]) => e !== '3')) });
    expect(a.l().etapa).toBe(4);
    expect(a.f().status).toBe('5 - Suspenso');
  });
});

describe('aba Documentos e marcos', () => {
  it('item novo: chave pelo nome; entra num caminho; o SEI usa as pistas dele', () => {
    const a = ambiente();
    const r = a.cadastro({ op: 'item_linha', nome: 'Aceite do órgão gerenciador', areas: ['DCCA'], tambem: ['CCA', 'DCCA'], pistas: ['ata', 'inventada'], quando: 'antes', duvida: true });
    expect(r).toMatchObject({ ok: true, chave: 'aceite_do_orgao_gerenciador' });
    expect(servidor.ITENS_LINHA.aceite_do_orgao_gerenciador).toMatchObject({ areas: ['DCCA'], tambem: ['CCA'], pistas: ['ata'], sistema: false });
    a.cadastro({ op: 'caminho_linha', nome: 'Adesão a ata', etapas: { ...ADESAO_ATA, 3: [...ADESAO_ATA[3], { chave: 'aceite_do_orgao_gerenciador', nivel: 'obrigatorio' }] } });
    expect(servidor.itensDaEtapa('adesao_a_ata', 3).map((i: { chave: string }) => i.chave)).toEqual(['minuta_contrato', 'aceite_do_orgao_gerenciador']);
    expect(servidor.regraDoItemSei('aceite_do_orgao_gerenciador', 'adesao_a_ata')).toEqual({ pistas: ['ata'], quando: 'antes', duvida: true });
    a.naTela();
    expect(ITENS.aceite_do_orgao_gerenciador.rotulo).toBe('Aceite do órgão gerenciador');
    expect(regraDoItem('aceite_do_orgao_gerenciador', 'adesao_a_ata')).toEqual({ pistas: ['ata'], quando: 'antes', duvida: true });
    expect(rotuloItem('aceite_do_orgao_gerenciador', 'licitacao')).toBe('Aceite do órgão gerenciador');
  });

  it('item do sistema: renomeia, mas não desativa; item em uso num caminho não desativa', () => {
    const a = ambiente();
    expect(a.cadastro({ op: 'item_linha', id: 'item:etp', nome: 'Estudo Técnico Preliminar (ETP)', areas: ['DAPC'], pistas: ['etp'], quando: 'antes', duvida: false })).toMatchObject({ ok: true, chave: 'etp' });
    expect(servidor.itensDaEtapa('licitacao', 2)[0]).toMatchObject({ chave: 'etp', rotulo: 'Estudo Técnico Preliminar (ETP)' });
    expect(servidor.regraDoItemSei('etp', 'licitacao')).toEqual({ pistas: ['etp'], quando: 'antes', duvida: false });
    expect(a.cadastro({ op: 'item_linha', id: 'item:etp', nome: 'ETP', areas: ['DAPC'], situacao: 'inativo' }).erro).toMatch(/não pode ser desativado/);
    a.cadastro({ op: 'item_linha', nome: 'Aceite do órgão gerenciador', areas: ['DCCA'] });
    a.cadastro({ op: 'caminho_linha', nome: 'Adesão a ata', etapas: { ...ADESAO_ATA, 3: [...ADESAO_ATA[3], { chave: 'aceite_do_orgao_gerenciador', nivel: 'obrigatorio' }] } });
    expect(a.cadastro({ op: 'item_linha', id: 'item:aceite_do_orgao_gerenciador', nome: 'Aceite do órgão gerenciador', areas: ['DCCA'], situacao: 'inativo' }).erro).toMatch(/Adesão a ata/);
  });

  it('nome repetido e sem área são recusados', () => {
    const a = ambiente();
    expect(a.cadastro({ op: 'item_linha', nome: 'etp', areas: ['DAPC'] }).erro).toMatch(/Já existe/);
    expect(a.cadastro({ op: 'item_linha', nome: 'Ofício de adesão', areas: [] }).erro).toMatch(/área/);
  });
});
