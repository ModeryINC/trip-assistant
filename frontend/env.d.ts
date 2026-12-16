/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" adds /dev/components to a production build (e2e only). */
  readonly VITE_DEV_COMPONENTS?: string;
}
