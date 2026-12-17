import { render } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';

import TripMap from '../TripMap.vue';

/** Real Leaflet under jsdom: enough for the pins' markup. */
describe('TripMap pins', () => {
  it('show a camera for a place with a photo and a note for one without', async () => {
    const { container } = render(TripMap, {
      props: {
        label: 'Mapa',
        points: [
          { id: 'a', lat: 49, lng: 20, label: 'Z fotką', photo: { url: 'blob:x' } },
          { id: 'b', lat: 54, lng: 18, label: 'Notatka', photo: null },
        ],
      },
    });
    const kind = (id: string) =>
      container.querySelector(`[data-place="${id}"] .map-pin`)?.getAttribute('data-kind');
    expect(kind('a')).toBe('photo');
    expect(kind('b')).toBe('note');
    expect(container.querySelector('[data-place="a"] .map-pin svg')).not.toBeNull();
  });
});
