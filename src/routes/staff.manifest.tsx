import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { Printer, Download, CheckCircle2, Circle, Users, ArmchairIcon } from "lucide-react";
import {
  listManifestTripsFn,
  getManifestFn,
  setPassengerCheckedInFn,
} from "@/lib/manifest.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/staff/manifest")({
  component: StaffManifest,
});

function StaffManifest() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [tripId, setTripId] = useState<string>("");

  const listFn = useServerFn(listManifestTripsFn);
  const detailFn = useServerFn(getManifestFn);
  const toggleFn = useServerFn(setPassengerCheckedInFn);
  const qc = useQueryClient();

  const { data: trips = [], isLoading: tripsLoading } = useQuery({
    queryKey: ["manifest", "trips", date],
    queryFn: () => listFn({ data: { date } }),
  });

  // auto-pick first trip when list changes
  const effectiveTripId =
    tripId && trips.some((t) => t.id === tripId) ? tripId : (trips[0]?.id ?? "");

  const { data: manifest, isLoading: manifestLoading } = useQuery({
    queryKey: ["manifest", "detail", effectiveTripId],
    queryFn: () => detailFn({ data: { tripId: effectiveTripId } }),
    enabled: !!effectiveTripId,
  });

  const toggle = useMutation({
    mutationFn: (vars: { bookingId: string; seatNo: number; checkedIn: boolean }) =>
      toggleFn({ data: vars }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["manifest", "detail", effectiveTripId] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Could not update check-in"),
  });

  const checkedCount = manifest?.passengers.filter((p) => p.checked_in).length ?? 0;
  const passengerRows = useMemo(
    () => (manifest?.passengers ?? []).map((p) => ({ ...p, id: `${p.booking_id}-${p.seat_no}` })),
    [manifest],
  );

  const exportCsv = () => {
    if (!manifest) return;
    const header = ["Seat", "Passenger", "Phone", "Reference", "Channel", "Status", "Checked In"];
    const rows = manifest.passengers.map((p) => [
      p.seat_no,
      p.full_name,
      p.phone ?? "",
      p.reference,
      p.channel,
      p.status,
      p.checked_in ? "Yes" : "No",
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const dt = new Date(manifest.trip.depart_at).toISOString().replace(/[:.]/g, "-");
    const a = document.createElement("a");
    a.href = url;
    a.download = `manifest-${manifest.trip.from}-${manifest.trip.to}-${dt}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader
        title="Manifest"
        subtitle="View, check in, export, and print a passenger manifest"
        actions={
          <div className="flex items-center gap-2 print:hidden">
            <button
              onClick={exportCsv}
              disabled={!manifest}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold disabled:opacity-50"
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <button
              onClick={() => window.print()}
              disabled={!manifest}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              <Printer className="h-4 w-4" /> Print
            </button>
          </div>
        }
      />

      <div className="space-y-6 p-6">
        {/* Trip selector — hidden from print */}
        <div className="grid gap-3 rounded-2xl bg-card p-5 shadow-card sm:grid-cols-[200px,1fr] print:hidden">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Date
            </label>
            <input
              type="date"
              className="input mt-1"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setTripId("");
              }}
            />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Departure
            </label>
            <select
              className="input mt-1"
              value={effectiveTripId}
              onChange={(e) => setTripId(e.target.value)}
              disabled={tripsLoading || trips.length === 0}
            >
              {trips.length === 0 && (
                <option value="">{tripsLoading ? "Loading…" : "No departures on this date"}</option>
              )}
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {new Date(t.depart_at).toLocaleTimeString("en-NG", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  · {t.from} → {t.to} · {t.seats_taken}/{t.capacity}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Manifest header / printable summary */}
        {manifest && (
          <div className="rounded-2xl bg-card p-6 shadow-card print:shadow-none">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-display text-xs uppercase tracking-[0.2em] text-muted-foreground">
                  Jos Express Manifest
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold">
                  {manifest.trip.from} → {manifest.trip.to}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {new Date(manifest.trip.depart_at).toLocaleString("en-NG", {
                    weekday: "long",
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
              <StatusPill status={manifest.trip.status} />
            </div>

            <div className="mt-5 grid gap-4 text-sm sm:grid-cols-4">
              <Row k="Park" v={manifest.trip.park_name ?? "—"} />
              <Row
                k="Vehicle"
                v={
                  manifest.trip.vehicle_plate
                    ? `${manifest.trip.vehicle_plate}${manifest.trip.vehicle_type ? ` · ${manifest.trip.vehicle_type}` : ""}`
                    : "—"
                }
              />
              <Row k="Seats" v={`${manifest.trip.seats_taken}/${manifest.trip.capacity}`} />
              <Row k="Checked in" v={`${checkedCount}/${manifest.passengers.length}`} />
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Stat
                icon={<Users className="h-4 w-4" />}
                label="Passengers"
                value={manifest.passengers.length.toString()}
              />
              <Stat
                icon={<ArmchairIcon className="h-4 w-4" />}
                label="Seats remaining"
                value={Math.max(0, manifest.trip.capacity - manifest.trip.seats_taken).toString()}
              />
              <Stat
                icon={<CheckCircle2 className="h-4 w-4" />}
                label="Check-in rate"
                value={
                  manifest.passengers.length
                    ? `${Math.round((checkedCount / manifest.passengers.length) * 100)}%`
                    : "—"
                }
              />
            </div>
          </div>
        )}

        {/* Passenger list */}
        <div className="rounded-2xl bg-card shadow-card print:shadow-none">
          <DataTable
            rows={passengerRows}
            empty={manifestLoading ? "Loading manifest…" : "No bookings on this departure yet."}
            columns={[
              {
                key: "seat",
                label: "Seat",
                render: (r) => (
                  <span className="font-display text-base font-bold">{r.seat_no}</span>
                ),
              },
              {
                key: "name",
                label: "Passenger",
                render: (r) => <span className="font-semibold">{r.full_name}</span>,
              },
              { key: "phone", label: "Phone", render: (r) => r.phone ?? "—" },
              {
                key: "ref",
                label: "Reference",
                render: (r) => <span className="font-mono text-xs">{r.reference}</span>,
              },
              {
                key: "channel",
                label: "Channel",
                render: (r) => (
                  <span className="text-xs uppercase tracking-wider text-muted-foreground">
                    {r.channel}
                  </span>
                ),
              },
              {
                key: "checkin",
                label: "Check-in",
                render: (r) => (
                  <button
                    onClick={() =>
                      toggle.mutate({
                        bookingId: r.booking_id,
                        seatNo: r.seat_no,
                        checkedIn: !r.checked_in,
                      })
                    }
                    disabled={toggle.isPending}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      r.checked_in
                        ? "bg-success/15 text-success"
                        : "border border-border bg-background text-foreground hover:bg-muted"
                    } print:!bg-transparent print:!text-foreground`}
                  >
                    {r.checked_in ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Circle className="h-3.5 w-3.5" />
                    )}
                    {r.checked_in ? "Checked in" : "Pending"}
                  </button>
                ),
              },
            ]}
          />
        </div>

        <p className="hidden text-center text-xs text-muted-foreground print:block">
          Generated {new Date().toLocaleString("en-NG")} · Jos Express
        </p>
      </div>
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-muted-foreground">{k}</dt>
      <dd className="font-semibold">{v}</dd>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-border/60 bg-background px-4 py-3">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
        {icon} {label}
      </div>
      <div className="font-display text-lg font-bold">{value}</div>
    </div>
  );
}
