import { createFileRoute, notFound } from "@tanstack/react-router";
import { getRouteContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { parseRouteSlug } from "@/lib/seo";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd } from "@/lib/seo/schema";
import {
  compareMeta,
  isStale,
  longDate,
  naira,
  oldestCheck,
  priceText,
  routeName,
  routePaths,
  type MarketFare,
} from "@/lib/seo/content";
import {
  BookButton,
  Card,
  H1,
  H2,
  MoreLink,
  Prose,
  PublicPage,
} from "@/components/seo/public-page";

const isFiveSeater = (f: MarketFare) => f.seats === 4;

export const Route = createFileRoute("/compare/$compareSlug")({
  loader: async ({ params }) => {
    const m = /^(.+)-5-seater$/.exec(params.compareSlug);
    if (!m || !parseRouteSlug(m[1])) throw notFound();
    const [content, index] = await Promise.all([
      getRouteContentFn({ data: { slug: m[1] } }),
      getSiteIndexFn(),
    ]);
    if (!content) throw notFound();
    return { content, index };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const c = loaderData.content;
    const p = routePaths(c.route);
    return publicHead(
      { ...compareMeta(c), path: p.compare, noindex: !c.marketFares.some(isFiveSeater) },
      loaderData.index,
      [
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: routeName(c.route), path: p.main },
          { name: "5-seater options", path: p.compare },
        ]),
      ],
    );
  },
  component: ComparePage,
});

function ComparePage() {
  const { content: c, index } = Route.useLoaderData();
  const p = routePaths(c.route);
  const name = routeName(c.route);
  const rows = c.marketFares.filter(isFiveSeater);
  const prices = [c.route.fare, ...rows.map((r) => r.price)];
  const checked = oldestCheck(rows);
  const stale = rows.some((r) => isStale(r.checkedAt));

  return (
    <PublicPage
      index={index}
      bookHref={p.main}
      crumbs={[
        { name: "Home", path: "/" },
        { name, path: p.main },
        { name: "5-seater options", path: p.compare },
      ]}
    >
      <Card>
        <H1>{name} 5-seater options compared</H1>
        <p className="mt-2 text-sm text-foreground">
          We know of {rows.length + 1} 5-seater options from {name}, from{" "}
          {naira(Math.min(...prices))} to {naira(Math.max(...prices))} per seat. Here is each one
          side by side, with times, pickup point and how to book.
        </p>
      </Card>

      <Card>
        <H2>5-seater cars from {name}</H2>
        {stale && (
          <p
            role="status"
            data-testid="stale-fare-warning"
            className="mt-3 rounded-lg bg-warning/15 px-3 py-2 text-xs font-medium text-foreground"
          >
            Some of these prices were last checked more than 45 days ago and may have changed.
          </p>
        )}
        <div className="-mx-4 mt-3 overflow-x-auto px-4">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Operator
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Price per seat
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Departures
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Pickup
                </th>
                <th scope="col" className="py-2 font-medium">
                  How to book
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-border bg-primary-soft/60">
                <td className="py-2 pr-3 font-semibold text-foreground">Jos Express</td>
                <td className="py-2 pr-3 font-semibold text-foreground">{naira(c.route.fare)}</td>
                <td className="py-2 pr-3">
                  {c.departureLabel ? `${c.departureLabel} daily, guaranteed` : "Coming soon"}
                </td>
                <td className="py-2 pr-3">{c.park?.name ?? c.route.origin}</td>
                <td className="py-2">Online, pay by card, transfer or USSD</td>
              </tr>
              {rows.map((f) => (
                <tr key={f.id} className="border-b border-border">
                  <td className="py-2 pr-3 text-foreground">
                    {f.operatorName}
                    <span className="block text-xs text-muted-foreground">{f.vehicle}</span>
                  </td>
                  <td className="py-2 pr-3">{priceText(f)}</td>
                  <td className="py-2 pr-3">{f.departureTimes ?? "—"}</td>
                  <td className="py-2 pr-3">{f.pickupPoint ?? "—"}</td>
                  <td className="py-2">{f.bookingMethod ?? "Contact the operator"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {checked && (
          <p className="mt-2 text-xs text-muted-foreground">
            Prices checked on {longDate(checked)}. Other operators' details are as published or
            quoted on that date. Check with them before you travel.
          </p>
        )}
      </Card>

      <Card>
        <H2>How to choose</H2>
        <Prose>
          <p className="mt-2">
            <span className="font-semibold text-foreground">Need to arrive by a set time?</span>{" "}
            Pick a car with a fixed departure, not one that leaves when full.
          </p>
          <p>
            <span className="font-semibold text-foreground">Travelling at Christmas?</span> Book
            ahead. December is the busiest month on the road.
          </p>
          <p>
            <span className="font-semibold text-foreground">Want to skip the park wait?</span> Book
            and pay online so your seat is held before you arrive.
          </p>
        </Prose>
      </Card>

      <Card>
        <div className="space-y-2">
          <MoreLink href={p.main}>{name}: next departures</MoreLink>
          <MoreLink href={p.fare}>All {name} fares, including buses</MoreLink>
        </div>
      </Card>

      <BookButton href={p.main}>Book a Jos Express seat · {naira(c.route.fare)}</BookButton>
    </PublicPage>
  );
}
