import type pl from './pl';

export default {
  app: {
    name: 'Trip Assistant',
    skipToContent: 'Skip to content',
  },
  nav: {
    label: 'Main navigation',
    trips: 'Trips',
    map: 'Map',
    newEntry: 'New entry',
    explore: 'Explore',
    more: 'More',
    profile: 'Profile',
    analytics: 'Analytics',
    diagnostics: 'Diagnostics',
    settings: 'Settings',
    privacy: 'Privacy policy',
  },
  soon: {
    text: 'This part of the app is under construction.',
    newEntry: 'Adding entries is coming soon.',
  },
  auth: {
    loginTitle: 'Sign in',
    registerTitle: 'Create account',
    noAccount: 'No account yet?',
    haveAccount: 'Already have an account?',
    name: 'Name or nickname',
    email: 'Email',
    password: 'Password',
    passwordHint: 'At least {min} characters.',
    showPassword: 'Show password',
    logout: 'Sign out',
    errors: {
      invalid_credentials: 'Wrong email or password.',
      email_taken: 'An account with this address already exists. Sign in instead.',
      too_many_attempts: 'Too many sign-in attempts. Try again in a few minutes.',
      validation: 'Check the form fields.',
      network: 'Cannot reach the server. Check your connection and try again.',
      http: 'Something went wrong on the server. Try again.',
    },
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
