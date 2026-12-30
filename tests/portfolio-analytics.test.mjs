import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyticsEligible, analyticsLocation, analyticsReferrer,
  createPortfolioAnalytics, publicAnalyticsPath, readAnalyticsPreference,
  resolveMeasurementId, DEFAULT_MEASUREMENT_ID,
} from "../src/lib/portfolio-analytics.ts";

const origin = "https://ishant-devdesign.vercel.app";
const anonymous = { user: null, isAllowedAdmin: false, authEnabled: true };

function fixture(path = "/") {
  const w = { location: new URL(origin + path) };
  const scripts = [];
  const deleted = [];
  const doc = {
    referrer: "https://www.google.com/search?q=sensitive",
    createElement(tag) {
      assert.equal(tag, "script");
      return { dataset: {}, removed: false, remove() { this.removed = true; } };
    },
    head: { appendChild(tag) { scripts.push(tag); } },
    get cookie() { return "_ga=one; _ga_ABC=two; sb-auth-token=keep; preference=keep"; },
    set cookie(value) { deleted.push(value); },
  };
  const tracker = createPortfolioAnalytics(w, doc, DEFAULT_MEASUREMENT_ID);
  const view = (url, preference = "granted", auth = anonymous) => {
    w.location = new URL(url, origin);
    tracker.update(analyticsEligible(auth, publicAnalyticsPath(w.location.pathname, w.location.search))
      ? analyticsLocation(origin, w.location.pathname, w.location.search)
      : null, preference);
  };
  const commands = () => (w.dataLayer ?? []).map(item => Array.from(item));
  const views = () => commands().filter(item => item[0] === "event" && item[1] === "page_view");
  return { w, doc, scripts, deleted, tracker, view, commands, views };
}

test("only verified public paths are eligible; auth, editors, preview, API, unknown paths excluded", () => {
  for (const path of ["/", "/blogs", "/projects", "/blogs/react-data-tables", "/projects/portfolio-v2", "/archive", "/pets", "/certifications"]) {
    assert.ok(publicAnalyticsPath(path), path);
  }
  for (const path of ["/auth", "/auth/callback", "/blogs/new", "/projects/new", "/blogs/edit", "/projects/preview", "/api/docs", "/admin", "/internal", "/unknown", "/blogs/me%40example.com", "//evil.com/"]) {
    assert.equal(publicAnalyticsPath(path), null, path);
  }
  assert.equal(publicAnalyticsPath("/blogs/valid", "?preview=1"), null);
  assert.equal(publicAnalyticsPath("/blogs/valid", "?token=secret"), null);
  assert.equal(analyticsEligible(anonymous, "/"), true);
  assert.equal(analyticsEligible({...anonymous,user:{id:"admin"},isAllowedAdmin:true}, "/"), false);
  assert.equal(analyticsEligible({...anonymous,user:{id:"non-admin"}}, "/"), false);
  assert.equal(analyticsEligible({...anonymous,isAllowedAdmin:true}, "/"), false);
  assert.equal(analyticsEligible({...anonymous,identityResolved:false}, "/"), false);
  assert.equal(analyticsEligible({...anonymous,authEnabled:false}, "/"), false);
});

test("strip query and hash from page location; sanitize referral and measurement config", () => {
  assert.equal(analyticsLocation(origin, "/blogs/react", "?q=private"), origin+"/blogs/react");
  assert.equal(analyticsLocation(origin, "/blogs/react#private"), null);
  assert.equal(analyticsReferrer("https://www.google.com/search?q=personal",origin), "https://www.google.com/");
  assert.equal(analyticsReferrer(origin+"/auth/callback?code=private",origin), "");
  assert.equal(analyticsReferrer(origin+"/blogs/react?email=person%40example.test",origin), origin+"/blogs/react");
  assert.equal(resolveMeasurementId(undefined), "G-3M3JTMZS15");
  assert.equal(resolveMeasurementId("invalid"), "G-3M3JTMZS15");
  assert.equal(resolveMeasurementId("G-OTHER123"), "G-OTHER123");
  assert.equal(readAnalyticsPreference(null), "unset");
  assert.equal(readAnalyticsPreference("evil"), "unset");
});

test("no tag or pageview on unknown/declined preferences and private/admin visits", () => {
  const f = fixture();
  f.view("/", "loading");
  f.view("/", "unset");
  f.view("/", "denied");
  f.view("/auth");
  f.view("/blogs/new");
  f.view("/projects/new");
  f.view("/", "granted", {...anonymous,user:{id:"signed-in"},isAllowedAdmin:true});
  f.view("/", "granted", {...anonymous,identityResolved:false});
  assert.equal(f.scripts.length, 0);
  assert.equal(f.commands().length, 0);
  assert.equal(f.w["ga-disable-"+DEFAULT_MEASUREMENT_ID], true);
});

test("opt-in injects one asynchronous tag; explicit sanitized first view emitted after load", () => {
  const f = fixture();
  f.view("/blogs/react?email=person%40example.test");
  f.view("/blogs/react?email=other%40example.test");
  assert.equal(f.scripts.length,1);
  assert.equal(f.scripts[0].async,true);
  assert.equal(f.scripts[0].referrerPolicy,"no-referrer");
  assert.equal(f.scripts[0].src,"https://www.googletagmanager.com/gtag/js?id=G-3M3JTMZS15");
  assert.equal(f.views().length,0);
  assert.equal(f.commands()[0][2].analytics_storage,"denied");
  f.scripts[0].onload();
  const config=f.commands().find(item=>item[0]==="config");
  assert.equal(config[2].send_page_view,false);
  assert.equal(config[2].allow_google_signals,false);
  assert.equal(config[2].allow_ad_personalization_signals,false);
  assert.equal(f.views()[0][2].page_location,origin+"/blogs/react");
  assert.equal(f.views()[0][2].page_referrer,"https://www.google.com/");
  assert.ok(!JSON.stringify(f.commands()).includes("example.test"));
});

test("route dedup ignores query/hash changes; revisit is counted, private routes paused", () => {
  const f = fixture();
  f.view("/");
  f.scripts[0].onload();
  f.view("/?search=private");
  f.view("/#private");
  f.view("/blogs");
  f.view("/blogs?sort=private");
  f.view("/projects/new");
  assert.equal(f.w["ga-disable-"+DEFAULT_MEASUREMENT_ID],true);
  f.view("/blogs");
  assert.deepEqual(f.views().map(x=>x[2].page_location),[origin+"/",origin+"/blogs",origin+"/blogs"]);
  assert.equal(f.scripts.length,1);
});

test("revocation disables collection and clears only GA cookies; re-opt-in works", () => {
  const f = fixture();
  f.view("/");
  f.scripts[0].onload();
  f.view("/", "denied");
  assert.ok(f.scripts[0].removed);
  assert.equal(f.w["ga-disable-"+DEFAULT_MEASUREMENT_ID],true);
  f.view("/blogs", "denied");
  assert.equal(f.views().length,1);
  assert.ok(f.deleted.some(x=>x.startsWith("_ga=")));
  assert.ok(f.deleted.some(x=>x.startsWith("_ga_ABC=")));
  assert.ok(!f.deleted.some(x=>/sb-auth-token|preference/.test(x)));
  f.view("/blogs", "granted");
  assert.equal(f.views().length,2);
  assert.equal(f.scripts.length,1);
  assert.equal(f.w["ga-disable-"+DEFAULT_MEASUREMENT_ID],false);
});

test("revoke before tag loads discards queued view and cancels pending script", () => {
  const f = fixture();
  f.view("/");
  const lateCallback = f.scripts[0].onload;
  f.view("/", "denied");
  lateCallback();
  assert.equal(f.views().length,0);
  assert.ok(f.scripts[0].removed);
  f.view("/blogs");
  assert.equal(f.scripts.length,2);
  f.scripts[1].onload();
  assert.equal(f.views().length,1);
  assert.equal(f.views()[0][2].page_location,origin+"/blogs");
});
