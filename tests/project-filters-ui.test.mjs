import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";

const origin = "https://portfolio-projects.test";
let browser, js, css;

before(async () => {
  // Real archive pages, shared controls, reveal animations and site CSS.
  // Only auth/router adapters; fixtures never fetch or mutate production data.
  const bundle = await build({
    stdin: { contents: `
      import { createRoot } from "react-dom/client";
      import { ProjectsArchivePage } from "@/components/projects/projects-archive-page";
      import { BlogsArchivePage } from "@/components/blogs/blogs-archive-page";
      const tags = ["frontend","design-systems","cybersecurity","ui-ux","product-design","case-study","co-founder"];
      const base = {slug:"ctrlsec-building-the-frontend-of-an-ai-powered-cybersecurity-platform",title:"CtrlSec — Building the Frontend of an AI-Powered Cybersecurity Platform",summary:"Frontend case study.",sector:"Cybersecurity",yearLabel:"2025",role:"Frontend Developer",stack:["React"],tags,featured:true,status:"published",heroImage:"",publishedLabel:"2025",publishedAt:"2025",publishedAtIso:"2025-01-01",contentBlocks:[]};
      const future = {...base,slug:"future",title:"Future Engineering Project",featured:false,tags:["react","AI","api","custom-unmapped","accessibility"]};
      const draft = {...base,slug:"private-draft",title:"Private Draft",featured:false,status:"draft",tags:["private-draft-tag"]};
      const untagged = {...base,slug:"untagged",title:"Untagged Project",featured:false,tags:[]};
      const blog = {slug:"sample-blog",title:"Accessibility article",excerpt:"Details",publishedAt:"2026",publishedAtIso:"2026-01-01",publishedLabel:"2026",readingTime:"5 min",tags:["wcag","a11y"],featured:true,status:"published",heroImage:"",sections:[],contentBlocks:[]};
      const params = new URLSearchParams(location.search);
      const items = params.has("none") ? [untagged,draft] : params.has("future") ? [base,future,untagged,draft] : [base,draft];
      createRoot(document.getElementById("root")).render(params.has("blog") ? <BlogsArchivePage blogs={[blog]} /> : <ProjectsArchivePage projects={items} />);
    `, resolveDir:process.cwd(),loader:"tsx" },
    bundle:true,write:false,format:"iife",jsx:"automatic",
    define:{"process.env.NODE_ENV":'"production"'},
    plugins:[{name:"archive-router-auth-adapters",setup(plugin){
      const adapters = {
        "next/link": 'export default function Link({children,href,...props}) {return <a href={href} {...props}>{children}</a>;}',
        "@/components/admin/admin-session-provider": 'export function useAdminSession(){return {isAllowedAdmin:false,viewMode:"public"};}'
      };
      plugin.onResolve({filter:/^(next\/link|@\/components\/admin\/admin-session-provider)$/},args=>({path:args.path,namespace:"test-adapters"}));
      plugin.onLoad({filter:/.*/,namespace:"test-adapters"},args=>({contents:adapters[args.path],loader:"tsx",resolveDir:process.cwd()}));
    }}]
  });
  js=bundle.outputFiles[0].text;
  css=(await postcss([tailwindcss({base:process.cwd()})]).process(await readFile("src/app/globals.css","utf8"),{from:"src/app/globals.css"})).css;
  browser=await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM || undefined,headless:true,args:["--no-sandbox"]});
});
after(async()=>browser?.close());

async function fixture(viewport,query="") {
  const context=await browser.newContext({viewport});
  const page=await context.newPage();
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin) return route.abort();
    if(url.pathname==="/fixture.js") return route.fulfill({contentType:"text/javascript",body:js});
    if(url.pathname==="/fixture.css") return route.fulfill({contentType:"text/css",body:css});
    return route.fulfill({contentType:"text/html",body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body style="background:#050505;color:white"><div id="root"></div><script src="/fixture.js"></script></body></html>'});
  });
  await page.goto(origin+"/projects"+query);
  return {page,context};
}

for (const [name,viewport] of [["mobile",{width:390,height:844}],["desktop",{width:1440,height:900}]]) {
  test(`${name}: current project topic counts, exact tag search/reset and no overflow`,async()=>{
    const {page,context}=await fixture(viewport);
    try {
      const filters=page.getByRole("group",{name:"Filter projects by topic"});
      await filters.waitFor();
      assert.equal(await filters.getByRole("button",{name:"Frontend 1"}).count(),1);
      assert.equal(await filters.getByRole("button",{name:"Cybersecurity 1"}).count(),1);
      assert.equal(await filters.getByRole("button",{name:"Accessibility 1"}).count(),0);
      assert.equal(await page.locator("[aria-live=polite]").textContent(),"1 project");
      await filters.getByRole("button",{name:"Cybersecurity 1"}).click();
      assert.equal(await filters.getByRole("button",{name:"Cybersecurity 1"}).getAttribute("aria-pressed"),"true");
      await filters.getByRole("button",{name:"All tags 7"}).click();
      const search=page.getByRole("searchbox",{name:"Search project tags"});
      await search.fill("private draft");
      assert.equal(await page.getByText("No matching tags.").count(),1);
      await search.fill("UI UX");
      await page.getByRole("button",{name:"ui ux 1"}).click();
      assert.equal(await filters.getByRole("button",{name:"All tags 7"}).getAttribute("aria-expanded"),"false");
      await filters.getByRole("button",{name:"All",exact:true}).click();
      assert.equal(await filters.getByRole("button",{name:"All",exact:true}).getAttribute("aria-pressed"),"true");
      await filters.getByRole("button",{name:"All tags 7"}).click();
      assert.equal(await search.inputValue(),"");
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"no horizontal overflow");
      assert.equal(await page.locator('a[href="/projects/private-draft"]').count(),0);
      assert.equal(await page.locator('a[href="/projects/ctrlsec-building-the-frontend-of-an-ai-powered-cybersecurity-platform"]').count(),1);
      if(process.env.PROJECT_FILTER_SCREENSHOTS) await page.screenshot({path:`${process.env.PROJECT_FILTER_SCREENSHOTS}/project-filters-${name}.png`});
    } finally { await context.close(); }
  });
}

test("future tags filter project cards; untagged entries remain in All and empty tags hide picker",async()=>{
  const {page,context}=await fixture({width:1024,height:900},"?future");
  try {
    const filters=page.getByRole("group",{name:"Filter projects by topic"});
    await filters.waitFor();
    assert.equal(await page.locator("[aria-live=polite]").textContent(),"3 projects");
    await filters.getByRole("button",{name:"AI & Automation 1"}).click();
    assert.equal(await page.locator("[aria-live=polite]").textContent(),"1 project");
    assert.equal(await page.locator('a[href="/projects/future"]').count(),1);
    assert.equal(await page.locator('a[href="/projects/untagged"]').count(),0);
    await filters.getByRole("button",{name:"All",exact:true}).click();
    assert.equal(await page.locator('a[href="/projects/untagged"]').count(),1);
    await page.goto(origin+"/projects?none");
    await page.getByRole("group",{name:"Filter projects by topic"}).waitFor();
    assert.equal(await page.getByRole("group",{name:"Filter projects by topic"}).getByRole("button").count(),1);
    assert.equal(await page.locator("[aria-live=polite]").textContent(),"1 project");
  } finally {await context.close();}
});

test("Blogs preserve topic picker, exact tag search, reset and original singular count",async()=>{
  const {page,context}=await fixture({width:390,height:844},"?blog");
  try{
    const filters=page.getByRole("group",{name:"Filter blogs by topic"});
    await filters.waitFor();
    assert.equal(await page.locator("[aria-live=polite]").textContent(),"1 post");
    await filters.getByRole("button",{name:"Accessibility 1"}).click();
    await filters.getByRole("button",{name:"All tags 2"}).click();
    await page.getByRole("searchbox",{name:"Search article tags"}).fill("WCAG");
    await page.getByRole("button",{name:"wcag 1"}).click();
    assert.equal(await filters.getByRole("button",{name:"All tags 2"}).getAttribute("aria-expanded"),"false");
    await filters.getByRole("button",{name:"All",exact:true}).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  } finally {await context.close();}
});
