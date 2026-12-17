import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { useCommunity, type Likes } from '@/stores/community';
import { useSession } from '@/stores/session';
import { useToasts } from '@/stores/toasts';
import { expectNoAxeViolations } from '@/test/axe';
import LikeButton from '../LikeButton.vue';

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/:p*', name: 'login', component: { template: '<p/>' } }],
});

function setup(signedIn: boolean) {
  setActivePinia(createPinia());
  if (signedIn) {
    useSession().user = {
      id: 'u',
      email: 'a@b.pl',
      display_name: 'Ala',
      bio: null,
      created_at: '',
    };
  }
  const like = vi.fn<(token: string, liked: boolean) => Promise<Likes>>();
  Object.assign(useCommunity(), { like });
  const show = vi.spyOn(useToasts(), 'show');
  const utils = render(LikeButton, {
    props: { token: 'tok', likes: 2, liked: false },
    global: { plugins: [router] },
  });
  return { ...utils, like, show };
}

beforeEach(() => vi.restoreAllMocks());

describe('LikeButton', () => {
  it('counts the like at once and keeps what the server says', async () => {
    const { like, container } = setup(true);
    let answer!: (value: Likes) => void;
    like.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const button = screen.getByRole('button', { name: /Lubię to/ });
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveTextContent('3'); // before the server answers
    answer({ likes: 5, liked: true });
    await vi.waitFor(() => expect(button).toHaveTextContent('5'));
    expect(like).toHaveBeenCalledWith('tok', true);
    await expectNoAxeViolations(container);
  });

  it('takes the like back and says so when the server refuses', async () => {
    const { like, show } = setup(true);
    like.mockRejectedValue(new Error('offline'));
    const button = screen.getByRole('button', { name: /Lubię to/ });
    await userEvent.click(button);
    await vi.waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
    expect(button).toHaveTextContent('2');
    expect(show).toHaveBeenCalledWith('Nie udało się zapisać polubienia. Spróbuj ponownie.', {
      tone: 'error',
    });
  });

  it('shows guests the count and a way to sign in instead of a button', () => {
    setup(false);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/Polubienia: 2/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zaloguj się, by polubić' })).toBeInTheDocument();
  });
});
