import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader } from "@/components/role-shell";
import { checkInBookingFn } from "@/lib/bookings.functions";
import { QrCode, CheckCircle2, XCircle } from "lucide-react";

export const Route = createFileRoute("/staff/checkin")({
  component: StaffCheckIn,
});

function StaffCheckIn() {
  const [ref, setRef] = useState("");
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const checkIn = useServerFn(checkInBookingFn);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await checkIn({ data: { reference: ref.trim() } });
      setResult({ ok: true, msg: `Checked in booking ${res.reference}.` });
      setRef("");
    } catch (err) {
      setResult({ ok: false, msg: err instanceof Error ? err.message : "Could not check in." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Check-in" subtitle="Verify a ticket by reference or QR" />
      <div className="space-y-6 p-6">
        <form
          onSubmit={submit}
          className="flex items-center gap-2 rounded-2xl bg-card p-4 shadow-card"
        >
          <QrCode className="h-5 w-5 text-primary" />
          <input
            className="input flex-1"
            placeholder="Booking reference, e.g. JOS-ABC123"
            value={ref}
            onChange={(e) => setRef(e.target.value.toUpperCase())}
          />
          <button
            disabled={busy || !ref}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {busy ? "Verifying…" : "Verify"}
          </button>
        </form>
        {result && (
          <div
            className={`flex items-center gap-3 rounded-2xl border p-4 text-sm ${result.ok ? "border-success/40 bg-success/10" : "border-destructive/40 bg-destructive/10"}`}
          >
            {result.ok ? (
              <CheckCircle2 className="h-5 w-5 text-success" />
            ) : (
              <XCircle className="h-5 w-5 text-destructive" />
            )}
            <span>{result.msg}</span>
          </div>
        )}
      </div>
    </>
  );
}
