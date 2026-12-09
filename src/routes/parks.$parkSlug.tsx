import { createFileRoute, notFound } from "@tanstack/react-router";
import { getParkContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd, busStationLd } from "@/lib/seo/schema";
import { naira, routeName, routePaths } from "@/lib/seo/content";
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

export const Route = createFileRoute("/parks/$parkSlug")({
  loader: async ({ params }) => {
    const [content, index] = await Promise.all([
      getParkContentFn({ data: { slug: params.parkSlug } }),
      getSiteIndexFn(),
    ]);
    if (!content) throw notFound();
    return { content, index };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { park, routes } = loaderData.content;
    const path = `/parks/${park.slug}`;
    const dests = routes.map((r) => r.route.destination).join(", ");
    return publicHead(
      {
        title: `${park.name}, Jos: Directions & Departures`.slice(0, 60),
        description:
          `${park.name} in ${park.address}: how to get there, what to bring, and Jos Express departures${dests ? ` to ${dests}` : ""} from the park.`.slice(
            0,
            155,
          ),
        path,
      },
      loaderData.index,
      [
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: park.name, path },
        ]),
        busStationLd(park),
      ],
    );
  },
  component: ParkPage,
});

function ParkPage() {
  const { content, index } = Route.useLoaderData();
  const { park, routes, settings } = content;
  const path = `/parks/${park.slug}`;
  const mapQuery =
    park.lat != null && park.lng != null
      ? `${park.lat},${park.lng}`
      : `${park.name}, ${park.address}`;
  const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
  const main = routes.find((r) => r.departures.length) ?? routes[0];

  return (
    <PublicPage
      index={index}
      bookHref={main ? routePaths(main.route).main : undefined}
      crumbs={[
        { name: "Home", path: "/" },
        { name: park.name, path },
      ]}
    >
      <Card>
        <H1>{park.name}</H1>
        <p className="mt-2 text-sm text-foreground">
          {park.name} is in {park.address}.
          {main?.departureLabel
            ? ` Jos Express leaves here for ${main.route.destination} at ${main.departureLabel} daily.`
            : ""}
        </p>
        <a
          href={mapsLink}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold text-foreground"
        >
          Open in Google Maps
        </a>
      </Card>

      {park.lat != null && park.lng != null && (
        <Card className="overflow-hidden p-0">
          <iframe
            title={`Map of ${park.name}`}
            src={`https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=16&output=embed`}
            width="600"
            height="320"
            loading="lazy"
            className="h-[260px] w-full border-0"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </Card>
      )}

      {park.photos.length > 0 && (
        <Card>
          <H2>Photos</H2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {park.photos.map((src, i) => (
              <img
                key={src}
                src={src}
                alt={`${park.name}, photo ${i + 1}`}
                width={600}
                height={400}
                loading="lazy"
                decoding="async"
                className="aspect-[3/2] w-full rounded-xl object-cover"
              />
            ))}
          </div>
        </Card>
      )}

      <Card>
        <H2>How to get there</H2>
        <Prose>
          <p className="mt-2">
            {park.directions ??
              `Ask any taxi or keke driver for ${park.name}. If you get lost, WhatsApp us on ${settings.phoneDisplay} and we'll guide you in.`}
          </p>
          {park.openingHours && <p>Opening hours: {park.openingHours}.</p>}
        </Prose>
      </Card>

      <Card>
        <H2>What to bring</H2>
        <Prose>
          <p className="mt-2">
            {park.whatToBring ??
              "Your ticket on your phone. Arrive 15 minutes before departure so you can board first."}
          </p>
        </Prose>
      </Card>

      {routes.map((c) => (
        <Card key={c.route.id}>
          <H2>
            Departures from {park.name} to {c.route.destination}
          </H2>
          <div className="mt-1">
            <Departures c={c} />
          </div>
          <div className="mt-2">
            <MoreLink href={routePaths(c.route).main}>{routeName(c.route)}: book a seat</MoreLink>
          </div>
        </Card>
      ))}

      {main && (
        <BookButton href={routePaths(main.route).main}>
          Book a seat · {naira(main.route.fare)}
        </BookButton>
      )}
    </PublicPage>
  );
}
