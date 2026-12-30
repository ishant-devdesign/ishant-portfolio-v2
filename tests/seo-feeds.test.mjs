import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { readFile } from "node:fs/promises";

const SITE = "https://portfolio.example";
const oldDate = "2026-06-01T12:00:00Z";
const newDate = "2026-12-30T09:30:00Z";

function blog(slug, status, overrides = {}) {
  return {
    slug, status, title: slug, excerpt: "A useful article", published_at: oldDate,
    created_at: oldDate, updated_at: oldDate, cover_image_url: "/cover.webp",
    blog_tags: [{ tags: { slug: "react" } }], content_blocks: [],
    reading_time_minutes: 4, ...overrides,
  };
}

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

function run(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve(output) : reject(new Error(output)));
  });
}

test("production sitemap and RSS see publications and withdrawals on the next identical URL request", { timeout: 240_000 }, async (t) => {
  let blogs = [blog("first", "published"), blog("never-public", "draft")];
  let projects = [
    { slug: "public-project", status: "published", created_at: oldDate, updated_at: oldDate },
    { slug: "draft-project", status: "draft", created_at: oldDate, updated_at: oldDate },
  ];
  let requests = [];
  let failBlogs = false;
  const database = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const table = url.pathname.split("/").pop();
    res.setHeader("Content-Type", "application/json");
    if (url.pathname === "/auth/v1/user") {
      res.writeHead(401);
      res.end(JSON.stringify({ message: "No user" }));
      return;
    }
    if (table === "blogs" && failBlogs) {
      res.writeHead(503);
      res.end(JSON.stringify({ message: "Fixture unavailable" }));
      return;
    }
    if (!["blogs", "projects"].includes(table)) {
      res.end("[]");
      return;
    }
    requests.push({ table, select: url.searchParams.get("select"), status: url.searchParams.get("status") });
    const rows = table === "blogs" ? blogs : projects;
    // Deliberately include a draft as a defense-in-depth check even when the
    // fixture receives a public-status query. Real PostgREST applies the filter.
    res.end(JSON.stringify(rows));
  });
  const dbPort = await listen(database);
  t.after(() => new Promise((resolve) => database.close(resolve)));
  const env = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${dbPort}`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-test-anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "local-test-server-key",
    NEXT_PUBLIC_SITE_URL: SITE,
    NEXT_TELEMETRY_DISABLED: "1",
  };

  // Use the production entry point with an isolated fake database; no real
  // credentials or live mutations are needed. Build-time prerendering must not
  // produce either XML route's final snapshot.
  const output = await run("npm", ["run", "build"], env);
  const prerenderManifest = JSON.parse(await readFile(".next/prerender-manifest.json", "utf8"));
  assert.equal(prerenderManifest.routes["/sitemap.xml"], undefined, output);
  assert.equal(prerenderManifest.routes["/rss.xml"], undefined, output);

  const reservation = createServer();
  const appPort = await listen(reservation);
  await new Promise((resolve) => reservation.close(resolve));
  const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)], { env, stdio: ["ignore", "pipe", "pipe"] });
  let appOutput = "";
  app.stdout.on("data", (chunk) => { appOutput += chunk; });
  app.stderr.on("data", (chunk) => { appOutput += chunk; });
  t.after(async () => {
    if (app.exitCode === null && app.signalCode === null) {
      app.kill();
      await once(app, "exit");
    }
  });

  const origin = `http://127.0.0.1:${appPort}`;
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (app.exitCode !== null) break;
    try {
      await fetch(`${origin}/robots.txt`);
      ready = true;
      break;
    } catch {
      await delay(100);
    }
  }
  assert.ok(ready, appOutput);

  async function feeds() {
    const [sitemap, rss] = await Promise.all([fetch(`${origin}/sitemap.xml`), fetch(`${origin}/rss.xml`)]);
    assert.equal(sitemap.status, 200, appOutput);
    assert.equal(rss.status, 200, appOutput);
    assert.match(sitemap.headers.get("content-type"), /xml/i);
    assert.match(rss.headers.get("content-type"), /xml/i);
    assert.match(sitemap.headers.get("cache-control"), /max-age=0|no-store/i);
    assert.match(rss.headers.get("cache-control"), /no-store/i);
    return [await sitemap.text(), await rss.text()];
  }

  requests = [];
  let [sitemap, rss] = await feeds();
  assert.match(sitemap, /<loc>https:\/\/portfolio\.example\/blogs\/first<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/portfolio\.example\/projects\/public-project<\/loc>/);
  assert.match(rss, /<link>https:\/\/portfolio\.example\/blogs\/first<\/link>/);
  assert.doesNotMatch(sitemap + rss, /never-public|draft-project/);
  assert.doesNotMatch(sitemap, /<loc>https:\/\/portfolio\.example<\/loc>\s*<lastmod>/);
  assert.equal(requests.length, 3);
  assert.ok(requests.every(({ status, select }) => status === "eq.published" && !select.includes("content_blocks") && !select.includes("*")));

  // No deployment, query strings, or invalidation calls between requests.
  blogs = [
    blog("first", "draft"),
    blog("never-public", "draft"),
    blog("new-publication", "published", {
      title: "New & useful ]]> article",
      excerpt: "<example> & advice",
      published_at: newDate, updated_at: newDate,
      cover_image_url: "https://cdn.example/photo?a=1&b=2",
    }),
    blog("old-without-date", "published", { published_at: null, created_at: null, updated_at: null }),
  ];
  projects = [{ slug: "new-project", status: "published", created_at: newDate, updated_at: newDate }];
  requests = [];
  [sitemap, rss] = await feeds();
  assert.match(sitemap, /<loc>https:\/\/portfolio\.example\/blogs\/new-publication<\/loc>\s*<lastmod>2026-12-30T09:30:00\.000Z<\/lastmod>/);
  assert.match(sitemap, /<loc>https:\/\/portfolio\.example\/projects\/new-project<\/loc>/);
  assert.match(rss, /<link>https:\/\/portfolio\.example\/blogs\/new-publication<\/link>/);
  assert.doesNotMatch(sitemap + rss, /\/blogs\/first[<]|\/projects\/public-project[<]|never-public/);
  assert.doesNotMatch(sitemap, /<loc>https:\/\/portfolio\.example\/blogs\/old-without-date<\/loc>\s*<lastmod>/);
  const undated = rss.match(/<item>[\s\S]*?<\/item>/g).find((item) => item.includes("/blogs/old-without-date"));
  assert.ok(undated);
  assert.doesNotMatch(undated, /<pubDate>/);
  assert.match(rss, /<pubDate>Wed, 30 Dec 2026 09:30:00 GMT<\/pubDate>/);
  assert.match(rss, /New & useful \]\]\]\]><!\[CDATA\[> article/);
  assert.match(rss, /url="https:\/\/cdn\.example\/photo\?a=1&amp;b=2"/);
  assert.match(rss, /<category><!\[CDATA\[react\]\]><\/category>/);
  assert.equal(requests.length, 3);
  assert.ok(requests.every(({ status, select }) => status === "eq.published" && !select.includes("content_blocks")));

  // Do not convert a database outage into a successful empty feed.
  failBlogs = true;
  const errors = await Promise.all([fetch(`${origin}/sitemap.xml`), fetch(`${origin}/rss.xml`)]);
  assert.ok(errors.every((response) => response.status >= 500), appOutput);
});
