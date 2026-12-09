// Super-admin editing of the SEO content: market fares, FAQs, testimonials,
// site settings and park details. These tables have no API grants, so writes
// go through the service role after a super_admin check on user_roles.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { STALE_FARE_DAYS, daysSince } from "./seo/content";

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .limit(1);
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error("Forbidden");
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function must<T extends { error: { message: string } | null }>(res: T) {
  if (res.error) throw new Error(res.error.message);
  return res;
}

const opt = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.trim() || null)
    .nullable()
    .optional();

// ------------------------------------------------------------ market fares

export const adminListMarketFaresFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const [fares, routes] = await Promise.all([
      must(await sb.from("market_fares").select("*").order("sort")),
      must(await sb.from("routes").select("id,origin,destination").order("origin")),
    ]);
    return {
      fares: (fares.data ?? []).map((f) => ({
        ...f,
        stale: daysSince(f.checked_at) > STALE_FARE_DAYS,
      })),
      routes: routes.data ?? [],
    };
  });

const fareInput = z.object({
  id: z.string().uuid().optional(),
  route_id: z.string().uuid(),
  operator_name: z.string().trim().min(1).max(80),
  vehicle: z.string().trim().min(1).max(80),
  seats: z.number().int().min(1).max(60).nullable().optional(),
  price: z.number().int().min(0).max(1_000_000),
  price_max: z.number().int().min(0).max(1_000_000).nullable().optional(),
  departure_times: opt(160),
  booking_method: opt(160),
  pickup_point: opt(160),
  source_url: opt(400),
  sort: z.number().int().min(0).max(999).default(0),
  checked_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const adminUpsertMarketFareFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => fareInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { id, ...row } = data;
    if (row.price_max != null && row.price_max < row.price)
      throw new Error("Max price is below price");
    if (id) must(await sb.from("market_fares").update(row).eq("id", id));
    else must(await sb.from("market_fares").insert(row));
    return { ok: true };
  });

export const adminDeleteMarketFareFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    must(await sb.from("market_fares").delete().eq("id", data.id));
    return { ok: true };
  });

/** For the pilot desk: stale fare count and the Google review link. */
export const adminSeoDeskFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const cutoff = new Date(Date.now() - STALE_FARE_DAYS * 86_400_000).toISOString().slice(0, 10);
    const [res, settings] = await Promise.all([
      sb.from("market_fares").select("id", { count: "exact", head: true }).lt("checked_at", cutoff),
      sb.from("site_settings").select("google_review_url").eq("id", 1).maybeSingle(),
    ]);
    // Before the SEO migration is applied these tables do not exist: stay quiet.
    return {
      stale: res.error ? 0 : (res.count ?? 0),
      reviewUrl: settings.error ? null : (settings.data?.google_review_url ?? null),
    };
  });

// ------------------------------------------------------- site content (FAQs…)

export const adminSiteContentFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const [faqs, testimonials, settings, parks, routes] = await Promise.all([
      sb.from("faqs").select("*").order("scope").order("sort"),
      sb.from("testimonials").select("*").order("created_at", { ascending: false }),
      sb.from("site_settings").select("*").eq("id", 1).maybeSingle(),
      sb
        .from("parks")
        .select("id,name,slug,address,lat,lng,directions,what_to_bring,opening_hours,photos")
        .order("name"),
      sb.from("routes").select("id,origin,destination").order("origin"),
    ]);
    for (const r of [faqs, testimonials, settings, parks, routes]) must(r);
    return {
      faqs: faqs.data ?? [],
      testimonials: testimonials.data ?? [],
      settings: settings.data,
      parks: parks.data ?? [],
      routes: routes.data ?? [],
    };
  });

export const adminUpsertFaqFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        scope: z.enum(["general", "route"]),
        route_id: z.string().uuid().nullable().optional(),
        question: z.string().trim().min(5).max(200),
        answer: z.string().trim().min(5).max(1200),
        sort: z.number().int().min(0).max(999).default(0),
        active: z.boolean().default(true),
      })
      .refine((v) => (v.scope === "route") === !!v.route_id, "Route FAQs need a route")
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { id, ...row } = data;
    const r = { ...row, route_id: row.scope === "route" ? row.route_id! : null };
    if (id) must(await sb.from("faqs").update(r).eq("id", id));
    else must(await sb.from("faqs").insert(r));
    return { ok: true };
  });

export const adminDeleteFaqFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    must(await sb.from("faqs").delete().eq("id", data.id));
    return { ok: true };
  });

/** Testimonials need a recorded consent (who agreed, how, when). */
export const adminUpsertTestimonialFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        route_id: z.string().uuid().nullable().optional(),
        first_name: z.string().trim().min(1).max(40),
        quote: z.string().trim().min(5).max(400),
        travel_month: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
        consent_given_at: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
        consent_note: z.string().trim().min(5).max(300),
        published: z.boolean().default(false),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { id, ...row } = data;
    const r = {
      ...row,
      route_id: row.route_id ?? null,
      travel_month: row.travel_month.length === 7 ? `${row.travel_month}-01` : row.travel_month,
    };
    if (id) must(await sb.from("testimonials").update(r).eq("id", id));
    else must(await sb.from("testimonials").insert(r));
    return { ok: true };
  });

export const adminDeleteTestimonialFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    must(await sb.from("testimonials").delete().eq("id", data.id));
    return { ok: true };
  });

export const adminUpdateSiteSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        legal_name: z.string().trim().min(2).max(120),
        phone_display: z.string().trim().min(5).max(40),
        whatsapp: z.string().regex(/^\d{10,15}$/),
        email: opt(120),
        address: opt(300),
        same_as: z.array(z.string().url().max(300)).max(10),
        google_review_url: z.string().url().max(400).nullable().optional(),
        dropoff_points: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(80),
              city: z.string().trim().min(1).max(40),
              details: z.string().max(600).optional(),
              onward: z.string().max(600).optional(),
            }),
          )
          .max(10),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    must(await sb.from("site_settings").upsert({ id: 1, ...data }));
    return { ok: true };
  });

export const adminUpdateParkSeoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        slug: z
          .string()
          .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
          .max(80),
        address: z.string().trim().min(2).max(300),
        lat: z.number().min(-90).max(90).nullable(),
        lng: z.number().min(-180).max(180).nullable(),
        directions: opt(1200),
        what_to_bring: opt(600),
        opening_hours: opt(120),
        photos: z.array(z.string().url().max(400)).max(8),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { id, ...row } = data;
    must(await sb.from("parks").update(row).eq("id", id));
    return { ok: true };
  });
