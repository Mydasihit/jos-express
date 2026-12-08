import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { parkListStaffFn } from "@/lib/drivers.functions";

export const Route = createFileRoute("/park/staff")({
  component: ParkStaff,
});

function ParkStaff() {
  const list = useServerFn(parkListStaffFn);
  const { data = [] } = useQuery({ queryKey: ["park", "staff"], queryFn: () => list() });
  return (
    <>
      <PageHeader title="Park staff" subtitle="Counter agents, loaders, supervisors" />
      <div className="p-6">
        <DataTable
          rows={data}
          empty="No staff added yet."
          columns={[
            {
              key: "name",
              label: "Name",
              render: (r) => <span className="font-semibold">{r.full_name || "—"}</span>,
            },
            { key: "role", label: "Role", render: (r) => r.staff_role },
            { key: "phone", label: "Phone", render: (r) => r.phone || "—" },
            { key: "park", label: "Park", render: (r) => r.park_name || "—" },
            { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
          ]}
        />
      </div>
    </>
  );
}
