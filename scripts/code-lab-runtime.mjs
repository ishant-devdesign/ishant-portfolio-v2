import { transform } from "sucrase";
import React from "react";
import * as ReactDOM from "react-dom/client";
import * as ReactDOMLegacy from "react-dom";
import * as jsxRuntime from "react/jsx-runtime";
import { marked, Renderer } from "marked";
import { parse as parseYaml } from "yaml";

const stage = document.getElementById("lab-stage");
const output = document.getElementById("lab-console");
const payload = JSON.parse(document.getElementById("lab-payload").textContent);
const files = new Map(payload.files.map(file => [file.path, file]));
const cache = new Map();
const styles = new Set();
stage.replaceChildren();

function printable(item) {
  if (typeof item === "string") return item;
  if (item instanceof Error) return item.message;
  try { return JSON.stringify(item, null, 2) ?? String(item); }
  catch { return String(item); }
}
function log(...args) {
  output.hidden = false;
  const next = args.map(printable).join(" ") + "\n";
  if (output.textContent.length + next.length > 20000) return;
  output.textContent += next;
}
function report(error) { output.dataset.error = ""; log("Error:", error); }
for (const level of ["log", "info", "warn", "error", "debug"]) {
  console[level] = (...args) => log(...(level === "log" ? args : [level + ":", ...args]));
}
window.addEventListener("error", event => report(event.message));
window.addEventListener("unhandledrejection", event => report(event.reason));

const moduleLibraries = {
  react: React, "react-dom/client": ReactDOM, "react-dom": ReactDOMLegacy,
  "react/jsx-runtime": jsxRuntime,
};
function resolvePath(specifier, from) {
  const prefix = from.split("/").slice(0, -1);
  for (const part of specifier.split("/")) {
    if (part === "..") { if (!prefix.length) throw new Error("Import is outside the virtual workspace"); prefix.pop(); }
    else if (part && part !== ".") prefix.push(part);
  }
  const base = prefix.join("/");
  return [base, ...["js","ts","jsx","tsx","css","json","html"].map(ext => base + "." + ext), ...["js","ts","jsx","tsx"].map(ext => base + "/index." + ext)]
    .find(path => files.has(path));
}
function addStyle(file) {
  if (styles.has(file.path)) return;
  styles.add(file.path);
  const style = document.createElement("style");
  style.textContent = file.code;
  document.head.append(style);
}
function requireFrom(specifier, from) {
  if (Object.hasOwn(moduleLibraries, specifier)) return moduleLibraries[specifier];
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) throw new Error("Package not available: " + specifier + ". Use a local file or React.");
  const path = resolvePath(specifier, from);
  if (!path) throw new Error("File not found: " + specifier);
  return runModule(path);
}
function runModule(path) {
  if (cache.has(path)) return cache.get(path).exports;
  const file = files.get(path);
  if (!file) throw new Error("File not found: " + path);
  const record = { exports: {} };
  cache.set(path, record);
  if (file.language === "css") { addStyle(file); return record.exports; }
  if (file.language === "json") { record.exports = JSON.parse(file.code); return record.exports; }
  if (!["javascript","typescript","jsx","tsx"].includes(file.language)) throw new Error("Cannot import this file type: " + file.language);
  try {
    const transforms = ["imports"];
    if (["typescript","tsx","jsx"].includes(file.language)) transforms.push("typescript");
    if (["jsx","tsx"].includes(file.language)) transforms.push("jsx");
    const compiled = transform(file.code, { transforms, jsxRuntime: "classic", production: true, filePath: path }).code;
    new Function("require", "module", "exports", "React", compiled)(
      specifier => requireFrom(specifier, path), record, record.exports, React,
    );
    return record.exports;
  } catch (error) {
    cache.delete(path);
    throw error;
  }
}
function renderText(value) {
  const pre = document.createElement("pre");
  pre.textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  stage.append(pre);
}
function renderHtml(file) {
  // The document is opaque-origin and cannot communicate with the host or make network requests.
  const parsed = new DOMParser().parseFromString(file.code, "text/html");
  for (const node of parsed.querySelectorAll("base, meta[http-equiv], iframe, object, embed, form")) {
    if (node.tagName === "FORM") { node.removeAttribute("action"); continue; }
    node.remove();
  }
  stage.style.padding = "0";
  stage.innerHTML = parsed.body.innerHTML;
  stage.className = parsed.body.className;
  if (parsed.body.getAttribute("style")) stage.setAttribute("style", parsed.body.getAttribute("style"));
  for (const node of parsed.querySelectorAll("style, link[rel=stylesheet]")) {
    if (node.tagName === "STYLE") {
      const style = document.createElement("style"); style.textContent = node.textContent; document.head.append(style);
    } else {
      const href = node.getAttribute("href") ?? "";
      const path = resolvePath(href, file.path);
      if (path && files.get(path)?.language === "css") addStyle(files.get(path));
      else if (href) report("Stylesheet not found in workspace: " + href);
    }
  }
  for (const script of parsed.querySelectorAll("script")) {
    const type = script.getAttribute("type");
    if (type && !["module","text/javascript","application/javascript"].includes(type)) continue;
    const src = script.getAttribute("src");
    if (src) {
      const path = resolvePath(src, file.path);
      if (!path) report("Script not found in workspace: " + src);
      else runModule(path);
    } else {
      if (type === "module") {
        const compiled = transform(script.textContent, { transforms: ["imports"] }).code;
        const record = { exports: {} };
        new Function("require","module","exports","React",compiled)(s => requireFrom(s,file.path),record,record.exports,React);
      } else {
        // Preserve the usual browser script semantics for legacy HTML examples.
        const element = document.createElement("script");
        element.textContent = script.textContent; document.body.append(element);
      }
    }
  }
}
async function runSql(file) {
  const SQL = await globalThis.initSqlJs();
  const database = new SQL.Database();
  try {
    const results = database.exec(file.code);
    if (!results.length) { log("SQL executed successfully. No result rows."); return; }
    for (const [index, result] of results.entries()) {
      const heading = document.createElement("p"); heading.textContent = "Result " + (index + 1) + " · " + result.values.length + " rows"; stage.append(heading);
      const table = document.createElement("table"), thead = document.createElement("thead"), tbody = document.createElement("tbody");
      const header = document.createElement("tr"); result.columns.forEach(col => { const th = document.createElement("th"); th.textContent = col; header.append(th); });
      thead.append(header);
      result.values.slice(0, 250).forEach(row => { const tr = document.createElement("tr"); row.forEach(val => { const td = document.createElement("td"); td.textContent = val === null ? "NULL" : printable(val); tr.append(td); }); tbody.append(tr); });
      table.append(thead,tbody); stage.append(table);
      if (result.values.length > 250) log("Showing first 250 rows.");
    }
  } finally { database.close(); }
}
async function run() {
  const file = files.get(payload.entry);
  if (!file) throw new Error("Missing entry file.");
  switch (file.language) {
    case "html": renderHtml(file); break;
    case "css":
      stage.innerHTML = '<main class="preview-stage"><section class="card"><p class="eyebrow">CSS playground</p><h1>Style preview</h1><p>Try styling this sample markup.</p><button>Button</button></section></main>';
      addStyle(file); break;
    case "json": renderText(JSON.parse(file.code)); break;
    case "yaml": renderText(parseYaml(file.code)); break;
    case "xml": {
      const xml = new DOMParser().parseFromString(file.code, "application/xml");
      if (xml.querySelector("parsererror")) throw new Error("Invalid XML");
      renderText(new XMLSerializer().serializeToString(xml));
      break;
    }
    case "markdown": {
      const renderer = new Renderer();
      renderer.html = ({ text }) => text.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
      stage.innerHTML = marked.parse(file.code, { renderer, async: false });
      for (const link of stage.querySelectorAll("a")) link.removeAttribute("href");
      break;
    }
    case "sql": await runSql(file); break;
    default: {
      const root = document.createElement("div"); root.id = "root"; stage.append(root);
      const result = runModule(file.path);
      const component = result?.default;
      if (["jsx","tsx"].includes(file.language) && (typeof component === "function" || typeof component === "object" && component !== null)) {
        ReactDOM.createRoot(root).render(React.isValidElement(component) ? component : React.createElement(component));
      } else if (!root.childNodes.length && output.hidden) {
        log("Finished. Add console.log() or render into #root to display output.");
      }
    }
  }
}
run().catch(report);
