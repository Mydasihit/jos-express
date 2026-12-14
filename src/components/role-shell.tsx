import { Link, Outlet, useRouterState, useNavigate } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import logoAsset from "@/assets/jos-express-logo.png.asset.json";

export type Role = "passenger" | "driver" | "staff" | "park_admin" | "super_admin";

export type NavItem = { to: string; label: string; icon: LucideIcon; exact?: boolean };

const ROLE_LABEL: Record<Role, string> = {
  passenger: "Passenger",
  driver: "Driver",
  staff: "Park Staff",
  park_admin: "Park Admin",
  super_admin: "Super Admin",
};

export function RoleShell({ role, scope, items }: { role: Role; scope: string; items: NavItem[] }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const auth = useAuth();

  // Staff pages need a live login: without one every action fails as
  // "Unauthorized". Send signed-out (or expired) users to sign in, then back here.
  useEffect(() => {
    if (auth.loading || auth.user) return;
    const here = window.location.pathname + window.location.search;
    if (here.startsWith("/auth")) return;
    try {
      sessionStorage.setItem("jos.afterAuth", here);
    } catch {
      /* ignore */
    }
    navigate({ to: "/auth", replace: true });
  }, [auth.loading, auth.user, navigate]);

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

  return (
    <div className="min-h-screen bg-background lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-2 px-6 py-5">
          <Logo white />
          <div className="leading-tight">
            <p className="text-[10px] uppercase tracking-wider opacity-60">{scope}</p>
            <p className="text-sm font-semibold">{ROLE_LABEL[role]}</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {items.map((n) => {
            const active = n.exact
              ? pathname === n.to
              : pathname === n.to || pathname.startsWith(n.to + "/");
            const Icon = n.icon;
            return (
              <Link
                key={n.to}
                to={n.to}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-2 border-t border-sidebar-border p-4">
          <button
            onClick={signOut}
            className="flex items-center gap-2 text-xs text-sidebar-foreground/70 hover:text-sidebar-foreground"
          >
            <LogOut className="h-3 w-3" /> Sign out
          </button>
        </div>
      </aside>

      <div className="lg:hidden">
        <div className="sticky top-0 z-40 border-b border-border bg-sidebar text-sidebar-foreground">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <Logo white small />
              <div className="leading-tight">
                <p className="text-[10px] uppercase tracking-wider opacity-60">{scope}</p>
                <p className="text-xs font-semibold">{ROLE_LABEL[role]}</p>
              </div>
            </div>
            <button onClick={signOut} className="text-xs opacity-70">
              Sign out
            </button>
          </div>
          <div className="-mx-px flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items.map((n) => {
              const active = n.exact
                ? pathname === n.to
                : pathname === n.to || pathname.startsWith(n.to + "/");
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "bg-white/10 text-sidebar-foreground/80"
                  }`}
                >
                  {n.label}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      <main className="min-w-0 flex-1">
        {auth.user ? (
          <Outlet />
        ) : (
          <p className="p-6 text-sm text-muted-foreground">Checking your sign-in…</p>
        )}
      </main>
    </div>
  );
}

export function Logo({ small = false, white = false }: { small?: boolean; white?: boolean }) {
  const h = small ? "h-7" : "h-9";
  return (
    <img
      src={logoAsset.url}
      alt="Jos Express"
      className={`${h} w-auto select-none ${white ? "[filter:brightness(0)_invert(1)]" : ""}`}
      draggable={false}
    />
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border bg-card px-6 py-5">
      <div className="min-w-0">
        <h1 className="truncate font-display text-xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 truncate text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "default" | "primary" | "accent" | "success";
}) {
  const toneCls = {
    default: "bg-card text-foreground",
    primary: "bg-primary text-primary-foreground",
    accent: "bg-accent text-accent-foreground",
    success: "bg-success text-success-foreground",
  }[tone];
  return (
    <div className={`rounded-2xl p-5 shadow-card ${toneCls}`}>
      <p
        className={`text-xs font-medium ${tone === "default" ? "text-muted-foreground" : "opacity-80"}`}
      >
        {label}
      </p>
      <p className="mt-2 font-display text-2xl font-bold tracking-tight">{value}</p>
      {sub && (
        <p
          className={`mt-1 text-xs ${tone === "default" ? "text-muted-foreground" : "opacity-75"}`}
        >
          {sub}
        </p>
      )}
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    Active: "bg-success/15 text-success",
    "In service": "bg-success/15 text-success",
    "Off road": "bg-warning/20 text-warning-foreground",
    "Pending check": "bg-warning/20 text-warning-foreground",
    Inactive: "bg-muted text-muted-foreground",
    "Off sale": "bg-muted text-muted-foreground",
    Verified: "bg-success/15 text-success",
    Available: "bg-success/15 text-success",
    Paid: "bg-success/15 text-success",
    Delivered: "bg-success/15 text-success",
    Completed: "bg-muted text-muted-foreground",
    "Checked In": "bg-primary-soft text-primary",
    Boarded: "bg-primary-soft text-primary",
    "On Trip": "bg-primary-soft text-primary",
    "In Transit": "bg-primary-soft text-primary",
    "Picked Up": "bg-primary-soft text-primary",
    Boarding: "bg-primary-soft text-primary",
    Scheduled: "bg-accent/30 text-accent-foreground",
    Registered: "bg-accent/30 text-accent-foreground",
    Pending: "bg-warning/20 text-warning-foreground",
    "Pending Payment": "bg-warning/20 text-warning-foreground",
    Maintenance: "bg-warning/20 text-warning-foreground",
    "Coming soon": "bg-muted text-muted-foreground",
    Cancelled: "bg-destructive/15 text-destructive",
    Refunded: "bg-destructive/15 text-destructive",
    Suspended: "bg-destructive/15 text-destructive",
    Departed: "bg-secondary text-secondary-foreground",
    approved: "bg-success/15 text-success",
    pending: "bg-warning/20 text-warning-foreground",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${map[status] || "bg-muted text-muted-foreground"}`}
    >
      {status}
    </span>
  );
}

export function DataTable<T extends { id?: string }>({
  rows,
  columns,
  empty = "No records yet.",
}: {
  rows: T[];
  columns: {
    key: string;
    label: string;
    render: (row: T) => React.ReactNode;
    className?: string;
  }[];
  empty?: string;
}) {
  if (!rows.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
        {empty}
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={`px-4 py-3 ${c.className || ""}`}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row, i) => (
              <tr key={(row.id as string) || i} className="hover:bg-muted/30">
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 align-middle ${c.className || ""}`}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
