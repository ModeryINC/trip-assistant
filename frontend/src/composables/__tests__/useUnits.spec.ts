import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { defineComponent } from 'vue';

import { usePreferences } from '@/stores/preferences';
import { useUnits } from '../useUnits';

function units() {
  let found!: ReturnType<typeof useUnits>;
  mount(defineComponent({ setup: () => void (found = useUnits()), template: '<p/>' }));
  return found;
}

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

describe('useUnits', () => {
  it('shows metric by default', () => {
    const u = units();
    expect([u.distance(12_345), u.height(720.4), u.temperature(9.4), u.speed(12)]).toEqual([
      '12,3 km',
      '720 m',
      '9 °C',
      '12 km/h',
    ]);
    expect([u.distanceUnit(), u.heightUnit()]).toEqual(['km', 'm']);
  });

  it('converts to imperial when chosen; the data stays metric', () => {
    usePreferences().setUnits('imperial');
    const u = units();
    expect([u.distance(16_093.44), u.height(1000), u.temperature(10), u.speed(100)]).toEqual([
      '10,0 mili',
      '3281 ft',
      '50 °F',
      '62 mph',
    ]);
    expect(u.distanceValue(1609.344)).toBe(1);
    expect(u.heightUnit()).toBe('ft');
  });
});
