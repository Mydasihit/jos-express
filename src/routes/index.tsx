import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  Calendar,
  MapPin,
  Users,
  ShieldCheck,
  Clock,
  Armchair,
  Building2,
  Ticket,
} from "lucide-react";
import { MobileShell } from "@/components/mobile-shell";
import { Logo } from "@/components/role-shell";
import { formatNGN } from "@/lib/format";
import { PILOT, PILOT_CITIES, lagosToday } from "@/lib/pilot.config";
import { usePayOnline } from "@/lib/use-payment-options";
import { ORGANIZATION_LD, SITE_NAME, SITE_URL, jsonLd, publicPage } from "@/lib/seo";

/** Shown on the page and sent to search engines as FAQ structured data. */
const FAQ = [
  {
    q: "How much is a seat from Jos to Abuja?",
    a: `${formatNGN(PILOT.fare)} per seat. That's the full price, and you pay online when you book.`,
  },
  {
    q: "What time does the car leave Jos?",
    a: `9:00am. The car leaves within ${PILOT.departureWindowMinutes} minutes of that, even if it isn't full.`,
  },
  {
    q: "Where do I board, and where do I get dropped in Abuja?",
    a: `You board at Ngo Talatu Jang Park in Jos. We drop you at ${PILOT.abujaDropoff}, Abuja.`,
  },
  {
    q: "How many people are in the car?",
    a: "Four passengers and the driver. One in front, three at the back. No squeezing.",
  },
  {
    q: "How do I pay?",
    a: "Online with Paystack: card, bank transfer or USSD. Your seat is confirmed as soon as you pay.",
  },
  {
    q: "Can I cancel?",
    a: "Yes. Cancel free until 8pm the night before you travel. After that, a missed trip isn't refunded.",
  },
];

export const Route = createFileRoute("/")({
  head: () => ({
    ...publicPage({
      title: `Jos to Abuja — Guaranteed Seat from ${formatNGN(PILOT.fare)} | Jos Express`,
      description: `Book your seat from Jos to Abuja online. 4 passengers per car, 9:00am departure from Jos, drop-off at ${PILOT.abujaDropoff}. ${formatNGN(PILOT.fare)} per seat, pay with card, transfer or USSD.`,
      path: "/",
    }),
    scripts: [
      jsonLd(ORGANIZATION_LD),
      jsonLd({
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: SITE_NAME,
        url: SITE_URL,
      }),
      jsonLd({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: FAQ.map(({ q, a }) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      }),
    ],
  }),
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const payOnline = usePayOnline();
  const today = lagosToday();
  const [from, setFrom] = useState<string>("Jos");
  const [to, setTo] = useState<string>("Abuja");
  const [date, setDate] = useState(today);
  const [pax, setPax] = useState(1);

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate({ to: "/search", search: { from, to, date, pax } as never });
  };

  return (
    <MobileShell>
      <section className="relative overflow-hidden bg-secondary px-5 pb-16 pt-10 text-secondary-foreground">
        <div
          className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/30 blur-3xl"
          aria-hidden
        />
        <div
          className="absolute -left-16 bottom-0 h-56 w-56 rounded-full bg-primary/30 blur-3xl"
          aria-hidden
        />
        <div className="relative flex items-center justify-between">
          <Logo white />
          <Link
            to="/tickets"
            className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/15"
            aria-label="My tickets"
          >
            <Ticket className="h-5 w-5" />
          </Link>
        </div>

        <div className="relative mt-8">
          <p className="text-sm text-secondary-foreground/70">
            5-seater comfort · 4 passengers per car
          </p>
          <h1 className="mt-1 font-display text-[28px] font-bold leading-tight tracking-tight">
            Jos to Abuja.
            <br />
            Your seat, guaranteed.
          </h1>
          <p className="mt-2 text-sm text-secondary-foreground/80">
            {formatNGN(PILOT.fare)} per seat · book by 8pm the night before
          </p>
        </div>
      </section>

      <section className="px-4">
        <form
          onSubmit={submit}
          className="relative z-10 -mt-8 rounded-3xl bg-card p-4 shadow-elevated"
        >
          <div className="rounded-2xl border border-border">
            <FieldRow icon={<MapPin className="h-5 w-5 text-primary" />} label="From">
              <select
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full bg-transparent text-base font-semibold outline-none"
              >
                {PILOT_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FieldRow>
            <div className="relative">
              <div className="mx-4 h-px bg-border" />
              <button
                type="button"
                onClick={swap}
                aria-label="Swap origin and destination"
                className="absolute right-4 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-border bg-card text-primary shadow-card active:scale-95"
              >
                <ArrowRightLeft className="h-4 w-4" />
              </button>
            </div>
            <FieldRow icon={<MapPin className="h-5 w-5 text-destructive" />} label="To">
              <select
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full bg-transparent text-base font-semibold outline-none"
              >
                {PILOT_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FieldRow>
            <div className="mx-4 h-px bg-border" />
            <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <FieldRow icon={<Calendar className="h-5 w-5 text-primary" />} label="Date">
                <input
                  type="date"
                  value={date}
                  min={today}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-w-0 bg-transparent text-sm font-semibold outline-none"
                />
              </FieldRow>
              <FieldRow icon={<Users className="h-5 w-5 text-primary" />} label="Seats">
                <select
                  value={pax}
                  onChange={(e) => setPax(parseInt(e.target.value))}
                  className="w-full bg-transparent text-base font-semibold outline-none"
                >
                  {Array.from({ length: PILOT.capacity }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </FieldRow>
            </div>
          </div>
          <button
            type="submit"
            disabled={from === to}
            className="mt-4 grid h-14 w-full place-items-center rounded-2xl bg-primary text-base font-semibold text-primary-foreground shadow-card active:scale-[0.99] disabled:opacity-50"
          >
            {from === to ? "Pick two different cities" : "Find departures"}
          </button>
        </form>
      </section>

      <section className="mt-6 grid grid-cols-3 gap-2 px-4">
        {[
          { icon: Armchair, label: "4 per car, no squeezing" },
          { icon: Clock, label: "Fixed departure time" },
          { icon: ShieldCheck, label: "Board first at the park" },
        ].map(({ icon: Icon, label }) => (
          <div
            key={label}
            className="flex flex-col items-center gap-1 rounded-2xl bg-card p-3 text-center shadow-card"
          >
            <Icon className="h-5 w-5 text-primary" />
            <span className="text-[11px] font-medium leading-tight text-muted-foreground">
              {label}
            </span>
          </div>
        ))}
      </section>

      <section className="mt-6 px-4">
        <div className="rounded-2xl bg-card p-4 shadow-card">
          <h2 className="font-display text-base font-bold">How it works</h2>
          <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              <span className="font-semibold text-foreground">1. Pick your seat</span> and enter
              your name and phone.
            </li>
            <li>
              {payOnline === false ? (
                <>
                  <span className="font-semibold text-foreground">2. Pay by bank transfer</span>{" "}
                  within {PILOT.holdMinutes} minutes and send proof on WhatsApp.
                </>
              ) : (
                <>
                  <span className="font-semibold text-foreground">2. Pay with Paystack</span>: card,
                  bank transfer or USSD. Your seat is confirmed instantly.
                </>
              )}
            </li>
            <li>
              <span className="font-semibold text-foreground">3. Show your ticket</span> at the
              park. You board first.
            </li>
          </ol>
          <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
            Free cancellation until 8pm the night before. After that, a missed trip is not
            refundable.
          </p>
        </div>
      </section>

      <section className="mt-6 px-4">
        <div className="rounded-2xl bg-card p-4 shadow-card">
          <h2 className="font-display text-base font-bold">Questions</h2>
          <div className="mt-2 divide-y divide-border">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="group py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-foreground">
                  {q}
                  <span
                    className="text-muted-foreground transition group-open:rotate-45"
                    aria-hidden
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2 text-sm text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-6 px-4">
        <Link
          to="/auth"
          className="flex min-h-[44px] items-center justify-between rounded-2xl border border-dashed border-border bg-card p-4 text-sm text-muted-foreground"
        >
          <span className="flex items-center gap-2">
            <Building2 className="h-4 w-4" />
            Staff or admin? <span className="font-semibold text-foreground">Sign in</span>
          </span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </MobileShell>
  );
}

function FieldRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 items-center gap-3 px-4 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-soft">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        {children}
      </span>
    </label>
  );
}
