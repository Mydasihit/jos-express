// Browser-only helpers for the pilot: remembering where a visitor came
// from (flyer QR, WhatsApp, Instagram…) and the tickets booked on this phone.

const SOURCE_KEY = "jx.source";
const UTM_KEY = "jx.utm";
const UTM_FIELDS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;
const TICKETS_KEY = "jx.tickets";

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** Call on page load. Stores ?src= / ?utm_source= and all utm_* tags for 30 days. */
export function captureSource() {
  if (typeof window === "undefined") return;
  safe(() => {
    const p = new URLSearchParams(window.location.search);
    const src = (p.get("src") || p.get("utm_source") || "").trim().slice(0, 60);
    if (src) localStorage.setItem(SOURCE_KEY, JSON.stringify({ src, at: Date.now() }));
    const utm: Record<string, string> = {};
    for (const k of UTM_FIELDS) {
      const v = (p.get(k) || "").trim().slice(0, 80);
      if (v) utm[k] = v;
    }
    if (Object.keys(utm).length)
      localStorage.setItem(UTM_KEY, JSON.stringify({ utm, at: Date.now() }));
  }, undefined);
}

/** UTM tags from the visit that brought this person here (30 days). */
export function getUtm(): Record<string, string> {
  if (typeof window === "undefined") return {};
  return safe(() => {
    const raw = localStorage.getItem(UTM_KEY);
    if (!raw) return {};
    const v = JSON.parse(raw) as { utm: Record<string, string>; at: number };
    if (Date.now() - v.at > 30 * 24 * 3600 * 1000) return {};
    return v.utm;
  }, {});
}

export function getSource(): string | undefined {
  if (typeof window === "undefined") return undefined;
  return safe(() => {
    const raw = localStorage.getItem(SOURCE_KEY);
    if (!raw) return undefined;
    const v = JSON.parse(raw) as { src: string; at: number };
    if (Date.now() - v.at > 30 * 24 * 3600 * 1000) return undefined;
    return v.src;
  }, undefined);
}

export function rememberTicket(reference: string) {
  if (typeof window === "undefined") return;
  safe(() => {
    const list = getRememberedTickets().filter((r) => r !== reference);
    list.unshift(reference);
    localStorage.setItem(TICKETS_KEY, JSON.stringify(list.slice(0, 20)));
  }, undefined);
}

export function getRememberedTickets(): string[] {
  if (typeof window === "undefined") return [];
  return safe(() => JSON.parse(localStorage.getItem(TICKETS_KEY) || "[]") as string[], []);
}
