import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
  { path: '/settings', name: 'settings', component: () => import('@/views/SettingsView.vue') },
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
