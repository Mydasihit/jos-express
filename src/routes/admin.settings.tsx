import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PageHeader } from "@/components/role-shell";
import { FormField } from "@/components/form-field";
import { adminUpdateRulesFn } from "@/lib/rules.functions";
import { useStaffRules } from "@/lib/use-staff-rules";
import { applyRules, cutoffLabel, type Rules } from "@/lib/pilot.config";
import { formatNGN } from "@/lib/format";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/admin/settings")({
  head: () => privatePage("Settings"),
  component: SettingsPage,
});

function SettingsPage() {
  const qc = useQueryClient();
  const loaded = useStaffRules();
  const save = useServerFn(adminUpdateRulesFn);
  const [f, setF] = useState<Rules | null>(null);
  useEffect(() => {
    if (loaded && !f) setF(structuredClone(loaded));
  }, [loaded, f]);

  const mut = useMutation({
    mutationFn: (r: Rules) =>
      save({
        data: {
          holdMinutes: r.holdMinutes,
          cutoffDaysBefore: r.cutoffDaysBefore,
          cutoffTime: r.cutoffTime,
          departureWindowMinutes: r.departureWindowMinutes,
          fare: r.fare,
          capacity: r.capacity,
          bookingFee: r.bookingFee,
          scheduleDaysAhead: r.scheduleDaysAhead,
          seatCost: r.seatCost,
          guaranteeReserve: r.guaranteeReserve,
          bank: r.bank,
        },
      }),
    onSuccess: (r) => {
      applyRules(r);
      setF(structuredClone(r));
      qc.setQueryData(["staff-rules"], r);
      toast.success("Settings saved. Customers see them within a minute.");
    },
    onError: (e: Error) => toast.error(`Couldn't save: ${e.message}`),
  });

  if (!f)
    return (
      <>
        <PageHeader title="Settings" subtitle="Booking rules, defaults and payment details" />
        <p className="p-6 text-sm text-muted-foreground">Loading…</p>
      </>
    );

  const num = (k: keyof Rules) => ({
    type: "number" as const,
    className: "input",
    value: f[k] as number,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setF({ ...f, [k]: e.target.value === "" ? 0 : Number(e.target.value) }),
  });

  return (
    <>
      <PageHeader title="Settings" subtitle="Booking rules, defaults and payment details" />
      <form
        className="space-y-6 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          mut.mutate(f);
        }}
      >
        <Section
          title="Booking rules"
          hint="Shown to customers on every page, in emails and in the Terms."
        >
          <FormField
            label="Unpaid hold (minutes)"
            hint="Unpaid online bookings are released after this."
          >
            <input {...num("holdMinutes")} min={5} max={1440} required />
          </FormField>
          <FormField
            label="Booking and free cancellation close"
            hint={`Now: ${cutoffLabel(f)}. Applies to departures created from now on.`}
          >
            <div className="flex gap-2">
              <select
                className="input"
                value={f.cutoffDaysBefore}
                onChange={(e) => setF({ ...f, cutoffDaysBefore: Number(e.target.value) })}
                aria-label="Days before departure"
              >
                <option value={0}>On the day</option>
                <option value={1}>The night before</option>
                {[2, 3, 4, 5, 6, 7].map((d) => (
                  <option key={d} value={d}>
                    {d} days before
                  </option>
                ))}
              </select>
              <input
                type="time"
                className="input"
                value={f.cutoffTime}
                onChange={(e) => setF({ ...f, cutoffTime: e.target.value })}
                aria-label="Cut-off time"
                required
              />
            </div>
          </FormField>
          <FormField
            label="Departure window (minutes)"
            hint="How late a guaranteed departure may leave."
          >
            <input {...num("departureWindowMinutes")} min={0} max={240} required />
          </FormField>
          <FormField label="Schedule ahead (days)" hint="How far ahead departures are open.">
            <input {...num("scheduleDaysAhead")} min={1} max={90} required />
          </FormField>
        </Section>

        <Section
          title="Defaults for new routes and departures"
          hint="Existing routes and departures keep their own values."
        >
          <FormField label="Fare per seat (₦)" hint={formatNGN(f.fare)}>
            <input {...num("fare")} min={0} required />
          </FormField>
          <FormField label="Booking fee per seat (₦)" hint="Included in the fare, not added to it.">
            <input {...num("bookingFee")} min={0} required />
          </FormField>
          <FormField label="Seats per vehicle">
            <input {...num("capacity")} min={1} max={100} required />
          </FormField>
        </Section>

        <Section title="Bank transfer details" hint="Shown to customers who pay by transfer.">
          <FormField label="Bank">
            <input
              className="input"
              value={f.bank.bankName}
              onChange={(e) => setF({ ...f, bank: { ...f.bank, bankName: e.target.value } })}
              required
            />
          </FormField>
          <FormField label="Account name">
            <input
              className="input"
              value={f.bank.accountName}
              onChange={(e) => setF({ ...f, bank: { ...f.bank, accountName: e.target.value } })}
              required
            />
          </FormField>
          <FormField label="Account number">
            <input
              className="input"
              inputMode="numeric"
              pattern="\d{10}"
              title="10 digits"
              value={f.bank.accountNumber}
              onChange={(e) => setF({ ...f, bank: { ...f.bank, accountNumber: e.target.value } })}
              required
            />
          </FormField>
        </Section>

        <Section title="Internal figures" hint="Only staff see these.">
          <FormField label="Driver payout per seat (₦)" hint="Used for the margin on Operations.">
            <input {...num("seatCost")} min={0} required />
          </FormField>
          <FormField
            label="Empty-seat guarantee reserve (₦)"
            hint="Budget for guaranteed departures that leave part-empty."
          >
            <input {...num("guaranteeReserve")} min={0} required />
          </FormField>
        </Section>

        <p className="text-xs text-muted-foreground">
          WhatsApp, phone, email and address are in{" "}
          <Link to="/admin/site-content" className="font-medium text-foreground underline">
            Site content
          </Link>
          .
        </p>

        <button
          className="rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          disabled={mut.isPending}
        >
          {mut.isPending ? "Saving…" : "Save settings"}
        </button>
      </form>
    </>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-card p-5 shadow-card">
      <h2 className="text-sm font-semibold">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}
