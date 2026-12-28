import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';
import { APP, somenteCelular } from './src/app.config.ts';

/**
 * Política de segurança da página (revisão de segurança, 27/11/2026), só no site publicado:
 * scripts só do próprio site (e o script de tema do index.html, pelo hash), conexões só com o backend
 * do Google. Se alguém conseguir injetar um script, o navegador não o executa nem deixa mandar dados para fora.
 */
function politicaDeSeguranca(): Plugin {
  let backendExtra = ''; // no teste com o servidor falso (modo "falso"), libera também o endereço dele
  return {
    name: 'politica-de-seguranca',
    apply: 'build',
    configResolved(config) {
      const url = config.env.VITE_URL_BACKEND as string | undefined;
      if (url) backendExtra = ' ' + new URL(url).origin;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          (m) => `'sha256-${createHash('sha256').update(m[1], 'utf8').digest('base64')}'`,
        );
        const politica = [
          "default-src 'self'",
          `script-src 'self' ${hashes.join(' ')}`,
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data:",
          "font-src 'self'",
          `connect-src 'self' https://script.google.com https://script.googleusercontent.com${backendExtra}`,
          "manifest-src 'self'",
          "worker-src 'self'",
          "base-uri 'self'",
          "form-action 'self'",
          "object-src 'none'",
        ].join('; ');
        return html.replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="${politica}" />`);
      },
    },
  };
}

// No GitHub Pages o app fica em https://<usuario>.github.io/<repositorio>/ (o workflow define BASE_PATH)
const BASE = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base: BASE,
  define: {
    __VERSAO__: JSON.stringify(`${process.env.npm_package_version} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`),
  },
  plugins: [
    preact(),
    politicaDeSeguranca(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: APP.nome,
        short_name: APP.nomeCurto,
        description: APP.descricao,
        lang: 'pt-BR',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: somenteCelular ? 'portrait' : 'any',
        background_color: '#f6f7f9',
        theme_color: APP.corPrimaria,
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: `${BASE}index.html`,
        navigateFallbackDenylist: [/\/manuais\//], // F26: o manual abre direto do site, não o app
        importScripts: ['atualiza-link.js'], // F20: link do demandante sempre na versão nova
        globIgnores: ['atualiza-link.js', 'manuais/**'], // manuais (≈4 MB cada) não vão para a cópia do aparelho
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
