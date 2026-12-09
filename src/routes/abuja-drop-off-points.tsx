import { createFileRoute } from "@tanstack/react-router";
import { getGeneralContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd } from "@/lib/seo/schema";
import { STATIC_PAGES, routeName, routePaths } from "@/lib/seo/content";
import { Card, H1, H2, MoreLink, Prose, PublicPage } from "@/components/seo/public-page";

export const Route = createFileRoute("/abuja-drop-off-points")({
  loader: async () => {
    const [general, index] = await Promise.all([getGeneralContentFn(), getSiteIndexFn()]);
    return { general, index };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const names = loaderData.general.settings.dropoffPoints
      .filter((d) => d.city === "Abuja")
      .map((d) => d.name)
      .join(", ");
    return publicHead(
      {
        title: "Abuja Drop-off Points & Getting Around | Jos Express",
        description: `Where Jos Express drops you in Abuja${names ? ` (${names})` : ""} and how to get on to the rest of the city by Bolt, Uber or taxi.`,
        path: STATIC_PAGES.dropoff,
      },
      loaderData.index,
      [
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Abuja drop-off points", path: STATIC_PAGES.dropoff },
        ]),
      ],
    );
  },
  component: DropoffPage,
});

function DropoffPage() {
  const { general, index } = Route.useLoaderData();
  const points = general.settings.dropoffPoints.filter((d) => d.city === "Abuja");
  const toAbuja = index.routes.find((r) => r.destination === "Abuja");
  return (
    <PublicPage
      index={index}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Abuja drop-off points", path: STATIC_PAGES.dropoff },
      ]}
    >
      <Card>
        <H1>Where we drop you in Abuja</H1>
        <p className="mt-2 text-sm text-foreground">
          {points.length
            ? `Jos Express drops passengers at ${points.map((p) => p.name).join(" and ")}, Abuja.`
            : "Your drop-off point is shown on your ticket."}
        </p>
      </Card>
      {points.map((p) => (
        <Card key={p.name}>
          <H2>{p.name}</H2>
          <Prose>
            {p.details && <p className="mt-2">{p.details}</p>}
            {p.onward && (
              <p>
                <span className="font-semibold text-foreground">Getting on:</span> {p.onward}
              </p>
            )}
          </Prose>
        </Card>
      ))}
      {toAbuja && (
        <Card>
          <MoreLink href={routePaths(toAbuja).main}>Book {routeName(toAbuja)}</MoreLink>
        </Card>
      )}
    </PublicPage>
  );
}
