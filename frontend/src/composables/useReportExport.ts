import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

import type { LocalTrip } from '@/services/db';
import { download as save } from '@/services/download';
import { useEntries } from '@/stores/entries';
import type { Report } from '@/stores/reports';
import { useToasts } from '@/stores/toasts';
import { useTracks } from '@/stores/tracks';
import { useTripFormat } from './useTripFormat';

/** At most this many photos go into the file, each at most 1200 px: it stays a few MB. */
const MAX_PHOTOS = 24;

/**
 * The open trip's story as one HTML file with everything inside (13.4): built on the device
 * from the report, the trip's tracks and placed entries, and its photos made small.
 */
export function useReportExport() {
  const { t, d, locale } = useI18n();
  const entries = useEntries();
  const tracks = useTracks();
  const toasts = useToasts();
  const { tripDates } = useTripFormat();
  const exporting = ref(false);

  async function download(report: Report, trip: LocalTrip) {
    exporting.value = true;
    try {
      const [{ reportHtml }, { photoDataUrl }] = await Promise.all([
        import('@/services/report/html'),
        import('@/services/report/photos'),
      ]);
      const shots = entries.entries
        .flatMap((entry) => entry.photos.map((photo) => ({ url: photo.url, alt: entry.title })))
        .slice(0, MAX_PHOTOS);
      const photos = (
        await Promise.all(
          shots.map(async ({ url, alt }) => {
            const small = await photoDataUrl(url);
            return small && { ...small, alt };
          }),
        )
      ).filter((photo) => photo !== null);
      const html = reportHtml({
        lang: locale.value === 'en' ? 'en' : 'pl',
        title: report.title,
        subtitle: `${trip.title} · ${tripDates(trip)}`,
        sections: report.sections,
        routeLabel: t('finished.route'),
        routes: tracks.tracks.map((track) => track.points),
        places: entries.entries.flatMap(({ lat, lng }) =>
          lat !== null && lng !== null ? [{ lat, lng }] : [],
        ),
        photos,
        footer: t('report.footer', { date: d(new Date(), 'day') }),
      });
      save(html, 'text/html', report.title, 'html');
    } catch {
      toasts.show(t('report.exportFailed'), { tone: 'error' });
    } finally {
      exporting.value = false;
    }
  }

  return { exporting, download };
}
