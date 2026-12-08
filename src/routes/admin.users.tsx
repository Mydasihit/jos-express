import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable } from "@/components/role-shell";
import { adminListUsersFn } from "@/lib/admin.functions";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/admin/users")({
  component: AdminUsers,
});

function AdminUsers() {
  const list = useServerFn(adminListUsersFn);
  const { data = [] } = useQuery({ queryKey: ["admin", "users"], queryFn: () => list() });
  return (
    <>
      <PageHeader title="Users" subtitle="All platform accounts" />
      <div className="p-6">
        <DataTable
          rows={data}
          empty="No users yet."
          columns={[
            {
              key: "name",
              label: "Name",
              render: (r) => <span className="font-semibold">{r.full_name || "—"}</span>,
            },
            { key: "email", label: "Email", render: (r) => r.email || "—" },
            { key: "phone", label: "Phone", render: (r) => r.phone || "—" },
            {
              key: "roles",
              label: "Roles",
              render: (r) => (r.roles.length ? r.roles.join(", ") : "passenger"),
            },
            {
              key: "joined",
              label: "Joined",
              render: (r) => formatDate(r.created_at, { dateStyle: "medium" }),
            },
          ]}
        />
      </div>
    </>
  );
}
