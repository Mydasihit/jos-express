// Guarded service-worker registrar. Registers ONLY on the published app,
// never in Lovable preview/dev/iframe contexts. Also supports ?sw=off as a
// kill-switch that unregisters any existing /sw.js registration.

const SW_PATH = "/sw.js";

function isRefusedContext(): { refused: boolean; reason?: string } {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { refused: true, reason: "no-window" };
  }
  if (!("serviceWorker" in navigator)) return { refused: true, reason: "no-sw-api" };
  if (!import.meta.env.PROD) return { refused: true, reason: "not-prod" };

  try {
    if (window.self !== window.top) return { refused: true, reason: "iframe" };
  } catch {
    return { refused: true, reason: "iframe-cross-origin" };
  }

  const host = window.location.hostname;
  if (host.startsWith("id-preview--") || host.startsWith("preview--")) {
    return { refused: true, reason: "lovable-preview-host" };
  }
  const previewHostSuffixes = [
    "lovableproject.com",
    "lovableproject-dev.com",
    "beta.lovable.dev",
  ];
  if (previewHostSuffixes.some((s) => host === s || host.endsWith("." + s))) {
    return { refused: true, reason: "lovable-preview-suffix" };
  }

  if (new URL(window.location.href).searchParams.get("sw") === "off") {
    return { refused: true, reason: "sw-off-flag" };
  }

  return { refused: false };
}

async function unregisterMatching(): Promise<void> {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      regs
        .filter((r) => {
          const url = r.active?.scriptURL || r.installing?.scriptURL || r.waiting?.scriptURL || "";
          return url.endsWith(SW_PATH);
        })
        .map((r) => r.unregister()),
    );
  } catch {
    /* ignore */
  }
}

export type SwUpdateHandler = (waiting: ServiceWorker) => void;

export async function registerServiceWorker(onUpdate?: SwUpdateHandler): Promise<void> {
  const guard = isRefusedContext();
  if (guard.refused) {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      await unregisterMatching();
    }
    return;
  }

  try {
    const reg = await navigator.serviceWorker.register(SW_PATH, { scope: "/" });

    // Notify when a new worker is waiting
    if (reg.waiting && onUpdate) onUpdate(reg.waiting);

    reg.addEventListener("updatefound", () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller && onUpdate) {
          onUpdate(installing);
        }
      });
    });

    // Reload once the new SW takes control
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    });
  } catch (err) {
    // Never let SW errors break the app
    console.warn("[pwa] service worker registration failed", err);
  }
}

export function activateWaitingWorker(waiting: ServiceWorker): void {
  try {
    waiting.postMessage({ type: "SKIP_WAITING" });
  } catch {
    /* ignore */
  }
}