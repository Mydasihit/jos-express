import { createFileRoute, notFound } from "@tanstack/react-router";
import { getRouteContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { parseRouteSlug } from "@/lib/seo";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd, ownFaresLd } from "@/lib/seo/schema";
import { fareMeta, monthYear, naira, newestCheck, routeName, routePaths } from "@/lib/seo/content";
import {
  BookButton,
  Card,
  FareTable,
  H1,
  H2,
  MoreLink,
  Prose,
  PublicPage,
} from "@/components/seo/public-page";

export const Route = createFileRoute("/$routeSlug/fare")({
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
    const p = routePaths(c.route);
    return publicHead(
      { ...fareMeta(c), path: p.fare, noindex: c.marketFares.length === 0 },
      loaderData.index,
      [
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: routeName(c.route), path: p.main },
          { name: "Fare", path: p.fare },
        ]),
        ownFaresLd(c, p.fare),
      ],
    );
  },
  component: FarePage,
});

function FarePage() {
  const { content: c, index } = Route.useLoaderData();
  const p = routePaths(c.route);
  const name = routeName(c.route);
  const prices = [c.route.fare, ...c.marketFares.flatMap((f) => [f.price, f.priceMax ?? f.price])];
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const updated = newestCheck(c.marketFares) ?? new Date().toISOString().slice(0, 10);
  const next = c.departures[0];

  return (
    <PublicPage
      index={index}
      bookHref={p.main}
      crumbs={[
        { name: "Home", path: "/" },
        { name, path: p.main },
        { name: "Fare", path: p.fare },
      ]}
    >
      <Card>
        <H1>
          {name} transport fare (updated {monthYear(updated)})
        </H1>
        <p className="mt-2 text-sm text-foreground">
          Transport from {name} costs between {naira(low)} and {naira(high)} per seat, depending on
          the vehicle and how crowded you're happy to be. A Jos Express 5-seater seat is{" "}
          {naira(c.route.fare)}
          {c.departureLabel ? `, leaving at ${c.departureLabel}` : ""}.
        </p>
      </Card>

      <Card>
        <H2>{name} fares by operator</H2>
        <div className="mt-3">
          <FareTable c={c} />
        </div>
      </Card>

      <Card>
        <H2>What you get for the price</H2>
        <Prose>
          <p className="mt-2">
            <span className="font-semibold text-foreground">Park buses and shared cars</span> are
            the cheapest. You wait at the motor park until the vehicle fills, and the seats are
            tight.
          </p>
          <p>
            <span className="font-semibold text-foreground">5-seater cars</span> carry 4 passengers,
            so you get a proper seat. Some leave when full, some at set times.
          </p>
          <p>
            <span className="font-semibold text-foreground">Shuttle companies</span> run 7- to
            12-seat buses at published times.
          </p>
          <p>
            <span className="font-semibold text-foreground">Jos Express</span> is a 5-seater with a
            guaranteed departure time and a seat you book and pay for online.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>Book your seat</H2>
        <div className="mt-3 space-y-2">
          <MoreLink href={p.main}>{name}: next departures and seats</MoreLink>
          <MoreLink href={p.compare}>Compare 5-seater options</MoreLink>
          {next && <MoreLink href={p.times}>{name} departure times</MoreLink>}
        </div>
      </Card>

      <BookButton href={p.main}>Book a seat · {naira(c.route.fare)}</BookButton>
    </PublicPage>
  );
}
