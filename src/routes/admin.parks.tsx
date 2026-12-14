import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { adminDeleteParkFn, adminListParksFn, adminUpsertParkFn } from "@/lib/parks.functions";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/parks")({
  component: AdminParks,
});

type Status = "approved" | "pending" | "suspended";
type Form = {
  id?: string;
  name: string;
  address: string;
  manager_name: string;
  phone: string;
  status: Status;
};
const EMPTY: Form = { name: "", address: "", manager_name: "", phone: "", status: "approved" };

function AdminParks() {
  const qc = useQueryClient();
  const list = useServerFn(adminListParksFn);
  const upsert = useServerFn(adminUpsertParkFn);
  const remove = useServerFn(adminDeleteParkFn);
  const {
    data = [],
    error: listError,
    isLoading,
  } = useQuery({ queryKey: ["admin", "parks"], queryFn: () => list() });
  const [form, setForm] = useState<Form | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "parks"] });

  const save = useMutation({
    mutationFn: (f: Form) => upsert({ data: f }),
    onSuccess: (_r, f) => {
      setForm(null);
      refresh();
      toast.success(f.id ? "Park updated" : "Park added");
    },
    onError: (e: Error) => toast.error(`Couldn't save the park: ${e.message}`),
  });
  const del = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      refresh();
      toast.success("Park deleted");
    },
    onError: (e: Error) => toast.error(`Couldn't delete the park: ${e.message}`),
  });
  const setStatus = useMutation({
    mutationFn: (f: Form) => upsert({ data: f }),
    onSuccess: (_r, f) => {
      refresh();
      toast.success(`${f.name} is now ${f.status}`);
    },
    onError: (e: Error) => toast.error(`Couldn't change the status: ${e.message}`),
  });

  const editing = !!form?.id;
  return (
    <>
      <PageHeader
        title="Transport parks"
        subtitle="Add, edit, approve, suspend or delete parks"
        actions={
          <button
            onClick={() => setForm(form && !form.id ? null : { ...EMPTY })}
            className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> New park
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
            className="mb-6 grid gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 lg:grid-cols-2"
          >
            <div className="flex items-center justify-between lg:col-span-2">
              <h2 className="text-sm font-semibold">
                {editing
                  ? `Edit ${data.find((p) => p.id === form.id)?.name ?? "park"}`
                  : "New park"}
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
            <Field label="Name">
              <input
                required
                minLength={2}
                className="input"
                placeholder="e.g. Ngo Talatu Jang Park"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Address">
              <input
                required
                minLength={2}
                className="input"
                placeholder="Street, area, city"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </Field>
            <Field label="Manager name">
              <input
                className="input"
                value={form.manager_name}
                onChange={(e) => setForm({ ...form, manager_name: e.target.value })}
              />
            </Field>
            <Field label="Phone">
              <input
                className="input"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
            <Field label="Status">
              <select
                className="input"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Status })}
              >
                <option value="approved">Approved (shown to customers)</option>
                <option value="pending">Pending</option>
                <option value="suspended">Suspended (hidden)</option>
              </select>
            </Field>
            {editing && (
              <p className="self-end text-xs text-muted-foreground">
                Renaming keeps the park&apos;s web address the same. Directions, map and photos are
                in{" "}
                <Link to="/admin/site-content" className="font-medium text-foreground underline">
                  Site content
                </Link>
                .
              </p>
            )}
            <button
              className="lg:col-span-2 rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              disabled={save.isPending}
            >
              {save.isPending ? "Saving…" : editing ? "Save changes" : "Add park"}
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
              render: (r) => (
                <div>
                  <div className="font-semibold">{r.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {[r.manager_name, r.phone].filter(Boolean).join(" · ") || "No manager set"}
                  </div>
                </div>
              ),
            },
            { key: "addr", label: "Address", render: (r) => r.address },
            {
              key: "deps",
              label: "Departures",
              render: (r) => <span className="tabular-nums">{r.departures}</span>,
            },
            {
              key: "status",
              label: "Status",
              render: (r) => (
                <div className="flex items-center gap-2">
                  <StatusPill status={r.status} />
                  <select
                    aria-label={`Change status of ${r.name}`}
                    className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
                    value={r.status}
                    disabled={setStatus.isPending}
                    onChange={(e) =>
                      setStatus.mutate({
                        id: r.id,
                        name: r.name,
                        address: r.address,
                        manager_name: r.manager_name ?? "",
                        phone: r.phone ?? "",
                        status: e.target.value as Status,
                      })
                    }
                  >
                    <option value="approved">Approve</option>
                    <option value="pending">Pending</option>
                    <option value="suspended">Suspend</option>
                  </select>
                </div>
              ),
            },
            {
              key: "actions",
              label: "",
              render: (r) => (
                <div className="flex justify-end gap-1">
                  <button
                    onClick={() =>
                      setForm({
                        id: r.id,
                        name: r.name,
                        address: r.address,
                        manager_name: r.manager_name ?? "",
                        phone: r.phone ?? "",
                        status: r.status,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium hover:bg-muted"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    disabled={del.isPending}
                    title={
                      r.departures > 0
                        ? "Has departures: suspend it instead"
                        : "Delete this park for good"
                    }
                    onClick={() => {
                      if (r.departures > 0) {
                        toast.error(
                          `${r.name} has ${r.departures} departure${r.departures === 1 ? "" : "s"}. Suspend it instead of deleting it.`,
                        );
                        return;
                      }
                      if (window.confirm(`Delete ${r.name}? This can't be undone.`))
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-xs font-medium text-muted-foreground">
      {label}
      {children}
    </label>
  );
}
