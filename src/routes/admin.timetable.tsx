import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Pencil, Plus, RefreshCw, X } from "lucide-react";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { FormField } from "@/components/form-field";
import {
  adminGenerateTripsFn,
  adminSchedulesFn,
  adminTripsFn,
  adminUpsertScheduleFn,
  type Schedule,
} from "@/lib/trips-admin.functions";
import { RULES, clockLabel, lagosToday } from "@/lib/pilot.config";
import { formatNGN } from "@/lib/format";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/admin/timetable")({
  head: () => privatePage("Timetable"),
  component: TimetablePage,
});

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Form = {
  id?: string;
  route_id: string;
  park_id: string;
  weekdays: number[];
  depart_time: string;
  fare: number;
  capacity: number;
  vehicle_id: string;
  driver_id: string;
  guaranteed: boolean;
  dropoff_point: string;
  active: boolean;
  starts_on: string;
  ends_on: string;
};

const blank = (): Form => ({
  route_id: "",
  park_id: "",
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  depart_time: "09:00",
  fare: RULES.fare,
  capacity: RULES.capacity,
  vehicle_id: "",
  driver_id: "",
  guaranteed: true,
  dropoff_point: "",
  active: true,
  starts_on: lagosToday(),
  ends_on: "",
});

const daysText = (w: number[]) =>
  w.length === 7
    ? "Every day"
    : w.join() === "1,2,3,4,5"
      ? "Weekdays"
      : w.join() === "0,6"
        ? "Weekends"
        : w.map((d) => DAYS[d]).join(", ");

function TimetablePage() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminSchedulesFn);
  const optsFn = useServerFn(adminTripsFn);
  const upsert = useServerFn(adminUpsertScheduleFn);
  const gen = useServerFn(adminGenerateTripsFn);
  const {
    data = [],
    error,
    isLoading,
  } = useQuery({
    queryKey: ["admin", "schedules"],
    queryFn: () => listFn(),
  });
  // Reuse the departures query for routes, parks, vehicles and drivers.
  const opts = useQuery({
    queryKey: ["admin", "trip-options"],
    queryFn: () => optsFn({ data: { from: lagosToday(), to: lagosToday() } }),
  });
  const [form, setForm] = useState<Form | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin", "schedules"] });
    qc.invalidateQueries({ queryKey: ["admin", "trips"] });
  };

  const save = useMutation({
    mutationFn: (f: Form) =>
      upsert({
        data: {
          ...f,
          park_id: f.park_id || null,
          vehicle_id: f.vehicle_id || null,
          driver_id: f.driver_id || null,
          dropoff_point: f.dropoff_point || null,
          ends_on: f.ends_on || null,
        },
      }),
    onSuccess: (r) => {
      setForm(null);
      refresh();
      const bits = [
        r.created ? `${r.created} new departure${r.created === 1 ? "" : "s"} created` : null,
        r.updated ? `${r.updated} updated` : null,
        r.retired ? `${r.retired} empty one${r.retired === 1 ? "" : "s"} removed from sale` : null,
        r.keptWithBookings
          ? `${r.keptWithBookings} with bookings left as they were (edit those on Departures)`
          : null,
      ].filter(Boolean);
      toast.success(`Timetable saved. ${bits.join("; ") || "No departures changed."}`);
    },
    onError: (e: Error) => toast.error(`Couldn't save: ${e.message}`),
  });
  const run = useMutation({
    mutationFn: () => gen(),
    onSuccess: (r) => {
      refresh();
      toast.success(
        r.created
          ? `${r.created} departure${r.created === 1 ? "" : "s"} created`
          : "Already up to date",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const o = opts.data;
  const fromRow = (s: Schedule): Form => ({
    id: s.id,
    route_id: s.route_id,
    park_id: s.park_id ?? "",
    weekdays: s.weekdays,
    depart_time: s.depart_time,
    fare: s.fare,
    capacity: s.capacity,
    vehicle_id: s.vehicle_id ?? "",
    driver_id: s.driver_id ?? "",
    guaranteed: s.guaranteed,
    dropoff_point: s.dropoff_point ?? "",
    active: s.active,
    starts_on: s.starts_on,
    ends_on: s.ends_on ?? "",
  });

  return (
    <>
      <PageHeader
        title="Timetable"
        subtitle={`Regular departures. Each night, departures are created ${RULES.scheduleDaysAhead} days ahead (change this in Settings).`}
        actions={
          <div className="flex gap-2">
            <button
              onClick={() => run.mutate()}
              disabled={run.isPending}
              className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-sm font-semibold disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${run.isPending ? "animate-spin" : ""}`} /> Create now
            </button>
            <button
              onClick={() => setForm(form && !form.id ? null : blank())}
              className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
            >
              <Plus className="h-4 w-4" /> New timetable entry
            </button>
          </div>
        }
      />
      <div className="p-6">
        {form && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!form.route_id) return toast.error("Pick a route");
              save.mutate(form);
            }}
            className="mb-6 grid gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="flex items-center justify-between sm:col-span-2 lg:col-span-4">
              <h2 className="text-sm font-semibold">
                {form.id ? "Edit timetable entry" : "New timetable entry"}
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
            <FormField label="Route">
              <select
                required
                className="input"
                value={form.route_id}
                onChange={(e) => {
                  const r = o?.routes.find((x) => x.id === e.target.value);
                  setForm({ ...form, route_id: e.target.value, fare: r?.base_fare ?? form.fare });
                }}
              >
                <option value="">Choose…</option>
                {(o?.routes ?? [])
                  .filter((r) => r.active || r.id === form.route_id)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.origin} → {r.destination}
                    </option>
                  ))}
              </select>
            </FormField>
            <FormField label="Departure time (Lagos)">
              <input
                type="time"
                required
                className="input"
                value={form.depart_time}
                onChange={(e) => setForm({ ...form, depart_time: e.target.value })}
              />
            </FormField>
            <FormField label="Fare per seat (₦)">
              <input
                type="number"
                min={0}
                className="input"
                value={form.fare}
                onChange={(e) => setForm({ ...form, fare: Number(e.target.value) || 0 })}
              />
            </FormField>
            <FormField label="Park">
              <select
                className="input"
                value={form.park_id}
                onChange={(e) => setForm({ ...form, park_id: e.target.value })}
              >
                <option value="">None</option>
                {(o?.parks ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </FormField>
            <fieldset className="sm:col-span-2 lg:col-span-4">
              <legend className="text-xs font-medium text-muted-foreground">Runs on</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {DAYS.map((d, i) => {
                  const on = form.weekdays.includes(i);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setForm({
                          ...form,
                          weekdays: on
                            ? form.weekdays.filter((x) => x !== i)
                            : [...form.weekdays, i].sort(),
                        })
                      }
                      className={`h-9 w-12 rounded-lg border text-xs font-semibold ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <FormField label="Vehicle" hint="Sets the seat count.">
              <select
                className="input"
                value={form.vehicle_id}
                onChange={(e) => {
                  const v = o?.vehicles.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    vehicle_id: e.target.value,
                    capacity: v ? v.capacity : form.capacity,
                  });
                }}
              >
                <option value="">Not assigned</option>
                {(o?.vehicles ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate} · {v.type}, {v.capacity} seats
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Passenger seats">
              <input
                type="number"
                min={1}
                max={100}
                className="input"
                disabled={!!form.vehicle_id}
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) || 1 })}
              />
            </FormField>
            <FormField label="Driver">
              <select
                className="input"
                value={form.driver_id}
                onChange={(e) => setForm({ ...form, driver_id: e.target.value })}
              >
                <option value="">Not assigned</option>
                {(o?.drivers ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name || "Unnamed driver"}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Drop-off point" hint="Blank = the route's usual one.">
              <input
                className="input"
                value={form.dropoff_point}
                onChange={(e) => setForm({ ...form, dropoff_point: e.target.value })}
              />
            </FormField>
            <FormField label="Starts on">
              <input
                type="date"
                required
                className="input"
                value={form.starts_on}
                onChange={(e) => setForm({ ...form, starts_on: e.target.value })}
              />
            </FormField>
            <FormField label="Ends on (optional)">
              <input
                type="date"
                className="input"
                min={form.starts_on}
                value={form.ends_on}
                onChange={(e) => setForm({ ...form, ends_on: e.target.value })}
              />
            </FormField>
            <div className="grid content-end gap-2 text-sm sm:col-span-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.guaranteed}
                  onChange={(e) => setForm({ ...form, guaranteed: e.target.checked })}
                />
                Guaranteed (leaves even if not full)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                />
                Active (keeps creating departures)
              </label>
            </div>
            <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4">
              Saving updates upcoming departures from this entry that have no bookings. Departures
              with bookings stay as they are; change those on the{" "}
              <Link to="/admin/trips" className="font-medium text-foreground underline">
                Departures
              </Link>{" "}
              page.
            </p>
            <button
              className="rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:col-span-2 lg:col-span-4"
              disabled={save.isPending || form.weekdays.length === 0}
            >
              {save.isPending ? "Saving…" : form.id ? "Save changes" : "Add to timetable"}
            </button>
          </form>
        )}
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-destructive/10 p-4 text-sm text-destructive"
          >
            Couldn't load the timetable: {(error as Error).message}. Try signing out and back in.
          </p>
        )}
        <DataTable
          rows={data}
          empty={
            isLoading
              ? "Loading…"
              : error
                ? "—"
                : "No timetable yet. Add one, e.g. Jos → Abuja at 9:00 every day."
          }
          columns={[
            {
              key: "route",
              label: "Departure",
              render: (s) => (
                <div>
                  <div className="font-semibold">
                    {clockLabel(s.depart_time)} · {s.route_label}
                  </div>
                  <div className="text-xs text-muted-foreground">{daysText(s.weekdays)}</div>
                </div>
              ),
            },
            {
              key: "fare",
              label: "Fare · seats",
              render: (s) => `${formatNGN(s.fare)} · ${s.capacity}`,
            },
            {
              key: "dates",
              label: "Runs",
              render: (s) => `From ${s.starts_on}${s.ends_on ? ` to ${s.ends_on}` : ""}`,
            },
            {
              key: "upcoming",
              label: "Upcoming departures",
              render: (s) => <span className="tabular-nums">{s.upcoming}</span>,
            },
            {
              key: "status",
              label: "Status",
              render: (s) => <StatusPill status={s.active ? "Active" : "Inactive"} />,
            },
            {
              key: "actions",
              label: "",
              render: (s) => (
                <div className="flex justify-end">
                  <button
                    onClick={() => setForm(fromRow(s))}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium hover:bg-muted"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                </div>
              ),
            },
          ]}
        />
        <p className="mt-3 text-xs text-muted-foreground">
          To stop an entry, edit it and untick Active; its empty upcoming departures come off sale.
        </p>
      </div>
    </>
  );
}
