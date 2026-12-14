import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { FormField } from "@/components/form-field";
import {
  adminDeleteDriverFn,
  adminFleetFn,
  adminUpsertDriverFn,
  type DriverRow,
} from "@/lib/fleet.functions";
import { displayPhone, waLink } from "@/lib/pilot.config";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/admin/drivers")({
  head: () => privatePage("Drivers"),
  component: DriversPage,
});

type Form = {
  id?: string;
  full_name: string;
  phone: string;
  license_no: string;
  park_id: string;
  default_vehicle_id: string;
  active: boolean;
  login_email: string;
  /** The email the record had when the form opened, to send only changes. */
  original_email: string;
};

const blank = (): Form => ({
  full_name: "",
  phone: "",
  license_no: "",
  park_id: "",
  default_vehicle_id: "",
  active: true,
  login_email: "",
  original_email: "",
});

function DriversPage() {
  const qc = useQueryClient();
  const fleetFn = useServerFn(adminFleetFn);
  const upsert = useServerFn(adminUpsertDriverFn);
  const remove = useServerFn(adminDeleteDriverFn);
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
          id: f.id,
          full_name: f.full_name,
          phone: f.phone,
          license_no: f.license_no || null,
          park_id: f.park_id || null,
          default_vehicle_id: f.default_vehicle_id || null,
          active: f.active,
          login_email: f.login_email.trim() === f.original_email ? undefined : f.login_email.trim(),
        },
      }),
    onSuccess: (_r, f) => {
      setForm(null);
      refresh();
      toast.success(f.id ? "Driver updated" : "Driver added");
    },
    onError: (e: Error) => toast.error(`Couldn't save the driver: ${e.message}`),
  });
  const del = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      refresh();
      toast.success("Driver deleted");
    },
    onError: (e: Error) => toast.error(`Couldn't delete: ${e.message}`),
  });

  const fromRow = (r: DriverRow): Form => ({
    id: r.id,
    full_name: r.full_name,
    phone: r.phone ? displayPhone(r.phone) : "",
    license_no: r.license_no ?? "",
    park_id: r.park_id ?? "",
    default_vehicle_id: r.default_vehicle_id ?? "",
    active: r.active,
    login_email: r.login_email ?? "",
    original_email: r.login_email ?? "",
  });

  return (
    <>
      <PageHeader
        title="Drivers"
        subtitle="Everyone who drives for you. Assign them to departures when scheduling."
        actions={
          <button
            onClick={() => setForm(form && !form.id ? null : blank())}
            className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> New driver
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
            className="mb-6 grid gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div className="flex items-center justify-between sm:col-span-2 lg:col-span-3">
              <h2 className="text-sm font-semibold">
                {form.id ? `Edit ${form.full_name}` : "New driver"}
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
            <FormField label="Full name">
              <input
                required
                minLength={2}
                className="input"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </FormField>
            <FormField label="Phone">
              <input
                required
                inputMode="tel"
                className="input"
                placeholder="0803 123 4567"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </FormField>
            <FormField label="Licence number">
              <input
                className="input"
                value={form.license_no}
                onChange={(e) => setForm({ ...form, license_no: e.target.value })}
              />
            </FormField>
            <FormField label="Usual vehicle">
              <select
                className="input"
                value={form.default_vehicle_id}
                onChange={(e) => setForm({ ...form, default_vehicle_id: e.target.value })}
              >
                <option value="">None</option>
                {(data?.vehicles ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate} · {v.type}, {v.capacity} seats
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Park">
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
            <FormField
              label="Login (optional)"
              hint="Email of their Jos Express account, so they see their own trips. Leave blank if they don't use the app."
            >
              <input
                type="email"
                className="input"
                value={form.login_email}
                onChange={(e) => setForm({ ...form, login_email: e.target.value })}
              />
            </FormField>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
              />
              Active (can be assigned to departures)
            </label>
            <button
              className="rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:col-span-2 lg:col-span-3"
              disabled={save.isPending}
            >
              {save.isPending ? "Saving…" : form.id ? "Save changes" : "Add driver"}
            </button>
          </form>
        )}
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-destructive/10 p-4 text-sm text-destructive"
          >
            Couldn't load drivers: {(error as Error).message}. Try signing out and back in.
          </p>
        )}
        <DataTable
          rows={data?.drivers ?? []}
          empty={isLoading ? "Loading…" : error ? "—" : "No drivers yet. Click New driver."}
          columns={[
            {
              key: "name",
              label: "Driver",
              render: (r) => (
                <div>
                  <div className="font-semibold">{r.full_name || "—"}</div>
                  <div className="text-xs text-muted-foreground">
                    {r.phone ? (
                      <a
                        href={waLink(r.phone, `Hi ${r.full_name.split(" ")[0]}, `)}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                      >
                        {displayPhone(r.phone)}
                      </a>
                    ) : (
                      "No phone"
                    )}
                    {r.license_no ? ` · licence ${r.license_no}` : ""}
                  </div>
                </div>
              ),
            },
            { key: "vehicle", label: "Usual vehicle", render: (r) => r.vehicle_plate ?? "—" },
            { key: "park", label: "Park", render: (r) => r.park_name ?? "—" },
            {
              key: "login",
              label: "App login",
              render: (r) => (r.has_login ? (r.login_email ?? "Linked") : "None"),
            },
            {
              key: "upcoming",
              label: "Upcoming departures",
              render: (r) => <span className="tabular-nums">{r.upcoming}</span>,
            },
            {
              key: "status",
              label: "Status",
              render: (r) => <StatusPill status={r.active ? "Active" : "Inactive"} />,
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
                      if (window.confirm(`Delete ${r.full_name}? This can't be undone.`))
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
      </div>
    </>
  );
}
