import assert from "node:assert/strict";
import { test } from "node:test";
import { homeSearchCopy, BLOG_SEARCH_COPY, PROJECT_SEARCH_COPY } from "../src/lib/portfolio-search-copy.ts";

test("homepage respects the actual editable public identity and uses plain positioning copy", () => {
  const result = homeSearchCopy({
    siteName: " Ishant Kumar ",
    roleLabel: "Frontend Developer and UI/UX Designer",
    location: "Delhi NCR, India",
  });
  assert.equal(result.title, "Ishant Kumar — Frontend Developer and UI/UX Designer");
  for (const term of ["Delhi NCR, India", "React", "Next.js", "TypeScript", "accessible UI", "product case studies"]) {
    assert.ok(result.description.includes(term), term);
  }
  assert.doesNotMatch(result.description, /best|agency|guarantee|freelance/i);
});

test("never produces blank metadata when the local content store is unavailable", () => {
  const result = homeSearchCopy({ siteName: "", roleLabel: "", location: "" });
  assert.equal(result.title, "Ishant Kumar — Frontend Developer and UI/UX Designer");
  assert.ok(result.description.startsWith("Ishant Kumar"));
  assert.doesNotMatch(result.description, / in \./);
  assert.doesNotMatch(homeSearchCopy({ siteName: "Ishant Kumar", roleLabel: "Frontend Developer", location: "Unset" }).description, /Unset/);
});

test("archives have different, specific descriptions and consistent search/social titles", () => {
  assert.notEqual(BLOG_SEARCH_COPY.title, PROJECT_SEARCH_COPY.title);
  assert.notEqual(BLOG_SEARCH_COPY.description, PROJECT_SEARCH_COPY.description);
  for (const copy of [BLOG_SEARCH_COPY, PROJECT_SEARCH_COPY]) {
    assert.equal(copy.socialTitle, copy.title + " — Ishant Kumar");
    assert.ok(copy.description.length > 80 && copy.description.length < 170);
  }
  assert.match(BLOG_SEARCH_COPY.description, /interactive code examples/);
  assert.match(BLOG_SEARCH_COPY.description, /accessible UI/);
  assert.match(PROJECT_SEARCH_COPY.description, /CtrlSec cybersecurity platform case study/);
});
