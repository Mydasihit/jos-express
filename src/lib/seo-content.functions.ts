// Public, read-only data for the SEO pages. Reads use the service role on the
// server (these tables have no API grants) and return only public fields.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { RULES, clockLabel } from "./pilot.config";
import { routeSlug } from "./seo";
import {
  latest,
  lagosClock,
  type Departure,
  type Faq,
  type MarketFare,
  type ParkInfo,
  type RouteContent,
  type RouteInfo,
  type SiteIndex,
  type SiteSettings,
  type Testimonial,
} from "./seo/content";

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const DEFAULT_SETTINGS: SiteSettings = {
  legalName: "Yaries Digital Labs Ltd",
  phoneDisplay: RULES.supportPhoneDisplay,
  whatsapp: RULES.whatsappNumber,
  email: null,
  address: null,
  sameAs: [],
  googleReviewUrl: null,
  dropoffPoints: [{ name: RULES.abujaDropoff, city: "Abuja" }],
  updatedAt: new Date(0).toISOString(),
};

async function loadSettings(): Promise<SiteSettings> {
  const sb = await db();
  const { data, error } = await sb.from("site_settings").select("*").eq("id", 1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return DEFAULT_SETTINGS;
  return {
    legalName: data.legal_name,
    phoneDisplay: data.phone_display,
    whatsapp: data.whatsapp,
    email: data.email,
    address: data.address,
    sameAs: data.same_as ?? [],
    googleReviewUrl: data.google_review_url,
    dropoffPoints: Array.isArray(data.dropoff_points)
      ? (data.dropoff_points as SiteSettings["dropoffPoints"])
      : [],
    updatedAt: data.updated_at,
  };
}

function toPark(p: any): ParkInfo {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    address: p.address,
    lat: p.lat,
    lng: p.lng,
    directions: p.directions,
    whatToBring: p.what_to_bring,
    openingHours: p.opening_hours,
    photos: p.photos ?? [],
    updatedAt: p.seo_updated_at,
  };
}

function toRoute(r: any): RouteInfo {
  return {
    id: r.id,
    origin: r.origin,
    destination: r.destination,
    slug: routeSlug(r.origin, r.destination),
    fare: r.base_fare,
    distanceKm: r.distance_km,
    durationHrs: r.duration_hrs,
  };
}

const PARK_COLS =
  "id,name,slug,address,lat,lng,directions,what_to_bring,opening_hours,photos,seo_updated_at";

async function releaseExpiredHolds() {
  try {
    const sb = await db();
    await sb.rpc("pilot_expire_reservations", { _hold_minutes: RULES.holdMinutes });
  } catch (e) {
    console.error("[seo] expire holds failed", e);
  }
}

/** Upcoming trips for a route (next 14 days), soonest first. */
async function upcomingTrips(routeId: string) {
  const sb = await db();
  const { data, error } = await sb
    .from("trips")
    .select(
      `id,depart_at,booking_cutoff_at,fare,capacity,seats_taken,dropoff_point,parks(${PARK_COLS})`,
    )
    .eq("route_id", routeId)
    .in("status", ["scheduled", "boarding"])
    .gt("depart_at", new Date().toISOString())
    .lt("depart_at", new Date(Date.now() + 14 * 86_400_000).toISOString())
    .order("depart_at", { ascending: true })
    .limit(30);
  if (error) throw new Error(error.message);
  return (data ?? []) as any[];
}

async function buildRouteContent(r: any, settings: SiteSettings): Promise<RouteContent> {
  const sb = await db();
  const route = toRoute(r);
  const trips = await upcomingTrips(route.id);
  const now = Date.now();
  const departures: Departure[] = trips
    .map((t) => {
      const cutoffAt = t.booking_cutoff_at ?? t.depart_at;
      return {
        id: t.id,
        departAt: t.depart_at,
        cutoffAt,
        fare: t.fare,
        capacity: t.capacity,
        seatsLeft: Math.max(0, t.capacity - t.seats_taken),
        closed: new Date(cutoffAt).getTime() < now,
      };
    })
    .filter((d) => !d.closed)
    .slice(0, 3);

  const first = trips[0];
  const park = first?.parks ? toPark(first.parks) : null;
  const dropoff =
    first?.dropoff_point ??
    settings.dropoffPoints.find((d) => d.city === route.destination)?.name ??
    null;

  const [fares, faqs, testimonials] = await Promise.all([
    sb.from("market_fares").select("*").eq("route_id", route.id).order("sort"),
    sb
      .from("faqs")
      .select("question,answer,updated_at")
      .eq("scope", "route")
      .eq("route_id", route.id)
      .eq("active", true)
      .order("sort"),
    sb
      .from("testimonials")
      .select("first_name,quote,travel_month")
      .eq("route_id", route.id)
      .eq("published", true)
      .order("travel_month", { ascending: false })
      .limit(6),
  ]);
  for (const res of [fares, faqs, testimonials]) if (res.error) throw new Error(res.error.message);

  const marketFares: MarketFare[] = (fares.data ?? []).map((f) => ({
    id: f.id,
    operatorName: f.operator_name,
    vehicle: f.vehicle,
    seats: f.seats,
    price: f.price,
    priceMax: f.price_max,
    departureTimes: f.departure_times,
    bookingMethod: f.booking_method,
    pickupPoint: f.pickup_point,
    sourceUrl: f.source_url,
    checkedAt: f.checked_at,
  }));

  return {
    route,
    park,
    departures,
    departureLabel: first ? lagosClock(first.depart_at) : null,
    cutoffLabel: first?.booking_cutoff_at ? lagosClock(first.booking_cutoff_at, true) : clockLabel(RULES.cutoffTime),
    dropoff,
    marketFares,
    faqs: (faqs.data ?? []).map((f) => ({ question: f.question, answer: f.answer })),
    testimonials: (testimonials.data ?? []).map(
      (t): Testimonial => ({
        firstName: t.first_name,
        quote: t.quote,
        travelMonth: t.travel_month,
      }),
    ),
    settings,
    holdMinutes: RULES.holdMinutes,
    lastModified: latest(
      settings.updatedAt,
      park?.updatedAt,
      ...(fares.data ?? []).map((f) => f.updated_at),
      ...(faqs.data ?? []).map((f) => f.updated_at),
    ),
  };
}

/** Data for /{origin}-to-{destination} and its fare / times / compare pages. */
export const getRouteContentFn = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ slug: z.string().max(80) }).parse(input))
  .handler(async ({ data }): Promise<RouteContent | null> => {
    await releaseExpiredHolds();
    const sb = await db();
    const { data: routes, error } = await sb
      .from("routes")
      .select("id,origin,destination,base_fare,distance_km,duration_hrs")
      .eq("active", true);
    if (error) throw new Error(error.message);
    const r = (routes ?? []).find((x) => routeSlug(x.origin, x.destination) === data.slug);
    if (!r) return null;
    return buildRouteContent(r, await loadSettings());
  });

/** Every public route and park, for the sitemap, llms.txt, footer and 404 page. */
export const getSiteIndexFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<SiteIndex> => {
    const sb = await db();
    const [routes, parks, settings, fares, faqs, trips] = await Promise.all([
      sb
        .from("routes")
        .select("id,origin,destination,base_fare,distance_km,duration_hrs")
        .eq("active", true)
        .order("origin"),
      sb.from("parks").select(PARK_COLS).eq("status", "approved").not("slug", "is", null),
      loadSettings(),
      sb.from("market_fares").select("route_id,updated_at,seats"),
      sb.from("faqs").select("scope,route_id,updated_at").eq("active", true),
      sb
        .from("trips")
        .select("route_id")
        .in("status", ["scheduled", "boarding"])
        .gt("depart_at", new Date().toISOString())
        .lt("depart_at", new Date(Date.now() + 14 * 86_400_000).toISOString()),
    ]);
    for (const res of [routes, parks, fares, faqs, trips])
      if (res.error) throw new Error(res.error.message);
    const fareRows = fares.data ?? [];
    const faqRows = faqs.data ?? [];
    const withTrips = new Set((trips.data ?? []).map((t) => t.route_id));
    return {
      routes: (routes.data ?? []).map((r) => ({
        ...toRoute(r),
        hasDepartures: withTrips.has(r.id),
        hasMarketFares: fareRows.some((f) => f.route_id === r.id),
        hasFiveSeaterFares: fareRows.some((f) => f.route_id === r.id && f.seats === 4),
        lastModified: latest(
          settings.updatedAt,
          ...fareRows.filter((f) => f.route_id === r.id).map((f) => f.updated_at),
          ...faqRows.filter((f) => f.route_id === r.id).map((f) => f.updated_at),
        ),
      })),
      parks: (parks.data ?? []).map(toPark),
      settings,
      generalFaqsUpdatedAt:
        faqRows
          .filter((f) => f.scope === "general")
          .map((f) => f.updated_at)
          .sort()
          .at(-1) ?? null,
    };
  },
);

/** /faq and the about / contact / drop-off pages. */
export const getGeneralContentFn = createServerFn({ method: "GET" }).handler(async () => {
  const sb = await db();
  const [settings, faqs] = await Promise.all([
    loadSettings(),
    sb
      .from("faqs")
      .select("question,answer")
      .eq("scope", "general")
      .eq("active", true)
      .order("sort"),
  ]);
  if (faqs.error) throw new Error(faqs.error.message);
  return {
    settings,
    faqs: (faqs.data ?? []) as Faq[],
    holdMinutes: RULES.holdMinutes,
  };
});

/** /parks/{slug}: the park and every route that departs from it. */
export const getParkContentFn = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ slug: z.string().max(80) }).parse(input))
  .handler(async ({ data }) => {
    await releaseExpiredHolds();
    const sb = await db();
    const { data: p, error } = await sb
      .from("parks")
      .select(PARK_COLS)
      .eq("slug", data.slug)
      .eq("status", "approved")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!p) return null;
    const park = toPark(p);
    const settings = await loadSettings();
    const { data: routes, error: rErr } = await sb
      .from("routes")
      .select("id,origin,destination,base_fare,distance_km,duration_hrs")
      .eq("active", true);
    if (rErr) throw new Error(rErr.message);
    const contents = await Promise.all((routes ?? []).map((r) => buildRouteContent(r, settings)));
    return {
      park,
      settings,
      routes: contents.filter((c) => c.park?.id === park.id),
    };
  });
