import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, StatCard } from "@/components/role-shell";
import { adminRevenueFn } from "@/lib/drivers.functions";
import { formatNGN } from "@/lib/format";

export const Route = createFileRoute("/admin/revenue")({
  component: AdminRevenue,
});

function AdminRevenue() {
  const fn = useServerFn(adminRevenueFn);
  const { data } = useQuery({ queryKey: ["admin", "revenue"], queryFn: () => fn() });
  const gross = data?.gross ?? 0;
  const platform = data?.platform ?? 0;
  const bookings = data?.bookings ?? 0;

  return (
    <>
      <PageHeader title="Platform revenue" subtitle="Three revenue streams powering Jos Express" />
      <div className="space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            tone="primary"
            label="Gross bookings"
            value={formatNGN(gross)}
            sub={`${bookings} bookings`}
          />
          <StatCard
            tone="accent"
            label="Platform fees"
            value={formatNGN(platform)}
            sub="Booking-fee portion of gross"
          />
          <StatCard tone="success" label="Bookings" value={bookings.toString()} />
        </div>
        <p className="text-xs text-muted-foreground">
          Driver-onboarding and waybill revenue lines appear once those flows collect payment.
          Today, waybills are pay-on-pickup and driver verification is manual.
        </p>
      </div>
    </>
  );
}
