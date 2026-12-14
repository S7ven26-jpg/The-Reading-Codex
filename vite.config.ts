/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH lo define GitHub Actions (/nombre-del-repo/). En local, './' funciona
// en cualquier carpeta porque la app usa HashRouter.
const base = process.env.BASE_PATH ?? './';

// Política de seguridad de contenido: solo en producción (el servidor de desarrollo
// de Vite necesita scripts inline para el hot reload).
const CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob: https://covers.openlibrary.org https://*.archive.org https://books.google.com http://books.google.com https://*.googleusercontent.com",
  "connect-src 'self' https://openlibrary.org https://covers.openlibrary.org https://*.archive.org https://www.googleapis.com",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "script-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'"
].join('; ');

const cspPlugin: Plugin = {
  name: 'codex-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`)
};

export default defineConfig({
  base,
  plugins: [
    react(),
    cspPlugin,
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.svg'],
      manifest: {
        name: 'The Reading Codex',
        short_name: 'Codex',
        description: 'Cada libro abre un universo. Tu biblioteca personal de lectura.',
        lang: 'es',
        theme_color: '#101210',
        background_color: '#101210',
        display: 'standalone',
        orientation: 'any',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Portadas remotas de Open Library / Google Books: caché, nunca obligatorio.
            urlPattern: ({ url }) =>
              url.hostname === 'covers.openlibrary.org' || url.hostname.endsWith('books.google.com'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'remote-covers',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 180 },
              cacheableResponse: { statuses: [0, 200] }
            }
          }
        ]
      }
    })
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}']
  }
});
