<script setup lang="ts">
import {
  Check,
  CloudOff,
  Cloud,
  FileDown,
  Images,
  ListTree,
  Map,
  Moon,
  Pencil,
  Plus,
  Settings,
  Sun,
  Trash2,
} from '@lucide/vue';
import { ref } from 'vue';

import ActionMenu from '@/components/ActionMenu.vue';
import BaseDialog from '@/components/BaseDialog.vue';
import BaseTabs from '@/components/BaseTabs.vue';
import EmptyState from '@/components/EmptyState.vue';
import ErrorState from '@/components/ErrorState.vue';
import PhotoGallery from '@/components/PhotoGallery.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import ContentCard from '@/components/ContentCard.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue';
import BaseIcon from '@/components/ui/BaseIcon.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
import BaseSpinner from '@/components/ui/BaseSpinner.vue';
import BaseSwitch from '@/components/ui/BaseSwitch.vue';
import BaseTag from '@/components/ui/BaseTag.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import FormField from '@/components/ui/FormField.vue';
import IconButton from '@/components/ui/IconButton.vue';
import MenuMorphIcon from '@/components/ui/MenuMorphIcon.vue';
import MorphIcon from '@/components/ui/MorphIcon.vue';
import SyncBadge from '@/components/ui/SyncBadge.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { useToasts } from '@/stores/toasts';

/** Development-only gallery of every primitive and state (for check:radius and responsive-check). */
const toasts = useToasts();
const variants = ['primary', 'secondary', 'neutral', 'ghost', 'danger'] as const;

const menuOpen = ref(false);
const saved = ref(false);
const dark = ref(false);
const online = ref(true);
const title = ref('');
const email = ref('');
const note = ref('');
const visibility = ref('private');
const weather = ref(true);
const gps = ref(true);
const filters = ref({ las: true, gory: false, woda: false });
const photo = {
  src: '/dev/placeholder-photo.svg',
  alt: 'Szkic gór o zachodzie słońca',
  width: 800,
  height: 600,
};
const tripActions = [
  { id: 'edit', label: 'Edytuj', icon: Pencil },
  { id: 'export', label: 'Eksportuj HTML', icon: FileDown },
  { id: 'delete', label: 'Usuń', icon: Trash2, danger: true },
];
const tripView = ref('timeline');
const tripTabs = [
  { id: 'timeline', label: 'Oś czasu', icon: ListTree },
  { id: 'map', label: 'Mapa', icon: Map },
  { id: 'photos', label: 'Zdjęcia', icon: Images },
];
const galleryPhotos = [
  ['', 'Tarnica o świcie'],
  ['-2', 'Solinka po deszczu'],
  ['-3', 'Połonina Caryńska w południe'],
  ['', 'Zejście do Wołosatego'],
  ['-2', 'Zalew w Myczkowcach'],
].map(([v, alt]) => ({
  src: `/dev/placeholder-photo${v}.svg`,
  alt: alt!,
  width: 800,
  height: 600,
}));
const retrying = ref(false);
function retry() {
  retrying.value = true;
  setTimeout(() => (retrying.value = false), 1500);
}
const confirmOpen = ref(false);
function onTripAction(id: string) {
  if (id === 'delete') confirmOpen.value = true;
  else toasts.show(id === 'edit' ? 'Edycja: wkrótce' : 'Eksport: wkrótce');
}
const filtersOpen = ref(false);
const sheetOpen = ref(false);
function onConfirmClose(choice: string) {
  if (choice === 'delete') toasts.show('Usunięto wyprawę', { tone: 'success' });
}
const tags = ref(['Bieszczady', 'połonina']);
</script>

<template>
  <h1>Komponenty</h1>
  <p class="text-muted">Strona deweloperska: wszystkie prymitywy i ich stany.</p>

  <section class="grid gap-4 rounded-3xl bg-surface p-4 shadow-paper" aria-labelledby="buttons">
    <h2 id="buttons">Przyciski</h2>
    <div
      v-for="size in ['md', 'sm'] as const"
      :key="size"
      class="flex flex-wrap items-center gap-3"
    >
      <BaseButton v-for="variant in variants" :key="variant" :variant="variant" :size="size">
        {{ variant }} {{ size }}
      </BaseButton>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <BaseButton variant="primary" :icon="Plus">Dodaj wpis</BaseButton>
      <BaseButton variant="primary" loading>Generuj relację</BaseButton>
      <BaseButton disabled>Niedostępny</BaseButton>
      <BaseButton variant="danger" :icon="Trash2">Usuń wyprawę</BaseButton>
    </div>
  </section>

  <section class="grid gap-4 rounded-3xl bg-surface p-4 shadow-paper" aria-labelledby="icons">
    <h2 id="icons">Ikony i morfing</h2>
    <div class="flex flex-wrap items-center gap-3">
      <BaseIcon :icon="Settings" :size="16" />
      <BaseIcon :icon="Settings" :size="20" />
      <BaseIcon :icon="Settings" :size="24" />
      <IconButton label="Ustawienia" :icon="Settings" />
      <IconButton
        :label="menuOpen ? 'Zamknij menu' : 'Więcej'"
        :pressed="menuOpen"
        @click="menuOpen = !menuOpen"
      >
        <MenuMorphIcon :open="menuOpen" />
      </IconButton>
      <IconButton label="Zapisz wpis" :pressed="saved" @click="saved = !saved">
        <MorphIcon :from="Plus" :to="Check" :active="saved" />
      </IconButton>
      <IconButton label="Ciemny motyw" :pressed="dark" @click="dark = !dark">
        <MorphIcon :from="Sun" :to="Moon" :active="dark" />
      </IconButton>
      <IconButton label="Tryb online" :pressed="online" @click="online = !online">
        <MorphIcon :from="CloudOff" :to="Cloud" :active="online" />
      </IconButton>
    </div>
  </section>

  <section
    class="grid max-w-(--measure) gap-4 rounded-3xl bg-surface p-4 shadow-paper"
    aria-labelledby="forms"
  >
    <h2 id="forms">Formularz</h2>
    <form class="grid gap-5" novalidate @submit.prevent>
      <FormField v-slot="field" label="Tytuł wpisu">
        <BaseInput v-bind="field" v-model="title" placeholder="np. Widok z Tarnicy" />
      </FormField>
      <FormField
        v-slot="field"
        label="E-mail"
        hint="Na ten adres wyślemy link do logowania"
        error-message="Podaj poprawny adres e-mail"
      >
        <BaseInput v-bind="field" v-model="email" type="email" required autocomplete="email" />
      </FormField>
      <FormField v-slot="field" label="Hasło" error="Hasło jest za krótkie (min. 10 znaków)">
        <BaseInput v-bind="field" type="password" autocomplete="new-password" />
      </FormField>
      <FormField v-slot="field" label="Notatka">
        <BaseTextarea v-bind="field" v-model="note" />
      </FormField>
      <FormField v-slot="field" label="Widoczność">
        <BaseSelect v-bind="field" v-model="visibility">
          <option value="private">Prywatna</option>
          <option value="link">Przez link</option>
          <option value="public">Publiczna</option>
        </BaseSelect>
      </FormField>
      <BaseCheckbox v-model="weather">Dodaj pogodę</BaseCheckbox>
      <BaseSwitch v-model="gps" description="Pozycja z GPS telefonu przy każdym wpisie">
        Zapisuj lokalizację
      </BaseSwitch>
      <div>
        <BaseButton type="submit" variant="secondary">Sprawdź formularz</BaseButton>
      </div>
    </form>
  </section>

  <section class="grid gap-4 rounded-3xl bg-surface p-4 shadow-paper" aria-labelledby="tags">
    <h2 id="tags">Tagi, stan i awatary</h2>
    <div class="flex flex-wrap items-center gap-2">
      <BaseTag>las</BaseTag>
      <BaseTag v-model:pressed="filters.las">las</BaseTag>
      <BaseTag v-model:pressed="filters.gory">góry</BaseTag>
      <BaseTag v-model:pressed="filters.woda">woda</BaseTag>
      <BaseTag
        v-for="tag in tags"
        :key="tag"
        removable
        @remove="tags = tags.filter((t) => t !== tag)"
        >{{ tag }}</BaseTag
      >
    </div>
    <div class="flex flex-wrap items-center gap-4">
      <SyncBadge status="synced" />
      <SyncBadge status="pending" :count="3" />
      <SyncBadge status="offline" />
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <UserAvatar name="Ala Nowak" :size="32" />
      <UserAvatar name="Bartek Las" />
      <UserAvatar name="Celina" :size="48" />
    </div>
  </section>

  <section class="grid gap-4" aria-labelledby="cards">
    <h2 id="cards">Karty</h2>
    <div class="grid gap-4 md:grid-cols-[20rem_1fr]">
      <ContentCard data-testid="card-narrow" title="Bieszczady 2026" to="/trips" :image="photo">
        <template #meta><p>12–16 sierpnia · 64 km</p></template>
        <p>Pięć dni na połoninach, nocleg w bazie pod Tarnicą.</p>
      </ContentCard>
      <ContentCard data-testid="card-wide" title="Mazury kajakiem" to="/trips" :image="photo">
        <template #meta><p>2–9 lipca · 112 km</p></template>
        <p>Krutynia od źródeł do Bełdan.</p>
        <template #footer>
          <BaseButton size="sm">Udostępnij</BaseButton>
          <ActionMenu
            label="Więcej akcji: Mazury kajakiem"
            :items="tripActions"
            @select="onTripAction"
          />
        </template>
      </ContentCard>
    </div>
    <ContentCard title="Wpis bez zdjęcia">
      <p>Deszcz od rana, przeczekaliśmy w schronisku.</p>
    </ContentCard>
  </section>

  <section class="grid gap-4 rounded-3xl bg-surface p-4 shadow-paper" aria-labelledby="tabs">
    <h2 id="tabs">Zakładki</h2>
    <BaseTabs v-model="tripView" label="Widok wyprawy" :tabs="tripTabs">
      <template #timeline><p class="py-4">Dzień 1: Wołosate → Tarnica, 14 km.</p></template>
      <template #map><p class="py-4">Tu będzie mapa trasy.</p></template>
      <template #photos><p class="py-4">12 zdjęć z połonin.</p></template>
    </BaseTabs>
  </section>

  <section class="grid gap-4 rounded-3xl bg-surface p-4 shadow-paper" aria-labelledby="gallery">
    <h2 id="gallery">Galeria zdjęć</h2>
    <PhotoGallery title="Bieszczady 2026" :photos="galleryPhotos" />
  </section>

  <section class="grid gap-4 rounded-3xl bg-surface p-4 shadow-paper" aria-labelledby="states">
    <h2 id="states">Stany puste i błędy</h2>
    <div class="grid gap-4 md:grid-cols-2">
      <EmptyState title="Nie masz jeszcze wypraw" :heading-level="3">
        Zaplanuj pierwszą albo dodaj wpis w terenie — wyprawa założy się sama.
        <template #actions>
          <BaseButton variant="primary" :icon="Plus">Nowa wyprawa</BaseButton>
        </template>
      </EmptyState>
      <ErrorState title="Nie udało się wczytać wypraw" :retrying="retrying" @retry="retry">
        Sprawdź połączenie. Wpisy zapisane offline są bezpieczne na tym urządzeniu.
      </ErrorState>
    </div>
  </section>

  <section class="grid gap-4 rounded-3xl bg-surface p-4 shadow-paper" aria-labelledby="dialogs">
    <h2 id="dialogs">Okna dialogowe</h2>
    <div class="flex flex-wrap gap-3">
      <BaseButton variant="danger" :icon="Trash2" @click="confirmOpen = true"
        >Usuń wyprawę…</BaseButton
      >
      <BaseButton @click="filtersOpen = true">Filtry</BaseButton>
      <BaseButton @click="sheetOpen = true">Filtry trasy</BaseButton>
    </div>
    <BottomSheet v-model:open="sheetOpen" title="Filtry trasy">
      <div class="grid gap-2">
        <BaseCheckbox v-model="filters.las">las</BaseCheckbox>
        <BaseCheckbox v-model="filters.gory">góry</BaseCheckbox>
        <BaseCheckbox v-model="filters.woda">woda</BaseCheckbox>
      </div>
      <template #footer>
        <BaseButton variant="secondary" @click="sheetOpen = false">Pokaż wyniki</BaseButton>
      </template>
    </BottomSheet>
    <BaseDialog
      v-model:open="confirmOpen"
      title="Usunąć wyprawę?"
      :dismissible="false"
      @close="onConfirmClose"
    >
      <p>Wpisy, zdjęcia i ślady GPX znikną. Tego nie da się cofnąć.</p>
      <template #actions>
        <BaseButton value="delete" type="submit" variant="danger">Usuń</BaseButton>
        <!-- initial focus in a modal dialog (modern-web-guidance dialog) -->
        <!-- eslint-disable-next-line vuejs-accessibility/no-autofocus -->
        <BaseButton value="cancel" type="submit" autofocus>Anuluj</BaseButton>
      </template>
    </BaseDialog>
    <BaseDialog v-model:open="filtersOpen" title="Filtry">
      <div class="grid gap-2">
        <BaseCheckbox v-model="filters.las">las</BaseCheckbox>
        <BaseCheckbox v-model="filters.gory">góry</BaseCheckbox>
        <BaseCheckbox v-model="filters.woda">woda</BaseCheckbox>
      </div>
      <template #actions>
        <BaseButton @click="toasts.show('Zapisano filtry jako domyślne')"
          >Zapisz jako domyślne</BaseButton
        >
        <!-- initial focus in a modal dialog (modern-web-guidance dialog) -->
        <!-- eslint-disable-next-line vuejs-accessibility/no-autofocus -->
        <BaseButton value="apply" type="submit" variant="secondary" autofocus>Zastosuj</BaseButton>
      </template>
    </BaseDialog>
  </section>

  <section
    class="grid gap-4 rounded-3xl bg-surface p-4 shadow-paper"
    aria-labelledby="loading"
    aria-busy="true"
  >
    <h2 id="loading">Ładowanie</h2>
    <BaseSpinner label="Ładowanie wypraw" />
    <div class="grid max-w-80 gap-2">
      <BaseSkeleton shape="circle" />
      <BaseSkeleton shape="block" />
      <BaseSkeleton />
      <BaseSkeleton class="w-2/3" />
    </div>
  </section>

  <section class="grid gap-4 rounded-3xl bg-surface p-4 shadow-paper" aria-labelledby="toasts">
    <h2 id="toasts">Toasty</h2>
    <div class="flex flex-wrap gap-3">
      <BaseButton @click="toasts.show('Zapisano wpis')">Pokaż informację</BaseButton>
      <BaseButton @click="toasts.show('Wyprawa zsynchronizowana', { tone: 'success' })">
        Pokaż sukces
      </BaseButton>
      <BaseButton @click="toasts.show('Nie udało się wysłać zdjęcia', { tone: 'error' })">
        Pokaż błąd
      </BaseButton>
    </div>
  </section>
</template>
