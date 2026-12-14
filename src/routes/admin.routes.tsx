import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { adminListRoutesFn, adminUpsertRouteFn } from "@/lib/parks.functions";
import { formatNGN, CITIES } from "@/lib/format";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { PILOT } from "@/lib/pilot.config";

export const Route = createFileRoute("/admin/routes")({
  component: AdminRoutes,
});

function AdminRoutes() {
  const qc = useQueryClient();
  const list = useServerFn(adminListRoutesFn);
  const upsert = useServerFn(adminUpsertRouteFn);
  const { data = [] } = useQuery({ queryKey: ["admin", "routes"], queryFn: () => list() });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    origin: "Jos",
    destination: "Abuja",
    base_fare: PILOT.fare as number,
    duration_hrs: 4,
  });
  const mut = useMutation({
    mutationFn: () => upsert({ data: { ...form, active: true } }),
    onSuccess: () => {
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["admin", "routes"] });
      toast.success("Route saved");
    },
    onError: (e: Error) => toast.error(`Couldn't save the route: ${e.message}`),
  });
  return (
    <>
      <PageHeader
        title="Routes"
        subtitle="Catalogue of supported corridors"
        actions={
          <button
            onClick={() => setOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> New route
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
            className="mb-6 grid gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 lg:grid-cols-4"
          >
            <FormField label="From">
              <select
                className="input"
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
              >
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </FormField>
            <FormField label="To">
              <select
                className="input"
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
              >
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Base fare per seat (₦)">
              <input
                className="input"
                type="number"
                min={0}
                value={form.base_fare}
                onChange={(e) => setForm({ ...form, base_fare: parseInt(e.target.value) || 0 })}
              />
            </FormField>
            <FormField label="Journey time (hours)">
              <input
                className="input"
                type="number"
                step="0.5"
                min={0}
                value={form.duration_hrs}
                onChange={(e) =>
                  setForm({ ...form, duration_hrs: parseFloat(e.target.value) || 0 })
                }
              />
            </FormField>
            <button
              className="lg:col-span-4 rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              disabled={mut.isPending}
            >
              {mut.isPending ? "Saving…" : "Save route"}
            </button>
          </form>
        )}
        <DataTable
          rows={data}
          empty="No routes yet. Add one to start scheduling trips."
          columns={[
            {
              key: "name",
              label: "Route",
              render: (r) => (
                <span className="font-semibold">
                  {r.origin} → {r.destination}
                </span>
              ),
            },
            {
              key: "dur",
              label: "Duration",
              render: (r) => (r.duration_hrs ? `${r.duration_hrs}h` : "—"),
            },
            { key: "fare", label: "Base fare", render: (r) => formatNGN(r.base_fare) },
            {
              key: "status",
              label: "Status",
              render: (r) => <StatusPill status={r.active ? "Active" : "Suspended"} />,
            },
          ]}
        />
      </div>
    </>
  );
}
