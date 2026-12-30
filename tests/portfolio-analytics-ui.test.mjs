import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright-core";

const origin = "https://portfolio.test";
const tagHost = "https://www.googletagmanager.com/";

test("browser preference UI: decline, opt in, navigate, revoke and exclude admin", async () => {
  // Bundles the actual site component, with only the router/auth hooks and
  // Vercel telemetry transport replaced by deterministic local test adapters.
  const bundle = await build({
    stdin: {
      contents: `
        import React from "react";
        import { createRoot } from "react-dom/client";
        import { PortfolioAnalytics } from "@/components/analytics/portfolio-analytics";
        window.__role = "anonymous";
        window.navigate = (path) => { history.pushState({}, "", path); window.dispatchEvent(new Event("test:route")); };
        window.setRole = (role) => { window.__role = role; window.dispatchEvent(new Event("test:role")); };
        createRoot(document.getElementById("root")).render(<PortfolioAnalytics />);
      `,
      resolveDir: process.cwd(),
      loader: "tsx",
    },
    bundle: true,
    write: false,
    format: "iife",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID": "undefined" },
    plugins: [{
      name: "local-analytics-test-adapters",
      setup(plugin) {
        const adapters = {
          "next/navigation": `
            import { useSyncExternalStore } from "react";
            function subscribe(callback) { addEventListener("test:route", callback); return () => removeEventListener("test:route", callback); }
            export function usePathname() { return useSyncExternalStore(subscribe, () => location.pathname); }
            export function useSearchParams() { const s = useSyncExternalStore(subscribe, () => location.search); return new URLSearchParams(s); }
          `,
          "@/components/admin/admin-session-provider": `
            import { useSyncExternalStore } from "react";
            function subscribe(callback) { addEventListener("test:role", callback); return () => removeEventListener("test:role", callback); }
            export function useAdminSession() {
              let role = useSyncExternalStore(subscribe, () => window.__role);
              return { user: role === "admin" ? { id: "admin" } : null, isAllowedAdmin: role === "admin", authEnabled: true, viewMode: "public" };
            }
          `,
          "@vercel/speed-insights/next": `
            import { useEffect } from "react";
            export function SpeedInsights({ beforeSend }) {
              useEffect(() => { window.si = (op, fn) => { if (op === "beforeSend") window.beforeSpeedSend = fn; };
                window.beforeSpeedSend = beforeSend;
              }, [beforeSend]);
              return null;
            }
          `,
        };
        plugin.onResolve({ filter: /^(next\/navigation|@\/components\/admin\/admin-session-provider|@vercel\/speed-insights\/next)$/ }, args => ({
          path: args.path, namespace: "analytics-test-adapters",
        }));
        plugin.onLoad({ filter: /.*/, namespace: "analytics-test-adapters" }, args => ({
          contents: adapters[args.path], loader: "tsx", resolveDir: process.cwd(),
        }));
      },
    }],
  });
  const browser = await chromium.launch({
    executablePath: process.env.CODE_LAB_CHROMIUM || undefined,
    headless: true,
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage();
    const requests = [];
    await page.route("**/*", async route => {
      const url = route.request().url();
      if (url.startsWith(tagHost)) {
        requests.push(url);
        await route.fulfill({ status: 200, contentType: "application/javascript", body: "window.tagLoaded = true;" });
      } else if (url === origin + "/fixture.js") {
        await route.fulfill({ status: 200, contentType: "application/javascript", body: bundle.outputFiles[0].text });
      } else if (url.startsWith(origin + "/")) {
        await route.fulfill({ status: 200, contentType: "text/html", body: '<!doctype html><html><head></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>' });
      } else await route.abort();
    });
    const views = () => page.evaluate(() => (window.dataLayer || []).map(x => Array.from(x)).filter(x => x[0] === "event" && x[1] === "page_view"));
    const viewCount = n => page.waitForFunction(n => (window.dataLayer || []).map(x => Array.from(x)).filter(x => x[0] === "event" && x[1] === "page_view").length === n, n);

    await page.goto(origin + "/");
    await page.getByRole("button", { name: "Decline analytics" }).waitFor();
    assert.equal(requests.length, 0);
    assert.equal(await page.locator("script[data-portfolio-analytics]").count(), 0);
    await page.getByRole("button", { name: "Decline analytics" }).click();
    await page.getByRole("button", { name: "Privacy settings" }).waitFor();
    assert.equal(requests.length, 0);
    assert.equal(await page.evaluate(() => localStorage.getItem("portfolio.analytics-consent.v1")), "denied");

    await page.getByRole("button", { name: "Privacy settings" }).click();
    await page.getByRole("button", { name: "Allow analytics" }).click();
    await viewCount(1);
    assert.equal(requests.length, 1);
    assert.equal((await views())[0][2].page_location, origin + "/");
    await page.evaluate(() => window.navigate("/blogs?email=person%40example.test"));
    await viewCount(2);
    assert.equal((await views())[1][2].page_location, origin + "/blogs");
    await page.evaluate(() => window.navigate("/blogs?filter=another#private"));
    // Wait for the router's observable pathname/search state to settle.
    await page.getByRole("button", { name: "Privacy settings" }).waitFor();
    assert.equal((await views()).length, 2);
    const vital = await page.evaluate(() => window.beforeSpeedSend({type:"vital",url:location.href}));
    assert.deepEqual(vital, {type:"vital",url:origin+"/blogs",route:"/blogs"});

    await page.getByRole("button", { name: "Privacy settings" }).click();
    await page.getByRole("button", { name: "Decline analytics" }).click();
    await page.waitForFunction(() => window["ga-disable-G-3M3JTMZS15"] === true);
    assert.equal(await page.locator("script[data-portfolio-analytics]").count(), 0);
    assert.equal(await page.evaluate(() => window.beforeSpeedSend({type:"vital",url:location.href})), null);
    await page.evaluate(() => window.navigate("/projects"));
    assert.equal((await views()).length, 2);
    await page.getByRole("button", { name: "Privacy settings" }).click();
    await page.getByRole("button", { name: "Allow analytics" }).click();
    await viewCount(3);
    await page.evaluate(() => window.navigate("/auth?code=private"));
    await page.waitForFunction(() => window["ga-disable-G-3M3JTMZS15"] === true);
    assert.equal(await page.getByRole("button", { name: "Privacy settings" }).count(), 0);
    await page.evaluate(() => { window.setRole("admin"); window.navigate("/"); });
    await page.waitForFunction(() => window["ga-disable-G-3M3JTMZS15"] === true);
    assert.equal((await views()).length, 3);
    assert.equal(requests.length, 1);
    assert.ok(!JSON.stringify(await views()).includes("private"));
    assert.ok(!JSON.stringify(await views()).includes("example.test"));
  } finally { await browser.close(); }
});
