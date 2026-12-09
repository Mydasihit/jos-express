import { createFileRoute, notFound } from "@tanstack/react-router";
import { getRouteContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { parseRouteSlug } from "@/lib/seo";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd, busTripsLd } from "@/lib/seo/schema";
import { naira, routeName, routePaths, timesMeta } from "@/lib/seo/content";
import {
  BookButton,
  Card,
  Departures,
  FareTable,
  H1,
  H2,
  MoreLink,
  PublicPage,
} from "@/components/seo/public-page";

export const Route = createFileRoute("/$routeSlug/departure-times")({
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
    const thin = !c.departureLabel && c.marketFares.length === 0;
    return publicHead({ ...timesMeta(c), path: p.times, noindex: thin }, loaderData.index, [
      breadcrumbLd([
        { name: "Home", path: "/" },
        { name: routeName(c.route), path: p.main },
        { name: "Departure times", path: p.times },
      ]),
      ...busTripsLd(c, p.times),
    ]);
  },
  component: TimesPage,
});

function TimesPage() {
  const { content: c, index } = Route.useLoaderData();
  const p = routePaths(c.route);
  const name = routeName(c.route);

  return (
    <PublicPage
      index={index}
      bookHref={p.main}
      crumbs={[
        { name: "Home", path: "/" },
        { name, path: p.main },
        { name: "Departure times", path: p.times },
      ]}
    >
      <Card>
        <H1>
          What time do cars leave {c.route.origin} for {c.route.destination}?
        </H1>
        <p className="mt-2 text-sm text-foreground">
          {c.departureLabel
            ? `Jos Express leaves ${c.park?.name ?? c.route.origin} at ${c.departureLabel} daily, guaranteed, whether the car is full or not.`
            : `Jos Express ${name} departures are coming soon.`}{" "}
          {c.marketFares.length > 0 &&
            "Other operators' published times are in the table below. Park vehicles leave when they fill."}
        </p>
      </Card>

      <Card>
        <H2>Our next {name} departures</H2>
        <div className="mt-1">
          <Departures c={c} />
        </div>
      </Card>

      {c.marketFares.length > 0 && (
        <Card>
          <H2>{name} departure times by operator</H2>
          <div className="mt-3">
            <FareTable c={c} />
          </div>
        </Card>
      )}

      <Card>
        <H2>Which time should I pick?</H2>
        <p className="mt-2 text-sm text-muted-foreground">
          A morning departure gets you into {c.route.destination} by early afternoon
          {c.route.durationHrs ? ` (the trip takes about ${c.route.durationHrs} hours)` : ""}, with
          daylight to spare for checkpoints or traffic.
        </p>
        <div className="mt-3 space-y-2">
          <MoreLink href={p.main}>{name}: book a seat</MoreLink>
          {c.marketFares.length > 0 && <MoreLink href={p.fare}>{name} fares</MoreLink>}
        </div>
      </Card>

      <BookButton href={p.main}>Book a seat · {naira(c.route.fare)}</BookButton>
    </PublicPage>
  );
}
