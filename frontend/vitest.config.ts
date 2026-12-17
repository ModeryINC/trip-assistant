import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    // Tests may define small host components with template strings: use the full build.
    // The PWA plugin's virtual module does not load under Vitest: a stub stands in.
    resolve: {
      alias: {
        vue: 'vue/dist/vue.esm-bundler.js',
        'virtual:pwa-register/vue': fileURLToPath(
          new URL('./src/test/pwaRegister.ts', import.meta.url),
        ),
      },
    },
    test: {
      environment: 'jsdom',
      exclude: [...configDefaults.exclude, 'e2e/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
      setupFiles: ['./src/test/setup.ts'],
      coverage: {
        provider: 'v8',
        include: ['src/**'],
        exclude: ['src/test/**', '**/__tests__/**'],
      },
    },
  }),
);
