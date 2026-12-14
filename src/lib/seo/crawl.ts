import { cutoffLabel } from "@/lib/pilot.config";
// sitemap.xml and llms.txt, generated from the same site index the pages use.
// Pure functions so tests can run them on fixture data.

import { SITE_NAME, SITE_URL, canonicalUrl } from "@/lib/seo";
import {
  GUIDES,
  LEGAL,
  STATIC_PAGES,
  christmasInSeason,
  latest,
  naira,
  routeName,
  routePaths,
  type SiteIndex,
} from "./content";

export type SitemapEntry = { path: string; lastmod: string };

/** Every indexable URL. Must match the pages' own noindex rules. */
export function sitemapEntries(index: SiteIndex, now = new Date()): SitemapEntry[] {
  const s = index.settings.updatedAt;
  const all = index.routes.map((r) => r.lastModified);
  const out: SitemapEntry[] = [{ path: "/", lastmod: latest(s, ...all) }];
  for (const r of index.routes) {
    const p = routePaths(r);
    out.push({ path: p.main, lastmod: r.lastModified });
    if (r.hasMarketFares) out.push({ path: p.fare, lastmod: r.lastModified });
    if (r.hasDepartures || r.hasMarketFares) out.push({ path: p.times, lastmod: r.lastModified });
    if (r.hasFiveSeaterFares) out.push({ path: p.compare, lastmod: r.lastModified });
  }
  for (const park of index.parks)
    out.push({ path: `/parks/${park.slug}`, lastmod: latest(park.updatedAt) });
  out.push({ path: STATIC_PAGES.dropoff, lastmod: latest(s) });
  out.push({ path: GUIDES.travel.path, lastmod: GUIDES.travel.updated });
  if (christmasInSeason(now))
    out.push({ path: GUIDES.christmas.path, lastmod: GUIDES.christmas.updated });
  out.push({ path: STATIC_PAGES.faq, lastmod: latest(s, index.generalFaqsUpdatedAt) });
  out.push({ path: STATIC_PAGES.about, lastmod: latest(s) });
  out.push({ path: STATIC_PAGES.contact, lastmod: latest(s) });
  out.push({ path: STATIC_PAGES.privacy, lastmod: LEGAL.updated });
  out.push({ path: STATIC_PAGES.terms, lastmod: LEGAL.updated });
  return out;
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sitemapXml(index: SiteIndex, now = new Date()) {
  const urls = sitemapEntries(index, now)
    .map(
      (e) =>
        `  <url><loc>${esc(canonicalUrl(e.path))}</loc><lastmod>${e.lastmod.slice(0, 10)}</lastmod></url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** Plain-language facts for AI answer engines (llmstxt.org format). */
export function llmsTxt(index: SiteIndex) {
  const s = index.settings;
  const lines = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_NAME} sells guaranteed seats in 5-seater cars between Jos and Abuja, Nigeria. Every car carries 4 passengers and leaves at a fixed time, full or not. Seats are booked and paid for online.`,
    "",
    "## Facts",
    "",
    ...index.routes.map(
      (r) =>
        `- ${routeName(r)}: ${naira(r.fare)} per seat${r.hasDepartures ? "" : " (coming soon)"}${r.distanceKm ? `, about ${r.distanceKm} km` : ""}${r.durationHrs ? `, about ${r.durationHrs} hours` : ""}.`,
    ),
    "- 4 passengers per car: one in front, three at the back.",
    `- Booking closes at ${cutoffLabel()} travel. Free cancellation until then.`,
    "- Payment online by card, bank transfer or USSD (Paystack).",
    ...index.parks.map((p) => `- Boarding in Jos: ${p.name}, ${p.address}.`),
    ...s.dropoffPoints.map((d) => `- Drop-off in ${d.city}: ${d.name}.`),
    `- Contact: WhatsApp or call ${s.phoneDisplay}.`,
    `- Operated by ${s.legalName}.`,
    "",
    "## Pages",
    "",
    ...index.routes.flatMap((r) => {
      const p = routePaths(r);
      return [
        `- [${routeName(r)}](${SITE_URL}${p.main}): price, next departures, seats left, booking`,
        ...(r.hasMarketFares
          ? [`- [${routeName(r)} fares](${SITE_URL}${p.fare}): every operator's dated prices`]
          : []),
      ];
    }),
    ...index.parks.map(
      (p) => `- [${p.name}](${SITE_URL}/parks/${p.slug}): directions and departures`,
    ),
    `- [Abuja drop-off points](${SITE_URL}${STATIC_PAGES.dropoff})`,
    `- [Jos to Abuja travel guide](${SITE_URL}${GUIDES.travel.path})`,
    `- [FAQ](${SITE_URL}${STATIC_PAGES.faq}): booking, payment, cancellation`,
    `- [Contact](${SITE_URL}${STATIC_PAGES.contact})`,
    `- [Terms of Service](${SITE_URL}${STATIC_PAGES.terms}): booking, cancellation and refund terms`,
    `- [Privacy Policy](${SITE_URL}${STATIC_PAGES.privacy})`,
    "",
  ];
  return lines.join("\n");
}
