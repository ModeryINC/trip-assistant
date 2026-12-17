import { onBeforeUnmount, watch, type Ref } from 'vue';

/**
 * Keeps the screen on while `active` (writing an entry with cold hands should not end in a
 * locked phone). Feature-detected: where the Screen Wake Lock API is missing, nothing
 * happens. The browser drops the lock when the page is hidden, so it is asked again on return.
 */
export function useWakeLock(active: Ref<boolean>) {
  let lock: WakeLockSentinel | null = null;
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  async function acquire() {
    if (!supported || lock || document.visibilityState !== 'visible') return;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => (lock = null));
    } catch {
      lock = null; // battery saver or a policy said no: the entry works anyway
    }
  }

  function release() {
    void lock?.release();
    lock = null;
  }

  const onVisible = () => active.value && void acquire();
  watch(active, (on) => (on ? void acquire() : release()), { immediate: true });
  if (supported) document.addEventListener('visibilitychange', onVisible);
  onBeforeUnmount(() => {
    release();
    if (supported) document.removeEventListener('visibilitychange', onVisible);
  });
}
