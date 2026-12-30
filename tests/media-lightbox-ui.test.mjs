import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { readFile, readdir } from "node:fs/promises";

test("archive videos end on the same card, replay, and navigate only on request", async () => {
  const bundle = await build({
    stdin: {
      contents: `
        import React, { useState } from "react";
        import { createRoot } from "react-dom/client";
        import { MediaLightbox } from "@/components/shared/media-lightbox";
        const items = [
          { id:"first", type:"video", url:"/first.webm", title:"First test video" },
          { id:"second", type:"video", url:"/second.webm", title:"Second test video" },
          { id:"third", type:"image", url:"/third.svg", title:"Third test image" },
        ];
        function Fixture() {
          const [index,setIndex]=useState(0);
          return <><button onClick={()=>setIndex(0)}>Open archive</button><MediaLightbox items={items} activeIndex={index} onChangeIndex={setIndex} onClose={()=>setIndex(null)}/></>;
        }
        createRoot(document.getElementById("root")).render(<Fixture />);
      `,
      resolveDir:process.cwd(),loader:"tsx",
    },
    bundle:true,write:false,platform:"browser",format:"iife",jsx:"automatic",
    define:{"process.env.NODE_ENV":'"production"',"process.env":"{}"},
  });
  const cssFiles=(await readdir(".next/static/chunks")).filter(name=>name.endsWith(".css"));
  const css=(await Promise.all(cssFiles.map(name=>readFile(".next/static/chunks/"+name,"utf8")))).join("\n");
  const clip=await readFile("tests/fixtures/media-end-test.webm");
  const browser=await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM||undefined,headless:true,args:["--no-sandbox"]});
  try {
    for (const viewport of [{width:1280,height:800},{width:390,height:844}]) {
      const page=await browser.newPage({viewport,hasTouch:viewport.width<500});
      page.setDefaultTimeout(12000);
      const origin="http://media-lightbox.test";
      await page.route(origin+"/**",async route=>{
        const path=new URL(route.request().url()).pathname;
        if(path==="/")return route.fulfill({contentType:"text/html",body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><div id="root"></div><script src="/app.js"></script>'});
        if(path==="/style.css")return route.fulfill({contentType:"text/css",body:css});
        if(path==="/app.js")return route.fulfill({contentType:"application/javascript",body:Buffer.from(bundle.outputFiles[0].contents)});
        if(path.endsWith(".webm"))return route.fulfill({contentType:"video/webm",body:clip});
        if(path==="/third.svg")return route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="200" height="120" fill="green"/></svg>'});
        return route.fulfill({status:404,body:"Not found"});
      });
      page.on("pageerror", error=>console.error("Fixture:",error.message));
      await page.goto(origin);
      const waitEnded=async (filename,index)=>{
        await page.waitForFunction(filename=>{const v=document.querySelector("video");return v?.currentSrc.endsWith(filename)&&v.ended&&v.paused},filename);
        assert.equal(await page.getByText(index+" / 3",{exact:true}).count(),1);
        const ended=await page.locator("video").evaluate(v=>({duration:v.duration,time:v.currentTime,ended:v.ended,paused:v.paused}));
        assert.ok(ended.ended&&ended.paused&&Math.abs(ended.time-ended.duration)<.1);
        await page.getByRole("button",{name:"Play",exact:true}).waitFor();
      };
      // If the browser disallows autoplay, the ordinary Play control remains
      // available and the user can start the first card manually.
      await page.waitForFunction(()=>document.querySelector("video")?.readyState>=1 || document.querySelector("video")?.error);
      assert.equal(await page.locator("video").evaluate(v=>v.error?.message??null),null,"video fixture must support native playback");
      const video=page.locator("video");
      if(await video.evaluate(v=>v.paused&&!v.ended))await page.getByRole("button",{name:"Play",exact:true}).click();
      await waitEnded("/first.webm",1);
      // Keep the final frame and first card even after more than a render cycle.
      await page.waitForTimeout(150);
      assert.ok(await video.evaluate(v=>v.currentSrc.endsWith("/first.webm")&&v.ended));
      await page.getByRole("button",{name:"Play",exact:true}).click();
      await page.waitForFunction(()=>{const v=document.querySelector("video");return v&&!v.paused&&!v.ended&&v.currentTime<v.duration/2});
      await waitEnded("/first.webm",1);
      await page.getByRole("button",{name:"Next item"}).click();
      await page.waitForFunction(()=>document.querySelector("video")?.currentSrc.endsWith("/second.webm"));
      if(await video.evaluate(v=>v.paused&&!v.ended))await page.getByRole("button",{name:"Play",exact:true}).click();
      await waitEnded("/second.webm",2);
      // End must not advance to the image either.
      assert.equal(await page.getByRole("img",{name:"Third test image"}).count(),0);
      await page.keyboard.press("ArrowRight");
      await page.getByRole("img",{name:"Third test image"}).waitFor();
      assert.equal(await page.getByText("3 / 3",{exact:true}).count(),1);
      await page.getByRole("button",{name:"Previous item"}).click();
      await page.waitForFunction(()=>document.querySelector("video")?.currentSrc.endsWith("/second.webm"));
      await page.keyboard.press("ArrowLeft");
      await page.waitForFunction(()=>document.querySelector("video")?.currentSrc.endsWith("/first.webm"));
      const next=await page.getByRole("button",{name:"Next item"}).boundingBox();
      const prev=await page.getByRole("button",{name:"Previous item"}).boundingBox();
      assert.ok(prev.x>=0&&next.x+next.width<=viewport.width);
      if(viewport.width>500&&await page.evaluate(()=>document.fullscreenEnabled)){
        await page.locator("video").hover();
        await page.getByRole("button",{name:/fullscreen/i}).click();
        await page.waitForFunction(()=>!!document.fullscreenElement);
        if(await video.evaluate(v=>v.paused&&!v.ended))await page.getByRole("button",{name:"Play",exact:true}).click();
        await waitEnded("/first.webm",1);
        await page.getByRole("button",{name:/exit fullscreen/i}).click();
        await page.waitForFunction(()=>!document.fullscreenElement);
        assert.ok(await video.evaluate(v=>v.ended&&v.currentSrc.endsWith("/first.webm")));
      }
      await page.getByRole("button",{name:"Close"}).click();
      assert.equal(await page.locator("video").count(),0);
      await page.close();
    }
  }finally{await browser.close()}
});
