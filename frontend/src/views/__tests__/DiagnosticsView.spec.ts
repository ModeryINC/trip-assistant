import { render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BUILD } from '@/services/diagnostics';
import { useDiagnostics } from '@/stores/diagnostics';
import { useSession } from '@/stores/session';
import { useSync } from '@/stores/sync';
import { useToasts } from '@/stores/toasts';
import { expectNoAxeViolations } from '@/test/axe';
import DiagnosticsView from '../DiagnosticsView.vue';

const row = (section: HTMLElement, name: string) =>
  within(section).getByText(name, { selector: 'dt' }).nextElementSibling?.textContent?.trim();

beforeEach(() => {
  setActivePinia(createPinia());
  vi.stubGlobal('navigator', {
    ...navigator,
    onLine: true,
    permissions: {
      query: async ({ name }: PermissionDescriptor) => {
        if (name === 'camera') throw new TypeError('unknown');
        return { state: name === 'geolocation' ? 'denied' : 'prompt' };
      },
    },
    storage: {
      estimate: async () => ({ usage: 4_200_000, quota: 2_000_000_000 }),
      persisted: async () => false,
      persist: async () => true,
    },
  });
  const diagnostics = useDiagnostics();
  Object.assign(diagnostics, {
    check: vi.fn<typeof diagnostics.check>(async () => {
      diagnostics.health = {
        state: 'ok',
        ms: 182,
        version: '0.1.0',
        commit: '5f47694',
        database: 'ok',
        storage: 'configured',
      };
    }),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('DiagnosticsView', () => {
  it('names the versions, the server, the permissions and the space used', async () => {
    const { container } = render(DiagnosticsView);
    const versions = screen.getByRole('region', { name: 'Wersje' });
    expect(row(versions, 'Aplikacja')).toMatch(
      new RegExp(`^0\\.0\\.0 \\(${BUILD.commit}\\), zbudowana \\d+ \\S+ \\d{4}$`),
    );
    expect(await within(versions).findByText('0.1.0 (5f47694)')).toBeInTheDocument();

    const connection = screen.getByRole('region', { name: 'Połączenie' });
    expect(row(connection, 'Internet')).toBe('Jest');
    expect(row(connection, 'Serwer')).toBe('Działa · odpowiedź w 182 ms');
    expect(row(connection, 'Baza danych serwera')).toBe('Działa');

    const allowed = screen.getByRole('region', { name: 'Uprawnienia' });
    await within(allowed).findByText('Zablokowane');
    expect(row(allowed, 'Położenie')).toBe('Zablokowane');
    expect(row(allowed, 'Aparat')).toBe('Przeglądarka nie podaje');
    expect(row(allowed, 'Trwałe przechowywanie')).toBe('Zapyta przy użyciu');

    const space = screen.getByRole('region', { name: 'Miejsce na urządzeniu' });
    expect(row(space, 'Zajęte')).toBe('4,2 MB z 2 GB (0,2%)');
    await expectNoAxeViolations(container);
  });

  it('asks the browser to keep the data', async () => {
    const user = userEvent.setup();
    render(DiagnosticsView);
    await user.click(await screen.findByRole('button', { name: 'Poproś o trwałe przechowywanie' }));
    expect(useToasts().toasts.at(-1)?.message).toBe('Przeglądarka zachowa dane tej aplikacji.');
  });

  it('clears the local data only after saying what would be lost', async () => {
    const user = userEvent.setup();
    const sync = useSync();
    sync.pending = 3;
    useSession().user = {
      id: 'u1',
      email: 'ala@example.test',
      display_name: 'Ala',
      bio: null,
      avatar_url: null,
      created_at: '2026-01-01T00:00:00Z',
    };
    const clearLocal = vi.fn<typeof sync.clearLocal>(async () => {});
    Object.assign(sync, { clearLocal });
    render(DiagnosticsView);

    await user.click(screen.getByRole('button', { name: 'Wyczyść dane lokalne' }));
    const dialog = await screen.findByRole('dialog', { name: 'Wyczyścić dane na tym urządzeniu?' });
    expect(within(dialog).getByText('Zmiany niewysłane na serwer: 3. Przepadną.')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Anuluj' }));
    expect(clearLocal).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Wyczyść dane lokalne' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Wyczyść dane lokalne',
      }),
    );
    expect(clearLocal).toHaveBeenCalledWith('u1');

    clearLocal.mockRejectedValueOnce(new Error('blocked'));
    await user.click(screen.getByRole('button', { name: 'Wyczyść dane lokalne' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Wyczyść dane lokalne',
      }),
    );
    await vi.waitFor(() =>
      expect(useToasts().toasts.at(-1)?.message).toMatch(/otwarta w innej karcie/),
    );
  });
});
