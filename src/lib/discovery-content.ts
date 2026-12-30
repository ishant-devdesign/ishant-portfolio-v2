import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Discovery endpoints are public. Filter at the database boundary, and retain a
// second status check so drafts cannot accidentally leak via the server client.
// Neither endpoint needs full content blocks (which may contain large Code Labs).
const SITEMAP_FIELDS = "slug,status,updated_at,created_at,published_at";
const RSS_FIELDS = "slug,status,title,excerpt,cover_image_url,published_at,blog_tags(tags(slug))";

export function discoveryDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(value.replace(" ", "T").replace(/\+00$/, "+00:00"));
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function discoveryBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://ishant-devdesign.vercel.app").replace(/\/+$/, "");
}

export async function getPublishedSitemapEntries(table: "blogs" | "projects") {
  const client = createSupabaseAdminClient();
  const { data, error } = await client
    .from(table)
    .select(SITEMAP_FIELDS)
    .eq("status", "published")
    .order("slug", { ascending: true });

  // A temporary database error is not an empty public site; let crawlers retry.
  if (error) throw new Error(`Could not load published ${table} for sitemap: ${error.message}`);

  return (data ?? [])
    .filter((row) => row.status === "published")
    .map((row) => ({
      slug: row.slug as string,
      lastModified:
        discoveryDate(row.updated_at) ??
        discoveryDate(row.created_at) ??
        discoveryDate(row.published_at),
    }));
}

function tagSlugs(entries: unknown): string[] {
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry: { tags?: unknown }) => {
    const related = Array.isArray(entry.tags) ? entry.tags : [entry.tags];
    return related.flatMap((tag) => typeof tag?.slug === "string" ? [tag.slug] : []);
  });
}

export async function getPublishedRssBlogs() {
  const client = createSupabaseAdminClient();
  const { data, error } = await client
    .from("blogs")
    .select(RSS_FIELDS)
    .eq("status", "published")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("slug", { ascending: true });

  if (error) throw new Error(`Could not load published blogs for RSS: ${error.message}`);

  return (data ?? [])
    .filter((row) => row.status === "published")
    .map((row) => ({
      slug: row.slug as string,
      title: row.title as string,
      excerpt: (row.excerpt ?? "") as string,
      heroImage: (row.cover_image_url ?? "") as string,
      publishedAt: discoveryDate(row.published_at),
      tags: tagSlugs(row.blog_tags),
    }));
}
