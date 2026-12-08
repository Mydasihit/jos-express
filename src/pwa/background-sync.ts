import { toast } from "sonner";

/**
 * Background Sync is supported in Chromium (Chrome, Edge, Android WebView,
 * Samsung Internet). Not Safari/iOS. Callers should feature-detect and fall
 * back to blocking the action when unsupported.
 */
export function isBackgroundSyncSupported(): boolean {
  if (typeof window === "undefined") return false;
  if (!("serviceWorker" in navigator)) return false;
  // SyncManager is on the ServiceWorkerRegistration prototype
  return "SyncManager" in window;
}

/**
 * True when the browser is offline AND we have a service worker controlling
 * the page (required for Workbox to intercept the request and queue it).
 */
export function canQueueWhileOffline(): boolean {
  if (typeof navigator === "undefined") return false;
  if (navigator.onLine) return false;
  return isBackgroundSyncSupported() && Boolean(navigator.serviceWorker?.controller);
}

/**
 * Show a user-facing "we've queued this" toast. Call this from a mutation's
 * onError when the network is offline — the underlying request has already
 * been captured by the Workbox BackgroundSyncPlugin in the service worker
 * and will replay automatically when the network returns.
 */
export function notifyQueuedForSync(actionLabel: string): void {
  toast.info("Saved for later", {
    description: `You're offline. We'll send your ${actionLabel} automatically as soon as the connection returns.`,
    duration: 6000,
  });
}

/**
 * True when the given error looks like a network failure (not an app error).
 * Used to decide whether to show the "queued for sync" toast.
 */
export function isOfflineError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (!err) return false;
  const msg = err instanceof Error ? err.message : String(err);
  return /failed to fetch|networkerror|load failed|network request failed/i.test(msg);
}
