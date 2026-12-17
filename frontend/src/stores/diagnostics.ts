import { defineStore } from 'pinia';
import { ref } from 'vue';

import { ApiError } from '@/api/client';

export interface ServerHealth {
  /** ok: answers and its database works; degraded: answers without a database (503). */
  state: 'ok' | 'degraded' | 'down';
  /** Round trip of the request, ms. */
  ms: number | null;
  version: string | null;
  commit: string | null;
  database: 'ok' | 'error' | null;
  storage: 'configured' | 'not_configured' | null;
}

interface HealthBody {
  status: 'ok' | 'degraded';
  version: string;
  commit: string;
  checks: { database: 'ok' | 'error'; storage: 'configured' | 'not_configured' };
}

/** Diagnostics' server check (14.2): GET /health, timed, on demand. */
export const useDiagnostics = defineStore('diagnostics', () => {
  let api: { get: <T>(path: string) => Promise<T> } | null = null;
  const health = ref<ServerHealth | null>(null);
  const checking = ref(false);

  async function check() {
    if (!api) throw new Error('useDiagnostics: call use(api) first');
    checking.value = true;
    const started = performance.now();
    try {
      const body = await api.get<Partial<HealthBody>>('/health');
      health.value = {
        state: body.status === 'degraded' ? 'degraded' : 'ok',
        ms: Math.round(performance.now() - started),
        version: body.version ?? null,
        commit: body.commit?.slice(0, 7) ?? null,
        database: body.checks?.database ?? null,
        storage: body.checks?.storage ?? null,
      };
    } catch (error) {
      const answered = error instanceof ApiError && error.status === 503;
      health.value = {
        state: answered ? 'degraded' : 'down',
        ms: answered ? Math.round(performance.now() - started) : null,
        version: null,
        commit: null,
        database: answered ? 'error' : null,
        storage: null,
      };
    } finally {
      checking.value = false;
    }
  }

  return { health, checking, check, use: (client: NonNullable<typeof api>) => void (api = client) };
});
