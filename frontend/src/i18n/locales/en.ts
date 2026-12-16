import type pl from './pl';

export default {
  app: {
    name: 'Trip Assistant',
    tagline: 'Travel journal — coming soon.',
    skipToContent: 'Skip to content',
  },
  settings: {
    title: 'Settings',
    language: 'Language',
    theme: 'Theme',
  },
  theme: {
    system: 'System',
    systemNow: 'now: {current}',
    light: 'Light',
    dark: 'Dark',
  },
  language: {
    pl: 'Polski',
    en: 'English',
  },
  common: {
    close: 'Close',
    retry: 'Try again',
  },
  toasts: {
    region: 'Notifications',
    close: 'Dismiss notification',
  },
  sync: {
    synced: 'Synced',
    pending: 'Waiting to upload',
    offline: 'Offline',
  },
  tag: {
    remove: 'Remove tag {name}',
  },
  gallery: {
    label: 'Photos: {title}',
    track: 'Photos',
    slide: 'photo',
    position: '{n} of {total}',
    announce: 'Photo {n} of {total}',
    previous: 'Previous photo',
    next: 'Next photo',
  },
} satisfies typeof pl;
