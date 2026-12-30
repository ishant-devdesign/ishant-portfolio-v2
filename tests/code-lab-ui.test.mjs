import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { readFile, readdir } from "node:fs/promises";

let browser, css, script;
const url = "http://code-lab.local/";
before(async () => {
  const compiled = await build({
    entryPoints: ["tests/fixtures/code-lab-page.tsx"], bundle: true, platform: "browser",
    format: "iife", jsx: "automatic", write: false,
    define: {"process.env.NODE_ENV": '"production"'},
  });
  const cssFiles = (await readdir(".next/static/chunks")).filter(file => file.endsWith(".css"));
  css = (await Promise.all(cssFiles.map(file => readFile(".next/static/chunks/" + file, "utf8")))).join("\n");
  script = compiled.outputFiles[0].contents;
  browser = await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM || undefined, headless:true,args:["--no-sandbox"]});
});
after(async()=>{await browser?.close();});
test("edit files, rename, change modes, run, resize and use public controls",async()=>{
  const page=await browser.newPage({viewport:{width:1280,height:1000}});
  page.setDefaultTimeout(10000);
  // The fixture is routed on a synthetic HTTP origin; capture the exact string
  // sent to the Clipboard API without relying on host OS clipboard permissions.
  await page.addInitScript(() => Object.defineProperty(navigator,"clipboard",{
    configurable:true, value:{writeText:async text=>{window.__codeLabCopied = text;}},
  }));
  page.on("pageerror", error=>console.error("Fixture page:",error.message));
  await page.route("http://code-lab.local/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if(path === "/") await route.fulfill({contentType:"text/html",body:'<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body style="background:#08090b;color:white;margin:0"><div id="root"></div><script src="/app.js"></script></body></html>'});
    else if(path === "/style.css") await route.fulfill({contentType:"text/css",body:css});
    else if(path === "/app.js") await route.fulfill({contentType:"text/javascript",body:Buffer.from(script)});
    else if(["/code-lab/web.js","/code-lab/sql.js"].includes(path)) await route.fulfill({contentType:"text/javascript",body:await readFile("public" + path)});
    else await route.fulfill({status:404,body:""});
  });
  try {
    await page.goto(url);
    await page.frameLocator("iframe").getByRole("button",{name:"Count: 0"}).click();
    await page.frameLocator("iframe").getByRole("button",{name:"Count: 1"}).waitFor();
    assert.equal(await page.locator("[data-code-lab-shell]").count(), 1);
    assert.equal(await page.getByRole("button",{name:"Split",exact:true}).getAttribute("aria-pressed"),"true");
    assert.equal(await page.getByRole("button",{name:"Both",exact:true}).getAttribute("aria-pressed"),"false");
    await page.getByRole("button",{name:"Duplicate block"}).waitFor();
    await page.getByRole("button",{name:"Delete block"}).waitFor();
    await page.getByRole("button",{name:"File language"}).click();
    await page.getByPlaceholder("Search languages…").fill("tsx");
    await page.getByRole("option",{name:/TSX/}).click();
    await page.getByRole("button",{name:"Manage files"}).click();
    await page.getByRole("textbox",{name:"Virtual file path"}).fill("src/helpers.ts");
    await page.getByRole("button",{name:"Add",exact:true}).click();
    await page.getByRole("textbox",{name:"Code in src/helpers.ts"}).fill("export const answer = 42;");
    await page.getByRole("textbox",{name:"Virtual file path"}).fill("src/math.ts");
    await page.getByRole("button",{name:"Rename selected"}).click();
    await page.getByRole("textbox",{name:"Code in src/math.ts"}).waitFor();
    assert.equal(await page.getByRole("textbox",{name:"Code in src/math.ts"}).inputValue(),"export const answer = 42;");
    await page.getByRole("textbox",{name:"Code in src/math.ts"}).fill("export const answer=42");
    await page.getByRole("button",{name:"Format code"}).click();
    await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Code in src/math.ts"]')?.value === "export const answer = 42;\n");
    const mathEditor = page.getByRole("textbox",{name:"Code in src/math.ts"});
    await mathEditor.fill("export const answer=42");
    await mathEditor.press("End");
    await mathEditor.press("Enter");
    assert.equal(await mathEditor.inputValue(), "export const answer=42\n", "the disabled switch keeps native edits unformatted");
    await page.getByRole("button",{name:"Auto-format: Off"}).click();
    await mathEditor.fill("export const answer=42");
    await mathEditor.press("End");
    await mathEditor.press("Enter");
    await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Code in src/math.ts"]')?.value === "export const answer = 42;\n");
    assert.deepEqual(await mathEditor.evaluate(el=>[el.selectionStart,el.selectionEnd]), ["export const answer = 42;\n".length,"export const answer = 42;\n".length]);
    await mathEditor.press("Enter");
    await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Code in src/math.ts"]')?.value === "export const answer = 42;\n\n");
    await mathEditor.fill("function run(){}");
    await mathEditor.press("End");
    await mathEditor.press("ArrowLeft");
    await mathEditor.press("Enter");
    await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Code in src/math.ts"]')?.value === "function run() {\n  \n}\n");
    assert.equal(await mathEditor.evaluate(el=>el.selectionStart), "function run() {\n  ".length);
    await mathEditor.pressSequentially("return 1");
    assert.equal(await mathEditor.inputValue(), "function run() {\n  return 1\n}\n", "typing continues at the new indented line");
    await mathEditor.fill("export const answer =");
    await mathEditor.press("End");
    await mathEditor.press("Enter");
    await page.getByRole("button",{name:"Format code"}).waitFor({state:"visible"});
    assert.equal(await mathEditor.inputValue(), "export const answer =\n", "incomplete syntax remains editable");
    await mathEditor.fill("export const answer=43");
    await page.getByRole("button",{name:"Open file src/App.tsx"}).click();
    await page.getByRole("button",{name:"Open file src/math.ts"}).click();
    await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Code in src/math.ts"]')?.value === "export const answer = 43;\n");
    await page.getByRole("button",{name:"Auto-format: On"}).click();
    await page.getByRole("button",{name:"Entry file",exact:true}).click();
    await page.getByRole("option",{name:"src/App.tsx",exact:true}).click();
    await page.getByRole("button",{name:"Remove selected"}).click();
    await page.getByRole("button",{name:"Manage files"}).click();
    await page.getByRole("button",{name:"Open file src/theme.css"}).click();
    await page.getByRole("textbox",{name:"Code in src/theme.css"}).waitFor();
    await page.getByRole("button",{name:"Open file src/App.tsx"}).click();
    await page.getByRole("button",{name:"Explorer"}).click();
    await page.getByRole("button",{name:"Mobile viewport"}).click();
    assert.ok(await page.locator("iframe").evaluate(el=>el.clientWidth)<=390);
    await page.getByRole("button",{name:"Desktop viewport"}).click();
    const heightSlider = page.getByRole("slider",{name:"Preview height"});
    const codeViewport = page.locator("[data-code-lab-viewport]");
    const assertLinkedHeight = async height => {
      assert.equal(await page.locator("iframe").evaluate(el=>el.clientHeight),height);
      assert.equal(await codeViewport.evaluate(el=>el.clientHeight),height,"Split links the actual code viewport to the preview height");
    };
    const heightButton=page.getByRole("button",{name:"Adjust height"});
    const layoutGroup=page.getByRole("group",{name:"Code lab layout"});
    const openHeight=async()=>{
      await heightButton.scrollIntoViewIfNeeded();
      await heightButton.hover();
      await heightSlider.waitFor();
      await page.waitForFunction(()=>document.querySelector('[data-height-rail]')?.getBoundingClientRect().width > 40);
    };
    const closeHeight=async()=>{
      if(await heightSlider.count())await heightSlider.press("Escape");
      await page.mouse.move(0,0);
      await layoutGroup.waitFor({state:"visible"});
    };
    const setHeight=async value=>{
      await openHeight();
      await heightSlider.press("Home");
      for(let n=160;n<value;n+=20)await heightSlider.press("ArrowRight");
      assert.equal(await heightSlider.getAttribute("aria-valuenow"),String(value));
    };
    const compact=await page.evaluate(()=>{
      const height=document.querySelector('[data-height-capsule]');
      const both=[...document.querySelectorAll('button')].find(el=>el.textContent.trim()==="Both");
      const style=el=>{const c=getComputedStyle(el);return [c.backgroundColor,c.borderColor,c.borderRadius,c.color,el.getBoundingClientRect().height]};
      return {height:style(height),both:style(both),text:height.textContent.trim()};
    });
    assert.equal(compact.text,"Height");
    assert.deepEqual(compact.height,compact.both,"compact Height matches neighboring inactive layout button");
    const assertFullRegion=async()=>{
      await page.waitForFunction(()=>{
        const region=document.querySelector('[data-height-layout-region]').getBoundingClientRect();
        const capsule=document.querySelector('[data-height-capsule]').getBoundingClientRect();
        return Math.abs(region.right-capsule.right)<=1;
      });
      const geometry=await page.evaluate(()=>{
        const region=document.querySelector('[data-height-layout-region]').getBoundingClientRect();
        const capsule=document.querySelector('[data-height-capsule]').getBoundingClientRect();
        const fullscreen=document.querySelector('button[aria-label="Fullscreen"],button[aria-label="Exit fullscreen"]').getBoundingClientRect();
        return {region:{x:region.x,right:region.right},capsule:{x:capsule.x,right:capsule.right,y:capsule.y,bottom:capsule.bottom},fullscreen:{x:fullscreen.x,y:fullscreen.y}};
      });
      assert.ok(Math.abs(geometry.region.x-geometry.capsule.x)<=1);
      assert.ok(Math.abs(geometry.region.right-geometry.capsule.right)<=1,"expanded slider ends exactly at layout region's right edge");
      assert.ok(geometry.capsule.right<=geometry.fullscreen.x+1||geometry.capsule.bottom<=geometry.fullscreen.y+1,"fullscreen never overlapped");
    };
    await openHeight();
    await assertFullRegion();
    assert.equal(await layoutGroup.isVisible(),false);
    await setHeight(400);
    await assertLinkedHeight(400);
    const capsule=await heightSlider.evaluate(el=>{
      const outer=el.closest('[data-height-capsule]');
      const rail=el.querySelector('[data-height-rail]');
      return {cursor:outer.hasAttribute('data-cursor'),track:getComputedStyle(rail).height,classes:outer.className};
    });
    assert.equal(capsule.cursor,true);
    assert.equal(capsule.track,'6px');

    assert.match(capsule.classes,/bg-black\/55/);
    const before=await heightSlider.boundingBox();
    await page.mouse.move(before.x+before.width/2,before.y+before.height/2);
    await page.waitForFunction(()=>{
      const orb=document.querySelector('[class*="z-[999998]"]');
      const capsule=document.querySelector('[data-height-capsule]');
      return orb&&capsule&&Math.abs(orb.getBoundingClientRect().width-capsule.getBoundingClientRect().width)<8;
    });
    await heightSlider.press("ArrowRight");
    await assertLinkedHeight(420);
    assert.ok(Math.abs((await heightSlider.boundingBox()).y-before.y)<=1);
    await page.mouse.move(before.x+before.width/2,before.y+before.height/2);
    await page.mouse.down();
    const dotTarget={x:Math.round(before.x+before.width*.8),y:Math.round(before.y+before.height/2)};
    await page.mouse.move(dotTarget.x,dotTarget.y,{steps:6});
    await page.waitForFunction(({x,y})=>{
      const dot=document.querySelector('[class*="z-[999999]"]').getBoundingClientRect();
      return Math.abs(dot.x-x)<3&&Math.abs(dot.y-y)<3;
    },dotTarget);
    await page.mouse.move(before.x+before.width+30,before.y+before.height/2,{steps:6});
    await page.mouse.up();
    assert.equal(await heightSlider.getAttribute('aria-valuenow'),'700');
    await assertLinkedHeight(700);
    await closeHeight();
    await page.getByRole("button",{name:"Both",exact:true}).click();
    const standaloneAdminHeight=await codeViewport.evaluate(el=>el.clientHeight);
    for(const value of [160,400,700]){
      await setHeight(value);
      assert.equal(await page.locator("iframe").evaluate(el=>el.clientHeight),value);
      assert.equal(await codeViewport.evaluate(el=>el.clientHeight),standaloneAdminHeight);
    }
    await closeHeight();
    await page.getByRole("button",{name:"Code",exact:true}).click();
    assert.equal(await heightButton.count(),0);
    await page.getByRole("button",{name:"Split",exact:true}).click();
    await assertLinkedHeight(700);
    await page.setViewportSize({width:390,height:844});
    await setHeight(160);
    await assertLinkedHeight(160);
    await assertFullRegion();
    const mobileBox=await heightSlider.boundingBox();
    assert.ok(mobileBox.x>=0&&mobileBox.x+mobileBox.width<=390);
    await closeHeight();
    // CDP touch gestures cover the same mobile pointer events as real devices,
    // including a tap after a drag where Chrome may suppress a synthetic click.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
    const touch=async (type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
    await heightButton.scrollIntoViewIfNeeded();
    const icon=await heightButton.boundingBox();
    await touch("touchStart",icon.x+icon.width/2,icon.y+icon.height/2);
    await touch("touchEnd");
    await heightSlider.waitFor();
    await page.waitForFunction(()=>document.querySelector('[data-height-rail]')?.getBoundingClientRect().width>40);
    const track=await heightSlider.boundingBox();
    await touch("touchStart",track.x+track.width/2,track.y+track.height/2);
    await touch("touchMove",track.x+track.width-1,track.y+track.height/2);
    await touch("touchEnd");
    await page.waitForFunction(()=>document.querySelector('[role=slider]')?.getAttribute("aria-valuenow")==="700");
    await assertLinkedHeight(700);
    await touch("touchStart",icon.x+icon.width/2,icon.y+icon.height/2);
    await touch("touchEnd");
    await layoutGroup.waitFor({state:"visible"});
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:false});
    await cdp.detach();
    await page.setViewportSize({width:1280,height:1000});
    await setHeight(400);
    await closeHeight();
    await page.getByTitle("Run or reset preview").click();
    await page.frameLocator("iframe").getByRole("button",{name:"Count: 0"}).waitFor();
    await page.getByRole("button",{name:"Public view"}).click();
    assert.equal(await page.getByRole("button",{name:"Duplicate block"}).count(),0);
    for(const value of [160,400,700]){
      await setHeight(value);
      await assertLinkedHeight(value);
    }
    await closeHeight();
    await page.getByRole("button",{name:"Both",exact:true}).click();
    await page.locator("pre").first().waitFor();
    const standalonePublicHeight=await codeViewport.evaluate(el=>el.clientHeight);
    for(const value of [160,400,700]){
      await setHeight(value);
      assert.equal(await page.locator("iframe").evaluate(el=>el.clientHeight),value);
      assert.equal(await codeViewport.evaluate(el=>el.clientHeight),standalonePublicHeight);
    }
    await closeHeight();
    await page.getByRole("button",{name:"Code",exact:true}).click();
    assert.equal(await heightButton.count(),0);
    await page.getByRole("button",{name:"Split",exact:true}).click();
    await setHeight(400);
    await assertLinkedHeight(400);
    await closeHeight();
    if(await page.evaluate(()=>document.fullscreenEnabled)){
      await page.getByRole("button",{name:"Fullscreen",exact:true}).click();
      await page.waitForFunction(()=>!!document.fullscreenElement);
      assert.equal(await heightButton.count(),0);
      assert.ok(await codeViewport.evaluate(el=>el.clientHeight)>400);
      assert.ok(await page.locator("iframe").evaluate(el=>el.clientHeight)>400);
      await page.getByRole("button",{name:"Both",exact:true}).click();
      await openHeight();
      await heightSlider.press("Home");
      const smaller=await codeViewport.evaluate(el=>el.clientHeight);
      await heightSlider.press("End");
      assert.ok(await codeViewport.evaluate(el=>el.clientHeight)<smaller);
      assert.ok(await codeViewport.evaluate(el=>el.clientHeight)>100);
      await closeHeight();
      await page.getByRole("button",{name:"Split",exact:true}).click();
      await page.getByRole("button",{name:"Exit fullscreen"}).click();
      await page.waitForFunction(()=>!document.fullscreenElement);
      await assertLinkedHeight(400);
    }
    await page.getByRole("button",{name:"Wrap: On"}).click();
    await page.getByRole("button",{name:"Wrap: Off"}).click();
    await page.getByRole("button",{name:"src/theme.css",exact:true}).click();
    await page.locator("pre").first().waitFor();
    assert.match(await page.locator("pre").first().innerText(), /example/);
    assert.match(await page.locator("pre").first().innerText(), /padding: 28px/);
    await page.getByRole("button",{name:"Preview",exact:true}).click();
    assert.equal(await page.getByRole("button",{name:"Copy",exact:true}).count(),0);
    await page.getByRole("button",{name:"Both",exact:true}).click();
    await page.getByRole("button",{name:"src/App.tsx",exact:false}).click();
    await page.getByRole("button",{name:"Split",exact:true}).click();
    const longRow = page.locator("pre [data-code-lab-line]").filter({hasText:"WRAP_GUTTER_"});
    await longRow.waitFor();
    const rowGeometry = async () => longRow.evaluate(row => {
      const gutter = row.querySelector(".react-syntax-highlighter-line-number");
      const rect = row.getBoundingClientRect();
      const number = gutter.getBoundingClientRect();
      const codeX = rect.x+parseFloat(getComputedStyle(row).paddingInlineStart);
      const walker = document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
      const fragments = [];
      let codeText = "";
      for (let node=walker.nextNode();node;node=walker.nextNode()) {
        if (gutter.contains(node)) continue;
        codeText+=node.textContent;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const part of range.getClientRects()) if (part.width>0) fragments.push({x:part.x,y:part.y});
      }
      const firstY = Math.min(...fragments.map(part=>part.y));
      return {codeX,gutterRight:number.right,gutterSelect:getComputedStyle(gutter).userSelect,codeText,
        fragments, continuations:fragments.filter(part=>part.y>firstY+2)};
    });
    const wrapped = await rowGeometry();
    assert.ok(wrapped.continuations.length>=1,"a deliberately long token wraps in public Split view");
    assert.ok(wrapped.gutterRight<=wrapped.codeX+1,"the number's fixed gutter ends before the code column");
    assert.ok(wrapped.continuations.every(part=>part.x>=wrapped.codeX-1),"wrapped continuations never enter the line-number gutter");
    assert.ok(wrapped.continuations.some(part=>Math.abs(part.x-wrapped.codeX)<=2),"continuations align to the code column");
    assert.ok(wrapped.codeText.startsWith("  // WRAP_GUTTER_"),"original indentation is retained");
    assert.equal(wrapped.gutterSelect,"none","line numbers are excluded from normal text selection");
    const selected = await longRow.evaluate(row=>{
      const gutter = row.querySelector(".react-syntax-highlighter-line-number");
      const range = document.createRange();
      range.setStartAfter(gutter);range.setEnd(row,row.childNodes.length);
      const selection = window.getSelection();selection.removeAllRanges();selection.addRange(range);
      const text=selection.toString();selection.removeAllRanges();return text;
    });
    assert.equal(selected,wrapped.codeText.replace(/\n$/, ""));
    assert.ok(await page.locator("pre").first().evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    await page.getByRole("button",{name:"Copy",exact:true}).click();
    const copied = await page.evaluate(()=>window.__codeLabCopied);
    assert.ok(copied.includes(wrapped.codeText.trimEnd()),"Copy retains the full original token and indentation");
    const logicalLines = copied.split("\n").length;
    const rows = page.locator("pre [data-code-lab-line]");
    assert.equal(await rows.count(),logicalLines,"each logical source line gets exactly one number");
    const numbers = await rows.locator(".react-syntax-highlighter-line-number").allTextContents();
    assert.deepEqual(numbers,Array.from({length:logicalLines},(_,index)=>String(index+1)));
    await page.getByText(`${logicalLines} lines · TSX`,{exact:true}).waitFor();
    await page.getByRole("button",{name:"Wrap: On"}).click();
    assert.equal((await rowGeometry()).continuations.length,0,"Wrap Off keeps the long token on one line");
    assert.ok(await page.locator("pre").first().evaluate(el=>el.scrollWidth>el.clientWidth+2),"unwrapped code scrolls horizontally");
    assert.equal(await rows.count(),logicalLines);
    await page.getByRole("button",{name:"Wrap: Off"}).click();
    assert.ok((await rowGeometry()).continuations.length>=1);
    await page.screenshot({path:"/tmp/code-lab-desktop.png",fullPage:true});
    await page.getByRole("button",{name:"Split",exact:true}).click();
    await page.setViewportSize({width:390,height:844});
    await page.locator("iframe").scrollIntoViewIfNeeded();
    await page.frameLocator("iframe").getByRole("button",{name:"Count: 0"}).waitFor();
    await page.screenshot({path:"/tmp/code-lab-mobile.png",fullPage:true});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
    assert.ok(await page.locator("pre").first().evaluate(el=>el.scrollWidth <= el.clientWidth+2), "wrapped code should not scroll horizontally");
  } catch(error) { await page.screenshot({path:"/tmp/code-lab-ui-failure.png",fullPage:true}); console.log((await page.locator("body").innerText()).slice(0,2500)); throw error; } finally {await page.close();}
});
