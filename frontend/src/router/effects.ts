import { nextTick } from 'vue';
import { START_LOCATION, type RouteLocationNormalized, type Router } from 'vue-router';

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void> };
};

const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The new view's heading takes focus, so screen readers announce it and Tab starts there. */
function focusHeading() {
  const heading = document.querySelector<HTMLElement>('#main h1');
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

/**
 * What every navigation does besides swapping the view (modern-web-guidance
 * `same-document-transitions`):
 * - the swap runs inside a view transition where supported and motion is welcome,
 * - focus moves to the new <h1> afterwards (not on first load),
 * - the document title follows the view.
 */
export function installNavigationEffects(router: Router, translate: (key: string) => string) {
  let finishSwap: (() => void) | null = null;
  let transition: Promise<void> | null = null;

  router.beforeResolve((_to, from) => {
    const doc = document as ViewTransitionDocument;
    if (from === START_LOCATION || !doc.startViewTransition || reducedMotion()) return;
    // Let the navigation go on inside the transition's update callback, which ends once
    // the new view has rendered (afterEach below).
    return new Promise<void>((resolve) => {
      const swapped = new Promise<void>((done) => (finishSwap = done));
      transition = doc.startViewTransition!(() => {
        resolve();
        return swapped;
      }).finished.catch(() => {}); // a skipped transition still navigated
    });
  });

  const setTitle = (route: RouteLocationNormalized) => {
    document.title = route.meta.titleKey
      ? `${translate(route.meta.titleKey)} · Trip Assistant`
      : 'Trip Assistant';
  };

  router.afterEach(async (to, from, failure) => {
    if (!failure) setTitle(to);
    await nextTick(); // the new view is in the DOM
    finishSwap?.();
    finishSwap = null;
    if (failure || from === START_LOCATION) return;
    if (transition) await transition;
    transition = null;
    focusHeading();
  });

  /** Re-title the current view, e.g. after a language switch. */
  return { refreshTitle: () => setTitle(router.currentRoute.value) };
}
