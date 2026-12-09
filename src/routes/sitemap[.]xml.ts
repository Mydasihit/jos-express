import { createFileRoute } from "@tanstack/react-router";
import { getSiteIndexFn } from "@/lib/seo-content.functions";
import { sitemapXml } from "@/lib/seo/crawl";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () =>
        new Response(sitemapXml(await getSiteIndexFn()), {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
          },
        }),
    },
  },
});
