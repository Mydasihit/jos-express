// Visitor analytics. Each tool is switched on by its own public env var:
//   VITE_GA4_ID="G-XXXXXXXXXX"      → Google Analytics 4 (Realtime report, funnel events)
//   VITE_CLARITY_ID="abcd1234ef"    → Microsoft Clarity (session recordings, heatmaps)
// Older single setting, still read when VITE_GA4_ID is unset:
//   VITE_ANALYTICS="plausible:josexpress.online" | "ga4:G-XXXXXXXXXX"
// With nothing set, no script loads and track() does nothing.
//
// Only the public booking site is measured. Staff, driver, park, admin and
// account pages never load either script, so staff screens and passenger
// lists are never recorded.
//
// Booking steps (the funnel): booking_opened (seat page), booking_created
// (seat held), payment_started (Pay pressed), payment_confirmed (paid).
// Also: search, departure_view, seat_selected. Each carries the visitor's
// stored UTM tags. Analytics must never break booking: every call is guarded.

import { getUtm } from "@/lib/pilot-browser";

export type FunnelEvent =
  | "search"
  | "departure_view"
  | "booking_opened"
  | "seat_selected"
  | "booking_created"
  | "payment_started"
  | "payment_confirmed";

type Props = Record<string, string | number | undefined>;

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };

declare global {
  interface Window {
    plausible?: ((e: string, o?: { props?: Props }) => void) & { q?: unknown[] };
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
    clarity?: ClarityFn;
  }
}

type Config = { ga4?: string; clarity?: string; plausible?: string };

const GA4_RE = /^G-[A-Z0-9]{4,20}$/;
const CLARITY_RE = /^[a-z0-9]{6,20}$/i;

export function analyticsConfig(): Config {
  // Read each name literally so Vite inlines the values at build time.
  const ga4 = ((import.meta.env.VITE_GA4_ID as string | undefined) ?? "").trim();
  const clarity = ((import.meta.env.VITE_CLARITY_ID as string | undefined) ?? "").trim();
  const legacy = ((import.meta.env.VITE_ANALYTICS as string | undefined) ?? "").trim();
  const c: Config = {};
  if (GA4_RE.test(ga4)) c.ga4 = ga4;
  if (CLARITY_RE.test(clarity)) c.clarity = clarity;
  if (!c.ga4 && legacy) {
    const [kind, id] = legacy.split(":");
    if (kind === "ga4" && id && GA4_RE.test(id)) c.ga4 = id;
    if (kind === "plausible" && id) c.plausible = id;
  }
  return c;
}

// Private areas: never measured. Matched on whole path segments, so "/park"
// is private but the public "/parks/…" pages are not.
const PRIVATE_PREFIXES = [
  "/admin",
  "/driver",
  "/park",
  "/staff",
  "/waybill",
  "/auth",
  "/reset-password",
  "/profile",
  "/notifications",
];

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

function here(): string {
  return typeof window === "undefined" ? "/" : window.location.pathname;
}

let started = false;

function addScript(src: string, extra?: (s: HTMLScriptElement) => void) {
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  extra?.(s);
  document.head.appendChild(s);
}

/**
 * Load the analytics scripts once, on the first public page. Safe to call
 * any number of times: it does nothing on private pages or after it ran.
 * Returns true once the scripts are set up.
 */
export function startAnalytics(pathname: string = here()): boolean {
  if (started) return true;
  if (typeof window === "undefined" || isPrivatePath(pathname)) return false;
  const c = analyticsConfig();
  if (!c.ga4 && !c.clarity && !c.plausible) return false;
  started = true;
  try {
    if (c.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(arguments);
      };
      window.gtag("js", new Date());
      // Page views are sent by trackPageView on every route change (single-page app).
      window.gtag("config", c.ga4, { send_page_view: false });
      addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(c.ga4)}`);
    }
    if (c.clarity) {
      window.clarity =
        window.clarity ||
        (function clarity(...a: unknown[]) {
          (window.clarity!.q = window.clarity!.q || []).push(a);
        } as ClarityFn);
      addScript(`https://www.clarity.ms/tag/${encodeURIComponent(c.clarity)}`);
    }
    if (c.plausible) {
      window.plausible =
        window.plausible ||
        Object.assign(
          (...a: unknown[]) => (window.plausible!.q = window.plausible!.q || []).push(a),
          {},
        );
      addScript("https://plausible.io/js/script.js", (s) => {
        s.defer = true;
        s.dataset.domain = c.plausible;
      });
    }
  } catch {
    /* analytics must never break booking */
  }
  return true;
}

let lastPage = "";

/** Send a GA4 page view for the current public page (Clarity follows pages itself). */
export function trackPageView(pathname: string = here()) {
  if (isPrivatePath(pathname) || !startAnalytics(pathname)) return;
  if (pathname === lastPage) return;
  lastPage = pathname;
  const c = analyticsConfig();
  if (!c.ga4) return;
  try {
    window.gtag?.("event", "page_view", {
      page_path: pathname,
      page_location: window.location.origin + pathname,
      page_title: document.title,
    });
  } catch {
    /* ignore */
  }
}

export function track(event: FunnelEvent, props: Props = {}) {
  if (typeof window === "undefined") return;
  const path = here();
  if (isPrivatePath(path) || !startAnalytics(path)) return;
  const c = analyticsConfig();
  const all = { ...getUtm(), ...props };
  try {
    if (c.ga4) window.gtag?.("event", event, all);
    // Clarity: tag the recording so it can be filtered by booking step.
    if (c.clarity) window.clarity?.("event", event);
    if (c.plausible) window.plausible?.(event, { props: all });
  } catch {
    /* analytics must never break booking */
  }
}

/** onClick helper for links: fire the event, let navigation continue. */
export function trackOnClick(event: FunnelEvent, props: Props = {}) {
  return () => track(event, props);
}
