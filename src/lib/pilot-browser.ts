// Browser-only helpers for the pilot: remembering where a visitor came
// from (flyer QR, WhatsApp, Instagram…) and the tickets booked on this phone.

const SOURCE_KEY = "jx.source";
const TICKETS_KEY = "jx.tickets";

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** Call on page load. Stores ?src= or ?utm_source= for 30 days. */
export function captureSource() {
  if (typeof window === "undefined") return;
  safe(() => {
    const p = new URLSearchParams(window.location.search);
    const src = (p.get("src") || p.get("utm_source") || "").trim().slice(0, 60);
    if (src) localStorage.setItem(SOURCE_KEY, JSON.stringify({ src, at: Date.now() }));
  }, undefined);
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
