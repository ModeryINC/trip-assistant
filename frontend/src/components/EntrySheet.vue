<script setup lang="ts">
import { Camera, ImagePlus, LocateFixed, MapPinned, X } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { useUnits } from '@/composables/useUnits';
import { useWakeLock } from '@/composables/useWakeLock';
import { locate, LocateError, type Fix, type LocateReason } from '@/services/geo/locate';
import { compressPhoto, type CompressedPhoto } from '@/services/photos/compress';
import { useEntries, type EntryDraft } from '@/stores/entries';
import { useEntrySheet } from '@/stores/entrySheet';
import { useToasts } from '@/stores/toasts';
import { useTrips } from '@/stores/trips';
import BottomSheet from './BottomSheet.vue';
import PositionPicker from './map/PositionPicker.vue';
import RadioGroup from './RadioGroup.vue';
import BaseButton from './ui/BaseButton.vue';
import BaseIcon from './ui/BaseIcon.vue';
import BaseInput from './ui/BaseInput.vue';
import BaseSpinner from './ui/BaseSpinner.vue';
import BaseTextarea from './ui/BaseTextarea.vue';
import FormField from './ui/FormField.vue';
import IconButton from './ui/IconButton.vue';

/**
 * Write or edit an entry in the bottom sheet (DESIGN.md: the main action in the field).
 * The position is asked for when a new entry opens (a user action; the reason is shown),
 * photos are compressed on the device, and everything typed is kept as a draft, so a
 * closed sheet or a dead battery loses nothing. The screen stays on while it is open.
 */
const { t } = useI18n();
const units = useUnits();
const sheet = useEntrySheet();
const trips = useTrips();
const entries = useEntries();
const toasts = useToasts();
const formId = useId();

type NewPhoto = CompressedPhoto & { id: string; url: string };

const chosenTrip = ref('');
const title = ref('');
const body = ref('');
const tags = ref('');
const takenAt = ref('');
/** Where the entry is: a GPS fix, or a position set by hand (no accuracy then). */
const fix = ref<(Omit<Fix, 'accuracy'> & { accuracy: number | null }) | null>(null);
const picking = ref(false);
const locating = ref(false);
const locateFailure = ref<LocateReason | null>(null);
const added = ref<NewPhoto[]>([]);
const removed = ref<string[]>([]);
const preparing = ref(0);
const busy = ref(false);
let restoring = false;

useWakeLock(computed(() => sheet.open));

const editing = computed(() => (sheet.entryId ? entries.byId(sheet.entryId) : undefined));
const tripId = computed(() => sheet.tripId ?? (chosenTrip.value || null));
const draftKey = computed(() =>
  sheet.entryId ? `entry:${sheet.entryId}` : tripId.value ? `entry:new:${tripId.value}` : null,
);
const kept = computed(() =>
  (editing.value?.photos ?? []).filter((photo) => !removed.value.includes(photo.id)),
);
const tripOptions = computed(() =>
  [...trips.trips]
    .sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active'))
    .map((trip) => ({ value: trip.client_id, label: trip.title })),
);
const heading = computed(() => t(sheet.entryId ? 'entry.editTitle' : 'entry.newTitle'));

function reset() {
  for (const photo of added.value) URL.revokeObjectURL(photo.url);
  title.value = '';
  body.value = '';
  tags.value = '';
  takenAt.value = new Date().toISOString();
  fix.value = null;
  locateFailure.value = null;
  added.value = [];
  removed.value = [];
}

async function findMe() {
  locating.value = true;
  locateFailure.value = null;
  try {
    fix.value = await locate();
  } catch (error) {
    locateFailure.value = error instanceof LocateError ? error.reason : 'unavailable';
  } finally {
    locating.value = false;
  }
}

/** Fills the form when the sheet opens or the trip is chosen: draft first, then the entry. */
async function prepare() {
  reset();
  const entry = editing.value;
  if (entry) {
    title.value = entry.title;
    body.value = entry.body ?? '';
    tags.value = entry.tags.join(', ');
    takenAt.value = entry.taken_at;
    if (entry.lat !== null && entry.lng !== null) {
      fix.value = {
        lat: entry.lat,
        lng: entry.lng,
        accuracy: entry.accuracy,
        altitude: entry.altitude,
      };
    }
  }
  const key = draftKey.value;
  const draft = key ? await entries.readDraft(key) : undefined;
  if (draft) {
    restoring = true;
    title.value = draft.fields.title;
    body.value = draft.fields.body ?? '';
    tags.value = draft.fields.tags.join(', ');
    takenAt.value = draft.fields.taken_at;
    if (draft.fields.lat !== null && draft.fields.lng !== null) {
      fix.value = {
        lat: draft.fields.lat,
        lng: draft.fields.lng,
        accuracy: draft.fields.accuracy,
        altitude: draft.fields.altitude,
      };
    }
    added.value = draft.photos.map((photo) => ({ ...photo, url: URL.createObjectURL(photo.blob) }));
    toasts.show(t('entry.draftRestored'));
    queueMicrotask(() => (restoring = false));
  }
  if (!entry && !fix.value) void findMe();
}

watch(
  () => [sheet.open, tripId.value] as const,
  ([open, trip]) => {
    if (open && trip) void prepare();
    if (!open) chosenTrip.value = '';
  },
  { immediate: true }, // loaded on the first open: the sheet is already open by then
);

function fields() {
  return {
    title: title.value.trim(),
    body: body.value.trim() || null,
    lat: fix.value?.lat ?? null,
    lng: fix.value?.lng ?? null,
    accuracy: fix.value?.accuracy ?? null,
    altitude: fix.value?.altitude ?? null,
    tags: [
      ...new Set(
        tags.value
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ].slice(0, 20),
    taken_at: takenAt.value,
  };
}

// Autosave: every change lands in the draft a moment later.
let timer: ReturnType<typeof setTimeout> | undefined;
watch([title, body, tags, fix, added], () => {
  if (restoring || !sheet.open || !draftKey.value) return;
  clearTimeout(timer);
  const key = draftKey.value;
  timer = setTimeout(() => {
    const data: EntryDraft = {
      fields: fields(),
      photos: added.value.map(({ url: _url, ...photo }) => photo),
    };
    const empty = !data.fields.title && !data.fields.body && !data.photos.length;
    void (empty ? entries.dropDraft(key) : entries.saveDraft(key, data)).catch(() => {});
  }, 400);
});

/**
 * Photos the compressor and the server take: raster images only. `image/*` would let in
 * SVG, which draws on the device but never uploads. HEIC: iPhones hand over JPEG anyway.
 */
const PHOTO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/avif',
];
const ACCEPT = [...PHOTO_TYPES, '.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.avif'].join(
  ',',
);
const isPhoto = (file: File) =>
  file.type
    ? PHOTO_TYPES.includes(file.type)
    : /\.(jpe?g|png|webp|heic|heif|avif)$/i.test(file.name);

async function addFiles(event: Event) {
  const input = event.target as HTMLInputElement;
  const picked = [...(input.files ?? [])];
  input.value = ''; // the same photo can be picked again
  // `accept` only suggests: a file manager may still hand over a vector file
  for (const file of picked.filter((f) => !isPhoto(f))) {
    toasts.show(t('entry.photoType', { name: file.name }), { tone: 'error' });
  }
  const files = picked.filter(isPhoto);
  preparing.value += files.length;
  for (const file of files) {
    try {
      const photo = await compressPhoto(file);
      added.value = [
        ...added.value,
        { ...photo, id: crypto.randomUUID(), url: URL.createObjectURL(photo.blob) },
      ];
    } catch {
      toasts.show(t('entry.photoFailed', { name: file.name }), { tone: 'error' });
    } finally {
      preparing.value--;
    }
  }
}

function dropNew(id: string) {
  const photo = added.value.find((p) => p.id === id);
  if (photo) URL.revokeObjectURL(photo.url);
  added.value = added.value.filter((p) => p.id !== id);
}

async function submit() {
  if (busy.value || !tripId.value) return;
  if (preparing.value) {
    toasts.show(t('entry.waitForPhotos'));
    return;
  }
  busy.value = true;
  clearTimeout(timer);
  const photos = added.value.map(({ blob, width, height }) => ({ blob, width, height }));
  try {
    if (sheet.entryId) {
      await entries.update(sheet.entryId, fields(), { add: photos, remove: removed.value });
      toasts.show(t('entry.saved'), { tone: 'success' });
    } else {
      await entries.create(tripId.value, fields(), photos);
      toasts.show(t('entry.created'), { tone: 'success' });
    }
    if (draftKey.value) await entries.dropDraft(draftKey.value);
    reset();
    sheet.open = false;
  } catch {
    toasts.show(t('entry.saveFailed'), { tone: 'error' });
  } finally {
    busy.value = false;
  }
}

/** Opened tags come into view where the sheet scrolls; focus stays on what was pressed. */
function onTagsToggle(event: Event) {
  const details = event.target as HTMLDetailsElement;
  // a frame later: until then the opening content has no layout
  if (details.open) {
    requestAnimationFrame(() =>
      details.querySelector('input')?.scrollIntoView({ block: 'nearest' }),
    );
  }
}

const where = computed(() => {
  const f = fix.value;
  if (!f) return '';
  const place = `${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}`;
  if (f.accuracy === null) return `${place} · ${t('pick.manual')}`;
  return t('entry.position', { place, accuracy: units.height(f.accuracy) });
});

/** A position set by hand: no GPS accuracy, and the altitude was the old place's. */
function placeByHand(point: { lat: number; lng: number }) {
  locateFailure.value = null;
  fix.value = { ...point, accuracy: null, altitude: null };
}
</script>

<template>
  <BottomSheet v-model:open="sheet.open" :title="heading" center>
    <!-- No trip given (the bar's “+” without an active trip): which one first. -->
    <div v-if="!tripId" class="entry-sheet">
      <template v-if="tripOptions.length">
        <p>{{ t('entry.pickTripText') }}</p>
        <RadioGroup v-model="chosenTrip" :legend="t('entry.pickTrip')" :options="tripOptions" />
      </template>
      <p v-else>{{ t('entry.noTrips') }}</p>
      <BaseButton to="/trips/new" variant="secondary" @click="sheet.open = false">
        {{ t('trips.newTitle') }}
      </BaseButton>
    </div>

    <form v-else :id="formId" class="entry-sheet" name="entry" @submit.prevent="submit">
      <FormField v-slot="field" :label="t('entry.title')" :error-message="t('entry.titleMissing')">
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

      <FormField v-slot="field" :label="t('entry.body')">
        <BaseTextarea v-bind="field" v-model="body" name="body" maxlength="20000" rows="3" />
      </FormField>

      <section class="entry-sheet__group" :aria-labelledby="`${formId}-where`">
        <h2 :id="`${formId}-where`" class="entry-sheet__label">{{ t('entry.where') }}</h2>
        <p class="entry-sheet__hint">{{ t('entry.whereWhy') }}</p>
        <!-- the position and its button on one line where they fit -->
        <div class="entry-sheet__position">
          <p class="entry-sheet__where" role="status">
            <BaseSpinner v-if="locating" :size="16" />
            <span v-if="locating">{{ t('entry.locating') }}</span>
            <span v-else-if="fix">{{ where }}</span>
            <span v-else-if="locateFailure">{{ t(`entry.locate.${locateFailure}`) }}</span>
            <span v-else>{{ t('entry.noPosition') }}</span>
          </p>
          <div v-if="!locating" class="entry-sheet__position-actions">
            <BaseButton size="sm" :icon="LocateFixed" @click="findMe">
              {{ t(fix ? 'entry.locateAgain' : 'entry.locateNow') }}
            </BaseButton>
            <BaseButton size="sm" variant="ghost" :icon="MapPinned" @click="picking = true">
              {{ t('pick.open') }}
            </BaseButton>
          </div>
        </div>
        <PositionPicker
          v-model:open="picking"
          :start="fix && { lat: fix.lat, lng: fix.lng }"
          @pick="placeByHand"
        />
      </section>

      <section class="entry-sheet__group" :aria-labelledby="`${formId}-photos`">
        <h2 :id="`${formId}-photos`" class="entry-sheet__label">{{ t('entry.photos') }}</h2>
        <ul v-if="kept.length || added.length" class="entry-sheet__photos">
          <li v-for="photo in kept" :key="photo.id">
            <img :src="photo.url" alt="" :width="photo.width" :height="photo.height" />
            <IconButton
              :label="t('entry.removePhoto')"
              :icon="X"
              size="sm"
              @click="removed = [...removed, photo.id]"
            />
          </li>
          <li v-for="photo in added" :key="photo.id">
            <img :src="photo.url" alt="" :width="photo.width" :height="photo.height" />
            <IconButton
              :label="t('entry.removePhoto')"
              :icon="X"
              size="sm"
              @click="dropNew(photo.id)"
            />
          </li>
        </ul>
        <p v-if="preparing" class="entry-sheet__where" role="status">
          <BaseSpinner :size="16" /> {{ t('entry.preparing', { n: preparing }) }}
        </p>
        <div class="entry-sheet__pick">
          <label class="entry-sheet__file" :for="`${formId}-camera`">
            <input
              :id="`${formId}-camera`"
              class="visually-hidden"
              type="file"
              :accept="ACCEPT"
              capture="environment"
              @change="addFiles"
            />
            <BaseIcon :icon="Camera" :size="20" />
            {{ t('entry.takePhoto') }}
          </label>
          <label class="entry-sheet__file" :for="`${formId}-gallery`">
            <input
              :id="`${formId}-gallery`"
              class="visually-hidden"
              type="file"
              :accept="ACCEPT"
              multiple
              @change="addFiles"
            />
            <BaseIcon :icon="ImagePlus" :size="20" />
            {{ t('entry.pickPhotos') }}
          </label>
        </div>
      </section>

      <details class="entry-sheet__more" :open="Boolean(tags) || undefined" @toggle="onTagsToggle">
        <summary>{{ t('entry.tags') }}</summary>
        <FormField v-slot="field" :label="t('entry.tagsLabel')" :hint="t('entry.tagsHint')">
          <BaseInput v-bind="field" v-model="tags" name="tags" autocomplete="off" />
        </FormField>
      </details>
    </form>

    <template v-if="tripId" #footer>
      <BaseButton :form="formId" type="submit" variant="primary" :loading="busy">
        {{ t(sheet.entryId ? 'entry.saveChanges' : 'entry.save') }}
      </BaseButton>
    </template>
  </BottomSheet>
</template>

<style scoped>
/* Tighter than a page form on phones: the whole entry, tags open, fits one screen. */
.entry-sheet {
  display: grid;
  gap: var(--space-4);

  @media (width >= 64rem) {
    gap: var(--space-6);
  }
}

.entry-sheet__group {
  display: grid;
  gap: var(--space-2);
  justify-items: start;
}

.entry-sheet__label {
  font-family: inherit;
  font-size: var(--text-base);
  font-weight: 600;
  line-height: var(--text-base--line-height);
}

.entry-sheet__hint {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
  color: var(--color-muted);
}

.entry-sheet__position {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  align-items: center;
  justify-content: space-between;
  inline-size: 100%;
}

.entry-sheet__position-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.entry-sheet__where {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}

/* Nested radius: photo 8 inside the sheet's padded body. */
.entry-sheet__photos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr));
  gap: var(--space-2);
  inline-size: 100%;
  padding: 0;
  margin: 0;
  list-style: none;

  li {
    position: relative;
  }

  img {
    inline-size: 100%;
    block-size: auto;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: var(--radius-md);
  }

  :deep(button) {
    position: absolute;
    inset: var(--space-1) var(--space-1) auto auto;
    color: var(--color-text);
    background: var(--color-surface);
  }
}

.entry-sheet__pick {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

/* A label that looks like a neutral button: the input inside keeps keyboard and AT access. */
.entry-sheet__file {
  display: inline-flex;
  gap: var(--space-2);
  align-items: center;
  min-block-size: var(--touch-target);
  padding: var(--space-2) var(--space-4);
  font-weight: 600;
  cursor: pointer;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);

  &:hover {
    background: var(--color-surface-2);
  }

  &:has(:focus-visible) {
    outline: var(--focus-ring-width) solid var(--color-focus);
    outline-offset: var(--focus-ring-offset);
  }
}

.entry-sheet__more summary {
  min-block-size: var(--touch-target);
  padding-block: var(--space-2);
  font-weight: 600;
  cursor: pointer;
}
</style>
