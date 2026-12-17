<script setup lang="ts">
import { ImagePlus, Trash2 } from '@lucide/vue';
import { ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import BaseButton from '@/components/ui/BaseButton.vue';
import BaseIcon from '@/components/ui/BaseIcon.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import FormField from '@/components/ui/FormField.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { useCommunity } from '@/stores/community';
import { useSession } from '@/stores/session';
import { useToasts } from '@/stores/toasts';

/**
 * Your profile as others see it: name, a few words and a photo (compressed on the device
 * to 512 px). Needs the server (nothing here is kept offline). Public trips are listed on
 * the public profile, linked from here.
 */
const { t } = useI18n();
const session = useSession();
const community = useCommunity();
const toasts = useToasts();
const user = session.user!;
const name = ref(user.display_name);
const bio = ref(user.bio ?? '');
const saving = ref(false);
const picking = ref(false);
const fileId = useId();
// The remembered person opens at once; the server's profile (with the bio) comes later.
watch(
  () => session.user,
  (next, before) => {
    if (!next) return;
    if (name.value === before?.display_name) name.value = next.display_name;
    if (bio.value === (before?.bio ?? '')) bio.value = next.bio ?? '';
  },
);

const PHOTO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/avif',
];

async function save() {
  saving.value = true;
  try {
    const next = await community.updateMe({
      display_name: name.value,
      bio: bio.value.trim() || null,
    });
    session.updated({ ...next, avatar_url: next.avatar_url ?? session.user?.avatar_url ?? null });
    toasts.show(t('profile.saved'), { tone: 'success' });
  } catch {
    toasts.show(t('profile.saveFailed'), { tone: 'error' });
  } finally {
    saving.value = false;
  }
}

async function pick(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (!PHOTO_TYPES.includes(file.type)) {
    toasts.show(t('entry.photoType', { name: file.name }), { tone: 'error' });
    return;
  }
  picking.value = true;
  try {
    const { compressPhoto } = await import('@/services/photos/compress');
    const { blob } = await compressPhoto(file, undefined, 512);
    session.updated(await community.setAvatar(blob));
    toasts.show(t('profile.avatarSaved'), { tone: 'success' });
  } catch {
    toasts.show(t('profile.avatarFailed'), { tone: 'error' });
  } finally {
    picking.value = false;
  }
}

async function dropAvatar() {
  try {
    await community.removeAvatar();
    session.updated({ ...session.user!, avatar_url: null });
  } catch {
    toasts.show(t('profile.avatarFailed'), { tone: 'error' });
  }
}
</script>

<template>
  <div class="profile">
    <h1>{{ t('nav.profile') }}</h1>

    <section class="profile__avatar" aria-labelledby="avatar-title">
      <h2 id="avatar-title" class="visually-hidden">{{ t('profile.avatar') }}</h2>
      <UserAvatar
        :name="session.user!.display_name"
        :src="session.user!.avatar_url ?? undefined"
        :size="48"
        decorative
      />
      <label :for="fileId" class="profile__file" :data-busy="picking || undefined">
        <BaseIcon :icon="ImagePlus" :size="20" />
        {{ t(session.user!.avatar_url ? 'profile.changeAvatar' : 'profile.addAvatar') }}
        <input
          :id="fileId"
          class="visually-hidden"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif"
          :disabled="picking"
          @change="pick"
        />
      </label>
      <BaseButton
        v-if="session.user!.avatar_url"
        variant="ghost"
        :icon="Trash2"
        @click="dropAvatar"
      >
        {{ t('profile.removeAvatar') }}
      </BaseButton>
    </section>

    <form class="profile__form" @submit.prevent="save">
      <FormField
        v-slot="field"
        :label="t('profile.name')"
        :error-message="t('profile.nameMissing')"
      >
        <BaseInput
          v-bind="field"
          v-model="name"
          name="display_name"
          maxlength="80"
          pattern=".*\S.*"
          required
          autocomplete="nickname"
        />
      </FormField>
      <FormField v-slot="field" :label="t('profile.bio')" :hint="t('profile.bioHint')">
        <BaseTextarea v-bind="field" v-model="bio" name="bio" maxlength="500" rows="3" />
      </FormField>
      <div class="profile__actions">
        <BaseButton type="submit" variant="primary" :loading="saving">{{
          t('profile.save')
        }}</BaseButton>
        <BaseButton variant="ghost" :to="`/u/${session.user!.id}`">{{
          t('profile.seePublic')
        }}</BaseButton>
      </div>
    </form>
  </div>
</template>

<style scoped>
.profile,
.profile__form {
  display: grid;
  gap: var(--space-6);
  max-inline-size: var(--measure);
}

.profile__avatar,
.profile__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
}

/* BaseButton's ghost look, on a label (the input inside is the control). */
.profile__file {
  display: inline-flex;
  gap: var(--space-2);
  align-items: center;
  min-block-size: var(--touch-target);
  padding: var(--space-3) var(--space-5);
  font-weight: 600;
  color: var(--color-link);
  cursor: pointer;
  border-radius: var(--radius-md);

  &:hover {
    background: color-mix(in oklch, var(--color-secondary) 12%, transparent);
  }

  &:has(input:focus-visible) {
    outline: var(--focus-ring-width) solid var(--color-focus);
    outline-offset: var(--focus-ring-width);
  }

  &[data-busy] {
    cursor: progress;
    opacity: 0.6;
  }
}
</style>
