import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {chromium} from "playwright-core";
import {readFile} from "node:fs/promises";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";
import {resolve} from "node:path";

test("shared reader fetches only on play and preserves playback across routes",async()=>{
 const out=await build({stdin:{contents:`
 import React,{useEffect,useRef} from "react";
 import {createRoot} from "react-dom/client";
 import {ReaderProvider,useSiteReader} from "@/components/reader/reader-provider";
 import {PersistentReaderDock} from "@/components/reader/persistent-reader-dock";
 import {ListenCard} from "@/components/reader/listen-card";
 import {CustomCursor} from "@/components/motion/custom-cursor";
 import {ArticleReader} from "@/components/reader/article-reader";
 import {usePathname} from "next/navigation";
 function Detail({href}) {
  const ref=useRef(null);
  return <main ref={ref} data-detail-ready={href}><h1 data-tts-read>{href==="/blogs/a"?"First article":"Second article"}</h1><p data-tts-read>{href==="/blogs/a"?"First full paragraph. This is a second sentence with a few additional words that should appear only when speech reaches it.":"Second full paragraph."}</p><ArticleReader containerRef={ref} href={href} title={href==="/blogs/a"?"First article":"Second article"} estimatedMinutes={1}/><section data-tts-read-root><p>Body text.</p></section></main>
 }
 function App(){const path=usePathname();return <ReaderProvider><nav><button onClick={()=>window.go("/")}>Home</button><button onClick={()=>window.go("/blogs/a")}>First</button><button onClick={()=>window.go("/blogs/b")}>Second</button></nav>{path==="/"?<div className="mx-auto w-full max-w-[350px]"><ListenCard href="/blogs/a" title="First article"><a href="/blogs/a" className="block h-60 rounded-xl border">First article</a></ListenCard></div>:<Detail href={path}/>}<PersistentReaderDock/><CustomCursor/></ReaderProvider>}
 createRoot(document.getElementById("root")).render(<App/>)
 `,resolveDir:process.cwd(),loader:"tsx"},bundle:true,write:false,format:"iife",jsx:"automatic",
 plugins:[{name:"router",setup(p){
 p.onResolve({filter:/^next\/(navigation|link)$/},a=>({path:a.path,namespace:"mock"}));
 p.onLoad({filter:/.*/,namespace:"mock"},a=>({loader:"tsx",resolveDir:process.cwd(),contents:a.path==="next/link"?'export default function Link({href,children,...rest}){return <a href={href} {...rest}>{children}</a>}':`
 import {useSyncExternalStore} from "react";
 window.go=(path)=>{history.pushState({},"",path);dispatchEvent(new Event("route"))};
 const subscribe=cb=>{addEventListener("route",cb);return()=>removeEventListener("route",cb)};
 export function usePathname(){return useSyncExternalStore(subscribe,()=>location.pathname)}
 `}));
 p.onResolve({filter:/\/lib\/reader\/kokoro$|^@\/lib\/reader\/kokoro$/},a=>({path:a.path,namespace:"kokoro"}));
 p.onLoad({filter:/.*/,namespace:"kokoro"},()=>({contents:'export const KOKORO_VOICES=[{id:"test-ai",label:"Test AI"}];export function cancelKokoroLoad(){};export async function getKokoro(){return {device:"mock",dtype:"mock"}};export async function synthesizeSpeech(){return new ArrayBuffer(128)}',loader:"js"}));
 }}]});
 const file=resolve("src/app/globals.css");
 const css=(await postcss([tailwindcss({base:process.cwd()})]).process(await readFile(file,"utf8"),{from:file})).css;
 const browser=await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM,headless:true,args:["--no-sandbox"]});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:800}});
  await page.addInitScript(()=>{
    window.spoken=[];window.cancelled=0;
    Object.defineProperty(window,"speechSynthesis",{value:{getVoices:()=>[],addEventListener(){},removeEventListener(){},speak(u){window.spoken.push(u.text);window.currentUtterance=u},cancel(){window.cancelled++}}});
    window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}};
    window.__audioTime=0;
    window.AudioContext=class {
      state="running";get currentTime(){return window.__audioTime}
      destination={};createGain(){return {gain:{value:1},connect(){}}}
      async decodeAudioData(){return {duration:10}}
      createBufferSource(){return {playbackRate:{value:1,setTargetAtTime(value){this.value=value}},connect(){},disconnect(){},start(){window.__activeSource=this},stop(){}}}
      async resume(){} async close(){}
    };
  });
  let fetches=0;
  const origin="https://listen.test";
  await page.route("**/*",route=>{
   const url=route.request().url();
   if(url===origin+"/app.js")return route.fulfill({contentType:"application/javascript",body:out.outputFiles[0].text});
   if(url===origin+"/app.css")return route.fulfill({contentType:"text/css",body:css});
   if(url===origin+"/blogs/a"&&route.request().resourceType()==="fetch"){
    fetches++;
    return route.fulfill({contentType:"text/html",body:'<!doctype html><main data-detail-ready="/blogs/a"><h1 data-tts-read>First article</h1><p data-tts-read>First full paragraph. This is a second sentence with a few additional words that should appear only when speech reaches it.</p><section data-tts-read-root><p>Body text.</p><button data-tts-skip>Skip this.</button></section></main><script>window.bad=true</script>'});
   }
   if(url===origin+"/")return route.fulfill({contentType:"text/html",body:'<!doctype html><link href="/app.css" rel="stylesheet"><div id="root"></div><script src="/app.js"></script>'});
   return route.abort();
  });
  await page.goto(origin+"/");const card=page.getByRole("link",{name:"First article",exact:true});
  await card.hover();await page.waitForTimeout(300);assert.equal(await page.locator("[data-listen-menu]").count(),0,"hover does not open Listen");
  const trigger=page.getByRole("button",{name:"Listen to First article"});
  const [cardBox,triggerBox]=await Promise.all([card.boundingBox(),trigger.boundingBox()]);
  assert.ok(triggerBox.x+triggerBox.width<=cardBox.x+cardBox.width+1&&triggerBox.y+triggerBox.height<=cardBox.y+cardBox.height+1&&triggerBox.y>cardBox.y+cardBox.height/2,"bottom-right trigger");
  await trigger.click();const menu=page.locator("[data-listen-menu]");await menu.waitFor();
  assert.equal(fetches,0);assert.deepEqual(await page.evaluate(()=>window.spoken),[]);
  await menu.getByRole("button",{name:"Voice"}).click();await page.getByRole("listbox",{name:"Voice"}).waitFor();
  assert.equal(await menu.locator("select").count(),0,"uses styled dropdown, not native select");
  await page.getByPlaceholder("Search voices…").fill("Auto");
  await page.getByRole("option",{name:/Auto/}).click();assert.equal(await menu.count(),1,"selecting a portaled option keeps parent menu open");
  await page.getByRole("button",{name:"Start listening"}).click();
  const dock=page.locator("[data-persistent-reader]");await dock.waitFor();
  await page.waitForFunction(()=>window.spoken.length===1);
  assert.equal(fetches,1);assert.equal(await page.evaluate(()=>window.bad),undefined);
  assert.equal(await page.locator("[data-reader-transcript] p").innerText(),"First article");
  const returnLink=dock.getByRole("link",{name:/click to return to source/i});
  await returnLink.hover();
  const returnBox=await returnLink.boundingBox(),headerBox=await page.locator("[data-reader-transcript]").boundingBox();
  assert.ok(returnBox&&headerBox&&returnBox.width<headerBox.width/2,"return link uses fit width, not the full row");
  await page.waitForFunction(()=>{
    const r=document.querySelector("[data-custom-cursor-ring]")?.getBoundingClientRect(),a=document.querySelector('a[data-cursor="Return to source"]')?.getBoundingClientRect();
    return r&&a&&Math.abs(r.width-a.width)<2&&Math.abs(r.height-a.height)<2;
  });
  await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector("[data-reader-transcript] [role=tooltip]")).opacity)>0.9);
  assert.equal(await dock.getByRole("tooltip").innerText(),"Click to return to source");
  await dock.getByRole("button",{name:"Collapse transcript"}).click();
  assert.equal(await page.locator("[data-reader-caption]").count(),0,"caption independently collapsed");
  await dock.getByRole("button",{name:"Expand transcript"}).click();
  await page.locator("[data-reader-caption]").waitFor();
  const beforeMinimize=await page.evaluate(()=>({spoken:window.spoken.length,cancelled:window.cancelled}));
  await dock.getByRole("button",{name:"Minimize audio player"}).click();
  const mini=page.getByRole("button",{name:"Expand audio player"});await mini.waitFor();
  assert.equal(await dock.count(),0,"full dock replaced by compact button");
  assert.deepEqual(await page.evaluate(()=>({spoken:window.spoken.length,cancelled:window.cancelled})),beforeMinimize,"minimizing does not interrupt speech");
  // Crossing the scroll-to-top threshold should move the existing compact
  // player smoothly, without remounting it or disturbing the audio session.
  await page.evaluate(()=>{document.body.style.minHeight="2200px";});
  await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector("[data-minimized-reader]")).opacity)>0.99);
  const bottom=()=>mini.evaluate(el=>parseFloat(getComputedStyle(el).bottom));
  assert.equal(await bottom(),24);
  for(const [scrollY,from,to] of [[500,24,84],[0,84,24]]){
    const frames=await page.evaluate(async scrollY=>{
      const el=document.querySelector("[data-minimized-reader]");
      window.scrollTo({top:scrollY,behavior:"instant"});
      const samples=[];
      for(let i=0;i<24;i++){await new Promise(requestAnimationFrame);samples.push(parseFloat(getComputedStyle(el).bottom));}
      return samples;
    },scrollY);
    assert.ok(frames.some(value=>value>Math.min(from,to)+1&&value<Math.max(from,to)-1),"compact player slides through intermediate positions");
    await page.waitForFunction(to=>Math.abs(parseFloat(getComputedStyle(document.querySelector("[data-minimized-reader]")).bottom)-to)<0.1,to);
  }
  assert.deepEqual(await page.evaluate(()=>({spoken:window.spoken.length,cancelled:window.cancelled})),beforeMinimize,"scroll movement does not interrupt speech");
  await page.evaluate(()=>{document.body.style.minHeight="";});
  await mini.click();await dock.waitFor();
  await page.evaluate(()=>window.currentUtterance.onend());
  await page.waitForFunction(()=>window.spoken.length===2);
  await page.waitForFunction(()=>document.querySelector("[data-reader-caption]")?.textContent==="First full paragraph.");
  const track=page.locator("[data-reader-timeline-fill]");
  const range=dock.getByRole("slider",{name:"Reading progress"});
  await range.hover();
  await page.waitForFunction(()=>{
    const ring=document.querySelector("[data-custom-cursor-ring]"),pill=document.querySelector("[data-reader-progress-pill]");
    if(!ring||!pill)return false;const r=ring.getBoundingClientRect(),p=pill.getBoundingClientRect();
    return Math.abs(r.width-p.width)<2&&Math.abs(r.height-p.height)<2&&Math.abs(r.x-p.x)<2&&Math.abs(r.y-p.y)<2;
  });
  await range.focus();
  assert.equal(await page.locator("[data-reader-timeline]").evaluate(el=>getComputedStyle(el).outlineStyle),"none","focused scrubber has no additional outline");
  const dot=await page.locator("[data-custom-cursor-dot]").boundingBox(),trackBox=await range.boundingBox();
  assert.ok(dot&&trackBox&&Math.abs(dot.x+dot.width/2-trackBox.x-trackBox.width/2)<2,"inner dot follows the timeline pointer");
  const speed=dock.getByRole("button",{name:"Playback speed"});await speed.hover();
  await page.waitForFunction(()=>{
    const r=document.querySelector("[data-custom-cursor-ring]")?.getBoundingClientRect(),b=document.querySelector('button[aria-label="Playback speed"]')?.getBoundingClientRect();
    return r&&b&&Math.abs(r.width-b.width)<2&&Math.abs(r.height-b.height)<2;
  });

  assert.ok((await track.evaluate(el=>parseFloat(getComputedStyle(el).borderTopLeftRadius)))>0,"timeline fill has round corners");
  const captionMotion=await page.evaluate(async()=>{
    const line=document.querySelector("[data-reader-caption-line]");
    const yOf=el=>new DOMMatrix(getComputedStyle(el).transform).m42;
    window.currentUtterance.onboundary({charIndex:window.currentUtterance.text.indexOf("second")});
    const frames=[];
    for(let i=0;i<35;i++){
      await new Promise(requestAnimationFrame);
      const el=document.querySelector("[data-reader-caption-line]");
      if(el)frames.push({outgoing:el===line,y:yOf(el),blur:getComputedStyle(el).filter});
    }
    return frames;
  });
  assert.ok(captionMotion.some(f=>f.outgoing&&f.y< -1&&f.blur!=="blur(0px)"),"old sentence lifts and blurs");
  assert.ok(captionMotion.some(f=>!f.outgoing&&f.y>1&&f.blur!=="blur(0px)"),"new sentence rises and sharpens");
  await page.waitForFunction(()=>document.querySelector("[data-reader-caption] mark")?.textContent==="second");
  assert.ok((await page.locator("[data-reader-caption]").innerText()).startsWith("This is a second sentence"),"caption advances to next spoken line");
  await page.evaluate(()=>{window.captionLine=document.querySelector("[data-reader-caption-line]");window.currentUtterance.onboundary({charIndex:window.currentUtterance.text.indexOf("sentence")});});
  await page.waitForFunction(()=>document.querySelector("[data-reader-caption] mark")?.textContent==="sentence");
  assert.ok(await page.evaluate(()=>window.captionLine===document.querySelector("[data-reader-caption-line]")),"word highlights do not restart sentence animation");
  await page.evaluate(()=>window.currentUtterance.onboundary({charIndex:window.currentUtterance.text.indexOf("second")}));
  const spoken=await page.evaluate(()=>window.spoken.length);
  const canceledBeforeNavigation=await page.evaluate(()=>window.cancelled);
  await page.getByRole("button",{name:"First",exact:true}).click();
  await page.waitForURL(origin+"/blogs/a");assert.equal(await page.locator("[data-reader-transcript]").count(),0);assert.equal(await dock.count(),1);
  await page.getByRole("button",{name:"Second",exact:true}).click();
  await page.waitForURL(origin+"/blogs/b");await page.locator("[data-reader-transcript]").waitFor();assert.equal(await page.evaluate(()=>window.spoken.length),spoken);
  assert.equal(await page.evaluate(()=>window.cancelled),canceledBeforeNavigation,"unmounting a detail reader does not cancel the persistent speech");
  await dock.getByRole("button",{name:"Pause reading"}).click();
  await dock.getByRole("button",{name:"Resume reading"}).click();
  await page.waitForFunction(n=>window.spoken.length===n+1,spoken);
  assert.ok((await page.evaluate(()=>window.spoken.at(-1))).startsWith("second sentence"));
  await page.getByRole("button",{name:"Stop and close reader"}).click();await dock.waitFor({state:"detached"});
  assert.equal(fetches,1);

  // Deterministic AI playback clock: caption and word highlight advance even
  // though real Kokoro audio has no native word boundary events.
  await page.getByRole("button",{name:"Home",exact:true}).click();
  await trigger.waitFor();await trigger.click();
  await menu.getByRole("button",{name:"Voice"}).click();
  await page.getByPlaceholder("Search voices…").fill("Test AI");
  await page.getByRole("option",{name:/Test AI/}).click();
  await menu.getByRole("button",{name:"Start listening"}).click();
  await page.waitForFunction(()=>window.__activeSource&&document.querySelector("[data-reader-caption]")?.textContent==="First article");
  await page.evaluate(()=>{window.__audioTime=10;window.__activeSource.onended();});
  await page.waitForFunction(()=>document.querySelector("[data-reader-caption]")?.textContent==="First full paragraph.");
  await page.waitForTimeout(200);
  await page.evaluate(()=>{window.__audioTime=17;});
  await page.waitForFunction(()=>document.querySelector("[data-reader-caption] mark")?.textContent!=="First"&&document.querySelector("[data-reader-caption]")?.textContent?.includes("second sentence"));
  await page.getByRole("button",{name:"First",exact:true}).click();
  await page.waitForURL(origin+"/blogs/a");
  await page.waitForFunction(()=>CSS.highlights?.has("tts-word")&&!CSS.highlights?.has("tts-segment"));
  assert.equal(await page.locator("[data-reader-transcript]").count(),0);
  await page.getByRole("button",{name:"Stop and close reader"}).click();await dock.waitFor({state:"detached"});

  // The small card and card-menu fit mobile, and the glass-pill timeline
  // stays within the dock even on a narrow viewport.
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button",{name:"Home",exact:true}).click();await trigger.waitFor();await trigger.click();
  const bounds=await menu.boundingBox();
  assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=390&&bounds.y>=0&&bounds.y+bounds.height<=844);
  await menu.getByRole("button",{name:"Voice"}).click();
  const voiceList=page.locator(".listen-card-dropdown");
  await voiceList.waitFor();await page.waitForTimeout(300);
  const voiceBox=await voiceList.boundingBox();
  assert.ok(voiceBox&&voiceBox.x>=0&&voiceBox.x+voiceBox.width<=390&&voiceBox.y>=0&&voiceBox.y+voiceBox.height<=844,"dropdown stays inside mobile viewport");
  if(process.env.LISTEN_SCREENSHOTS)await page.screenshot({path:process.env.LISTEN_SCREENSHOTS+"/mobile-voice.png"});
  await page.getByRole("option",{name:/Auto/}).click();await menu.getByRole("button",{name:"Start listening"}).click();
  await dock.waitFor();
  const dockBox=await dock.boundingBox(),timelineBox=await page.locator("[data-reader-timeline]").boundingBox(),stopBox=await dock.getByRole("button",{name:"Stop and close reader"}).boundingBox();
  assert.ok(dockBox&&timelineBox&&stopBox&&stopBox.x+stopBox.width<=390&&timelineBox.width>=32,"controls fit on mobile");
  if(process.env.LISTEN_SCREENSHOTS)await page.screenshot({path:process.env.LISTEN_SCREENSHOTS+"/mobile-dock.png"});
  await dock.getByRole("button",{name:"Minimize audio player"}).click();await mini.waitFor();
  const miniBox=await mini.boundingBox();assert.ok(miniBox&&miniBox.x<30&&miniBox.y>760&&miniBox.y+miniBox.height<=844,"mobile player sits in lower-left");
  await mini.click();await dock.waitFor();
  await dock.getByRole("slider",{name:"Reading progress"}).click();
  assert.equal(await page.locator("[data-reader-timeline]").evaluate(el=>getComputedStyle(el).outlineStyle),"none","mouse scrubbing does not leave an outline");
  await dock.getByRole("button",{name:"Stop and close reader"}).click();
 }finally{await browser.close()}
});
