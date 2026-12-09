// Testes do Relatório Mensal da DAPC (dominio/relatoriosDapc.ts): os números saem dos registros da Linha de produção.
import { describe, expect, it } from 'vitest';
import { etapaNoDia, gerarRelatorioDapc, indicadoresDoMes, limitesDoMes, mesAnterior, mesesParaEscolher, mesInicial, rotuloMes, variacao, type EntradaRelatorio } from './relatoriosDapc';
import { fichaPadrao } from './fichas';
import type { Contratacao, Ficha, HistoricoLinha, LinhaProducao, MarcacaoItem, NumeroEtapa } from './tipos';

const feito = (dia: string): MarcacaoItem => ({ situacao: 'feito', em: '2026-12-09', por: 'x', motivo: '', incluido_em: dia });
let n = 0;
let h = 0;

function ambiente() {
  const e: EntradaRelatorio = { contratacoes: [], fichas: [], linhas: [], historico: [], retirados: new Set(), dapc: [] };
  const hist = (contratacao: string, tipo: HistoricoLinha['tipo'], dia: string, extra: Partial<HistoricoLinha> = {}) =>
    e.historico.push({ id: `h${++h}`, contratacao, linha: 1, data: `${dia}T12:00:00.000Z`, usuario: 'x', tipo, etapa_de: 0, etapa_para: 0, dia, item: '', de: '', para: '', motivo: '', criado_em: 'T', atualizado_em: 'T', ...extra });
  /** Uma demanda com linha de produção. abertura = '' → sem abertura no histórico. */
  const demanda = (o: { etapa?: number; itens?: LinhaProducao['itens']; abertura?: string; ficha?: Partial<Ficha>; ano?: number } = {}) => {
    const c = { id: `c${++n}`, pgc: `${n}/2026`, ano: o.ano ?? 2026, objeto: `Objeto ${n}`, situacao_pncp: 'no_plano' } as Contratacao;
    e.contratacoes.push(c);
    e.fichas.push({ ...fichaPadrao(c), status: '1 - Em planejamento', integrante_titular: 'Ana', processo_contratacao: `23000.00${n}/2026-00`, ud: 'PROGRAD', ...o.ficha });
    e.linhas.push({ id: `${c.id}#1`, contratacao: c.id, ano: c.ano, linha: 1, caminho: 'licitacao', etapa: (o.etapa ?? 2) as NumeroEtapa, desde: '2026-01-01', itens: o.itens ?? {}, aguardando_limite: false, criado_em: 'T', atualizado_em: 'T' });
    if (o.abertura !== '') hist(c.id, 'abertura', o.abertura ?? '2026-08-01');
    return c.id;
  };
  return { e, demanda, hist };
}

describe('meses', () => {
  it('limites, anterior, rótulo e lista', () => {
    expect(limitesDoMes('2026-02')).toEqual({ inicio: '2026-02-01', fim: '2026-02-28' });
    expect(limitesDoMes('2028-02').fim).toBe('2028-02-29');
    expect(mesAnterior('2027-01')).toBe('2026-12');
    expect(rotuloMes('2026-03')).toBe('março de 2026');
    expect(mesInicial('2026-12-09')).toBe('2026-11');
    const meses = mesesParaEscolher('2026-12-09', ['2025-06']);
    expect(meses[0]).toBe('2026-12');
    expect(meses).toHaveLength(14);
    expect(meses.at(-1)).toBe('2025-06');
  });
});

describe('relatório do mês', () => {
  it('indicadores: acompanhados, concluídos (TR final), novos (portaria) e tempo médio', () => {
    const { e, demanda } = ambiente();
    demanda({ itens: { portaria: feito('2026-11-05'), etp: feito('2026-11-20') }, abertura: '2026-10-01' }); // em andamento, nova em novembro
    demanda({ etapa: 6, itens: { tr: feito('2026-10-10'), tr_final: feito('2026-11-15') }, abertura: '2026-09-16' }); // concluída em nov: 60 dias
    demanda({ etapa: 6, itens: { tr_final: feito('2026-10-15') } }); // concluída antes: fora
    demanda({ abertura: '2026-12-02' }); // aberta depois do mês: fora
    demanda({ ficha: { status: '6 - Cancelado' } }); // cancelada: fora
    const { dados } = gerarRelatorioDapc(e, '2026-11', null);
    expect(dados.indicadoresGerais).toEqual({
      processosEmAcompanhamento: { atual: 2, anterior: null },
      processosConcluidosNoMes: { atual: 1, anterior: null },
      processosNovosRecebidos: { atual: 1, anterior: null },
      tempoMedioConcluidos: { atual: 60, anterior: null },
    });
    // 1/2026: 01/10 → 30/11 (fim do mês); 2/2026: 16/09 → 15/11 (até o TR final). Empate: pelo PGC
    expect(dados.listaProcessos.map((p) => [p.pgc, p.tempoProcessual])).toEqual([['1/2026', 60], ['2/2026', 60]]);
  });

  it('compara com o mês anterior (congelado ou calculado)', () => {
    const { e, demanda } = ambiente();
    demanda({ etapa: 6, itens: { tr_final: feito('2026-10-15') }, abertura: '2026-09-15' });
    demanda({ abertura: '2026-10-01' });
    const anterior = indicadoresDoMes(e, '2026-10');
    expect(anterior.processosEmAcompanhamento).toBe(2);
    const { dados } = gerarRelatorioDapc(e, '2026-11', anterior);
    expect(dados.indicadoresGerais.processosEmAcompanhamento).toEqual({ atual: 1, anterior: 2 });
    expect(variacao(dados.indicadoresGerais.processosEmAcompanhamento)).toBe(-50);
    const congelado = gerarRelatorioDapc(e, '2026-10', null).dados.indicadoresGerais;
    expect(gerarRelatorioDapc(e, '2026-11', congelado).dados.indicadoresGerais.processosConcluidosNoMes).toEqual({ atual: 0, anterior: 1 });
  });

  it('situação por artefato: concluído no mês e o próximo em elaboração', () => {
    const { e, demanda } = ambiente();
    demanda({ itens: { etp: feito('2026-11-03') } }); // ETP no mês → pesquisa em elaboração
    demanda({ itens: { etp: feito('2026-09-01'), pesquisa: { situacao: 'na', em: '2026-09-02', por: 'x', motivo: 'm' }, tr: feito('2026-11-10') } }); // TR minuta → TR final
    demanda({}); // nada ainda → ETP em elaboração
    const { dados } = gerarRelatorioDapc(e, '2026-11', null);
    expect(dados.statusPorArtefato).toEqual([
      { artefato: 'ETP', emElaboracao: 1, concluido: 1 },
      { artefato: 'Pesquisa de preços', emElaboracao: 1, concluido: 0 },
      { artefato: 'TR minuta', emElaboracao: 0, concluido: 1 },
      { artefato: 'TR final', emElaboracao: 1, concluido: 0 },
    ]);
  });

  it('pontos de atenção: 60 dias sem documento, só com a DAPC (pela etapa no fim do mês)', () => {
    const { e, demanda, hist } = ambiente();
    const parada = demanda({ itens: { etp: feito('2026-09-01') }, abertura: '2026-08-01' }); // 90 dias
    demanda({ itens: { etp: feito('2026-10-15') } }); // 46 dias: não
    const outraArea = demanda({ etapa: 4, itens: { etp: feito('2026-08-01') } }); // com a AGU hoje e no fim de novembro
    hist(outraArea, 'conclusao', '2026-09-01', { etapa_de: 3, etapa_para: 4 });
    const voltou = demanda({ etapa: 4, itens: { etp: feito('2026-08-01') } }); // em novembro ainda estava no Planejamento
    hist(voltou, 'conclusao', '2026-12-05', { etapa_de: 2, etapa_para: 3 });
    hist(voltou, 'inicio', '2026-07-01', { etapa_para: 2 });
    const { dados } = gerarRelatorioDapc(e, '2026-11', null);
    expect(dados.pontosAtencao).toHaveLength(2);
    expect(dados.pontosAtencao[0]).toEqual({ tipo: 'automatico', texto: expect.stringContaining('parado há 90 dias') });
    expect(dados.pontosAtencao.some((p) => p.texto.includes(e.fichas.find((f) => f.id === parada)!.processo_contratacao))).toBe(true);
    expect(etapaNoDia([['2026-07-01', 2], ['2026-12-05', 3]], '2026-11-30', 4)).toBe(2);
    expect(etapaNoDia([], '2026-11-30', 4)).toBe(4);
  });

  it('síntese = última observação até o fim do mês (retiradas não contam); síntese do objeto da DAPC', () => {
    const { e, demanda, hist } = ambiente();
    const id = demanda({});
    hist(id, 'anotacao', '2026-11-10', { motivo: 'Aguardando a pesquisa' });
    hist(id, 'anotacao', '2026-11-20', { motivo: 'Retirada', id: 'ret' });
    hist(id, 'anotacao', '2026-12-03', { motivo: 'Depois do mês' });
    e.retirados = new Set(['ret']);
    e.dapc.push({ id, ano: 2026, sintese: 'Limpeza', usuario: 'x', criado_em: 'T', atualizado_em: 'T' });
    const p = gerarRelatorioDapc(e, '2026-11', null).dados.listaProcessos[0];
    expect(p).toMatchObject({ sintese: 'Aguardando a pesquisa', sinteseObjeto: 'Limpeza', unidade: 'PROGRAD', responsavel: 'Ana' });
  });

  it('fora: suspensas, sem processo, viradas, concluídas sem TR final; 2ª linha não duplica', () => {
    const { e, demanda } = ambiente();
    demanda({ ficha: { status: '5 - Suspenso' } });
    demanda({ ficha: { status: '0 - Sem processo' } });
    demanda({ ficha: { status: '8 - Levada para o ano seguinte' } });
    demanda({ etapa: 9, ficha: { status: '4 - Concluído' } });
    const id = demanda({});
    e.linhas.push({ ...e.linhas.find((l) => l.contratacao === id)!, id: `${id}#2`, linha: 2 });
    expect(gerarRelatorioDapc(e, '2026-11', null).dados.listaProcessos.map((p) => p.idDemanda)).toEqual([id]);
  });

  it('distribuição por titular e avisos (sem nº SEI, sem abertura)', () => {
    const { e, demanda } = ambiente();
    demanda({ abertura: '2026-11-04' });
    demanda({ ficha: { integrante_titular: 'Beto', processo_contratacao: '', processo_origem: '' }, abertura: '', itens: { etp: feito('2026-10-01') } });
    demanda({ etapa: 6, ficha: { integrante_titular: 'Beto' }, itens: { tr_final: feito('2026-11-30') } });
    const { dados, avisos } = gerarRelatorioDapc(e, '2026-11', null);
    expect(dados.distribuicaoPorServidor).toEqual([
      { servidor: 'Ana', emAndamento: 1, iniciados: 1, concluidos: 0 },
      { servidor: 'Beto', emAndamento: 1, iniciados: 0, concluidos: 1 },
    ]);
    expect(avisos.map((a) => a.tipo).sort()).toEqual(['sem-abertura', 'sem-sei']);
    expect(dados.listaProcessos.find((p) => !p.processoSei)?.tempoProcessual).toBe(60); // contou do ETP (01/10)
  });
});
