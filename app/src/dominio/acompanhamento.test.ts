// Testes do Acompanhamento da DAPC (dominio/acompanhamento.ts), dos dados trazidos do PCA (backend/dapc_nucleo.js) e da
// lista de integrantes (backend/acesso_nucleo.js).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { filtroInicial, montarAcompanhamento, passaNoFiltro, planejamentoEncerradoEm, ultimaObservacao } from './acompanhamento';
import { fichaPadrao, type Demanda } from './fichas';
import type { Caminho, Contratacao, Ficha, HistoricoLinha, LinhaProducao, MarcacaoItem, NumeroEtapa } from './tipos';

const require = createRequire(import.meta.url);
const dapc = require('../../../backend/dapc_nucleo.js');
const linhaServidor = require('../../../backend/linha_nucleo.js');
const acesso = require('../../../backend/acesso_nucleo.js');
const nucleo = require('../../../backend/nucleo.js');

const HOJE = '2026-11-29';
let n = 0;
const demanda = (f: Partial<Ficha> = {}): Demanda => {
  const contratacao = { id: `c${++n}`, pgc: `${n}/2026`, ano: 2026, objeto: 'Objeto', situacao_pncp: 'no_plano' } as Contratacao;
  return { contratacao, ficha: { ...fichaPadrao(contratacao), status: '1 - Em planejamento', integrante_titular: 'Ana', ...f } };
};
const feito = (dia: string, m: Partial<MarcacaoItem> = {}): MarcacaoItem => ({ situacao: 'feito', em: HOJE, por: 'x', motivo: '', incluido_em: dia, ...m });
const naLinha = (d: Demanda, caminho: Caminho, etapa: number, itens: LinhaProducao['itens'] = {}, desde = '2026-11-20'): LinhaProducao =>
  ({ id: `${d.contratacao.id}#1`, contratacao: d.contratacao.id, ano: 2026, linha: 1, caminho, etapa: etapa as NumeroEtapa, desde, itens, aguardando_limite: false, criado_em: 'T', atualizado_em: 'T' });
const uma = (d: Demanda, l: LinhaProducao | null, h: HistoricoLinha[] = []) => Object.values(montarAcompanhamento([d], l ? [l] : [], h, HOJE)).flat()[0];

describe('seções', () => {
  it('pela etapa e pelo TR final', () => {
    const s = (caminho: Caminho, etapa: number, itens: LinhaProducao['itens'] = {}) => {
      const d = demanda();
      return uma(d, naLinha(d, caminho, etapa, itens)).secao;
    };
    const tr = { tr_final: feito('2026-11-25') };
    expect(s('a_definir', 1)).toBe('planejamento');
    expect(s('licitacao', 2)).toBe('planejamento');
    expect(s('licitacao', 3)).toBe('outra_area');
    expect(s('licitacao', 4)).toBe('outra_area');
    expect(s('licitacao', 5)).toBe('ajustes');
    expect(s('licitacao', 5, tr)).toBe('encerrado'); // mesmo faltando as minutas revistas
    expect(s('licitacao', 6, tr)).toBe('encerrado');
    expect(s('empenho', 2, tr)).toBe('planejamento'); // falta concluir a etapa
    expect(s('empenho', 6, tr)).toBe('encerrado');
    expect(s('dispensa_eletronica', 3, tr)).toBe('encerrado');
  });

  it('sem etapa, Status 0, concluída e cancelada ficam fora; suspensa aparece, mesmo sem etapa', () => {
    for (const status of ['1 - Em planejamento', '2 - Preparação']) expect(uma(demanda({ status }), null)).toBeUndefined();
    for (const status of ['0 - Sem processo', '4 - Concluído', '6 - Cancelado']) {
      const d = demanda({ status });
      expect(uma(d, naLinha(d, 'licitacao', 2))).toBeUndefined();
    }
    expect(uma(demanda({ status: '5 - Suspenso' }), null)).toMatchObject({ secao: 'suspensas', parada: 0 });
  });

  it('duas linhas da mesma demanda aparecem as duas (5.10)', () => {
    const d = demanda();
    const r = montarAcompanhamento([d], [naLinha(d, 'licitacao', 2), { ...naLinha(d, 'licitacao', 3), id: `${d.contratacao.id}#2`, linha: 2 }], [], HOJE);
    expect([r.planejamento.length, r.outra_area.length]).toEqual([1, 1]);
  });

  it('o planejamento se encerra na data do TR final', () => {
    const d = demanda();
    expect(planejamentoEncerradoEm(naLinha(d, 'licitacao', 5, { tr_final: feito('2026-11-25') }))).toBe('2026-11-25');
    expect(planejamentoEncerradoEm(naLinha(d, 'licitacao', 5, { tr_final: { ...feito(''), situacao: 'na' } }))).toBe('');
    expect(planejamentoEncerradoEm(naLinha(d, 'licitacao', 5))).toBe('');
  });
});

describe('último documento, o que falta e parada', () => {
  it('o último pela data do documento; a modalidade e a análise dispensada não contam', () => {
    const d = demanda();
    const x = uma(d, naLinha(d, 'licitacao', 2, { etp: feito('2026-09-26'), modalidade: feito('2026-11-28'), analise: { ...feito('2026-11-29'), situacao: 'na' } }));
    expect(x.ultimo).toEqual({ rotulo: 'ETP', dia: '2026-09-26' });
    expect(x.parada).toBe(64);
    expect(x.faltam[0]).toBe('Mapa de riscos');
  });

  it('modalidade só falta depois do ETP; na Abertura, a portaria', () => {
    const d = demanda();
    expect(uma(d, naLinha(d, 'a_definir', 2)).faltam).not.toContain('Modalidade definida');
    expect(uma(d, naLinha(d, 'a_definir', 2, { etp: feito('2026-11-20') })).faltam).toContain('Modalidade definida');
    expect(uma(d, naLinha(d, 'a_definir', 1)).faltam).toEqual(['Portaria da equipe de planejamento publicada']);
  });

  it('já passou da etapa do TR final sem ele: é o que falta', () => {
    const d = demanda();
    expect(uma(d, naLinha(d, 'licitacao', 4)).faltam).toEqual([]);
    expect(uma(d, naLinha(d, 'licitacao', 6)).faltam).toEqual(['TR final (sem marcações)']);
    expect(uma(d, naLinha(d, 'dispensa_eletronica', 3)).faltam).toEqual(['TR final (sem marcações)']);
  });

  it('parada: 60 dias ou mais, só com a DAPC; sem documento, conta da abertura do processo ou da entrada na etapa', () => {
    const d = demanda();
    const parada = (etapa: number, dia: string) => uma(d, naLinha(d, 'licitacao', etapa, { etp: feito(dia) })).parada;
    expect(parada(2, '2026-10-01')).toBe(0); // 59 dias
    expect(parada(2, '2026-09-30')).toBe(60);
    expect(parada(5, '2026-09-30')).toBe(60);
    expect(parada(3, '2026-01-01')).toBe(0);
    const abertura = { contratacao: d.contratacao.id, tipo: 'abertura', dia: '2026-08-01' } as HistoricoLinha;
    const obs = { contratacao: d.contratacao.id, tipo: 'anotacao', dia: '2026-11-28' } as HistoricoLinha;
    expect(uma(d, naLinha(d, 'a_definir', 1), [abertura, obs]).parada).toBe(120); // observação não zera
    expect(uma(d, naLinha(d, 'a_definir', 1)).parada).toBe(0);
  });
});

describe('filtro por integrante (o nome do usuário)', () => {
  const d = demanda({ integrante_titular: 'Ana', integrante_suplente: 'Bruno' });
  it('eu, suplente, sem titular, outro nome e todos', () => {
    expect(passaNoFiltro(d, 'eu', 'ana')).toBe(true); // sem diferença de maiúsculas e acentos
    expect(passaNoFiltro(d, 'eu', 'Ana Souza')).toBe(false);
    expect(passaNoFiltro(d, 'eu', 'Bruno')).toBe(false);
    expect(passaNoFiltro(d, 'eu_suplente', 'Bruno')).toBe(true);
    expect(passaNoFiltro(d, '=Ana', 'Zé')).toBe(true);
    expect(passaNoFiltro(d, '=Bruno', 'Zé')).toBe(false);
    expect(passaNoFiltro(d, '', 'Zé')).toBe(true);
    expect(passaNoFiltro(d, 'sem', 'Zé')).toBe(false);
    const sem = demanda({ integrante_titular: '' });
    expect(passaNoFiltro(sem, 'sem', 'Zé')).toBe(true);
    expect(passaNoFiltro(sem, 'eu', '')).toBe(false);
  });
  it('abre nas da pessoa, inclusive a Coordenação; quem não é titular de nenhuma vê todas', () => {
    expect(filtroInicial([d], 'Ana')).toBe('eu');
    expect(filtroInicial([d], 'Zé')).toBe('');
  });

  it('última observação de cada demanda, sem as retiradas', () => {
    const h = (id: string, dia: string, tipo = 'anotacao') => ({ id, contratacao: 'x', dia, tipo }) as HistoricoLinha;
    expect(ultimaObservacao([h('1', '2026-11-01'), h('2', '2026-11-20'), h('3', '2026-11-25', 'item')], new Set(['2'])).get('x')).toBe('2026-11-01');
  });
});

describe('dados da DAPC trazidos do PCA', () => {
  const aba = (cabecalho: string[], ...linhas: string[][]) => ({ cabecalho, linhas });
  const c = { id: 'p1', pgc: '7/2026', ano: 2026, objeto: '', situacao_pncp: 'no_plano' } as Contratacao;
  const abas = (entregas: string[][], obs: string[][] = []) => ({
    Acompanhamento_PCA: aba(['PGC', 'ID', 'Síntese do Objeto'], ['7/2026', 'u7', 'Cadeiras']),
    Integrantes: aba(['SIAPE', 'Vocativo'], ['123', 'Ana']),
    DAPC_Entregas: aba(['ID Entrega', 'ID', 'Tipo de Entrega', 'Data', 'SIAPE Responsável'], ...entregas),
    DAPC_Observacoes: aba(['ID Observação', 'ID', 'Texto', 'SIAPE Autor', 'Data'], ...obs),
  });
  const ficha = { ...fichaPadrao(c), status: '2 - Preparação', processo_contratacao: '23282.1/2026-1' };
  const linha = (etapa: number, itens = {}) => ({ ...naLinha({ contratacao: c, ficha }, 'licitacao', etapa, itens) });
  const trazer = (a: object, l: LinhaProducao | null, historico: object[] = [], mais: { dapc?: object[]; status?: string } = {}) => {
    let k = 0;
    return dapc.importarDapc(
      a,
      { contratacoes: [c], fichas: [{ ...ficha, status: mais.status ?? ficha.status }], linhas: l ? [l] : [], linha_historico: historico, dapc: mais.dapc ?? [] },
      { usuario: 'Coord', agora: 'T2', hoje: HOJE, novoId: () => `n${++k}` },
      linhaServidor,
    );
  };
  const e = (tipo: string, data: string) => ['ENT', 'u7', tipo, data, '123'];

  it('preenche só itens vazios de etapas já alcançadas, sem mudar a etapa', () => {
    const l = linha(3, { etp: feito('2026-01-01') });
    const r = trazer(abas([e('ETP', '05/10/2026'), e('Termo de Referência - minuta', '06/10/2026'), e('Análise realizada', '07/10/2026'), e('TR - versão final', '08/10/2026'), e('Indicação da modalidade', '04/10/2026')]), l);
    expect(r.itens).toBe(2);
    expect(r.fora).toBe(2); // TR final (Ajustes finais, adiante) e a modalidade
    expect(r.gravar.linhas).toHaveLength(1);
    expect(r.gravar.linhas[0]).toMatchObject({ etapa: 3, caminho: 'licitacao', desde: l.desde });
    expect(r.gravar.linhas[0].itens.etp.incluido_em).toBe('2026-01-01');
    expect(r.gravar.linhas[0].itens.tr).toMatchObject({ situacao: 'feito', incluido_em: '2026-10-06', por: 'Ana' });
    expect(r.gravar.linhas[0].itens.analise.situacao).toBe('feito');
  });

  it('1ª entrega de cada tipo e o último TR final; data futura ou demanda desconhecida fica fora', () => {
    const r = trazer(abas([e('ETP', '05/10/2026'), e('ETP', '01/10/2026'), e('TR - versão final', '10/10/2026'), e('TR - versão final', '20/10/2026'), e('Pesquisa de preços', '01/12/2026'), ['ENT', 'uX', 'ETP', '01/10/2026', '123']]), linha(6));
    expect(r.gravar.linhas[0].itens.etp.incluido_em).toBe('2026-10-01');
    expect(r.gravar.linhas[0].itens.tr_final.incluido_em).toBe('2026-10-20');
    expect(r.fora).toBe(2);
  });

  it('sem etapa, suspensa, desmarcado por uma pessoa ou anterior a uma volta: não preenche', () => {
    const a = abas([e('ETP', '05/10/2026')]);
    expect(trazer(a, null)).toMatchObject({ itens: 0, fora: 1 });
    expect(trazer(a, linha(2), [], { status: '5 - Suspenso' }).itens).toBe(0);
    expect(trazer(a, linha(2), [{ id: 'h', contratacao: 'p1', linha: 1, tipo: 'item', item: 'etp', para: '' }]).itens).toBe(0);
    expect(trazer(a, linha(2), [{ id: 'h', contratacao: 'p1', linha: 1, tipo: 'volta', etapa_para: 2, data: '2026-10-06T00:00:00Z' }]).itens).toBe(0);
  });

  it('abertura, observações e síntese; repetir não duplica', () => {
    const a = abas([e('Abertura do processo', '01/09/2026')], [['OBS-0001', 'u7', 'Unidade vai rever', '123', '02/09/2026'], ['OBS-0002', 'u7', 'Outra', '999', '03/09/2026']]);
    const r = trazer(a, null);
    expect(r).toMatchObject({ observacoes: 2, sinteses: 1 });
    expect(r.gravar.linha_historico).toMatchObject([
      { tipo: 'abertura', dia: '2026-09-01', para: '23282.1/2026-1' },
      { id: 'pca-OBS-0001', tipo: 'anotacao', dia: '2026-09-02', motivo: 'Unidade vai rever', usuario: 'Ana' },
      { usuario: 'PCA' },
    ]);
    expect(r.gravar.dapc).toMatchObject([{ id: 'p1', sintese: 'Cadeiras' }]);
    const de_novo = trazer(a, null, r.gravar.linha_historico, { dapc: r.gravar.dapc });
    expect(de_novo).toMatchObject({ observacoes: 0, sinteses: 0, itens: 0 });
    expect(de_novo.gravar.linha_historico).toEqual([]);
  });

  it('datas do PCA', () => {
    expect(dapc.dataDoPca('5/1/2026')).toBe('2026-01-05');
    expect(dapc.dataDoPca('2026-01-05')).toBe('2026-01-05');
    expect(dapc.dataDoPca('ontem')).toBe('');
  });
});

describe('integrantes = usuários do sistema', () => {
  const ctx = () => ({
    usuarios: nucleo.tabelaEmMemoria(), sessoes: nucleo.tabelaEmMemoria(), auditar: () => {}, agora: '2026-11-29T12:00:00.000Z', hoje: HOJE,
    cripto: { sha256: (t: string) => t, aleatorioHex: (k: number) => Math.random().toString(16).slice(2).padEnd(k, '0').slice(0, k) },
  });
  const adm = { id: 'a', login: 'adm', nivel: 'administrador', areas: [], poderes: { gerencia: true, coordena: true } };
  const criar = (x: ReturnType<typeof ctx>, nome: string, login: string, areas: string[], mais = {}) => acesso.salvarUsuario(x, adm, { nome, login, nivel: 'servidor', areas, ...mais });

  it('ativos da CCA e da DAPC, em ordem; só devolve quando muda', () => {
    const x = ctx();
    criar(x, 'Bruno', 'bruno', ['DAPC']);
    criar(x, 'Ana', 'ana', ['CCA', 'DILIC']);
    criar(x, 'Davi', 'davi', ['DILIC']);
    const c = criar(x, 'Caio', 'caio', ['DAPC']).usuario;
    expect(acesso.opcoesIntegrantes(x).valores).toEqual(['Ana', 'Bruno', 'Caio']);
    criar(x, 'Caio', 'caio', ['DAPC'], { id: c.id, ativo: false });
    const o = acesso.opcoesIntegrantes(x);
    expect(o).toMatchObject({ id: 'integrantes', valores: ['Ana', 'Bruno'] });
    expect(acesso.opcoesIntegrantes(x, o)).toBeNull();
  });

  it('dois usuários não podem ter o mesmo nome', () => {
    const x = ctx();
    const u = criar(x, 'José', 'jose', ['DAPC']).usuario;
    expect(criar(x, ' jose ', 'jose2', ['DAPC']).ok).toBe(false);
    expect(criar(x, 'José', 'jose', ['CCA'], { id: u.id }).ok).toBe(true);
  });
});
