"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PrismAsyncLight as SyntaxHighlighter } from "react-syntax-highlighter";
import tsx from "react-syntax-highlighter/dist/cjs/languages/prism/tsx";
import jsx from "react-syntax-highlighter/dist/cjs/languages/prism/jsx";
import typescript from "react-syntax-highlighter/dist/cjs/languages/prism/typescript";
import javascript from "react-syntax-highlighter/dist/cjs/languages/prism/javascript";
import css from "react-syntax-highlighter/dist/cjs/languages/prism/css";
import html from "react-syntax-highlighter/dist/cjs/languages/prism/markup";
import json from "react-syntax-highlighter/dist/cjs/languages/prism/json";
import bash from "react-syntax-highlighter/dist/cjs/languages/prism/bash";
import python from "react-syntax-highlighter/dist/cjs/languages/prism/python";
import java from "react-syntax-highlighter/dist/cjs/languages/prism/java";
import c from "react-syntax-highlighter/dist/cjs/languages/prism/c";
import cpp from "react-syntax-highlighter/dist/cjs/languages/prism/cpp";
import csharp from "react-syntax-highlighter/dist/cjs/languages/prism/csharp";
import go from "react-syntax-highlighter/dist/cjs/languages/prism/go";
import rust from "react-syntax-highlighter/dist/cjs/languages/prism/rust";
import php from "react-syntax-highlighter/dist/cjs/languages/prism/php";
import ruby from "react-syntax-highlighter/dist/cjs/languages/prism/ruby";
import swift from "react-syntax-highlighter/dist/cjs/languages/prism/swift";
import kotlin from "react-syntax-highlighter/dist/cjs/languages/prism/kotlin";
import sql from "react-syntax-highlighter/dist/cjs/languages/prism/sql";
import markdown from "react-syntax-highlighter/dist/cjs/languages/prism/markdown";
import yaml from "react-syntax-highlighter/dist/cjs/languages/prism/yaml";
import scss from "react-syntax-highlighter/dist/cjs/languages/prism/scss";
import { vscDarkPlus } from "react-syntax-highlighter/dist/cjs/styles/prism";
import { Check, Code, Copy, FileCode, FolderOpen, Monitor, Smartphone, Play, RefreshCw, Moon, Sun, Plus, Trash2, Maximize2, Minimize2, PanelTop, Columns2 } from "lucide-react";
import { CODE_LANGUAGES, readCodeWorkspace, serializeCodeWorkspace, validFilePath, languageForPath, languageLabel, defaultFileName, normalizeCodeLanguage, previewMode, codeLabDocument, MAX_CODE_FILES, MAX_FILE_CHARS, type CodeWorkspace, type CodeFile } from "@/lib/code-lab";
import { cn } from "@/lib/utils";

SyntaxHighlighter.registerLanguage("jsx", jsx);
SyntaxHighlighter.registerLanguage("tsx", tsx);
SyntaxHighlighter.registerLanguage("typescript", typescript);
SyntaxHighlighter.registerLanguage("ts", typescript);
SyntaxHighlighter.registerLanguage("javascript", javascript);
SyntaxHighlighter.registerLanguage("js", javascript);
SyntaxHighlighter.registerLanguage("css", css);
SyntaxHighlighter.registerLanguage("html", html);
SyntaxHighlighter.registerLanguage("markup", html);
SyntaxHighlighter.registerLanguage("json", json);
SyntaxHighlighter.registerLanguage("bash", bash);
SyntaxHighlighter.registerLanguage("shell", bash);
SyntaxHighlighter.registerLanguage("python", python);
SyntaxHighlighter.registerLanguage("py", python);
SyntaxHighlighter.registerLanguage("java", java);
SyntaxHighlighter.registerLanguage("c", c);
SyntaxHighlighter.registerLanguage("cpp", cpp);
SyntaxHighlighter.registerLanguage("c++", cpp);
SyntaxHighlighter.registerLanguage("csharp", csharp);
SyntaxHighlighter.registerLanguage("cs", csharp);
SyntaxHighlighter.registerLanguage("go", go);
SyntaxHighlighter.registerLanguage("golang", go);
SyntaxHighlighter.registerLanguage("rust", rust);
SyntaxHighlighter.registerLanguage("rs", rust);
SyntaxHighlighter.registerLanguage("php", php);
SyntaxHighlighter.registerLanguage("ruby", ruby);
SyntaxHighlighter.registerLanguage("rb", ruby);
SyntaxHighlighter.registerLanguage("swift", swift);
SyntaxHighlighter.registerLanguage("kotlin", kotlin);
SyntaxHighlighter.registerLanguage("kt", kotlin);
SyntaxHighlighter.registerLanguage("sql", sql);
SyntaxHighlighter.registerLanguage("markdown", markdown);
SyntaxHighlighter.registerLanguage("md", markdown);
SyntaxHighlighter.registerLanguage("yaml", yaml);
SyntaxHighlighter.registerLanguage("yml", yaml);
SyntaxHighlighter.registerLanguage("scss", scss);
SyntaxHighlighter.registerLanguage("xml", html);

const runtimeCache = new Map<string, Promise<string>>();
function runtimeAsset(path: string) {
  if (!runtimeCache.has(path)) {
    const result = fetch(path).then(response => {
      if (!response.ok) throw new Error("Preview runtime could not be loaded. Try Run again.");
      return response.text();
    }).catch(error => { runtimeCache.delete(path); throw error; });
    runtimeCache.set(path, result);
  }
  return runtimeCache.get(path)!;
}
async function loadRuntime(mode: string) {
  const web = await runtimeAsset("/code-lab/web.js");
  if (mode === "sql") return (await runtimeAsset("/code-lab/sql.js")) + "\n;\n" + web;
  return web;
}

type Layout = "stack" | "split" | "code" | "preview";
const control = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2 text-xs text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 disabled:opacity-40 disabled:cursor-not-allowed";
const inputStyle = "min-w-0 rounded-lg border border-white/12 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-white/50";
function GripLabel({ children }: { children: React.ReactNode }) {
  return <span className="text-[10px] uppercase tracking-[0.15em] text-white/55">{children}</span>;
}

export function CodeLab({ data, onChange }: { data: Record<string, unknown>; onChange?: (data: Record<string, unknown>) => void }) {
  const workspace = useMemo(() => readCodeWorkspace(data), [data]);
  const editable = Boolean(onChange);
  const [activePath, setActivePath] = useState(workspace.entry);
  const file = workspace.files.find(item => item.path === activePath) ?? workspace.files[0];
  const entry = workspace.files.find(item => item.path === workspace.entry) ?? workspace.files[0];
  const mode = previewMode(entry.language);
  const visible = workspace.showPreview && !!mode;
  const [layout, setLayout] = useState<Layout>("stack");
  const [mobile, setMobile] = useState(false);
  const [light, setLight] = useState(false);
  const [height, setHeight] = useState(320);
  const [wrap, setWrap] = useState(true);
  const [copied, setCopied] = useState(false);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [manage, setManage] = useState(false);
  const [explore, setExplore] = useState(false);
  const [runtimeState, setRuntimeState] = useState<{ source: string; document: string; error: string; key: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [runningKey, setRunningKey] = useState("");
  const [expanded, setExpanded] = useState(false);
  const runId = useRef(0);
  const mounted = useRef(true);
  const panelRef = useRef<HTMLDivElement>(null);
  const copyTimer = useRef<number | null>(null);
  const sourceKey = JSON.stringify(workspace);
  // A run captures a snapshot so edits don't constantly restart the iframe.
  const run = async (target: CodeWorkspace, newLight: boolean) => {
    const id = ++runId.current;
    const targetEntry = target.files.find(item => item.path === target.entry);
    const targetMode = targetEntry && previewMode(targetEntry.language);
    if (!targetMode) return;
    setRunning(true);
    setRunningKey(JSON.stringify(target));
    try {
      const runtime = await loadRuntime(targetMode);
      if (mounted.current && id === runId.current) {
        setRuntimeState({ source: JSON.stringify(target), document: codeLabDocument(target, runtime, newLight), error: "", key: id });
      }
    } catch (cause) {
      if (mounted.current && id === runId.current) {
        setRuntimeState({ source: JSON.stringify(target), document: "", error: cause instanceof Error ? cause.message : "Preview failed to load.", key: id });
      }
    } finally {
      if (mounted.current && id === runId.current) setRunning(false);
    }
  };
  const runRef = useRef(run);
  useEffect(() => { runRef.current = run; });
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; if (copyTimer.current !== null) window.clearTimeout(copyTimer.current); };
  }, []);
  // Initial/public previews are visible immediately. Subsequent edits run on demand.
  useEffect(() => {
    if (visible) void runRef.current(workspace, light);
    else runId.current++;
    // Only enabling or changing the entry language starts a fresh preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, mode]);
  useEffect(() => {
    const listener = () => setExpanded(document.fullscreenElement === panelRef.current);
    document.addEventListener("fullscreenchange", listener);
    return () => document.removeEventListener("fullscreenchange", listener);
  }, []);

  function update(next: CodeWorkspace) {
    onChange?.({ ...data, ...serializeCodeWorkspace(next) });
  }
  function changeFile(patch: Partial<CodeFile>) {
    const nextPath = patch.language && workspace.files.length === 1 && file.path === defaultFileName(file.language)
      ? defaultFileName(patch.language) : file.path;
    update({ ...workspace, entry: workspace.entry === file.path ? nextPath : workspace.entry,
      files: workspace.files.map(item => item.path === file.path ? { ...item, ...patch, path: nextPath } : item) });
    if (nextPath !== file.path) setActivePath(nextPath);
  }
  function addFile() {
    const path = fileName.trim();
    if (!validFilePath(path)) { setError("Use a relative filename, e.g. components/Card.tsx."); return; }
    if (workspace.files.some(item => item.path === path)) { setError("That file already exists."); return; }
    if (workspace.files.length >= MAX_CODE_FILES) { setError("This example supports up to 32 files."); return; }
    update({ ...workspace, files: [...workspace.files, { path, language: languageForPath(path), code: "" }] });
    setActivePath(path); setFileName(""); setError(""); setExplore(true);
  }
  function renameFile() {
    const path = fileName.trim();
    if (!validFilePath(path)) { setError("Use a valid relative filename."); return; }
    if (path !== file.path && workspace.files.some(item => item.path === path)) { setError("That file already exists."); return; }
    update({ ...workspace, entry: workspace.entry === file.path ? path : workspace.entry,
      files: workspace.files.map(item => item.path === file.path ? { ...item, path } : item) });
    setActivePath(path); setFileName(""); setError("");
  }
  function deleteFile() {
    if (workspace.files.length < 2) return;
    const files = workspace.files.filter(item => item.path !== file.path);
    update({ ...workspace, files, entry: workspace.entry === file.path ? files[0].path : workspace.entry });
    setActivePath(files[0].path); setError("");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(file.code); setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1500);
    } catch { setError("Clipboard access was denied. You can select and copy the code manually."); }
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement === panelRef.current) await document.exitFullscreen();
      else await panelRef.current?.requestFullscreen();
    } catch { setError("Fullscreen isn't available in this browser."); }
  }

  const showCode = !visible || layout !== "preview";
  const showOutput = visible && layout !== "code";
  const dirty = runtimeState?.source !== sourceKey;
  const editor = (
    <div className="min-w-0 overflow-hidden bg-[#101114]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-4 py-2.5">
        <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-white/75"><FileCode size={15} className="shrink-0 text-sky-300/80" /><span className="break-all">{file.path}</span></span>
        <div className="flex gap-1.5">
          <button type="button" title="Wrap long lines" aria-pressed={wrap} className={cn(control, wrap && "bg-white/10 text-white")} onClick={() => setWrap(current => !current)}>Wrap</button>
          <button type="button" className={control} onClick={copy}>{copied ? <Check size={14}/> : <Copy size={14}/>} {copied ? "Copied" : "Copy"}</button>
        </div>
      </div>
      {editable ? (
        <textarea aria-label={"Code in " + file.path} value={file.code} maxLength={MAX_FILE_CHARS}
          onChange={event => changeFile({ code: event.target.value })}
          wrap={wrap ? "soft" : "off"} spellCheck={false} autoCapitalize="off" autoCorrect="off"
          placeholder="// Write your code here"
          className="block min-h-[160px] w-full resize-y overflow-auto bg-transparent p-4 font-mono text-[13px] leading-6 text-white/90 outline-none focus:bg-white/[0.025]"
          style={{ height: Math.max(210, Math.min(height, 440)) }} />
      ) : (
        <div className="max-h-[420px] overflow-auto">
          <SyntaxHighlighter language={file.language === "xml" ? "markup" : file.language} style={vscDarkPlus}
            showLineNumbers wrapLongLines={wrap}
            codeTagProps={{ style: { whiteSpace: wrap ? "pre-wrap" : "pre", overflowWrap: wrap ? "anywhere" : "normal", wordBreak: "normal" } }}
            lineProps={wrap ? { style: { display: "block", whiteSpace: "pre-wrap", overflowWrap: "anywhere" } } : {}}
            customStyle={{ margin: 0, padding: "1rem", background: "transparent", fontSize: "0.8rem", lineHeight: 1.75 }}
            lineNumberStyle={{ color: "#737782", minWidth: "2.5em" }}>{file.code || "// Empty file"}</SyntaxHighlighter>
        </div>
      )}
    </div>
  );
  const output = showOutput ? (
    <div className="min-w-0 border-b border-white/10 bg-[#0c0e12]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-emerald-400"/><GripLabel>Preview</GripLabel>{dirty && editable ? <span className="text-[11px] text-amber-200">Run to apply edits</span> : null}</div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={control} title="Desktop viewport" aria-label="Desktop viewport" aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor size={15}/></button>
          <button type="button" className={control} title="Mobile viewport" aria-label="Mobile viewport" aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone size={15}/></button>
          <button type="button" className={control} onClick={() => {setLight(!light); void run(workspace, !light);}} aria-label={light ? "Dark preview theme" : "Light preview theme"}>{light ? <Moon size={15}/> : <Sun size={15}/>}</button>
          <button type="button" className={control} onClick={() => void run(workspace, light)} disabled={running && runningKey === sourceKey} title="Run or reset preview"><RefreshCw size={14}/> {running ? "Running…" : "Run"}</button>
        </div>
      </div>
      <div className="flex justify-center bg-[radial-gradient(circle_at_50%_0%,#20232b,transparent_70%)] p-3 sm:p-4">
        <div className="w-full overflow-hidden rounded-xl border border-white/10 bg-[#101217]" style={{maxWidth: mobile ? 390 : "100%"}}>
          {runtimeState?.error ? <p role="alert" className="p-5 text-sm text-rose-200">{runtimeState.error}</p> : runtimeState?.document ?
            <iframe key={runtimeState.key} title="Code lab preview" srcDoc={runtimeState.document} sandbox="allow-scripts" referrerPolicy="no-referrer"
              className="block w-full border-0" style={{height, background: light ? "#f8fafc" : "#101217"}} /> :
            <div className="grid place-items-center text-sm text-white/55" style={{height}}>{running ? "Preparing the isolated preview…" : "Run the example to see the output."}</div>}
        </div>
      </div>
      <div className="flex items-center gap-3 border-t border-white/8 px-4 py-2.5">
        <label className="text-xs text-white/60 flex items-center gap-2">Height <input aria-label="Preview height" type="range" min={160} max={700} step={20} value={height} onChange={event => setHeight(Number(event.target.value))} className="w-20 accent-sky-300 sm:w-28"/><span className="font-mono text-[11px]">{height}px</span></label>
        <span className="ml-auto text-[10px] tracking-wide text-white/50">Isolated browser</span>
      </div>
    </div>
  ) : null;

  return (
    <div ref={panelRef} data-tts-skip className="min-w-0 overflow-hidden rounded-2xl border border-white/12 bg-[#141519] shadow-[0_14px_60px_rgba(0,0,0,.25)] fullscreen:overflow-auto fullscreen:rounded-none">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[.05] text-white/80"><Code size={18}/></div>
          <div><div className="text-sm font-medium text-white">Code lab</div><p className="mt-0.5 text-xs text-white/55">{workspace.files.length} {workspace.files.length === 1 ? "file" : "files"} · {languageLabel(entry.language)} · {mode ? "Preview available" : "Code only"}</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {visible ? <div role="group" aria-label="Code lab layout" className="flex flex-wrap gap-1">
            <button type="button" className={cn(control, layout === "stack" && "bg-white/12 text-white")} aria-pressed={layout === "stack"} onClick={() => setLayout("stack")}><PanelTop size={14}/> Both</button>
            <button type="button" className={cn(control, layout === "split" && "bg-white/12 text-white")} aria-pressed={layout === "split"} onClick={() => setLayout("split")}><Columns2 size={14}/> Split</button>
            <button type="button" className={cn(control, layout === "code" && "bg-white/12 text-white")} aria-pressed={layout === "code"} onClick={() => setLayout("code")}>Code</button>
            <button type="button" className={cn(control, layout === "preview" && "bg-white/12 text-white")} aria-pressed={layout === "preview"} onClick={() => setLayout("preview")}>Preview</button>
          </div> : null}
          <button type="button" className={control} onClick={fullscreen} aria-label={expanded ? "Exit fullscreen" : "Fullscreen"}>{expanded ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</button>
        </div>
      </header>

      {editable ? <div className="flex flex-wrap items-center gap-2 border-b border-white/10 p-3">
        <label className="flex flex-wrap items-center gap-2 text-xs text-white/60">Language <select aria-label="File language" className={inputStyle} value={normalizeCodeLanguage(file.language)} onChange={event => changeFile({ language: event.target.value })}>
          {CODE_LANGUAGES.map(([value,label]) => <option key={value} value={value}>{label}{previewMode(value) ? " · Preview" : ""}</option>)}
        </select></label>
        <button type="button" className={cn(control, workspace.showPreview && "bg-sky-300/12 text-sky-100")} disabled={!mode && !workspace.showPreview} aria-pressed={workspace.showPreview}
          onClick={() => update({ ...workspace, showPreview: !workspace.showPreview })}><Play size={14}/>{workspace.showPreview ? "Preview enabled" : "Enable preview"}</button>
        <button type="button" className={control} aria-expanded={manage} onClick={() => {setManage(current => !current); setFileName(""); setError("");}}><FolderOpen size={14}/> Manage files</button>
        {!mode ? <p className="basis-full text-xs text-white/55">{languageLabel(entry.language)} is displayed as highlighted code; it needs an external runtime to execute.</p> : null}
      </div> : null}

      <div className="border-b border-white/10 bg-black/15">
        <div role="group" aria-label="Virtual files" className="flex gap-1 overflow-x-auto p-2">
          <button type="button" aria-expanded={explore} className={cn(control, "shrink-0", explore && "bg-white/10 text-white")} onClick={() => setExplore(current => !current)}><FolderOpen size={14}/> Explorer</button>
          {workspace.files.map(item => <button type="button" key={item.path} aria-pressed={item.path === file.path}
            onClick={() => {setActivePath(item.path); setError(""); setCopied(false);}}
            className={cn("flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 font-mono text-xs transition focus-visible:outline-2 focus-visible:outline-white/80", item.path === file.path ? "border-sky-300/35 bg-sky-300/10 text-sky-100" : "border-white/8 text-white/55 hover:text-white")}>
            <FileCode size={13}/>{item.path}{item.path === workspace.entry ? <span title="Entry file" aria-label="Entry file" className="size-1.5 rounded-full bg-emerald-400"/> : null}
          </button>)}
        </div>
        {explore ? <div className="mx-2 mb-2 max-h-56 overflow-y-auto rounded-lg border border-white/10 bg-black/20 p-2" aria-label="Virtual file explorer">
          {Array.from(new Set(workspace.files.map(item => item.path.split("/").slice(0, -1).join("/")))).sort().map(folder => (
            <div key={folder} className="mb-1">
              <p className="mb-1 flex items-center gap-2 px-2 py-1 font-mono text-[11px] text-white/50"><FolderOpen size={13}/>{folder || "Workspace"}</p>
              {workspace.files.filter(item => item.path.split("/").slice(0, -1).join("/") === folder).map(item => (
                <button type="button" key={item.path} aria-label={"Open file " + item.path} aria-pressed={item.path === file.path} onClick={() => {setActivePath(item.path);setCopied(false);}}
                  className={cn("flex w-full items-center gap-2 rounded px-3 py-1.5 text-left font-mono text-xs", item.path === file.path ? "bg-sky-300/10 text-sky-100" : "text-white/60 hover:bg-white/5")}>
                  <FileCode size={13}/><span className="break-all">{item.path.split("/").at(-1)}</span>{item.path === workspace.entry ? <span className="ml-auto text-[10px] text-emerald-300">entry</span> : null}
                </button>
              ))}
            </div>
          ))}
        </div> : null}
        {editable && manage ? <div className="grid gap-2 px-3 pb-3">
          <p className="text-xs text-white/55">Use paths like <code>src/Card.tsx</code> for folders. Files are stored with this code block, not on the server filesystem.</p>
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Virtual file path" placeholder="components/Card.tsx" value={fileName} onChange={event => setFileName(event.target.value)} className={cn(inputStyle, "flex-1 min-w-[160px]")}/>
            <button type="button" className={control} onClick={addFile}><Plus size={14}/> Add</button>
            <button type="button" className={control} onClick={renameFile}>Rename selected</button>
            <button type="button" className={control} disabled={workspace.files.length < 2} onClick={deleteFile}><Trash2 size={14}/> Remove selected</button>
          </div>
          <label className="flex items-center gap-2 text-xs text-white/60">Entry file <select aria-label="Entry file" className={inputStyle} value={workspace.entry} onChange={event => update({ ...workspace, entry: event.target.value })}>
            {workspace.files.map(item => <option value={item.path} key={item.path}>{item.path}</option>)}</select></label>
        </div> : null}
      </div>
      {error ? <p role="alert" className="border-b border-white/10 bg-rose-400/8 px-4 py-2 text-xs text-rose-200">{error}</p> : null}
      {workspace.showPreview && !mode && !editable ? <p className="border-b border-white/10 px-4 py-2 text-xs text-white/60">This language is code-only in the browser.</p> : null}
      <div className={cn("grid min-w-0", showCode && showOutput && layout === "split" && "lg:grid-cols-2")}>
        {layout === "stack" ? <>{output}{showCode ? editor : null}</> : <>{showCode ? editor : null}{output}</>}
      </div>
      <div className="flex items-center justify-between border-t border-white/10 px-4 py-2 text-[11px] text-white/48">
        <span>{file.code.split("\n").length} lines · {languageLabel(file.language)}</span>
        <span>{mode ? "Sandboxed · External resources blocked" : "Syntax-highlighted code"}</span>
      </div>
    </div>
  );
}
export function CodeBlock({ language, code, showPreview = false, files, entry }: { language: string; code: string; showPreview?: boolean; files?: unknown; entry?: unknown }) {
  const data = useMemo(() => ({ language, code, showPreview, files, entry }), [language, code, showPreview, files, entry]);
  return <CodeLab data={data}/>;
}
