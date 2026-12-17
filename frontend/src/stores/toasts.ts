import { defineStore } from 'pinia';
import { ref } from 'vue';

export type ToastTone = 'info' | 'success' | 'error';

export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
  /** ms until it hides itself; null = stays until closed (errors). */
  duration: number | null;
  /** One optional button beside the message; the toast closes when it is used. */
  action?: ToastAction;
}

export interface ToastAction {
  label: string;
  run: () => void;
}

const DEFAULT_DURATION = 6000;

/**
 * Short, non-critical status messages ("Zapisano wpis"). Anything the user must act on
 * belongs inline or in a dialog; whatever a toast says must also be visible elsewhere.
 * An action is for an optional shortcut only ("Odśwież" for a new version).
 */
export const useToasts = defineStore('toasts', () => {
  const toasts = ref<Toast[]>([]);
  let nextId = 1;

  function show(
    message: string,
    {
      tone = 'info',
      duration,
      action,
    }: { tone?: ToastTone; duration?: number | null; action?: ToastAction } = {},
  ): number {
    const id = nextId++;
    const lifetime =
      duration === undefined ? (tone === 'error' ? null : DEFAULT_DURATION) : duration;
    toasts.value.push({ id, message, tone, duration: lifetime, action });
    return id;
  }

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((toast) => toast.id !== id);
  }

  return { toasts, show, dismiss };
});
