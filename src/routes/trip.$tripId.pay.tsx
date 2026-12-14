import { track } from "@/lib/analytics";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { getTripFn } from "@/lib/trips.functions";
import { createGuestBookingFn } from "@/lib/pilot.functions";
import { formatNGN } from "@/lib/format";
import {
  RULES,
  fmtLagosDateTime,
  fmtLagosTime,
  seatLabel,
  toIntlPhone,
  cutoffLabel,
} from "@/lib/pilot.config";
import { getSource, rememberTicket } from "@/lib/pilot-browser";
import { requireOnline } from "@/pwa/require-online";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, ShieldCheck, Clock, Landmark, CreditCard } from "lucide-react";
import { usePayOnline } from "@/lib/use-payment-options";
import { privatePage } from "@/lib/seo";

// A single seat in the URL (?seats=2) is parsed as a number; accept both.
const search = z.object({
  seats: z.union([z.string(), z.number()]).transform(String).default(""),
});

export const Route = createFileRoute("/trip/$tripId/pay")({
  validateSearch: (s) => search.parse(s),
  head: () => privatePage("Your details"),
  component: PayPage,
});

function PayPage() {
  const { tripId } = Route.useParams();
  const { seats } = Route.useSearch();
  const navigate = useNavigate();
  const get = useServerFn(getTripFn);
  const create = useServerFn(createGuestBookingFn);
  const payOnline = usePayOnline();

  const { data: trip } = useQuery({
    queryKey: ["trip", tripId],
    queryFn: () => get({ data: { id: tripId } }),
  });

  const seatNums: number[] = seats
    .split(",")
    .map((s: string) => Number(s))
    .filter((n: number) => Number.isFinite(n) && n > 0);

  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  // Signed-in customers: start with their account email.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const email = data.session?.user?.email;
      if (email) setContactEmail((cur) => cur || email);
    });
  }, []);
  const [others, setOthers] = useState<string[]>(() => seatNums.slice(1).map(() => ""));
  const [agreed, setAgreed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      create({
        data: {
          tripId,
          seats: seatNums,
          contactName: contactName.trim(),
          contactPhone: contactPhone.trim(),
          contactEmail: contactEmail.trim(),
          passengers: seatNums.map((_, i) => ({
            name: (i === 0 ? contactName : others[i - 1] || "").trim(),
          })),
          source: getSource(),
        },
      }),
    onSuccess: ({ reference }) => {
      track("booking_created", { trip: tripId, seats: seatNums.length });
      rememberTicket(reference);
      // With Paystack on, the ticket page opens the payment window straight away.
      if (payOnline) navigate({ href: `/booking/${reference}?pay=1` });
      else navigate({ to: "/booking/$ref", params: { ref: reference } });
    },
  });

  if (!trip) {
    return (
      <MobileShell>
        <MobileHeader title="Loading…" />
        <div className="grid h-32 place-items-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      </MobileShell>
    );
  }

  const total = trip.fare * seatNums.length;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (contactName.trim().length < 2) return setFormError("Enter your full name.");
    if (!toIntlPhone(contactPhone))
      return setFormError("Enter a valid Nigerian phone number, e.g. 0803 123 4567.");
    if (contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim()))
      return setFormError("That email address doesn't look right.");
    if (others.some((n) => n.trim().length < 2))
      return setFormError("Enter a name for every seat.");
    if (!agreed) return setFormError("Please accept the booking terms.");
    if (!requireOnline({ action: "reserve your seat", retry: () => mutation.mutate() })) return;
    mutation.mutate();
  };

  return (
    <MobileShell>
      <MobileHeader
        title="Your details"
        subtitle={`${trip.from} → ${trip.to} · ${fmtLagosDateTime(trip.depart_at)}`}
      />
      <form onSubmit={submit} className="space-y-4 px-4 py-4" noValidate>
        <div className="rounded-2xl bg-card p-4 shadow-card">
          <h2 className="font-display text-sm font-bold">
            Lead passenger · {seatLabel(seatNums[0], trip.layout, trip.capacity)}
          </h2>
          <div className="mt-3 space-y-3">
            <label className="block">
              <span className="text-xs font-medium text-muted-foreground">Full name</span>
              <input
                className="input mt-1"
                autoComplete="name"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                required
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-muted-foreground">
                Phone number (WhatsApp)
              </span>
              <input
                className="input mt-1"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="0803 123 4567"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                required
              />
              <span className="mt-1 block text-[11px] text-muted-foreground">
                We send your ticket and reminders here.
              </span>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-muted-foreground">Email</span>
              <input
                className="input mt-1"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
              />
              <span className="mt-1 block text-[11px] text-muted-foreground">
                For payment details, your ticket and trip reminders.
              </span>
            </label>
          </div>
          {seatNums.slice(1).map((seat, i) => (
            <label key={seat} className="mt-3 block">
              <span className="text-xs font-medium text-muted-foreground">
                Passenger name · {seatLabel(seat, trip.layout, trip.capacity)}
              </span>
              <input
                className="input mt-1"
                value={others[i] ?? ""}
                onChange={(e) =>
                  setOthers((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))
                }
                required
              />
            </label>
          ))}
        </div>

        <div className="rounded-2xl bg-card p-4 shadow-card">
          <h2 className="font-display text-sm font-bold">Summary</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <Row k="Departure" v={fmtLagosDateTime(trip.depart_at)} />
            <Row k="From" v={trip.park_name ?? "—"} />
            {trip.dropoff_point && <Row k="Drop-off" v={trip.dropoff_point} />}
            <Row k="Seats" v={seatNums.join(", ")} />
            <Row k={`${formatNGN(trip.fare)} × ${seatNums.length}`} v={formatNGN(total)} />
            <div className="my-2 h-px bg-border" />
            <Row k={payOnline ? "Total" : "Total to transfer"} v={formatNGN(total)} bold />
          </dl>
        </div>

        <div className="space-y-3 rounded-2xl bg-primary-soft p-4 text-xs text-primary">
          <p className="flex gap-2">
            {payOnline ? (
              <>
                <CreditCard className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <b>Pay securely with Paystack</b>: card, bank transfer or USSD. Your seat is
                  confirmed the moment you pay. We hold it for {RULES.holdMinutes} minutes.
                </span>
              </>
            ) : (
              <>
                <Landmark className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <b>Pay by bank transfer.</b> We hold your seat for {RULES.holdMinutes} minutes.
                  Transfer details and a WhatsApp button for your receipt are on the next screen.
                </span>
              </>
            )}
          </p>
          <p className="flex gap-2">
            {trip.guaranteed ? (
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>
              {trip.guaranteed ? (
                <>
                  <b>Guaranteed departure.</b> The car leaves between {fmtLagosTime(trip.depart_at)}{" "}
                  and{" "}
                  {fmtLagosTime(
                    new Date(
                      new Date(trip.depart_at).getTime() + RULES.departureWindowMinutes * 60_000,
                    ).toISOString(),
                  )}
                  .
                </>
              ) : (
                <>
                  <b>Priority boarding.</b> You board first; the car leaves when full.
                </>
              )}
            </span>
          </p>
        </div>

        <label className="flex min-h-[44px] items-start gap-3 rounded-2xl bg-card p-4 text-xs shadow-card">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          <span className="text-muted-foreground">
            I understand: <b className="text-foreground">free cancellation until {cutoffLabel()}</b>
            . After that, or if I miss the car, the fare is not refundable. Arrive at the park 15
            minutes early. I agree to the{" "}
            <a href="/terms" target="_blank" rel="noopener" className="underline">
              Terms of Service
            </a>{" "}
            and{" "}
            <a href="/privacy" target="_blank" rel="noopener" className="underline">
              Privacy Policy
            </a>
            .
          </span>
        </label>

        {(formError || mutation.isError) && (
          <p
            role="alert"
            className="rounded-xl bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive"
          >
            {formError ?? (mutation.error as Error).message}
          </p>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className="grid h-14 w-full place-items-center rounded-2xl bg-primary text-base font-semibold text-primary-foreground shadow-card disabled:opacity-60"
        >
          {mutation.isPending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : payOnline ? (
            `Continue to payment · ${formatNGN(total)}`
          ) : (
            `Hold my seat${seatNums.length > 1 ? "s" : ""} · ${formatNGN(total)}`
          )}
        </button>
        <Link to="/" className="block py-2 text-center text-xs text-muted-foreground">
          Cancel
        </Link>
      </form>
    </MobileShell>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className={bold ? "font-semibold" : "text-muted-foreground"}>{k}</dt>
      <dd
        className={`text-right ${bold ? "font-display text-base font-bold text-primary" : "font-medium"}`}
      >
        {v}
      </dd>
    </div>
  );
}
