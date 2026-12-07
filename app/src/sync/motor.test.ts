// Testa o ciclo completo app ↔ backend usando o MESMO núcleo do Apps Script (backend/nucleo.js),
// com a planilha simulada em memória.
import 'fake-indexeddb/auto';
import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirBanco, fecharBanco, NOME_BANCO } from '../dados/db';
import { buscar, lerInterno, listarFila, salvar, salvarInterno, substituirLocais } from '../dados/repositorio';
import { ENTIDADES_TRABALHO, type Ficha, type RegistroSei } from '../dominio/tipos';
import { novoItem } from '../dominio/itens';
import { baixarTudo, carregarSessao, entrar, lerEstadoSync, lerMotivoSaida, lerSessao, sair, sincronizar } from './motor';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const acesso = require('../../../backend/acesso_nucleo.js');
const recomecar = require('../../../backend/recomecar_nucleo.js');
const { fichaVazia } = require('../../../backend/fichas_nucleo.js');

const TOKEN = 'segredo';
let tabelas: Record<string, ReturnType<typeof nucleo.tabelaEmMemoria>>;
let relogio = 0;
let geracaoPncp: string | undefined;
let geracaoTrabalho: string | undefined;
let geracaoDados: string | undefined;
let pedidos = 0;
/** Quem o servidor falso considera conectado (permissões); null = grava tudo. */
let usuarioServidor: { nivel: string; areas: string[] } | null = null;
const agoraServidor = () => new Date(Date.UTC(2026, 0, 1, 12, 0, relogio++)).toISOString();

function instalarServidor() {
  tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const req = JSON.parse(String(init.body));
    pedidos++;
    const vazio = (e: string, novo: { id: string; ano: number }) => (e === 'fichas' ? fichaVazia(novo.id, novo.ano) : null);
    const filtro = usuarioServidor ? acesso.filtroDePermissao(usuarioServidor, vazio) : undefined;
    const corpo =
      req.acao === 'login'
        ? { ok: true, token: TOKEN, trocar_senha: false, usuario: { id: req.usuario, login: req.usuario, nome: req.usuario, nivel: 'coordenacao', areas: [] } }
        : req.token !== TOKEN
          ? { ok: false, erro: 'A sessão não é mais válida. Entre novamente.', codigo: 401 }
          : req.acao === 'sair'
            ? { ok: true }
            : { ...nucleo.processar(tabelas, req, agoraServidor(), filtro), geracao_pncp: geracaoPncp, geracao_trabalho: geracaoTrabalho, geracao_dados: geracaoDados };
    return { ok: true, status: 200, json: async () => corpo } as Response;
  });
}

/** Simula outro aparelho enviando uma alteração direto ao servidor. */
function outroAparelhoEnvia(entidade: string, payload: { id: string }) {
  nucleo.processar(tabelas, { acao: 'sincronizar', operacoes: [{ id: 'x' + payload.id, entidade, registro_id: payload.id, operacao: 'alterar', payload }] }, agoraServidor());
}

beforeEach(async () => {
  await fecharBanco();
  await new Promise<void>((ok) => {
    const req = indexedDB.deleteDatabase(NOME_BANCO);
    req.onsuccess = req.onerror = req.onblocked = () => ok();
  });
  geracaoPncp = undefined;
  geracaoTrabalho = undefined;
  geracaoDados = undefined;
  usuarioServidor = null;
  instalarServidor();
  await entrar('teste', 'x'); // cada teste começa com uma sessão aberta
  await sincronizar();
});

const item = (id: string, titulo: string, atualizado = '2026-01-01T10:00:00.000Z') =>
  ({ ...novoItem({ id, titulo }), atualizado_em: atualizado, criado_em: atualizado });

describe('núcleo do backend', () => {
  it('linha ↔ registro preserva tipos', () => {
    const reg = { ...item('a', 'x'), data: null, hora: '10:00' };
    expect(nucleo.linhaParaRegistro('itens', nucleo.registroParaLinha('itens', reg, 'T'))).toEqual(reg);
  });
  it('versão antiga não sobrescreve a mais nova', () => {
    outroAparelhoEnvia('itens', item('a', 'nova', '2026-01-01T12:00:00.000Z'));
    outroAparelhoEnvia('itens', item('a', 'velha', '2026-01-01T09:00:00.000Z'));
    expect(tabelas.itens.linhas()[0][1]).toBe('nova');
  });
});

describe('sincronização', () => {
  it('envia a fila local e a esvazia', async () => {
    await salvar('itens', item('i1', 'Primeiro'));
    await sincronizar();
    expect(await listarFila()).toHaveLength(0);
    expect(tabelas.itens.linhas().map((l: string[]) => l[1])).toEqual(['Primeiro']);
    expect(lerEstadoSync().status).toBe('sincronizado');
  });

  it('recebe o que outro aparelho enviou, sem devolver à fila', async () => {
    outroAparelhoEnvia('itens', item('i9', 'Do celular'));
    await sincronizar();
    expect((await buscar('itens', 'i9'))?.titulo).toBe('Do celular');
    expect(await listarFila()).toHaveLength(0);
  });

  it('sessão vencida: volta ao login, mas guarda as alterações ainda não enviadas', async () => {
    await salvarInterno('_conexao', { url: 'https://exemplo/exec', token: 'errado' });
    await salvar('itens', item('i1', 'x'));
    await sincronizar();
    expect(lerEstadoSync().status).toBe('desconectado');
    expect(lerSessao()).toBeNull();
    expect(lerMotivoSaida()).toMatch(/Entre novamente/);
    expect(await listarFila()).toHaveLength(1);
    expect(await buscar('itens', 'i1')).toBeTruthy();
  });

  it('sessão vencida sem nada pendente: apaga os dados do aparelho', async () => {
    outroAparelhoEnvia('itens', item('i9', 'Do celular'));
    await sincronizar();
    await salvarInterno('_conexao', { url: 'https://exemplo/exec', token: 'errado' });
    await sincronizar();
    expect(await buscar('itens', 'i9')).toBeUndefined();
  });

  it('Sair apaga os dados; outra pessoa que entra não vê nada da anterior', async () => {
    await entrar('maria', 'x');
    await sincronizar();
    // Algo que só existe neste aparelho (não está na planilha) e uma alteração ainda não enviada
    await substituirLocais([{ entidade: 'itens', id: 'z', registro: item('z', 'só no aparelho') }]);
    await salvarInterno('_conexao', undefined); // sem conexão: a alteração fica na fila
    await salvar('itens', item('i1', 'da Maria'));
    await entrar('joao', 'x'); // mesmo aparelho, outra pessoa (sem ter saído)
    await sincronizar();
    expect(await buscar('itens', 'z')).toBeUndefined();
    expect(await buscar('itens', 'i1')).toBeUndefined();
    expect(await listarFila()).toHaveLength(0);
    await sair();
    expect(lerSessao()).toBeNull();
    expect(await lerInterno('_conexao')).toBeUndefined();
  });

  it('aparelho com o antigo código APP1 (sem sessão): descarta e pede login', async () => {
    await salvarInterno('_sessao', undefined);
    await salvarInterno('_conexao', { url: 'https://exemplo/exec', token: 'codigo-antigo' });
    expect(await carregarSessao()).toBeNull();
    expect(await lerInterno('_conexao')).toBeUndefined();
    expect(lerMotivoSaida()).toMatch(/usuário e senha/);
  });

  it('o servidor recusa ou corrige: o aparelho fica com a versão do servidor', async () => {
    const ficha = (m: object) => ({ ...fichaVazia('c1', 2026), criado_em: '2026-01-01T10:00:00.000Z', atualizado_em: '2026-01-01T10:00:00.000Z', ...m });
    outroAparelhoEnvia('fichas', ficha({ prioridade: 2 }));
    await sincronizar();
    // DAPC: muda a prioridade (não pode) e o valor de pesquisa (pode)
    usuarioServidor = { nivel: 'servidor', areas: ['DAPC'] };
    await salvar('fichas', ficha({ prioridade: 5, valor_pesquisa: 99 }));
    await sincronizar();
    expect(await buscar('fichas', 'c1')).toMatchObject({ prioridade: 2, valor_pesquisa: 99 });
    // Sem permissão nenhuma: a alteração sai da fila e o aparelho volta à versão do servidor
    usuarioServidor = { nivel: 'servidor', areas: ['CCA'] };
    await salvar('fichas', ficha({ prioridade: 1, valor_pesquisa: 99 }));
    await sincronizar();
    expect(await listarFila()).toHaveLength(0);
    expect((await buscar('fichas', 'c1'))?.prioridade).toBe(2);
    expect(lerEstadoSync().status).toBe('sincronizado');
  });

  it('envia em lotes', async () => {
    for (let n = 0; n < 120; n++) await salvar('itens', item(`i${n}`, `item ${n}`));
    await sincronizar();
    expect(await listarFila()).toHaveLength(0);
    expect(tabelas.itens.linhas()).toHaveLength(120);
  });

  it('"baixar tudo" restaura um aparelho vazio', async () => {
    outroAparelhoEnvia('itens', item('i1', 'a'));
    await sincronizar();
    await (await abrirBanco()).clear('itens');
    await baixarTudo();
    expect((await buscar('itens', 'i1'))?.titulo).toBe('a');
  });
});

describe('entidade nova numa versão nova do app', () => {
  it('se o aparelho não conhecia a entidade na última sincronização, baixa tudo uma vez', async () => {
    outroAparelhoEnvia('itens', item('n1', 'Criado antes de o aparelho se atualizar'));
    await salvarInterno('_cursor', '2999-01-01T00:00:00.000Z'); // cursor já passou do registro
    await salvarInterno('_entidades', []); // versão antiga: não conhecia "itens"
    await sincronizar();
    expect((await buscar('itens', 'n1'))?.titulo).toBe('Criado antes de o aparelho se atualizar');
    expect(await lerInterno<string[]>('_entidades')).toContain('itens');
  });
});

describe('dados importados do PNCP apagados no servidor (modo de teste)', () => {
  it('o aparelho apaga a cópia dele e baixa de novo', async () => {
    const contratacao = { id: '158565-1/2026', pgc: '01/2026', ano: 2026, objeto: 'X', categoria: 'TIC', valor_estimado: 1, previsao_inicio: null, qtd_itens: 1, situacao_pncp: 'no_plano', pca_status: '', pca_ud: '', pca_integrante: '', pca_processo: '', pca_modalidade: '', pca_id: '', criado_em: 'T', atualizado_em: 'T' };
    geracaoPncp = '1';
    tabelas.contratacoes.anexar(nucleo.registroParaLinha('contratacoes', contratacao, agoraServidor()));
    await sincronizar();
    expect(await buscar('contratacoes', contratacao.id)).toBeTruthy();

    // "Apagar dados importados": servidor esvazia a aba e muda a geração
    tabelas.contratacoes.linhas().length = 0;
    geracaoPncp = '2';
    await sincronizar();
    expect(await buscar('contratacoes', contratacao.id)).toBeUndefined();
    expect(await lerInterno('_geracao_pncp')).toBe('2');

    // Nova importação chega normalmente depois
    tabelas.contratacoes.anexar(nucleo.registroParaLinha('contratacoes', { ...contratacao, objeto: 'Y' }, agoraServidor()));
    await sincronizar();
    expect((await buscar('contratacoes', contratacao.id))?.objeto).toBe('Y');
  });
});

describe('restaurar uma cópia de segurança (geração dos dados)', () => {
  const sei: RegistroSei = { id: 'c9', ano: 2026, link: 'https://depois', teste_em: '', teste_resultado: '', teste_processo: '', teste_detalhe: '', criado_em: 'T', atualizado_em: 'T' };

  it('o aparelho apaga TUDO (inclusive o que não é dado de trabalho) e baixa a planilha restaurada', async () => {
    geracaoDados = '1';
    tabelas.sei.anexar(nucleo.registroParaLinha('sei', sei, agoraServidor()));
    await sincronizar();
    expect((await buscar('sei', 'c9'))?.link).toBe('https://depois');
    // A cópia restaurada é de antes desse link
    tabelas.sei.linhas().length = 0;
    geracaoDados = '2';
    await sincronizar();
    expect(await buscar('sei', 'c9')).toBeUndefined();
    expect(await lerInterno('_geracao_dados')).toBe('2');
    expect(await listarFila()).toEqual([]);
  });

  it('a primeira vez que o aparelho vê a geração não apaga nada', async () => {
    tabelas.sei.anexar(nucleo.registroParaLinha('sei', sei, agoraServidor()));
    await sincronizar();
    geracaoDados = '5';
    await sincronizar();
    expect((await buscar('sei', 'c9'))?.link).toBe('https://depois');
  });
});

describe('recomeçar dados de trabalho (modo de teste)', () => {
  const ficha = (ud: string, atualizado_em = 'T'): Ficha => ({ ...fichaVazia('c1', 2026), ud, criado_em: 'T', atualizado_em });
  const sei: RegistroSei = { id: 'c1', ano: 2026, link: 'https://x', teste_em: '', teste_resultado: '', teste_processo: '', teste_detalhe: '', criado_em: 'T', atualizado_em: 'T' };
  const preparar = async () => {
    tabelas.fichas.anexar(nucleo.registroParaLinha('fichas', ficha('teste'), agoraServidor()));
    tabelas.sei.anexar(nucleo.registroParaLinha('sei', sei, agoraServidor()));
    await sincronizar();
    expect((await buscar('fichas', 'c1'))?.ud).toBe('teste');
  };
  const noServidor = () => {
    tabelas.fichas.linhas().length = 0;
    // mesmo com data mais antiga que a da cópia local, vale a do servidor
    tabelas.fichas.anexar(nucleo.registroParaLinha('fichas', ficha('do PCA', 'A'), agoraServidor()));
    geracaoTrabalho = '2';
  };

  it('apaga a cópia e a fila do aparelho, baixa o novo e mantém o link do SEI', async () => {
    geracaoTrabalho = '1';
    await preparar();
    noServidor();
    await sincronizar();
    expect((await buscar('fichas', 'c1'))?.ud).toBe('do PCA');
    expect((await buscar('sei', 'c1'))?.link).toBe('https://x');
    expect(await listarFila()).toEqual([]);
  });

  it('aparelho com versão antiga do app, que não conhecia a geração, também é limpo', async () => {
    await preparar();
    noServidor();
    await sincronizar();
    expect((await buscar('fichas', 'c1'))?.ud).toBe('do PCA');
  });

  it('entrar num aparelho vazio não baixa tudo duas vezes', async () => {
    noServidor();
    await sair();
    await entrar('teste', 'x');
    await sincronizar();
    const antes = pedidos;
    await sincronizar();
    expect(pedidos - antes).toBe(1);
    expect((await buscar('fichas', 'c1'))?.ud).toBe('do PCA');
  });

  it('só o Administrador, com o modo administrador ligado, no modo de teste e com a palavra', () => {
    const adm = { nivel: 'administrador', poderes: { gerencia: true } };
    const pode = (u: object | null, teste = true, palavra: unknown = 'RECOMEÇAR') => recomecar.problemaParaRecomecar(u, teste, palavra) === '';
    expect(pode(adm)).toBe(true);
    expect(pode(adm, true, ' recomeçar ')).toBe(true);
    expect(pode(adm, false)).toBe(false);
    for (const p of ['', 'sim', undefined]) expect(pode(adm, true, p ?? null)).toBe(false);
    expect(pode({ ...adm, poderes: { gerencia: false, coordena: true } })).toBe(false);
    expect(pode({ nivel: 'coordenacao', poderes: { gerencia: true, coordena: true } })).toBe(false); // delegado não basta
    expect(pode(null)).toBe(false);
  });

  it('o que apaga é igual no servidor e no aparelho, e nunca usuários, cadastros, SEI, feriados ou PNCP', () => {
    expect(recomecar.ENTIDADES_TRABALHO).toEqual([...ENTIDADES_TRABALHO]);
    for (const e of ['sei', 'sei_leituras', 'cadastros', 'opcoes', 'feriados', 'contratacoes', 'pncp_itens', 'historico', 'sincronizacoes']) expect(recomecar.ENTIDADES_TRABALHO).not.toContain(e);
  });
});
