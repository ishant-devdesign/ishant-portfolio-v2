import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {chromium} from "playwright-core";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";

const origin="https://portfolio-preview.test";
test("inert published detail previews keep viewport ratio and zoom only matching routes",async()=>{
  const bundle=await build({
    stdin:{contents:`
      import React,{useSyncExternalStore} from "react";
      import {createRoot} from "react-dom/client";
      import {DetailHoverPreview} from "@/components/motion/detail-page-preview";
      import {RouteTransition} from "@/components/motion/route-transition";
      import {DetailIntroCopy} from "@/components/content/detail-intro-copy";
      import {usePathname} from "next/navigation";
      const entries=[
        {href:"/blogs/a",title:"React data tables",summary:"Practical sorting and pagination patterns for complex browser interfaces.",kind:"blog",image:"data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%27800%27%20height=%27450%27/%3E",date:"30 Dec 2026",tags:["React","TypeScript"],published:true},
        {href:"/projects/b",title:"CtrlSec",summary:"A clear, accessible interface for a cybersecurity platform.",kind:"project",date:"2026",tags:["UI","React"],published:true},
        {href:"/blogs/draft",title:"Private draft",summary:"Never render private editorial previews.",kind:"blog",published:false}
      ];
      window.nativeClicks=0;window.pushes=0;
      document.addEventListener("click",e=>{if(!e.defaultPrevented&&e.target.closest("a")){window.nativeClicks++;e.preventDefault();}});
      function App(){
        const route=usePathname();
        const detail=entries.find(entry=>entry.href===route);
        return <><DetailHoverPreview/><RouteTransition/>{detail?<main data-detail-ready={detail.href} tabIndex={-1} className="mx-auto min-h-[2200px] max-w-[1100px] px-8 pt-20"><DetailIntroCopy kind={detail.kind} title={detail.title} summary={detail.summary} date={detail.date}/></main>:<div className="mx-auto flex min-h-[1900px] max-w-3xl flex-wrap content-start gap-6 px-12 pt-[750px]">{entries.map(entry=><a key={entry.href} href={entry.href} data-cursor-preview={entry.kind} data-cursor-title={entry.title} data-cursor-summary={entry.summary} data-cursor-date={entry.date} data-cursor-image={entry.image} data-cursor-reading-time={entry.kind==="blog"?"5 min":undefined} data-cursor-tags={JSON.stringify(entry.tags??[])} data-cursor-preview-enabled={entry.published?"true":undefined} className="block w-48 rounded-xl border p-8">{entry.title}</a>)}</div>}</>;
      }
      createRoot(document.getElementById("root")).render(<App/>)
    `,resolveDir:process.cwd(),loader:"tsx"},bundle:true,write:false,format:"iife",jsx:"automatic",
    plugins:[{name:"router-adapter",setup(p){
      p.onResolve({filter:/^next\/navigation$/},args=>({path:args.path,namespace:"router"}));
      p.onLoad({filter:/.*/,namespace:"router"},()=>({loader:"tsx",resolveDir:process.cwd(),contents:`
        import {useSyncExternalStore} from "react";
        const subscribe=cb=>{addEventListener("route",cb);addEventListener("popstate",cb);return()=>{removeEventListener("route",cb);removeEventListener("popstate",cb)}};
        export function usePathname(){return useSyncExternalStore(subscribe,()=>location.pathname)}
        export function useSearchParams(){return new URLSearchParams("")}
        const router={push(href,opts){window.pushes++;window.sourceScrollY=scrollY;window.pushScrollOption=opts?.scroll;window.completeRoute=()=>{history.pushState({},"",href);dispatchEvent(new Event("route"))}}};
        export function useRouter(){return router}
      `}));
    }}]
  });
  const file=resolve("src/app/globals.css");
  const css=(await postcss([tailwindcss({base:process.cwd()})]).process(await readFile(file,"utf8"),{from:file})).css;
  const browser=await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM||undefined,headless:true,args:["--no-sandbox"]});
  try {
    const context=await browser.newContext({viewport:{width:1440,height:900}});
    const page=await context.newPage();
    const external=[];
    await page.route("**/*",route=>{
      const url=route.request().url();
      if(url===origin+"/fixture.js")return route.fulfill({contentType:"application/javascript",body:bundle.outputFiles[0].text});
      if(url===origin+"/fixture.css")return route.fulfill({contentType:"text/css",body:css});
      if(url.startsWith(origin+"/"))return route.fulfill({contentType:"text/html",body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body class="bg-black text-white"><div id="root"></div><script src="/fixture.js"></script></body></html>'});
      external.push(url);return route.abort();
    });
    const hover=page.locator("[data-detail-hover-preview]");
    const zoom=page.locator("[data-detail-zoom-overlay]");
    await page.goto(origin+"/");
    const first=page.getByRole("link",{name:"React data tables"});
    const second=page.getByRole("link",{name:"CtrlSec"});
    await first.hover();await page.mouse.move(1000,600);await page.waitForTimeout(230);assert.equal(await hover.count(),0,"short hover canceled");
    // The real CSS/Framer motion opacity and blur enter/exit are sampled at
    // paint opportunities, rather than assuming an instantaneous DOM toggle.
    await page.evaluate(()=>{
      window.hoverTrace=[];
      const begin=performance.now();
      function sample(){
        const frame=document.querySelector("[data-detail-hover-frame]");
        if(frame){const css=getComputedStyle(frame);window.hoverTrace.push({active:frame.hasAttribute("data-detail-hover-preview"),opacity:Number(css.opacity),filter:css.filter,origin:css.transformOrigin,height:frame.offsetHeight,scale:new DOMMatrixReadOnly(css.transform).a})}
        if(performance.now()-begin<1800)requestAnimationFrame(sample);
      }requestAnimationFrame(sample);
    });
    await first.hover();await hover.waitFor();
    await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector("[data-detail-hover-preview]")).opacity)>0.98);
    await page.mouse.move(1000,600);await page.locator("[data-detail-hover-frame]").waitFor({state:"detached"});
    const fade=await page.evaluate(()=>window.hoverTrace);
    assert.ok(fade.some(x=>x.active&&x.opacity<0.9&&x.filter!=="none"),"enter interpolates opacity and blur");
    assert.ok(fade.some(x=>!x.active&&x.opacity>0&&x.opacity<0.98&&x.filter!=="none"),"exit interpolates opacity and blur without lingering active href");
    assert.ok(fade.some(x=>!x.active&&x.scale<0.99&&Math.abs(parseFloat(x.origin.split(" ")[1])-x.height)<1),"exit scales around the bottom anchor");
    // A single wide card spanning the side boundary: crossing it must show
    // intermediate horizontal positions, not teleport the preview.
    await first.evaluate(el=>{el.style.position="fixed";el.style.top="200px";el.style.left="800px";el.style.width="600px";el.style.zIndex="1000";});
    const boundary=await page.evaluate(()=>document.documentElement.clientWidth-Math.min(340,document.documentElement.clientWidth*220/document.documentElement.clientHeight,document.documentElement.clientWidth*0.35)-24);
    await page.mouse.move(boundary-12,240);await hover.waitFor();
    await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector("[data-detail-hover-preview]")).opacity)>0.98);
    const beforeFlip=await hover.boundingBox();
    await page.mouse.move(boundary+12,240);
    await page.waitForTimeout(70);
    const duringFlip=await hover.boundingBox();
    await page.waitForTimeout(500);
    const afterFlip=await hover.boundingBox();
    assert.ok(beforeFlip.x>duringFlip.x&&duringFlip.x>afterFlip.x&&beforeFlip.x-afterFlip.x>200,"boundary flip has intermediate positions");
    await first.evaluate(el=>{el.removeAttribute("style");});
    await page.mouse.move(400,200);
    for(const [width,height] of [[1440,900],[1024,768]]){
      await page.setViewportSize({width,height});await first.hover();await hover.waitFor();
      const box=await hover.boundingBox();
      assert.ok(box&&Math.abs(box.width/box.height-(await page.evaluate(()=>document.documentElement.clientWidth/document.documentElement.clientHeight)))<0.01,"miniature matches screen ratio");
      assert.equal(await hover.getAttribute("data-detail-hover-preview"),"/blogs/a");
      assert.ok((await hover.innerText()).includes("Practical sorting and pagination patterns"));
      assert.equal(await hover.locator("iframe,script").count(),0);
      assert.ok(await hover.locator("[inert]").count());
      const order=await hover.evaluate(el=>Array.from(el.querySelectorAll("[data-detail-title],[data-detail-summary],[data-detail-cover],[data-detail-reader],[data-detail-meta]")).map(node=>Array.from(node.attributes).find(a=>a.name.startsWith("data-detail-"))?.name));
      assert.deepEqual(order,["data-detail-title","data-detail-summary","data-detail-cover","data-detail-reader","data-detail-meta"],"preview follows hero-first sequence");
      assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1);
      if(process.env.DETAIL_PREVIEW_SCREENSHOTS)await page.screenshot({path:resolve(process.env.DETAIL_PREVIEW_SCREENSHOTS,`detail-preview-${width}.png`)});
      await second.hover();await page.waitForFunction(()=>document.querySelector("[data-detail-hover-preview]")?.getAttribute("data-detail-hover-preview")==="/projects/b");
      await page.getByRole("link",{name:"Private draft"}).hover();await page.waitForTimeout(250);assert.equal(await hover.count(),0);
    }
    await first.hover();await hover.waitFor();
    // Ctrl/command modified clicks must bypass the global transition.
    await first.click({modifiers:["Control"]});assert.equal(await zoom.count(),0);assert.equal(await page.evaluate(()=>window.pushes),0);
    await first.click();await zoom.waitFor();
    assert.equal(await page.evaluate(()=>window.pushes),1,"route push begins immediately");
    assert.equal(await page.evaluate(()=>window.pushScrollOption),false,"animated forward navigation defers Next scroll");
    const sourceY=await page.evaluate(()=>window.sourceScrollY);
    assert.ok(sourceY>0,"source was scrolled before navigation");
    assert.equal(new URL(page.url()).pathname,"/");
    // After zoom animation the overlay still remains during the simulated network delay.
    await page.waitForTimeout(480);assert.equal(await zoom.count(),1);
    await page.getByRole("status").filter({hasText:"Opening article"}).waitFor();
    // Initial wheel intent cannot move the still-visible source route.
    await page.mouse.wheel(0,300);
    assert.ok(Math.abs(await page.evaluate(()=>scrollY)-sourceY)<=1,"waiting preserves source scroll for Back");
    if(process.env.DETAIL_PREVIEW_SCREENSHOTS)await page.screenshot({path:resolve(process.env.DETAIL_PREVIEW_SCREENSHOTS,"detail-preview-zoom.png")});
    await page.evaluate(()=>window.completeRoute());
    await page.waitForURL(origin+"/blogs/a");
    await page.locator('main[data-detail-ready="/blogs/a"]').waitFor();
    await zoom.waitFor({state:"detached"});assert.equal(await page.getByRole("heading",{name:"React data tables"}).count(),1);
    assert.equal(await page.evaluate(()=>scrollY),0,"real destination already starts at top before handoff");
    assert.equal(await page.getByRole("status").filter({hasText:"Opening article"}).count(),0,"waiting status gone");
    assert.equal(await page.evaluate(()=>document.activeElement?.tagName),"MAIN");
    await page.mouse.move(800,400);await page.mouse.wheel(0,400);await page.waitForFunction(()=>scrollY>100);
    const wheelY=await page.evaluate(()=>scrollY);
    await page.keyboard.press("PageDown");await page.waitForFunction(y=>scrollY>y+100,wheelY);
    assert.notEqual(await page.evaluate(()=>document.body.style.overflow),"hidden","no scroll lock after reveal");
    await page.goBack();await first.waitFor();assert.equal(await zoom.count(),0);assert.equal(await hover.count(),0);
    // Narrow/touch and reduced motion retain ordinary navigation, without hidden content.
    await page.setViewportSize({width:390,height:844});await first.hover();await page.waitForTimeout(220);assert.equal(await hover.count(),0);
    await page.setViewportSize({width:1440,height:900});await page.emulateMedia({reducedMotion:"reduce"});await first.hover();await page.waitForTimeout(220);assert.equal(await hover.count(),0);
    await first.focus();await first.press("Enter");assert.equal(await zoom.count(),0);assert.equal(await page.evaluate(()=>window.pushes),1);
    assert.ok(await page.evaluate(()=>window.nativeClicks)>=2);
    // Cancel a still-pending transition via popstate: the faded overlay must
    // release cursor/scroll interception and remove its landing marker.
    await page.emulateMedia({reducedMotion:"no-preference"});
    await first.hover();await hover.waitFor();
    await first.click();await zoom.waitFor({state:"attached"});
    await page.getByRole("status").filter({hasText:"Opening article"}).waitFor();
    await page.evaluate(()=>dispatchEvent(new PopStateEvent("popstate")));
    await zoom.waitFor({state:"detached"});
    assert.equal(await page.getByRole("status").filter({hasText:"Opening article"}).count(),0);
    assert.equal(await page.evaluate(()=>document.body.dataset.detailZoomTarget),undefined);
    const cancelledY=await page.evaluate(()=>scrollY);
    await page.mouse.move(800,400);await page.mouse.wheel(0,250);
    await page.waitForFunction(y=>scrollY>y+20,cancelledY);
    assert.deepEqual(external,[],"preview makes no outside requests");
    await context.close();
  } finally {await browser.close()}
});
