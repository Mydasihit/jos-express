import { jsonLd, seo, type SeoInput } from "@/lib/seo";
import type { SiteIndex } from "./content";
import { organizationLd } from "./schema";

/** seo() tags + Organization JSON-LD + any page-specific JSON-LD blocks. */
export function publicHead(
  input: SeoInput,
  index: SiteIndex | null | undefined,
  ld: unknown[] = [],
) {
  return {
    ...seo(input),
    scripts: [...(index ? [organizationLd(index.settings)] : []), ...ld].map(jsonLd),
  };
}
