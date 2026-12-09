import { createFileRoute } from "@tanstack/react-router";
import { getGeneralContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd, faqLd } from "@/lib/seo/schema";
import { STATIC_PAGES, resolvedFaqs, routeName, routePaths } from "@/lib/seo/content";
import {
  Card,
  FaqList,
  H1,
  MoreLink,
  PublicPage,
  WhatsAppButton,
} from "@/components/seo/public-page";

export const Route = createFileRoute("/faq")({
  loader: async () => {
    const [general, index] = await Promise.all([getGeneralContentFn(), getSiteIndexFn()]);
    return { general, index };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const faqs = resolvedFaqs(loaderData.general.faqs, null, loaderData.general);
    return publicHead(
      {
        title: "Booking Questions: Payment, Cancellation & Tickets",
        description:
          "How to book a Jos Express seat, how payment works, when you can cancel for free, and what happens on the day. Straight answers.",
        path: STATIC_PAGES.faq,
      },
      loaderData.index,
      [
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "FAQ", path: STATIC_PAGES.faq },
        ]),
        faqLd(faqs),
      ],
    );
  },
  component: FaqPage,
});

function FaqPage() {
  const { general, index } = Route.useLoaderData();
  const faqs = resolvedFaqs(general.faqs, null, general);
  return (
    <PublicPage
      index={index}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "FAQ", path: STATIC_PAGES.faq },
      ]}
    >
      <Card>
        <H1>Booking questions</H1>
        <p className="mt-2 text-sm text-muted-foreground">
          Straight answers about booking, paying, cancelling and the day of travel. Route questions
          (prices, times, pickup) are on each route page.
        </p>
        <div className="mt-2">
          <FaqList faqs={faqs} />
        </div>
      </Card>
      <Card>
        <div className="space-y-2">
          {index.routes.map((r) => (
            <MoreLink key={r.id} href={routePaths(r).main}>
              {routeName(r)} questions and booking
            </MoreLink>
          ))}
        </div>
        <div className="mt-3">
          <WhatsAppButton
            number={general.settings.whatsapp}
            text="Hi Jos Express, I have a question."
          >
            Ask us on WhatsApp
          </WhatsAppButton>
        </div>
      </Card>
    </PublicPage>
  );
}
