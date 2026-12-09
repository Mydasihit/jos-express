import { privatePage } from "@/lib/seo";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { useAuth, defaultHomeForRoles } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { getMyBookingsFn } from "@/lib/bookings.functions";
import { listMyWaybillsFn } from "@/lib/waybills.functions";
import {
  ChevronRight,
  LogOut,
  Settings,
  ShieldCheck,
  HelpCircle,
  Building2,
  Car,
  Headphones,
  ShieldAlert,
} from "lucide-react";

const ROLE_ROUTES: Array<{ role: string; to: string; icon: React.ReactNode; label: string }> = [
  { role: "driver", to: "/driver", icon: <Car className="h-4 w-4" />, label: "Driver dashboard" },
  {
    role: "park_staff",
    to: "/staff",
    icon: <Headphones className="h-4 w-4" />,
    label: "Park staff",
  },
  { role: "park_admin", to: "/park", icon: <Building2 className="h-4 w-4" />, label: "Park admin" },
  {
    role: "super_admin",
    to: "/admin",
    icon: <ShieldAlert className="h-4 w-4" />,
    label: "Super admin",
  },
];

export const Route = createFileRoute("/profile")({
  head: () => privatePage("Profile"),
  component: ProfilePage,
});

function ProfilePage() {
  const navigate = useNavigate();
  const auth = useAuth();
  const queryClient = useQueryClient();
  const fetchBookings = useServerFn(getMyBookingsFn);
  const fetchWaybills = useServerFn(listMyWaybillsFn);
  const { data: bookings = [] } = useQuery({
    queryKey: ["bookings", "me"],
    queryFn: () => fetchBookings(),
    enabled: !!auth.user,
  });
  const { data: waybills = [] } = useQuery({
    queryKey: ["waybills", "me"],
    queryFn: () => fetchWaybills(),
    enabled: !!auth.user,
  });

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    try {
      await supabase.auth.signOut();
    } catch {
      /* ignore */
    }
    navigate({ to: "/auth", replace: true });
  };

  const availableRoles = ROLE_ROUTES.filter((r) => auth.roles.includes(r.role as never));
  const displayName = auth.user?.user_metadata?.full_name || auth.user?.email || "Guest";
  const displayPhone = auth.user?.user_metadata?.phone || auth.user?.email || "Not signed in";

  return (
    <MobileShell>
      <MobileHeader title="Profile" />
      <div className="space-y-4 px-4 py-4">
        <div className="rounded-2xl bg-card p-5 shadow-card">
          <div className="flex items-center gap-3">
            <div className="grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground font-display text-lg font-bold">
              {displayName.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <p className="font-display text-lg font-bold">{displayName}</p>
              <p className="text-xs text-muted-foreground">{displayPhone}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-center">
            <Stat label="Bookings" value={bookings.length.toString()} />
            <Stat label="Waybills" value={waybills.length.toString()} />
          </div>
          {!auth.user && (
            <Link
              to="/auth"
              className="mt-4 block w-full rounded-xl bg-primary py-2.5 text-center text-sm font-semibold text-primary-foreground"
            >
              Sign in
            </Link>
          )}
        </div>

        {availableRoles.length > 0 && (
          <div className="rounded-2xl bg-card shadow-card">
            <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Your dashboards
            </p>
            {availableRoles.map((r) => (
              <Row key={r.role} to={r.to} icon={r.icon} label={r.label} />
            ))}
          </div>
        )}

        <div className="rounded-2xl bg-card shadow-card">
          <Row icon={<Settings className="h-4 w-4" />} label="Account settings" />
          <Row icon={<ShieldCheck className="h-4 w-4" />} label="Safety & verification" />
          <Row icon={<HelpCircle className="h-4 w-4" />} label="Help & support" />
        </div>

        {auth.user && (
          <button
            onClick={signOut}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card p-3 text-sm font-semibold text-destructive"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        )}
      </div>
    </MobileShell>
  );
}

// Suppress unused-import warning for helper reused if we later default-nav
void defaultHomeForRoles;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted p-3">
      <p className="font-display text-xl font-bold">{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}

function Row({ to, icon, label }: { to?: string; icon: React.ReactNode; label: string }) {
  const inner = (
    <div className="flex items-center justify-between border-b border-border px-4 py-3 last:border-0">
      <div className="flex items-center gap-3 text-sm font-medium">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary-soft text-primary">
          {icon}
        </span>
        {label}
      </div>
      <ChevronRight className="h-4 w-4 text-muted-foreground" />
    </div>
  );
  if (to) return <Link to={to as never}>{inner}</Link>;
  return <button className="w-full text-left">{inner}</button>;
}
