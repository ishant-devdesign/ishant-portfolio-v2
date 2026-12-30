import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";
import { resolve } from "node:path";

test("rainbow formatting flows without jumping and preserves normal wrapping", async () => {
  const result = await build({stdin:{contents:`
    import React from "react";
    import {createRoot} from "react-dom/client";
    import {InlineContentRenderer} from "@/components/content/inline-content-renderer";
    createRoot(document.getElementById("root")).render(<main style={{width:190,paddingTop:750,minHeight:1600,fontSize:20,lineHeight:1.6}}>
      <InlineContentRenderer text="Before @@A colorful **bold** phrase with several words@@ after."/>
    </main>);
  `,resolveDir:process.cwd(),loader:"tsx"},bundle:true,write:false,format:"iife",jsx:"automatic"});
  const cssPath=resolve("src/app/globals.css");
  const css=(await postcss([tailwindcss({base:process.cwd()})]).process(await readFile(cssPath,"utf8"),{from:cssPath})).css;
  const browser=await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM,headless:true,args:["--no-sandbox"]});
  try{
    const page=await browser.newPage({viewport:{width:400,height:500}});
    await page.route("https://rainbow.test/**",route=>route.fulfill({contentType:route.request().url().endsWith(".js")?"application/javascript":route.request().url().endsWith(".css")?"text/css":"text/html",body:route.request().url().endsWith(".js")?result.outputFiles[0].text:route.request().url().endsWith(".css")?css:'<!doctype html><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script>'}));
    await page.goto("https://rainbow.test/");
    const rainbow=page.locator(".inline-rainbow-pop");
    await rainbow.waitFor();
    assert.equal(await rainbow.textContent(),"A colorful bold phrase with several words");
    assert.equal(await rainbow.locator("strong").textContent(),"bold");
    assert.equal(await rainbow.locator("span").count(),0,"no letter splitting or confetti");
    assert.equal(await rainbow.evaluate(el=>getComputedStyle(el).animationPlayState),"paused");
    await page.evaluate(()=>window.scrollTo({top:650,behavior:"instant"}));
    await page.waitForFunction(()=>document.querySelector(".inline-rainbow-pop")?.getAttribute("data-rainbow-active")==="true");
    const info=()=>rainbow.evaluate(el=>({position:getComputedStyle(el).backgroundPosition,transform:getComputedStyle(el).transform,rects:el.getClientRects().length,state:getComputedStyle(el).animationPlayState}));
    const before=await info();await page.waitForTimeout(350);const after=await info();
    assert.notEqual(before.position,after.position,"gradient flows");
    assert.equal(after.transform,"none","text does not jump or scale");
    assert.ok(after.rects>1,"phrase can wrap across lines");
    await page.emulateMedia({reducedMotion:"reduce"});
    assert.equal(await rainbow.evaluate(el=>getComputedStyle(el).animationName),"none","reduced motion uses static gradient");
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
    await page.waitForFunction(()=>document.querySelector(".inline-rainbow-pop")?.getAttribute("data-rainbow-active")==="false");
    assert.equal(await rainbow.evaluate(el=>getComputedStyle(el).animationPlayState),"paused");
  }finally{await browser.close();}
});
