import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {chromium} from "playwright-core";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";

test("featured cards reserve only a fixed icon slot in their metadata row",async()=>{
 const origin="https://featured.test";
 const bundle=await build({stdin:{contents:`
 import React from "react";
 import {createRoot} from "react-dom/client";
 import {EditorialPreviewCard} from "@/components/content/editorial-preview-card";
 import {NextEntryCard} from "@/components/content/next-entry-card";
 const project={slug:"project-featured",title:"Designing a Frontend for Complex Cybersecurity Workflows",summary:"Making complex interactions clear and accessible for everyday workflows.",sector:"Cybersecurity",role:"Co-Founder & Frontend Engineer",yearLabel:"2026",tags:["Frontend","Engineering","UI/UX","React","TypeScript","Motion"],heroImage:"/cover.svg",status:"published",featured:true,publishedLabel:"Published",publishedAt:"Dec 2026",contentBlocks:[]};
 const blog={...project,slug:"blog-featured",title:"Data Tables That Stay Usable at Scale",excerpt:"Keep sorting, filtering and pagination predictable for real users.",readingTime:"7 min read",tags:["Frontend","Accessibility","Engineering"],sections:[]};
 createRoot(document.getElementById("root")).render(<div className="mx-auto max-w-[1300px] space-y-5 p-4"><EditorialPreviewCard kind="project" entry={project} featured cursorLabel="View project"/><EditorialPreviewCard kind="blog" entry={blog} featured cursorLabel="Read"/><EditorialPreviewCard kind="project" entry={{...project,slug:"small-project",featured:false}} cursorLabel="View project"/><EditorialPreviewCard kind="project" entry={{...project,slug:"draft-project",status:"draft"}} featured cursorLabel="View project"/><NextEntryCard href="/blogs/next" eyebrow="Next post" title="Continue reading this example" meta="Dec 2026" image="/cover.svg" cursorLabel="Read" previewType="blog"/></div>);
 `,resolveDir:process.cwd(),loader:"tsx"},bundle:true,write:false,format:"iife",jsx:"automatic",plugins:[{name:"fixture",setup(p){
 const adapters={"next/link":'export default function Link({href,children,...rest}){return <a href={href} {...rest}>{children}</a>}',"next/image":'export default function Image({fill,...rest}){return <img {...rest}/>}',"./reader-provider":'export function useListenMenu(){return {source:null,loading:false,sessionActive:false,browserVoices:[],start(){},toggle(){}}}'};
 p.onResolve({filter:/.*/},a=>Object.hasOwn(adapters,a.path)?{path:a.path,namespace:"fixture"}:undefined);
 p.onLoad({filter:/.*/,namespace:"fixture"},a=>({loader:"tsx",contents:adapters[a.path],resolveDir:process.cwd()}));
 }}]});
 const file=resolve("src/app/globals.css");
 const css=(await postcss([tailwindcss({base:process.cwd()})]).process(await readFile(file,"utf8"),{from:file})).css;
 const browser=await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM,headless:true,args:["--no-sandbox"]});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.route("**/*",route=>{
    const url=route.request().url();
    if(url===origin+"/app.js")return route.fulfill({contentType:"application/javascript",body:bundle.outputFiles[0].text});
    if(url===origin+"/app.css")return route.fulfill({contentType:"text/css",body:css});
    if(url===origin+"/cover.svg")return route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#263650"/></svg>'});
    if(url===origin+"/")return route.fulfill({contentType:"text/html",body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link href="/app.css" rel="stylesheet"><body style="background:#050505;color:white;font-family:Arial,sans-serif"><div id="root"></div><script src="/app.js"></script></body>'});
    return route.abort();
  });
  await page.goto(origin+"/");
  for(const width of [1440,1024,768,390,320]){
    await page.setViewportSize({width,height:1000});
    for(const href of ["/projects/project-featured","/blogs/blog-featured"]){
      const card=page.locator(`a[href="${href}"]`);await card.waitFor();await card.scrollIntoViewIfNeeded();
      const slot=await card.locator("[data-featured-listen-slot]").boundingBox();
      const meta=await card.locator("[data-featured-card-metadata]").boundingBox();
      const row=await card.locator("[data-featured-card-footer]").boundingBox();
      const button=await card.locator("xpath=../button[@data-listen-card-trigger]").boundingBox();
      assert.ok(slot&&meta&&row&&button);
      assert.equal(Math.round(slot.width),40);
      assert.ok(Math.abs(slot.x-button.x)<=2&&Math.abs(slot.y-button.y)<=2,`flush at ${width}: ${JSON.stringify({slot,button,row,meta})}`);
      assert.ok(Math.abs(row.width-meta.width-slot.width-12)<=2,"metadata uses remaining width");
      const padding=width>=640?16:12;
      assert.ok(Math.abs(await card.evaluate(el=>parseFloat(getComputedStyle(el).paddingBottom))-padding)<=1,"no blanket padding");
      const bounds=await card.boundingBox();
      assert.ok(Math.abs(bounds.x+bounds.width-button.x-button.width-padding)<=2,"icon uses single outer inset");
    }
    const small=page.locator('a[href="/projects/small-project"]');
    assert.equal(await small.locator("[data-featured-listen-slot]").count(),0);
    const smallSlot=await small.locator("[data-grid-listen-slot]").boundingBox(),smallButton=await small.locator("xpath=../button[@data-listen-card-trigger]").boundingBox(),smallBox=await small.boundingBox();
    assert.ok(smallSlot&&smallButton&&smallBox);
    assert.ok(Math.abs(smallSlot.x-smallButton.x)<=2&&Math.abs(smallSlot.y-smallButton.y)<=2,"small card button aligns with tags");
    assert.ok(Math.abs(smallBox.x+smallBox.width-smallButton.x-smallButton.width-(width>=640?16:12))<=2,"small card has one edge inset");
    assert.ok(Math.abs(await small.evaluate(el=>parseFloat(getComputedStyle(el).paddingBottom))-(width>=640?16:12))<=1,"no bottom padding strip on small cards");
    const next=page.locator('a[href="/blogs/next"]');await next.scrollIntoViewIfNeeded();
    const nextButton=next.locator("xpath=../button[@data-listen-card-trigger]");
    await nextButton.waitFor({state:"visible"});
    const [nextSlotBox,nextButtonBox,ctaBox]=await Promise.all([next.locator("[data-next-listen-slot]").boundingBox(),nextButton.boundingBox(),next.getByText("Continue reading",{exact:true}).boundingBox()]);
    assert.ok(nextSlotBox&&nextButtonBox&&ctaBox);
    assert.ok(Math.abs(nextSlotBox.x-nextButtonBox.x)<=2&&Math.abs(nextSlotBox.y-nextButtonBox.y)<=2,"next CTA and Listen share a row");
    assert.ok(ctaBox.x+ctaBox.width<=nextButtonBox.x&&Math.abs(ctaBox.y+ctaBox.height/2-nextButtonBox.y-nextButtonBox.height/2)<=2,"Listen is opposite Continue Reading");
    assert.equal(await page.locator('a[href="/projects/draft-project"] [data-featured-listen-slot]').count(),0);
  }
 }finally{await browser.close()}
});
