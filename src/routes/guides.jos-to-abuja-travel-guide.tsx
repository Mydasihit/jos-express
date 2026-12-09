import { createFileRoute } from "@tanstack/react-router";
import { getRouteContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd } from "@/lib/seo/schema";
import { GUIDES, STATIC_PAGES, longDate, naira, routePaths } from "@/lib/seo/content";
import {
  BookButton,
  Card,
  H1,
  H2,
  MoreLink,
  Prose,
  PublicPage,
} from "@/components/seo/public-page";

const PATH = GUIDES.travel.path;

export const Route = createFileRoute("/guides/jos-to-abuja-travel-guide")({
  loader: async () => {
    const [content, index] = await Promise.all([
      getRouteContentFn({ data: { slug: "jos-to-abuja" } }),
      getSiteIndexFn(),
    ]);
    return { content, index };
  },
  head: ({ loaderData }) =>
    loaderData
      ? publicHead(
          {
            title: "Jos to Abuja Travel Guide: Road, Time & Tips",
            description:
              "How long Jos to Abuja takes by road, the route through Akwanga and Keffi, what to pack, when to leave and how to get a seat without the park wait.",
            path: PATH,
            type: "article",
          },
          loaderData.index,
          [
            breadcrumbLd([
              { name: "Home", path: "/" },
              { name: "Jos to Abuja travel guide", path: PATH },
            ]),
            {
              "@context": "https://schema.org",
              "@type": "Article",
              headline: "Jos to Abuja travel guide",
              dateModified: GUIDES.travel.updated,
              author: { "@type": "Organization", name: "Jos Express" },
              publisher: { "@id": "https://josexpress.online/#organization" },
              mainEntityOfPage: `https://josexpress.online${PATH}`,
            },
          ],
        )
      : {},
  component: TravelGuide,
});

function TravelGuide() {
  const { content: c, index } = Route.useLoaderData();
  const book = c ? routePaths(c.route).main : "/";
  const km = c?.route.distanceKm ?? 280;
  const hrs = c?.route.durationHrs ?? 4;
  return (
    <PublicPage
      index={index}
      bookHref={book}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Jos to Abuja travel guide", path: PATH },
      ]}
    >
      <Card>
        <H1>Jos to Abuja travel guide</H1>
        <p className="mt-2 text-sm text-foreground">
          Jos to Abuja is about {km} km by road and takes roughly {hrs} hours, going south through
          Akwanga and Keffi on the main highway.
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Updated {longDate(GUIDES.travel.updated)}
        </p>
      </Card>

      <Card>
        <H2>The road</H2>
        <Prose>
          <p className="mt-2">
            From Jos you drop down the Plateau escarpment, then head through Akwanga in Nasarawa
            State and on to Keffi before entering the FCT. The final stretch into Abuja is the
            busiest, so arrival time depends a lot on traffic around the city.
          </p>
          <p>
            Expect police and FRSC checkpoints along the way. Keep your ID handy. For current road
            conditions and advisories, check the{" "}
            <a
              className="font-semibold text-primary"
              href="https://frsc.gov.ng"
              target="_blank"
              rel="noreferrer"
            >
              Federal Road Safety Corps
            </a>
            .
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>When to leave</H2>
        <Prose>
          <p className="mt-2">
            Leave in the morning. You arrive in Abuja in daylight, with time to get to your final
            stop before evening traffic.
            {c?.departureLabel
              ? ` Jos Express leaves at ${c.departureLabel} from ${c.park?.name ?? "Jos"}.`
              : ""}
          </p>
          <p>
            Fridays, Sundays and the weeks around Christmas and Sallah are the busiest. Book ahead
            on those days.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>Your options</H2>
        <Prose>
          <p className="mt-2">
            You can take a bus or shared car from a motor park, a 5-seater, or a shuttle company
            bus. Park vehicles are cheapest but leave when full.{" "}
            {c && c.marketFares.length > 0 && (
              <a className="font-semibold text-primary" href={routePaths(c.route).fare}>
                See every fare in one table.
              </a>
            )}
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>What to pack</H2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Your ID and your ticket on your phone</li>
          <li>Water and a snack</li>
          <li>A power bank</li>
          <li>A light jacket: Jos mornings are cool, Abuja afternoons are hot</li>
          <li>One main bag. Tell us ahead if you're carrying something large</li>
        </ul>
      </Card>

      <Card>
        <H2>Arriving in Abuja</H2>
        <Prose>
          <p className="mt-2">
            {c?.dropoff ? `We drop you at ${c.dropoff}. ` : ""}From there, Bolt, Uber and taxis will
            take you on to the rest of the city.
          </p>
        </Prose>
        <div className="mt-3 space-y-2">
          <MoreLink href={STATIC_PAGES.dropoff}>Abuja drop-off points</MoreLink>
          {c?.park && <MoreLink href={`/parks/${c.park.slug}`}>{c.park.name}: directions</MoreLink>}
        </div>
      </Card>

      {c && <BookButton href={book}>Book a seat · {naira(c.route.fare)}</BookButton>}
    </PublicPage>
  );
}
