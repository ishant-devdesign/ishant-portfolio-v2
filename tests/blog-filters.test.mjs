import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOG_TOPICS, collectContentFilters, matchesContentFilter, resolveContentFilter as resolveBlogFilter, searchContentTags as searchBlogTags } from "../src/lib/content-filters.ts";
const collectBlogFilters = (entries) => collectContentFilters(entries, BLOG_TOPICS);
const matchesBlogFilter = (entry, filter) => matchesContentFilter(entry, filter, BLOG_TOPICS);

const portfolio = { tags: ["developer-portfolio", "design-portfolio", "portfolio", "portfolio-tips", "job-search", "career-advice", "frontend-portfolio", "hiring", "portfolio-examples", "what-recruiters-look-for", "portfolio-case-study", "frontend-career"] };
const accessibility = { tags: ["accessibility", "web-accessibility", "a11y", "wcag", "wcag-22", "frontend", "ui-ux", "inclusive-design", "focus-states", "color-contrast", "accessible-ui", "design-systems", "frontend-development", "practical-guide"] };

test("26 existing exact tags remain searchable; broad filters group related posts", () => {
  const available = collectBlogFilters([portfolio, accessibility]);
  assert.equal(available.tags.length, 26);
  assert.equal(available.topics.length, 4);
  assert.equal(available.topics.find(t => t.id === "frontend").count, 2);
  assert.equal(available.topics.find(t => t.id === "accessibility").count, 1);
  assert.equal(available.topics.find(t => t.id === "career").count, 1);
  assert.equal(matchesBlogFilter(portfolio, { kind: "topic", value: "accessibility" }), false);
  assert.equal(matchesBlogFilter(accessibility, { kind: "topic", value: "accessibility" }), true);
  assert.deepEqual(searchBlogTags(available.tags, "WCAG").map(t => t.tag).sort(), ["wcag", "wcag-22"]);
  assert.equal(searchBlogTags(available.tags, "frontend development")[0].tag, "frontend-development");
  assert.equal(matchesBlogFilter(accessibility, { kind: "tag", value: "frontend" }), true);
  assert.equal(matchesBlogFilter(portfolio, { kind: "tag", value: "frontend" }), false);
});

test("new posts update counts without mutating article tags or dropping novel tags", () => {
  const extra = { tags: ["frontend", "react", "react", "postgresql", "obscure-topic"] };
  const snapshot = JSON.stringify(extra);
  const available = collectBlogFilters([portfolio, accessibility, extra]);
  assert.equal(available.tags[0].tag, "frontend");
  assert.equal(available.tags.find(t => t.tag === "react").count, 1);
  assert.equal(available.topics.find(t => t.id === "engineering").count, 1);
  assert.equal(searchBlogTags(available.tags, "obscure").length, 1);
  assert.equal(JSON.stringify(extra), snapshot);
});

test("unavailable filters fall back to all when only public posts are visible", () => {
  const available = collectBlogFilters([portfolio]);
  assert.deepEqual(resolveBlogFilter({ kind: "tag", value: "draft-only" }, available), { kind: "all" });
  assert.deepEqual(resolveBlogFilter({ kind: "topic", value: "accessibility" }, available), { kind: "all" });
  assert.deepEqual(resolveBlogFilter({ kind: "topic", value: "career" }, available), { kind: "topic", value: "career" });
});
