import { clockLabel, RULES } from "@/lib/pilot.config";
// Pure types and helpers for the public SEO pages. No database access here,
// so everything can be unit-tested with fixture data (tests/seo).

import { SITE_NAME, routeSlug } from "@/lib/seo";

export const STALE_FARE_DAYS = 45;

export type SiteSettings = {
  legalName: string;
  phoneDisplay: string;
  whatsapp: string;
  email: string | null;
  address: string | null;
  sameAs: string[];
  googleReviewUrl: string | null;
  dropoffPoints: { name: string; city: string; details?: string; onward?: string }[];
  updatedAt: string;
};

export type ParkInfo = {
  id: string;
  name: string;
  slug: string;
  address: string;
  lat: number | null;
  lng: number | null;
  directions: string | null;
  whatToBring: string | null;
  openingHours: string | null;
  photos: string[];
  updatedAt: string;
};

export type Departure = {
  id: string;
  departAt: string;
  cutoffAt: string;
  fare: number;
  capacity: number;
  seatsLeft: number;
  closed: boolean;
};

export type MarketFare = {
  id: string;
  operatorName: string;
  vehicle: string;
  seats: number | null;
  price: number;
  priceMax: number | null;
  departureTimes: string | null;
  bookingMethod: string | null;
  pickupPoint: string | null;
  sourceUrl: string | null;
  checkedAt: string; // YYYY-MM-DD
};

export type Faq = { question: string; answer: string };

export type Testimonial = { firstName: string; quote: string; travelMonth: string };

export type RouteInfo = {
  id: string;
  origin: string;
  destination: string;
  slug: string;
  fare: number;
  distanceKm: number | null;
  durationHrs: number | null;
};

/** Everything a route page (and its fare / times / compare pages) shows. */
export type RouteContent = {
  route: RouteInfo;
  park: ParkInfo | null;
  /** Next bookable departures, soonest first. */
  departures: Departure[];
  /** Usual departure time, e.g. "9:00am", from upcoming trips. */
  departureLabel: string | null;
  /** Booking cut-off, e.g. "8pm", from upcoming trips. */
  cutoffLabel: string;
  dropoff: string | null;
  marketFares: MarketFare[];
  faqs: Faq[];
  testimonials: Testimonial[];
  settings: SiteSettings;
  holdMinutes: number;
  /** Latest edit to this page's editable content (not live seat counts). */
  lastModified: string;
};

export type SiteIndex = {
  routes: (RouteInfo & {
    hasDepartures: boolean;
    hasMarketFares: boolean;
    hasFiveSeaterFares: boolean;
    lastModified: string;
  })[];
  parks: ParkInfo[];
  settings: SiteSettings;
  generalFaqsUpdatedAt: string | null;
};

// ---------------------------------------------------------------- formatting

export function naira(n: number) {
  return `₦${n.toLocaleString("en-NG")}`;
}

/** "2026-12-11T08:00:00Z" → "9:00am" (Lagos time). */
export function lagosClock(iso: string, compact = false) {
  const s = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(new Date(iso))
    .replace(/\s/g, "")
    .toLowerCase();
  return compact ? s.replace(":00", "") : s;
}

/** "2026-12-11T08:00:00Z" → "Fri 11 Dec". */
export function lagosDay(iso: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

/** "2026-12-09" → "9 December 2026". */
export function longDate(isoDate: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate));
}

/** "2026-12-09" → "December 2026". */
export function monthYear(isoDate: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    month: "long",
    year: "numeric",
  }).format(new Date(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate));
}

export function priceText(f: Pick<MarketFare, "price" | "priceMax">) {
  return f.priceMax ? `${naira(f.price)}–${naira(f.priceMax)}` : naira(f.price);
}

// ----------------------------------------------------------- freshness rules

export function daysSince(isoDate: string, now = new Date()) {
  const d = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate);
  return Math.floor((now.getTime() - d.getTime()) / 86_400_000);
}

export function isStale(checkedAt: string, now = new Date()) {
  return daysSince(checkedAt, now) > STALE_FARE_DAYS;
}

/** Oldest check date in a fare table (what "Prices checked on" shows). */
export function oldestCheck(fares: Pick<MarketFare, "checkedAt">[]) {
  return fares.reduce<string | null>(
    (min, f) => (min === null || f.checkedAt < min ? f.checkedAt : min),
    null,
  );
}

/** Newest check date in a fare table (the "updated" month in titles). */
export function newestCheck(fares: Pick<MarketFare, "checkedAt">[]) {
  return fares.reduce<string | null>(
    (max, f) => (max === null || f.checkedAt > max ? f.checkedAt : max),
    null,
  );
}

export function latest(...dates: (string | null | undefined)[]) {
  return (
    dates
      .filter((d): d is string => !!d)
      .sort()
      .at(-1) ?? new Date(0).toISOString()
  );
}

// --------------------------------------------------------------- copy tokens

/** Fill {fare}, {departure}, {park}, … in admin-written FAQ text from data. */
export function fillTokens(text: string, c: RouteContent | null, extra?: { holdMinutes?: number }) {
  const map: Record<string, string | null | undefined> = {
    fare: c ? naira(c.route.fare) : undefined,
    departure: c?.departureLabel,
    park: c?.park?.name,
    dropoff: c?.dropoff,
    duration: c?.route.durationHrs?.toString(),
    distance: c?.route.distanceKm?.toString(),
    cutoff: c?.cutoffLabel ?? clockLabel(RULES.cutoffTime),
    hold: String(c?.holdMinutes ?? extra?.holdMinutes ?? 60),
  };
  return text.replace(/\{(\w+)\}/g, (m, k: string) => map[k] ?? m);
}

/** FAQs whose tokens all resolved (an answer with a leftover {token} is hidden). */
export function resolvedFaqs(
  faqs: Faq[],
  c: RouteContent | null,
  extra?: { holdMinutes?: number },
) {
  return faqs
    .map((f) => ({ question: f.question, answer: fillTokens(f.answer, c, extra) }))
    .filter((f) => !/\{\w+\}/.test(f.answer));
}

// ------------------------------------------------------------- page metadata

export function routeName(r: Pick<RouteInfo, "origin" | "destination">) {
  return `${r.origin} to ${r.destination}`;
}

export const routeMeta = (c: RouteContent) => ({
  title: `${routeName(c.route)} Bus & 5-Seater Booking | ${naira(c.route.fare)} | ${SITE_NAME}`,
  description: c.departures.length
    ? `Book a guaranteed 5-seater seat from ${routeName(c.route)}. 4 per car, ${c.departureLabel ?? "morning"} departure${c.park ? ` from ${c.park.name}` : ""}. Pay online.`
    : `${routeName(c.route)} 5-seater trips are coming soon. 4 per car, ${naira(c.route.fare)} per seat. Join the WhatsApp waitlist.`,
});

export const fareMeta = (c: RouteContent, now = new Date()) => ({
  title: `${routeName(c.route)} Transport Fare (Updated ${monthYear(newestCheck(c.marketFares) ?? now.toISOString().slice(0, 10))})`,
  description: `How much is transport from ${routeName(c.route)}? Every option in one dated table: park buses, 5-seaters and shuttles. Jos Express: ${naira(c.route.fare)}.`,
});

export const timesMeta = (c: RouteContent) => ({
  title: `${routeName(c.route)} Departure Times | ${SITE_NAME}`,
  description: `What time do cars and buses leave ${c.route.origin} for ${c.route.destination}? Every operator's published times in one table, plus our next live departures.`,
});

export const compareMeta = (c: RouteContent) => ({
  title: `${routeName(c.route)} 5-Seater Options Compared`,
  description: `Every 5-seater from ${routeName(c.route)} side by side: price, departure times, pickup point and how to book. Prices dated and checked regularly.`,
});

/** Quotable one-line answer that opens a money page (for AI answer engines). */
export function routeAnswer(c: RouteContent) {
  if (!c.departures.length) {
    return `Jos Express ${routeName(c.route)} trips are coming soon. A seat will cost ${naira(c.route.fare)} in a 5-seater with 4 passengers per car.`;
  }
  return `A 5-seater seat from ${routeName(c.route)} with Jos Express costs ${naira(c.route.fare)} and leaves ${c.park?.name ?? c.route.origin} at ${c.departureLabel ?? "the time on your ticket"} daily.`;
}

/** Route paths for one route: main, fare, times, compare. */
export function routePaths(r: Pick<RouteInfo, "origin" | "destination">) {
  const s = routeSlug(r.origin, r.destination);
  return {
    main: `/${s}`,
    fare: `/${s}/fare`,
    times: `/${s}/departure-times`,
    compare: `/compare/${s}-5-seater`,
  };
}

// ------------------------------------------------------------ guides (static)

/** Static guides: bump `updated` only when the text changes. */
export const GUIDES = {
  travel: { path: "/guides/jos-to-abuja-travel-guide", updated: "2026-12-09" },
  christmas: { path: "/guides/christmas-travel-jos-abuja", updated: "2026-12-09" },
} as const;

/** The Christmas guide is indexed November to January only. */
export function christmasInSeason(now = new Date()) {
  const m = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", month: "numeric" }).format(now),
  );
  return m === 11 || m === 12 || m === 1;
}

export const STATIC_PAGES = {
  faq: "/faq",
  about: "/about",
  contact: "/contact",
  dropoff: "/abuja-drop-off-points",
  privacy: "/privacy",
  terms: "/terms",
} as const;

/** Privacy Policy and Terms of Service: contact and date shown on both. */
export const LEGAL = {
  contactEmail: "yariesdigitallabs@gmail.com",
  effectiveDate: "22 December 2026",
  /** ISO date for the sitemap. Bump with effectiveDate when either page changes. */
  updated: "2026-12-22",
} as const;
