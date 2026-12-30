import type { Blog } from "@/lib/site-config";

export type RelatedBlog = {
  slug: string;
  title: string;
  reason: string;
};

type Recommendation = { slug: string; reason: string };
type BlogSummary = Pick<Blog, "slug" | "status" | "title" | "excerpt" | "tags">;

// Editorial relationships for the existing published articles. Resolve every
// target against the real published list before emitting any link.
const editorialRelations: Record<string, readonly Recommendation[]> = {
  "error-boundaries-are-recovery-boundaries": [
    { slug: "a-request-is-not-a-screen-designing-resilient-async-ui", reason: "Request failure and retry states complement component failure isolation." },
    { slug: "frontend-testing-verify-browser-behavior", reason: "Test recovery paths as observable browser behavior." },
    { slug: "optimistic-ui-in-react-updates-and-rollback", reason: "A rejected update needs rollback without destroying surrounding work." },
  ],
  "discriminated-unions-turn-api-contracts-into-honest-interfaces": [
    { slug: "a-request-is-not-a-screen-designing-resilient-async-ui", reason: "Explicit request outcomes are a natural use for discriminated unions." },
    { slug: "optimistic-ui-in-react-updates-and-rollback", reason: "Model pending, committed, and rejected operations as separate states." },
    { slug: "form-validation-that-helps-people-finish", reason: "Represent validation and submission outcomes without optional-field guessing." },
  ],
  "stop-storing-what-you-can-derive-better-react-state": [
    { slug: "react-data-tables-filter-sort-and-paginate", reason: "Filtering/sorting/pagination should derive from one row pipeline." },
    { slug: "react-render-performance-measure-before-you-memoize", reason: "Separate source state before measuring rendering costs." },
    { slug: "optimistic-ui-in-react-updates-and-rollback", reason: "Distinguish true source data from provisional client mutations." },
  ],
  "a-request-is-not-a-screen-designing-resilient-async-ui": [
    { slug: "error-boundaries-are-recovery-boundaries", reason: "Distinguish async failure states from render failures and recovery." },
    { slug: "optimistic-ui-in-react-updates-and-rollback", reason: "Handle slow/rejected mutations, reconciliation, and retries." },
    { slug: "discriminated-unions-turn-api-contracts-into-honest-interfaces", reason: "Model success, pending, failure and empty responses explicitly." },
  ],
  "resilient-css-layouts-design-for-content-not-screenshots": [
    { slug: "css-container-queries-build-components-that-respond-to-their-own-space", reason: "Let component-specific sizing solve layout failures." },
    { slug: "building-accessible-uis-that-dont-suck-a-practical-guide", reason: "Protect readability under zoom and accessible interaction constraints." },
    { slug: "design-tokens-that-make-accessible-themes-easier-to-maintain", reason: "Use consistent spacing/type/contrast values across resilient components." },
  ],
  "nextjs-server-and-client-components-draw-better-boundaries": [
    { slug: "react-render-performance-measure-before-you-memoize", reason: "Client boundary placement and render measurement complement each other." },
    { slug: "a-request-is-not-a-screen-designing-resilient-async-ui", reason: "Plan loading states, request ownership, retry and error recovery." },
    { slug: "frontend-testing-verify-browser-behavior", reason: "Verify interactive client islands through real browser behavior." },
  ],
  "form-validation-that-helps-people-finish": [
    { slug: "building-accessible-uis-that-dont-suck-a-practical-guide", reason: "Validation should remain usable with labels, keyboard and screen-reader feedback." },
    { slug: "frontend-testing-verify-browser-behavior", reason: "Verify actual validation and submission behavior rather than implementation details." },
    { slug: "discriminated-unions-turn-api-contracts-into-honest-interfaces", reason: "Make different validation and submission outcomes explicit." },
  ],
  "keyboard-first-dialogs-focus-management-without-a-fragile-modal-trap": [
    { slug: "building-accessible-uis-that-dont-suck-a-practical-guide", reason: "Native dialogs and reliable focus management are core accessibility techniques." },
    { slug: "form-validation-that-helps-people-finish", reason: "Accessible input and confirmation interactions are related patterns." },
    { slug: "meaningful-ui-motion-design-for-clarity-and-reduced-motion", reason: "Respect reduced motion without making focus behavior depend on animation." },
  ],
  "frontend-testing-verify-browser-behavior": [
    { slug: "keyboard-first-dialogs-focus-management-without-a-fragile-modal-trap", reason: "Verify open/close, Escape, Tab and focus restoration in browser tests." },
    { slug: "form-validation-that-helps-people-finish", reason: "Validation article supplies a concrete workflow worth testing." },
    { slug: "error-boundaries-are-recovery-boundaries", reason: "Exercise unexpected failures and meaningful recovery paths." },
  ],
  "react-data-tables-filter-sort-and-paginate": [
    { slug: "stop-storing-what-you-can-derive-better-react-state", reason: "Derive filtered and sorted rows rather than storing multiple copies." },
    { slug: "react-render-performance-measure-before-you-memoize", reason: "Profile rendering costs when datasets and row updates grow." },
    { slug: "frontend-testing-verify-browser-behavior", reason: "Verify sort, page and filter behavior with observable browser outcomes." },
  ],
  "design-tokens-that-make-accessible-themes-easier-to-maintain": [
    { slug: "building-accessible-uis-that-dont-suck-a-practical-guide", reason: "Semantic tokens enable contrast and consistent accessible states." },
    { slug: "resilient-css-layouts-design-for-content-not-screenshots", reason: "Spacing and typography tokens support responsive, resilient content." },
    { slug: "meaningful-ui-motion-design-for-clarity-and-reduced-motion", reason: "Treat motion timing and reduced-motion preferences as design-system decisions." },
  ],
  "react-render-performance-measure-before-you-memoize": [
    { slug: "stop-storing-what-you-can-derive-better-react-state", reason: "Reduce unnecessary state and rerenders before memoization." },
    { slug: "react-data-tables-filter-sort-and-paginate", reason: "Apply render measurement to interactive table filtering and sorting." },
    { slug: "nextjs-server-and-client-components-draw-better-boundaries", reason: "Draw client boundaries to avoid shipping needless interactivity." },
  ],
  "meaningful-ui-motion-design-for-clarity-and-reduced-motion": [
    { slug: "building-accessible-uis-that-dont-suck-a-practical-guide", reason: "Reduced motion is one part of broader accessible interface design." },
    { slug: "keyboard-first-dialogs-focus-management-without-a-fragile-modal-trap", reason: "Focus and dialog transitions should not rely on movement." },
    { slug: "frontend-testing-verify-browser-behavior", reason: "Verify the experience with animation disabled or reduced." },
  ],
  "css-container-queries-build-components-that-respond-to-their-own-space": [
    { slug: "resilient-css-layouts-design-for-content-not-screenshots", reason: "Use container-aware components within resilient page layouts." },
    { slug: "design-tokens-that-make-accessible-themes-easier-to-maintain", reason: "Reusable components benefit from consistent semantic spacing and theme tokens." },
    { slug: "i-analyzed-50-modern-portfolios-heres-what-actually-converts", reason: "Adapt project and writing previews to their space rather than screenshot-specific layouts." },
  ],
  "optimistic-ui-in-react-updates-and-rollback": [
    { slug: "a-request-is-not-a-screen-designing-resilient-async-ui", reason: "Handle the pending and rejected server responses behind optimistic UI." },
    { slug: "error-boundaries-are-recovery-boundaries", reason: "Provide clear failure recovery rather than silently discarding user work." },
    { slug: "stop-storing-what-you-can-derive-better-react-state", reason: "Keep canonical and provisional state separate." },
  ],
  "i-analyzed-50-modern-portfolios-heres-what-actually-converts": [
    { slug: "resilient-css-layouts-design-for-content-not-screenshots", reason: "Design project and writing previews to survive different content and viewport widths." },
    { slug: "design-tokens-that-make-accessible-themes-easier-to-maintain", reason: "Consistent visual decisions help a portfolio feel coherent." },
    { slug: "frontend-testing-verify-browser-behavior", reason: "Show engineering judgment by validating the real browser experience of key flows." },
  ],
  "building-accessible-uis-that-dont-suck-a-practical-guide": [
    { slug: "keyboard-first-dialogs-focus-management-without-a-fragile-modal-trap", reason: "Go deeper on keyboard focus and native dialog behavior." },
    { slug: "form-validation-that-helps-people-finish", reason: "Build inclusive validation and error feedback." },
    { slug: "meaningful-ui-motion-design-for-clarity-and-reduced-motion", reason: "Respect user motion preferences while preserving clear state cues." },
  ],
};

const validSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function normalizedTags(tags: readonly string[]) {
  return new Set(tags.map(tag => tag.toLowerCase().trim().replace(/[^a-z0-9]+/g, " ").trim()).filter(Boolean));
}

export function selectRelatedBlogs(
  current: BlogSummary,
  blogs: readonly BlogSummary[],
  nextSlug?: string | null,
): RelatedBlog[] {
  if (current.status !== "published") return [];
  const candidates = new Map<string, BlogSummary>();
  for (const blog of blogs) {
    if (
      blog.status === "published" &&
      validSlug.test(blog.slug) &&
      blog.title.trim() &&
      blog.slug !== current.slug &&
      blog.slug !== nextSlug &&
      !candidates.has(blog.slug)
    ) candidates.set(blog.slug, blog);
  }

  const related: RelatedBlog[] = [];
  const curated = Object.hasOwn(editorialRelations, current.slug) ? editorialRelations[current.slug] : [];
  for (const recommendation of curated) {
    const target = candidates.get(recommendation.slug);
    if (!target) continue;
    related.push({ slug: target.slug, title: target.title, reason: recommendation.reason });
    candidates.delete(target.slug);
    if (related.length === 3) return related;
  }

  // Future entries and unavailable curated targets: use actual shared tags,
  // never invent topical matches. Prefer multiple exact normalized overlaps,
  // with deterministic tie-breaking. If no overlap, show fewer items.
  const currentTags = normalizedTags(current.tags);
  const matching = [...candidates.values()]
    .map(blog => ({
      blog,
      shared: [...normalizedTags(blog.tags)].filter(tag => currentTags.has(tag)).length,
    }))
    .filter(row => row.shared > 0)
    .sort((a, b) => b.shared - a.shared || a.blog.slug.localeCompare(b.blog.slug));

  for (const { blog } of matching) {
    related.push({ slug: blog.slug, title: blog.title, reason: blog.excerpt.trim() });
    if (related.length === 3) break;
  }
  return related;
}
