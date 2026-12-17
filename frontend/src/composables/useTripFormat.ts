import { useI18n } from 'vue-i18n';

import type { LocalTrip, Weather } from '@/services/db';
import { useUnits } from './useUnits';

/** A calendar date (YYYY-MM-DD) as a local Date at midnight. */
const calendarDay = (value: string) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y!, m! - 1, d);
};

/** WMO weather codes (Open-Meteo `weather_code`) grouped into a few words. */
const WEATHER: [number[], string][] = [
  [[0], 'clear'],
  [[1, 2], 'partly'],
  [[3], 'overcast'],
  [[45, 48], 'fog'],
  [[51, 53, 55, 56, 57], 'drizzle'],
  [[61, 63, 65, 66, 67, 80, 81, 82], 'rain'],
  [[71, 73, 75, 77, 85, 86], 'snow'],
  [[95, 96, 99], 'storm'],
];

/** Dates, times and weather of trips and entries, in the app's language and units. */
export function useTripFormat() {
  const { t, locale } = useI18n();
  const units = useUnits();
  const long = () =>
    new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long', year: 'numeric' });

  return {
    /** “1–5 lipca 2026”, “od 1 lipca 2026” or “Bez dat”. */
    tripDates(trip: Pick<LocalTrip, 'start_date' | 'end_date'>) {
      if (!trip.start_date) return t('trips.noDates');
      const format = long();
      if (!trip.end_date) {
        return t('trips.since', { date: format.format(calendarDay(trip.start_date)) });
      }
      return format.formatRange(calendarDay(trip.start_date), calendarDay(trip.end_date));
    },
    /** A day heading: “czwartek, 2 lipca 2026”. */
    dayName: (date: Date) =>
      new Intl.DateTimeFormat(locale.value, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date),
    time: (iso: string) =>
      new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit' }).format(
        new Date(iso),
      ),
    dateTime: (iso: string) =>
      new Intl.DateTimeFormat(locale.value, { dateStyle: 'long', timeStyle: 'short' }).format(
        new Date(iso),
      ),
    /** “14 °C, częściowe zachmurzenie, wiatr 12 km/h”; empty without data. */
    weather(weather: Weather | null | undefined) {
      if (!weather) return '';
      const parts: string[] = [];
      if (weather.temperature_c !== undefined) {
        parts.push(units.temperature(weather.temperature_c));
      }
      const kind = WEATHER.find(([codes]) => codes.includes(weather.weather_code ?? -1))?.[1];
      if (kind) parts.push(t(`weather.kind.${kind}`));
      if (weather.wind_kmh !== undefined) {
        parts.push(t('weather.wind', { value: units.speed(weather.wind_kmh) }));
      }
      return parts.join(', ');
    },
  };
}
