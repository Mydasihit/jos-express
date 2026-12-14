// SEO acceptance checks that run without a database (policy B7):
// fixture route → sitemap, JSON-LD rules, title/description limits and
// duplicates, stale-fare warning, canonical redirects.

import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DESCRIPTION_MAX, TITLE_MAX, canonicalUrl, parseRouteSlug, seo } from "@/lib/seo";
import {
  compareMeta,
  fareMeta,
  isStale,
  resolvedFaqs,
  routeAnswer,
  routeMeta,
  timesMeta,
  type RouteContent,
  type SiteIndex,
} from "@/lib/seo/content";
import { llmsTxt, sitemapEntries, sitemapXml } from "@/lib/seo/crawl";
import {
  breadcrumbLd,
  busStationLd,
  busTripsLd,
  faqLd,
  organizationLd,
  ownFaresLd,
  websiteLd,
} from "@/lib/seo/schema";
import { redirectTarget, seoHeaders } from "@/lib/seo/edge";
import { FareTable } from "@/components/seo/fare-table";

const NOW = new Date("2026-12-09T10:00:00Z");

const settings: SiteIndex["settings"] = {
  legalName: "Yaries Digital Labs Ltd",
  phoneDisplay: "0806 410 3799",
  whatsapp: "2348064103799",
  email: null,
  address: null,
  sameAs: [],
  googleReviewUrl: null,
  dropoffPoints: [{ name: "Jabi", city: "Abuja" }],
  updatedAt: "2026-12-01T00:00:00Z",
};

const park = {
  id: "p1",
  name: "Ngo Talatu Jang Park",
  slug: "ngo-talatu-jang-park",
  address: "Jos, Plateau State",
  lat: null,
  lng: null,
  directions: null,
  whatToBring: null,
  openingHours: null,
  photos: [],
  updatedAt: "2026-12-02T00:00:00Z",
};

function fixtureRoute(over: Partial<RouteContent> = {}): RouteContent {
  return {
    route: {
      id: "r1",
      origin: "Jos",
      destination: "Abuja",
      slug: "jos-to-abuja",
      fare: 21500,
      distanceKm: 280,
      durationHrs: 4,
    },
    park,
    departures: [
      {
        id: "t1",
        departAt: "2026-12-10T08:00:00Z",
        cutoffAt: "2026-12-09T19:00:00Z",
        fare: 21500,
        capacity: 4,
        seatsLeft: 3,
        closed: false,
      },
    ],
    departureLabel: "9:00am",
    cutoffLabel: "8pm",
    dropoff: "Jabi",
    marketFares: [
      {
        id: "m1",
        operatorName: "Valgee",
        vehicle: "Prestige 5-seater",
        seats: 4,
        price: 26000,
        priceMax: null,
        departureTimes: "7am",
        bookingMethod: null,
        pickupPoint: null,
        sourceUrl: null,
        checkedAt: "2026-12-09",
      },
    ],
    faqs: [
      { question: "How much?", answer: "{fare} per seat." },
      { question: "Unknown token", answer: "Hello {nope}." },
    ],
    testimonials: [],
    settings,
    holdMinutes: 60,
    lastModified: "2026-12-05T00:00:00Z",
    ...over,
  };
}

const index: SiteIndex = {
  routes: [
    {
      ...fixtureRoute().route,
      hasDepartures: true,
      hasMarketFares: true,
      hasFiveSeaterFares: true,
      lastModified: "2026-12-05T00:00:00Z",
    },
    {
      id: "r2",
      origin: "Abuja",
      destination: "Jos",
      slug: "abuja-to-jos",
      fare: 21500,
      distanceKm: 280,
      durationHrs: 4,
      hasDepartures: false,
      hasMarketFares: false,
      hasFiveSeaterFares: false,
      lastModified: "2026-12-01T00:00:00Z",
    },
  ],
  parks: [park],
  settings,
  generalFaqsUpdatedAt: "2026-12-03T00:00:00Z",
};

const ldText = (x: unknown) => JSON.stringify(x);

describe("sitemap", () => {
  const paths = sitemapEntries(index, NOW).map((e) => e.path);

  it("lists every public page for a route with data", () => {
    expect(paths).toEqual(
      expect.arrayContaining([
        "/",
        "/jos-to-abuja",
        "/jos-to-abuja/fare",
        "/jos-to-abuja/departure-times",
        "/compare/jos-to-abuja-5-seater",
        "/abuja-to-jos",
        "/parks/ngo-talatu-jang-park",
        "/abuja-drop-off-points",
        "/guides/jos-to-abuja-travel-guide",
        "/faq",
        "/about",
        "/contact",
        "/privacy",
        "/terms",
      ]),
    );
  });

  it("leaves out thin pages for a route with no data", () => {
    expect(paths).not.toContain("/abuja-to-jos/fare");
    expect(paths).not.toContain("/abuja-to-jos/departure-times");
    expect(paths).not.toContain("/compare/abuja-to-jos-5-seater");
  });

  it("has the Christmas guide only from November to January", () => {
    expect(paths).toContain("/guides/christmas-travel-jos-abuja");
    const july = sitemapEntries(index, new Date("2026-07-01T12:00:00Z")).map((e) => e.path);
    expect(july).not.toContain("/guides/christmas-travel-jos-abuja");
  });

  it("never lists private paths, duplicates, or non-canonical URLs", () => {
    expect(new Set(paths).size).toBe(paths.length);
    for (const p of paths) {
      expect(p).not.toMatch(/^\/(admin|tickets|booking|trip|auth|search|staff|driver|api)/);
      expect(canonicalUrl(p)).toBe(`https://josexpress.online${p === "/" ? "/" : p}`);
    }
  });

  it("dates each URL from its data and renders valid XML", () => {
    const xml = sitemapXml(index, NOW);
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/);
    expect(xml).toContain(
      "<loc>https://josexpress.online/jos-to-abuja</loc><lastmod>2026-12-05</lastmod>",
    );
    expect(xml.match(/<url>/g)?.length).toBe(sitemapEntries(index, NOW).length);
  });
});

describe("structured data", () => {
  const c = fixtureRoute();
  const all = [
    organizationLd(settings),
    websiteLd(),
    breadcrumbLd([{ name: "Home", path: "/" }]),
    ...busTripsLd(c, "/jos-to-abuja"),
    faqLd(resolvedFaqs(c.faqs, c)),
    busStationLd(park),
    ownFaresLd(c, "/jos-to-abuja/fare"),
  ];

  it("has no review or rating markup anywhere", () => {
    for (const ld of all) expect(ldText(ld)).not.toMatch(/Review|AggregateRating|ratingValue/);
  });

  it("has no SearchAction on WebSite", () => {
    expect(ldText(websiteLd())).not.toContain("SearchAction");
  });

  it("names the legal entity on Organization", () => {
    expect(organizationLd(settings)).toMatchObject({ legalName: "Yaries Digital Labs Ltd" });
  });

  it("builds one BusTrip per departure with our own offer", () => {
    const trips = busTripsLd(c, "/jos-to-abuja");
    expect(trips).toHaveLength(1);
    expect(trips[0]).toMatchObject({
      "@type": "BusTrip",
      departureTime: "2026-12-10T08:00:00Z",
      departureBusStop: { "@type": "BusStation", name: "Ngo Talatu Jang Park" },
      offers: {
        price: 21500,
        priceCurrency: "NGN",
        availability: "https://schema.org/InStock",
        validThrough: "2026-12-09T19:00:00Z",
      },
    });
  });

  it("never marks up competitor prices", () => {
    const text = ldText(ownFaresLd(c, "/jos-to-abuja/fare"));
    expect(text).not.toContain("Valgee");
    expect(text).not.toContain("26000");
  });
});

describe("titles and descriptions", () => {
  const contents = [fixtureRoute(), fixtureRoute({ departures: [], departureLabel: null })];
  const metas = contents.flatMap((c) => [
    routeMeta(c),
    fareMeta(c, NOW),
    timesMeta(c),
    compareMeta(c),
  ]);

  // Literal titles/descriptions written in public route files.
  const literal = (key: "title" | "description") =>
    readdirSync("src/routes")
      .filter((f) => /\.tsx?$/.test(f))
      .filter(
        (f) =>
          !/^(admin|staff|park\.|driver|trip|booking|tickets|auth|search|waybill|profile|notifications|reset|offline|__root)/.test(
            f,
          ),
      )
      .flatMap((f) => {
        const src = readFileSync(`src/routes/${f}`, "utf8");
        return [...src.matchAll(new RegExp(`^\\s*${key}:\\s*"([^"]+)"`, "gm"))].map((m) => m[1]);
      });

  it(`keeps titles within ${TITLE_MAX} characters`, () => {
    for (const t of [...metas.map((m) => m.title), ...literal("title")])
      expect(t.length, t).toBeLessThanOrEqual(TITLE_MAX);
  });

  it(`keeps descriptions within ${DESCRIPTION_MAX} characters`, () => {
    for (const d of [...metas.map((m) => m.description), ...literal("description")])
      expect(d.length, d).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it("has no duplicate titles across page types", () => {
    const titles = [
      ...[routeMeta, (c: RouteContent) => fareMeta(c, NOW), timesMeta, compareMeta].map(
        (f) => f(fixtureRoute()).title,
      ),
      ...literal("title"),
    ];
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("uses the spec's route title with the live price", () => {
    expect(routeMeta(fixtureRoute()).title).toBe(
      "Jos to Abuja Bus & 5-Seater Booking | ₦21,500 | Jos Express",
    );
  });

  it("emits canonical, OG and robots tags", () => {
    const h = seo({ title: "T", description: "D", path: "/Jos-To-Abuja/" });
    expect(h.links[0].href).toBe("https://josexpress.online/jos-to-abuja");
    expect(h.meta).toContainEqual({
      property: "og:url",
      content: "https://josexpress.online/jos-to-abuja",
    });
    expect(seo({ title: "T", description: "D", path: "/x", noindex: true }).meta).toContainEqual({
      name: "robots",
      content: "noindex, nofollow",
    });
  });
});

describe("content rules", () => {
  it("opens with a quotable answer containing price and time", () => {
    expect(routeAnswer(fixtureRoute())).toBe(
      "A 5-seater seat from Jos to Abuja with Jos Express costs ₦21,500 and leaves Ngo Talatu Jang Park at 9:00am daily.",
    );
  });

  it("fills FAQ tokens from data and hides answers with unknown tokens", () => {
    expect(resolvedFaqs(fixtureRoute().faqs, fixtureRoute())).toEqual([
      { question: "How much?", answer: "₦21,500 per seat." },
    ]);
  });

  it("parses route slugs", () => {
    expect(parseRouteSlug("jos-to-abuja")).toEqual({ from: "jos", to: "abuja" });
    expect(parseRouteSlug("port-harcourt-to-jos")).toEqual({ from: "port-harcourt", to: "jos" });
    expect(parseRouteSlug("faq")).toBeNull();
  });

  it("lists facts and pages in llms.txt", () => {
    const txt = llmsTxt(index);
    expect(txt).toContain("Jos to Abuja: ₦21,500 per seat");
    expect(txt).toContain("Abuja to Jos: ₦21,500 per seat (coming soon)");
    expect(txt).toContain("https://josexpress.online/jos-to-abuja/fare");
  });
});

describe("stale fare warning", () => {
  const render = (checkedAt: string) =>
    renderToStaticMarkup(
      createElement(FareTable, {
        c: fixtureRoute({
          marketFares: [{ ...fixtureRoute().marketFares[0], checkedAt }],
        }),
      }),
    );

  it("flags prices older than 45 days", () => {
    expect(isStale("2026-10-01", NOW)).toBe(true);
    expect(isStale("2026-11-20", NOW)).toBe(false);
  });

  it("shows the warning and the check date on a stale table", () => {
    const html = render("2020-01-01");
    expect(html).toContain('data-testid="stale-fare-warning"');
    expect(html).toContain("Prices checked on 1 January 2020");
  });

  it("shows no warning on a fresh table", () => {
    const html = render(new Date().toISOString().slice(0, 10));
    expect(html).not.toContain("stale-fare-warning");
  });
});

describe("canonical host and URL rules", () => {
  const go = (u: string, env = "production") => redirectTarget(new URL(u), env);

  it("301s www and other production hosts to the canonical host", () => {
    expect(go("https://www.josexpress.online/faq?src=wa")).toBe(
      "https://josexpress.online/faq?src=wa",
    );
    expect(go("https://jos-express.vercel.app/")).toBe("https://josexpress.online/");
  });

  it("strips trailing slashes and lowercases public paths", () => {
    expect(go("https://josexpress.online/Jos-To-Abuja/")).toBe(
      "https://josexpress.online/jos-to-abuja",
    );
    expect(go("https://josexpress.online/jos-to-abuja")).toBeNull();
  });

  it("leaves private and file paths' case alone", () => {
    expect(go("https://josexpress.online/booking/JX-ABC123")).toBeNull();
    expect(go("https://josexpress.online/assets/App-X1.js")).toBeNull();
  });

  it("does not redirect preview deployments, but keeps them out of the index", () => {
    const url = new URL("https://jos-express-git-x.vercel.app/jos-to-abuja");
    expect(redirectTarget(url, "preview")).toBeNull();
    const h = seoHeaders(
      url,
      new Response("", { headers: { "content-type": "text/html" } }),
      "preview",
    );
    expect(h["x-robots-tag"]).toBe("noindex, nofollow");
  });

  it("edge-caches public HTML and never private HTML", () => {
    const html = new Response("", { headers: { "content-type": "text/html" } });
    expect(
      seoHeaders(new URL("https://josexpress.online/jos-to-abuja"), html, "production")[
        "cache-control"
      ],
    ).toContain("s-maxage=300");
    const priv = seoHeaders(new URL("https://josexpress.online/tickets"), html, "production");
    expect(priv["cache-control"]).toBe("private, no-store");
    expect(priv["x-robots-tag"]).toBe("noindex, nofollow");
  });
});
