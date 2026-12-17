import { fireEvent, render, screen } from '@testing-library/vue';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import type { TrackPoint } from '@/services/gpx/measure';
import { usePreferences } from '@/stores/preferences';
import { expectNoAxeViolations } from '@/test/axe';
import ElevationProfile from '../ElevationProfile.vue';

const climb: TrackPoint[] = [
  [49, 22, 1000, null],
  [49.01, 22, 1200, null],
  [49.02, 22, null, null],
  [49.03, 22, 1100, null],
];

beforeEach(() => {
  localStorage.clear(); // the units choice is kept there
  setActivePinia(createPinia());
});

describe('ElevationProfile', () => {
  it('speaks feet and miles when chosen', () => {
    usePreferences().setUnits('imperial');
    render(ElevationProfile, { props: { points: climb, name: 'D', index: null } });
    expect(screen.getByRole('figure')).toHaveTextContent(
      'Najwyżej 3937 ft, najniżej 3281 ft n.p.m. na 2,1 mili.',
    );
  });

  it('reads the profile out in words and as a slider along the route', async () => {
    const { container, emitted } = render(ElevationProfile, {
      props: { points: climb, name: 'Dzień 1', index: null },
    });
    expect(screen.getByRole('figure', { name: /Profil wysokości: Dzień 1/ })).toHaveTextContent(
      'Najwyżej 1200 m, najniżej 1000 m n.p.m. na 3,3 km.',
    );
    const slider = screen.getByRole('slider', { name: 'Miejsce na trasie' });
    await fireEvent.update(slider, '2');
    expect(emitted('update:index')).toEqual([[2]]);
    await expectNoAxeViolations(container);
  });

  it('names the place under the slider; a point without elevation takes the nearest', async () => {
    render(ElevationProfile, { props: { points: climb, name: 'D', index: 2 } });
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', '2,2 km, 1100 m n.p.m.');
  });

  it('says so when the file has no elevations, without a chart', () => {
    render(ElevationProfile, {
      props: {
        points: climb.map(([lat, lng]): TrackPoint => [lat, lng, null, null]),
        name: 'D',
        index: null,
      },
    });
    expect(screen.getByText(/Plik nie ma wysokości/)).toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  });
});
