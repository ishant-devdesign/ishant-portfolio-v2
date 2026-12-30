import { test } from "node:test";
import assert from "node:assert/strict";
import { PROJECT_TOPICS, collectContentFilters, matchesContentFilter, resolveContentFilter, searchContentTags, visibleArchiveContent } from "../src/lib/content-filters.ts";

const ctrlSec = { status: "published", tags: ["frontend", "design-systems", "cybersecurity", "ui-ux", "product-design", "case-study", "co-founder"] };
const future = { status: "published", tags: ["react", "AI", "accessibility", "api", "game-development", "custom-unmapped", "react"] };
const draft = { status: "draft", tags: ["private-draft-tag", "security"] };
const untagged = { status: "published", tags: [] };
const collect = (items) => collectContentFilters(items, PROJECT_TOPICS);
const matches = (item, filter) => matchesContentFilter(item, filter, PROJECT_TOPICS);

test("the current project produces relevant nonempty topic groups and all seven exact tags", () => {
  const data = collect([ctrlSec]);
  assert.deepEqual(data.topics.map(t => t.id).sort(), ["design", "frontend", "product", "security"]);
  assert.equal(data.tags.length, 7);
  assert.ok(data.topics.every(t => t.count === 1));
  assert.equal(matches(ctrlSec, { kind: "tag", value: "ui-ux" }), true);
  assert.equal(matches(ctrlSec, { kind: "tag", value: "ui" }), false);
  assert.equal(searchContentTags(data.tags, "UI UX")[0].tag, "ui-ux");
  assert.equal(searchContentTags(data.tags, "unknown").length, 0);
});

test("new projects automatically add topic counts, preserve novel tags and exact matching", () => {
  const before = JSON.stringify(future);
  const data = collect([ctrlSec, future, untagged]);
  assert.equal(data.topics.length, 8);
  assert.equal(data.topics.find(t => t.id === "frontend").count, 2);
  assert.equal(data.tags.find(t => t.tag === "react").count, 1);
  assert.equal(searchContentTags(data.tags, "custom unmapped").length, 1);
  assert.equal(matches(future, { kind: "topic", value: "ai" }), true);
  assert.equal(matches(ctrlSec, { kind: "topic", value: "ai" }), false);
  assert.equal(matches(untagged, { kind: "all" }), true);
  assert.equal(JSON.stringify(future), before);
});

test("public visibility removes draft tags and resolves stale selections; admin retains drafts", () => {
  const items = [ctrlSec, future, draft];
  const publicData = collect(visibleArchiveContent(items, false));
  const adminData = collect(visibleArchiveContent(items, true));
  assert.equal(publicData.tags.some(t => t.tag === "private-draft-tag"), false);
  assert.equal(adminData.tags.some(t => t.tag === "private-draft-tag"), true);
  assert.deepEqual(resolveContentFilter({ kind: "tag", value: "private-draft-tag" }, publicData), { kind: "all" });
  assert.deepEqual(resolveContentFilter({ kind: "topic", value: "missing" }, publicData), { kind: "all" });
  assert.deepEqual(collect([untagged]), { topics: [], tags: [] });
  assert.deepEqual(collect([]), { topics: [], tags: [] });
});
