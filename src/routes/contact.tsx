import { createFileRoute } from "@tanstack/react-router";
import { getGeneralContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd } from "@/lib/seo/schema";
import { STATIC_PAGES, routeName, routePaths } from "@/lib/seo/content";
import { Card, H1, MoreLink, PublicPage, WhatsAppButton } from "@/components/seo/public-page";

export const Route = createFileRoute("/contact")({
  loader: async () => {
    const [general, index] = await Promise.all([getGeneralContentFn(), getSiteIndexFn()]);
    return { general, index };
  },
  head: ({ loaderData }) =>
    loaderData
      ? publicHead(
          {
            title: "Contact Jos Express: WhatsApp, Phone & Address",
            description: `Reach Jos Express on WhatsApp or call ${loaderData.general.settings.phoneDisplay}. We reply fastest on WhatsApp. Jos Express, run by Yaries Digital Labs Ltd.`,
            path: STATIC_PAGES.contact,
          },
          loaderData.index,
          [
            breadcrumbLd([
              { name: "Home", path: "/" },
              { name: "Contact", path: STATIC_PAGES.contact },
            ]),
          ],
        )
      : {},
  component: ContactPage,
});

function ContactPage() {
  const { general, index } = Route.useLoaderData();
  const s = general.settings;
  return (
    <PublicPage
      index={index}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Contact", path: STATIC_PAGES.contact },
      ]}
    >
      <Card>
        <H1>Contact Jos Express</H1>
        <dl className="mt-3 space-y-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">WhatsApp and phone</dt>
            <dd>
              <a className="font-semibold text-primary" href={`tel:+${s.whatsapp}`}>
                {s.phoneDisplay}
              </a>
            </dd>
          </div>
          {s.email && (
            <div>
              <dt className="text-xs text-muted-foreground">Email</dt>
              <dd>
                <a className="font-semibold text-primary" href={`mailto:${s.email}`}>
                  {s.email}
                </a>
              </dd>
            </div>
          )}
          {s.address && (
            <div>
              <dt className="text-xs text-muted-foreground">Address</dt>
              <dd className="text-foreground">{s.address}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-muted-foreground">Company</dt>
            <dd className="text-foreground">{s.legalName}</dd>
          </div>
        </dl>
        <div className="mt-4">
          <WhatsAppButton number={s.whatsapp} text="Hi Jos Express, I have a question.">
            Message us on WhatsApp
          </WhatsAppButton>
        </div>
      </Card>
      <Card>
        <div className="space-y-2">
          {index.parks.map((p) => (
            <MoreLink key={p.id} href={`/parks/${p.slug}`}>
              {p.name}: directions
            </MoreLink>
          ))}
          {index.routes.map((r) => (
            <MoreLink key={r.id} href={routePaths(r).main}>
              Book {routeName(r)}
            </MoreLink>
          ))}
        </div>
      </Card>
    </PublicPage>
  );
}
