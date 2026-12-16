<script setup lang="ts">
import { Cloud, CloudOff, CloudUpload } from '@lucide/vue';

import BaseIcon from './BaseIcon.vue';

type SyncStatus = 'synced' | 'pending' | 'offline';

/** Sync state of local data: icon + text, never color alone. */
const { status, count } = defineProps<{ status: SyncStatus; count?: number }>();

const LOOK = {
  synced: Cloud,
  pending: CloudUpload,
  offline: CloudOff,
} as const;
</script>

<template>
  <span class="badge" :data-status="status">
    <BaseIcon :icon="LOOK[status]" :size="16" />
    <span>{{ $t(`sync.${status}`) }}{{ count ? ` (${count})` : '' }}</span>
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
