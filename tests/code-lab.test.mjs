import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { formatCode, codeFormatParser } from "../src/lib/code-format.ts";
import { readCodeWorkspace, serializeCodeWorkspace, validFilePath, previewMode, codeLabDocument, PREVIEW_CSP } from "../src/lib/code-lab.ts";

test("legacy single files hydrate without losing source or preview preference", () => {
  const workspace = readCodeWorkspace({ language: "js", code: "console.log('hello')", showPreview: true });
  assert.equal(workspace.entry, "index.js");
  assert.equal(workspace.files[0].code, "console.log('hello')");
  assert.equal(workspace.showPreview, true);
});
test("virtual files round-trip with their entry; invalid paths and duplicates are rejected", () => {
  const workspace = readCodeWorkspace({ entry: "src/App.tsx", files: [
    { path: "src/App.tsx", language: "tsx", code: "export default () => <h1>Hi</h1>" },
    { path: "src/theme.css", language: "css", code: "h1 { color: red }" },
    { path: "../secret", language: "text", code: "invalid" },
    { path: "src/theme.css", language: "css", code: "duplicate" },
  ], showPreview: true });
  assert.equal(workspace.files.length, 2);
  assert.deepEqual(readCodeWorkspace(serializeCodeWorkspace(workspace)), workspace);
  assert.equal(validFilePath("src/components/Card.tsx"), true);
  assert.equal(validFilePath("/etc/passwd"), false);
  assert.equal(validFilePath("src/../test.js"), false);
});
test("unsupported languages are code-only and preview document contains isolation policy", () => {
  assert.equal(previewMode("python"), null);
  assert.equal(previewMode("bash"), null);
  assert.equal(previewMode("tsx"), "web");
  assert.equal(previewMode("sql"), "sql");
  const doc = codeLabDocument(readCodeWorkspace({ language: "html", code: "<script>alert(1)</script>", showPreview: true }), "");
  assert.ok(doc.includes(PREVIEW_CSP));
  assert.ok(doc.includes("\\u003cscript\\u003e"));
  assert.ok(!doc.includes("<script>alert(1)"));
});

test("Prettier formats supported syntax and preserves unsupported source", async () => {
  assert.equal(await formatCode("let n=1", "javascript"), "let n = 1;\n");
  assert.equal(await formatCode("const n:number=1", "typescript"), "const n: number = 1;\n");
  assert.match(await formatCode('{"a":1}', "json"), /"a": 1/);
  assert.match(await formatCode("p{color:red}", "css"), /color: red;/);
  assert.equal(await formatCode("print(  1)", "python"), "print(  1)");
  assert.equal(codeFormatParser("sql"), null);
  await assert.rejects(formatCode("const =;", "javascript"));
});

let browser;
let webRuntime;
let sqlRuntime;
before(async () => {
  webRuntime = await readFile("public/code-lab/web.js", "utf8");
  sqlRuntime = await readFile("public/code-lab/sql.js", "utf8");
  browser = await chromium.launch({
    executablePath: process.env.CODE_LAB_CHROMIUM || undefined,
    headless: true, args: ["--no-sandbox"],
  });
});
after(async () => { await browser?.close(); });

async function preview(data, callback) {
  const page = await browser.newPage();
  const workspace = readCodeWorkspace(data);
  const entry = workspace.files.find(f => f.path === workspace.entry);
  const runtime = entry.language === "sql" ? sqlRuntime + "\n;\n" + webRuntime : webRuntime;
  const doc = codeLabDocument(workspace, runtime);
  await page.setContent('<iframe title="Preview" sandbox="allow-scripts"></iframe>');
  await page.locator("iframe").evaluate((el, srcdoc) => { el.srcdoc = srcdoc; }, doc);
  const frame = page.frameLocator("iframe");
  try { await callback(frame, page); }
  finally { await page.close(); }
}

test("HTML and JavaScript preview runs event handlers in the sandbox", async () => {
  await preview({ language: "html", code: '<button id="b">Count 0</button><script>let n=0; document.getElementById("b").onclick=()=>document.getElementById("b").textContent="Count "+ ++n;</script>' }, async frame => {
    await frame.getByRole("button", { name: "Count 0" }).click();
    await frame.getByRole("button", { name: "Count 1" }).waitFor();
  });
});
test("multi-file TypeScript imports resolve and execute", async () => {
  await preview({ entry: "src/index.ts", files: [
    { path: "src/index.ts", language: "typescript", code: 'import {twice} from "./math"; const n: number = twice(21); console.log(n);' },
    { path: "src/math.ts", language: "typescript", code: 'export const twice = (n: number): number => n*2;' },
  ] }, async frame => {
    await frame.getByText("42", { exact: true }).waitFor();
  });
});
test("React TSX imports local component and CSS and updates state", async () => {
  await preview({ entry: "src/App.tsx", files: [
    { path: "src/App.tsx", language: "tsx", code: 'import React from "react"; import Counter from "./Counter"; import "./app.css"; export default function App(){return <Counter/>;}' },
    { path: "src/Counter.tsx", language: "tsx", code: 'import {useState} from "react"; export default function Counter(){const [n,setN]=useState<number>(0);return <button className="counter" onClick={()=>setN(n+1)}>React count {n}</button>;}' },
    { path: "src/app.css", language: "css", code: ".counter { color: rgb(0, 128, 0) }" },
  ] }, async frame => {
    const button = frame.getByRole("button", { name: "React count 0" });
    await button.waitFor();
    assert.equal(await button.evaluate(el => getComputedStyle(el).color), "rgb(0, 128, 0)");
    await button.click();
    await frame.getByRole("button", { name: "React count 1" }).waitFor();
  });
});
test("HTML loads virtual local CSS and JavaScript files", async () => {
  await preview({entry:"index.html",files:[
    {path:"index.html",language:"html",code:'<link rel="stylesheet" href="style.css"><button id="b">Tap</button><script src="app.js"></script>'},
    {path:"style.css",language:"css",code:"button { color: rgb(0, 0, 255); }"},
    {path:"app.js",language:"javascript",code:'document.getElementById("b").onclick=()=>document.getElementById("b").textContent="Done";'},
  ]},async frame=>{
    const button=frame.getByRole("button",{name:"Tap"}); await button.waitFor();
    assert.equal(await button.evaluate(el=>getComputedStyle(el).color),"rgb(0, 0, 255)");
    await button.click(); await frame.getByRole("button",{name:"Done"}).waitFor();
  });
});
test("Markdown renders headings; YAML, XML and JSON render structured content", async () => {
  await preview({language:"markdown",code:"# Hello Lab\n\n**Bold text**"},async frame=>{
    await frame.getByRole("heading",{name:"Hello Lab"}).waitFor(); await frame.getByText("Bold text").waitFor();
  });
  await preview({language:"yaml",code:"team: Spectre\nactive: true"},async frame=>{await frame.getByText(/"team": "Spectre"/).waitFor();});
  await preview({language:"xml",code:"<root><item>42</item></root>"},async frame=>{await frame.getByText("<root><item>42</item></root>").waitFor();});
  await preview({language:"json",code:'{"ok":true}'},async frame=>{await frame.getByText(/"ok": true/).waitFor();});
});
test("SQL runs against an isolated in-memory database and displays a table", async () => {
  await preview({language:"sql",code:"CREATE TABLE pets(name TEXT); INSERT INTO pets VALUES ('Oscar'),('Fluffy'); SELECT name FROM pets ORDER BY name;"},async frame=>{
    await frame.getByRole("cell",{name:"Oscar"}).waitFor(); await frame.getByRole("cell",{name:"Fluffy"}).waitFor();
  });
});
test("missing imports show useful errors; network and parent access are blocked", async () => {
  await preview({language:"typescript",code:'import "./missing";'},async frame=>{await frame.getByText(/File not found: .\/missing/).waitFor();});
  await preview({language:"javascript",code:'try { console.log(parent.document.title); } catch { console.log("parent blocked"); } fetch("https://example.invalid/").catch(()=>console.log("network blocked"));'},async frame=>{await frame.getByText(/parent blocked/).waitFor(); await frame.getByText(/network blocked/).waitFor();});
});
