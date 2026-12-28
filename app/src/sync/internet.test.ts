// F25: saber se há internet de verdade e não gravar nada sem ela.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { definirSemInternet, listarFila, salvar } from '../dados/repositorio';
import { novoItem } from '../dominio/itens';
import { testarInternet } from './internet';

type Resposta = 'ok' | 'login-do-wifi' | 'falha';
function rede(site: Resposta, google: Resposta) {
  const fetch = vi.fn(async (url: string) => {
    const r = url.endsWith('conexao.txt') ? site : google;
    if (r === 'falha') throw new TypeError('Failed to fetch');
    return { ok: true, text: async () => (r === 'ok' ? 'ok' : '<html>Entre no Wi-Fi</html>') };
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  definirSemInternet(false);
});

describe('internet (F25)', () => {
  it('o arquivo do site respondeu: há internet, sem incomodar o servidor do Google', async () => {
    const fetch = rede('ok', 'ok');
    expect(await testarInternet()).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('só o site falhou: o Google confirma; os dois falharam (ou a página de login do Wi-Fi): sem internet', async () => {
    rede('falha', 'ok');
    expect(await testarInternet()).toBe(true);
    rede('falha', 'falha');
    expect(await testarInternet()).toBe(false);
    rede('login-do-wifi', 'falha');
    expect(await testarInternet()).toBe(false);
  });

  it('aparelho fora da rede: nem tenta', async () => {
    const fetch = rede('ok', 'ok');
    vi.stubGlobal('navigator', { onLine: false });
    expect(await testarInternet()).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sem internet, gravar é recusado; o que já estava na fila continua', async () => {
    await salvar('itens', novoItem({ id: 'a' }));
    const antes = await listarFila();
    expect(antes).toHaveLength(1);
    definirSemInternet(true);
    await expect(salvar('itens', novoItem({ id: 'b' }))).rejects.toThrow('Sem internet');
    expect(await listarFila()).toEqual(antes);
  });
});
