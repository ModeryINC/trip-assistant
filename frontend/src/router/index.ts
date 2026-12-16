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
  settings: () => import('@/views/SettingsView.vue'),
};

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/trips' },
  ...DESTINATIONS.map(({ name, to, labelKey }) => ({
    name,
    path: to,
    component: views[name] ?? comingSoon,
    meta: { titleKey: labelKey },
  })),
];

// Component gallery: in development, and in the e2e build (VITE_DEV_COMPONENTS=true) only.
if (import.meta.env.DEV || import.meta.env.VITE_DEV_COMPONENTS === 'true') {
  routes.push({
    path: '/dev/components',
    name: 'dev-components',
    component: () => import('@/views/DevComponentsView.vue'),
  });
}

const router = createRouter({ history: createWebHistory(import.meta.env.BASE_URL), routes });

export default router;
