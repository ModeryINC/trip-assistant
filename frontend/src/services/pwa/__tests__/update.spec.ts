import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick, ref } from 'vue';

import ToastRegion from '@/components/ui/ToastRegion.vue';
import { useAppUpdate } from '../update';

const needRefresh = ref(false);
const updateServiceWorker = vi.fn<() => Promise<void>>(async () => {});
let registered: ((url: string, registration?: ServiceWorkerRegistration) => void) | undefined;

vi.mock('virtual:pwa-register/vue', () => ({
  useRegisterSW: (options: { onRegisteredSW?: typeof registered }) => {
    registered = options.onRegisteredSW;
    return { needRefresh, offlineReady: ref(false), updateServiceWorker };
  },
}));

const Host = defineComponent({
  components: { ToastRegion },
  setup: () => useAppUpdate(),
  template: '<ToastRegion />',
});

beforeEach(() => {
  needRefresh.value = false;
  updateServiceWorker.mockClear();
});

describe('useAppUpdate', () => {
  it('says nothing while the app is current', async () => {
    render(Host, { global: { plugins: [createPinia()] } });
    await nextTick();
    expect(screen.queryByText('Dostępna nowa wersja aplikacji.')).not.toBeInTheDocument();
  });

  it('offers a reload when a new version waits, and reloads only on request', async () => {
    render(Host, { global: { plugins: [createPinia()] } });
    needRefresh.value = true;

    expect(await screen.findByText('Dostępna nowa wersja aplikacji.')).toBeInTheDocument();
    expect(updateServiceWorker).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Odśwież' }));
    expect(updateServiceWorker).toHaveBeenCalledOnce();
  });

  it('checks for a new version every hour while the app stays open', () => {
    vi.useFakeTimers();
    render(Host, { global: { plugins: [createPinia()] } });
    const update = vi.fn<() => Promise<void>>(async () => {});
    registered?.('/sw.js', { update } as unknown as ServiceWorkerRegistration);

    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(update).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
