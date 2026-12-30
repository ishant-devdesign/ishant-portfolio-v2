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
    await page.getByRole("button",{name:"Auto-format: Off"}).click();
    await page.getByRole("textbox",{name:"Code in src/math.ts"}).fill("export const answer=43");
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
    await page.getByRole("slider",{name:"Preview height"}).fill("400");
    assert.equal(await page.locator("iframe").evaluate(el=>el.clientHeight),400);
    await page.getByTitle("Run or reset preview").click();
    await page.frameLocator("iframe").getByRole("button",{name:"Count: 0"}).waitFor();
    await page.getByRole("button",{name:"Public view"}).click();
    assert.equal(await page.getByRole("button",{name:"Duplicate block"}).count(),0);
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
    await page.screenshot({path:"/tmp/code-lab-desktop.png",fullPage:true});
    await page.getByRole("button",{name:"Split",exact:true}).click();
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:"/tmp/code-lab-mobile.png",fullPage:true});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
    assert.ok(await page.locator("pre").first().evaluate(el=>el.scrollWidth <= el.clientWidth+2), "wrapped code should not scroll horizontally");
  } catch(error) { await page.screenshot({path:"/tmp/code-lab-ui-failure.png",fullPage:true}); console.log((await page.locator("body").innerText()).slice(0,2500)); throw error; } finally {await page.close();}
});
