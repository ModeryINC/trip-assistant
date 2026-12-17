import { useI18n } from 'vue-i18n';

import { usePreferences } from '@/stores/preferences';

const MILE_M = 1609.344;
const FOOT_M = 0.3048;

/**
 * Distances, heights, temperatures and wind speeds in the units chosen in Settings (14.3).
 * Everything is stored metric; only what is shown changes.
 */
export function useUnits() {
  const { locale } = useI18n();
  const prefs = usePreferences();
  const imperial = () => prefs.units === 'imperial';
  const unit = (value: number, name: string, digits = 0) =>
    new Intl.NumberFormat(locale.value, {
      style: 'unit',
      unit: name,
      unitDisplay: 'short',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  const number = (value: number) => new Intl.NumberFormat(locale.value).format(Math.round(value));

  /** A distance in km or miles, as a number (for charts and tables). */
  const distanceValue = (metres: number) => metres / (imperial() ? MILE_M : 1000);
  /** A height in m or ft, as a number. */
  const heightValue = (metres: number) => metres / (imperial() ? FOOT_M : 1);

  return {
    distanceValue,
    heightValue,
    /** "km" or "mi": a column or axis label. */
    distanceUnit: () => unit(0, imperial() ? 'mile' : 'kilometer').replace(/[\d\s.,]/g, ''),
    heightUnit: () => (imperial() ? 'ft' : 'm'),
    /** "12,3 km" / "7.7 mi" */
    distance: (metres: number, digits = 1) =>
      unit(distanceValue(metres), imperial() ? 'mile' : 'kilometer', digits),
    /** "720 m" / "2,362 ft" */
    height: (metres: number) =>
      unit(Math.round(heightValue(metres)), imperial() ? 'foot' : 'meter'),
    /** "14 °C" / "57 °F" */
    temperature: (celsius: number) =>
      `${number(imperial() ? (celsius * 9) / 5 + 32 : celsius)} ${imperial() ? '°F' : '°C'}`,
    /** "12 km/h" / "7 mph" */
    speed: (kmh: number) =>
      `${number(imperial() ? (kmh * 1000) / MILE_M : kmh)} ${imperial() ? 'mph' : 'km/h'}`,
  };
}
