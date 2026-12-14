import { FormField } from "@/components/form-field";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader } from "@/components/role-shell";
import { adminInviteStaffFn, adminSetupStatusFn } from "@/lib/admin.functions";
import {
  adminListParksFn,
  adminUpsertParkFn,
  adminListRoutesFn,
  adminUpsertRouteFn,
} from "@/lib/parks.functions";
import { Check, Building2, Map, Users, Rocket, ArrowRight, ArrowLeft, Plus } from "lucide-react";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/admin/setup")({
  head: () => privatePage("Setup wizard"),
  component: SetupWizard,
});

type StepKey = "park" | "routes" | "staff" | "review";
const STEPS: { key: StepKey; label: string; icon: any }[] = [
  { key: "park", label: "Main park", icon: Building2 },
  { key: "routes", label: "Routes", icon: Map },
  { key: "staff", label: "Team", icon: Users },
  { key: "review", label: "Launch", icon: Rocket },
];

function SetupWizard() {
  const [step, setStep] = useState<StepKey>("park");
  const statusFn = useServerFn(adminSetupStatusFn);
  const { data: status } = useQuery({
    queryKey: ["admin", "setup-status"],
    queryFn: () => statusFn(),
  });

  const idx = STEPS.findIndex((s) => s.key === step);
  const go = (dir: -1 | 1) => {
    const next = STEPS[idx + dir];
    if (next) setStep(next.key);
  };

  return (
    <>
      <PageHeader title="Setup wizard" subtitle="Get Jos Express ready before you publish" />
      <div className="space-y-6 p-6">
        <Stepper current={step} onSelect={setStep} status={status} />
        <div className="rounded-2xl bg-card p-6 shadow-card">
          {step === "park" && <ParkStep />}
          {step === "routes" && <RouteStep />}
          {step === "staff" && <StaffStep />}
          {step === "review" && <ReviewStep status={status} />}
          <div className="mt-8 flex items-center justify-between">
            <button
              className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-sm font-medium disabled:opacity-40"
              disabled={idx === 0}
              onClick={() => go(-1)}
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            {idx < STEPS.length - 1 ? (
              <button
                className="inline-flex items-center gap-1 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                onClick={() => go(1)}
              >
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

function Stepper({
  current,
  onSelect,
  status,
}: {
  current: StepKey;
  onSelect: (k: StepKey) => void;
  status?: { parks: number; routes: number; parkAdmins: number; parkStaff: number };
}) {
  const done: Record<StepKey, boolean> = {
    park: (status?.parks ?? 0) >= 1,
    routes: (status?.routes ?? 0) >= 1,
    staff: (status?.parkAdmins ?? 0) + (status?.parkStaff ?? 0) >= 1,
    review: false,
  };
  return (
    <ol className="grid gap-3 sm:grid-cols-4">
      {STEPS.map((s, i) => {
        const active = s.key === current;
        const isDone = done[s.key];
        const Icon = s.icon;
        return (
          <li key={s.key}>
            <button
              onClick={() => onSelect(s.key)}
              className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${
                active
                  ? "border-primary bg-primary-soft"
                  : "border-border bg-card hover:border-primary/40"
              }`}
            >
              <span
                className={`grid h-9 w-9 place-items-center rounded-xl ${
                  isDone
                    ? "bg-success text-success-foreground"
                    : active
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {isDone ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
              </span>
              <span>
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Step {i + 1}
                </div>
                <div className="font-display text-sm font-bold">{s.label}</div>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- Step: Main park ---------- */
function ParkStep() {
  const qc = useQueryClient();
  const list = useServerFn(adminListParksFn);
  const upsert = useServerFn(adminUpsertParkFn);
  const { data: parks = [] } = useQuery({ queryKey: ["admin", "parks"], queryFn: () => list() });
  const [form, setForm] = useState({
    name: "Jos Main Park",
    address: "",
    manager_name: "",
    phone: "",
  });
  const mut = useMutation({
    mutationFn: () => upsert({ data: { ...form, status: "approved" as const } }),
    onSuccess: () => {
      setForm({ name: "", address: "", manager_name: "", phone: "" });
      qc.invalidateQueries({ queryKey: ["admin", "parks"] });
      qc.invalidateQueries({ queryKey: ["admin", "setup-status"] });
    },
  });
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold">Register your launch park</h2>
        <p className="text-sm text-muted-foreground">
          Start with the main terminal — you can add more parks later.
        </p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mut.mutate();
        }}
        className="grid gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 lg:grid-cols-2"
      >
        <FormField label="Park name">
          <input
            required
            className="input"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </FormField>
        <FormField label="Address">
          <input
            required
            className="input"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </FormField>
        <FormField label="Manager name">
          <input
            className="input"
            value={form.manager_name}
            onChange={(e) => setForm({ ...form, manager_name: e.target.value })}
          />
        </FormField>
        <FormField label="Phone">
          <input
            className="input"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </FormField>
        <button
          className="lg:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          disabled={mut.isPending || !form.name || !form.address}
        >
          <Plus className="h-4 w-4" /> {mut.isPending ? "Saving…" : "Add park"}
        </button>
      </form>
      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Registered parks
        </h3>
        {parks.length === 0 ? (
          <div className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">
            No parks yet.
          </div>
        ) : (
          <ul className="space-y-2">
            {parks.map((p: any) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-xl bg-muted/30 px-4 py-3 text-sm"
              >
                <span className="font-semibold">{p.name}</span>
                <span className="text-muted-foreground">{p.address}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------- Step: Routes ---------- */
const SEED_ROUTES = [
  { origin: "Jos", destination: "Abuja", base_fare: 8500, duration_hrs: 4 },
  { origin: "Abuja", destination: "Jos", base_fare: 8500, duration_hrs: 4 },
];
function RouteStep() {
  const qc = useQueryClient();
  const list = useServerFn(adminListRoutesFn);
  const upsert = useServerFn(adminUpsertRouteFn);
  const { data: routes = [] } = useQuery({ queryKey: ["admin", "routes"], queryFn: () => list() });
  const [form, setForm] = useState({
    origin: "Jos",
    destination: "Abuja",
    base_fare: 8500,
    duration_hrs: 4,
  });
  const mut = useMutation({
    mutationFn: (r: typeof form) => upsert({ data: { ...r, active: true } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "routes"] });
      qc.invalidateQueries({ queryKey: ["admin", "setup-status"] });
    },
  });
  const seedMut = useMutation({
    mutationFn: async () => {
      for (const r of SEED_ROUTES) await upsert({ data: { ...r, active: true } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "routes"] });
      qc.invalidateQueries({ queryKey: ["admin", "setup-status"] });
    },
  });
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">Configure your routes</h2>
          <p className="text-sm text-muted-foreground">
            Launch corridor is Jos ⇄ Abuja. Add more as you expand.
          </p>
        </div>
        <button
          type="button"
          onClick={() => seedMut.mutate()}
          disabled={seedMut.isPending}
          className="rounded-xl border border-primary/40 bg-primary-soft px-3 py-2 text-xs font-semibold text-primary disabled:opacity-60"
        >
          {seedMut.isPending ? "Adding…" : "Add Jos ⇄ Abuja"}
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mut.mutate(form);
        }}
        className="grid gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 lg:grid-cols-4"
      >
        <FormField label="From">
          <input
            required
            className="input"
            value={form.origin}
            onChange={(e) => setForm({ ...form, origin: e.target.value })}
          />
        </FormField>
        <FormField label="To">
          <input
            required
            className="input"
            value={form.destination}
            onChange={(e) => setForm({ ...form, destination: e.target.value })}
          />
        </FormField>
        <FormField label="Base fare per seat (₦)">
          <input
            required
            type="number"
            className="input"
            value={form.base_fare}
            onChange={(e) => setForm({ ...form, base_fare: Number(e.target.value) })}
          />
        </FormField>
        <FormField label="Journey time (hours)">
          <input
            type="number"
            step="0.5"
            className="input"
            value={form.duration_hrs}
            onChange={(e) => setForm({ ...form, duration_hrs: Number(e.target.value) })}
          />
        </FormField>
        <button
          className="lg:col-span-4 inline-flex items-center justify-center gap-1 rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          disabled={mut.isPending}
        >
          <Plus className="h-4 w-4" /> {mut.isPending ? "Saving…" : "Add route"}
        </button>
      </form>
      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Active routes
        </h3>
        {routes.length === 0 ? (
          <div className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">
            No routes yet.
          </div>
        ) : (
          <ul className="space-y-2">
            {routes.map((r: any) => (
              <li
                key={r.id}
                className="flex items-center justify-between rounded-xl bg-muted/30 px-4 py-3 text-sm"
              >
                <span className="font-semibold">
                  {r.origin} → {r.destination}
                </span>
                <span className="text-muted-foreground">
                  ₦{r.base_fare.toLocaleString()} · {r.duration_hrs ?? "—"}h
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------- Step: Staff ---------- */
function StaffStep() {
  const qc = useQueryClient();
  const listParks = useServerFn(adminListParksFn);
  const invite = useServerFn(adminInviteStaffFn);
  const { data: parks = [] } = useQuery({
    queryKey: ["admin", "parks"],
    queryFn: () => listParks(),
  });
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    park_id: "",
    role: "park_admin" as "park_admin" | "park_staff",
  });
  const [msg, setMsg] = useState<string | null>(null);
  const mut = useMutation({
    mutationFn: () => invite({ data: form }),
    onSuccess: () => {
      setMsg(`Invitation sent to ${form.email}`);
      setForm({ ...form, full_name: "", email: "", phone: "" });
      qc.invalidateQueries({ queryKey: ["admin", "setup-status"] });
    },
    onError: (e: any) => setMsg(e.message ?? "Failed to invite"),
  });
  const parkId = form.park_id || (parks[0] as any)?.id || "";
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold">Invite your first park team</h2>
        <p className="text-sm text-muted-foreground">
          We'll email them a magic link to sign in and land on the right dashboard for their role.
        </p>
      </div>
      {parks.length === 0 ? (
        <div className="rounded-xl bg-warning/10 p-4 text-sm text-warning-foreground">
          Add a park first, then come back to invite staff.
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setMsg(null);
            mut.mutate();
          }}
          className="grid gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary-soft p-5 lg:grid-cols-2"
        >
          <FormField label="Full name">
            <input
              required
              className="input"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </FormField>
          <FormField label="Email">
            <input
              required
              type="email"
              className="input"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </FormField>
          <FormField label="Phone">
            <input
              className="input"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </FormField>
          <FormField label="Park">
            <select
              className="input"
              value={parkId}
              onChange={(e) => setForm({ ...form, park_id: e.target.value })}
            >
              {parks.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
          <div className="lg:col-span-2 flex gap-3">
            {(["park_admin", "park_staff"] as const).map((r) => (
              <label
                key={r}
                className={`flex flex-1 cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${form.role === r ? "border-primary bg-card" : "border-border bg-card/60"}`}
              >
                <input
                  type="radio"
                  name="role"
                  checked={form.role === r}
                  onChange={() => setForm({ ...form, role: r })}
                />
                <span>
                  <div className="font-semibold">
                    {r === "park_admin" ? "Park admin" : "Park staff"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {r === "park_admin"
                      ? "Full park management"
                      : "Walk-in booking, check-in, waybills"}
                  </div>
                </span>
              </label>
            ))}
          </div>
          <button
            className="lg:col-span-2 rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            disabled={mut.isPending || !form.email || !form.full_name || !(form.park_id || parkId)}
          >
            {mut.isPending ? "Sending invite…" : "Send invitation"}
          </button>
          {msg && <div className="lg:col-span-2 text-sm text-muted-foreground">{msg}</div>}
        </form>
      )}
    </div>
  );
}

/* ---------- Step: Review ---------- */
function ReviewStep({
  status,
}: {
  status?: {
    parks: number;
    routes: number;
    parkAdmins: number;
    parkStaff: number;
    drivers: number;
    ready: boolean;
  };
}) {
  const items = [
    { label: "Approved parks", value: status?.parks ?? 0, ok: (status?.parks ?? 0) >= 1 },
    { label: "Active routes", value: status?.routes ?? 0, ok: (status?.routes ?? 0) >= 1 },
    { label: "Park admins", value: status?.parkAdmins ?? 0, ok: (status?.parkAdmins ?? 0) >= 1 },
    { label: "Park staff", value: status?.parkStaff ?? 0, ok: true },
    { label: "Drivers onboarded", value: status?.drivers ?? 0, ok: true },
  ];
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold">Ready to launch?</h2>
        <p className="text-sm text-muted-foreground">
          Confirm everything looks right, then publish from the top-right menu.
        </p>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border">
        {items.map((it) => (
          <li key={it.label} className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="flex items-center gap-3">
              <span
                className={`grid h-6 w-6 place-items-center rounded-full ${it.ok ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}`}
              >
                {it.ok ? <Check className="h-4 w-4" /> : "·"}
              </span>
              {it.label}
            </span>
            <span className="font-semibold">{it.value}</span>
          </li>
        ))}
      </ul>
      <div
        className={`rounded-2xl p-5 text-sm ${status?.ready ? "bg-success/10 text-success-foreground" : "bg-warning/10 text-warning-foreground"}`}
      >
        {status?.ready
          ? "All essentials are in place — Jos Express is ready to publish."
          : "You still need at least one approved park, one active route, and one park admin or staff invite before launch."}
      </div>
    </div>
  );
}
