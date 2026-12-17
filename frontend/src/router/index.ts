import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';

import { DESTINATIONS } from '@/navigation';

declare module 'vue-router' {
  interface RouteMeta {
    /** Message key of the view title (placeholder views, document title). */
    titleKey?: string;
    /** “+ Entry” in the bottom bar takes the copper accent: adding an entry is the main action. */
    entryAccent?: boolean;
    /** Open without signing in (all other pages need a session). */
    public?: boolean;
    /** Only for guests: login, register. */
    guestOnly?: boolean;
  }
}

const comingSoon = () => import('@/views/ComingSoonView.vue');
const views: Record<string, RouteRecordRaw['component']> = {
  trips: () => import('@/views/TripsView.vue'),
  map: () => import('@/views/MapView.vue'),
  explore: () => import('@/views/ExploreView.vue'),
  profile: () => import('@/views/ProfileView.vue'),
  analytics: () => import('@/views/AnalyticsView.vue'),
  diagnostics: () => import('@/views/DiagnosticsView.vue'),
  settings: () => import('@/views/SettingsView.vue'),
  privacy: () => import('@/views/PrivacyView.vue'),
};

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/trips' },
  ...DESTINATIONS.map(({ name, to, labelKey, public: open }) => ({
    name,
    path: to,
    component: views[name] ?? comingSoon,
    meta: { titleKey: labelKey, public: open },
  })),
  {
    name: 'trip-new',
    path: '/trips/new',
    component: () => import('@/views/TripFormView.vue'),
    meta: { titleKey: 'trips.newTitle' },
  },
  {
    name: 'trip-edit',
    path: '/trips/:id/edit',
    component: () => import('@/views/TripFormView.vue'),
    props: true,
    meta: { titleKey: 'trips.editTitle' },
  },
  {
    name: 'trip',
    path: '/trips/:id',
    component: () => import('@/views/TripView.vue'),
    props: true,
    meta: { entryAccent: true },
  },
  {
    name: 'trip-finished',
    path: '/trips/:id/finished',
    component: () => import('@/views/TripFinishedView.vue'),
    props: true,
    meta: { titleKey: 'finished.title' },
  },
  {
    name: 'trip-report',
    path: '/trips/:id/report',
    component: () => import('@/views/ReportView.vue'),
    props: true,
    meta: { titleKey: 'report.title' },
  },
  {
    name: 'entry',
    path: '/trips/:id/entries/:entryId',
    component: () => import('@/views/EntryView.vue'),
    props: true,
  },
  {
    name: 'shared',
    path: '/t/:token',
    component: () => import('@/views/SharedTripView.vue'),
    props: true,
    meta: { public: true },
  },
  {
    name: 'user',
    path: '/u/:id',
    component: () => import('@/views/UserView.vue'),
    props: true,
    meta: { public: true },
  },
  ...(['login', 'register'] as const).map((mode) => ({
    name: mode,
    path: `/${mode}`,
    component: () => import('@/views/AuthView.vue'),
    props: { mode },
    meta: { titleKey: `auth.${mode}Title`, public: true, guestOnly: true },
  })),
];

// Component gallery: in development, and in the e2e build (VITE_DEV_COMPONENTS=true) only.
if (import.meta.env.DEV || import.meta.env.VITE_DEV_COMPONENTS === 'true') {
  routes.push({
    path: '/dev/components',
    name: 'dev-components',
    component: () => import('@/views/DevComponentsView.vue'),
    meta: { public: true },
  });
}

// Last: anything else is a 404 page, open to guests too.
routes.push({
  path: '/:pathMatch(.*)*',
  name: 'not-found',
  component: () => import('@/views/NotFoundView.vue'),
  meta: { titleKey: 'notFound.title', public: true },
});

const router = createRouter({ history: createWebHistory(import.meta.env.BASE_URL), routes });

export default router;
