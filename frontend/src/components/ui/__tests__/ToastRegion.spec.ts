import { render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import { useToasts } from '@/stores/toasts';
import { expectNoAxeViolations } from '@/test/axe';
import ToastItem from '../ToastItem.vue';
import ToastRegion from '../ToastRegion.vue';

let pinia: Pinia;

beforeEach(() => {
  pinia = createPinia();
  setActivePinia(pinia);
});

afterEach(() => {
  vi.useRealTimers();
});

/** Runs a change and lets Vue render it (post-flush watchers included). */
async function act(change: () => unknown) {
  change();
  await nextTick();
  await nextTick();
}

const message = (text: string) => screen.queryByText(text, { selector: '.toast__message' });

const mount = () => render(ToastRegion, { global: { plugins: [pinia] } });

describe('ToastRegion', () => {
  it('is a named region that shows toasts with a close button', async () => {
    const { container } = mount();
    await act(() => useToasts().show('Zapisano wpis'));

    const region = screen.getByRole('region', { name: 'Powiadomienia' });
    expect(within(region).getByText('Zapisano wpis')).toBeInTheDocument();
    expect(
      within(region).getByRole('button', { name: 'Zamknij powiadomienie' }),
    ).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('announces the text through the live region (no ariaNotify in jsdom)', async () => {
    mount();
    await act(() => useToasts().show('Wyprawa zsynchronizowana'));

    expect(screen.getByTestId('toast-announcer')).toHaveTextContent('Wyprawa zsynchronizowana');
  });

  it('does not steal focus when a toast appears', async () => {
    mount();
    const before = document.activeElement;
    await act(() => useToasts().show('Zapisano'));
    expect(document.activeElement).toBe(before);
  });

  it('hides short-lived toasts after their time, pausing while focused', async () => {
    vi.useFakeTimers();
    mount();
    await act(() => useToasts().show('Zapisano', { duration: 5000 }));
    const close = screen.getByRole('button', { name: 'Zamknij powiadomienie' });

    close.focus();
    await act(() => vi.advanceTimersByTime(10_000));
    expect(message('Zapisano')).toBeInTheDocument();

    close.blur();
    await act(() => vi.advanceTimersByTime(5000));
    expect(message('Zapisano')).not.toBeInTheDocument();
  });

  it('keeps errors until they are closed', async () => {
    vi.useFakeTimers();
    mount();
    await act(() => useToasts().show('Nie udało się zapisać', { tone: 'error' }));
    await act(() => vi.advanceTimersByTime(60_000));
    expect(message('Nie udało się zapisać')).toBeInTheDocument();
  });

  it('moves focus to the next toast when the focused one is closed', async () => {
    const user = userEvent.setup();
    mount();
    await act(() => {
      useToasts().show('Pierwszy', { tone: 'error' });
      useToasts().show('Drugi', { tone: 'error' });
    });
    const [first, second] = screen.getAllByRole('button', { name: 'Zamknij powiadomienie' });

    await user.click(first!);

    expect(message('Pierwszy')).not.toBeInTheDocument();
    expect(second).toHaveFocus();
  });
});

describe('ToastItem while the stack is hidden', () => {
  it('holds its countdown until it can be seen', async () => {
    vi.useFakeTimers();
    const toast = { id: 1, message: 'Usunięto wyprawę', tone: 'success', duration: 5000 } as const;
    const { emitted, rerender } = render(ToastItem, { props: { toast, paused: true } });

    await act(() => vi.advanceTimersByTime(60_000)); // a long modal
    expect(emitted('dismiss')).toBeUndefined();

    await rerender({ toast, paused: false });
    await act(() => vi.advanceTimersByTime(4999));
    expect(emitted('dismiss')).toBeUndefined();
    await act(() => vi.advanceTimersByTime(1));
    expect(emitted('dismiss')).toHaveLength(1);
  });
});
