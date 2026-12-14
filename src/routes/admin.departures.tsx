import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader } from "@/components/role-shell";
import {
  adminSchedulerOptionsFn,
  adminEnsurePilotBasicsFn,
  adminScheduleDeparturesFn,
} from "@/lib/pilot.functions";
import { RULES, addDays, lagosToday, cutoffLabel } from "@/lib/pilot.config";
import { formatNGN } from "@/lib/format";
import { CalendarPlus, CheckCircle2, Loader2, Rocket } from "lucide-react";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/admin/departures")({
  head: () => privatePage("Add departures"),
  component: DeparturesPage,
});

function DeparturesPage() {
  const qc = useQueryClient();
  const optionsFn = useServerFn(adminSchedulerOptionsFn);
  const ensureFn = useServerFn(adminEnsurePilotBasicsFn);
  const scheduleFn = useServerFn(adminScheduleDeparturesFn);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "scheduler-options"],
    queryFn: () => optionsFn(),
  });

  const [parkName, setParkName] = useState("Ngo Talatu Jang Park");
  const [parkAddress, setParkAddress] = useState("Jos, Plateau State");
  const ensure = useMutation({
    mutationFn: () => ensureFn({ data: { parkName, parkAddress } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "scheduler-options"] }),
  });

  const [form, setForm] = useState({
    routeId: "",
    parkId: "",
    startDate: addDays(lagosToday(), 1),
    days: 30,
    time: "09:00",
    fare: RULES.fare as number,
    capacity: RULES.capacity as number,
    guaranteed: true,
    dropoffPoint: "",
    vehicleId: "",
    driverId: "",
  });

  // Default to Jos → Abuja and the first approved park once options load.
  useEffect(() => {
    if (!data) return;
    setForm((f) => ({
      ...f,
      routeId:
        f.routeId ||
        (data.routes.find((r: any) => r.origin === "Jos" && r.destination === "Abuja") as any)
          ?.id ||
        "",
      parkId: f.parkId || (data.parks.find((p: any) => p.status === "approved") as any)?.id || "",
    }));
  }, [data]);

  const schedule = useMutation({
    mutationFn: () =>
      scheduleFn({
        data: {
          ...form,
          parkId: form.parkId || null,
          dropoffPoint: form.dropoffPoint || undefined,
          vehicleId: form.vehicleId || null,
          driverId: form.driverId || null,
        },
      }),
  });

  const routes = (data?.routes ?? []) as any[];
  const parks = (data?.parks ?? []) as any[];
  const vehicles = data?.vehicles ?? [];
  const drivers = data?.drivers ?? [];
  const needsBasics = !isLoading && !error && (routes.length === 0 || parks.length === 0);
  const endDate = addDays(form.startDate, Math.max(0, form.days - 1));

  return (
    <>
      <PageHeader
        title="Add departures"
        subtitle="One-off or a run of days. For regular departures, use the Timetable."
      />
      <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
        {error && (
          <div className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
            {(error as Error).message === "Forbidden"
              ? "You need the Super Admin role for this page."
              : (error as Error).message}
          </div>
        )}

        {needsBasics && (
          <div className="rounded-2xl bg-card p-5 shadow-card">
            <h2 className="flex items-center gap-2 font-display text-base font-bold">
              <Rocket className="h-4 w-4 text-primary" /> Quick setup: Jos ⇄ Abuja
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Creates the Jos ⇄ Abuja routes and your main park.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-muted-foreground">
                Park name
                <input
                  className="input mt-1"
                  value={parkName}
                  onChange={(e) => setParkName(e.target.value)}
                />
              </label>
              <label className="text-xs text-muted-foreground">
                Park address
                <input
                  className="input mt-1"
                  value={parkAddress}
                  onChange={(e) => setParkAddress(e.target.value)}
                />
              </label>
            </div>
            {ensure.isError && (
              <p className="mt-2 text-xs text-destructive">{(ensure.error as Error).message}</p>
            )}
            <button
              onClick={() => ensure.mutate()}
              disabled={ensure.isPending}
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {ensure.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}{" "}
              Create routes and park
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            schedule.mutate();
          }}
          className="space-y-4 rounded-2xl bg-card p-5 shadow-card"
        >
          <h2 className="flex items-center gap-2 font-display text-base font-bold">
            <CalendarPlus className="h-4 w-4 text-primary" /> Schedule departures
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-muted-foreground">
              Route
              <select
                className="input mt-1"
                value={form.routeId}
                onChange={(e) => {
                  const r = routes.find((x) => x.id === e.target.value);
                  setForm({ ...form, routeId: e.target.value, fare: r?.base_fare ?? form.fare });
                }}
                required
              >
                <option value="">Choose…</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.origin} → {r.destination}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              Park
              <select
                className="input mt-1"
                value={form.parkId}
                onChange={(e) => setForm({ ...form, parkId: e.target.value })}
              >
                <option value="">None</option>
                {parks.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.status !== "approved" ? ` (${p.status})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              Vehicle
              <select
                className="input mt-1"
                value={form.vehicleId}
                onChange={(e) => {
                  const v = vehicles.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    vehicleId: e.target.value,
                    capacity: v ? v.capacity : form.capacity,
                  });
                }}
              >
                <option value="">Not assigned yet</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate} · {v.type}, {v.capacity} seats
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              Driver
              <select
                className="input mt-1"
                value={form.driverId}
                onChange={(e) => {
                  const d = drivers.find((x) => x.id === e.target.value);
                  const v = d?.default_vehicle_id
                    ? vehicles.find((x) => x.id === d.default_vehicle_id)
                    : undefined;
                  setForm({
                    ...form,
                    driverId: e.target.value,
                    ...(v && !form.vehicleId ? { vehicleId: v.id, capacity: v.capacity } : {}),
                  });
                }}
              >
                <option value="">Not assigned yet</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name || "Unnamed driver"}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              First day
              <input
                type="date"
                className="input mt-1"
                value={form.startDate}
                min={lagosToday()}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                required
              />
            </label>
            <label className="text-xs text-muted-foreground">
              Number of days
              <input
                type="number"
                className="input mt-1"
                min={1}
                max={60}
                value={form.days}
                onChange={(e) => setForm({ ...form, days: parseInt(e.target.value) || 1 })}
              />
            </label>
            <label className="text-xs text-muted-foreground">
              Departure time (Lagos)
              <input
                type="time"
                className="input mt-1"
                value={form.time}
                onChange={(e) => setForm({ ...form, time: e.target.value })}
                required
              />
            </label>
            <label className="text-xs text-muted-foreground">
              Fare per seat (₦)
              <input
                type="number"
                className="input mt-1"
                min={500}
                step={500}
                value={form.fare}
                onChange={(e) => setForm({ ...form, fare: parseInt(e.target.value) || 0 })}
              />
            </label>
            <label className="text-xs text-muted-foreground">
              Passenger seats {form.vehicleId ? "(from the vehicle)" : "per vehicle"}
              <input
                type="number"
                className="input mt-1"
                min={1}
                max={100}
                disabled={!!form.vehicleId}
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: parseInt(e.target.value) || 1 })}
              />
            </label>
            <label className="text-xs text-muted-foreground">
              Drop-off point (blank = the route's usual one)
              <input
                className="input mt-1"
                placeholder="e.g. Jabi Motor Park"
                value={form.dropoffPoint}
                onChange={(e) => setForm({ ...form, dropoffPoint: e.target.value })}
              />
            </label>
          </div>
          <label className="flex min-h-[44px] items-center gap-3 rounded-xl border border-border p-3 text-sm">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={form.guaranteed}
              onChange={(e) => setForm({ ...form, guaranteed: e.target.checked })}
            />
            <span>
              <b>Guaranteed departure</b>
              <span className="block text-xs text-muted-foreground">
                Leaves within {RULES.departureWindowMinutes} minutes of the time, full or not.
                Untick for "departs when full".
              </span>
            </span>
          </label>

          <p className="rounded-xl bg-primary-soft p-3 text-xs text-primary">
            Creates {form.days} departure{form.days === 1 ? "" : "s"} at {form.time},{" "}
            {form.startDate} to {endDate}, at {formatNGN(form.fare)} with {form.capacity} seats
            each. Booking closes at {cutoffLabel()} each one. Days that already have this departure
            are skipped.
          </p>

          {schedule.isError && (
            <p role="alert" className="text-sm text-destructive">
              {(schedule.error as Error).message}
            </p>
          )}
          {schedule.isSuccess && (
            <p className="rounded-xl bg-success/15 p-3 text-sm text-success">
              Created {schedule.data.created} departure{schedule.data.created === 1 ? "" : "s"}
              {schedule.data.skipped
                ? ` (${schedule.data.skipped} skipped: already existed or in the past)`
                : ""}
              .{" "}
              <Link to="/admin/pilot" className="font-semibold underline">
                Open Operations
              </Link>
            </p>
          )}

          <button
            type="submit"
            disabled={schedule.isPending || !form.routeId}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {schedule.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CalendarPlus className="h-4 w-4" />
            )}{" "}
            Create departures
          </button>
        </form>
      </div>
    </>
  );
}
