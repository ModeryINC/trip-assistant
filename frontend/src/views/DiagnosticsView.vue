<script setup lang="ts">
import { CircleCheck, CircleHelp, CircleMinus, CircleX, RefreshCw } from '@lucide/vue';
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import ClearLocalData from '@/components/diagnostics/ClearLocalData.vue';
import SyncStatus from '@/components/SyncStatus.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseIcon from '@/components/ui/BaseIcon.vue';
import {
  BUILD,
  bytes,
  permissions,
  persist,
  storage,
  PERMISSIONS,
  type PermissionAnswer,
  type StorageInfo,
} from '@/services/diagnostics';
import { useDiagnostics } from '@/stores/diagnostics';
import { useSync } from '@/stores/sync';
import { useToasts } from '@/stores/toasts';

/**
 * Diagnostics (14.2): what runs where, whether the server answers, what waits to be sent,
 * what the browser allows and keeps, and a way to start this device over. For a person
 * helping someone over the phone as much as for the owner: plain words, every state named.
 */
const { t, n, d } = useI18n();
const diagnostics = useDiagnostics();
const sync = useSync();
const toasts = useToasts();

const allowed = ref<Record<string, PermissionAnswer> | null>(null);
const space = ref<StorageInfo | null>(null);
const refresh = async () => {
  [allowed.value, space.value] = await Promise.all([permissions(), storage()]);
};
onMounted(() => void Promise.all([diagnostics.check(), refresh()]));

const health = computed(() => diagnostics.health);
const serverState = computed(() => {
  const now = health.value;
  if (diagnostics.checking) return t('diagnostics.checking');
  if (!now) return '';
  const state = t(`diagnostics.health.${now.state}`);
  return now.ms === null ? state : `${state} · ${t('diagnostics.ms', { ms: n(now.ms) })}`;
});
const built = d(new Date(BUILD.built), 'day');

const size = (count: number) => {
  const { value, unit } = bytes(count);
  return n(value, {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: 1,
  } as Intl.NumberFormatOptions);
};
const used = computed(() => {
  const { usage, quota } = space.value ?? {};
  if (usage == null) return t('diagnostics.unknown');
  if (!quota) return size(usage);
  const share = n(usage / quota, { style: 'percent', maximumFractionDigits: 1 });
  return t('diagnostics.storageOf', { used: size(usage), quota: size(quota), share });
});

const ICONS = {
  granted: CircleCheck,
  prompt: CircleHelp,
  denied: CircleX,
  unsupported: CircleMinus,
} as const;

async function keep() {
  const granted = await persist();
  toasts.show(t(granted ? 'diagnostics.persisted' : 'diagnostics.notPersisted'), {
    tone: granted ? 'success' : 'info',
  });
  await refresh();
}
</script>

<template>
  <div class="diagnostics">
    <header class="diagnostics__header">
      <h1>{{ t('diagnostics.title') }}</h1>
      <p class="diagnostics__lead">{{ t('diagnostics.lead') }}</p>
    </header>

    <section class="diagnostics__card" aria-labelledby="d-versions">
      <h2 id="d-versions">{{ t('diagnostics.versions') }}</h2>
      <dl>
        <div>
          <dt>{{ t('diagnostics.app') }}</dt>
          <dd>
            {{
              t('diagnostics.build', { version: BUILD.version, commit: BUILD.commit, date: built })
            }}
          </dd>
        </div>
        <div>
          <dt>{{ t('diagnostics.server') }}</dt>
          <dd>
            {{
              health?.version
                ? t('diagnostics.serverBuild', { version: health.version, commit: health.commit })
                : t('diagnostics.unknown')
            }}
          </dd>
        </div>
      </dl>
    </section>

    <section class="diagnostics__card" aria-labelledby="d-connection">
      <h2 id="d-connection">{{ t('diagnostics.connection') }}</h2>
      <dl aria-live="polite">
        <div>
          <dt>{{ t('diagnostics.internet') }}</dt>
          <dd>{{ t(sync.online ? 'diagnostics.online' : 'diagnostics.offline') }}</dd>
        </div>
        <div>
          <dt>{{ t('diagnostics.server') }}</dt>
          <dd>{{ serverState }}</dd>
        </div>
        <div v-if="health?.database">
          <dt>{{ t('diagnostics.database') }}</dt>
          <dd>{{ t(`diagnostics.databaseState.${health.database}`) }}</dd>
        </div>
        <div v-if="health?.storage">
          <dt>{{ t('diagnostics.photoStorage') }}</dt>
          <dd>{{ t(`diagnostics.storageState.${health.storage}`) }}</dd>
        </div>
      </dl>
      <BaseButton
        size="sm"
        :icon="RefreshCw"
        :loading="diagnostics.checking"
        @click="diagnostics.check()"
      >
        {{ t('diagnostics.checkAgain') }}
      </BaseButton>
    </section>

    <section class="diagnostics__card" aria-labelledby="d-sync">
      <h2 id="d-sync">{{ t('diagnostics.sync') }}</h2>
      <SyncStatus />
    </section>

    <section class="diagnostics__card" aria-labelledby="d-permissions">
      <h2 id="d-permissions">{{ t('diagnostics.permissions') }}</h2>
      <dl v-if="allowed">
        <div v-for="name in PERMISSIONS" :key="name">
          <dt>{{ t(`diagnostics.permission.${name}`) }}</dt>
          <dd class="diagnostics__state" :data-state="allowed[name]">
            <BaseIcon :icon="ICONS[allowed[name]!]" :size="16" />
            {{ t(`diagnostics.permissionState.${allowed[name]}`) }}
          </dd>
        </div>
      </dl>
      <p class="diagnostics__hint">{{ t('diagnostics.permissionsHint') }}</p>
    </section>

    <section class="diagnostics__card" aria-labelledby="d-storage">
      <h2 id="d-storage">{{ t('diagnostics.storage') }}</h2>
      <dl>
        <div>
          <dt>{{ t('diagnostics.used') }}</dt>
          <dd>{{ used }}</dd>
        </div>
        <div>
          <dt>{{ t('diagnostics.kept') }}</dt>
          <dd>
            {{
              space?.persisted == null
                ? t('diagnostics.unknown')
                : t(space.persisted ? 'diagnostics.keptYes' : 'diagnostics.keptNo')
            }}
          </dd>
        </div>
      </dl>
      <BaseButton v-if="space?.persisted === false" size="sm" @click="keep">
        {{ t('diagnostics.askToKeep') }}
      </BaseButton>
    </section>

    <section class="diagnostics__card" aria-labelledby="d-clear">
      <h2 id="d-clear">{{ t('diagnostics.local') }}</h2>
      <ClearLocalData @cleared="refresh" />
    </section>
  </div>
</template>

<style scoped>
.diagnostics {
  display: grid;
  gap: var(--space-6);
  max-inline-size: var(--measure);
}

.diagnostics__header {
  display: grid;
  gap: var(--space-2);
}

.diagnostics__lead,
.diagnostics__hint {
  color: var(--color-muted);
}

.diagnostics__hint {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
}

.diagnostics__card {
  display: grid;
  gap: var(--space-4);
  justify-items: start;
  padding: var(--space-6);
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-paper);

  > dl {
    display: grid;
    gap: var(--space-2);
    justify-self: stretch;
    margin: 0;

    > div {
      display: grid;
      grid-template-columns: minmax(8rem, 1fr) 2fr;
      gap: var(--space-3);
      padding-block-end: var(--space-2);
      border-block-end: 1px solid var(--color-hairline);
    }
  }

  dt {
    color: var(--color-muted);
  }

  dd {
    margin: 0;
  }
}

.diagnostics__state {
  display: flex;
  gap: var(--space-2);
  align-items: center;

  &[data-state='granted'] :deep(svg) {
    color: var(--color-success);
  }

  &[data-state='denied'] :deep(svg) {
    color: var(--color-danger);
  }

  &[data-state='prompt'] :deep(svg),
  &[data-state='unsupported'] :deep(svg) {
    color: var(--color-muted);
  }
}
</style>
