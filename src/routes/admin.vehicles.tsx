import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { FormField } from "@/components/form-field";
import { CarSeatMap } from "@/components/car-seat-map";
import {
  adminDeleteVehicleFn,
  adminFleetFn,
  adminUpsertVehicleFn,
  type VehicleRow,
  type VehicleStatus,
} from "@/lib/fleet.functions";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/admin/vehicles")({
  head: () => privatePage("Vehicles"),
  component: VehiclesPage,
});

// Common Nigerian intercity vehicles: total passenger seats and layout.
const PRESETS = [
  { type: "Car", capacity: 4, front: 1, perRow: 3, hint: "5-seater: 1 front, 3 back" },
  { type: "Sienna", capacity: 7, front: 1, perRow: 3, hint: "1 front, two rows of 3" },
  { type: "Hiace bus", capacity: 14, front: 2, perRow: 3, hint: "2 front, rows of 3" },
  { type: "Coaster bus", capacity: 26, front: 2, perRow: 4, hint: "2 front, rows of 4" },
] as const;

const STATUS_LABEL: Record<VehicleStatus, string> = {
  verified: "In service",
  pending: "Pending check",
  maintenance: "Off road",
};

type Form = {
  id?: string;
  plate: string;
  type: string;
  make_model: string;
  capacity: number;
  front_seats: number;
  seats_per_row: number;
  status: VehicleStatus;
  park_id: string;
  notes: string;
};

const blank = (): Form => ({
  plate: "",
  type: "Car",
  make_model: "",
  capacity: 4,
  front_seats: 1,
  seats_per_row: 3,
  status: "verified",
  park_id: "",
  notes: "",
});

function VehiclesPage() {
  const qc = useQueryClient();
  const fleetFn = useServerFn(adminFleetFn);
  const upsert = useServerFn(adminUpsertVehicleFn);
  const remove = useServerFn(adminDeleteVehicleFn);
  const { data, error, isLoading } = useQuery({
    queryKey: ["admin", "fleet"],
    queryFn: () => fleetFn(),
  });
  const [form, setForm] = useState<Form | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "fleet"] });

  const save = useMutation({
    mutationFn: (f: Form) =>
      upsert({
        data: {
          ...f,
          make_model: f.make_model || null,
          park_id: f.park_id || null,
          notes: f.notes || null,
        },
      }),
    onSuccess: (r, f) => {
      setForm(null);
      refresh();
      toast.success(
        f.id
          ? `Vehicle updated${r.departuresUpdated ? `; ${r.departuresUpdated} upcoming departure${r.departuresUpdated === 1 ? "" : "s"} now have ${f.capacity} seats` : ""}`
          : "Vehicle added",
      );
    },
    onError: (e: Error) => toast.error(`Couldn't save the vehicle: ${e.message}`),
  });
  const del = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      refresh();
      toast.success("Vehicle deleted");
    },
    onError: (e: Error) => toast.error(`Couldn't delete: ${e.message}`),
  });

  const rows = data?.vehicles ?? [];
  const fromRow = (r: VehicleRow): Form => ({
    id: r.id,
    plate: r.plate,
    type: r.type,
    make_model: r.make_model ?? "",
    capacity: r.capacity,
    front_seats: r.front_seats,
    seats_per_row: r.seats_per_row,
    status: r.status,
    park_id: r.park_id ?? "",
    notes: r.notes ?? "",
  });
  const n = (v: string) => Math.max(0, parseInt(v) || 0);

  return (
    <>
      <PageHeader
        title="Vehicles"
        subtitle="Every vehicle you run, its seats and layout. Departures use its seat map."
        actions={
          <button
            onClick={() => setForm(form && !form.id ? null : blank())}
            className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> New vehicle
          </button>
        }
      />
      <div className="p-6">
        {form && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(form);
            }}
            className="mb-6 grid gap-6 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 lg:grid-cols-[1fr_auto]"
          >
            <div className="grid content-start gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between sm:col-span-2">
                <h2 className="text-sm font-semibold">
                  {form.id ? `Edit ${form.plate}` : "New vehicle"}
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
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.type}
                    type="button"
                    title={p.hint}
                    onClick={() =>
                      setForm({
                        ...form,
                        type: p.type,
                        capacity: p.capacity,
                        front_seats: p.front,
                        seats_per_row: p.perRow,
                      })
                    }
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${form.type === p.type ? "border-primary bg-card text-primary" : "border-border bg-card/60"}`}
                  >
                    {p.type} · {p.capacity} seats
                  </button>
                ))}
              </div>
              <FormField label="Plate number">
                <input
                  required
                  minLength={3}
                  className="input uppercase"
                  placeholder="e.g. JJJ 123 PL"
                  value={form.plate}
                  onChange={(e) => setForm({ ...form, plate: e.target.value })}
                />
              </FormField>
              <FormField label="Type">
                <input
                  required
                  list="vehicle-types"
                  className="input"
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                />
              </FormField>
              <FormField label="Make and model">
                <input
                  className="input"
                  placeholder="e.g. Toyota Corolla 2014"
                  value={form.make_model}
                  onChange={(e) => setForm({ ...form, make_model: e.target.value })}
                />
              </FormField>
              <FormField label="Passenger seats" hint="Not counting the driver.">
                <input
                  required
                  type="number"
                  min={1}
                  max={100}
                  className="input"
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: n(e.target.value) || 1 })}
                />
              </FormField>
              <FormField label="Seats beside the driver">
                <select
                  className="input"
                  value={form.front_seats}
                  onChange={(e) => setForm({ ...form, front_seats: Number(e.target.value) })}
                >
                  {[0, 1, 2, 3].map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Seats per row behind">
                <select
                  className="input"
                  value={form.seats_per_row}
                  onChange={(e) => setForm({ ...form, seats_per_row: Number(e.target.value) })}
                >
                  {[1, 2, 3, 4, 5, 6].map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Status">
                <select
                  className="input"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as VehicleStatus })}
                >
                  <option value="verified">In service</option>
                  <option value="pending">Pending check</option>
                  <option value="maintenance">Off road</option>
                </select>
              </FormField>
              <FormField label="Home park">
                <select
                  className="input"
                  value={form.park_id}
                  onChange={(e) => setForm({ ...form, park_id: e.target.value })}
                >
                  <option value="">None</option>
                  {(data?.parks ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Notes" className="sm:col-span-2">
                <input
                  className="input"
                  placeholder="e.g. AC, roof rack"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </FormField>
              <button
                className="rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:col-span-2"
                disabled={save.isPending}
              >
                {save.isPending ? "Saving…" : form.id ? "Save changes" : "Add vehicle"}
              </button>
            </div>
            <div>
              <p className="mb-2 text-center text-xs font-medium text-muted-foreground">
                Seat map customers will see
              </p>
              <div className="pointer-events-none scale-90">
                <CarSeatMap
                  capacity={Math.min(form.capacity, 100)}
                  taken={[]}
                  picked={[]}
                  onToggle={() => {}}
                  layout={{ front: form.front_seats, perRow: form.seats_per_row }}
                />
              </div>
            </div>
          </form>
        )}
        <datalist id="vehicle-types">
          {PRESETS.map((p) => (
            <option key={p.type} value={p.type} />
          ))}
        </datalist>
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-destructive/10 p-4 text-sm text-destructive"
          >
            Couldn't load vehicles: {(error as Error).message}. Try signing out and back in.
          </p>
        )}
        <DataTable
          rows={rows}
          empty={isLoading ? "Loading…" : error ? "—" : "No vehicles yet. Click New vehicle."}
          columns={[
            {
              key: "plate",
              label: "Vehicle",
              render: (r) => (
                <div>
                  <div className="font-semibold">{r.plate}</div>
                  <div className="text-xs text-muted-foreground">
                    {[r.type, r.make_model].filter(Boolean).join(" · ")}
                  </div>
                </div>
              ),
            },
            {
              key: "seats",
              label: "Seats",
              render: (r) => (
                <div>
                  {r.capacity}
                  <div className="text-xs text-muted-foreground">
                    {r.front_seats} front, rows of {r.seats_per_row}
                  </div>
                </div>
              ),
            },
            { key: "park", label: "Park", render: (r) => r.park_name ?? "—" },
            {
              key: "upcoming",
              label: "Upcoming departures",
              render: (r) => <span className="tabular-nums">{r.upcoming}</span>,
            },
            {
              key: "status",
              label: "Status",
              render: (r) => <StatusPill status={STATUS_LABEL[r.status]} />,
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
                    disabled={del.isPending}
                    onClick={() => {
                      if (window.confirm(`Delete ${r.plate}? This can't be undone.`))
                        del.mutate(r.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-2 py-1 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              ),
            },
          ]}
        />
        <p className="mt-3 text-xs text-muted-foreground">
          Statuses: {Object.values(STATUS_LABEL).join(", ")}. Vehicles on past departures can't be
          deleted; mark them off road instead.
        </p>
      </div>
    </>
  );
}
