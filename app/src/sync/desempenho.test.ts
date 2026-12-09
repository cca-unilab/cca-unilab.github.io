// Testes das mudanças de desempenho do servidor (09/12/2026): a sincronização pula as abas que não mudaram depois do
// cursor do aparelho, e o "último uso" da sessão é gravado no máximo a cada 5 minutos.
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const acesso = require('../../../backend/acesso_nucleo.js');

function tabelas() {
  const t: Record<string, any> = {};
  Object.keys(nucleo.ESQUEMA).forEach((e) => (t[e] = nucleo.tabelaEmMemoria()));
  return t;
}

function item(id: string, quando: string) {
  return { id, titulo: id, descricao: '', data: null, hora: null, status: 'aberto', criado_em: quando, atualizado_em: quando };
}

describe('sincronização: só as abas que mudaram', () => {
  it('a aba marcada "sem mudança" nem é lida; as outras são', () => {
    const t = tabelas();
    t.itens.anexar(nucleo.registroParaLinha('itens', item('a', '2026-12-09T10:00:00Z'), '2026-12-09T10:00:00Z'));
    let leituras = 0;
    const lerItens = t.itens.linhas;
    t.itens.linhas = () => (leituras++, lerItens());

    const pular = (entidade: string) => entidade === 'itens';
    const r = nucleo.processar(t, { acao: 'sincronizar', operacoes: [], cursor: '2026-12-09T09:00:00Z' }, '2026-12-09T11:00:00Z', null, pular);
    expect(leituras).toBe(0);
    expect(r.dados.itens).toEqual([]);
    expect(Object.keys(r.dados)).toEqual(Object.keys(nucleo.ESQUEMA));
  });

  it('sem cursor (primeira vez ou depois de recomeçar) lê tudo, mesmo marcada', () => {
    const t = tabelas();
    t.itens.anexar(nucleo.registroParaLinha('itens', item('a', '2026-12-09T10:00:00Z'), '2026-12-09T10:00:00Z'));
    const r = nucleo.processar(t, { acao: 'sincronizar', operacoes: [] }, '2026-12-09T11:00:00Z', null, () => true);
    expect(r.dados.itens.map((x: any) => x.id)).toEqual(['a']);
  });

  it('a gravação do próprio pedido volta na resposta (a marca é consultada depois de gravar)', () => {
    const t = tabelas();
    const marcas: Record<string, string> = { itens: '2026-12-09T08:00:00Z' };
    const original = t.itens.anexar;
    t.itens.anexar = (v: string[]) => {
      marcas.itens = v[v.length - 1];
      original(v);
    };
    const semMudanca = (e: string, cursor: string) => !!marcas[e] && marcas[e] <= cursor;
    const op = { id: 'op1', entidade: 'itens', registro_id: 'b', operacao: 'criar', payload: item('b', '2026-12-09T10:30:00Z') };
    const r = nucleo.processar(t, { acao: 'sincronizar', operacoes: [op], cursor: '2026-12-09T09:00:00Z' }, '2026-12-09T11:00:00Z', null, semMudanca);
    expect(r.dados.itens.map((x: any) => x.id)).toEqual(['b']);
  });
});

describe('sessão: "último uso" gravado no máximo a cada 5 minutos', () => {
  let ctx: any;
  const relogio = (iso: string) => {
    ctx.agora = new Date(iso).toISOString();
    ctx.hoje = iso.slice(0, 10);
  };
  const tabela = () => {
    const linhas: string[][] = [];
    let gravacoes = 0;
    return {
      linhas: () => linhas,
      atualizar: (i: number, v: string[]) => ((linhas[i] = v), gravacoes++),
      anexar: (v: string[]) => linhas.push(v),
      gravacoes: () => gravacoes,
    };
  };

  beforeEach(() => {
    ctx = {
      usuarios: tabela(),
      sessoes: tabela(),
      auditar: () => undefined,
      cripto: {
        sha256: (t: string) => createHash('sha256').update(t, 'utf8').digest('hex'),
        aleatorioHex: (n: number) => randomBytes(n).toString('hex').slice(0, n),
      },
    };
    relogio('2026-12-09T12:00:00Z');
  });

  function sessaoAberta() {
    const { senha } = acesso.prepararAdministrador(ctx, 'chefe@unilab.edu.br', 'Chefe');
    const l = acesso.entrar(ctx, 'chefe', senha);
    acesso.trocarSenha(ctx, acesso.validarSessao(ctx, l.token, true), '', 'girassol azul');
    return acesso.entrar(ctx, 'chefe', 'girassol azul').token;
  }

  it('uso dentro de 5 minutos não grava de novo; depois de 5 minutos grava', () => {
    const token = sessaoAberta();
    const antes = ctx.sessoes.gravacoes();
    relogio('2026-12-09T12:03:00Z');
    expect(acesso.validarSessao(ctx, token, true).ok).toBe(true);
    expect(ctx.sessoes.gravacoes()).toBe(antes);
    relogio('2026-12-09T12:05:00Z');
    expect(acesso.validarSessao(ctx, token, true).ok).toBe(true);
    expect(ctx.sessoes.gravacoes()).toBe(antes + 1);
  });

  it('a sessão nunca dura mais que 2 horas sem uso', () => {
    const token = sessaoAberta();
    relogio('2026-12-09T12:04:00Z');
    acesso.validarSessao(ctx, token, true); // não gravado (menos de 5 min)
    relogio('2026-12-09T14:00:01Z');
    expect(acesso.validarSessao(ctx, token, false).erro).toMatch(/2 horas/);
  });
});

describe('app: ao voltar à aba, sincroniza só depois de 2 minutos', async () => {
  const { precisaSincronizarAoVoltar } = await import('./motor');
  const agora = new Date('2026-12-09T12:00:00Z').getTime();
  it('última sincronização há menos de 2 minutos: não sincroniza', () => {
    expect(precisaSincronizarAoVoltar('2026-12-09T11:58:30Z', 0, agora)).toBe(false);
  });
  it('há 2 minutos ou mais: sincroniza', () => {
    expect(precisaSincronizarAoVoltar('2026-12-09T11:58:00Z', 0, agora)).toBe(true);
  });
  it('nunca sincronizou, ou há algo esperando envio: sincroniza', () => {
    expect(precisaSincronizarAoVoltar(null, 0, agora)).toBe(true);
    expect(precisaSincronizarAoVoltar('2026-12-09T11:59:50Z', 3, agora)).toBe(true);
  });
});
