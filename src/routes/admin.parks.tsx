import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { adminListParksFn, adminUpsertParkFn } from "@/lib/parks.functions";
import { Plus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/parks")({
  component: AdminParks,
});

function AdminParks() {
  const qc = useQueryClient();
  const list = useServerFn(adminListParksFn);
  const upsert = useServerFn(adminUpsertParkFn);
  const {
    data = [],
    error: listError,
    isLoading,
  } = useQuery({ queryKey: ["admin", "parks"], queryFn: () => list() });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", address: "", manager_name: "", phone: "" });
  const mut = useMutation({
    mutationFn: () => upsert({ data: { ...form, status: "approved" as const } }),
    onSuccess: () => {
      setOpen(false);
      setForm({ name: "", address: "", manager_name: "", phone: "" });
      qc.invalidateQueries({ queryKey: ["admin", "parks"] });
      toast.success("Park saved");
    },
    onError: (e: Error) => toast.error(`Couldn't save the park: ${e.message}`),
  });
  return (
    <>
      <PageHeader
        title="Transport parks"
        subtitle="Approve, suspend or audit parks"
        actions={
          <button
            onClick={() => setOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> New park
          </button>
        }
      />
      <div className="p-6">
        {open && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mut.mutate();
            }}
            className="mb-6 grid gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 lg:grid-cols-2"
          >
            <input
              required
              className="input"
              placeholder="Name (e.g. Jos Main Park)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <input
              required
              className="input"
              placeholder="Address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
            <input
              className="input"
              placeholder="Manager name"
              value={form.manager_name}
              onChange={(e) => setForm({ ...form, manager_name: e.target.value })}
            />
            <input
              className="input"
              placeholder="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <button
              className="lg:col-span-2 rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              disabled={mut.isPending}
            >
              {mut.isPending ? "Saving…" : "Save park"}
            </button>
          </form>
        )}
        {listError && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-destructive/10 p-4 text-sm text-destructive"
          >
            Couldn't load parks: {(listError as Error).message}. Try signing out and back in.
          </p>
        )}
        <DataTable
          rows={data}
          empty={
            isLoading ? "Loading…" : listError ? "—" : "No parks yet. Click New park to add one."
          }
          columns={[
            {
              key: "name",
              label: "Park",
              render: (r) => <span className="font-semibold">{r.name}</span>,
            },
            { key: "addr", label: "Address", render: (r) => r.address },
            { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
          ]}
        />
      </div>
    </>
  );
}
