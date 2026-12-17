import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';

import { ApiError, type ApiClient } from '@/api/client';
import { useSync } from './sync';

export interface Section {
  heading: string;
  body: string;
}

export interface Story {
  title: string;
  sections: Section[];
}

export interface Report extends Story {
  status: 'draft' | 'final';
  model: string | null;
  updated_at: string;
}

export interface Quota {
  tokens: number;
  capacity: number;
  /** Seconds until one more report; null when the bucket is full. */
  next_token_in: number | null;
}

/** Why generating did not work: shown to the user, nothing else changes. */
export type ReportProblem = 'quota' | 'unavailable' | 'failed' | 'offline';

/** The draft kept on the device until the server has it (Zeigarnik: never lose an edit). */
interface StoredReport {
  report: Report;
  /** Edited here and not yet saved on the server. */
  unsaved: boolean;
}

type ReportsApi = Pick<ApiClient, 'get' | 'put' | 'post'>;

const draftKey = (tripClientId: string) => `report:${tripClientId}`;

function problemOf(error: unknown): ReportProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.status === 429) return 'quota';
  if (error.status === 503) return 'unavailable';
  if (error.status === 0) return 'offline';
  return 'failed';
}

/**
 * The AI report of the trip on screen: written by the server (Gemini), edited here, kept on
 * the device as a draft and saved to the server, which shows it in the shared trip once final.
 */
export const useReports = defineStore('reports', () => {
  const sync = useSync();
  const api = shallowRef<ReportsApi | null>(null);
  const client = () => {
    if (!api.value) throw new Error('useReports: call use(api) first');
    return api.value;
  };

  const report = ref<Report | null>(null);
  const quota = ref<Quota | null>(null);
  /** Edits not on the server yet (offline, or the save failed): kept on the device. */
  const unsaved = ref(false);
  const loading = ref(false);
  const generating = ref<'all' | number | null>(null);
  let trip: { clientId: string; serverId: string } | null = null;

  async function keep() {
    if (!trip || !report.value) return;
    const data: StoredReport = { report: report.value, unsaved: unsaved.value };
    await sync.db?.put('drafts', {
      key: draftKey(trip.clientId),
      data: JSON.parse(JSON.stringify(data)) as StoredReport,
      updated_at: new Date().toISOString(),
    });
  }

  async function refreshQuota() {
    quota.value = await client()
      .get<Quota>('/ai/quota')
      .catch(() => quota.value);
  }

  /** Saves the edits on the server; on failure they stay on the device, marked unsaved. */
  async function save() {
    if (!trip || !report.value) return;
    const { title, sections, status } = report.value;
    try {
      const saved = await client().put<Report>(`/trips/${trip.serverId}/report`, {
        title,
        sections,
        status,
      });
      report.value = { ...report.value, updated_at: saved.updated_at, model: saved.model };
      unsaved.value = false;
    } catch {
      unsaved.value = true;
    }
    await keep();
  }

  return {
    report,
    quota,
    unsaved,
    loading,
    generating,
    use: (given: ReportsApi) => void (api.value = given),

    /** The trip's report: an unsaved draft on this device wins and is sent again. */
    async open(clientId: string, serverId: string) {
      trip = { clientId, serverId };
      loading.value = true;
      report.value = null;
      unsaved.value = false;
      try {
        const stored = (await sync.db?.get('drafts', draftKey(clientId)))?.data as
          StoredReport | undefined;
        if (stored?.unsaved) {
          report.value = stored.report;
          unsaved.value = true;
          await save();
        } else {
          report.value = await client()
            .get<Report>(`/trips/${serverId}/report`)
            .catch((error: unknown) => {
              if (error instanceof ApiError && error.status === 404) return null;
              return stored?.report ?? null; // offline: the last copy on this device
            });
          await keep();
        }
        await refreshQuota();
      } finally {
        loading.value = false;
      }
    },

    /** Writes the whole report, or one section of it, anew. Throws a ReportProblem. */
    async generate(language: 'pl' | 'en', section?: number) {
      if (!trip) return;
      generating.value = section ?? 'all';
      try {
        const made = await client().post<{ report: Report; quota: Quota }>(
          `/trips/${trip.serverId}/report`,
          section === undefined ? { language } : { language, section },
        );
        report.value = made.report;
        quota.value = made.quota;
        unsaved.value = false;
        await keep();
      } catch (error) {
        await refreshQuota();
        throw problemOf(error);
      } finally {
        generating.value = null;
      }
    },

    /** An edit: kept on the device at once; the caller decides when to save. */
    async edit(changes: Partial<Pick<Report, 'title' | 'sections' | 'status'>>) {
      if (!report.value) return;
      report.value = { ...report.value, ...changes };
      unsaved.value = true;
      await keep();
    },
    save,
  };
});
