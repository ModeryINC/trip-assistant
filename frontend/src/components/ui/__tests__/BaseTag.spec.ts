import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '@/test/axe';
import BaseTag from '../BaseTag.vue';
import SyncBadge from '../SyncBadge.vue';
import UserAvatar from '../UserAvatar.vue';

describe('BaseTag', () => {
  it('is plain text by default', async () => {
    const { container } = render(BaseTag, { slots: { default: 'las' } });

    expect(screen.getByText('las')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('becomes a toggle filter when pressed is given', async () => {
    const { emitted, container } = render(BaseTag, {
      props: { pressed: false },
      slots: { default: 'góry' },
    });
    const chip = screen.getByRole('button', { name: 'góry' });

    expect(chip).toHaveAttribute('aria-pressed', 'false');
    await userEvent.setup().click(chip);
    expect(emitted('update:pressed')).toEqual([[true]]);
    await expectNoAxeViolations(container);
  });

  it('offers a named remove button when removable', async () => {
    const { emitted } = render(BaseTag, {
      props: { removable: true },
      slots: { default: 'woda' },
    });

    await userEvent.setup().click(screen.getByRole('button', { name: 'Usuń tag woda' }));

    expect(emitted('remove')).toHaveLength(1);
  });
});

describe('SyncBadge', () => {
  it.each([
    ['synced', 'Zsynchronizowano'],
    ['pending', 'Czeka na wysłanie'],
    ['offline', 'Offline'],
  ] as const)('shows %s as icon plus text', async (status, text) => {
    const { container } = render(SyncBadge, { props: { status } });

    expect(screen.getByText(text)).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(container.firstElementChild).toHaveAttribute('data-status', status);
    await expectNoAxeViolations(container);
  });

  it('shows how many changes wait', () => {
    render(SyncBadge, { props: { status: 'pending', count: 3 } });
    expect(screen.getByText('Czeka na wysłanie (3)')).toBeInTheDocument();
  });
});

describe('UserAvatar', () => {
  it('shows the photo with the name as alt text', () => {
    render(UserAvatar, { props: { name: 'Ala Nowak', src: '/a.jpg' } });
    expect(screen.getByRole('img', { name: 'Ala Nowak' })).toHaveAttribute('src', '/a.jpg');
  });

  it('falls back to initials, named for assistive tech', async () => {
    const { container } = render(UserAvatar, { props: { name: 'ala nowak' } });

    expect(screen.getByRole('img', { name: 'ala nowak' })).toHaveTextContent('AN');
    await expectNoAxeViolations(container);
  });

  it('is decorative when the name is printed next to it', () => {
    const { container } = render(UserAvatar, { props: { name: 'Ala', decorative: true } });

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });
});
