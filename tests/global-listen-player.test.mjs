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
 import {ArticleReader} from "@/components/reader/article-reader";
 import {usePathname} from "next/navigation";
 function Detail({href}) {
  const ref=useRef(null);
  return <main ref={ref} data-detail-ready={href}><h1 data-tts-read>{href==="/blogs/a"?"First article":"Second article"}</h1><p data-tts-read>{href==="/blogs/a"?"First full paragraph.":"Second full paragraph."}</p><ArticleReader containerRef={ref} href={href} title={href==="/blogs/a"?"First article":"Second article"} estimatedMinutes={1}/><section data-tts-read-root><p>Body text.</p></section></main>
 }
 function App(){const path=usePathname();return <ReaderProvider><nav><button onClick={()=>window.go("/")}>Home</button><button onClick={()=>window.go("/blogs/a")}>First</button><button onClick={()=>window.go("/blogs/b")}>Second</button></nav>{path==="/"?<div className="mx-auto w-[350px]"><ListenCard href="/blogs/a" title="First article"><a href="/blogs/a" className="block h-60 rounded-xl border">First article</a></ListenCard></div>:<Detail href={path}/>}<PersistentReaderDock/></ReaderProvider>}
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
 p.onLoad({filter:/.*/,namespace:"kokoro"},()=>({contents:'export const KOKORO_VOICES=[{id:"test-ai",label:"Test AI"}];export function cancelKokoroLoad(){};export async function getKokoro(){throw Error("Not used")};export async function synthesizeSpeech(){throw Error("Not used")}',loader:"js"}));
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
  });
  let fetches=0;
  const origin="https://listen.test";
  await page.route("**/*",route=>{
   const url=route.request().url();
   if(url===origin+"/app.js")return route.fulfill({contentType:"application/javascript",body:out.outputFiles[0].text});
   if(url===origin+"/app.css")return route.fulfill({contentType:"text/css",body:css});
   if(url===origin+"/blogs/a"&&route.request().resourceType()==="fetch"){
    fetches++;
    return route.fulfill({contentType:"text/html",body:'<!doctype html><main data-detail-ready="/blogs/a"><h1 data-tts-read>First article</h1><p data-tts-read>First full paragraph.</p><section data-tts-read-root><p>Body text.</p><button data-tts-skip>Skip this.</button></section></main><script>window.bad=true</script>'});
   }
   if(url===origin+"/")return route.fulfill({contentType:"text/html",body:'<!doctype html><link href="/app.css" rel="stylesheet"><div id="root"></div><script src="/app.js"></script>'});
   return route.abort();
  });
  await page.goto(origin+"/");const card=page.getByRole("link",{name:"First article",exact:true});
  await card.hover();await page.locator("[data-listen-menu]").waitFor();assert.equal(fetches,0);assert.deepEqual(await page.evaluate(()=>window.spoken),[]);
  await page.getByRole("button",{name:"Start listening"}).click();
  const dock=page.locator("[data-persistent-reader]");await dock.waitFor();
  await page.waitForFunction(()=>window.spoken.length===1);
  assert.equal(fetches,1);assert.equal(await page.evaluate(()=>window.bad),undefined);
  assert.equal(await page.locator("[data-reader-transcript] p").innerText(),"First article");
  await page.evaluate(()=>window.currentUtterance.onend());
  await page.waitForFunction(()=>window.spoken.length===2);
  assert.equal(await page.locator("[data-reader-transcript] p").innerText(),"First full paragraph.");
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
  assert.equal(await page.evaluate(()=>window.spoken.at(-1)),"First full paragraph.");
  await page.getByRole("button",{name:"Stop and close reader"}).click();await dock.waitFor({state:"detached"});
  assert.equal(fetches,1);
 }finally{await browser.close()}
});
