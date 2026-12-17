/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vue" />

interface ImportMetaEnv {
  /** "true" adds /dev/components to a production build (e2e only). */
  readonly VITE_DEV_COMPONENTS?: string;
  /** Backend base URL ending in /api, e.g. https://<service>.onrender.com/api. Default: /api (same origin, dev proxy). */
  readonly VITE_API_URL?: string;
}

/** This build (vite.config.ts `define`): package version, short commit or "dev", ISO build time. */
declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string;
declare const __APP_BUILT__: string;
