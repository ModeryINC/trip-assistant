import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { ApiError, type ApiClient, type User } from '@/api/client';
import { useSession } from '@/stores/session';
import { expectNoAxeViolations } from '@/test/axe';
import AuthView from '../AuthView.vue';

const ala: User = { id: 'u1', email: 'a@b.pl', display_name: 'Ala', bio: null, created_at: '' };

async function setup(mode: 'login' | 'register', fail?: ApiError, path = `/${mode}`) {
  setActivePinia(createPinia());
  const api = {
    restore: vi.fn<ApiClient['restore']>(async () => null),
    login: vi.fn<ApiClient['login']>(async () => (fail ? Promise.reject(fail) : ala)),
    register: vi.fn<ApiClient['register']>(async () => (fail ? Promise.reject(fail) : ala)),
    logout: vi.fn<ApiClient['logout']>(async () => {}),
  };
  useSession().use(api);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: AuthView, props: { mode: 'login' } },
      { path: '/register', name: 'register', component: AuthView, props: { mode: 'register' } },
      { path: '/privacy', component: { template: '<p/>' } },
    ],
  });
  await router.push(path);
  const utils = render(AuthView, { props: { mode }, global: { plugins: [router] } });
  return { ...utils, api, router, user: userEvent.setup() };
}

describe('AuthView – login', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('is a form password managers understand', async () => {
    const { container } = await setup('login');
    expect(screen.getByRole('heading', { level: 1, name: 'Zaloguj się' })).toBeInTheDocument();
    const email = screen.getByLabelText('E-mail');
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('autocomplete', 'username');
    expect(email).toHaveAttribute('spellcheck', 'false');
    expect(email).toBeRequired();
    const password = screen.getByLabelText('Hasło');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    expect(password).toBeRequired();
    expect(screen.getByRole('button', { name: 'Zaloguj się' })).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('link', { name: 'Załóż konto' })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: 'Polityka prywatności' })).toHaveAttribute(
      'href',
      '/privacy',
    );
    await expectNoAxeViolations(container);
  });

  it('signs in with what was typed', async () => {
    const { api, user } = await setup('login');
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl');
    await user.type(screen.getByLabelText('Hasło'), 'sekret-haslo');
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }));
    expect(api.login).toHaveBeenCalledWith({ email: 'a@b.pl', password: 'sekret-haslo' });
    expect(useSession().user).toEqual(ala);
  });

  it('shows the password on request', async () => {
    const { user } = await setup('login');
    const toggle = screen.getByRole('button', { name: 'Pokaż hasło' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(screen.getByLabelText('Hasło')).toHaveAttribute('type', 'text');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });

  it.each([
    [new ApiError(401, 'invalid_credentials'), 'Nieprawidłowy e-mail lub hasło.'],
    [
      new ApiError(429, 'too_many_attempts'),
      'Zbyt wiele prób logowania. Spróbuj ponownie za kilka minut.',
    ],
    [
      new ApiError(0, 'network'),
      'Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.',
    ],
    [new ApiError(500, 'http'), 'Coś poszło nie tak po stronie serwera. Spróbuj ponownie.'],
  ])('says what went wrong (%s) and keeps what was typed', async (error, message) => {
    const { user } = await setup('login', error);
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl');
    await user.type(screen.getByLabelText('Hasło'), 'zle-haslo');
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(message);
    expect(screen.getByLabelText('E-mail')).toHaveValue('a@b.pl');
    expect(screen.getByRole('button', { name: 'Zaloguj się' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});

describe('AuthView – register', () => {
  it('asks for a name and a new password of at least 10 characters', async () => {
    const { container } = await setup('register');
    expect(screen.getByRole('heading', { level: 1, name: 'Załóż konto' })).toBeInTheDocument();
    expect(screen.getByLabelText('Imię lub pseudonim')).toHaveAttribute('autocomplete', 'nickname');
    const password = screen.getByLabelText('Hasło');
    expect(password).toHaveAttribute('autocomplete', 'new-password');
    expect(password).toHaveAttribute('minlength', '10');
    expect(password).toHaveAccessibleDescription('Co najmniej 10 znaków.');
    expect(screen.getByRole('link', { name: 'Zaloguj się' })).toHaveAttribute('href', '/login');
    await expectNoAxeViolations(container);
  });

  it('creates the account', async () => {
    const { api, user } = await setup('register');
    await user.type(screen.getByLabelText('Imię lub pseudonim'), '  Ala ');
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl');
    await user.type(screen.getByLabelText('Hasło'), 'dlugie-haslo-1');
    await user.click(screen.getByRole('button', { name: 'Załóż konto' }));
    expect(api.register).toHaveBeenCalledWith({
      display_name: 'Ala',
      email: 'a@b.pl',
      password: 'dlugie-haslo-1',
    });
  });

  it('points to signing in when the address is taken', async () => {
    const { user } = await setup('register', new ApiError(409, 'email_taken'));
    await user.type(screen.getByLabelText('Imię lub pseudonim'), 'Ala');
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl');
    await user.type(screen.getByLabelText('Hasło'), 'dlugie-haslo-1');
    await user.click(screen.getByRole('button', { name: 'Załóż konto' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Konto z tym adresem już istnieje. Zaloguj się.',
    );
  });
});

describe('AuthView – review fixes', () => {
  it('keeps where the guest was going when switching to sign-up', async () => {
    await setup('login', undefined, '/login?redirect=/settings');
    expect(screen.getByRole('link', { name: 'Załóż konto' })).toHaveAttribute(
      'href',
      '/register?redirect=/settings',
    );
  });

  it('sends once however often Enter is pressed', async () => {
    const { api, user } = await setup('login');
    let finish!: (u: User) => void;
    api.login.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl');
    await user.type(screen.getByLabelText('Hasło'), 'haslo{Enter}{Enter}{Enter}');
    expect(api.login).toHaveBeenCalledTimes(1);
    finish(ala);
  });

  it('refuses a name of spaces only', async () => {
    const { api, user } = await setup('register');
    await user.type(screen.getByLabelText('Imię lub pseudonim'), '   ');
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl');
    await user.type(screen.getByLabelText('Hasło'), 'dlugie-haslo-1');
    await user.click(screen.getByRole('button', { name: 'Załóż konto' }));
    expect(api.register).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Imię lub pseudonim')).toHaveAccessibleDescription(
      'Podaj imię lub pseudonim (nie same spacje).',
    );
  });

  it('forgets a sign-in error on the sign-up form', async () => {
    const { user, rerender } = await setup('login', new ApiError(401, 'invalid_credentials'));
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl');
    await user.type(screen.getByLabelText('Hasło'), 'zle');
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await rerender({ mode: 'register' });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
