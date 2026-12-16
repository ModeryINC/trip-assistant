import { watch } from 'vue';
import type { Router } from 'vue-router';

import type { Session } from '@/stores/session';

const HOME = '/trips';

/**
 * Pages are private unless their route says `meta.public`.
 * - A guest goes to /login?redirect=<where they were going>.
 * - `meta.guestOnly` pages (login, register) send a signed-in user on.
 * - When the session starts or ends, the current page is checked again.
 */
export function installAuthGuard(router: Router, session: Session) {
  router.beforeEach(async (to) => {
    await session.ready();
    if (!session.user && !to.meta.public) {
      return { name: 'login', query: { redirect: to.fullPath } };
    }
    if (session.user && to.meta.guestOnly) {
      const redirect = to.query.redirect;
      return typeof redirect === 'string' && redirect.startsWith('/') ? redirect : HOME;
    }
  });

  watch(
    () => session.user,
    () => {
      const current = router.currentRoute.value;
      // force: the same address again, so the guard above runs on it
      if (current.matched.length) {
        void router.replace({
          path: current.path,
          query: current.query,
          hash: current.hash,
          force: true,
        });
      }
    },
  );
}
