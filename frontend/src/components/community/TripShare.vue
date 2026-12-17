<script setup lang="ts">
import { Share2 } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import BaseButton from '@/components/ui/BaseButton.vue';
import { useToasts } from '@/stores/toasts';

/**
 * "Udostępnij": the system share sheet where there is one (phones), else the link goes to
 * the clipboard. A shared trip opens at /t/{token} for anyone with the link.
 */
const { token, title } = defineProps<{ token: string; title: string }>();
const { t } = useI18n();
const router = useRouter();
const toasts = useToasts();

async function share() {
  const url = new URL(router.resolve(`/t/${token}`).href, location.origin).href;
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
    } catch {
      /* closed by the person, or refused: nothing to say */
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    toasts.show(t('share.copied'), { tone: 'success' });
  } catch {
    toasts.show(t('share.copyFailed', { url }), { tone: 'error' });
  }
}
</script>

<template>
  <BaseButton variant="ghost" :icon="Share2" @click="share">{{ t('share.button') }}</BaseButton>
</template>
