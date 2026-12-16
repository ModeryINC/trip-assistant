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
    nameMissing: 'Enter a name or nickname (not just spaces).',
    email: 'Email',
    password: 'Password',
    passwordHint: 'At least {min} characters.',
    showPassword: 'Show password',
    logout: 'Sign out',
    logoutFailed: 'Could not sign out: the server cannot be reached. Try again.',
    errors: {
      invalid_credentials: 'Wrong email or password.',
      email_taken: 'An account with this address already exists. Sign in instead.',
      too_many_attempts: 'Too many sign-in attempts. Try again in a few minutes.',
      validation: 'Check the form fields.',
      network: 'Cannot reach the server. Check your connection and try again.',
      timeout: 'The server is not answering. Try again in a moment.',
      http: 'Something went wrong on the server. Try again.',
    },
  },
  notFound: {
    title: 'Page not found',
    text: 'The address may have changed or contain a typo.',
    back: 'Back to trips',
  },
  privacy: {
    title: 'Privacy policy',
    draft: 'Draft: parts marked [PLACEHOLDER] are to be completed by the data controller.',
    controller: {
      title: 'Data controller',
      text: '[PLACEHOLDER: controller name, address and contact email for personal data]',
    },
    data: {
      title: 'What we store',
      text: 'Your email address, name or nickname and password (kept only as a one-way hash). Also the trips, entries, photos and GPS locations you add yourself. Location is saved only when you allow it in the browser.',
    },
    storage: {
      title: 'Cookies and browser storage',
      text: 'We use one essential cookie that keeps you signed in; there are no advertising or analytics cookies. Browser storage keeps your theme and language, the profile of the last person signed in (name and email, no password) so the app works without internet, and your trips, entries and photos until they are sent. Signing out removes the remembered profile.',
    },
    ai: {
      title: 'AI trip reports',
      text: 'When you ask for a trip report, its entries go through our server to an AI model that writes the text. [PLACEHOLDER: model provider, country of processing, whether the provider keeps the data]',
    },
    rights: {
      title: 'Your rights and retention',
      text: '[PLACEHOLDER: legal basis, how long data is kept, rights of access, correction, deletion and portability, right to complain to the supervisory authority]',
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
    connecting: 'Connecting to the server…',
    connectingHint: 'The server is waking up, this can take up to a minute. You can keep working.',
    serverDown: 'The server is not answering. Your changes wait on this device.',
    synced: 'Synced',
    pending: 'Waiting to upload',
    offline: 'Offline',
    now: 'Sync now',
    done: 'All changes sent',
    failed: 'Could not send the changes. We will try again on our own.',
    offlineHint:
      'Your changes are saved on this device. They will be sent when you are back online.',
    waiting: ', unsent changes: {count}',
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
