import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, StatCard } from "@/components/role-shell";
import { formatNGN } from "@/lib/format";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getAdminOverviewFn } from "@/lib/dashboards.functions";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { Link } from "@tanstack/react-router";
import { Rocket, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/admin/")({
  component: AdminHome,
});

function AdminHome() {
  const fn = useServerFn(getAdminOverviewFn);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => fn(),
  });

  return (
    <>
      <PageHeader title="Platform overview" subtitle="Jos Express · live data" />
      <div className="space-y-6 p-6">
        {(!data || (data.parksApproved ?? 0) === 0) && (
          <Link
            to="/admin/setup"
            className="flex items-center justify-between rounded-2xl bg-primary p-5 text-primary-foreground shadow-card"
          >
            <div className="flex items-center gap-4">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-foreground/15">
                <Rocket className="h-5 w-5" />
              </span>
              <div>
                <div className="font-display text-lg font-bold">Finish platform setup</div>
                <div className="text-sm opacity-90">
                  Register your first park, add routes, invite staff.
                </div>
              </div>
            </div>
            <ArrowRight className="h-5 w-5" />
          </Link>
        )}
        {error && (
          <div className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
            {(error as Error).message === "Forbidden"
              ? "You need the Super Admin role to view this dashboard."
              : (error as Error).message}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            tone="primary"
            label="Parks onboarded"
            value={(data?.parksApproved ?? 0).toString()}
            sub={`${data?.parksPending ?? 0} pending`}
          />
          <StatCard
            label="Verified drivers"
            value={(data?.driversVerified ?? 0).toString()}
            sub={`${data?.driversTotal ?? 0} total`}
          />
          <StatCard
            tone="accent"
            label="Bookings"
            value={(data?.bookingsTotal ?? 0).toString()}
            sub={`${data?.seatsSold ?? 0} seats sold`}
          />
          <StatCard
            tone="success"
            label="Platform revenue"
            value={formatNGN(data?.platformRevenue ?? 0)}
            sub="Booking fees"
          />
        </div>

        <div className="rounded-2xl bg-card p-5 shadow-card">
          <h3 className="font-display text-sm font-bold">Daily booking-fee revenue</h3>
          <div className="mt-4 h-72">
            {isLoading ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Loading…
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.daily ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis
                    tickFormatter={(v) => `₦${v / 1000}k`}
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip formatter={(v: number) => formatNGN(v)} />
                  <Bar dataKey="revenue" fill="var(--color-primary)" radius={8} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
