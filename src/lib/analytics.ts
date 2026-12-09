// Privacy-light analytics, chosen by one env var (policy B1):
//   VITE_ANALYTICS="plausible:josexpress.online"   → Plausible
//   VITE_ANALYTICS="ga4:G-XXXXXXXXXX"              → Google Analytics 4
//   unset                                          → nothing loads, track() is a no-op
//
// Funnel events: search, departure_view, seat_selected, booking_created,
// payment_confirmed. Each carries the visitor's stored source and UTM tags.

import { getUtm } from "@/lib/pilot-browser";

export type FunnelEvent =
  | "search"
  | "departure_view"
  | "seat_selected"
  | "booking_created"
  | "payment_confirmed";

type Props = Record<string, string | number | undefined>;

declare global {
  interface Window {
    plausible?: ((e: string, o?: { props?: Props }) => void) & { q?: unknown[] };
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

function config(): { kind: "plausible" | "ga4"; id: string } | null {
  const raw = (import.meta.env.VITE_ANALYTICS as string | undefined)?.trim();
  if (!raw) return null;
  const [kind, id] = raw.split(":");
  if ((kind === "plausible" || kind === "ga4") && id) return { kind, id };
  return null;
}

let started = false;

/** Load the analytics script once, after the page is interactive. */
export function startAnalytics() {
  if (started || typeof window === "undefined") return;
  started = true;
  const c = config();
  if (!c) return;
  const s = document.createElement("script");
  s.defer = true;
  if (c.kind === "plausible") {
    window.plausible =
      window.plausible ||
      Object.assign(
        (...a: unknown[]) => (window.plausible!.q = window.plausible!.q || []).push(a),
        {},
      );
    s.dataset.domain = c.id;
    s.src = "https://plausible.io/js/script.js";
  } else {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("config", c.id);
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(c.id)}`;
  }
  document.head.appendChild(s);
}

export function track(event: FunnelEvent, props: Props = {}) {
  if (typeof window === "undefined") return;
  const c = config();
  if (!c) return;
  const all = { ...getUtm(), ...props };
  try {
    if (c.kind === "plausible") window.plausible?.(event, { props: all });
    else window.gtag?.("event", event, all);
  } catch {
    /* analytics must never break booking */
  }
}

/** onClick helper for links: fire the event, let navigation continue. */
export function trackOnClick(event: FunnelEvent, props: Props = {}) {
  return () => track(event, props);
}
