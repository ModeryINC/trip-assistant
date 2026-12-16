import { copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig, type Plugin } from 'vite';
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

/** Where /api goes in dev and preview: the FastAPI backend (API_PROXY_TARGET overrides). */
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8000';

export default defineConfig({
  // GitHub Pages serves the app from /<repo>/; set VITE_BASE in the deploy workflow
  base: process.env.VITE_BASE ?? '/',
  plugins: [vue(), tailwindcss(), vueDevTools(), spaFallback()],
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
