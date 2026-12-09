// Shared SEO helpers for route `head()` functions.
// Only the homepage is meant for search engines; every private or
// per-customer page (tickets, bookings, checkout, dashboards) is noindex.

import { PILOT } from "@/lib/pilot.config";

export const SITE_URL = "https://josexpress.online";
export const SITE_NAME = "Jos Express";
export const OG_IMAGE = `${SITE_URL}/og-image.png`;

/** Meta for a page that should stay out of search results. */
export const NOINDEX = { name: "robots", content: "noindex, nofollow" } as const;

/** Title + noindex for private pages. */
export function privatePage(title: string) {
  return { meta: [{ title: `${title} — ${SITE_NAME}` }, NOINDEX] };
}

/** Full set of tags for a public, indexable page. */
export function publicPage({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}) {
  const url = `${SITE_URL}${path}`;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "index, follow, max-image-preview:large" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}

/** JSON-LD script tag for route `head().scripts`. */
export function jsonLd(data: unknown) {
  return { type: "application/ld+json", children: JSON.stringify(data) };
}

export const ORGANIZATION_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE_NAME,
  url: SITE_URL,
  logo: `${SITE_URL}/favicon-196.png`,
  contactPoint: {
    "@type": "ContactPoint",
    telephone: `+${PILOT.whatsappNumber}`,
    contactType: "customer service",
    areaServed: "NG",
    availableLanguage: "English",
  },
};
