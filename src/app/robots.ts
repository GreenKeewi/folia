import type { MetadataRoute } from "next";
import { metadataSiteUrl } from "@/lib/auth/routes";

// Let crawlers index the public landing page, but keep them out of
// authenticated app surfaces and API routes — none of that is meant to be
// discoverable, and letting bots hit /api/* wastes STT/LLM quota for no
// SEO benefit.
export default function robots(): MetadataRoute.Robots {
  const baseUrl = metadataSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/auth/", "/format-blocks"],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
