import type { MetadataRoute } from "next";
import { metadataSiteUrl } from "@/lib/auth/routes";

// Only the public landing page is worth indexing right now — /record and
// everything past it requires an invite-gated session, so listing it would
// just send crawlers into a sign-in redirect.
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = metadataSiteUrl();

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}
