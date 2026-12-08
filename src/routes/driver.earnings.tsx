import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, StatCard } from "@/components/role-shell";
import { listDriverEarningsFn } from "@/lib/drivers.functions";
import { formatNGN, formatDay } from "@/lib/format";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";

export const Route = createFileRoute("/driver/earnings")({
  component: DriverEarnings,
});

function DriverEarnings() {
  const fetchEarnings = useServerFn(listDriverEarningsFn);
  const { data } = useQuery({ queryKey: ["driver", "earnings"], queryFn: () => fetchEarnings() });
  const rows = data?.rows ?? [];
  const total = data?.total_driver_share ?? 0;
  const completedTrips = data?.completed_trips ?? 0;

  const byDay = Object.values(
    rows.reduce<Record<string, { day: string; amount: number }>>((m, t) => {
      const key = t.depart_at.slice(0, 10);
      const day = formatDay(t.depart_at).split(",")[0];
      m[key] = m[key] || { day, amount: 0 };
      m[key].amount += t.driver_share;
      return m;
    }, {}),
  );

  return (
    <>
      <PageHeader title="Earnings" subtitle="Settled weekly to your bank" />
      <div className="space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            tone="primary"
            label="Recent earnings"
            value={formatNGN(total)}
            sub={`${rows.length} trips`}
          />
          <StatCard
            label="Completed trips"
            value={String(completedTrips)}
            sub="Weekly cash settlement"
          />
          <StatCard
            tone="accent"
            label="Cash at counter"
            value={formatNGN(
              rows.filter((r) => r.status !== "cancelled").reduce((s, r) => s + r.driver_share, 0),
            )}
            sub="Handed to you by staff"
          />
        </div>
        <div className="rounded-2xl bg-card p-5 shadow-card">
          <h3 className="font-display text-sm font-bold">Daily breakdown</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byDay}>
                <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis
                  tickFormatter={(v) => `₦${v / 1000}k`}
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip formatter={(v: number) => formatNGN(v)} />
                <Bar dataKey="amount" fill="var(--color-primary)" radius={8} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </>
  );
}
