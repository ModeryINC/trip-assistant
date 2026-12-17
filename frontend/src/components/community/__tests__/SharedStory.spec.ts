import { render, screen, within } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '@/test/axe';
import SharedStory from '../SharedStory.vue';

describe('SharedStory', () => {
  it('shows the story under its title, a paragraph per blank line', async () => {
    const { container } = render(SharedStory, {
      props: {
        story: {
          title: 'Połoniny we mgle',
          sections: [{ heading: 'Tarnica', body: 'Mgła.\n\nPotem słońce.\nI wiatr.' }],
        },
      },
    });
    const story = screen.getByRole('article', { name: 'Relacja z wyprawy' });
    expect(within(story).getByRole('heading', { level: 2 })).toHaveTextContent('Połoniny we mgle');
    expect(within(story).getByRole('heading', { level: 3 })).toHaveTextContent('Tarnica');
    expect([...story.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
      'Mgła.',
      'Potem słońce.\nI wiatr.',
    ]);
    await expectNoAxeViolations(container);
  });
});
