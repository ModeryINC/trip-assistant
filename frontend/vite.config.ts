import { copyFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import vueDevTools from 'vite-plugin-vue-devtools';

// https://vite.dev/config/

/** What this build is, for Diagnostics: the package version, the commit (GitHub Actions sets GITHUB_SHA), the time. */
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};
const build = {
  __APP_VERSION__: JSON.stringify(pkg.version),
  __APP_COMMIT__: JSON.stringify((process.env.GITHUB_SHA ?? 'dev').slice(0, 7)),
  __APP_BUILT__: JSON.stringify(new Date().toISOString()),
};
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
 * - A new version waits until the user picks "Odśwież" in a toast (no reload under an unsaved
 *   entry) or closes every tab; registered from the app (src/services/pwa/update.ts).
 * - No service-worker cache for OSM tiles: the tile policy forbids offline use of
 *   tile.openstreetmap.org; tiles stay in the browser's HTTP cache per their headers.
 * - public/dev (placeholder photos for /dev/components) is not precached.
 */
const pwa = () =>
  VitePWA({
    registerType: 'prompt',
    injectRegister: false,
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
    ...build,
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
