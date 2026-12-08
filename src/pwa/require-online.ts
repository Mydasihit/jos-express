import { toast } from "sonner";

export interface RequireOnlineOptions {
  /** Short label describing the action, e.g. "book a seat". */
  action?: string;
  /** Optional callback shown as the toast's primary action button. */
  retry?: () => void;
  /** Optional secondary action label + handler, e.g. "View saved tickets". */
  fallback?: { label: string; onClick: () => void };
}

/**
 * Guard for online-only user actions. Returns true when the browser is online.
 * When offline, shows a clear toast and returns false so the caller can bail
 * without triggering network requests that will fail.
 */
export function requireOnline(opts: RequireOnlineOptions = {}): boolean {
  if (typeof navigator === "undefined") return true;
  if (navigator.onLine) return true;

  const { action, retry, fallback } = opts;
  const description = action
    ? `Reconnect to the internet to ${action}. Anything you've already saved is still here.`
    : "Reconnect to the internet to continue. Anything you've already saved is still here.";

  toast.error("You're offline", {
    description,
    duration: 6000,
    action: retry
      ? {
          label: "Try again",
          onClick: () => {
            if (navigator.onLine) retry();
            else requireOnline(opts);
          },
        }
      : undefined,
    cancel: fallback
      ? { label: fallback.label, onClick: fallback.onClick }
      : undefined,
  });

  return false;
}