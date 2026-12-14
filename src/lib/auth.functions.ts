import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { notifyPlatformEvent } from "./notifications.functions";

const ALLOWED_ROLES = ["passenger", "driver", "park_staff", "park_admin", "super_admin"] as const;
type AppRole = (typeof ALLOWED_ROLES)[number];

export const getMyRolesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as { role: AppRole }[]).map((r) => r.role);
  });

// Demo helper: lets the first signed-in user claim super_admin when there
// is no super_admin yet. Useful to bootstrap the platform.
export const claimSuperAdminFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Off unless explicitly switched on for a one-time bootstrap. On a fresh
    // database the first caller would otherwise become super admin.
    if (process.env.ALLOW_SUPERADMIN_CLAIM !== "true") {
      throw new Error("Super admin claim is disabled.");
    }
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count, error: cErr } = await supabaseAdmin
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("role", "super_admin");
    if (cErr) throw new Error(cErr.message);
    if ((count ?? 0) > 0) throw new Error("Super admin already exists");
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: userId, role: "super_admin" });
    if (error) throw new Error(error.message);
    await notifyPlatformEvent("super_admin_claimed", "First-signup super admin claim", [
      ["User ID", userId],
    ]);
    return { ok: true };
  });
