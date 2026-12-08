import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";

export type AppRole = "passenger" | "driver" | "park_staff" | "park_admin" | "super_admin";

type AuthState = {
  loading: boolean;
  user: User | null;
  roles: AppRole[];
};

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ loading: true, user: null, roles: [] });

  useEffect(() => {
    let cancelled = false;

    async function loadRoles(userId: string): Promise<AppRole[]> {
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
      return ((data ?? []) as { role: AppRole }[]).map((r) => r.role);
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      const user = session?.user ?? null;
      setState((s) => ({ ...s, user, loading: false, roles: user ? s.roles : [] }));
      if (
        user &&
        (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "INITIAL_SESSION")
      ) {
        // defer to avoid deadlock per Supabase guidance
        setTimeout(() => {
          loadRoles(user.id).then((roles) => {
            if (!cancelled) setState((s) => ({ ...s, roles }));
          });
        }, 0);
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      const user = data.session?.user ?? null;
      setState((s) => ({ ...s, user, loading: false }));
      if (user) {
        loadRoles(user.id).then((roles) => {
          if (!cancelled) setState((s) => ({ ...s, roles }));
        });
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return state;
}

export function defaultHomeForRoles(roles: AppRole[]): string {
  if (roles.includes("super_admin")) return "/admin";
  if (roles.includes("park_admin")) return "/park";
  if (roles.includes("park_staff")) return "/staff";
  if (roles.includes("driver")) return "/driver";
  return "/";
}
