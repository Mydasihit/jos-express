import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, StatCard } from "@/components/role-shell";
import { parkRevenueFn } from "@/lib/drivers.functions";
import { formatNGN } from "@/lib/format";

export const Route = createFileRoute("/park/revenue")({
  component: ParkRevenue,
});

function ParkRevenue() {
  const fn = useServerFn(parkRevenueFn);
  const { data } = useQuery({ queryKey: ["park", "revenue"], queryFn: () => fn() });
  const total = data?.total ?? 0;
  const bookings = data?.bookings ?? 0;

  return (
    <>
      <PageHeader title="Revenue" subtitle="Trip fares collected through your park" />
      <div className="space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard
            tone="primary"
            label="Gross booked"
            value={formatNGN(total)}
            sub="Sum of paid + reserved bookings"
          />
          <StatCard tone="accent" label="Bookings" value={bookings.toString()} />
        </div>
        <p className="text-xs text-muted-foreground">
          Daily trends will appear once trips complete.
        </p>
      </div>
    </>
  );
}
