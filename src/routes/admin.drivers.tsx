import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { adminListDriversFn } from "@/lib/drivers.functions";

export const Route = createFileRoute("/admin/drivers")({
  component: AdminDrivers,
});

function AdminDrivers() {
  const list = useServerFn(adminListDriversFn);
  const { data = [] } = useQuery({ queryKey: ["admin", "drivers"], queryFn: () => list() });
  return (
    <>
      <PageHeader title="Drivers" subtitle="Approve onboarding & monitor performance" />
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
            { key: "rating", label: "Rating", render: (r) => Number(r.rating ?? 0).toFixed(1) },
            {
              key: "status",
              label: "Verification",
              render: (r) => <StatusPill status={r.verification} />,
            },
          ]}
        />
      </div>
    </>
  );
}
