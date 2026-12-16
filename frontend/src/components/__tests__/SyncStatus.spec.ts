import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSync } from '@/stores/sync';
import { useToasts } from '@/stores/toasts';
import { expectNoAxeViolations } from '@/test/axe';
import SyncStatus from '../SyncStatus.vue';

let pinia: ReturnType<typeof createPinia>;
beforeEach(() => {
  pinia = createPinia();
  setActivePinia(pinia);
});

function mount(state: {
  online?: boolean;
  pending?: number;
  syncing?: boolean;
  server?: 'unknown' | 'connecting' | 'up' | 'down';
}) {
  const sync = useSync();
  Object.assign(sync, { online: true, pending: 0, syncing: false, server: 'up', ...state });
  const utils = render(SyncStatus, { global: { plugins: [pinia] } });
  return { ...utils, sync };
}

describe('SyncStatus', () => {
  it('says everything is sent and offers nothing to press', async () => {
    const { container } = mount({});
    expect(screen.getByText('Zsynchronizowano')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    await expectNoAxeViolations(container);
  });

  it('counts what waits and sends it on the button, then says so', async () => {
    const user = userEvent.setup();
    const { sync, container } = mount({ pending: 3 });
    expect(screen.getByText('Czeka na wysłanie (3)')).toBeInTheDocument();
    const syncNow = vi.fn<() => Promise<boolean>>(async () => true);
    sync.syncNow = syncNow;

    await user.click(screen.getByRole('button', { name: 'Synchronizuj' }));
    expect(syncNow).toHaveBeenCalledOnce();
    expect(useToasts().toasts.at(-1)).toMatchObject({ message: 'Wysłano wszystkie zmiany' });
    await expectNoAxeViolations(container);
  });

  it('tells when sending failed', async () => {
    const user = userEvent.setup();
    const { sync } = mount({ pending: 1 });
    sync.syncNow = vi.fn<() => Promise<boolean>>(async () => false);
    await user.click(screen.getByRole('button', { name: 'Synchronizuj' }));
    expect(useToasts().toasts.at(-1)).toMatchObject({ tone: 'error' });
  });

  it('while sending, the button is busy', () => {
    mount({ pending: 1, syncing: true });
    expect(screen.getByRole('button', { name: /Synchronizuj/ })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('offline: explains the changes are safe on the device, no button', () => {
    mount({ online: false, pending: 2 });
    expect(screen.getByText('Offline (2)')).toBeInTheDocument();
    expect(screen.getByText(/zapisane na tym urządzeniu/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says the server is waking up, without stopping work', async () => {
    const { container } = mount({ server: 'connecting', pending: 1 });
    expect(screen.getByRole('status')).toHaveTextContent('Łączenie z serwerem…');
    expect(screen.getByText(/możesz dalej pracować/i)).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('says when the server did not answer', () => {
    mount({ server: 'down', pending: 1 });
    expect(screen.getByRole('status')).toHaveTextContent('Serwer nie odpowiada');
    expect(screen.getByRole('button', { name: 'Synchronizuj' })).toBeInTheDocument();
  });

  it('says nothing about the server when it is up', () => {
    mount({ pending: 0 });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
