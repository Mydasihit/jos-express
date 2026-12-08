import { createFileRoute } from "@tanstack/react-router";
import { useQueries } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, StatCard, DataTable, StatusPill } from "@/components/role-shell";
import { getMyParkFn } from "@/lib/parks.functions";
import {
  parkListDriversFn,
  parkListVehiclesFn,
  parkListStaffFn,
  parkListDeparturesFn,
  parkRevenueFn,
} from "@/lib/drivers.functions";
import { formatNGN, formatTime } from "@/lib/format";

export const Route = createFileRoute("/park/")({
  component: ParkHome,
});

function ParkHome() {
  const myPark = useServerFn(getMyParkFn);
  const drivers = useServerFn(parkListDriversFn);
  const vehicles = useServerFn(parkListVehiclesFn);
  const staff = useServerFn(parkListStaffFn);
  const departures = useServerFn(parkListDeparturesFn);
  const revenue = useServerFn(parkRevenueFn);
  const [parkQ, drvQ, vehQ, staffQ, depQ, revQ] = useQueries({
    queries: [
      { queryKey: ["park", "mine"], queryFn: () => myPark() },
      { queryKey: ["park", "drivers"], queryFn: () => drivers() },
      { queryKey: ["park", "vehicles"], queryFn: () => vehicles() },
      { queryKey: ["park", "staff"], queryFn: () => staff() },
      { queryKey: ["park", "departures"], queryFn: () => departures() },
      { queryKey: ["park", "revenue"], queryFn: () => revenue() },
    ],
  });
  const park = parkQ.data?.[0];
  const today = new Date().toISOString().slice(0, 10);
  const todays = (depQ.data ?? []).filter((t: any) => (t.depart_at ?? "").slice(0, 10) === today);
  const verifiedDrivers = (drvQ.data ?? []).filter(
    (d: any) => d.verification === "verified",
  ).length;
  const verifiedVehicles = (vehQ.data ?? []).filter((v: any) => v.status === "verified").length;

  return (
    <>
      <PageHeader title={park?.name ?? "Park"} subtitle={park?.address ?? ""} />
      <div className="space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            tone="primary"
            label="Verified drivers"
            value={verifiedDrivers.toString()}
            sub={`of ${(drvQ.data ?? []).length}`}
          />
          <StatCard
            label="Verified vehicles"
            value={verifiedVehicles.toString()}
            sub={`of ${(vehQ.data ?? []).length}`}
          />
          <StatCard
            tone="accent"
            label="Park staff"
            value={(staffQ.data ?? []).length.toString()}
          />
          <StatCard
            tone="success"
            label="Booked revenue"
            value={formatNGN(revQ.data?.total ?? 0)}
            sub={`${revQ.data?.bookings ?? 0} bookings`}
          />
        </div>
        <div>
          <h2 className="mb-3 font-display text-lg font-bold">Today's departures</h2>
          <DataTable
            rows={todays}
            empty="No departures scheduled today."
            columns={[
              {
                key: "dep",
                label: "Time",
                render: (r: any) => <span className="font-bold">{formatTime(r.depart_at)}</span>,
              },
              { key: "route", label: "Route", render: (r) => `${r.from} → ${r.to}` },
              { key: "veh", label: "Vehicle", render: (r: any) => r.vehicle_plate },
              {
                key: "seats",
                label: "Seats",
                render: (r: any) => `${r.seats_taken}/${r.capacity}`,
              },
              { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
            ]}
          />
        </div>
      </div>
    </>
  );
}
