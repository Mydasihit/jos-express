import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { parkListVehiclesFn } from "@/lib/drivers.functions";

export const Route = createFileRoute("/park/vehicles")({
  component: ParkVehicles,
});

function ParkVehicles() {
  const list = useServerFn(parkListVehiclesFn);
  const { data = [] } = useQuery({ queryKey: ["park", "vehicles"], queryFn: () => list() });
  return (
    <>
      <PageHeader title="Vehicles" subtitle="Inspection & verification" />
      <div className="p-6">
        <DataTable
          rows={data as any[]}
          empty="No vehicles registered yet."
          columns={[
            {
              key: "plate",
              label: "Plate",
              render: (r) => <span className="font-mono font-semibold">{r.plate}</span>,
            },
            { key: "type", label: "Type", render: (r) => r.type },
            { key: "cap", label: "Capacity", render: (r) => `${r.capacity} seats` },
            { key: "park", label: "Park", render: (r: any) => r.parks?.name ?? "—" },
            { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
          ]}
        />
      </div>
    </>
  );
}
