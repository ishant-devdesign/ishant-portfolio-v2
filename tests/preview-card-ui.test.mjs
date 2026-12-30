import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";

const origin = "https://portfolio-preview.test";
const fixtureComponents = ["src/components/home/home-page.tsx", "src/components/blogs/blogs-archive-page.tsx", "src/components/projects/projects-archive-page.tsx"];

async function bundle(before = false) {
  const previous = before ? new Map(fixtureComponents.map(file => [resolve(file), execFileSync("git", ["show", "origin/main:" + file], { encoding: "utf8" })])) : new Map();
  const result = await build({
    stdin: {
      contents: `
        import React from "react";
        import { createRoot } from "react-dom/client";
        import { HomePage } from "@/components/home/home-page";
        import { BlogsArchivePage } from "@/components/blogs/blogs-archive-page";
        import { ProjectsArchivePage } from "@/components/projects/projects-archive-page";
        import { blankSiteSettings } from "@/lib/site-config";
        const base = {status: "published", featured: true, publishedAt: "30 Dec 2026", publishedAtIso: "2026-12-30", publishedLabel: "Published", contentBlocks: [], tags: ["React", "Frontend", "Accessibility"]};
        const blogs = [
          {...base, slug: "react-state", title: "Stop Storing What You Can Derive: Better React State", heroImage: "/cover-01.webp", readingTime: "7 min read", excerpt: "Derived state can reduce unnecessary complexity and keep your interface consistent.", sections: [], tags:["React","Frontend"]},
          {...base, slug: "data-tables", title: "Data Tables That Stay Usable at Scale", heroImage: "/cover-02.webp", readingTime: "5 min read", excerpt: "Keep filtering, sorting and pagination predictable for real users.", sections: [], tags:["Frontend","Usability"]},
          {...base, slug: "error-boundaries", title: "React Error Boundaries: Recover Without Losing Everything", heroImage: "/cover-04.webp", readingTime: "6 min read", excerpt: "Isolate unexpected component failures and provide clear recovery paths.", sections:[], tags:["React","Engineering"]},
          {...base, slug: "server-client", title: "Server and Client Components: Draw the Boundary", heroImage: "/cover-05.webp", readingTime: "8 min read", excerpt: "Choose the right environment for rendering, data and interactivity.", sections:[], tags:["Next.js","Architecture"]},
          {...base, slug: "no-image", title: "A note without a cover image", heroImage: "", readingTime: "3 min read", excerpt: "The same text-first layout still works without a cover.", sections: [], tags:["Accessibility"]},
          {...base, slug: "draft-article", title: "Private draft", heroImage: "", readingTime: "1 min read", excerpt: "Not published.", sections: [], status:"draft", tags:["Draft"]},
        ];
        const projects = [
          {...base, slug: "project-featured", title: "CTRLSEC: Building the frontend of an AI-powered cybersecurity platform", heroImage: "/cover-03.webp", summary: "Making complex interactions clear and accessible for everyday workflows.", sector: "Product", role: "Frontend engineer", yearLabel:"2026", stack:["React"], tags:["Frontend","Cybersecurity"]},
          {...base, slug: "project-archived", title: "A more resilient workflow", heroImage: "/cover-03.webp", summary: "A compact project preview with its original metadata intact.", sector: "Engineering", role: "UI engineer", yearLabel:"2025", stack:["TypeScript"], featured:false, tags:["Design","Engineering"]},
        ];
        const props = {siteSettings:blankSiteSettings, projects, blogs, pets: [], creativeArchive: [], homeSections: [], toolsGroups: [], workExperience: [], educationItems: [], certifications: []};
        const target = location.pathname;
        createRoot(document.getElementById("root")).render(target==="/blogs" ? <BlogsArchivePage blogs={blogs} /> : target==="/projects" ? <ProjectsArchivePage projects={projects} /> : <HomePage {...props} />);
      `,
      resolveDir: process.cwd(), loader: "tsx",
    },
    bundle:true, write:false, format:"iife", jsx:"automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins:[{
      name:"preview-fixture-adapters",
      setup(plugin) {
        const adapters = {
          "next/link": 'import React from "react"; export default function Link({href, children, ...props}) {return <a href={typeof href==="string"?href:"#"} {...props}>{children}</a>}',
          "next/image": 'import React from "react"; export default function Image({fill, priority, ...props}) {return <img {...props}/>}',
          "@/components/admin/admin-session-provider": 'export function useAdminSession(){const admin=new URLSearchParams(location.search).has("admin");return {isAllowedAdmin:admin, viewMode:admin?"admin":"public"}}',
          "./reader-provider": 'export function useListenMenu(){return {source:null,sessionActive:false,loading:false,browserVoices:[],start(){},toggle(){}}}',
          "@/components/reader/reader-provider": 'export function useListenMenu(){return {source:null,sessionActive:false,loading:false,browserVoices:[],start(){},toggle(){}}}',
          "@/components/motion/experience-provider": 'export function useExperience(){return {introComplete:true, loaderWasVisible:false}}',
          "@/components/motion/reveal-in-view": 'import React from "react"; export function RevealInView({children,className}){return <div className={className}>{children}</div>}',
          "@/components/nav/side-nav-rail": 'export function SideNavRail(){return null}',
          "@/components/archive/archive-card": 'export function ArchiveCard(){return null}',
        };
        plugin.onResolve({filter:/.*/}, args => Object.hasOwn(adapters, args.path) ? {path:args.path, namespace:"preview-fixture"} : undefined);
        plugin.onLoad({filter:/.*/, namespace:"preview-fixture"}, args => ({contents:adapters[args.path], loader:"tsx", resolveDir:process.cwd()}));
        plugin.onLoad({filter:/\.(tsx|ts)$/}, args => previous.has(args.path) ? {contents:previous.get(args.path), loader:"tsx", resolveDir:resolve(args.path,"..")} : undefined);
      }
    }]
  });
  return result.outputFiles[0].text;
}

test("preview cards retain color, metadata, keyboard/touch accessibility and responsive boundaries", async () => {
  const current = await bundle();
  const screenshotDir = process.env.PREVIEW_CARD_SCREENSHOTS;
  const before = screenshotDir ? await bundle(true) : null;
  const source = resolve("src/app/globals.css");
  const font = process.env.PREVIEW_CARD_GEIST_PATH ? (await readFile(process.env.PREVIEW_CARD_GEIST_PATH)).toString("base64") : "";
  const css = (font ? `@font-face{font-family:Geist;src:url(data:font/woff2;base64,${font});font-weight:100 900;}` : "")+(await postcss([tailwindcss({ base: process.cwd() })]).process(await readFile(source,"utf8"), {from:source})).css;
  const browser = await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM || "/usr/bin/chromium", headless:true,args:["--no-sandbox"]});
  if(screenshotDir) await mkdir(screenshotDir,{recursive:true});
  try {
    const routes = [
      {path:"/", selectors:["#work a[href='/projects/project-featured']", "#blogs a[href='/blogs/react-state']", "#blogs a[href='/blogs/data-tables']"]},
      {path:"/blogs",selectors:["#featured a[href='/blogs/react-state']", "#archive a[href='/blogs/data-tables']"],noImage:"#archive a[href='/blogs/no-image']"},
      {path:"/projects",selectors:["#featured a[href='/projects/project-featured']", "#archive a[href='/projects/project-archived']"]},
    ];
    const makePage = async (width, reduced, variant) => {
      const page = await browser.newPage({viewport:{width,height:1000},isMobile:width<500,hasTouch:width<500,reducedMotion:reduced?"reduce":"no-preference"});
      await page.route("**/*",async route=>{
        const u=route.request().url();
        if(u===origin+"/fixture.js")return route.fulfill({contentType:"application/javascript",body:variant==="before"?before:current});
        if(u===origin+"/fixture.css")return route.fulfill({contentType:"text/css",body:css});
        if(u.startsWith(origin+"/cover-")) {
          if(process.env.PORTFOLIO_CARD_ART_DIR) {
            try {return route.fulfill({contentType:"image/webp",body:await readFile(resolve(process.env.PORTFOLIO_CARD_ART_DIR,"clean-"+u.split("/").at(-1)))});} catch {}
          }
          return route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#439aa0"/><circle cx="150" cy="100" r="72" fill="#f7be4c" stroke="#262323" stroke-width="8"/></svg>'});
        }
        if(u.startsWith(origin))return route.fulfill({contentType:"text/html",body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body style="background:black;color:white;--font-sans:Geist,Arial,sans-serif;--font-heading:Geist,Arial,sans-serif;font-family:Geist,Arial,sans-serif"><div id="root"></div><script src="/fixture.js"></script></body></html>'});
        return route.abort();
      });
      return page;
    };
    for(const width of [1440,390,768,320]) {
      const page=await makePage(width,width===768,"after");
      for(const {path,selectors,noImage} of routes) {
        await page.goto(origin+path);
        for(let i=0;i<selectors.length;i++) {
          const card=page.locator(selectors[i]);
          await card.waitFor();
          await card.scrollIntoViewIfNeeded();
          const img=card.locator("[data-preview-card-image] img");
          await img.waitFor({state:"visible"});
          await page.waitForFunction(sel=>document.querySelector(sel)?.naturalWidth>0,selectors[i]+" [data-preview-card-image] img");
          const imageBox=await img.boundingBox(), cardBox=await card.boundingBox();
          assert.ok(imageBox.width>65 && imageBox.height>40, "Image is visibly sized");
          assert.ok(imageBox.x>=cardBox.x && imageBox.x+imageBox.width<=cardBox.x+cardBox.width+1, "Thumbnail stays inside card");
          assert.equal(await img.getAttribute("loading"),"lazy");
          assert.equal(await img.getAttribute("decoding"),"async");
          assert.match(await img.evaluate(el=>getComputedStyle(el).filter),/saturate\(0.72\)/);
          assert.ok(await card.locator("h3").textContent(),"Title kept");
          const meta=await card.locator("[data-preview-meta]").boundingBox();
          const copy=await card.locator("[data-preview-copy]").boundingBox();
          const title=await card.locator("h3").boundingBox();
          if(await card.getAttribute("data-editorial-preview")==="grid") {
            assert.ok(meta.y < imageBox.y,"Mini date/year starts above image");
            assert.ok(meta.x <= imageBox.x+5,"Mini date/year remains on the left");
            const body=await card.locator("[data-preview-body]").boundingBox();
            assert.ok(copy.y >= imageBox.y+imageBox.height,"Mini-cards keep title and description below the cover");
            assert.ok(imageBox.width >= body.width*0.95,"Mini-card cover uses the available content width");
          } else {
            assert.ok(Math.abs(meta.x-title.x)<=1,"Featured date is aligned with the title's left edge");
            assert.ok(meta.y+meta.height<=title.y,"Featured date sits above its title");
            assert.ok(Math.abs(imageBox.y-cardBox.y-(width>=640?17:13))<=2,"Featured image reaches the top inner padding");
            if(width>=1024) assert.ok(meta.x>=imageBox.x+imageBox.width,"Desktop featured date is in the right text column");
            else assert.ok(meta.y>=imageBox.y+imageBox.height,"Mobile covered featured date follows image");
            const slot=await card.locator("[data-featured-listen-slot]").boundingBox();
            const metadata=await card.locator("[data-featured-card-metadata]").boundingBox();
            const footer=await card.locator("[data-featured-card-footer]").boundingBox();
            const button=await card.locator("xpath=../button[@data-listen-card-trigger]").boundingBox();
            assert.ok(slot&&metadata&&footer&&button);
            assert.ok(Math.abs(slot.width-40)<=1&&Math.abs(button.width-40)<=1,"featured Listen uses only a 40px slot");
            assert.ok(Math.abs(slot.x-button.x)<=2&&Math.abs(slot.y-button.y)<=2,"Listen is flush with its reserved metadata row: "+JSON.stringify({slot,button,cardBox,footer}));
            assert.ok(Math.abs(metadata.width+slot.width+12-footer.width)<=2,"metadata takes all remaining row width");
            assert.ok(Math.abs(await card.evaluate(el=>parseFloat(getComputedStyle(el).paddingBottom))-(width>=640?16:12))<=1,"no additional featured card bottom padding");
          }
          if(width===1440) {
            const scale=()=>img.evaluate(el=>Number.parseFloat(getComputedStyle(el).scale)||1);
            assert.ok(Math.abs(await scale()-1)<0.001,"Cover starts unzoomed");
            assert.match(await img.evaluate(el=>getComputedStyle(el).transitionProperty),/scale/,"Tailwind's independent scale property is animated");
            // Sample the actual browser CSS transition using Web Animations.
            // This avoids missed animation frames on a busy CI renderer.
            const armTrace=()=>img.evaluate(el=>{
              window.__coverZoomTrace=null;
              const run=event=>{
                if(event.propertyName!=="scale")return;
                el.removeEventListener("transitionrun",run);
                const anim=el.getAnimations().find(a=>a.transitionProperty==="scale");
                if(!anim){window.__coverZoomTrace={error:"No CSS scale transition"};return}
                anim.pause();
                const duration=Number(anim.effect.getTiming().duration);
                const at=time=>{
                  anim.currentTime=time;
                  return Number.parseFloat(getComputedStyle(el).scale)||1;
                };
                window.__coverZoomTrace={duration,start:at(0),middle:at(duration*0.25),end:at(duration)};
                anim.finish();
              };
              el.addEventListener("transitionrun",run);
            });
            const trace=async()=>{
              await page.waitForFunction(()=>window.__coverZoomTrace!==null);
              return page.evaluate(()=>window.__coverZoomTrace);
            };
            await armTrace();
            await card.hover();
            const entering=await trace();
            assert.ok(entering.duration>=400&&entering.middle>1&&entering.middle<1.025,"Hover begins and passes through intermediate scale: "+JSON.stringify(entering));
            assert.ok(Math.abs(entering.start-1)<0.001&&Math.abs(entering.end-1.025)<0.001,"Hover finishes at gentle scale");
            await page.waitForFunction(sel=>getComputedStyle(document.querySelector(sel)).filter.includes("saturate(1)"),selectors[i]+" [data-preview-card-image] img");
            await armTrace();
            await page.mouse.move(0,0);
            const leaving=await trace();
            assert.ok(leaving.duration>=400&&leaving.middle>1&&leaving.middle<1.025,"Hover exit interpolates back: "+JSON.stringify(leaving));
            assert.ok(Math.abs(leaving.start-1.025)<0.001&&Math.abs(leaving.end-1)<0.001,"Hover exit restores scale");
            await page.waitForFunction(sel=>getComputedStyle(document.querySelector(sel)).filter.includes("saturate(0.72)"),selectors[i]+" [data-preview-card-image] img");
          }
          if(width===768) {
            assert.ok(await img.evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration)<=0.01),"Reduced motion removes the color transition");
            await card.hover();
            assert.ok(await img.evaluate(el=>Math.abs((parseFloat(getComputedStyle(el).scale)||1)-1)<0.001),"Reduced motion disables zoom");
            await page.mouse.move(0,0);
            await page.keyboard.press("Tab");
            await card.focus();
            assert.equal(await card.evaluate(el=>el.matches(":focus-visible")),true);
            assert.match(await img.evaluate(el=>getComputedStyle(el).filter),/saturate\(1\)/);
            await card.evaluate(el=>el.blur());
          }
        }
        if(path==="/") {
          assert.equal(await page.locator("#blogs [data-editorial-preview='featured']").count(),1);
          assert.equal(await page.locator("#blogs [data-editorial-preview='grid']").count(),3);
          assert.equal(await page.locator("#blogs a[href='/blogs/no-image']").count(),0,"Homepage caps main items at four");
          assert.equal(await page.locator("#work [data-editorial-preview='featured']").count(),1,"A sole project stays featured");
          assert.equal(await page.locator("#work [data-preview-grid]").count(),0,"No empty project grid");
          const featured=await page.locator("#blogs [data-editorial-preview='featured']").boundingBox();
          const tile=await page.locator("#blogs [data-editorial-preview='grid']").first().boundingBox();
          if(width>=768) assert.ok(featured.width>tile.width*1.5,"Lead feature remains visually dominant");
          if(screenshotDir && [1440,390].includes(width)) {
            for(const section of ["#work","#blogs"]){
              await page.locator(section).scrollIntoViewIfNeeded();
              await page.locator(section).screenshot({path:resolve(screenshotDir,`after-${width}-home-${section.slice(1)}.png`)});
            }
          }
        }
        if(path==="/blogs") {
          assert.equal(await page.locator("#featured [data-editorial-preview='featured']").count(),1);
          assert.equal(await page.locator("#archive [data-editorial-preview='grid']").count(),4);
          if(screenshotDir && width===1440) {
            for(const section of ["#featured","#archive"]){
              await page.locator(section).scrollIntoViewIfNeeded();
              await page.locator(section).screenshot({path:resolve(screenshotDir,`after-${width}-blogs-${section.slice(1)}.png`)});
            }
          }
          await page.getByRole("button",{name:/Accessibility/}).click();
          assert.equal(await page.locator("#featured a[href='/blogs/no-image']").count(),1,"Filtered matching blog takes latest slot");
          assert.equal(await page.locator("#archive [data-editorial-preview='grid']").count(),0);
          await page.getByRole("button",{name:"All",exact:true}).click();
          assert.equal(await page.locator("#archive [data-editorial-preview='grid']").count(),4);
        }
        if(path==="/projects") {
          await page.getByRole("button",{name:/Design & UX/}).click();
          assert.equal(await page.locator("#featured [data-editorial-preview]").count(),0,"Unfeatured project is never incorrectly featured by filtering");
          assert.equal(await page.locator("#archive a[href='/projects/project-archived']").count(),1);
          await page.getByRole("button",{name:"All",exact:true}).click();
          if(screenshotDir && width===1440) await page.locator("#featured").screenshot({path:resolve(screenshotDir,"after-1440-projects-featured.png")});
        }
        if(noImage) {
          assert.equal(await page.locator(noImage+" [data-preview-card-image]").count(),0,"Missing art leaves no placeholder");
          assert.equal(await page.locator(noImage+" h3").textContent(),"A note without a cover image");
        }
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"No horizontal page overflow");
      }
      await page.close();
    }
    const admin=await makePage(1440,false,"after");
    await admin.goto(origin+"/blogs?admin");
    await admin.locator("a[href='/blogs/new']").waitFor();
    assert.equal(await admin.locator("a[href='/blogs/draft-article']").count(),1,"Admin creation and draft access retained");
    await admin.goto(origin+"/projects?admin");
    await admin.locator("a[href='/projects/new']").waitFor();
    await admin.close();
    if(screenshotDir){
      const page=await makePage(1440,false,"before");
      await page.goto(origin+"/");
      await page.locator("#blogs").waitFor();
      await page.locator("#blogs").screenshot({path:resolve(screenshotDir,"before-1440-home-blogs.png")});
      await page.close();
    }
  } finally {await browser.close()}
});
