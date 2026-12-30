import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const slug = "error-boundaries-are-recovery-boundaries";
const next = "discriminated-unions-turn-api-contracts-into-honest-interfaces";
const asyncSlug = "a-request-is-not-a-screen-designing-resilient-async-ui";
const testing = "frontend-testing-verify-browser-behavior";
const optimistic = "optimistic-ui-in-react-updates-and-rollback";
const mock = (slug, status = "published", tags = ["react"], title = slug) =>
  ({ slug, status, tags, title, excerpt: "Article summary: practical frontend engineering." });
const allSlugs = [
  slug, next, "stop-storing-what-you-can-derive-better-react-state", asyncSlug,
  "resilient-css-layouts-design-for-content-not-screenshots",
  "nextjs-server-and-client-components-draw-better-boundaries",
  "form-validation-that-helps-people-finish",
  "keyboard-first-dialogs-focus-management-without-a-fragile-modal-trap",
  testing, "react-data-tables-filter-sort-and-paginate",
  "design-tokens-that-make-accessible-themes-easier-to-maintain",
  "react-render-performance-measure-before-you-memoize",
  "meaningful-ui-motion-design-for-clarity-and-reduced-motion",
  "css-container-queries-build-components-that-respond-to-their-own-space",
  optimistic, "i-analyzed-50-modern-portfolios-heres-what-actually-converts",
  "building-accessible-uis-that-dont-suck-a-practical-guide",
];

async function resolver() {
  const result = await build({
    stdin: { contents: 'export {selectRelatedBlogs} from "@/lib/blog-related-reading";', resolveDir: process.cwd(), loader: "ts" },
    bundle: true, write: false, format: "esm", platform: "node",
  });
  return (await import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].text).toString("base64"))).selectRelatedBlogs;
}

test("curated relationships cover every audited article; invalid/draft/current/next/duplicate targets never leak", async () => {
  const select = await resolver();
  const all = allSlugs.map(s => mock(s));
  const inbound = new Map(allSlugs.map(s => [s, 0]));
  for (const [index, current] of all.entries()) {
    const nextSlug = all[index + 1]?.slug;
    const recommended = select(current, all, nextSlug);
    assert.equal(recommended.length, 3);
    assert.equal(new Set(recommended.map(r => r.slug)).size, 3);
    for (const r of recommended) {
      assert.ok(r.reason.length > 0);
      assert.notEqual(r.slug, current.slug);
      assert.notEqual(r.slug, nextSlug);
      assert.ok(inbound.has(r.slug));
      inbound.set(r.slug, inbound.get(r.slug) + 1);
    }
  }
  assert.ok([...inbound.values()].every(n => n > 0), "Every source article receives a topical incoming link");

  const current = mock(slug);
  const rows = [current, mock(asyncSlug), mock(testing, "draft"), mock(optimistic),
    mock(optimistic), mock("../../../auth"), mock("missing-title", "published", ["react"], ""),
    mock("fallback-react", "published", [" React "]), mock("unrelated", "published", ["unrelated"])];
  const rec = select(current, rows, asyncSlug);
  assert.deepEqual(rec.map(r => r.slug), [optimistic, "fallback-react"]);
  assert.deepEqual(select(mock(slug, "draft"), rows), []);
  assert.deepEqual(select(mock("future", "published", ["nothing"]), rows), []);
  assert.deepEqual(select(mock("constructor", "published", ["react"]), [mock("approved")]).map(r=>r.slug), ["approved"]);
  const future = mock("future", "published", ["state-management", "React"]);
  assert.deepEqual(select(future, [mock("z-relevant", "published", ["REACT"]), mock("a-specific", "published", ["react", "State Management"]), mock("draft", "draft"), future]).map(r=>r.slug), ["a-specific","z-relevant"]);
});

function listen(server) {
  server.listen(0, "127.0.0.1");
  return once(server, "listening").then(() => server.address().port);
}

function run(command, args, env) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, { env, stdio: ["ignore","pipe","pipe"] });
    let output = "";
    proc.stdout.on("data", chunk => { output += chunk; });
    proc.stderr.on("data", chunk => { output += chunk; });
    proc.once("error", reject);
    proc.once("exit", code => code === 0 ? resolve(output) : reject(new Error(output)));
  });
}

test("production article SSR includes honest attribution, related anchors, protected robots rules and readable no-JS content without changing JS reveals", { timeout: 480_000 }, async t => {
  const date = "2026-12-30T12:00:00.000Z";
  const bodyText = "This real article paragraph explains how a component handles a rendering failure and gives the reader a clear recovery path.";
  const entry = (slug, status = "published", tags = ["react"]) => ({
    slug, title: slug === "error-boundaries-are-recovery-boundaries" ? "Error Boundaries Are Recovery Boundaries" : slug.replaceAll("-", " "),
    excerpt: "Practical frontend engineering guidance for people who build interfaces.",
    status, featured: false, created_at: date, published_at: date, updated_at: date,
    cover_image_url: "/og-image.png", reading_time_minutes: 5, blog_tags: tags.map(slug=>({tags:{slug}})),
    content_blocks: [{id:"heading",type:"heading",data:{text:"Reliable recovery",level:2}},{id:"body",type:"paragraph",data:{text:bodyText}}],
  });
  const blogs = [entry(slug), entry(next), entry(asyncSlug), entry(testing,"draft"), entry(optimistic), entry("future-react"), entry("irrelevant","published",["photography"])];
  const database = createServer((req, res) => {
    const url = new URL(req.url, "http://fixture.invalid");
    const table = url.pathname.split("/").pop();
    res.setHeader("Content-Type", "application/json");
    if (url.pathname === "/auth/v1/user") {
      res.writeHead(401); res.end(JSON.stringify({ message: "No user" })); return;
    }
    if (req.method !== "GET") { res.writeHead(405); res.end("[]"); return; }
    if (table === "archive_blocks") { res.end(JSON.stringify([{id:"misc",title:"Miscellaneous",sort_order:0}])); return; }
    if (table !== "blogs") { res.end("[]"); return; }
    const filterSlug = url.searchParams.get("slug");
    // Deliberately send a draft even on the published list to exercise the
    // application's defense-in-depth filter. No writes to a real DB.
    res.end(JSON.stringify(filterSlug ? blogs.filter(row=>`eq.${row.slug}`===filterSlug) : blogs));
  });
  const dbPort = await listen(database);
  t.after(() => new Promise(resolve=>database.close(resolve)));
  const env = {
    ...process.env, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${dbPort}`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture-anon-key", SUPABASE_SERVICE_ROLE_KEY: "fixture-service-key",
    NEXT_PUBLIC_SITE_URL: "https://portfolio.example", NEXT_TELEMETRY_DISABLED: "1",
  };
  const buildOutput = await run("npm", ["run","build"], env);
  const reservation=createServer();
  const appPort=await listen(reservation);
  await new Promise(resolve=>reservation.close(resolve));
  const app=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(appPort)],{env,stdio:["ignore","pipe","pipe"]});
  let appOutput="";app.stdout.on("data",c=>appOutput+=c);app.stderr.on("data",c=>appOutput+=c);
  t.after(async()=>{if(app.exitCode===null&&app.signalCode===null){app.kill();await once(app,"exit");}});
  const origin=`http://127.0.0.1:${appPort}`;
  let ready=false;
  for (let i=0;i<100;i++){ try {await fetch(origin+"/robots.txt");ready=true;break;}catch{await delay(100);} }
  assert.ok(ready, appOutput+buildOutput);
  const robots=await (await fetch(origin+"/robots.txt")).text();
  const groups=robots.split(/\n\s*\n/).filter(x=>x.includes("User-Agent:"));
  assert.equal(groups.length,2);
  for (const group of groups) {
    assert.match(group,/Disallow: \/api\/admin\//);
    assert.match(group,/Disallow: \/auth\/callback/);
    assert.match(group,/Disallow: \/auth\/sign-out/);
    assert.doesNotMatch(group,/Disallow: \/(?:api\/docs|blogs\/new|projects\/new)(?:\s|$)/);
    assert.match(group,/Allow: \//);
  }
  assert.match(robots,/User-Agent: OAI-SearchBot/);
  assert.match(robots,/User-Agent: GPTBot/);
  const response=await fetch(origin+"/blogs/"+slug);
  assert.equal(response.status,200,appOutput);
  const source=await response.text();
  assert.match(source,/Published by/i);
  assert.match(source,/Related reading/);
  const ld=[...source.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map(m=>JSON.parse(m[1]));
  const article=ld.find(a=>a["@type"]==="BlogPosting");
  const person=ld.find(a=>a["@type"]==="Person");
  assert.deepEqual(article.author,{"@type":"Person","@id":person["@id"],name:"Ishant Kumar",url:"https://portfolio.example"});
  assert.deepEqual(article.publisher,{"@id":person["@id"]});
  assert.equal(article.datePublished,date);
  assert.match(source,/<time dateTime="2026-12-30">|<time datetime="2026-12-30"/i);
  const browser=await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM||undefined,headless:true,args:["--no-sandbox"]});
  const screenshot=process.env.BLOG_RELATED_SCREENSHOTS;
  if(screenshot)await mkdir(screenshot,{recursive:true});
  try{
    const nojs=await browser.newContext({javaScriptEnabled:false,viewport:{width:1440,height:900}});
    const page=await nojs.newPage();
    await page.goto(origin+"/blogs/"+slug);
    const body=page.getByText(bodyText,{exact:true});
    await body.waitFor({state:"visible"});
    const reveal=body.locator("xpath=ancestor::*[@data-reveal-in-view][1]");
    assert.equal(await reveal.evaluate(el=>getComputedStyle(el).opacity),"1","SSR article body stays readable without JS");
    assert.equal(await reveal.evaluate(el=>getComputedStyle(el).filter),"none");
    const related=page.getByRole("region",{name:"Related reading"});
    assert.deepEqual(await related.getByRole("link").evaluateAll(a=>a.map(e=>e.getAttribute("href"))),["/blogs/"+asyncSlug,"/blogs/"+optimistic,"/blogs/future-react"]);
    assert.equal(await related.locator("a[href='/blogs/"+next+"']").count(),0);
    assert.equal(await related.locator("a[href='/blogs/"+testing+"']").count(),0);
    assert.ok(await page.getByRole("link",{name:"Ishant Kumar",exact:true}).count()>=1);
    // Existing chronological Next remains separate and below the new links.
    const nextCard=page.locator("a[href='/blogs/"+next+"']").last();
    assert.ok((await nextCard.boundingBox()).y>(await related.boundingBox()).y);
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:900});
      assert.ok(await related.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"No related section overflow");
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"No page overflow");
      if(screenshot) await related.screenshot({path:resolve(screenshot,`related-reading-${width}.png`)});
    }
    await nojs.close();

    // With JS enabled the noscript style does not participate and the
    // existing reveal still animates normally.
    const js=await browser.newContext({viewport:{width:1440,height:900}});
    const jsPage=await js.newPage();
    await jsPage.goto(origin+"/blogs/"+slug);
    const jsBody=jsPage.getByText(bodyText,{exact:true});
    const jsReveal=jsBody.locator("xpath=ancestor::*[@data-reveal-in-view][1]");
    await jsReveal.waitFor({state:"attached"});
    assert.equal(await jsReveal.evaluate(el=>getComputedStyle(el).opacity),"0","Normal offscreen reveal behavior remains");
    await jsBody.scrollIntoViewIfNeeded();
    await jsPage.waitForFunction(text=>[...document.querySelectorAll("[data-reveal-in-view]")].some(el=>el.textContent===text&&getComputedStyle(el).opacity==="1"),bodyText,{timeout:15000});
    await js.close();
  }finally{await browser.close();}
});
