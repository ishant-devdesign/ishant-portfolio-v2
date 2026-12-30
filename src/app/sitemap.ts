import type { MetadataRoute } from "next";

import { discoveryBaseUrl, getPublishedSitemapEntries } from "@/lib/discovery-content";

// A build-time snapshot misses later publications. Read lightweight, published
// metadata on every request instead of relying on ISR invalidation.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = discoveryBaseUrl();
  const [blogs, projects] = await Promise.all([
    getPublishedSitemapEntries("blogs"),
    getPublishedSitemapEntries("projects"),
  ]);

  // No synthetic lastModified dates for pages without a trustworthy timestamp.
  const routes: MetadataRoute.Sitemap = [
    { url: baseUrl, changeFrequency: "weekly", priority: 1 },
    { url: `${baseUrl}/blogs`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/projects`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/certifications`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/archive`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/pets`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/api/docs`, changeFrequency: "monthly", priority: 0.5 },
  ];

  for (const [section, entries] of [["blogs", blogs], ["projects", projects]] as const) {
    for (const entry of entries) {
      routes.push({
        url: `${baseUrl}/${section}/${encodeURIComponent(entry.slug)}`,
        ...(entry.lastModified ? { lastModified: entry.lastModified } : {}),
        changeFrequency: "monthly",
        priority: 0.8,
      });
    }
  }

  return routes;
}
