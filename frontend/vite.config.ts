import { copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import vueDevTools from 'vite-plugin-vue-devtools';

// https://vite.dev/config/
/**
 * GitHub Pages has no SPA rewrites: it serves 404.html for unknown paths. A copy of
 * index.html there lets a reload or a shared link of any route start the app.
 */
const spaFallback = (): Plugin => {
  let outDir = '';
  return {
    name: 'spa-fallback-404',
    apply: 'build',
    configResolved: (config) => void (outDir = resolve(config.root, config.build.outDir)),
    closeBundle: () => copyFileSync(join(outDir, 'index.html'), join(outDir, '404.html')),
  };
};

/**
 * Installable PWA (DESIGN.md §9: vite-plugin-pwa, generateSW). The app shell is precached and
 * every navigation falls back to it, so the app opens offline after the first visit.
 * - Updates wait until every tab of the app is closed (no reload under an unsaved entry).
 * - No service-worker cache for OSM tiles: the tile policy forbids offline use of
 *   tile.openstreetmap.org; tiles stay in the browser's HTTP cache per their headers.
 * - public/dev (placeholder photos for /dev/components) is not precached.
 */
const pwa = () =>
  VitePWA({
    registerType: 'prompt',
    injectRegister: 'script-defer',
    includeAssets: ['favicon.ico', 'icons/apple-touch-icon.png'],
    manifest: {
      name: 'Trip Assistant',
      short_name: 'Trip Assistant',
      description: 'Dziennik podróży: notatki, zdjęcia, ślady GPX i mapa, także bez internetu.',
      lang: 'pl',
      start_url: '.',
      scope: '.',
      display: 'standalone',
      theme_color: '#1a3d1a', // forest-900, as <meta name="theme-color">
      background_color: '#ebe3cf', // paper-2, the page background in the light theme
      // [PLACEHOLDER] icons until the logo exists (public/icons/icon.svg)
      icons: [
        { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        {
          src: 'icons/icon-maskable-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,woff2,svg,png,ico}'],
      globIgnores: ['dev/**'],
      navigateFallback: 'index.html',
      navigateFallbackDenylist: [/\/api\//],
      // Map tiles already seen stay for the field without signal (no bulk download: OSM's
      // tile policy): a tile seen comes from the cache, new ones from the network; 500 tiles
      // are kept for up to 30 days.
      runtimeCaching: [
        {
          urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
          handler: 'CacheFirst',
          options: {
            cacheName: 'osm-tiles',
            expiration: {
              maxEntries: 500,
              maxAgeSeconds: 30 * 24 * 60 * 60,
              purgeOnQuotaError: true,
            },
            cacheableResponse: { statuses: [200] },
          },
        },
      ],
    },
  });

/** Where /api goes in dev and preview: the FastAPI backend (API_PROXY_TARGET overrides). */
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8000';

export default defineConfig({
  // GitHub Pages serves the app from /<repo>/; set VITE_BASE in the deploy workflow
  base: process.env.VITE_BASE ?? '/',
  plugins: [vue(), tailwindcss(), vueDevTools(), spaFallback(), pwa()],
  // dev: the FastAPI backend on its default port, same origin as far as the browser knows
  server: { proxy: { '/api': apiTarget } },
  // integration e2e: the production build in front of the real backend (playwright.integration.config.ts)
  preview: { proxy: { '/api': apiTarget } },
  // vue-i18n feature flags: Composition API only, no devtools hooks in production.
  define: {
    __VUE_I18N_FULL_INSTALL__: true,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
