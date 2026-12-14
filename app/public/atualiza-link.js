// F20 (14/12/2026): carregado pelo service worker (vite.config.ts, importScripts). Quem já tinha aberto o sistema guarda a versão
// antiga no navegador; ao abrir um link de itens do TR (endereço com "?itens"), a versão nova entra na hora, sem precisar de "Atualizar".
// Só quando TODAS as abas do sistema são desse link (nunca recarrega uma aba com login) e só logo depois de abrir (nunca no meio
// do preenchimento). Nos outros casos, vale o de sempre: a versão nova espera.
const INICIO = Date.now();
const PRAZO_MS = 15000;

const abas = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });
const ehLink = (aba) => new URL(aba.url).searchParams.has('itens');
let assumir = false;

self.addEventListener('install', () => {
  const eu = self.registration.installing || self.serviceWorker;
  if (!eu || !self.registration.active) return;
  eu.addEventListener('statechange', async () => {
    if (eu.state !== 'installed' || Date.now() - INICIO > PRAZO_MS) return;
    const abertas = await abas();
    if (!abertas.length || !abertas.every(ehLink)) return;
    assumir = true;
    self.skipWaiting();
  });
});

self.addEventListener('activate', () => {
  if (!assumir) return;
  // Sem waitUntil: a página nova só é entregue depois que a ativação termina
  void abas().then((abertas) => abertas.filter(ehLink).forEach((aba) => aba.navigate(aba.url).catch(() => undefined)));
});
