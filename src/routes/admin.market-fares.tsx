import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/role-shell";
import {
  adminDeleteMarketFareFn,
  adminListMarketFaresFn,
  adminUpsertMarketFareFn,
} from "@/lib/seo-admin.functions";
import { STALE_FARE_DAYS, naira } from "@/lib/seo/content";

export const Route = createFileRoute("/admin/market-fares")({
  component: MarketFares,
});

type Form = {
  id?: string;
  route_id: string;
  operator_name: string;
  vehicle: string;
  seats: string;
  price: string;
  price_max: string;
  departure_times: string;
  booking_method: string;
  pickup_point: string;
  source_url: string;
  sort: string;
  checked_at: string;
};

const today = () => new Date().toISOString().slice(0, 10);
const blank = (route_id = ""): Form => ({
  route_id,
  operator_name: "",
  vehicle: "",
  seats: "",
  price: "",
  price_max: "",
  departure_times: "",
  booking_method: "",
  pickup_point: "",
  source_url: "",
  sort: "100",
  checked_at: today(),
});

function MarketFares() {
  const qc = useQueryClient();
  const list = useServerFn(adminListMarketFaresFn);
  const upsert = useServerFn(adminUpsertMarketFareFn);
  const remove = useServerFn(adminDeleteMarketFareFn);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "market-fares"],
    queryFn: () => list(),
  });
  const [form, setForm] = useState<Form | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "market-fares"] });

  const save = useMutation({
    mutationFn: (f: Form) =>
      upsert({
        data: {
          id: f.id,
          route_id: f.route_id,
          operator_name: f.operator_name,
          vehicle: f.vehicle,
          seats: f.seats ? Number(f.seats) : null,
          price: Number(f.price),
          price_max: f.price_max ? Number(f.price_max) : null,
          departure_times: f.departure_times,
          booking_method: f.booking_method,
          pickup_point: f.pickup_point,
          source_url: f.source_url,
          sort: Number(f.sort || 0),
          checked_at: f.checked_at,
        },
      }),
    onSuccess: () => {
      toast.success("Saved");
      setForm(null);
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });

  const routes = data?.routes ?? [];
  const fares = data?.fares ?? [];
  const stale = fares.filter((f) => f.stale).length;
  const routeName = (id: string) => {
    const r = routes.find((x) => x.id === id);
    return r ? `${r.origin} → ${r.destination}` : "—";
  };
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  return (
    <>
      <PageHeader
        title="Market fares"
        subtitle="What other operators charge. Shown on the fare, times and compare pages with the check date."
        actions={
          <button
            onClick={() => setForm(blank(routes[0]?.id))}
            className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> Add fare
          </button>
        }
      />
      <div className="space-y-4 p-6">
        {stale > 0 && (
          <p className="flex items-center gap-2 rounded-xl bg-warning/15 px-4 py-3 text-sm font-medium text-foreground">
            <AlertTriangle className="h-4 w-4 text-warning" />
            {stale} {stale === 1 ? "price was" : "prices were"} last checked more than{" "}
            {STALE_FARE_DAYS} days ago. The public pages show a warning until you re-check and
            update the date.
          </p>
        )}

        {form && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(form);
            }}
            className="grid gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 lg:grid-cols-3"
          >
            <label className="text-xs font-medium">
              Route
              <select
                required
                className="input mt-1"
                value={form.route_id}
                onChange={set("route_id")}
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.origin} → {r.destination}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              Operator
              <input
                required
                className="input mt-1"
                value={form.operator_name}
                onChange={set("operator_name")}
                placeholder="e.g. Valgee"
              />
            </label>
            <label className="text-xs font-medium">
              Vehicle
              <input
                required
                className="input mt-1"
                value={form.vehicle}
                onChange={set("vehicle")}
                placeholder="e.g. Prestige 5-seater"
              />
            </label>
            <label className="text-xs font-medium">
              Passenger seats (4 = 5-seater)
              <input
                type="number"
                min={1}
                className="input mt-1"
                value={form.seats}
                onChange={set("seats")}
              />
            </label>
            <label className="text-xs font-medium">
              Price (₦)
              <input
                required
                type="number"
                min={0}
                className="input mt-1"
                value={form.price}
                onChange={set("price")}
              />
            </label>
            <label className="text-xs font-medium">
              Max price (₦, if a range)
              <input
                type="number"
                min={0}
                className="input mt-1"
                value={form.price_max}
                onChange={set("price_max")}
              />
            </label>
            <label className="text-xs font-medium">
              Departure times
              <input
                className="input mt-1"
                value={form.departure_times}
                onChange={set("departure_times")}
                placeholder="7am, 1pm or When full"
              />
            </label>
            <label className="text-xs font-medium">
              How to book
              <input
                className="input mt-1"
                value={form.booking_method}
                onChange={set("booking_method")}
                placeholder="Phone, website, walk in"
              />
            </label>
            <label className="text-xs font-medium">
              Pickup point
              <input
                className="input mt-1"
                value={form.pickup_point}
                onChange={set("pickup_point")}
              />
            </label>
            <label className="text-xs font-medium">
              Source (link or note)
              <input className="input mt-1" value={form.source_url} onChange={set("source_url")} />
            </label>
            <label className="text-xs font-medium">
              Checked on
              <input
                required
                type="date"
                max={today()}
                className="input mt-1"
                value={form.checked_at}
                onChange={set("checked_at")}
              />
            </label>
            <label className="text-xs font-medium">
              Order
              <input
                type="number"
                min={0}
                className="input mt-1"
                value={form.sort}
                onChange={set("sort")}
              />
            </label>
            <div className="flex gap-2 lg:col-span-3">
              <button
                disabled={save.isPending}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {save.isPending ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                onClick={() => setForm(null)}
                className="rounded-xl border border-border px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-2xl bg-card shadow-card">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Route</th>
                <th className="p-3 font-medium">Operator</th>
                <th className="p-3 font-medium">Vehicle</th>
                <th className="p-3 font-medium">Price</th>
                <th className="p-3 font-medium">Times</th>
                <th className="p-3 font-medium">Checked</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td className="p-3 text-muted-foreground" colSpan={7}>
                    Loading…
                  </td>
                </tr>
              )}
              {fares.map((f) => (
                <tr key={f.id} className="border-b border-border last:border-0">
                  <td className="p-3">{routeName(f.route_id)}</td>
                  <td className="p-3 font-medium">{f.operator_name}</td>
                  <td className="p-3">{f.vehicle}</td>
                  <td className="p-3">
                    {naira(f.price)}
                    {f.price_max ? `–${naira(f.price_max)}` : ""}
                  </td>
                  <td className="p-3">{f.departure_times ?? "—"}</td>
                  <td className={`p-3 ${f.stale ? "font-semibold text-destructive" : ""}`}>
                    {f.checked_at}
                    {f.stale && " (stale)"}
                  </td>
                  <td className="space-x-2 whitespace-nowrap p-3 text-right">
                    <button
                      onClick={() =>
                        setForm({
                          id: f.id,
                          route_id: f.route_id,
                          operator_name: f.operator_name,
                          vehicle: f.vehicle,
                          seats: f.seats?.toString() ?? "",
                          price: String(f.price),
                          price_max: f.price_max?.toString() ?? "",
                          departure_times: f.departure_times ?? "",
                          booking_method: f.booking_method ?? "",
                          pickup_point: f.pickup_point ?? "",
                          source_url: f.source_url ?? "",
                          sort: String(f.sort),
                          checked_at: f.checked_at,
                        })
                      }
                      className="text-sm font-semibold text-primary"
                    >
                      Edit
                    </button>
                    <button
                      aria-label={`Delete ${f.operator_name} ${f.vehicle}`}
                      onClick={() => {
                        if (confirm(`Delete ${f.operator_name} (${f.vehicle})?`)) del.mutate(f.id);
                      }}
                      className="align-middle text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="inline h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
