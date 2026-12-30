import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";
import { archiveThumbnail, archiveDownloadUrl, isArchiveVideo } from "../src/lib/archive-media.ts";

const origin = "https://archive-fixture.example";
const archive = origin + "/storage/v1/object/public/archive-media/";
const pageUrl = "http://archive-preview.local/archive";
let browser, css, script, original, thumbnail, portrait;

test("only configured query-free archive PNG/JPEG sources produce bounded thumbnail URLs", () => {
  const source = archive + "picture.png";
  const props = archiveThumbnail(source, origin);
  assert.ok(props);
  assert.match(props.src, /^\/_next\/image\?/);
  assert.equal(new URL(props.src, pageUrl).searchParams.get("url"), source);
  assert.deepEqual(props.srcSet.split(", ").map((candidate) => Number(candidate.split(" ").pop().slice(0, -1))), [384, 640, 828, 1080, 1200]);
  assert.match(props.sizes, /1280px/);
  for (const unsafe of [
    archive + "picture.png?token=abc",
    archive + "picture.png#fragment",
    archive + "animated.gif",
    archive + "animated.webp",
    archive + "animated.apng",
    archive + "video.mp4",
    origin + "/storage/v1/object/public/pet-media/picture.png",
    "https://untrusted.example/storage/v1/object/public/archive-media/picture.png",
    "http://archive-fixture.example/storage/v1/object/public/archive-media/picture.png",
  ]) assert.equal(archiveThumbnail(unsafe, origin), null);
  assert.equal(archiveDownloadUrl(source, origin), source + "?download");
  assert.equal(archiveDownloadUrl(archive + "movie.mp4", origin), archive + "movie.mp4?download");
  assert.equal(archiveDownloadUrl("https://other.example/asset.png", origin), null);
  assert.equal(isArchiveVideo({ type: "video", url: archive + "stream" }), true);
  assert.equal(isArchiveVideo({ type: "image", url: archive + "animation.gif" }), false);
});

before(async () => {
  const compiled = await build({
    entryPoints: ["tests/fixtures/archive-media-page.tsx"], bundle: true, platform: "browser",
    format: "iife", jsx: "automatic", write: false,
    define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_SUPABASE_URL": JSON.stringify(origin) },
  });
  script = Buffer.from(compiled.outputFiles[0].contents);
  // Use the actual site CSS and Tailwind configuration, not layout stubs.
  css = (await postcss([tailwindcss()]).process(await readFile("src/app/globals.css", "utf8"), { from: "src/app/globals.css" })).css;
  original = await sharp({
    create: { width: 3840, height: 2160, channels: 3, background: "#386cb3" },
  }).png().toBuffer();
  thumbnail = await sharp(original).resize(640).webp().toBuffer();
  portrait = await sharp({
    create: { width: 480, height: 640, channels: 3, background: "#ee8154" },
  }).webp().toBuffer();
  browser = await chromium.launch({ executablePath: process.env.CODE_LAB_CHROMIUM || undefined, headless: true, args: ["--no-sandbox"] });
});

after(async () => { await browser?.close(); });

async function fixture(viewport, deviceScaleFactor = 1, options = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor });
  const page = await context.newPage();
  const requests = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "archive-preview.local" && url.pathname === "/archive") {
      return route.fulfill({ contentType: "text/html", body: '<!doctype html><html class="dark"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{background:#080808;color:white;font-family:system-ui,sans-serif}' + css + '</style><div id="root"></div><script src="/fixture.js"></script>' });
    }
    if (url.pathname === "/fixture.js") return route.fulfill({ contentType: "text/javascript", body: script });
    if (url.pathname === "/_next/image") {
      const source = url.searchParams.get("url");
      requests.push({ kind: "thumbnail", source, width: Number(url.searchParams.get("w")) });
      if (options.failFirst && source.endsWith("/art-0.png")) return route.fulfill({ status: 502, body: "unavailable" });
      return route.fulfill({ contentType: "image/webp", body: source.endsWith("/art-1.png") ? portrait : thumbnail });
    }
    if (url.origin === origin) {
      requests.push({ kind: "original", source: url.href });
      if (url.pathname.endsWith(".gif")) {
        const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
        return route.fulfill({ contentType: "image/gif", body: gif });
      }
      if (url.pathname.endsWith(".mp4")) return route.fulfill({ status: 206, headers: { "content-type": "video/mp4", "content-range": "bytes 0-7/8", "accept-ranges": "bytes" }, body: Buffer.from([0,0,0,8,102,116,121,112]) });
      return route.fulfill({ contentType: "image/png", body: original });
    }
    return route.abort();
  });
  await page.goto(pageUrl + (options.admin ? "?admin" : ""));
  return { page, context, requests };
}

for (const { name, viewport, dpr, columns } of [
  { name: "mobile", viewport: { width: 390, height: 844 }, dpr: 2, columns: 1 },
  { name: "desktop", viewport: { width: 1440, height: 900 }, dpr: 1, columns: 3 },
]) {
  test(`${name}: responsive thumbnails, stable masonry and deferred originals/video`, async () => {
    const { page, context, requests } = await fixture(viewport, dpr);
    try {
      const first = page.getByAltText("Artwork 1", { exact: true });
      await first.waitFor();
      await page.waitForFunction(() => {
        const image = document.querySelector('img[alt="Artwork 1"]');
        return image?.complete && image.naturalWidth > 0;
      });
      await page.waitForTimeout(500);
      assert.equal(await first.getAttribute("loading"), "eager");
      assert.equal(await first.getAttribute("fetchpriority"), "high");
      assert.equal(await page.getByAltText("Artwork 2", { exact: true }).getAttribute("loading"), "lazy");
      assert.ok(requests.some((r) => r.kind === "thumbnail" && r.source.endsWith("/art-0.png")));
      const requestedThumbnails = new Set(requests.filter((r) => r.kind === "thumbnail").map((r) => r.source));
      console.info(`${name}: ${requestedThumbnails.size}/75 thumbnail sources requested initially`);
      assert.ok(requestedThumbnails.size < 22, "only nearby thumbnails are requested initially");
      const selected = new URL(await first.evaluate((image) => image.currentSrc), pageUrl);
      assert.ok([384, 640, 828, 1080, 1200].includes(Number(selected.searchParams.get("w"))));
      console.info(`${name}: selected thumbnail width ${selected.searchParams.get("w")}`);
      assert.equal(requests.filter((r) => r.kind === "original").length, 0, "no full originals or video requested at initial load");
      assert.equal(await page.locator("video").getAttribute("src"), null);
      const grid = page.locator("div").filter({ has: page.locator('[data-masonry-id="art-0"]') }).filter({ has: page.locator('[data-masonry-id="art-2"]') });
      // Identify the real OrderedMasonry grid, and verify responsive columns.
      const tracks = await grid.evaluateAll((nodes) => nodes.find((node) => node.style.display === "grid")?.style.gridTemplateColumns);
      assert.match(tracks, new RegExp(`repeat\\(${columns}, minmax\\(0(?:px)?, 1fr\\)\\)`));
      const ratio = await first.evaluate((image) => {
        const rect = image.getBoundingClientRect();
        return { measured: rect.width / rect.height, natural: image.naturalWidth / image.naturalHeight };
      });
      assert.ok(Math.abs(ratio.measured - ratio.natural) < 0.04, "loaded artwork keeps intrinsic ratio");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "no horizontal overflow");

      if (process.env.ARCHIVE_TEST_SCREENSHOTS) {
        await page.screenshot({ path: `${process.env.ARCHIVE_TEST_SCREENSHOTS}/archive-${name}.png` });
      }

      // Opening and zooming uses the untouched 3840px original, not a thumbnail.
      await first.click();
      await page.waitForFunction(() => [...document.images].some((image) => image.src.endsWith("/art-0.png") && image.naturalWidth === 3840));
      assert.equal(await page.getByRole("link", { name: "Download original" }).getAttribute("href"), archive + "art-0.png?download");
      // The existing lightbox reveals its zoom controls after double click.
      await page.locator(`img[src="${archive}art-0.png"]`).dblclick();
      await page.getByRole("button", { name: "Zoom in" }).click({ timeout: 5000 });
      await page.getByRole("button", { name: "Close", exact: true }).click();
      assert.ok(requests.some((r) => r.kind === "original" && r.source === archive + "art-0.png"));

      // Animation remains original; video receives its source only near view.
      const gif = page.getByAltText("Animated original");
      assert.equal(await gif.getAttribute("src"), null);
      await gif.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector('img[alt="Animated original"]')?.getAttribute("src")?.endsWith("/animation.gif"));
      assert.equal(await gif.getAttribute("src"), archive + "animation.gif");
      assert.equal(await gif.getAttribute("srcset"), null);
      if (!requests.some((r) => r.kind === "original" && r.source.endsWith("/motion.mp4"))) {
        await Promise.all([
          page.waitForRequest((request) => request.url().endsWith("/motion.mp4")),
          page.locator("video").scrollIntoViewIfNeeded(),
        ]);
      }
      await page.waitForFunction(() => document.querySelector("video")?.getAttribute("src")?.endsWith("/motion.mp4"));
      assert.ok(requests.some((r) => r.kind === "original" && r.source.endsWith("/motion.mp4")));
    } finally { await context.close(); }
  });
}

test("a failed thumbnail falls back to its original, while editor controls retain original media", async () => {
  const failed = await fixture({ width: 390, height: 844 }, 2, { failFirst: true });
  try {
    await failed.page.waitForFunction(() => {
      const image = document.querySelector('img[alt="Artwork 1"]');
      return image?.src.endsWith("/art-0.png") && image.naturalWidth === 3840;
    });
    assert.ok(failed.requests.some((r) => r.kind === "thumbnail" && r.source.endsWith("/art-0.png")));
    assert.ok(failed.requests.some((r) => r.kind === "original" && r.source.endsWith("/art-0.png")));
  } finally { await failed.context.close(); }

  const admin = await fixture({ width: 1440, height: 900 }, 1, { admin: true });
  try {
    const first = admin.page.getByAltText("Artwork 1", { exact: true });
    await first.waitFor();
    assert.equal(await first.getAttribute("src"), archive + "art-0.png");
    assert.equal(await first.getAttribute("srcset"), null);
    assert.equal(await admin.page.locator('button[aria-label="Drag to reorder"]').count(), 4);
    assert.equal(await admin.page.locator('button[aria-label="Preview item"]').count(), 4);
    assert.equal(await admin.page.locator('button[aria-label="Remove item"]').count(), 4);
  } finally { await admin.context.close(); }
});
