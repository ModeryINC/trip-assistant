<script setup lang="ts">
import { RefreshCw } from '@lucide/vue';
import { useI18n } from 'vue-i18n';

import { useSync } from '@/stores/sync';
import { useToasts } from '@/stores/toasts';
import BaseButton from './ui/BaseButton.vue';
import BaseSpinner from './ui/BaseSpinner.vue';
import SyncBadge from './ui/SyncBadge.vue';

/**
 * What is still on the device only (Zeigarnik: unfinished work stays visible) and the
 * manual "Synchronizuj" (DESIGN.md §5: no pull-to-refresh). Sending also happens on its own.
 * The server line is a live region from the start, so its changes are announced.
 */
const { t } = useI18n();
const sync = useSync();
const toasts = useToasts();

async function send() {
  const done = await sync.syncNow();
  if (done) toasts.show(t('sync.done'), { tone: 'success' });
  else toasts.show(t('sync.failed'), { tone: 'error' });
}
</script>

<template>
  <div class="sync-status">
    <SyncBadge :status="sync.status" :count="sync.pending" />
    <p role="status" class="sync-status__server">
      <template v-if="sync.online && sync.server === 'connecting'">
        <span class="sync-status__connecting">
          <BaseSpinner :size="16" />{{ t('sync.connecting') }}
        </span>
        {{ t('sync.connectingHint') }}
      </template>
      <template v-else-if="sync.online && sync.server === 'down'">
        {{ t('sync.serverDown') }}
      </template>
    </p>
    <p v-if="!sync.online && sync.pending" class="sync-status__hint">{{ t('sync.offlineHint') }}</p>
    <BaseButton
      v-if="sync.online && sync.pending"
      size="sm"
      :icon="RefreshCw"
      :loading="sync.syncing"
      @click="send"
    >
      {{ t('sync.now') }}
    </BaseButton>
  </div>
</template>

<style scoped>
.sync-status {
  display: grid;
  gap: var(--space-2);
  justify-items: start;
}

.sync-status__server:empty {
  display: none;
}

.sync-status__connecting {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  font-weight: 600;
}

.sync-status__server,
.sync-status__hint {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
}
</style>
