import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { CITIES, formatNGN, waybillFee } from "@/lib/format";
import { createWaybillFn } from "@/lib/waybills.functions";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/waybill/new")({
  head: () => privatePage("Send a parcel"),
  component: NewWaybillPage,
});

function NewWaybillPage() {
  const navigate = useNavigate();
  const create = useServerFn(createWaybillFn);
  const [step, setStep] = useState(0);
  const [from, setFrom] = useState("Jos");
  const [to, setTo] = useState("Abuja");
  const [sender, setSender] = useState({ name: "", phone: "", address: "" });
  const [receiver, setReceiver] = useState({ name: "", phone: "", address: "" });
  const [desc, setDesc] = useState("");
  const [weight, setWeight] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fee = waybillFee(weight);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await create({
        data: {
          sender: { name: sender.name, phone: sender.phone, address: sender.address || undefined },
          receiver: {
            name: receiver.name,
            phone: receiver.phone,
            address: receiver.address || undefined,
          },
          description: desc || "Small package",
          weightKg: weight,
          fee,
          fromCity: from,
          toCity: to,
        },
      });
      navigate({ to: "/waybill/$id", params: { id: res.id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not register waybill");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MobileShell>
      <MobileHeader title="New waybill" subtitle={`Step ${step + 1} of 3`} />
      <div className="space-y-4 px-4 py-4">
        <Stepper step={step} />

        {step === 0 && (
          <Card title="Route & package">
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs">
                <span className="text-muted-foreground">From</span>
                <select
                  className="input mt-1"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                >
                  {CITIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs">
                <span className="text-muted-foreground">To</span>
                <select className="input mt-1" value={to} onChange={(e) => setTo(e.target.value)}>
                  {CITIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="mt-3 block text-xs">
              <span className="text-muted-foreground">Description</span>
              <input
                className="input mt-1"
                placeholder="e.g. Documents, fabric, electronics"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
            </label>
            <label className="mt-3 block text-xs">
              <span className="text-muted-foreground">Weight: {weight} kg</span>
              <input
                type="range"
                min={1}
                max={20}
                value={weight}
                onChange={(e) => setWeight(parseInt(e.target.value))}
                className="mt-2 w-full accent-[color:var(--color-primary)]"
              />
            </label>
          </Card>
        )}

        {step === 1 && (
          <>
            <Card title="Sender">
              <Field
                label="Full name"
                value={sender.name}
                onChange={(v) => setSender({ ...sender, name: v })}
              />
              <Field
                label="Phone"
                value={sender.phone}
                onChange={(v) => setSender({ ...sender, phone: v })}
              />
              <Field
                label="Pickup address"
                value={sender.address}
                onChange={(v) => setSender({ ...sender, address: v })}
              />
            </Card>
            <Card title="Receiver">
              <Field
                label="Full name"
                value={receiver.name}
                onChange={(v) => setReceiver({ ...receiver, name: v })}
              />
              <Field
                label="Phone"
                value={receiver.phone}
                onChange={(v) => setReceiver({ ...receiver, phone: v })}
              />
              <Field
                label="Delivery address"
                value={receiver.address}
                onChange={(v) => setReceiver({ ...receiver, address: v })}
              />
            </Card>
          </>
        )}

        {step === 2 && (
          <Card title="Review & pay">
            <dl className="space-y-2 text-sm">
              <Row k="Route" v={`${from} → ${to}`} />
              <Row k="Package" v={`${desc || "Parcel"} · ${weight}kg`} />
              <Row k="Sender" v={`${sender.name || "—"} · ${sender.phone || "—"}`} />
              <Row k="Receiver" v={`${receiver.name || "—"} · ${receiver.phone || "—"}`} />
              <div className="my-2 h-px bg-border" />
              <Row k="Total" v={formatNGN(fee)} bold />
            </dl>
          </Card>
        )}

        <div className="flex gap-2">
          {step > 0 && (
            <button
              onClick={() => setStep((s) => s - 1)}
              className="flex-1 rounded-xl border border-border bg-card py-3 text-sm font-semibold"
            >
              Back
            </button>
          )}
          {step < 2 && (
            <button
              onClick={() => setStep((s) => s + 1)}
              className="flex-1 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground"
            >
              Next
            </button>
          )}
          {step === 2 && (
            <button
              onClick={submit}
              disabled={submitting}
              className="flex-1 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {submitting ? "Registering…" : `Register waybill · ${formatNGN(fee)}`}
            </button>
          )}
        </div>
        {error && <p className="text-center text-xs text-destructive">{error}</p>}
        {step === 2 && (
          <p className="text-center text-[11px] text-muted-foreground">
            Pay {formatNGN(fee)} in cash to the driver at pickup.
          </p>
        )}
      </div>
    </MobileShell>
  );
}

function Stepper({ step }: { step: number }) {
  return (
    <div className="flex items-center gap-2">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`}
        />
      ))}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-card p-4 shadow-card">
      <h3 className="font-display text-sm font-bold">{title}</h3>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block text-xs">
      <span className="text-muted-foreground">{label}</span>
      <input className="input mt-1" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className={bold ? "font-semibold" : "text-muted-foreground"}>{k}</dt>
      <dd className={bold ? "font-display text-base font-bold text-primary" : "font-medium"}>
        {v}
      </dd>
    </div>
  );
}
