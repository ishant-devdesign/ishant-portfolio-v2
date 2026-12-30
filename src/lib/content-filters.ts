/** Topics organize archive views; stored content tags remain unchanged. */
export const BLOG_TOPICS = [
  {
    id: "frontend",
    label: "Frontend",
    pattern:
      /\b(frontend|front end|react|next js|typescript|javascript|css|html|tailwind|web development|component|components|performance)\b/,
  },
  {
    id: "accessibility",
    label: "Accessibility",
    pattern:
      /\b(accessibility|accessible|a11y|wcag|inclusive|focus states|color contrast|colour contrast)\b/,
  },
  {
    id: "design",
    label: "Design & UX",
    pattern:
      /\b(design|ui|ux|figma|typography|motion|usability|interaction|visual)\b/,
  },
  {
    id: "career",
    label: "Career & Portfolio",
    pattern:
      /\b(career|portfolio|hiring|job|recruiters|freelance|interview|resume|case study)\b/,
  },
  {
    id: "engineering",
    label: "Engineering",
    pattern:
      /\b(engineering|architecture|testing|test|api|apis|database|postgresql|supabase|node js|git|devops|security|deployment|ai|automation)\b/,
  },
] as const;

export const PROJECT_TOPICS = [
  {
    id: "frontend",
    label: "Frontend",
    pattern:
      /\b(frontend|front end|react|next js|typescript|javascript|css|html|tailwind|web development|component|components|responsive)\b/,
  },
  {
    id: "design",
    label: "Design & UX",
    pattern:
      /\b(design|ui|ux|figma|typography|motion|usability|interaction|visual|branding)\b/,
  },
  {
    id: "accessibility",
    label: "Accessibility",
    pattern:
      /\b(accessibility|accessible|a11y|wcag|inclusive|focus states|color contrast|colour contrast)\b/,
  },
  {
    id: "security",
    label: "Cybersecurity",
    pattern:
      /\b(cybersecurity|cyber security|security|threat|threats|infosec)\b/,
  },
  {
    id: "engineering",
    label: "Engineering",
    pattern:
      /\b(engineering|architecture|testing|test|api|apis|backend|back end|database|postgresql|supabase|node js|git|devops|deployment|cloud|performance)\b/,
  },
  {
    id: "ai",
    label: "AI & Automation",
    pattern:
      /\b(ai|artificial intelligence|machine learning|llm|automation|automated)\b/,
  },
  {
    id: "product",
    label: "Product & Strategy",
    pattern: /\b(product|co founder|founder|startup|strategy|saas|business)\b/,
  },
  {
    id: "creative",
    label: "Creative & Media",
    pattern:
      /\b(animation|illustration|graphic design|game|gaming|3d|video|film|visual effects)\b/,
  },
] as const;

type TopicDefinition = { id: string; label: string; pattern: RegExp };
export type ContentFilter =
  { kind: "all" } | { kind: "topic" | "tag"; value: string };

type TaggedContent = { tags: readonly string[] };

export function normalizeContentTag(tag: string) {
  return tag
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function matchesContentFilter(
  post: TaggedContent,
  filter: ContentFilter,
  topicDefinitions: readonly TopicDefinition[],
): boolean {
  if (filter.kind === "all") return true;
  if (filter.kind === "tag") return post.tags.includes(filter.value);
  const topic = topicDefinitions.find((entry) => entry.id === filter.value);
  return (
    !!topic &&
    post.tags.some((tag) => topic.pattern.test(normalizeContentTag(tag)))
  );
}

export function collectContentFilters(
  posts: readonly TaggedContent[],
  topicDefinitions: readonly TopicDefinition[],
) {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of new Set(post.tags.filter((tag) => tag.trim()))) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  const tags = Array.from(counts, ([tag, count]) => ({ tag, count }));
  tags.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

  const topics = topicDefinitions
    .map(({ id, label }) => ({
      id,
      label,
      count: posts.filter((post) =>
        matchesContentFilter(
          post,
          { kind: "topic", value: id },
          topicDefinitions,
        ),
      ).length,
    }))
    .filter((topic) => topic.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return { topics, tags };
}

export function resolveContentFilter(
  filter: ContentFilter,
  available: ReturnType<typeof collectContentFilters>,
): ContentFilter {
  if (
    filter.kind === "topic" &&
    available.topics.some((topic) => topic.id === filter.value)
  )
    return filter;
  if (
    filter.kind === "tag" &&
    available.tags.some(({ tag }) => tag === filter.value)
  )
    return filter;
  return { kind: "all" };
}

export function searchContentTags(
  tags: ReturnType<typeof collectContentFilters>["tags"],
  query: string,
) {
  const normalized = normalizeContentTag(query);
  return tags.filter(({ tag }) =>
    normalizeContentTag(tag).includes(normalized),
  );
}

/** Public archive filters must never include draft-only metadata. */
export function visibleArchiveContent<T extends { status: string }>(
  content: readonly T[],
  adminMode: boolean,
) {
  return adminMode
    ? content
    : content.filter((entry) => entry.status === "published");
}
