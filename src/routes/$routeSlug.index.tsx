import { createFileRoute, notFound } from "@tanstack/react-router";
import { getRouteContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { parseRouteSlug } from "@/lib/seo";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd, busTripsLd, faqLd } from "@/lib/seo/schema";
import {
  GUIDES,
  STATIC_PAGES,
  lagosClock,
  lagosDay,
  monthYear,
  naira,
  resolvedFaqs,
  routeAnswer,
  routeMeta,
  routeName,
  routePaths,
} from "@/lib/seo/content";
import {
  BookButton,
  Card,
  Departures,
  FaqList,
  FareTable,
  H1,
  H2,
  MoreLink,
  Prose,
  PublicPage,
  WhatsAppButton,
} from "@/components/seo/public-page";

export const Route = createFileRoute("/$routeSlug/")({
  loader: async ({ params }) => {
    if (!parseRouteSlug(params.routeSlug)) throw notFound();
    const [content, index] = await Promise.all([
      getRouteContentFn({ data: { slug: params.routeSlug } }),
      getSiteIndexFn(),
    ]);
    if (!content) throw notFound();
    return { content, index };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const c = loaderData.content;
    const path = routePaths(c.route).main;
    return publicHead({ ...routeMeta(c), path }, loaderData.index, [
      breadcrumbLd([
        { name: "Home", path: "/" },
        { name: routeName(c.route), path },
      ]),
      ...busTripsLd(c, path),
      faqLd(resolvedFaqs(c.faqs, c)),
    ]);
  },
  component: RoutePage,
});

function RoutePage() {
  const { content: c, index } = Route.useLoaderData();
  const p = routePaths(c.route);
  const name = routeName(c.route);
  const next = c.departures[0];
  const faqs = resolvedFaqs(c.faqs, c);
  const hasTrips = c.departures.length > 0 || !!c.departureLabel;
  const book = next ? `/trip/${next.id}/seats?pax=1` : p.main;

  return (
    <PublicPage
      index={index}
      bookHref={book}
      crumbs={[
        { name: "Home", path: "/" },
        { name, path: p.main },
      ]}
    >
      <Card>
        <H1>{name}: book your seat online</H1>
        <p className="mt-2 text-sm text-foreground">{routeAnswer(c)}</p>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-primary-soft p-2">
            <dt className="text-[11px] text-muted-foreground">Price per seat</dt>
            <dd className="font-display text-lg font-bold text-primary">{naira(c.route.fare)}</dd>
          </div>
          <div className="rounded-xl bg-primary-soft p-2">
            <dt className="text-[11px] text-muted-foreground">Next departure</dt>
            <dd className="text-sm font-semibold text-foreground">
              {next ? `${lagosDay(next.departAt)}, ${lagosClock(next.departAt)}` : "Coming soon"}
            </dd>
          </div>
          <div className="rounded-xl bg-primary-soft p-2">
            <dt className="text-[11px] text-muted-foreground">Seats left</dt>
            <dd className="text-sm font-semibold text-foreground">
              {next ? `${next.seatsLeft} of ${next.capacity}` : "—"}
            </dd>
          </div>
        </dl>
        <div className="mt-4">
          {next ? (
            <BookButton href={book}>Book a seat · {naira(next.fare)}</BookButton>
          ) : (
            <WhatsAppButton
              number={c.settings.whatsapp}
              text={`Hi Jos Express, please add me to the ${name} waitlist.`}
            >
              Join the WhatsApp waitlist
            </WhatsAppButton>
          )}
        </div>
      </Card>

      {hasTrips && (
        <Card>
          <H2>Next departures</H2>
          <div className="mt-1">
            <Departures c={c} />
          </div>
          <a
            href={`/search?from=${encodeURIComponent(c.route.origin)}&to=${encodeURIComponent(c.route.destination)}`}
            className="mt-2 block text-sm font-semibold text-primary"
          >
            See all dates
          </a>
        </Card>
      )}

      <Card>
        <H2>How it works</H2>
        <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
          <li>
            <span className="font-semibold text-foreground">1. Pick your seat</span> and enter your
            name and phone.
          </li>
          <li>
            <span className="font-semibold text-foreground">2. Pay online</span> with card, bank
            transfer or USSD. Your seat is confirmed straight away.
          </li>
          <li>
            <span className="font-semibold text-foreground">3. Show your ticket</span> at the park.
            You board first.
          </li>
        </ol>
      </Card>

      <Card>
        <H2>Pickup and drop-off</H2>
        <Prose>
          <p className="mt-2">
            <span className="font-semibold text-foreground">Pickup:</span>{" "}
            {c.park ? (
              <>
                <a className="font-semibold text-primary" href={`/parks/${c.park.slug}`}>
                  {c.park.name}
                </a>
                , {c.park.address}.
              </>
            ) : (
              `${c.route.origin}. The park is shown on your ticket.`
            )}
          </p>
          <p>
            <span className="font-semibold text-foreground">Drop-off:</span>{" "}
            {c.dropoff ? `${c.dropoff}, ${c.route.destination}.` : c.route.destination + "."}{" "}
            {c.route.destination === "Abuja" && (
              <a className="font-semibold text-primary" href={STATIC_PAGES.dropoff}>
                Getting on from the drop-off
              </a>
            )}
          </p>
          {c.route.distanceKm && c.route.durationHrs && (
            <p>
              About {c.route.distanceKm} km by road, roughly {c.route.durationHrs} hours depending
              on traffic.
            </p>
          )}
        </Prose>
      </Card>

      <Card>
        <H2>What's included</H2>
        <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
          <li>4 passengers per car: one in front, three at the back. No squeezing.</li>
          <li>
            A guaranteed departure{c.departureLabel ? ` at ${c.departureLabel}` : ""}. The car
            leaves within 30 minutes of that, full or not.
          </li>
          <li>You board first at the park. No waiting for the car to fill.</li>
          <li>Your ticket on your phone, and a reminder the night before.</li>
        </ul>
      </Card>

      <Card>
        <H2>Booking and cancellation</H2>
        <Prose>
          <p className="mt-2">
            Booking closes at {c.cutoffLabel} the night before you travel. We hold your seat for{" "}
            {c.holdMinutes} minutes while you pay.
          </p>
          <p>
            Cancel free from your ticket page until {c.cutoffLabel} the night before. After that, a
            missed trip is not refunded.
          </p>
        </Prose>
      </Card>

      {c.marketFares.length > 0 && (
        <Card>
          <H2>
            {name} fares compared ({monthYear(c.marketFares[0].checkedAt)})
          </H2>
          <div className="mt-3">
            <FareTable c={c} />
          </div>
          <div className="mt-3 space-y-2">
            <MoreLink href={p.fare}>Full {name} fare guide</MoreLink>
            <MoreLink href={p.compare}>Compare 5-seater options</MoreLink>
          </div>
        </Card>
      )}

      {c.testimonials.length > 0 && (
        <Card>
          <H2>What passengers say</H2>
          <ul className="mt-2 space-y-3">
            {c.testimonials.map((t) => (
              <li key={t.firstName + t.travelMonth + t.quote.slice(0, 12)}>
                <blockquote className="text-sm text-foreground">“{t.quote}”</blockquote>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t.firstName}, travelled {monthYear(t.travelMonth)}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {faqs.length > 0 && (
        <Card>
          <H2>{name} questions</H2>
          <FaqList faqs={faqs} />
        </Card>
      )}

      <Card>
        <H2>Plan your trip</H2>
        <div className="mt-3 space-y-2">
          {hasTrips && <MoreLink href={p.times}>{name} departure times</MoreLink>}
          {c.route.origin === "Jos" && c.route.destination === "Abuja" && (
            <MoreLink href={GUIDES.travel.path}>Jos to Abuja travel guide</MoreLink>
          )}
          <MoreLink href={STATIC_PAGES.faq}>All booking questions</MoreLink>
        </div>
      </Card>

      {next && <BookButton href={book}>Book a seat · {naira(next.fare)}</BookButton>}
    </PublicPage>
  );
}
