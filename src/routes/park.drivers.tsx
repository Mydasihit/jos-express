import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { parkListDriversFn } from "@/lib/drivers.functions";
import { Star } from "lucide-react";

export const Route = createFileRoute("/park/drivers")({
  component: ParkDrivers,
});

function ParkDrivers() {
  const list = useServerFn(parkListDriversFn);
  const { data = [] } = useQuery({ queryKey: ["park", "drivers"], queryFn: () => list() });
  return (
    <>
      <PageHeader title="Drivers" subtitle="Directory & verification" />
      <div className="p-6">
        <DataTable
          rows={data}
          empty="No drivers registered yet."
          columns={[
            {
              key: "name",
              label: "Driver",
              render: (r) => <span className="font-semibold">{r.full_name || "—"}</span>,
            },
            { key: "phone", label: "Phone", render: (r) => r.phone || "—" },
            { key: "park", label: "Park", render: (r) => r.park_name || "—" },
            { key: "license", label: "Licence", render: (r) => r.license_no || "—" },
            { key: "trips", label: "Trips", render: (r) => r.trips_count ?? 0 },
            {
              key: "rating",
              label: "Rating",
              render: (r) => (
                <span className="inline-flex items-center gap-1">
                  <Star className="h-3 w-3 fill-accent text-accent" />
                  {Number(r.rating ?? 0).toFixed(1)}
                </span>
              ),
            },
            {
              key: "v",
              label: "Verification",
              render: (r) => <StatusPill status={r.verification} />,
            },
          ]}
        />
      </div>
    </>
  );
}
