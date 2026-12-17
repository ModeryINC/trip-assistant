import { defineStore } from 'pinia';
import { ref } from 'vue';

/**
 * Where the entry sheet stands: open or not, for which trip (null: ask first) and which
 * entry (null: a new one). One sheet for the whole app, opened from the bar's “+”, the
 * trip view and the entry view.
 */
export const useEntrySheet = defineStore('entrySheet', () => {
  const open = ref(false);
  const tripId = ref<string | null>(null);
  const entryId = ref<string | null>(null);

  return {
    open,
    tripId,
    entryId,
    start(target: { tripId?: string | null; entryId?: string | null } = {}) {
      tripId.value = target.tripId ?? null;
      entryId.value = target.entryId ?? null;
      open.value = true;
    },
  };
});
