import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  return createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

export type StaffTodayTrip = {
  id: string;
  depart_at: string;
  from: string;
  to: string;
  park_name: string | null;
  capacity: number;
  seats_taken: number;
  fare: number;
  booking_fee: number;
  status: string;
};

export const getStaffTodayFn = createServerFn({ method: "GET" }).handler(async () => {
  const sb = publicClient();
  const now = new Date();
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setUTCHours(23, 59, 59, 999);
  const { data, error } = await sb
    .from("trips")
    .select(
      "id,depart_at,fare,booking_fee,capacity,seats_taken,status,routes!inner(origin,destination),parks(name)",
    )
    .gte("depart_at", start.toISOString())
    .lte("depart_at", end.toISOString())
    .order("depart_at", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id,
    depart_at: r.depart_at,
    from: r.routes.origin,
    to: r.routes.destination,
    park_name: r.parks?.name ?? null,
    capacity: r.capacity,
    seats_taken: r.seats_taken,
    fare: r.fare,
    booking_fee: r.booking_fee,
    status: r.status,
  })) as StaffTodayTrip[];
});

export type AdminOverview = {
  parksApproved: number;
  parksPending: number;
  driversTotal: number;
  driversVerified: number;
  tripsScheduled: number;
  bookingsTotal: number;
  seatsSold: number;
  platformRevenue: number;
  daily: Array<{ day: string; revenue: number; trips: number }>;
};

export const getAdminOverviewFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminOverview> => {
    const { supabase, userId } = context;
    const { data: roleRows, error: roleErr } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "super_admin")
      .limit(1);
    if (roleErr) throw new Error(roleErr.message);
    if (!roleRows || roleRows.length === 0) throw new Error("Forbidden");

    const [parks, drivers, trips, bookings] = await Promise.all([
      supabase.from("parks").select("status"),
      supabase.from("drivers").select("verification"),
      supabase.from("trips").select("depart_at,seats_taken,booking_fee,status"),
      supabase.from("bookings").select("id,total,created_at,status"),
    ]);
    if (parks.error) throw new Error(parks.error.message);
    if (drivers.error) throw new Error(drivers.error.message);
    if (trips.error) throw new Error(trips.error.message);
    if (bookings.error) throw new Error(bookings.error.message);

    const parksApproved = (parks.data ?? []).filter((p: any) => p.status === "approved").length;
    const parksPending = (parks.data ?? []).filter((p: any) => p.status === "pending").length;
    const driversTotal = (drivers.data ?? []).length;
    const driversVerified = (drivers.data ?? []).filter(
      (d: any) => d.verification === "verified",
    ).length;
    const tripsScheduled = (trips.data ?? []).filter(
      (t: any) => t.status === "scheduled" || t.status === "boarding",
    ).length;
    const seatsSold = (trips.data ?? []).reduce((s: number, t: any) => s + (t.seats_taken ?? 0), 0);
    const platformRevenue = (trips.data ?? []).reduce(
      (s: number, t: any) => s + (t.seats_taken ?? 0) * (t.booking_fee ?? 0),
      0,
    );
    const bookingsTotal = (bookings.data ?? []).length;

    const byDay = new Map<string, { day: string; revenue: number; trips: number }>();
    for (const t of (trips.data ?? []) as any[]) {
      const key = new Date(t.depart_at).toISOString().slice(0, 10);
      const day = new Date(t.depart_at).toLocaleDateString("en-NG", { weekday: "short" });
      const cur = byDay.get(key) ?? { day, revenue: 0, trips: 0 };
      cur.revenue += (t.seats_taken ?? 0) * (t.booking_fee ?? 0);
      cur.trips += 1;
      byDay.set(key, cur);
    }
    const daily = Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);

    return {
      parksApproved,
      parksPending,
      driversTotal,
      driversVerified,
      tripsScheduled,
      bookingsTotal,
      seatsSold,
      platformRevenue,
      daily,
    };
  });

export type DriverOverview = {
  driver: {
    id: string;
    rating: number;
    trips_count: number;
    verification: string;
    license_no: string | null;
  } | null;
  vehicle: { id: string; plate: string; type: string; capacity: number } | null;
  upcoming: Array<{
    id: string;
    depart_at: string;
    from: string;
    to: string;
    fare: number;
    capacity: number;
    seats_taken: number;
    status: string;
  }>;
  todayCount: number;
  estimatedEarnings: number;
};

export const getDriverOverviewFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DriverOverview> => {
    const { supabase, userId } = context;
    const { data: driverRow } = await supabase
      .from("drivers")
      .select("id,rating,trips_count,verification,license_no")
      .eq("user_id", userId)
      .maybeSingle();
    const { data: vehRow } = await supabase
      .from("vehicles")
      .select("id,plate,type,capacity")
      .eq("driver_user_id", userId)
      .maybeSingle();
    const { data: tripRows } = await supabase
      .from("trips")
      .select("id,depart_at,fare,capacity,seats_taken,status,routes!inner(origin,destination)")
      .eq("driver_user_id", userId)
      .gte("depart_at", new Date().toISOString())
      .order("depart_at", { ascending: true })
      .limit(10);
    const upcoming = ((tripRows ?? []) as any[]).map((r) => ({
      id: r.id,
      depart_at: r.depart_at,
      from: r.routes.origin,
      to: r.routes.destination,
      fare: r.fare,
      capacity: r.capacity,
      seats_taken: r.seats_taken,
      status: r.status,
    }));
    const today = new Date().toISOString().slice(0, 10);
    const todayCount = upcoming.filter((t) => t.depart_at.slice(0, 10) === today).length;
    const estimatedEarnings = upcoming.reduce((s, t) => s + t.fare * t.seats_taken, 0);
    return {
      driver: driverRow as any,
      vehicle: vehRow as any,
      upcoming,
      todayCount,
      estimatedEarnings,
    };
  });
