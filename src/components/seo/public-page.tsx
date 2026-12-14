// Building blocks for the public SEO pages: layout, breadcrumbs, live
// departures, fare tables, FAQs and the site footer. Everything renders on the
// server from loader data, so search engines see it without JavaScript.

import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ArrowRight, MessageCircle } from "lucide-react";
import { MobileShell } from "@/components/mobile-shell";
import { Logo } from "@/components/role-shell";
import { waLink } from "@/lib/pilot.config";
import {
  GUIDES,
  STATIC_PAGES,
  lagosClock,
  lagosDay,
  naira,
  routeName,
  routePaths,
  type Faq,
  type RouteContent,
  type SiteIndex,
} from "@/lib/seo/content";

export { FareTable } from "./fare-table";

export type Crumb = { name: string; path: string };

export function PublicPage({
  children,
  crumbs,
  index,
  bookHref,
}: {
  children: ReactNode;
  crumbs?: Crumb[];
  index: SiteIndex | null;
  /** Where the header's "Book a seat" button goes. */
  bookHref?: string;
}) {
  const main = index?.routes.find((r) => r.hasDepartures) ?? index?.routes[0];
  const href = bookHref ?? (main ? routePaths(main).main : "/");
  return (
    <MobileShell>
      <div className="flex items-center justify-between border-b border-border bg-card px-4 py-3">
        <Link to="/" aria-label="Jos Express home">
          <Logo />
        </Link>
        <a
          href={href}
          className="inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
        >
          Book a seat
        </a>
      </div>
      {crumbs && crumbs.length > 1 && <Breadcrumbs items={crumbs} />}
      <main className="space-y-5 px-4 py-5">{children}</main>
      <SiteFooter index={index} />
    </MobileShell>
  );
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="px-4 pt-3 text-xs text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={it.path} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden>›</span>}
            {i === items.length - 1 ? (
              <span aria-current="page">{it.name}</span>
            ) : (
              <a href={it.path} className="hover:text-foreground">
                {it.name}
              </a>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-card p-4 shadow-card ${className}`}>{children}</section>
  );
}

export function H1({ children }: { children: ReactNode }) {
  return (
    <h1 className="font-display text-[26px] font-bold leading-tight tracking-tight text-foreground">
      {children}
    </h1>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="font-display text-base font-bold text-foreground">{children}</h2>;
}

export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed text-muted-foreground [&_li_a]:font-medium [&_li_a]:text-foreground [&_li_a]:underline [&_li_a]:underline-offset-2 [&_p_a]:font-medium [&_p_a]:text-foreground [&_p_a]:underline [&_p_a]:underline-offset-2">
      {children}
    </div>
  );
}

export function BookButton({
  href,
  children = "Book a seat",
}: {
  href: string;
  children?: ReactNode;
}) {
  return (
    <a
      href={href}
      className="grid h-12 w-full place-items-center rounded-2xl bg-primary text-sm font-semibold text-primary-foreground"
    >
      {children}
    </a>
  );
}

/** The next live departures with seats left and a Book button each. */
export function Departures({ c }: { c: RouteContent }) {
  if (!c.departures.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No departures are open for booking right now. Message us on WhatsApp and we'll tell you the
        next one.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border">
      {c.departures.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {lagosDay(d.departAt)}, {lagosClock(d.departAt)}
            </p>
            <p className="text-xs text-muted-foreground">
              {naira(d.fare)} ·{" "}
              {d.seatsLeft > 0 ? `${d.seatsLeft} of ${d.capacity} seats left` : "Full"}
            </p>
          </div>
          {d.seatsLeft > 0 ? (
            <a
              href={`/trip/${d.id}/seats?pax=1`}
              className="inline-flex h-11 shrink-0 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              Book
            </a>
          ) : (
            <span className="text-xs font-semibold text-muted-foreground">Full</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="divide-y divide-border">
      {faqs.map(({ question, answer }) => (
        <details key={question} className="group py-3">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-foreground">
            <h3 className="text-sm font-semibold">{question}</h3>
            <span className="text-muted-foreground transition group-open:rotate-45" aria-hidden>
              +
            </span>
          </summary>
          <p className="mt-2 text-sm text-muted-foreground">{answer}</p>
        </details>
      ))}
    </div>
  );
}

export function WhatsAppButton({
  number,
  text,
  children,
}: {
  number: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <a
      href={waLink(number, text)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-foreground"
    >
      <MessageCircle className="h-4 w-4" /> {children}
    </a>
  );
}

export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="flex min-h-[44px] items-center justify-between rounded-xl border border-border px-3 text-sm font-medium text-foreground"
    >
      {children}
      <ArrowRight className="h-4 w-4 text-muted-foreground" />
    </a>
  );
}

/** Internal links to every public page, plus the business details. */
export function SiteFooter({ index }: { index: SiteIndex | null }) {
  const s = index?.settings;
  return (
    <footer className="mt-4 border-t border-border px-4 py-6 text-sm">
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        {index?.routes.map((r) => {
          const p = routePaths(r);
          return (
            <div key={r.id} className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {routeName(r)}
              </p>
              <a className="block text-foreground" href={p.main}>
                Book {routeName(r)}
              </a>
              {r.hasMarketFares && (
                <a className="block text-foreground" href={p.fare}>
                  Fares
                </a>
              )}
              {r.hasDepartures && (
                <a className="block text-foreground" href={p.times}>
                  Departure times
                </a>
              )}
              {r.hasMarketFares && (
                <a className="block text-foreground" href={p.compare}>
                  5-seater options
                </a>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {index?.parks.map((p) => (
          <a key={p.id} className="text-foreground" href={`/parks/${p.slug}`}>
            {p.name}
          </a>
        ))}
        <a className="text-foreground" href={STATIC_PAGES.dropoff}>
          Abuja drop-off points
        </a>
        <a className="text-foreground" href={GUIDES.travel.path}>
          Jos to Abuja travel guide
        </a>
        <a className="text-foreground" href={GUIDES.christmas.path}>
          Christmas travel
        </a>
        <a className="text-foreground" href={STATIC_PAGES.faq}>
          FAQ
        </a>
        <a className="text-foreground" href={STATIC_PAGES.about}>
          About us
        </a>
        <a className="text-foreground" href={STATIC_PAGES.contact}>
          Contact
        </a>
        <a className="text-foreground" href={STATIC_PAGES.privacy}>
          Privacy Policy
        </a>
        <a className="text-foreground" href={STATIC_PAGES.terms}>
          Terms of Service
        </a>
      </div>
      {s && (
        <p className="mt-5 text-xs text-muted-foreground">
          Jos Express is run by{" "}
          <a
            href="https://yaries.com/"
            target="_blank"
            rel="noopener"
            className="font-medium text-foreground underline-offset-2 hover:underline"
          >
            {s.legalName}
          </a>
          . WhatsApp or call{" "}
          <a
            href={waLink(s.whatsapp, "Hi Jos Express, I have a question.")}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-foreground underline-offset-2 hover:underline"
          >
            {s.phoneDisplay}
          </a>
          .
        </p>
      )}
    </footer>
  );
}
