import { track } from "@/lib/analytics";
import { privatePage } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { getPublicBookingFn, cancelGuestBookingFn } from "@/lib/pilot.functions";
import { formatNGN } from "@/lib/format";
import {
  RULES,
  fmtLagosDateTime,
  fmtLagosTime,
  seatLabel,
  waLink,
  cutoffLabel,
} from "@/lib/pilot.config";
import { rememberTicket } from "@/lib/pilot-browser";
import { usePayOnline } from "@/lib/use-payment-options";
import { PaystackButton } from "@/components/paystack-button";
import {
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  MapPin,
  MessageCircle,
  ShieldCheck,
  X,
  AlertTriangle,
  Car,
} from "lucide-react";

export const Route = createFileRoute("/booking/$ref")({
  head: () => privatePage("Your ticket"),
  component: BookingPage,
});

const STATUS: Record<string, { label: string; tone: string }> = {
  reserved: { label: "Awaiting payment", tone: "bg-warning/20 text-warning-foreground" },
  paid: { label: "Paid · seat confirmed", tone: "bg-success/15 text-success" },
  checked_in: { label: "Checked in", tone: "bg-success/15 text-success" },
  boarded: { label: "Boarded", tone: "bg-success/15 text-success" },
  completed: { label: "Trip completed", tone: "bg-muted text-muted-foreground" },
  no_show: { label: "Missed departure", tone: "bg-destructive/15 text-destructive" },
  cancelled: { label: "Cancelled", tone: "bg-destructive/15 text-destructive" },
  refunded: { label: "Refunded", tone: "bg-muted text-muted-foreground" },
};

function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [until]);
  if (!until) return null;
  return Math.max(0, Math.round((new Date(until).getTime() - now) / 60_000));
}

function BookingPage() {
  const { ref } = Route.useParams();
  const reference = ref.toUpperCase();
  const qc = useQueryClient();
  const get = useServerFn(getPublicBookingFn);
  const cancel = useServerFn(cancelGuestBookingFn);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCancel, setShowCancel] = useState(false);
  const [last4, setLast4] = useState("");

  const {
    data: b,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["public-booking", reference],
    queryFn: () => get({ data: { reference } }),
    refetchInterval: (q) => (q.state.data?.status === "reserved" ? 30_000 : false),
  });

  useEffect(() => {
    if (b) rememberTicket(b.reference);
  }, [b]);

  // Fire payment_confirmed once per booking, the first time this device sees it paid.
  useEffect(() => {
    if (!b || b.status !== "paid") return;
    const key = `jx.paid.${b.reference}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      return;
    }
    // Booking step 3 of 3: paid.
    track("payment_confirmed", { ref: b.reference, value: b.total, currency: "NGN" });
  }, [b?.status, b?.reference]);

  const minutesLeft = useCountdown(b?.hold_until ?? null);
  const payOnline = usePayOnline();

  const cancelMut = useMutation({
    mutationFn: () => cancel({ data: { reference, phoneLast4: last4 } }),
    onSuccess: () => {
      setShowCancel(false);
      qc.invalidateQueries({ queryKey: ["public-booking", reference] });
    },
  });

  if (isLoading) {
    return (
      <MobileShell>
        <MobileHeader title="Loading ticket…" />
        <div className="grid h-32 place-items-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      </MobileShell>
    );
  }

  if (isError || !b) {
    return (
      <MobileShell>
        <MobileHeader title="Ticket not found" />
        <div className="p-6 text-sm text-muted-foreground">
          We couldn't find booking <b>{reference}</b>. Check the reference, or{" "}
          <a
            className="text-primary"
            href={waLink(RULES.whatsappNumber, `Hi, I can't find my booking ${reference}.`)}
          >
            message us on WhatsApp
          </a>
          .
        </div>
      </MobileShell>
    );
  }

  const st = STATUS[b.status] ?? { label: b.status, tone: "bg-muted text-muted-foreground" };
  const leaveBy = new Date(
    new Date(b.trip.depart_at).getTime() + RULES.departureWindowMinutes * 60_000,
  ).toISOString();
  const copy = (label: string, value: string) => {
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(null), 1500);
    });
  };
  const proofText = `Hi Jos Express, I've paid ${formatNGN(b.total)} for booking ${b.reference} (${b.trip.from} → ${b.trip.to}, ${fmtLagosDateTime(b.trip.depart_at)}). Receipt attached.`;
  const paidLike = ["paid", "checked_in", "boarded", "completed"].includes(b.status);

  return (
    <MobileShell>
      <MobileHeader title={paidLike ? "Your ticket" : "Booking"} subtitle={b.reference} />
      <div className="space-y-4 px-4 py-4">
        <div className="rounded-2xl bg-gradient-to-br from-primary to-secondary p-5 text-primary-foreground shadow-elevated">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.tone}`}
          >
            {paidLike && <CheckCircle2 className="h-3.5 w-3.5" />} {st.label}
          </span>
          <p className="mt-3 font-display text-3xl font-bold leading-tight">
            {b.trip.from} → {b.trip.to}
          </p>
          <p className="mt-1 text-sm opacity-90">{fmtLagosDateTime(b.trip.depart_at)}</p>
          <div className="mt-5 grid grid-cols-3 gap-3 text-sm">
            <div>
              <p className="text-[10px] uppercase opacity-70">Seats</p>
              <p className="font-display text-lg font-bold">{b.seats.join(", ")}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase opacity-70">Total</p>
              <p className="font-display text-lg font-bold">{formatNGN(b.total)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase opacity-70">Ref</p>
              <p className="font-mono text-sm font-bold">{b.reference}</p>
            </div>
          </div>
        </div>

        {b.status === "reserved" && (
          <div className="rounded-2xl border-2 border-primary bg-card p-4 shadow-card">
            <h2 className="font-display text-base font-bold">Pay to confirm your seat</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {minutesLeft !== null && minutesLeft > 0 ? (
                <>
                  Seat held for <b className="text-foreground">{minutesLeft} more minutes</b> (until{" "}
                  {fmtLagosTime(b.hold_until)}). Unpaid seats are released automatically.
                </>
              ) : (
                <>
                  Your hold is ending. Pay now
                  {payOnline === false ? " and send your receipt" : ""}, or the seat will be
                  released.
                </>
              )}
            </p>
            <div className="mt-4">
              <PaystackButton reference={b.reference} total={b.total} />
            </div>
            {payOnline && (
              <p className="mt-3 text-center text-[11px] text-muted-foreground">
                Trouble paying?{" "}
                <a
                  className="font-semibold text-primary"
                  href={waLink(
                    RULES.whatsappNumber,
                    `Hi Jos Express, I need help paying for booking ${b.reference}.`,
                  )}
                >
                  WhatsApp us
                </a>
                . This page updates by itself once you pay.
              </p>
            )}
            {/* Manual bank transfer: only while Paystack keys are not set. */}
            {payOnline === false && (
              <>
                <dl className="mt-4 space-y-2 text-sm">
                  <CopyRow
                    label="Amount"
                    value={formatNGN(b.total)}
                    raw={String(b.total)}
                    copied={copied}
                    onCopy={copy}
                  />
                  <CopyRow label="Bank" value={RULES.bank.bankName} copied={copied} onCopy={copy} />
                  <CopyRow
                    label="Account name"
                    value={RULES.bank.accountName}
                    copied={copied}
                    onCopy={copy}
                  />
                  <CopyRow
                    label="Account no."
                    value={RULES.bank.accountNumber}
                    copied={copied}
                    onCopy={copy}
                    mono
                  />
                  <CopyRow
                    label="Narration"
                    value={b.reference}
                    copied={copied}
                    onCopy={copy}
                    mono
                  />
                </dl>
                <a
                  href={waLink(RULES.whatsappNumber, proofText)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-success text-sm font-semibold text-success-foreground"
                >
                  <MessageCircle className="h-4 w-4" /> I've paid: send receipt on WhatsApp
                </a>
                <p className="mt-2 text-center text-[11px] text-muted-foreground">
                  We confirm your seat as soon as we see the transfer. This page updates by itself.
                </p>
              </>
            )}
          </div>
        )}

        {paidLike && (
          <div className="rounded-2xl bg-card p-4 text-center shadow-card" data-clarity-mask="true">
            <p className="text-xs text-muted-foreground">Show this at the park</p>
            <p className="mt-1 font-mono text-3xl font-bold tracking-widest">{b.reference}</p>
            <ul className="mt-3 space-y-1 text-sm">
              {b.passengers.map((p) => (
                <li
                  key={p.seat_no}
                  className="flex justify-between border-t border-border pt-1 text-left"
                >
                  <span>{p.full_name}</span>
                  <span className="text-muted-foreground">
                    {seatLabel(p.seat_no, b.trip.layout, b.trip.capacity ?? undefined)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {b.status === "cancelled" && (
          <div className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
            {b.cancel_reason === "payment_timeout"
              ? "This hold expired before payment arrived, so the seat was released. If you were charged, message us on WhatsApp and we'll sort it out."
              : "This booking was cancelled. If you paid, your refund is being processed."}
          </div>
        )}

        <div className="rounded-2xl bg-card p-4 shadow-card">
          <h2 className="font-display text-sm font-bold">Departure</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <Info
              icon={<MapPin className="h-4 w-4" />}
              k="Board at"
              v={[b.trip.park_name, b.trip.park_address].filter(Boolean).join(", ") || "—"}
            />
            {b.trip.dropoff_point && (
              <Info icon={<MapPin className="h-4 w-4" />} k="Drop-off" v={b.trip.dropoff_point} />
            )}
            {b.trip.vehicle && (
              <Info
                icon={<Car className="h-4 w-4" />}
                k="Vehicle"
                v={`${b.trip.vehicle.type} · ${b.trip.vehicle.plate}`}
              />
            )}
            <Info
              icon={
                b.trip.guaranteed ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <Clock className="h-4 w-4" />
                )
              }
              k={b.trip.guaranteed ? "Leaves" : "Boarding"}
              v={
                b.trip.guaranteed
                  ? `${fmtLagosTime(b.trip.depart_at)}–${fmtLagosTime(leaveBy)}`
                  : "You board first; car leaves when full"
              }
            />
          </dl>
          <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
            Arrive 15 minutes early. Free cancellation until {cutoffLabel()}; after that, or if you
            miss the car, the fare is not refundable.
          </p>
        </div>

        {b.can_cancel && !showCancel && (
          <button
            onClick={() => setShowCancel(true)}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-destructive/30 bg-card p-3 text-sm font-semibold text-destructive"
          >
            <X className="h-4 w-4" /> Cancel booking
          </button>
        )}
        {showCancel && (
          <div className="space-y-3 rounded-2xl border border-destructive/30 bg-card p-4">
            <p className="flex gap-2 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              {b.status === "paid"
                ? "You'll get a full refund to the account you paid from."
                : "Your held seat will be released."}
            </p>
            <label className="block text-xs text-muted-foreground">
              Last 4 digits of the phone number on this booking ({b.contact_phone_masked})
              <input
                className="input mt-1"
                inputMode="numeric"
                maxLength={4}
                value={last4}
                onChange={(e) => setLast4(e.target.value.replace(/\D/g, ""))}
              />
            </label>
            {cancelMut.isError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {(cancelMut.error as Error).message}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setShowCancel(false)}
                className="h-11 rounded-xl border border-border text-sm font-semibold"
              >
                Keep it
              </button>
              <button
                onClick={() => cancelMut.mutate()}
                disabled={last4.length !== 4 || cancelMut.isPending}
                className="h-11 rounded-xl bg-destructive text-sm font-semibold text-destructive-foreground disabled:opacity-50"
              >
                {cancelMut.isPending ? "Cancelling…" : "Cancel booking"}
              </button>
            </div>
          </div>
        )}

        <Link to="/tickets" className="block py-2 text-center text-sm font-semibold text-primary">
          All my tickets
        </Link>
      </div>
    </MobileShell>
  );
}

function CopyRow({
  label,
  value,
  raw,
  mono,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  raw?: string;
  mono?: boolean;
  copied: string | null;
  onCopy: (label: string, value: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-2">
        <span className={`text-right font-semibold ${mono ? "font-mono" : ""}`}>{value}</span>
        <button
          type="button"
          onClick={() => onCopy(label, raw ?? value)}
          className="grid h-9 w-9 place-items-center rounded-lg bg-primary-soft text-primary"
          aria-label={`Copy ${label}`}
        >
          {copied === label ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </button>
      </dd>
    </div>
  );
}

function Info({ icon, k, v }: { icon: React.ReactNode; k: string; v: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="flex shrink-0 items-center gap-2 text-muted-foreground">
        {icon}
        {k}
      </dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
}
