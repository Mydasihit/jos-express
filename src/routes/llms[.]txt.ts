import { createFileRoute } from "@tanstack/react-router";
import { getSiteIndexFn } from "@/lib/seo-content.functions";
import { llmsTxt } from "@/lib/seo/crawl";

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: async () =>
        new Response(llmsTxt(await getSiteIndexFn()), {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
          },
        }),
    },
  },
});
