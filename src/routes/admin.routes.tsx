import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { FormField } from "@/components/form-field";
import { adminListRoutesFn, adminUpsertRouteFn } from "@/lib/parks.functions";
import { formatNGN } from "@/lib/format";
import { RULES } from "@/lib/pilot.config";
import { privatePage } from "@/lib/seo";
import { Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/routes")({
  head: () => privatePage("Routes"),
  component: AdminRoutes,
});

type Form = {
  id?: string;
  origin: string;
  destination: string;
  base_fare: number;
  booking_fee: string; // "" = business default
  duration_hrs: string;
  distance_km: string;
  default_dropoff: string;
  active: boolean;
  withReturn: boolean;
};

const blank = (): Form => ({
  origin: "",
  destination: "",
  base_fare: RULES.fare,
  booking_fee: "",
  duration_hrs: "",
  distance_km: "",
  default_dropoff: "",
  active: true,
  withReturn: true,
});

const numOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

function AdminRoutes() {
  const qc = useQueryClient();
  const list = useServerFn(adminListRoutesFn);
  const upsert = useServerFn(adminUpsertRouteFn);
  const {
    data = [],
    error: listError,
    isLoading,
  } = useQuery({ queryKey: ["admin", "routes"], queryFn: () => list() });
  const [form, setForm] = useState<Form | null>(null);
  const cities = [...new Set(data.flatMap((r) => [r.origin, r.destination]))].sort();
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "routes"] });

  const toPayload = (f: Form) => ({
    id: f.id,
    origin: f.origin,
    destination: f.destination,
    base_fare: f.base_fare,
    booking_fee: numOrNull(f.booking_fee),
    duration_hrs: numOrNull(f.duration_hrs),
    distance_km: numOrNull(f.distance_km),
    default_dropoff: f.default_dropoff.trim() || null,
    active: f.active,
    withReturn: f.id ? false : f.withReturn,
  });

  const save = useMutation({
    mutationFn: (f: Form) => upsert({ data: toPayload(f) }),
    onSuccess: (r, f) => {
      setForm(null);
      refresh();
      toast.success(
        f.id ? "Route updated" : r.returnCreated ? "Route and return route added" : "Route added",
      );
    },
    onError: (e: Error) => toast.error(`Couldn't save the route: ${e.message}`),
  });
  const toggle = useMutation({
    mutationFn: (f: Form) => upsert({ data: toPayload(f) }),
    onSuccess: (_r, f) => {
      refresh();
      toast.success(`${f.origin} → ${f.destination} ${f.active ? "is on sale" : "is off sale"}`);
    },
    onError: (e: Error) => toast.error(`Couldn't change the route: ${e.message}`),
  });

  const fromRow = (r: (typeof data)[number]): Form => ({
    id: r.id,
    origin: r.origin,
    destination: r.destination,
    base_fare: r.base_fare,
    booking_fee: r.booking_fee == null ? "" : String(r.booking_fee),
    duration_hrs: r.duration_hrs == null ? "" : String(r.duration_hrs),
    distance_km: r.distance_km == null ? "" : String(r.distance_km),
    default_dropoff: r.default_dropoff ?? "",
    active: r.active,
    withReturn: false,
  });

  const editing = !!form?.id;
  return (
    <>
      <PageHeader
        title="Routes"
        subtitle="Any city pair. Routes on sale appear in search and get their own pages."
        actions={
          <button
            onClick={() => setForm(form && !form.id ? null : blank())}
            className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> New route
          </button>
        }
      />
      <div className="p-6">
        <datalist id="route-cities">
          {cities.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {form && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(form);
            }}
            className="mb-6 grid gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="flex items-center justify-between sm:col-span-2 lg:col-span-4">
              <h2 className="text-sm font-semibold">
                {editing ? `Edit ${form.origin} → ${form.destination}` : "New route"}
              </h2>
              <button
                type="button"
                onClick={() => setForm(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-background"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <FormField label="From">
              <input
                required
                minLength={2}
                list="route-cities"
                className="input"
                placeholder="e.g. Jos"
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
              />
            </FormField>
            <FormField label="To">
              <input
                required
                minLength={2}
                list="route-cities"
                className="input"
                placeholder="e.g. Kaduna"
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
              />
            </FormField>
            <FormField label="Fare per seat (₦)" hint="Default for new departures.">
              <input
                required
                type="number"
                min={0}
                className="input"
                value={form.base_fare}
                onChange={(e) => setForm({ ...form, base_fare: Number(e.target.value) || 0 })}
              />
            </FormField>
            <FormField
              label="Booking fee per seat (₦)"
              hint={`Blank = default (${formatNGN(RULES.bookingFee)}). Included in the fare.`}
            >
              <input
                type="number"
                min={0}
                className="input"
                value={form.booking_fee}
                onChange={(e) => setForm({ ...form, booking_fee: e.target.value })}
              />
            </FormField>
            <FormField label="Journey time (hours)">
              <input
                type="number"
                step="0.5"
                min={0.5}
                className="input"
                value={form.duration_hrs}
                onChange={(e) => setForm({ ...form, duration_hrs: e.target.value })}
              />
            </FormField>
            <FormField label="Distance (km)">
              <input
                type="number"
                min={1}
                className="input"
                value={form.distance_km}
                onChange={(e) => setForm({ ...form, distance_km: e.target.value })}
              />
            </FormField>
            <FormField label="Usual drop-off" hint="Shown on tickets if a departure has none.">
              <input
                className="input"
                placeholder="e.g. Jabi"
                value={form.default_dropoff}
                onChange={(e) => setForm({ ...form, default_dropoff: e.target.value })}
              />
            </FormField>
            <div className="grid content-end gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                />
                On sale
              </label>
              {!editing && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.withReturn}
                    onChange={(e) => setForm({ ...form, withReturn: e.target.checked })}
                  />
                  Also add the return route
                </label>
              )}
            </div>
            <button
              className="rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:col-span-2 lg:col-span-4"
              disabled={save.isPending}
            >
              {save.isPending ? "Saving…" : editing ? "Save changes" : "Add route"}
            </button>
          </form>
        )}
        {listError && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-destructive/10 p-4 text-sm text-destructive"
          >
            Couldn't load routes: {(listError as Error).message}. Try signing out and back in.
          </p>
        )}
        <DataTable
          rows={data}
          empty={isLoading ? "Loading…" : listError ? "—" : "No routes yet. Click New route."}
          columns={[
            {
              key: "route",
              label: "Route",
              render: (r) => (
                <div>
                  <div className="font-semibold">
                    {r.origin} → {r.destination}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {[
                      r.duration_hrs ? `${r.duration_hrs} h` : null,
                      r.distance_km ? `${r.distance_km} km` : null,
                      r.default_dropoff ? `drop-off ${r.default_dropoff}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No details yet"}
                  </div>
                </div>
              ),
            },
            {
              key: "fare",
              label: "Fare",
              render: (r) => (
                <div>
                  {formatNGN(r.base_fare)}
                  <div className="text-xs text-muted-foreground">
                    fee {formatNGN(r.booking_fee ?? RULES.bookingFee)}
                    {r.booking_fee == null ? " (default)" : ""}
                  </div>
                </div>
              ),
            },
            {
              key: "deps",
              label: "Departures",
              render: (r) => <span className="tabular-nums">{r.departures}</span>,
            },
            {
              key: "active",
              label: "Status",
              render: (r) => <StatusPill status={r.active ? "Active" : "Off sale"} />,
            },
            {
              key: "actions",
              label: "",
              render: (r) => (
                <div className="flex justify-end gap-1">
                  <button
                    onClick={() => setForm(fromRow(r))}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium hover:bg-muted"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate({ ...fromRow(r), active: !r.active })}
                    className="rounded-lg border border-border px-2 py-1 text-xs font-medium hover:bg-muted disabled:opacity-60"
                  >
                    {r.active ? "Take off sale" : "Put on sale"}
                  </button>
                </div>
              ),
            },
          ]}
        />
      </div>
    </>
  );
}
