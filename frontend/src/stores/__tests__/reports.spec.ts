// @vitest-environment node -- see services/db tests
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/api/client';
import { useReports, type Quota, type Report } from '../reports';
import { useSync } from '../sync';

const story: Report = {
  title: 'Połoniny we mgle',
  sections: [
    { heading: 'Wołosate', body: 'Start o świcie.' },
    { heading: 'Tarnica', body: 'Wiatr na szczycie.' },
  ],
  status: 'draft',
  model: 'gemini',
  updated_at: '2026-07-06T10:00:00Z',
};
const quota: Quota = { tokens: 11, capacity: 12, next_token_in: 7200 };

function backend(saved: Report | null = null) {
  let server = saved;
  const api = {
    get: vi.fn<(path: string) => Promise<unknown>>(async (path) => {
      if (path === '/ai/quota') return quota;
      if (path.endsWith('/report')) {
        if (!server) throw new ApiError(404, 'not_found');
        return server;
      }
      return { status: 'ok' };
    }),
    put: vi.fn<(path: string, body: unknown) => Promise<unknown>>(async (_path, body) => {
      server = { ...story, ...(body as Partial<Report>), updated_at: '2026-07-06T12:00:00Z' };
      return server;
    }),
    post: vi.fn<(path: string, body: unknown) => Promise<unknown>>(async () => ({
      report: story,
      quota,
    })),
  };
  return api;
}

async function setup(api = backend()) {
  const sync = useSync();
  sync.use({
    api: { ...api, delete: vi.fn<(path: string) => Promise<unknown>>() },
    events: new EventTarget(),
    isOnline: () => true,
  });
  await sync.start('u1');
  const reports = useReports();
  reports.use(api as unknown as Parameters<typeof reports.use>[0]);
  return { reports, api };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  setActivePinia(createPinia());
});
afterEach(() => useSync().stop());

describe('reports', () => {
  it('opens a trip with no story yet, with the quota', async () => {
    const { reports } = await setup();
    await reports.open('b', 'srv-b');
    expect(reports.report).toBeNull();
    expect(reports.quota).toEqual(quota);
  });

  it('writes the story on the server and keeps it on the device', async () => {
    const { reports, api } = await setup();
    await reports.open('b', 'srv-b');
    await reports.generate('pl');
    expect(api.post).toHaveBeenCalledWith('/trips/srv-b/report', { language: 'pl' });
    expect(reports.report?.title).toBe('Połoniny we mgle');
    expect(reports.generating).toBeNull();

    await reports.generate('en', 1);
    expect(api.post).toHaveBeenLastCalledWith('/trips/srv-b/report', {
      language: 'en',
      section: 1,
    });
  });

  it('turns provider answers into problems the view can tell', async () => {
    const { reports, api } = await setup();
    await reports.open('b', 'srv-b');
    for (const [status, problem] of [
      [429, 'quota'],
      [503, 'unavailable'],
      [502, 'failed'],
      [0, 'offline'],
    ] as const) {
      api.post.mockRejectedValueOnce(new ApiError(status, 'x'));
      await expect(reports.generate('pl')).rejects.toBe(problem);
    }
    expect(reports.report).toBeNull();
  });

  it('keeps an edit the server did not get, and sends it on the next visit', async () => {
    const api = backend(story);
    const { reports } = await setup(api);
    await reports.open('b', 'srv-b');
    api.put.mockRejectedValueOnce(new ApiError(0, 'network'));
    await reports.edit({ title: 'Nowy tytuł' });
    await reports.save();
    expect(reports.unsaved).toBe(true);

    await reports.open('b', 'srv-b'); // back online: the draft on the device wins
    expect(api.put).toHaveBeenLastCalledWith('/trips/srv-b/report', {
      title: 'Nowy tytuł',
      sections: story.sections,
      status: 'draft',
    });
    expect(reports.report?.title).toBe('Nowy tytuł');
    expect(reports.unsaved).toBe(false);
  });

  it('shows the last copy on the device when the server cannot be reached', async () => {
    const api = backend(story);
    const { reports } = await setup(api);
    await reports.open('b', 'srv-b');
    api.get.mockRejectedValue(new ApiError(0, 'network'));
    await reports.open('b', 'srv-b');
    expect(reports.report?.title).toBe('Połoniny we mgle');
  });
});
