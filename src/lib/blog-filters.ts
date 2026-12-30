/** Topics organize the public filter UI; stored article tags remain unchanged. */
export const BLOG_TOPICS = [
  { id: "frontend", label: "Frontend", pattern: /\b(frontend|front end|react|next js|typescript|javascript|css|html|tailwind|web development|component|components|performance)\b/ },
  { id: "accessibility", label: "Accessibility", pattern: /\b(accessibility|accessible|a11y|wcag|inclusive|focus states|color contrast|colour contrast)\b/ },
  { id: "design", label: "Design & UX", pattern: /\b(design|ui|ux|figma|typography|motion|usability|interaction|visual)\b/ },
  { id: "career", label: "Career & Portfolio", pattern: /\b(career|portfolio|hiring|job|recruiters|freelance|interview|resume|case study)\b/ },
  { id: "engineering", label: "Engineering", pattern: /\b(engineering|architecture|testing|test|api|apis|database|postgresql|supabase|node js|git|devops|security|deployment|ai|automation)\b/ },
] as const;

export type BlogFilter = { kind: "all" } | { kind: "topic" | "tag"; value: string };

type TaggedPost = { tags: readonly string[] };

export function normalizeBlogTag(tag: string) {
  return tag.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function matchesBlogFilter(post: TaggedPost, filter: BlogFilter): boolean {
  if (filter.kind === "all") return true;
  if (filter.kind === "tag") return post.tags.includes(filter.value);
  const topic = BLOG_TOPICS.find((entry) => entry.id === filter.value);
  return !!topic && post.tags.some((tag) => topic.pattern.test(normalizeBlogTag(tag)));
}

export function collectBlogFilters(posts: readonly TaggedPost[]) {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of new Set(post.tags.filter((tag) => tag.trim()))) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  const tags = Array.from(counts, ([tag, count]) => ({ tag, count }));
  tags.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

  const topics = BLOG_TOPICS.map(({ id, label }) => ({
    id,
    label,
    count: posts.filter((post) => matchesBlogFilter(post, { kind: "topic", value: id })).length,
  })).filter((topic) => topic.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return { topics, tags };
}

export function resolveBlogFilter(filter: BlogFilter, available: ReturnType<typeof collectBlogFilters>): BlogFilter {
  if (filter.kind === "topic" && available.topics.some((topic) => topic.id === filter.value)) return filter;
  if (filter.kind === "tag" && available.tags.some(({ tag }) => tag === filter.value)) return filter;
  return { kind: "all" };
}

export function searchBlogTags(tags: ReturnType<typeof collectBlogFilters>["tags"], query: string) {
  const normalized = normalizeBlogTag(query);
  return tags.filter(({ tag }) => normalizeBlogTag(tag).includes(normalized));
}
