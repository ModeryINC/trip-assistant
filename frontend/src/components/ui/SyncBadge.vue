<script setup lang="ts">
import { Cloud, CloudOff, CloudUpload } from '@lucide/vue';
import { computed } from 'vue';

import BaseIcon from './BaseIcon.vue';

export type SyncStatus = 'synced' | 'pending' | 'offline';

/** Sync state of local data: icon + text, never color alone. */
const { status, count } = defineProps<{ status: SyncStatus; count?: number }>();

const LOOK = {
  synced: { icon: Cloud, text: 'Zsynchronizowano' },
  pending: { icon: CloudUpload, text: 'Czeka na wysłanie' },
  offline: { icon: CloudOff, text: 'Offline' },
} as const;

const look = computed(() => LOOK[status]);
</script>

<template>
  <span class="badge" :data-status="status">
    <BaseIcon :icon="look.icon" :size="16" />
    <span>{{ look.text }}{{ count ? ` (${count})` : '' }}</span>
  </span>
</template>

<style scoped>
.badge {
  display: inline-flex;
  gap: var(--space-2);
  align-items: center;
  font-size: var(--text-sm);
  font-weight: 600;
  line-height: var(--text-sm--line-height);
  color: var(--color-muted);

  &[data-status='synced'] {
    color: var(--color-success);
  }

  &[data-status='pending'] {
    color: var(--color-warning);
  }
}
</style>
