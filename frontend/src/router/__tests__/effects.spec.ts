import { render } from '@testing-library/vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

import { installNavigationEffects } from '../effects';

const page = (title: string) => defineComponent({ render: () => h('h1', title) });

async function setup() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/a', component: page('Wyprawy'), meta: { titleKey: 'nav.trips' } },
      { path: '/b', component: page('Mapa'), meta: { titleKey: 'nav.map' } },
    ],
  });
  installNavigationEffects(router, (key) => ({ 'nav.trips': 'Wyprawy', 'nav.map': 'Mapa' })[key]!);
  render(
    { render: () => h('main', { id: 'main' }, h(RouterView)) },
    { global: { plugins: [router] } },
  );
  await router.push('/a');
  await router.isReady();
  return router;
}

afterEach(() => {
  delete (document as { startViewTransition?: unknown }).startViewTransition;
});

describe('navigation effects', () => {
  it('names the document after the view', async () => {
    const router = await setup();
    expect(document.title).toBe('Wyprawy · Trip Assistant');
    await router.push('/b');
    expect(document.title).toBe('Mapa · Trip Assistant');
  });

  it('moves focus to the new heading after a navigation, but not on first load', async () => {
    const router = await setup();
    expect(document.activeElement).toBe(document.body);

    await router.push('/b');
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('Mapa'));
    expect(document.activeElement).toHaveAttribute('tabindex', '-1');
  });

  it('wraps the change in a view transition where there is one', async () => {
    type Update = () => Promise<void>;
    const startViewTransition = vi.fn<(update: Update) => { finished: Promise<void> }>((update) => {
      const finished = update();
      return { finished };
    });
    Object.assign(document, { startViewTransition });
    const router = await setup();
    await router.push('/b');
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('Mapa'));
  });
});
