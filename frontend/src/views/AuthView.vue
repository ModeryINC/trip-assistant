<script setup lang="ts">
import { Eye, EyeOff } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import { ApiError } from '@/api/client';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import FormField from '@/components/ui/FormField.vue';
import IconButton from '@/components/ui/IconButton.vue';
import { useSession } from '@/stores/session';

/**
 * Sign in and sign up (modern-web-guidance autofill-sign-in-form / autofill-sign-up-form):
 * a real <form>, stable ids, autocomplete username + current/new-password, a show-password
 * toggle, native required/minlength checks. After success the auth guard moves on.
 */
const { mode } = defineProps<{ mode: 'login' | 'register' }>();

const { t, te } = useI18n();
const session = useSession();
const route = useRoute();

const name = ref('');
const email = ref('');
const password = ref('');
const showPassword = ref(false);
const busy = ref(false);
const failure = ref<string | null>(null);

const MIN_PASSWORD = 10; // backend: Registration.password min_length

// /login and /register share this instance: an error from one is not about the other.
watch(
  () => mode,
  () => (failure.value = null),
);

// Switching between them keeps where the guest was going.
const other = computed(() => ({
  path: mode === 'login' ? '/register' : '/login',
  query: route.query.redirect ? { redirect: route.query.redirect } : {},
}));

const title = computed(() => t(mode === 'login' ? 'auth.loginTitle' : 'auth.registerTitle'));

function explain(error: unknown) {
  const code = error instanceof ApiError ? error.code : 'http';
  return te(`auth.errors.${code}`) ? t(`auth.errors.${code}`) : t('auth.errors.http');
}

async function submit() {
  if (busy.value) return; // Enter pressed again while the first request runs
  busy.value = true;
  failure.value = null;
  try {
    if (mode === 'login') {
      await session.login({ email: email.value, password: password.value });
    } else {
      await session.register({
        display_name: name.value.trim(),
        email: email.value,
        password: password.value,
      });
    }
  } catch (error) {
    failure.value = explain(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="auth" :aria-labelledby="`${mode}-title`">
    <!-- [PLACEHOLDER] logo -->
    <p class="auth__brand">{{ t('app.name') }}</p>
    <h1 :id="`${mode}-title`">{{ title }}</h1>

    <form class="auth__form" :name="mode" @submit.prevent="submit">
      <p v-if="failure" class="auth__failure" role="alert">{{ failure }}</p>

      <FormField
        v-if="mode === 'register'"
        v-slot="field"
        :label="t('auth.name')"
        :error-message="t('auth.nameMissing')"
      >
        <BaseInput
          v-bind="field"
          v-model="name"
          name="display-name"
          autocomplete="nickname"
          maxlength="80"
          pattern=".*\S.*"
          required
          enterkeyhint="next"
        />
      </FormField>

      <FormField v-slot="field" :label="t('auth.email')">
        <BaseInput
          v-bind="field"
          v-model="email"
          type="email"
          name="email"
          autocomplete="username"
          spellcheck="false"
          required
          enterkeyhint="next"
        />
      </FormField>

      <FormField
        v-slot="field"
        :label="t('auth.password')"
        :hint="mode === 'register' ? t('auth.passwordHint', { min: MIN_PASSWORD }) : undefined"
      >
        <div class="auth__password">
          <BaseInput
            v-bind="field"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            :name="mode === 'login' ? 'current-password' : 'new-password'"
            :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
            :minlength="mode === 'register' ? MIN_PASSWORD : undefined"
            required
            enterkeyhint="done"
          />
          <IconButton
            :label="t('auth.showPassword')"
            :icon="showPassword ? EyeOff : Eye"
            :pressed="showPassword"
            @click="showPassword = !showPassword"
          />
        </div>
      </FormField>

      <BaseButton type="submit" variant="primary" :loading="busy">{{ title }}</BaseButton>
    </form>

    <p class="auth__switch">
      {{ t(mode === 'login' ? 'auth.noAccount' : 'auth.haveAccount') }}
      <RouterLink :to="other">
        {{ t(mode === 'login' ? 'auth.registerTitle' : 'auth.loginTitle') }}
      </RouterLink>
    </p>
    <p class="auth__privacy">
      <RouterLink to="/privacy">{{ t('nav.privacy') }}</RouterLink>
    </p>
  </section>
</template>

<style scoped>
.auth {
  display: grid;
  gap: var(--space-6);
  inline-size: 100%;
  max-inline-size: var(--auth-width);
  margin-inline: auto;
}

.auth__brand {
  font-family: var(--font-display);
  font-size: var(--text-xl);
  line-height: var(--text-xl--line-height);
  color: var(--color-link);
}

.auth__form {
  display: grid;
  gap: var(--space-5);
}

.auth__password {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}

.auth__failure {
  padding: var(--space-3) var(--space-4);
  font-weight: 600;
  color: var(--color-danger);
  background: var(--color-surface);
  border-inline-start: var(--space-1) solid var(--color-danger);
  border-radius: var(--radius-md);
}

.auth__switch,
.auth__privacy {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
}

.auth__privacy {
  color: var(--color-muted);
}
</style>
