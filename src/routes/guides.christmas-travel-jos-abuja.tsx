import { createFileRoute } from "@tanstack/react-router";
import { getRouteContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd } from "@/lib/seo/schema";
import {
  GUIDES,
  christmasInSeason,
  lagosClock,
  lagosDay,
  longDate,
  naira,
  routePaths,
} from "@/lib/seo/content";
import {
  BookButton,
  Card,
  Departures,
  H1,
  H2,
  MoreLink,
  Prose,
  PublicPage,
} from "@/components/seo/public-page";

const PATH = GUIDES.christmas.path;

export const Route = createFileRoute("/guides/christmas-travel-jos-abuja")({
  loader: async () => {
    const [toAbuja, toJos, index] = await Promise.all([
      getRouteContentFn({ data: { slug: "jos-to-abuja" } }),
      getRouteContentFn({ data: { slug: "abuja-to-jos" } }),
      getSiteIndexFn(),
    ]);
    return { toAbuja, toJos, index, inSeason: christmasInSeason() };
  },
  head: ({ loaderData }) =>
    loaderData
      ? publicHead(
          {
            title: "Christmas Travel Jos–Abuja: Dates, Seats & Tips",
            description:
              "Travelling between Jos and Abuja for Christmas? Which days are busiest, when to book, and the Jos Express departures still open over the holidays.",
            path: PATH,
            type: "article",
            // Indexed November to January only (policy B2).
            noindex: !loaderData.inSeason,
          },
          loaderData.index,
          [
            breadcrumbLd([
              { name: "Home", path: "/" },
              { name: "Christmas travel", path: PATH },
            ]),
          ],
        )
      : {},
  component: ChristmasGuide,
});

function ChristmasGuide() {
  const { toAbuja, toJos, index } = Route.useLoaderData();
  const book = toAbuja ? routePaths(toAbuja.route).main : "/";
  return (
    <PublicPage
      index={index}
      bookHref={book}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Christmas travel", path: PATH },
      ]}
    >
      <Card>
        <H1>Christmas travel between Jos and Abuja</H1>
        <p className="mt-2 text-sm text-foreground">
          The last two weeks of December are the busiest time on the Jos–Abuja road. Book your seat
          early and travel in the morning.
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Updated {longDate(GUIDES.christmas.updated)}
        </p>
      </Card>

      {toAbuja && (
        <Card>
          <H2>Open Jos to Abuja departures</H2>
          <div className="mt-1">
            <Departures c={toAbuja} />
          </div>
        </Card>
      )}

      {toJos && toJos.departures.length > 0 && (
        <Card>
          <H2>Open Abuja to Jos departures</H2>
          <div className="mt-1">
            <Departures c={toJos} />
          </div>
        </Card>
      )}

      <Card>
        <H2>Tips for the holidays</H2>
        <Prose>
          <p className="mt-2">
            <span className="font-semibold text-foreground">Book early.</span> Seats on the days
            just before Christmas and New Year go first.
            {toAbuja?.departures[0]
              ? ` Our next open departure is ${lagosDay(toAbuja.departures[0].departAt)} at ${lagosClock(toAbuja.departures[0].departAt)}.`
              : ""}
          </p>
          <p>
            <span className="font-semibold text-foreground">Leave in the morning.</span> Holiday
            traffic builds up near Abuja in the afternoon.
          </p>
          <p>
            <span className="font-semibold text-foreground">Mind the cut-off.</span> Booking closes
            at {toAbuja?.cutoffLabel ?? "8pm"} the night before you travel.
          </p>
        </Prose>
        <div className="mt-3 space-y-2">
          {toAbuja && toAbuja.marketFares.length > 0 && (
            <MoreLink href={routePaths(toAbuja.route).fare}>Jos to Abuja fares</MoreLink>
          )}
          <MoreLink href={GUIDES.travel.path}>Jos to Abuja travel guide</MoreLink>
        </div>
      </Card>

      {toAbuja && <BookButton href={book}>Book a seat · {naira(toAbuja.route.fare)}</BookButton>}
    </PublicPage>
  );
}
