<script setup lang="ts">
import { Trash2 } from '@lucide/vue';
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

import BaseDialog from '@/components/BaseDialog.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import { useSession } from '@/stores/session';
import { useSync } from '@/stores/sync';
import { useToasts } from '@/stores/toasts';

/**
 * "Clear local data" (14.2): this account's database on the device is deleted and fetched
 * again from the server, after a confirmation that says how many changes would be lost.
 */
const emit = defineEmits<{ cleared: [] }>();
const { t } = useI18n();
const sync = useSync();
const session = useSession();
const toasts = useToasts();

const confirmOpen = ref(false);
const clearing = ref(false);

async function onConfirm(answer: string) {
  const userId = session.user?.id;
  if (answer !== 'clear' || !userId) return;
  clearing.value = true;
  try {
    await sync.clearLocal(userId);
    toasts.show(t('diagnostics.cleared'), { tone: 'success' });
  } catch {
    toasts.show(t('diagnostics.clearBlocked'), { tone: 'error' });
  } finally {
    clearing.value = false;
    emit('cleared');
  }
}
</script>

<template>
  <p>{{ t('diagnostics.clearText') }}</p>
  <BaseButton variant="danger" :icon="Trash2" :loading="clearing" @click="confirmOpen = true">
    {{ t('diagnostics.clear') }}
  </BaseButton>

  <BaseDialog
    v-model:open="confirmOpen"
    :title="t('diagnostics.confirmClear')"
    :dismissible="false"
    @close="onConfirm"
  >
    <p v-if="sync.pending">
      <strong>{{ t('diagnostics.confirmPending', { n: sync.pending }) }}</strong>
    </p>
    <p>{{ t('diagnostics.confirmClearText') }}</p>
    <template #actions>
      <!-- the safe answer takes focus in a destructive confirmation -->
      <!-- eslint-disable-next-line vuejs-accessibility/no-autofocus -->
      <BaseButton type="submit" value="cancel" autofocus>{{ t('report.cancel') }}</BaseButton>
      <BaseButton type="submit" value="clear" variant="danger">
        {{ t('diagnostics.clear') }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>
