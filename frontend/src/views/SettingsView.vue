<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import RadioGroup from '@/components/RadioGroup.vue';
import { useMediaQuery } from '@/composables/useMediaQuery';
import { LOCALES, type Locale } from '@/i18n';
import { usePreferences, type ThemeChoice } from '@/stores/preferences';

const { t } = useI18n();
const prefs = usePreferences();
const systemDark = useMediaQuery('(prefers-color-scheme: dark)');

const theme = computed({ get: () => prefs.theme, set: (v: ThemeChoice) => prefs.setTheme(v) });
const locale = computed({ get: () => prefs.locale, set: (v: Locale) => prefs.setLocale(v) });

// Language names stay in their own language, so anyone can find theirs.
const languageOptions = computed(() =>
  LOCALES.map((value) => ({ value, label: t(`language.${value}`) })),
);
const themeOptions = computed(() => [
  {
    value: 'system' as const,
    label: t('theme.system'),
    hint: t('theme.systemNow', { current: t(systemDark.value ? 'theme.dark' : 'theme.light') }),
  },
  { value: 'light' as const, label: t('theme.light') },
  { value: 'dark' as const, label: t('theme.dark') },
]);
</script>

<template>
  <h1>{{ $t('settings.title') }}</h1>
  <div class="grid max-w-(--measure) gap-6">
    <RadioGroup v-model="locale" :legend="$t('settings.language')" :options="languageOptions" />
    <RadioGroup v-model="theme" :legend="$t('settings.theme')" :options="themeOptions" />
  </div>
</template>
