// Request-level SEO rules applied in src/server.ts (policy B1):
// one canonical host, lowercase paths, no trailing slash, preview hosts kept
// out of the index, and short edge caching for public HTML.

export const CANONICAL_HOST = "josexpress.online";

/** Path prefixes that are private (mirrors robots.txt). */
export const PRIVATE_PREFIXES = [
  "/search",
  "/trip/",
  "/booking/",
  "/tickets",
  "/auth",
  "/admin",
  "/staff",
  "/park",
  "/driver",
  "/profile",
  "/notifications",
  "/api/",
  "/waybill",
  "/reset-password",
  "/offline",
  "/_serverFn",
];

export function isPrivatePath(path: string) {
  if (path.startsWith("/parks/")) return false;
  return PRIVATE_PREFIXES.some((p) => path === p.replace(/\/$/, "") || path.startsWith(p));
}

/** A file request (has an extension), e.g. /assets/x.js or /sitemap.xml. */
function isFile(path: string) {
  return /\.[a-z0-9]+$/i.test(path);
}

export type HostKind = "canonical" | "production-alias" | "preview" | "local";

export function hostKind(host: string, vercelEnv: string | undefined): HostKind {
  const h = host.toLowerCase().split(":")[0];
  if (h === CANONICAL_HOST) return "canonical";
  if (h === "localhost" || h === "127.0.0.1" || h.endsWith(".localhost")) return "local";
  if (h === `www.${CANONICAL_HOST}`) return "production-alias";
  return vercelEnv === "production" ? "production-alias" : "preview";
}

/** Where to 301 this request, or null to serve it. */
export function redirectTarget(url: URL, vercelEnv: string | undefined): string | null {
  const kind = hostKind(url.host, vercelEnv);
  let path = url.pathname;
  let changed = false;

  if (path.length > 1 && path.endsWith("/") && !path.startsWith("/api/")) {
    path = path.replace(/\/+$/, "") || "/";
    changed = true;
  }
  if (!isPrivatePath(path) && !isFile(path) && path !== path.toLowerCase()) {
    path = path.toLowerCase();
    changed = true;
  }
  if (kind === "production-alias") {
    return `https://${CANONICAL_HOST}${path}${url.search}`;
  }
  if (changed) return `${url.protocol}//${url.host}${path}${url.search}`;
  return null;
}

export const PUBLIC_HTML_CACHE = "public, max-age=0, s-maxage=300, stale-while-revalidate=600";

/** Extra headers for a response: edge cache for public HTML, noindex on previews. */
export function seoHeaders(
  url: URL,
  response: Pick<Response, "status" | "headers">,
  vercelEnv: string | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  const kind = hostKind(url.host, vercelEnv);
  if (kind === "preview") out["x-robots-tag"] = "noindex, nofollow";
  const html = (response.headers.get("content-type") ?? "").includes("text/html");
  if (html && isPrivatePath(url.pathname)) {
    out["x-robots-tag"] = "noindex, nofollow";
    out["cache-control"] = "private, no-store";
  } else if (html && response.status === 200 && kind === "canonical") {
    out["cache-control"] = PUBLIC_HTML_CACHE;
  }
  return out;
}
