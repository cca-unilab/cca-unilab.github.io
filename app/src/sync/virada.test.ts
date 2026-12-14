// Virada do ano (backend/virada_nucleo.js e app/src/dominio/virada.ts), decidida com o usuário em 07/12/2026.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { anoEmUso, congelada, rotuloVirada } from '../dominio/virada';
import { secaoDe } from '../dominio/fichas';
import { montarQuadro, minhaMesa } from '../dominio/linha';
import { demandasDoAno, demandasDaTela } from '../dominio/fichas';
import { anoPadrao } from '../dominio/contratacoes';
import type { Contratacao, Ficha, LinhaProducao, Virada } from '../dominio/tipos';

const require = createRequire(import.meta.url);
const v = require('../../../backend/virada_nucleo.js');
const fichasNucleo = require('../../../backend/fichas_nucleo.js');
const pcaNucleo = require('../../../backend/pca_nucleo.js');

const T0 = '2026-11-01T10:00:00.000Z';
const AGORA = '2026-12-20T15:00:00.000Z';

function contratacao(numero: number, ano: number, extra: Partial<Contratacao> = {}): Contratacao {
  return {
    id: `158565-${numero}/${ano}`, pgc: `${numero}/${ano}`, ano, objeto: `Objeto ${numero}/${ano}`, categoria: 'Serviços', valor_estimado: 1000,
    previsao_inicio: null, qtd_itens: 1, situacao_pncp: 'no_plano', pca_status: '', pca_ud: '', pca_integrante: '', pca_processo: '',
    pca_modalidade: '', pca_id: '', criado_em: T0, atualizado_em: T0, ...extra,
  };
}

function ficha(c: Contratacao, extra: Partial<Ficha> = {}): Ficha {
  return { ...fichasNucleo.fichaVazia(c.id, c.ano), criado_em: T0, atualizado_em: T0, ...extra };
}

/** 2026: 105 em planejamento (com linha, prazos, equipe…), 106 sem processo, 107 concluída, 108 cancelada, 109 suspensa. 2027: 57, 58, 59. */
function cenario() {
  const c105 = contratacao(105, 2026, { pca_id: 'uuid-105' });
  const c106 = contratacao(106, 2026);
  const c107 = contratacao(107, 2026);
  const c108 = contratacao(108, 2026);
  const c109 = contratacao(109, 2026);
  const c57 = contratacao(57, 2027, { pca_id: 'uuid-105' });
  const c58 = contratacao(58, 2027);
  const c59 = contratacao(59, 2027);
  const dados = {
    contratacoes: [c105, c106, c107, c108, c109, c57, c58, c59],
    fichas: [
      ficha(c105, { prioridade: 2, ordem: 1, status: '1 - Em planejamento', modalidade: 'Pregão', integrante_titular: 'Ana', processo_origem: '23282.000001/2026-01', processo_contratacao: '23282.000999/2026-11', numero_dfd: '37/2026', valor_pesquisa: 500 }),
      ficha(c107, { prioridade: 1, ordem: 1, status: '4 - Concluído' }),
      ficha(c108, { prioridade: 3, ordem: 1, status: '6 - Cancelado' }),
      ficha(c109, { prioridade: 4, ordem: 1, status: '5 - Suspenso' }),
      ficha(c58, { prioridade: 1, ordem: 1, status: '1 - Em planejamento' }),
    ],
    linhas: [{ id: `${c105.id}#1`, contratacao: c105.id, ano: 2026, linha: 1, caminho: 'licitacao', etapa: 2, desde: '2026-10-01', itens: { etp: { situacao: 'feito', em: '2026-10-10', por: 'Ana', motivo: '' } }, aguardando_limite: false, criado_em: T0, atualizado_em: T0 }],
    linha_historico: [{ id: 'h1', contratacao: c105.id, linha: 1, data: T0, usuario: 'Ana', tipo: 'inicio', etapa_de: 1, etapa_para: 2, dia: '2026-10-01', item: '', de: '', para: '', motivo: '', criado_em: T0, atualizado_em: T0 }],
    linha_edicoes: [{ id: 'e1', contratacao: c105.id, historico: 'h1', acao: 'edicao', data: T0, usuario: 'Coord', dia_antes: '2026-09-30', motivo_antes: '', dia: '2026-10-01', motivo: '', justificativa: 'x', criado_em: T0, atualizado_em: T0 }],
    prazos: [{ id: 'p1', contratacao: c105.id, ano: 2026, linha: 1, ato: 'etp', descricao: '', inicio: '2026-10-01', prorrogado_para: '', entregue_em: '', justificativa: '', situacao: 'ativo', criado_em: T0, atualizado_em: T0 }],
    prazos_historico: [{ id: 'ph1', contratacao: c105.id, prazo: 'p1', ato: 'etp', data: T0, usuario: 'Coord', tipo: 'inicio', de: '', para: '', motivo: '', criado_em: T0, atualizado_em: T0 }],
    prazos_acoes: [{ id: c105.id, ano: 2026, acao: 'Cobrar ETP', usuario: 'Coord', criado_em: T0, atualizado_em: T0 }],
    dapc: [{ id: c105.id, ano: 2026, sintese: 'Limpeza', usuario: 'Ana', criado_em: T0, atualizado_em: T0 }],
    sei: [{ id: c105.id, ano: 2026, link: 'https://sei/x', teste_em: '', teste_resultado: '', teste_processo: '', teste_detalhe: '', criado_em: T0, atualizado_em: T0 }],
    sei_leituras: [],
    equipes: [{ id: 'q1', contratacao: c105.id, papel: 'tecnico', funcao: 'titular', pessoa: 'Beto', situacao: 'ativo', usuario: 'Coord', criado_em: T0, atualizado_em: T0 }],
    checklists: [{ id: c105.id, ano: 2026, situacao: 'preenchimento', tipo: 'Serviço', contrato: 'sim', natureza_tic: '', respostas: { a: { r: 'Sim', j: '' } }, observacoes: '', historico: [], concluido_por: '', papel_conclusao: '', concluido_em: '', documento: null, criado_em: T0, atualizado_em: T0 }],
    pca_mantidos: [{ id: `${c105.id}|ud`, valor_pca: 'X', usuario: 'Coord', criado_em: T0, atualizado_em: T0 }],
    viradas: [] as Virada[],
  };
  let n = 0;
  const ctx = { coordena: true, usuario: 'Coord', agora: AGORA, hoje: '2026-12-20', novoId: () => `novo${++n}` };
  /** Anota e já guarda nos dados (como o servidor faz). */
  const anotar = (req: object, quem = ctx) => {
    const r = v.anotarVirada(dados, quem, req);
    if (r.ok) dados.viradas = dados.viradas.filter((x) => x.id !== r.registro.id).concat([r.registro]);
    return r;
  };
  return { dados, ctx, anotar, c105, c106, c107, c108, c109, c57, c58, c59 };
}

describe('virada do ano: anotar', () => {
  it('pendentes são as não concluídas/canceladas do ano em uso (com as suspensas); sugere pelo ID do PCA antigo', () => {
    const { dados, c105, c106, c109, c57 } = cenario();
    const s = v.situacaoVirada(dados);
    expect(s.ano).toBe(2026);
    expect(s.destino).toBe(2027);
    expect(s.destino_publicado).toBe(true);
    expect(s.pendentes.map((p: { contratacao: string }) => p.contratacao).sort()).toEqual([c105.id, c106.id, c109.id].sort());
    expect(s.faltam).toBe(3);
    expect(s.pendentes.find((p: { contratacao: string }) => p.contratacao === c105.id).sugestao).toBe(c57.id);
    // A 58 já tem trabalho próprio? Não (só ficha): pode receber
    expect(s.destinos).toContain(contratacao(58, 2027).id);
  });

  it('sugere também pelo mesmo processo do SEI', () => {
    const { dados, c105, c59 } = cenario();
    dados.contratacoes = dados.contratacoes.map((c) => (c.id === c105.id ? { ...c, pca_id: '' } : c.id === c59.id ? { ...c, pca_processo: '23282000999202611' } : { ...c, pca_id: '' }));
    const s = v.situacaoVirada(dados);
    expect(s.pendentes.find((p: { contratacao: string }) => p.contratacao === c105.id).sugestao).toBe(c59.id);
  });

  it('só a Coordenação anota; o destino é do ano seguinte, livre e sem trabalho próprio', () => {
    const { dados, ctx, anotar, c105, c106, c107, c57, c58 } = cenario();
    expect(anotar({ contratacao: c105.id, decisao: 'levar', destino: c57.id }, { ...ctx, coordena: false }).codigo).toBe(403);
    expect(anotar({ contratacao: c107.id, decisao: 'nao_continuar' }).ok).toBe(false); // concluída
    expect(anotar({ contratacao: c105.id, decisao: 'levar', destino: c106.id }).erro).toMatch(/PCA 2027/);
    expect(anotar({ contratacao: c105.id, decisao: 'levar', destino: '' }).ok).toBe(false);
    dados.linhas.push({ ...dados.linhas[0], id: `${c58.id}#1`, contratacao: c58.id, ano: 2027 });
    expect(anotar({ contratacao: c105.id, decisao: 'levar', destino: c58.id }).erro).toMatch(/Linha de produção/);
    expect(anotar({ contratacao: c105.id, decisao: 'levar', destino: c57.id }).ok).toBe(true);
    // A mesma 57 não recebe duas
    expect(anotar({ contratacao: c106.id, decisao: 'levar', destino: c57.id }).erro).toMatch(/já recebe/);
    expect(v.situacaoVirada(dados).destinos).not.toContain(c57.id);
    // Desfazer libera
    expect(anotar({ contratacao: c105.id, decisao: '' }).ok).toBe(true);
    expect(v.situacaoVirada(dados).destinos).toContain(c57.id);
    expect(v.situacaoVirada(dados).faltam).toBe(3);
  });

  it('"Não continua" em várias de uma vez', () => {
    const { dados, ctx, c106, c109, c107 } = cenario();
    const r = v.naoContinuarVarias(dados, ctx, [c106.id, c109.id, c107.id]);
    expect(r.ok).toBe(true);
    expect(r.registros.map((x: Virada) => x.id)).toEqual([c106.id, c109.id]);
  });
});

describe('virada do ano: virar', () => {
  function pronto() {
    const k = cenario();
    k.anotar({ contratacao: k.c105.id, decisao: 'levar', destino: k.c57.id });
    k.anotar({ contratacao: k.c106.id, decisao: 'nao_continuar' });
    k.anotar({ contratacao: k.c109.id, decisao: 'levar', destino: k.c59.id });
    return k;
  }
  /** Aplica o que o plano grava (como gravarRegistros: atualiza pelo id ou acrescenta). */
  function aplicar(dados: Record<string, { id: string }[]>, gravar: Record<string, { id: string }[]>) {
    for (const [e, regs] of Object.entries(gravar)) {
      for (const r of regs) {
        const i = (dados[e] ??= []).findIndex((x) => x.id === r.id);
        if (i === -1) dados[e].push(r);
        else dados[e][i] = r;
      }
    }
  }

  it('recusa com demandas sem decisão, sem a Coordenação ou sem a palavra; a simulação aceita e conta as sem decisão', () => {
    const k = cenario();
    expect(v.planoDaVirada(k.dados, k.ctx).erro).toMatch(/Faltam 3/);
    k.anotar({ contratacao: k.c105.id, decisao: 'levar', destino: k.c57.id });
    const sim = v.planoDaVirada(k.dados, k.ctx, true);
    expect(sim.ok).toBe(true);
    expect(sim.resumo.levadas).toHaveLength(1);
    expect(sim.resumo.sem_decisao.sort()).toEqual(['106/2026', '109/2026']);
    expect(sim.gravar.fichas.some((f: Ficha) => f.id === k.c106.id)).toBe(false);
    expect(v.planoDaVirada(k.dados, { ...k.ctx, coordena: false }).codigo).toBe(403);
    expect(v.problemaParaVirar(k.ctx, 'virar')).toBe('');
    expect(v.problemaParaVirar(k.ctx, 'sim')).toMatch(/VIRAR/);
  });

  it('copia o trabalho para o número novo e congela o antigo (que continua lá para consulta)', () => {
    const k = pronto();
    const plano = v.planoDaVirada(k.dados, k.ctx);
    expect(plano.ok).toBe(true);
    expect(plano.resumo.levadas).toEqual([
      { de: '105/2026', para: '57/2027', etapa: true },
      { de: '109/2026', para: '59/2027', etapa: false },
    ]);
    expect(plano.resumo.nao_continuadas).toEqual(['106/2026']);
    const antes = JSON.stringify(k.dados.linhas);
    aplicar(k.dados as never, plano.gravar);

    // O antigo: os registros continuam iguais; a ficha fica "Levada" / "Não continuada"
    expect(JSON.stringify(k.dados.linhas.filter((l) => l.ano === 2026))).toBe(antes);
    const f = (id: string) => k.dados.fichas.find((x) => x.id === id)!;
    expect(f(k.c105.id).status).toBe(v.STATUS_LEVADA);
    expect(f(k.c109.id).status).toBe(v.STATUS_LEVADA);
    expect(f(k.c106.id).status).toBe(v.STATUS_NAO_CONTINUADA);
    expect(f(k.c107.id).status).toBe('4 - Concluído'); // concluídas e canceladas não mudam
    expect(f(k.c108.id).status).toBe('6 - Cancelado');

    // O novo: ficha com o que a antiga tinha (processo de origem e DFD são do ano: não vão)
    const nova = f(k.c57.id);
    expect(nova).toMatchObject({ ano: 2027, prioridade: 2, status: '1 - Em planejamento', modalidade: 'Pregão', integrante_titular: 'Ana', processo_contratacao: '23282.000999/2026-11', valor_pesquisa: 500, processo_origem: '', numero_dfd: '' });
    expect('_ordem_antiga' in nova).toBe(false);
    // Entra no fim do seu nível: a 58 (Altíssima) continua 1ª; a 57 (Alta) vira 2ª
    expect(f(k.c58.id).ordem).toBe(1);
    expect(nova.ordem).toBe(2);
    expect(f(k.c59.id)).toMatchObject({ status: '5 - Suspenso', ordem: 1 });

    // Linha, histórico (com a anotação da virada), versões, prazos, equipe, CheckList, DAPC, SEI e "Manter o daqui"
    const linha = k.dados.linhas.find((l) => l.contratacao === k.c57.id)!;
    expect(linha).toMatchObject({ id: `${k.c57.id}#1`, ano: 2027, etapa: 2, caminho: 'licitacao' });
    expect(linha.itens).toEqual(k.dados.linhas[0].itens);
    const hist = k.dados.linha_historico.filter((h) => h.contratacao === k.c57.id);
    expect(hist).toHaveLength(2);
    expect(hist.some((h) => h.tipo === 'anotacao' && /105\/2026/.test(h.motivo))).toBe(true);
    const copiaH1 = hist.find((h) => h.tipo === 'inicio')!;
    expect(copiaH1.id).not.toBe('h1');
    expect(k.dados.linha_edicoes.find((e) => e.contratacao === k.c57.id)!.historico).toBe(copiaH1.id);
    const prazo = k.dados.prazos.find((p) => p.contratacao === k.c57.id)!;
    expect(prazo).toMatchObject({ ano: 2027, ato: 'etp', inicio: '2026-10-01' });
    expect(k.dados.prazos_historico.find((h) => h.contratacao === k.c57.id)!.prazo).toBe(prazo.id);
    expect(k.dados.prazos_acoes.find((a) => a.id === k.c57.id)!.acao).toBe('Cobrar ETP');
    expect(k.dados.equipes.filter((e) => e.contratacao === k.c57.id)).toHaveLength(1);
    expect(k.dados.checklists.find((x) => x.id === k.c57.id)).toMatchObject({ ano: 2027, respostas: { a: { r: 'Sim', j: '' } } });
    expect(k.dados.dapc.find((x) => x.id === k.c57.id)!.sintese).toBe('Limpeza');
    expect(k.dados.sei.find((x) => x.id === k.c57.id)!.link).toBe('https://sei/x');
    expect(k.dados.pca_mantidos.find((x) => x.id === `${k.c57.id}|ud`)).toBeTruthy();

    // A virada fica registrada: o ano em uso passa a ser 2027 (no servidor e no app)
    expect(v.anoEmUsoVirada(k.dados.viradas)).toBe(2027);
    expect(anoEmUso(k.dados.viradas)).toBe(2027);
    expect(k.dados.viradas.filter((x) => x.tipo === 'demanda').every((x) => x.feita_em === AGORA)).toBe(true);
    // E a próxima virada é 2027 → 2028, sem pendentes de 2026
    const s = v.situacaoVirada(k.dados);
    expect(s.ano).toBe(2027);
    expect(s.destino_publicado).toBe(false);
  });

  it('"Termina em 2026": sugerida no Status 2 e 3; não muda a demanda, que aparece também em 2027 até ser concluída', () => {
    const k = cenario();
    const f105 = k.dados.fichas.find((x) => x.id === k.c105.id)!;
    f105.status = '3 - Seleção de fornecedor';
    const s = v.situacaoVirada(k.dados);
    expect(s.pendentes.find((p: { contratacao: string }) => p.contratacao === k.c105.id).sugere_terminar).toBe(true);
    expect(s.pendentes.find((p: { contratacao: string }) => p.contratacao === k.c109.id).sugere_terminar).toBe(false);
    expect(k.anotar({ contratacao: k.c105.id, decisao: 'terminar' }).ok).toBe(true);
    k.anotar({ contratacao: k.c106.id, decisao: 'nao_continuar' });
    k.anotar({ contratacao: k.c109.id, decisao: 'levar', destino: k.c59.id });
    const plano = v.planoDaVirada(k.dados, k.ctx);
    expect(plano.ok).toBe(true);
    expect(plano.resumo.terminam).toEqual(['105/2026']);
    expect(plano.gravar.fichas.some((f: Ficha) => f.id === k.c105.id)).toBe(false); // a ficha não muda
    expect(plano.gravar.linhas?.some((l: LinhaProducao) => l.contratacao === k.c105.id) ?? false).toBe(false); // nada é copiado
    aplicar(k.dados as never, plano.gravar);
    expect(congelada(k.dados.fichas.find((x) => x.id === k.c105.id)!)).toBe(false);
    // Aparece nas telas de 2027 (e continua nas de 2026)
    const ids = (ano: number) => demandasDaTela(k.dados.contratacoes, k.dados.fichas, k.dados.viradas, ano).map((d) => d.contratacao.id);
    expect(ids(2027)).toContain(k.c105.id);
    expect(ids(2026)).toContain(k.c105.id);
    // Concluída: sai de 2027 e fica só em 2026
    k.dados.fichas.find((x) => x.id === k.c105.id)!.status = '4 - Concluído';
    expect(ids(2027)).not.toContain(k.c105.id);
    expect(ids(2026)).toContain(k.c105.id);
  });

  it('não deixa virar se um destino ganhou trabalho próprio depois de anotado', () => {
    const k = pronto();
    k.dados.equipes.push({ ...k.dados.equipes[0], id: 'q9', contratacao: k.c57.id });
    expect(v.planoDaVirada(k.dados, k.ctx).erro).toMatch(/105\/2026 → .*equipe/);
    k.dados.equipes.pop();
    expect(v.planoDaVirada({ ...k.dados, listas_tr: [{ id: k.c57.id }] }, k.ctx).erro).toMatch(/105\/2026 → .*itens do TR/);
  });

  it('depois da virada, a demanda antiga é só consulta (pedidos recusados) e sai das contagens', () => {
    const k = pronto();
    aplicar(k.dados as never, v.planoDaVirada(k.dados, k.ctx).gravar);
    const banco = { listar: (e: string) => (k.dados as Record<string, unknown[]>)[e] ?? [] };
    expect(v.problemaCongelada(banco, { contratacao: k.c105.id })).toMatch(/só para consulta/);
    expect(v.problemaCongelada(banco, { id: `${k.c105.id}#1` })).toMatch(/só para consulta/);
    expect(v.problemaCongelada(banco, { id: 'p1' })).toMatch(/só para consulta/); // prazo antigo
    expect(v.problemaCongelada(banco, { historico: 'h1' })).toMatch(/só para consulta/);
    expect(v.problemaCongelada(banco, { equipe: 'q1' })).toMatch(/só para consulta/);
    expect(v.problemaCongelada(banco, { contratacao: k.c57.id })).toBe('');
    expect(v.problemaCongelada(banco, { data: '2026-12-25' })).toBe('');

    // App: seções, rótulo e contagens
    const fichas = k.dados.fichas as Ficha[];
    const f105 = fichas.find((f) => f.id === k.c105.id)!;
    const f106 = fichas.find((f) => f.id === k.c106.id)!;
    expect(congelada(f105)).toBe(true);
    expect(secaoDe(f105)).toBe('levadas');
    expect(secaoDe(f106)).toBe('nao_continuadas');
    expect(rotuloVirada(f105, k.dados.viradas)).toBe('Levada para 57/2027');
    expect(rotuloVirada(f106, k.dados.viradas)).toBe('Não continuada em 2027');
    const linhas = k.dados.linhas as LinhaProducao[];
    const q2026 = montarQuadro(demandasDoAno(k.dados.contratacoes, fichas, 2026), linhas);
    expect(q2026.encerradas.map((d) => d.contratacao.id).sort()).toEqual([k.c105.id, k.c106.id, k.c109.id].sort());
    expect(Object.values(q2026.colunas).flat()).toHaveLength(0);
    const mesa = minhaMesa(k.dados.contratacoes, fichas, linhas, { id: 'x', login: 'c', nome: 'Coord', nivel: 'coordenador', areas: ['CCA'] } as never);
    expect(mesa.comigo.concat(mesa.aguardando, mesa.a_caminho).map((c) => c.demanda.contratacao.id)).not.toContain(k.c105.id);

    // As telas abrem no ano em uso
    expect(anoPadrao(k.dados.contratacoes, anoEmUso(k.dados.viradas), new Date(2026, 11, 20))).toBe(2027);
  });

  it('o backend põe as encerradas em seções próprias e o "Atualizar pelo PCA" não mexe nelas', () => {
    expect(fichasNucleo.secaoDaFicha({ status: v.STATUS_LEVADA, prioridade: 2 })).toBe('levadas');
    expect(fichasNucleo.secaoDaFicha({ status: v.STATUS_NAO_CONTINUADA, prioridade: 2 })).toBe('nao_continuadas');
    const c = contratacao(105, 2026);
    const atuais = { contratacoes: [c], fichas: [ficha(c, { status: v.STATUS_LEVADA, prioridade: 2 })], linhas: [], pca_mantidos: [] };
    const regras = { ETAPAS_LINHA: {}, fichaVazia: fichasNucleo.fichaVazia };
    const r = pcaNucleo.compararComPca({ '105/2026': { status: '1 - Em planejamento', ud: 'PROADI' } }, atuais, { agora: AGORA }, regras);
    expect(r.diferencas).toHaveLength(0);
    expect(r.fichas).toHaveLength(0);
  });
});

describe('virada do ano: ano em uso', () => {
  it('2026 até a primeira virada; depois, o da última virada feita', () => {
    const base = { tipo: 'ano', destino: '', decisao: '', usuario: '', detalhe: '', criado_em: '', atualizado_em: '' } as const;
    expect(anoEmUso([])).toBe(2026);
    expect(anoEmUso([{ ...base, id: 'ano|2027', ano: 2027, feita_em: '' }])).toBe(2026);
    expect(anoEmUso([{ ...base, id: 'ano|2027', ano: 2027, feita_em: AGORA }, { ...base, id: 'ano|2028', ano: 2028, feita_em: AGORA }])).toBe(2028);
    // Em janeiro, sem virada, as telas continuam em 2026
    expect(anoPadrao([contratacao(1, 2026), contratacao(1, 2027)], anoEmUso([]), new Date(2027, 0, 10))).toBe(2026);
  });

  it('nome da cópia de segurança feita antes da virada', () => {
    expect(v.nomeAntesDaVirada('Sistema CCA - dados', 2027, '20/12/2026 15h00')).toBe('Sistema CCA - dados (antes da virada 2027 - 20/12/2026 15h00)');
  });
});
