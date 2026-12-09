// JSON-LD builders, generated from data. Rules (policy B4):
// - Only our own offers are marked up. Competitor prices stay plain HTML.
// - No Review / AggregateRating markup.
// - No WebSite SearchAction.

import { SITE_NAME, SITE_URL, canonicalUrl } from "@/lib/seo";
import type { Departure, Faq, ParkInfo, RouteContent, SiteSettings } from "./content";
import { routeName } from "./content";

const CTX = "https://schema.org";
const ORG_ID = `${SITE_URL}/#organization`;

export function organizationLd(s: SiteSettings) {
  return {
    "@context": CTX,
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE_NAME,
    legalName: s.legalName,
    url: SITE_URL,
    logo: `${SITE_URL}/favicon-196.png`,
    ...(s.sameAs.length ? { sameAs: s.sameAs } : {}),
    ...(s.email ? { email: s.email } : {}),
    contactPoint: [
      {
        "@type": "ContactPoint",
        telephone: `+${s.whatsapp}`,
        contactType: "customer service",
        areaServed: "NG",
        availableLanguage: "English",
        contactOption: "WhatsApp",
      },
    ],
  };
}

export function websiteLd() {
  return { "@context": CTX, "@type": "WebSite", name: SITE_NAME, url: `${SITE_URL}/` };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": CTX,
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: canonicalUrl(it.path),
    })),
  };
}

export function faqLd(faqs: Faq[]) {
  return {
    "@context": CTX,
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
}

export function busStationLd(p: ParkInfo, withContext = true) {
  return {
    ...(withContext ? { "@context": CTX } : {}),
    "@type": "BusStation",
    name: p.name,
    url: canonicalUrl(`/parks/${p.slug}`),
    address: { "@type": "PostalAddress", streetAddress: p.address, addressCountry: "NG" },
    ...(p.lat != null && p.lng != null
      ? { geo: { "@type": "GeoCoordinates", latitude: p.lat, longitude: p.lng } }
      : {}),
    ...(p.openingHours ? { openingHours: p.openingHours } : {}),
    ...(p.photos.length ? { photo: p.photos } : {}),
  };
}

function ownOffer(d: Pick<Departure, "fare" | "seatsLeft" | "cutoffAt">, url: string) {
  return {
    "@type": "Offer",
    price: d.fare,
    priceCurrency: "NGN",
    availability: `${CTX}/${d.seatsLeft > 0 ? "InStock" : "SoldOut"}`,
    validThrough: d.cutoffAt,
    url,
    seller: { "@id": ORG_ID },
  };
}

/** One BusTrip per listed departure. */
export function busTripsLd(c: RouteContent, path: string) {
  const url = canonicalUrl(path);
  const arrival = {
    "@type": "BusStop",
    name: c.dropoff ? `${c.dropoff}, ${c.route.destination}` : c.route.destination,
  };
  const departureStop = c.park
    ? busStationLd(c.park, false)
    : { "@type": "BusStop", name: c.route.origin };
  return c.departures.map((d) => ({
    "@context": CTX,
    "@type": "BusTrip",
    name: `${routeName(c.route)}, ${SITE_NAME}`,
    departureBusStop: departureStop,
    arrivalBusStop: arrival,
    departureTime: d.departAt,
    provider: { "@type": "Organization", "@id": ORG_ID, name: SITE_NAME, url: SITE_URL },
    offers: ownOffer(d, url),
  }));
}

/** Our own fare for the fare page: an OfferCatalog with only our offers. */
export function ownFaresLd(c: RouteContent, path: string) {
  const d = c.departures[0];
  return {
    "@context": CTX,
    "@type": "OfferCatalog",
    name: `${SITE_NAME} fares, ${routeName(c.route)}`,
    url: canonicalUrl(path),
    itemListElement: [
      {
        "@type": "Offer",
        name: `${routeName(c.route)}, 5-seater seat`,
        price: c.route.fare,
        priceCurrency: "NGN",
        seller: { "@id": ORG_ID },
        ...(d
          ? {
              availability: `${CTX}/${d.seatsLeft > 0 ? "InStock" : "SoldOut"}`,
              validThrough: d.cutoffAt,
            }
          : { availability: `${CTX}/PreOrder` }),
      },
    ],
  };
}
