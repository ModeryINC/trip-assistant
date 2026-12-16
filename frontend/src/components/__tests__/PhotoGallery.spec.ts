import { render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '@/test/axe';
import PhotoGallery from '../PhotoGallery.vue';

const photos = ['Tarnica o świcie', 'Połonina Caryńska', 'Schronisko', 'Wołosate'].map(
  (alt, i) => ({
    src: `/p${i}.jpg`,
    alt,
    width: 800,
    height: 600,
  }),
);

// Swipe, scroll settling and the announcement need a real browser: see e2e/components.spec.ts.
describe('PhotoGallery', () => {
  it('lists the photos as buttons named by their description, loaded lazily', async () => {
    const { container } = render(PhotoGallery, { props: { title: 'Bieszczady', photos } });

    const thumbs = screen.getAllByRole('button');
    expect(thumbs.map((b) => b.getAttribute('aria-label'))).toEqual(photos.map((p) => p.alt));
    for (const img of container.querySelectorAll('img'))
      expect(img).toHaveAttribute('loading', 'lazy');
    await expectNoAxeViolations(container);
  });

  it('opens the viewer at the chosen photo', async () => {
    render(PhotoGallery, { props: { title: 'Bieszczady', photos } });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Połonina Caryńska' }));

    const viewer = screen.getByRole('dialog', { name: 'Zdjęcia: Bieszczady' });
    expect(within(viewer).getByText('2 / 4')).toBeVisible();
    expect(within(viewer).getAllByRole('group', { name: /z 4$/ })).toHaveLength(4);
    expect(within(viewer).getByRole('button', { name: 'Poprzednie zdjęcie' })).toBeVisible();
    expect(within(viewer).getByRole('button', { name: 'Następne zdjęcie' })).toBeVisible();
    expect(within(viewer).getByRole('button', { name: 'Zamknij' })).toBeVisible();
  });
});
