/**
 * What Diagnostics (14.2) reads from the browser: permissions, storage and this build. Each
 * answer says "unsupported" rather than failing where a browser lacks the API (Safari and
 * Firefox do not know every permission name).
 */

export const BUILD = { version: __APP_VERSION__, commit: __APP_COMMIT__, built: __APP_BUILT__ };

/** The permissions the app asks for: position for entries, notifications are not used. */
export const PERMISSIONS = ['geolocation', 'camera', 'persistent-storage'] as const;
export type PermissionName = (typeof PERMISSIONS)[number];
export type PermissionAnswer = PermissionState | 'unsupported';

export async function permissions(): Promise<Record<PermissionName, PermissionAnswer>> {
  const ask = async (name: PermissionName): Promise<PermissionAnswer> => {
    try {
      const status = await navigator.permissions.query({ name } as PermissionDescriptor);
      return status.state;
    } catch {
      return 'unsupported';
    }
  };
  const answers = await Promise.all(PERMISSIONS.map(ask));
  return Object.fromEntries(PERMISSIONS.map((name, i) => [name, answers[i]!])) as Record<
    PermissionName,
    PermissionAnswer
  >;
}

export interface StorageInfo {
  /** Bytes used and available to this site; null where the browser does not say. */
  usage: number | null;
  quota: number | null;
  /** Kept even when the device runs short of space (navigator.storage.persist()). */
  persisted: boolean | null;
}

export async function storage(): Promise<StorageInfo> {
  const manager = navigator.storage;
  const [estimate, persisted] = await Promise.all([
    manager?.estimate?.().catch(() => null) ?? null,
    manager?.persisted?.().catch(() => null) ?? null,
  ]);
  return { usage: estimate?.usage ?? null, quota: estimate?.quota ?? null, persisted };
}

/** Asks to keep the data; the browser decides (Chrome by engagement, Firefox asks). */
export const persist = () => navigator.storage?.persist?.().catch(() => false) ?? false;

/** 1 234 567 bytes → { value: 1.2, unit: 'megabyte' }, for Intl unit formatting. */
export function bytes(count: number) {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const;
  let value = count;
  let i = 0;
  while (value >= 1000 && i < units.length - 1) {
    value /= 1000;
    i += 1;
  }
  return { value, unit: units[i]! };
}
