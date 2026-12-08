import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight, ArrowRightLeft, Bell, Calendar, MapPin, Users, Package,
  ShieldCheck, Clock, QrCode, Building2,
} from "lucide-react";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { Logo } from "@/components/role-shell";
import { CITIES, ROUTES_CATALOG, formatNGN } from "@/lib/format";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Jos Express — Book. Board. Travel." },
      { name: "description", content: "The digital motor park for Jos. Search trips, book seats, and send waybills in under 2 minutes." },
    ],
  }),
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState("Jos");
  const [to, setTo] = useState("Abuja");
  const [date, setDate] = useState(today);
  const [pax, setPax] = useState(1);

  const swap = () => { setFrom(to); setTo(from); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate({ to: "/search", search: { from, to, date, pax } as never });
  };

  return (
    <MobileShell>
      <section className="relative overflow-hidden bg-secondary px-5 pb-16 pt-10 text-secondary-foreground">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/30 blur-3xl" aria-hidden />
        <div className="absolute -left-16 bottom-0 h-56 w-56 rounded-full bg-primary/30 blur-3xl" aria-hidden />
        <div className="relative flex items-center justify-between">
          <Logo white />
          <Link to="/notifications" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/15">
            <Bell className="h-5 w-5" />
          </Link>
        </div>

        <div className="relative mt-8">
          <p className="text-sm text-secondary-foreground/70">Welcome to the digital motor park</p>
          <h1 className="mt-1 font-display text-[28px] font-bold leading-tight tracking-tight">
            Where in Plateau<br />or Abuja next?
          </h1>
        </div>
      </section>

      <section className="px-4">
        <form onSubmit={submit} className="mt-4 rounded-3xl bg-card p-4 shadow-elevated">

          <div className="rounded-2xl border border-border">
            <FieldRow icon={<MapPin className="h-5 w-5 text-primary" />} label="From">
              <select value={from} onChange={e => setFrom(e.target.value)} className="w-full bg-transparent text-base font-semibold outline-none">
                {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </FieldRow>
            <div className="relative">
              <div className="mx-4 h-px bg-border" />
              <button type="button" onClick={swap} aria-label="Swap" className="absolute right-4 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-border bg-card text-primary shadow-card active:scale-95">
                <ArrowRightLeft className="h-4 w-4" />
              </button>
            </div>
            <FieldRow icon={<MapPin className="h-5 w-5 text-destructive" />} label="To">
              <select value={to} onChange={e => setTo(e.target.value)} className="w-full bg-transparent text-base font-semibold outline-none">
                {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </FieldRow>
            <div className="mx-4 h-px bg-border" />
            <div className="grid grid-cols-2">
              <FieldRow icon={<Calendar className="h-5 w-5 text-primary" />} label="Date">
                <input type="date" value={date} min={today} onChange={e => setDate(e.target.value)} className="w-full bg-transparent text-base font-semibold outline-none" />
              </FieldRow>
              <FieldRow icon={<Users className="h-5 w-5 text-primary" />} label="Seats">
                <select value={pax} onChange={e => setPax(parseInt(e.target.value))} className="w-full bg-transparent text-base font-semibold outline-none">
                  {[1,2,3,4,5,6].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </FieldRow>
            </div>
          </div>
          <button type="submit" className="mt-4 grid h-14 w-full place-items-center rounded-2xl bg-primary text-base font-semibold text-primary-foreground shadow-card active:scale-[0.99]">
            Find departures
          </button>
        </form>
      </section>

      <section className="mt-6 grid grid-cols-3 gap-2 px-4">
        {[
          { icon: ShieldCheck, label: "Verified drivers" },
          { icon: QrCode, label: "QR tickets" },
          { icon: Clock, label: "Live updates" },
        ].map(({ icon: Icon, label }) => (
          <div key={label} className="flex flex-col items-center gap-1 rounded-2xl bg-card p-3 text-center shadow-card">
            <Icon className="h-5 w-5 text-primary" />
            <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
          </div>
        ))}
      </section>

      <section className="mt-8 px-4">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-base font-bold">Daily routes</h2>
          <Link to="/search" search={{ from: "Jos", to: "Abuja", date: today, pax: 1 } as never} className="text-xs font-semibold text-primary">See all</Link>
        </div>
        <div className="mt-3 -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ROUTES_CATALOG.map(r => (
            <Link
              key={r.id}
              to="/search"
              search={{ from: r.from, to: r.to, date: today, pax: 1 } as never}
              className={`min-w-[220px] shrink-0 rounded-2xl bg-card p-4 shadow-card active:scale-[0.98] ${r.status !== "Active" ? "opacity-70" : ""}`}
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{r.from}</p>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="mt-1 font-display text-base font-semibold">{r.to}</p>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-xs text-muted-foreground">from</span>
                <span className="font-display text-lg font-bold text-primary">{formatNGN(r.baseFare + 500)}</span>
              </div>
              {r.status !== "Active" && <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-accent-foreground">Coming soon</p>}
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-6 grid grid-cols-2 gap-3 px-4">
        <Link to="/waybill" className="rounded-2xl bg-accent p-4 text-accent-foreground shadow-card">
          <Package className="h-6 w-6" />
          <p className="mt-3 font-display text-base font-semibold">Send a waybill</p>
          <p className="text-xs opacity-80">Parcels & documents</p>
        </Link>
        <Link to="/tickets" className="rounded-2xl bg-card p-4 shadow-card">
          <QrCode className="h-6 w-6 text-primary" />
          <p className="mt-3 font-display text-base font-semibold">My tickets</p>
          <p className="text-xs text-muted-foreground">Boarding & history</p>
        </Link>
      </section>

      <section className="mt-6 px-4">
        <Link to="/auth" className="flex items-center justify-between rounded-2xl border border-dashed border-border bg-card p-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            <Building2 className="h-4 w-4" />
            Driver, staff, or park admin? <span className="font-semibold text-foreground">Sign in</span>
          </span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </MobileShell>
  );
}

function FieldRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-3 px-4 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-soft">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
        {children}
      </span>
    </label>
  );
}

export { MobileHeader };