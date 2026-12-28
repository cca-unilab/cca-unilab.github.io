// F25 (28/12/2026): há internet de verdade? O navegador só sabe se o aparelho está numa rede (o Wi-Fi pode estar sem internet),
// então pedimos um arquivo minúsculo do próprio site (public/conexao.txt, que nunca vai para a cópia do aparelho) e, se ele não
// vier, tentamos o servidor do Google. Só com as duas falhas o sistema se considera sem internet.
import { URL_BACKEND } from '../app.config';
import { definirSemInternet } from '../dados/repositorio';

/** 'verificando' = o app acabou de abrir e ainda não se sabe. */
export type Internet = 'verificando' | 'com' | 'sem';

const LIMITE_SITE_MS = 5_000;
const LIMITE_GOOGLE_MS = 8_000;
const INTERVALO_COM_MS = 30_000;
const INTERVALO_SEM_MS = 5_000;

let estado: Internet = 'verificando';
let ligado = false;
let emAndamento: Promise<boolean> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const ouvintes = new Set<(i: Internet) => void>();

const foraDaRede = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export const lerInternet = () => estado;
export const semInternet = () => estado === 'sem' || foraDaRede();

export function aoMudarInternet(fn: (i: Internet) => void): () => void {
  ouvintes.add(fn);
  return () => void ouvintes.delete(fn);
}

function definir(novo: Internet) {
  if (novo === estado) return;
  estado = novo;
  definirSemInternet(novo === 'sem');
  ouvintes.forEach((fn) => fn(novo));
}

/** Uma verificação completa. Uma página de login do Wi-Fi no lugar do arquivo não conta como internet. */
export async function testarInternet(): Promise<boolean> {
  if (foraDaRede()) return false;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}conexao.txt`, { cache: 'no-store', signal: AbortSignal.timeout(LIMITE_SITE_MS) });
    if (r.ok && (await r.text()).trim() === 'ok') return true;
  } catch {
    /* tenta o Google */
  }
  try {
    // no-cors: basta saber que o servidor respondeu
    await fetch(URL_BACKEND, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(LIMITE_GOOGLE_MS) });
    return true;
  } catch {
    return false;
  }
}

/** Verifica agora e atualiza o estado. Chamadas simultâneas usam a mesma verificação. */
export function conferirInternet(): Promise<boolean> {
  if (!ligado) return Promise.resolve(!semInternet()); // testes e partes sem o vigia
  if (emAndamento) return emAndamento;
  clearTimeout(timer);
  emAndamento = testarInternet()
    .then((ok) => {
      const vale = ok && !foraDaRede(); // pode ter caído enquanto verificava
      definir(vale ? 'com' : 'sem');
      return vale;
    })
    .finally(() => {
      emAndamento = null;
      agendar();
    });
  return emAndamento;
}

function agendar() {
  clearTimeout(timer);
  timer = setTimeout(
    () => {
      // Aba escondida e com internet: não gasta pedidos; confere quando a pessoa voltar
      if (estado === 'com' && document.visibilityState === 'hidden') return agendar();
      void conferirInternet();
    },
    estado === 'sem' ? INTERVALO_SEM_MS : INTERVALO_COM_MS,
  );
}

/** Liga o vigia (main.tsx): ao abrir, ao mudar de rede, ao voltar à aba, a cada 30 s e, sem internet, a cada 5 s. */
export function vigiarInternet() {
  if (ligado) return;
  ligado = true;
  window.addEventListener('offline', () => definir('sem'));
  window.addEventListener('online', () => void conferirInternet());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void conferirInternet());
  void conferirInternet();
}
