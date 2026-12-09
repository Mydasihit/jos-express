// SEO helpers for route `head()` functions. See JOS_EXPRESS_SEO_POLICY.md.
//
// Public pages call seo(); private pages (tickets, checkout, dashboards…) call
// privatePage(), which adds noindex. Keep titles ≤ 60 and descriptions ≤ 155
// characters: tests/seo checks every public page.

import { OG_KEYS } from "@/lib/seo/og-manifest";

export const SITE_URL = "https://josexpress.online";
export const SITE_NAME = "Jos Express";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;
export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 155;

/** Meta for a page that should stay out of search results. */
export const NOINDEX = { name: "robots", content: "noindex, nofollow" } as const;

/** Title + noindex for private pages. */
export function privatePage(title: string) {
  return { meta: [{ title: `${title} — ${SITE_NAME}` }, NOINDEX] };
}

/** "/jos-to-abuja/fare" → "jos-to-abuja--fare"; "/" → "home". */
export function ogKeyForPath(path: string) {
  const clean = path.replace(/^\/+|\/+$/g, "");
  return clean ? clean.replace(/\//g, "--") : "home";
}

/** The page's own share image when one was generated, else the default. */
export function ogImageForPath(path: string) {
  const key = ogKeyForPath(path);
  return OG_KEYS.includes(key) ? `${SITE_URL}/og/${key}.png` : DEFAULT_OG_IMAGE;
}

export type SeoInput = {
  title: string;
  description: string;
  /** Path without query string or trailing slash, e.g. "/jos-to-abuja". */
  path: string;
  type?: "website" | "article";
  /** Keep the page reachable but out of the index (e.g. out-of-season guide). */
  noindex?: boolean;
};

/** Every tag a public page needs: title, description, canonical, OG, Twitter. */
export function seo({ title, description, path, type = "website", noindex }: SeoInput) {
  const url = canonicalUrl(path);
  const image = ogImageForPath(path);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      noindex ? NOINDEX : { name: "robots", content: "index, follow, max-image-preview:large" },
      { property: "og:type", content: type },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:image", content: image },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: title },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: image },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}

/** Lowercase, no trailing slash, no query string. */
export function canonicalUrl(path: string) {
  const p = ("/" + path.split(/[?#]/)[0].replace(/^\/+/, "")).replace(/\/+$/, "").toLowerCase();
  return `${SITE_URL}${p || "/"}`;
}

/** JSON-LD script tag for route `head().scripts`. */
export function jsonLd(data: unknown) {
  return { type: "application/ld+json", children: JSON.stringify(data) };
}

export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function routeSlug(origin: string, destination: string) {
  return `${slugify(origin)}-to-${slugify(destination)}`;
}

/** "jos-to-abuja" → { from: "jos", to: "abuja" }; null if not a route slug. */
export function parseRouteSlug(slug: string) {
  const m = /^([a-z0-9]+(?:-[a-z0-9]+)*?)-to-([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(slug);
  return m ? { from: m[1], to: m[2] } : null;
}
