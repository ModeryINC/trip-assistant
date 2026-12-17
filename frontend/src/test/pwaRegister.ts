import { ref } from 'vue';

/** Stand-in for virtual:pwa-register/vue in unit tests: no service worker, nothing waiting. */
export const useRegisterSW = () => ({
  needRefresh: ref(false),
  offlineReady: ref(false),
  updateServiceWorker: async () => {},
});
