import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { expectNoAxeViolations } from '@/test/axe';
import PositionPicker from '../PositionPicker.vue';

vi.mock('@/components/map/TripMap.vue', () => import('./TripMapStub'));

async function setup(start: { lat: number; lng: number } | null = { lat: 49.0752, lng: 22.7262 }) {
  const utils = render(PositionPicker, { props: { open: true, start } });
  await screen.findByRole('dialog', { name: 'Popraw pozycję' });
  await screen.findByRole('button', { name: 'move the map' });
  return { ...utils, user: userEvent.setup() };
}

describe('PositionPicker', () => {
  it('starts at the entry’s position, as coordinates too', async () => {
    const { container } = await setup();
    expect(screen.getByLabelText('Szerokość (°)')).toHaveValue('49.0752');
    expect(screen.getByLabelText('Długość (°)')).toHaveValue('22.7262');
    await expectNoAxeViolations(container);
  });

  it('follows the map and gives back where it stopped', async () => {
    const { user, emitted } = await setup();
    await user.click(screen.getByRole('button', { name: 'move the map' }));
    expect(screen.getByLabelText('Szerokość (°)')).toHaveValue('50');
    await user.click(screen.getByRole('button', { name: 'Użyj tej pozycji' }));
    expect(emitted('pick')).toEqual([[{ lat: 50, lng: 20 }]]);
  });

  it('takes typed coordinates (a comma too) and says what is wrong with others', async () => {
    const { user, emitted } = await setup();
    const lat = screen.getByLabelText('Szerokość (°)');
    await user.clear(lat);
    await user.type(lat, '95');
    expect(screen.getByText('Szerokość to liczba od -90 do 90.')).toBeInTheDocument();
    await user.clear(lat);
    await user.type(lat, '49,1');
    expect(screen.queryByText('Szerokość to liczba od -90 do 90.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Użyj tej pozycji' }));
    expect(emitted('pick')).toEqual([[{ lat: 49.1, lng: 22.7262 }]]);
  });

  it('cancels without a position', async () => {
    const { user, emitted } = await setup();
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(emitted('pick')).toBeUndefined();
  });
});
