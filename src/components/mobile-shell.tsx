import { Link, useRouterState } from "@tanstack/react-router";
import { Home, Ticket, MessageCircle } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { captureSource } from "@/lib/pilot-browser";
import { startAnalytics } from "@/lib/analytics";
import { PILOT, waLink } from "@/lib/pilot.config";

// Pilot navigation: booking, tickets and WhatsApp help only. Waybill,
// alerts and profile return after the pilot.
const tabs = [
  { to: "/", label: "Home", icon: Home, exact: true },
  { to: "/tickets", label: "Tickets", icon: Ticket, exact: false },
] as const;

export function MobileShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    captureSource();
    startAnalytics();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-[640px] pb-24">{children}</div>
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="mx-auto flex max-w-[640px] items-stretch justify-between px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
          {tabs.map((t) => {
            const active = t.exact ? pathname === t.to : pathname.startsWith(t.to);
            const Icon = t.icon;
            return (
              <Link
                key={t.to}
                to={t.to}
                className={[
                  "flex min-h-[56px] min-w-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                ].join(" ")}
              >
                <Icon
                  className={active ? "h-[22px] w-[22px]" : "h-[22px] w-[22px]"}
                  strokeWidth={active ? 2.4 : 2}
                />
                <span>{t.label}</span>
              </Link>
            );
          })}
          <a
            href={waLink(PILOT.whatsappNumber, "Hi Jos Express, I need help with a booking.")}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[56px] min-w-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <MessageCircle className="h-[22px] w-[22px]" strokeWidth={2} />
            <span>Help</span>
          </a>
        </div>
      </nav>
    </div>
  );
}

export function MobileHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold tracking-tight text-foreground">{title}</h1>
          {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>
    </header>
  );
}
