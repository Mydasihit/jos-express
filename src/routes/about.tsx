import { createFileRoute } from "@tanstack/react-router";
import { getGeneralContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd } from "@/lib/seo/schema";
import { STATIC_PAGES, naira, routeName, routePaths } from "@/lib/seo/content";
import { Card, H1, H2, MoreLink, Prose, PublicPage } from "@/components/seo/public-page";

export const Route = createFileRoute("/about")({
  loader: async () => {
    const [general, index] = await Promise.all([getGeneralContentFn(), getSiteIndexFn()]);
    return { general, index };
  },
  head: ({ loaderData }) =>
    loaderData
      ? publicHead(
          {
            title: "About Jos Express",
            description:
              "Jos Express books guaranteed 5-seater seats between Jos and Abuja online: 4 passengers per car, a fixed departure time, no park wait.",
            path: STATIC_PAGES.about,
          },
          loaderData.index,
          [
            breadcrumbLd([
              { name: "Home", path: "/" },
              { name: "About", path: STATIC_PAGES.about },
            ]),
          ],
        )
      : {},
  component: AboutPage,
});

function AboutPage() {
  const { general, index } = Route.useLoaderData();
  const s = general.settings;
  const main = index.routes.find((r) => r.hasDepartures) ?? index.routes[0];
  return (
    <PublicPage
      index={index}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "About", path: STATIC_PAGES.about },
      ]}
    >
      <Card>
        <H1>About Jos Express</H1>
        <Prose>
          <p className="mt-2">
            Jos Express lets you book a proper seat between Jos and Abuja before you leave home. You
            pick your seat online, pay, and board first at the park. No waiting for the car to fill,
            no squeezing four into the back.
          </p>
          <p>
            Every car carries 4 passengers: one in front, three at the back. Departures are
            guaranteed: the car leaves at the time on your ticket, full or not.
          </p>
        </Prose>
      </Card>
      <Card>
        <H2>Who we are</H2>
        <Prose>
          <p className="mt-2">
            Jos Express is run by {s.legalName}
            {s.address ? `, ${s.address}` : ""}. You can reach us on WhatsApp or by phone on{" "}
            {s.phoneDisplay}.
          </p>
        </Prose>
      </Card>
      {main && (
        <Card>
          <div className="space-y-2">
            <MoreLink href={routePaths(main).main}>
              Book {routeName(main)} · {naira(main.fare)}
            </MoreLink>
            <MoreLink href={STATIC_PAGES.contact}>Contact us</MoreLink>
          </div>
        </Card>
      )}
    </PublicPage>
  );
}
