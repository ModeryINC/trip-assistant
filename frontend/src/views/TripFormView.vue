<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import EmptyState from '@/components/EmptyState.vue';
import RadioGroup from '@/components/RadioGroup.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseSpinner from '@/components/ui/BaseSpinner.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import FormField from '@/components/ui/FormField.vue';
import type { LocalTrip } from '@/services/db';
import { useToasts } from '@/stores/toasts';
import { useTrips } from '@/stores/trips';

/**
 * New trip / edit trip (modern-web-guidance `forms`): one column, a real <form> named by
 * its heading, native constraints (required name, end date `min` = start), errors after
 * interaction, optional fields marked as such, visibility as radios (3 exclusive options).
 * Saving writes to the device first, so it works offline.
 */
const { id } = defineProps<{ id?: string }>();
const { t } = useI18n();
const trips = useTrips();
const toasts = useToasts();
const router = useRouter();

const title = ref('');
const description = ref('');
const start = ref('');
const end = ref('');
const visibility = ref<LocalTrip['visibility']>('private');
const busy = ref(false);

const editing = computed(() => (id ? trips.byId(id) : undefined));
const missing = computed(() => Boolean(id) && trips.loaded && !editing.value);

// Fill the form once, when the stored trip is known (the list may load after the view).
const stop = watch(
  editing,
  (trip) => {
    if (!trip) return;
    title.value = trip.title;
    description.value = trip.description ?? '';
    start.value = trip.start_date ?? '';
    end.value = trip.end_date ?? '';
    visibility.value = trip.visibility;
    queueMicrotask(() => stop());
  },
  { immediate: true },
);

const visibilityOptions = computed(() =>
  (['private', 'link', 'public'] as const).map((value) => ({
    value,
    label: t(`trips.visibility.${value}`),
    hint: t(`trips.visibility.${value}Hint`),
  })),
);

async function submit() {
  if (busy.value) return;
  busy.value = true;
  const fields = {
    title: title.value.trim(),
    description: description.value.trim() || null,
    start_date: start.value || null,
    end_date: end.value || null,
    visibility: visibility.value,
  };
  try {
    if (id) {
      await trips.update(id, fields);
      toasts.show(t('trips.saved'), { tone: 'success' });
    } else {
      await trips.create(fields);
      toasts.show(t('trips.created', { title: fields.title }), { tone: 'success' });
    }
    // An edit goes back to the trip it changed; a new trip to the dashboard, where it now leads.
    await router.push(id ? `/trips/${id}` : '/trips');
  } catch {
    toasts.show(t('trips.saveFailed'), { tone: 'error' });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <EmptyState v-if="missing" :title="t('trips.notFound')" :heading-level="1">
    {{ t('trips.notFoundText') }}
    <template #actions>
      <RouterLink to="/trips">{{ t('trips.backToTrips') }}</RouterLink>
    </template>
  </EmptyState>

  <BaseSpinner v-else-if="id && !editing" :label="t('trips.loading')" />

  <section v-else class="trip-form" aria-labelledby="trip-form-title">
    <h1 id="trip-form-title">{{ t(id ? 'trips.editTitle' : 'trips.newTitle') }}</h1>
    <form
      class="trip-form__fields"
      name="trip"
      aria-labelledby="trip-form-title"
      @submit.prevent="submit"
    >
      <FormField v-slot="field" :label="t('trips.name')" :error-message="t('trips.nameMissing')">
        <BaseInput
          v-bind="field"
          v-model="title"
          name="title"
          maxlength="120"
          pattern=".*\S.*"
          required
          autocomplete="off"
          enterkeyhint="next"
        />
      </FormField>

      <div class="trip-form__dates">
        <FormField v-slot="field" :label="t('trips.start')">
          <BaseInput v-bind="field" v-model="start" type="date" name="start_date" />
        </FormField>
        <FormField
          v-slot="field"
          :label="t('trips.end')"
          :error-message="t('trips.endBeforeStart')"
        >
          <BaseInput
            v-bind="field"
            v-model="end"
            type="date"
            name="end_date"
            :min="start || undefined"
          />
        </FormField>
      </div>

      <FormField v-slot="field" :label="t('trips.description')">
        <BaseTextarea v-bind="field" v-model="description" name="description" maxlength="10000" />
      </FormField>

      <RadioGroup
        v-model="visibility"
        :legend="t('trips.visibility.legend')"
        :options="visibilityOptions"
      />

      <div class="trip-form__actions">
        <BaseButton type="submit" variant="primary" :loading="busy">
          {{ t(id ? 'trips.saveChanges' : 'trips.create') }}
        </BaseButton>
        <RouterLink :to="id ? `/trips/${id}` : '/trips'" class="trip-form__cancel">{{
          t('trips.cancel')
        }}</RouterLink>
      </div>
    </form>
  </section>
</template>

<style scoped>
.trip-form {
  display: grid;
  gap: var(--space-6);
  inline-size: 100%;
  max-inline-size: var(--form-width);

  /* Phones and tablets: the form panel in the middle of the screen. */
  @media (width < 64rem) {
    justify-self: center;
  }
}

.trip-form__fields {
  display: grid;
  gap: var(--space-6);
}

/* side by side where there is room, stacked on a phone */
.trip-form__dates {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  gap: var(--space-4);
}

.trip-form__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  align-items: center;
}

.trip-form__cancel {
  display: inline-flex;
  align-items: center;
  min-block-size: var(--touch-target);
  padding-inline: var(--space-2);
}
</style>
