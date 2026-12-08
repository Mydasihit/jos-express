import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// public.has_role was moved to the private schema (not exposed over the
// API), so check the caller's own user_roles rows instead.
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

export type PlatformUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  created_at: string;
  roles: string[];
};

export const adminListUsersFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PlatformUser[]> => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: page, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
    if (error) throw new Error(error.message);

    const users = page.users;
    const ids = users.map((u) => u.id);
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      supabase.from("profiles").select("id, full_name, phone").in("id", ids),
      supabase.from("user_roles").select("user_id, role").in("user_id", ids),
    ]);
    const pMap = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    const rMap = new Map<string, string[]>();
    for (const r of roles ?? []) {
      const arr = rMap.get((r as any).user_id) ?? [];
      arr.push((r as any).role);
      rMap.set((r as any).user_id, arr);
    }
    return users.map((u) => ({
      id: u.id,
      email: u.email ?? null,
      full_name: (pMap.get(u.id) as any)?.full_name ?? null,
      phone: (pMap.get(u.id) as any)?.phone ?? null,
      created_at: u.created_at,
      roles: rMap.get(u.id) ?? [],
    }));
  });

// Super-admin: invite a park staff/admin by email. Creates the auth user
// (or reuses an existing one), assigns the requested role, and links them
// to the given park via park_staff.
export const adminInviteStaffFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        email: z.string().email(),
        full_name: z.string().min(1),
        phone: z.string().optional(),
        park_id: z.string().uuid(),
        role: z.enum(["park_admin", "park_staff"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Try to find an existing user by email first.
    const { data: page } = await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
    let user = page?.users.find((u) => u.email?.toLowerCase() === data.email.toLowerCase()) ?? null;

    if (!user) {
      const { data: created, error: cErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(
        data.email,
        { data: { full_name: data.full_name } },
      );
      if (cErr) throw new Error(cErr.message);
      user = created.user;
    }
    if (!user) throw new Error("Could not create user");

    await supabaseAdmin
      .from("profiles")
      .upsert(
        { id: user.id, full_name: data.full_name, phone: data.phone ?? null },
        { onConflict: "id" },
      );

    await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: user.id, role: data.role }, { onConflict: "user_id,role" });

    const staffRole = data.role === "park_admin" ? "admin" : "staff";
    await supabaseAdmin
      .from("park_staff")
      .upsert(
        { user_id: user.id, park_id: data.park_id, staff_role: staffRole, status: "active" },
        { onConflict: "user_id,park_id" },
      );

    return { ok: true, user_id: user.id };
  });

export type SetupStatus = {
  parks: number;
  routes: number;
  parkAdmins: number;
  parkStaff: number;
  drivers: number;
  ready: boolean;
};

export const adminSetupStatusFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SetupStatus> => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    const [{ count: parks }, { count: routes }, { data: roles }, { count: drivers }] =
      await Promise.all([
        supabase
          .from("parks")
          .select("id", { count: "exact", head: true })
          .eq("status", "approved"),
        supabase.from("routes").select("id", { count: "exact", head: true }).eq("active", true),
        supabase.from("user_roles").select("role"),
        supabase.from("drivers").select("id", { count: "exact", head: true }),
      ]);
    const parkAdmins = (roles ?? []).filter((r: any) => r.role === "park_admin").length;
    const parkStaff = (roles ?? []).filter((r: any) => r.role === "park_staff").length;
    const p = parks ?? 0;
    const r = routes ?? 0;
    return {
      parks: p,
      routes: r,
      parkAdmins,
      parkStaff,
      drivers: drivers ?? 0,
      ready: p >= 1 && r >= 1 && parkAdmins + parkStaff >= 1,
    };
  });
