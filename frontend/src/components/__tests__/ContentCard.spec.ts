import { render, screen, within } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { expectNoAxeViolations } from '@/test/axe';
import ContentCard from '../ContentCard.vue';

type Props = InstanceType<typeof ContentCard>['$props'];

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }],
});

const photo = { src: '/tarnica.jpg', alt: 'Widok z Tarnicy o świcie', width: 800, height: 600 };

const mount = (props: Props, slots: Record<string, string> = {}) =>
  render(ContentCard, { props, slots, global: { plugins: [router] } });

describe('ContentCard', () => {
  it('is an article with a heading at the given level', async () => {
    const { container } = mount(
      { title: 'Bieszczady 2026', headingLevel: 2 },
      { default: '<p>Pięć dni na połoninach.</p>' },
    );

    const card = screen.getByRole('article');
    expect(within(card).getByRole('heading', { level: 2, name: 'Bieszczady 2026' })).toBeVisible();
    expect(within(card).getByText('Pięć dni na połoninach.')).toBeVisible();
    expect(within(card).queryByRole('link')).not.toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('links its heading when it has a destination, and only the heading', async () => {
    const { container } = mount(
      { title: 'Bieszczady 2026', to: '/trips/7' },
      { footer: '<button type="button">Udostępnij</button>' },
    );

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName('Bieszczady 2026');
    expect(links[0]).toHaveAttribute('href', '/trips/7');
    expect(screen.getByRole('heading', { level: 3 })).toContainElement(links[0]!);
    // independent actions stay separate native controls
    expect(screen.getByRole('button', { name: 'Udostępnij' })).toBeVisible();
    await expectNoAxeViolations(container);
  });

  it('puts the photo first, lazy by default', () => {
    mount({ title: 'Bieszczady', image: photo });

    const img = screen.getByRole('img', { name: photo.alt });
    expect(screen.getByRole('article').firstElementChild).toBe(img);
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('width', '800');
    expect(img).toHaveAttribute('height', '600');
  });

  it('loads the photo eagerly with high priority for the first card on screen', () => {
    mount({ title: 'Bieszczady', image: photo, priority: true });

    const img = screen.getByRole('img', { name: photo.alt });
    expect(img).toHaveAttribute('loading', 'eager');
    expect(img).toHaveAttribute('fetchpriority', 'high');
  });

  it('groups the heading with its meta line in a header', () => {
    mount({ title: 'Bieszczady' }, { meta: '<p>12–16 sierpnia · 64 km</p>' });

    const header = screen.getByRole('article').querySelector('header');
    expect(header).toContainElement(screen.getByRole('heading'));
    expect(header).toContainElement(screen.getByText('12–16 sierpnia · 64 km'));
  });
});
