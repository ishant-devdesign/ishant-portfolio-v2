import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";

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
        import {CookieSettingsTrigger} from "@/components/analytics/cookie-settings-trigger";
        window.__role = "anonymous";
        window.navigate = (path) => { history.pushState({}, "", path); window.dispatchEvent(new Event("test:route")); };
        window.setRole = (role) => { window.__role = role; window.dispatchEvent(new Event("test:role")); };
        createRoot(document.getElementById("root")).render(<><div style={{minHeight:"1100px"}}>Page content</div><footer><CookieSettingsTrigger/></footer><PortfolioAnalytics/></>);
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
  // Render the actual Tailwind classes, not an unstyled DOM fixture, when
  // measuring the consent panel at mobile and desktop viewport widths.
  const source = resolve("src/app/globals.css");
  const css = (await postcss([tailwindcss({ base: process.cwd() })])
    .process(await readFile(source, "utf8"), { from: source })).css;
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
      } else if (url === origin + "/fixture.css") {
        await route.fulfill({ status: 200, contentType: "text/css", body: css });
      } else if (url.startsWith(origin + "/")) {
        await route.fulfill({ status: 200, contentType: "text/html", body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>' });
      } else await route.abort();
    });
    const views = () => page.evaluate(() => (window.dataLayer || []).map(x => Array.from(x)).filter(x => x[0] === "event" && x[1] === "page_view"));
    const viewCount = n => page.waitForFunction(n => (window.dataLayer || []).map(x => Array.from(x)).filter(x => x[0] === "event" && x[1] === "page_view").length === n, n);

    await page.goto(origin + "/");
    const panel = page.getByRole("region", { name: "Cookie preferences" });
    await panel.waitFor();
    const checkPanelLayout = async () => {
      const vw = page.viewportSize().width, vh = page.viewportSize().height;
      const box = await panel.boundingBox();
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= vw + 1 && box.y + box.height <= vh + 1, JSON.stringify({ vw, vh, box }));
      assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "No horizontal clipping");
      assert.equal(await panel.evaluate(el => getComputedStyle(el.parentElement).position), "fixed");
    };
    for (const [width, height] of [[360,800],[390,844],[1440,900]]) {
      await page.setViewportSize({width,height});
      await checkPanelLayout();
      assert.ok(await panel.getByText("Necessary", { exact: true }).isVisible());
      assert.ok(await panel.getByText("Always active", { exact: true }).isVisible());
      assert.ok(await panel.getByText("Optional analytics", { exact: true }).isVisible());
      const accept = panel.getByRole("button", { name: "Accept all" });
      const reject = panel.getByRole("button", { name: "Reject optional" });
      const a = await accept.boundingBox(), r = await reject.boundingBox();
      assert.ok(a && r && a.height >= 44 && r.height >= 44, "Both choices have touch-sized targets");
      assert.equal(await accept.getAttribute("class"), await reject.getAttribute("class"), "No unequal consent choice emphasis");
      await panel.getByRole("button",{name:"Manage preferences"}).click();
      await panel.getByRole("switch",{name:"Optional analytics"}).waitFor();
      await checkPanelLayout();
      const essential = panel.getByRole("switch",{name:"Necessary",exact:true});
      assert.equal(await essential.isChecked(),true);
      assert.equal(await essential.isDisabled(),true);
      const optional = panel.getByRole("switch",{name:"Optional analytics"});
      assert.equal(await optional.isChecked(),false);
      const trackBounds = async (control) => control.evaluate(input => {
        const track = input.nextElementSibling;
        const a = track.getBoundingClientRect(), b = track.firstElementChild.getBoundingClientRect();
        return {x:a.x, right:a.right, width:a.width, height:a.height, centerError:Math.abs(a.y+a.height/2-b.y-b.height/2)};
      });
      const assertSwitchAlignment = async () => {
        const a = await trackBounds(essential), b = await trackBounds(optional);
        assert.ok(Math.abs(a.right-b.right)<=0.5 && Math.abs(a.x-b.x)<=0.5, "Switch tracks share both horizontal edges");
        assert.equal(a.width,b.width);
        assert.equal(a.height,b.height);
        assert.ok(a.centerError<=0.5 && b.centerError<=0.5, "Both thumbs are vertically centered");
      };
      await assertSwitchAlignment();
      await optional.press("Space");
      assert.equal(await optional.isChecked(),true);
      await assertSwitchAlignment();
      await optional.press("Space");
      assert.equal(await optional.isChecked(),false);
      if (process.env.COOKIE_SCREENSHOT_DIR) {
        await panel.screenshot({path:resolve(process.env.COOKIE_SCREENSHOT_DIR, `cookie-after-${width}.png`)});
      }
      await panel.getByRole("button",{name:"Back to choices"}).click();
    }
    assert.equal(requests.length, 0);
    assert.equal(await page.locator("script[data-portfolio-analytics]").count(), 0);
    await panel.getByRole("button",{name:"Manage preferences"}).click();
    await panel.getByRole("switch",{name:"Optional analytics"}).press("Space");
    assert.equal(await panel.getByRole("switch",{name:"Optional analytics"}).isChecked(),true);
    assert.equal(requests.length,0,"Editing a draft choice must not load analytics");
    assert.equal(await page.evaluate(()=>localStorage.getItem("portfolio.analytics-consent.v1")),null);
    await panel.getByRole("button",{name:"Back to choices"}).click();
    await panel.getByRole("button",{name:"Reject optional"}).click();
    const settings=page.getByRole("button",{name:"Cookie settings"});
    await settings.waitFor();
    assert.equal(await settings.locator("xpath=ancestor::footer").count(),1,"cookie settings are in footer");
    assert.equal(await settings.evaluate(el=>getComputedStyle(el).position),"static");
    assert.equal(requests.length, 0);
    assert.equal(await page.evaluate(() => localStorage.getItem("portfolio.analytics-consent.v1")), "denied");

    await settings.click();
    await panel.getByRole("switch",{name:"Optional analytics"}).press("Space");
    assert.equal(requests.length,0);
    assert.equal(await page.evaluate(()=>localStorage.getItem("portfolio.analytics-consent.v1")),"denied");
    await panel.getByRole("button",{name:"Save preferences"}).click();
    await viewCount(1);
    assert.equal(await settings.evaluate(el=>document.activeElement===el),true,"focus returns to footer trigger");
    assert.equal(requests.length, 1);
    assert.equal((await views())[0][2].page_location, origin + "/");
    await page.evaluate(() => window.navigate("/blogs?email=person%40example.test"));
    await viewCount(2);
    assert.equal((await views())[1][2].page_location, origin + "/blogs");
    await page.evaluate(() => window.navigate("/blogs?filter=another#private"));
    await settings.waitFor();
    assert.equal((await views()).length, 2);
    const vital = await page.evaluate(() => window.beforeSpeedSend({type:"vital",url:location.href}));
    assert.deepEqual(vital, {type:"vital",url:origin+"/blogs",route:"/blogs"});

    await settings.click();
    assert.equal(await panel.getByRole("switch",{name:"Optional analytics"}).isChecked(),true);
    await panel.getByRole("switch",{name:"Optional analytics"}).press("Space");
    await panel.getByRole("button",{name:"Save preferences"}).click();
    await page.waitForFunction(() => window["ga-disable-G-3M3JTMZS15"] === true);
    assert.equal(await page.locator("script[data-portfolio-analytics]").count(), 0);
    assert.equal(await page.evaluate(() => window.beforeSpeedSend({type:"vital",url:location.href})), null);
    await page.evaluate(() => window.navigate("/projects"));
    assert.equal((await views()).length, 2);
    await settings.click();
    await panel.getByRole("switch",{name:"Optional analytics"}).press("Space");
    await panel.getByRole("button",{name:"Save preferences"}).click();
    await viewCount(3);
    await page.evaluate(() => window.navigate("/auth?code=private"));
    await page.waitForFunction(() => window["ga-disable-G-3M3JTMZS15"] === true);
    assert.equal(await settings.count(), 0);
    await page.evaluate(() => { window.setRole("admin"); window.navigate("/"); });
    await page.waitForFunction(() => window["ga-disable-G-3M3JTMZS15"] === true);
    assert.equal((await views()).length, 3);
    assert.equal(requests.length, 1);
    assert.ok(!JSON.stringify(await views()).includes("private"));
    assert.ok(!JSON.stringify(await views()).includes("example.test"));
    assert.equal(await panel.count(),0);
    // A fresh, unconfigured preference is also handled by the explicit
    // Accept all action. This is a mocked transport, not live telemetry.
    await page.evaluate(()=>localStorage.clear());
    await page.reload();
    await panel.getByRole("button",{name:"Accept all"}).click();
    await viewCount(1);
    assert.equal(requests.length,2);
    assert.equal(await page.evaluate(()=>localStorage.getItem("portfolio.analytics-consent.v1")),"granted");
  } finally { await browser.close(); }
});
