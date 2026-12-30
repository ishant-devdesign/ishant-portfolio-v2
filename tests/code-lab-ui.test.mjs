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
    await heightSlider.scrollIntoViewIfNeeded();
    await heightSlider.fill("400");
    await assertLinkedHeight(400);
    assert.equal(await heightSlider.getAttribute("aria-valuetext"),"400 pixels");
    const capsule = await heightSlider.evaluate(el => {
      const label = el.closest("label");
      const css = getComputedStyle(label);
      const input = el.getBoundingClientRect();
      const wrapper = label.getBoundingClientRect();
      return {
        label: label.textContent, height: wrapper.height, radius: css.borderTopLeftRadius,
        background: css.backgroundColor, shadow: css.boxShadow, backdrop: css.backdropFilter,
        border: css.borderTopWidth, padding: css.paddingLeft, trackInset: input.left-wrapper.left,
        sharesPlayerChrome: ["rounded-full","border-white/10","bg-black/55","backdrop-blur-xl","backdrop-saturate-150"].every(token=>label.classList.contains(token))
      };
    });
    assert.equal(capsule.sharesPlayerChrome,true,"height slider uses the archive player's glass capsule styles");
    assert.match(capsule.label,/Height.*400px/);
    assert.equal(capsule.height,48);
    assert.ok(parseFloat(capsule.radius)>=24);
    assert.notEqual(capsule.background,"rgba(0, 0, 0, 0)");
    assert.notEqual(capsule.shadow,"none");
    assert.match(capsule.backdrop,/blur\(/);
    assert.match(capsule.backdrop,/saturate\(/);
    assert.equal(capsule.border,"1px");
    assert.ok(parseFloat(capsule.padding)>=16);
    assert.ok(capsule.trackInset>=40,"track remains inset within the capsule");
    const styles = await heightSlider.evaluate(el => {
      const css = getComputedStyle(el);
      return {appearance: css.appearance, cursor: css.cursor, height: css.height, margin: css.marginInlineStart, fill: css.getPropertyValue("--height-fill")};
    });
    assert.equal(styles.appearance, "none");
    assert.equal(styles.cursor, "grab");
    assert.ok(parseFloat(styles.height) >= 32);
    assert.equal(styles.margin,"12px","desktop slider gets the same inset spacing as the video timeline");
    assert.match(styles.fill, /44\.4/);
    assert.match(css, /\.code-lab-height-range::?-webkit-slider-runnable-track/);
    assert.match(css, /\.code-lab-height-range::?-webkit-slider-thumb/);
    assert.match(css, /radial-gradient\(circle,\s*(?:#fff|white)/);
    const rectBefore = await heightSlider.boundingBox();
    await heightSlider.focus();
    await heightSlider.press("ArrowRight");
    assert.equal(await heightSlider.inputValue(),"420");
    await assertLinkedHeight(420);
    assert.equal(await heightSlider.evaluate(el=>getComputedStyle(el).outlineStyle),"solid");
    let rectAfter = await heightSlider.boundingBox();
    assert.ok(Math.abs(rectAfter.y - rectBefore.y) <= 1, "height slider stays vertically stable when resized with the keyboard");
    // Real pointer drag: the range must not move below the changing iframe, nor
    // should the cursor have to chase the controller during the gesture.
    const thumbX = rectAfter.x+9+(rectAfter.width-18)*(420-160)/(700-160);
    const thumbY = rectAfter.y+rectAfter.height/2;
    await page.mouse.move(thumbX,thumbY);
    await page.mouse.down();
    await page.mouse.move(rectAfter.x+rectAfter.width-12,thumbY,{steps:8});
    assert.equal(await heightSlider.evaluate(el=>getComputedStyle(el).cursor),"grabbing");
    assert.ok(Number(await heightSlider.inputValue()) >= 660);
    await assertLinkedHeight(Number(await heightSlider.inputValue()));
    assert.ok(Math.abs((await heightSlider.boundingBox()).y - rectAfter.y)<=1,"height slider stays put during a real drag");
    await page.mouse.up();
    await heightSlider.press("Home");
    assert.equal(await heightSlider.inputValue(),"160");
    await assertLinkedHeight(160);
    await heightSlider.press("End");
    assert.equal(await heightSlider.inputValue(),"700");
    await assertLinkedHeight(700);
    await page.getByRole("button",{name:"Both",exact:true}).click();
    const standaloneAdminHeight = await codeViewport.evaluate(el=>el.clientHeight);
    assert.equal(standaloneAdminHeight,320);
    for (const value of [160,400,700]) {
      await heightSlider.fill(String(value));
      assert.equal(await page.locator("iframe").evaluate(el=>el.clientHeight),value);
      assert.equal(await codeViewport.evaluate(el=>el.clientHeight),standaloneAdminHeight,"Both leaves the admin editor height independent");
    }
    await page.getByRole("button",{name:"Code",exact:true}).click();
    assert.equal(await heightSlider.count(),0,"Code-only layout hides preview height controls");
    assert.equal(await codeViewport.evaluate(el=>el.clientHeight),standaloneAdminHeight);
    await page.getByRole("button",{name:"Split",exact:true}).click();
    await assertLinkedHeight(700);
    // Admin Split collapses to stacked on small screens; the editor height also
    // changes there. The shared toolbar is intentionally above both panes.
    await page.setViewportSize({width:390,height:844});
    await heightSlider.scrollIntoViewIfNeeded();
    const mobileBefore = await heightSlider.boundingBox();
    await heightSlider.press("Home");
    await assertLinkedHeight(160);
    const mobileAfter = await heightSlider.boundingBox();
    assert.ok(Math.abs(mobileAfter.y-mobileBefore.y)<=1,"slider is stable in the stacked mobile editor");
    assert.ok(mobileAfter.x >= 0 && mobileAfter.x+mobileAfter.width <= 390);
    const mobileCapsule = await heightSlider.evaluate(el => {
      const rect = el.closest("label").getBoundingClientRect();
      return { x:rect.x, width:rect.width, height:rect.height };
    });
    assert.equal(mobileCapsule.height,44);
    assert.equal(await heightSlider.evaluate(el=>getComputedStyle(el).marginInlineStart),"8px");
    assert.ok(mobileCapsule.x>=0 && mobileCapsule.x+mobileCapsule.width<=390,"capsule fits mobile viewport");
    await page.setViewportSize({width:1280,height:1000});
    await heightSlider.fill("400");
    await page.getByTitle("Run or reset preview").click();
    await page.frameLocator("iframe").getByRole("button",{name:"Count: 0"}).waitFor();
    await page.getByRole("button",{name:"Public view"}).click();
    assert.equal(await page.getByRole("button",{name:"Duplicate block"}).count(),0);
    for (const value of [160,400,700]) {
      await heightSlider.fill(String(value));
      await assertLinkedHeight(value);
    }
    await page.getByRole("button",{name:"Both",exact:true}).click();
    await page.locator("pre").first().waitFor();
    const standalonePublicHeight = await codeViewport.evaluate(el=>el.clientHeight);
    for (const value of [160,400,700]) {
      await heightSlider.fill(String(value));
      assert.equal(await page.locator("iframe").evaluate(el=>el.clientHeight),value);
      assert.equal(await codeViewport.evaluate(el=>el.clientHeight),standalonePublicHeight,"Both leaves public code height independent");
    }
    await page.getByRole("button",{name:"Code",exact:true}).click();
    assert.equal(await heightSlider.count(),0);
    await page.getByRole("button",{name:"Split",exact:true}).click();
    await heightSlider.fill("400");
    await assertLinkedHeight(400);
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
