<script setup lang="ts">
import { Download, RefreshCw, Sparkles } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import BaseDialog from '@/components/BaseDialog.vue';
import EmptyState from '@/components/EmptyState.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
import BaseSpinner from '@/components/ui/BaseSpinner.vue';
import BaseSwitch from '@/components/ui/BaseSwitch.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import FormField from '@/components/ui/FormField.vue';
import { useReportExport } from '@/composables/useReportExport';
import { useTripFormat } from '@/composables/useTripFormat';
import { useEntries } from '@/stores/entries';
import { useReports, type ReportProblem, type Section } from '@/stores/reports';
import { useToasts } from '@/stores/toasts';
import { useTracks } from '@/stores/tracks';
import { useTrips } from '@/stores/trips';

/**
 * The trip's story (13.3): written by AI on the server, then edited here. Every edit is kept
 * on the device at once and saved to the server a moment later (Zeigarnik: nothing is lost,
 * a half-done story waits for you); one part can be written again without the rest.
 */
const { id } = defineProps<{ id: string }>();
const { t, n, locale } = useI18n();
const trips = useTrips();
const entries = useEntries();
const tracks = useTracks();
const reports = useReports();
const toasts = useToasts();
const { tripDates } = useTripFormat();

const trip = computed(() => trips.byId(id));
const missing = computed(() => trips.loaded && !trip.value);
const serverId = computed(() => trip.value?.id ?? null);

watch(
  () => id,
  (tripId) => void Promise.all([entries.open(tripId), tracks.open(tripId)]),
  { immediate: true },
);
watch(serverId, (server) => server && void reports.open(id, server).catch(() => undefined), {
  immediate: true,
});

const report = computed(() => reports.report);
const language = computed<'pl' | 'en'>(() => (locale.value === 'en' ? 'en' : 'pl'));

/** "1 h 20 min", "45 min" */
function wait(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.max(1, Math.ceil((seconds % 3600) / 60));
  const unit = (value: number, name: string) =>
    n(value, { style: 'unit', unit: name, unitDisplay: 'short' } as Intl.NumberFormatOptions);
  return hours
    ? `${unit(hours, 'hour')} ${unit(minutes % 60 || 0, 'minute')}`
    : unit(minutes, 'minute');
}

const quotaText = computed(() => {
  const quota = reports.quota;
  if (!quota) return '';
  const left = t('report.quota', { tokens: quota.tokens, capacity: quota.capacity });
  return quota.next_token_in === null
    ? `${left} · ${t('report.quotaFull')}`
    : `${left} · ${t('report.quotaNext', { time: wait(quota.next_token_in) })}`;
});

function tell(problem: ReportProblem) {
  const next = reports.quota?.next_token_in;
  toasts.show(t(`report.problem.${problem}`, { time: next ? wait(next) : '…' }), {
    tone: 'error',
  });
}

async function generate(section?: number) {
  try {
    await reports.generate(language.value, section);
  } catch (problem) {
    tell(problem as ReportProblem);
  }
}

const confirmOpen = ref(false);
const regenerate = () => {
  if (report.value) confirmOpen.value = true;
  else void generate();
};
const onConfirm = (answer: string) => answer === 'regenerate' && void generate();

// Autosave: kept on the device at every keystroke, sent to the server once typing stops.
const saving = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
async function flush() {
  clearTimeout(timer);
  timer = undefined;
  saving.value = true;
  try {
    await reports.save();
  } finally {
    saving.value = false;
  }
}
async function edit(changes: Parameters<typeof reports.edit>[0], at = 1200) {
  await reports.edit(changes);
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), at);
}
onBeforeUnmount(() => timer !== undefined && void flush());

const setTitle = (title: string) => void edit({ title });
function setSection(index: number, change: Partial<Section>) {
  const sections = (report.value?.sections ?? []).map((section, i) =>
    i === index ? { ...section, ...change } : section,
  );
  void edit({ sections });
}
const final = computed({
  get: () => report.value?.status === 'final',
  set: (on: boolean) => void edit({ status: on ? 'final' : 'draft' }, 0),
});

const saveState = computed(() => {
  if (saving.value) return t('report.saving');
  if (reports.unsaved) return t('report.unsaved');
  return report.value ? t('report.saved') : '';
});

// One HTML file with everything inside (13.4), built on the device.
const { exporting, download } = useReportExport();
const exportHtml = () => report.value && trip.value && void download(report.value, trip.value);
</script>

<template>
  <EmptyState v-if="missing" :title="t('trips.notFound')" :heading-level="1">
    {{ t('trips.notFoundText') }}
    <template #actions>
      <RouterLink to="/trips">{{ t('trips.backToTrips') }}</RouterLink>
    </template>
  </EmptyState>

  <div v-else-if="trip" class="report">
    <header class="report__header">
      <RouterLink :to="`/trips/${trip.client_id}`" class="report__back">
        {{ t('finished.back') }}
      </RouterLink>
      <h1>{{ t('report.title') }}</h1>
      <p class="report__trip">{{ trip.title }} · {{ tripDates(trip) }}</p>
      <p v-if="quotaText" class="report__quota" aria-live="polite">{{ quotaText }}</p>
    </header>

    <EmptyState v-if="!serverId" :title="t('report.emptyTitle')">
      {{ t('report.notSynced') }}
    </EmptyState>

    <div v-else-if="reports.loading" class="report__loading" role="status">
      <span class="visually-hidden">{{ t('trips.loading') }}</span>
      <BaseSkeleton shape="block" />
    </div>

    <p v-else-if="reports.generating === 'all'" class="report__progress" role="status">
      <BaseSpinner />
      {{ t('report.generating') }}
    </p>

    <EmptyState v-else-if="!report" :title="t('report.emptyTitle')">
      {{ t('report.emptyText') }}
      <template #actions>
        <BaseButton variant="primary" :icon="Sparkles" @click="generate()">
          {{ t('report.generate') }}
        </BaseButton>
      </template>
    </EmptyState>

    <template v-else>
      <form class="report__form" @submit.prevent="flush">
        <FormField v-slot="field" :label="t('report.headline')">
          <BaseInput
            v-bind="field"
            :model-value="report.title"
            class="report__title"
            maxlength="120"
            required
            @update:model-value="setTitle"
          />
        </FormField>

        <section
          v-for="(section, i) in report.sections"
          :key="i"
          class="report__section"
          :aria-busy="reports.generating === i ? 'true' : undefined"
        >
          <FormField v-slot="field" :label="t('report.heading', { n: i + 1 })">
            <BaseInput
              v-bind="field"
              :model-value="section.heading"
              maxlength="120"
              required
              @update:model-value="(heading: string) => setSection(i, { heading })"
            />
          </FormField>
          <FormField v-slot="field" :label="t('report.body', { n: i + 1 })">
            <BaseTextarea
              v-bind="field"
              :model-value="section.body"
              maxlength="8000"
              :disabled="reports.generating === i"
              @update:model-value="(body: string) => setSection(i, { body })"
            />
          </FormField>
          <BaseButton
            size="sm"
            variant="ghost"
            :icon="RefreshCw"
            :loading="reports.generating === i"
            :disabled="reports.generating !== null && reports.generating !== i"
            :aria-label="t('report.regenerateSection', { heading: section.heading })"
            @click="generate(i)"
          >
            {{ reports.generating === i ? t('report.generatingSection') : t('report.regenerate') }}
          </BaseButton>
        </section>

        <BaseSwitch v-model="final" :description="t('report.finalHint')">
          {{ t('report.final') }}
        </BaseSwitch>
      </form>

      <p class="report__saved" role="status">{{ saveState }}</p>

      <div class="report__actions">
        <BaseButton variant="primary" :icon="Download" :loading="exporting" @click="exportHtml">
          {{ exporting ? t('report.exporting') : t('report.export') }}
        </BaseButton>
        <BaseButton
          variant="ghost"
          :icon="Sparkles"
          :disabled="reports.generating !== null"
          @click="regenerate"
        >
          {{ t('report.regenerate') }}
        </BaseButton>
      </div>

      <BaseDialog
        v-model:open="confirmOpen"
        :title="t('report.confirmRegenerate')"
        :dismissible="false"
        @close="onConfirm"
      >
        <p>{{ t('report.confirmRegenerateText') }}</p>
        <template #actions>
          <!-- the safe answer takes focus in a destructive confirmation -->
          <!-- eslint-disable-next-line vuejs-accessibility/no-autofocus -->
          <BaseButton type="submit" value="cancel" autofocus>{{ t('report.cancel') }}</BaseButton>
          <BaseButton type="submit" value="regenerate" variant="danger">
            {{ t('report.regenerate') }}
          </BaseButton>
        </template>
      </BaseDialog>
    </template>
  </div>
</template>

<style scoped>
.report {
  display: grid;
  gap: var(--space-6);
  max-inline-size: var(--measure);
}

.report__header {
  display: grid;
  gap: var(--space-2);
}

.report__trip,
.report__quota,
.report__saved {
  color: var(--color-muted);
}

.report__quota,
.report__saved {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
}

.report__progress {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.report__form {
  display: grid;
  gap: var(--space-6);
}

.report__title {
  font-family: var(--font-display);
}

.report__section {
  display: grid;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-paper);

  > .button {
    justify-self: start;
  }
}

.report__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}
</style>
