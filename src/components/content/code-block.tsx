"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
import { Check, Code, Copy, FileCode, FolderOpen, Monitor, Smartphone, Play, RefreshCw, Moon, Sun, Plus, Trash2, Maximize2, Minimize2, PanelTop, Columns2, WandSparkles } from "lucide-react";
import { CODE_LANGUAGES, readCodeWorkspace, serializeCodeWorkspace, validFilePath, languageForPath, languageLabel, defaultFileName, normalizeCodeLanguage, previewMode, codeLabDocument, MAX_CODE_FILES, MAX_FILE_CHARS, type CodeWorkspace, type CodeFile } from "@/lib/code-lab";
import { cn } from "@/lib/utils";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { CodeLabHeightControl } from "./code-lab-height-control";
import { codeFormatParser, formatCode, formatCodeOnEnter } from "@/lib/code-format";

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
const MIN_PREVIEW_HEIGHT = 160;
const MAX_PREVIEW_HEIGHT = 700;
const PREVIEW_HEIGHT_STEP = 20;
const DEFAULT_EDITOR_HEIGHT = 320;
const control = "inline-flex items-center justify-center gap-1.5 rounded-full border border-white/10 bg-white/[0.035] px-3 py-2 text-xs text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 disabled:opacity-40 disabled:cursor-not-allowed";
const inputStyle = "min-w-0 rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-sm text-white outline-none focus:border-white/50";
const activeControl = "!border-white !bg-white !text-black hover:!bg-white/85";
const dropdownButton = "h-10 !rounded-full !border-white/10 !bg-white/[0.06] !px-4 !text-xs !font-semibold hover:!bg-white/[0.1]";
const languageOptions = CODE_LANGUAGES.map(([value,label]) => ({ value, label: label + (previewMode(value) ? " — Preview available" : " — Code only") }));
function GripLabel({ children }: { children: React.ReactNode }) {
  return <span className="text-[10px] uppercase tracking-[0.15em] text-white/55">{children}</span>;
}

export function CodeLab({ data, onChange, dragHandle, onDuplicate, onDelete }: {
  data: Record<string, unknown>;
  onChange?: (data: Record<string, unknown>) => void;
  dragHandle?: ReactNode;
  onDuplicate?: () => void;
  onDelete?: () => void;
}) {
  const workspace = useMemo(() => readCodeWorkspace(data), [data]);
  const editable = Boolean(onChange);
  const [activePath, setActivePath] = useState(workspace.entry);
  const file = workspace.files.find(item => item.path === activePath) ?? workspace.files[0];
  const entry = workspace.files.find(item => item.path === workspace.entry) ?? workspace.files[0];
  const mode = previewMode(entry.language);
  const visible = workspace.showPreview && !!mode;
  const [layout, setLayout] = useState<Layout>("split");
  const [mobile, setMobile] = useState(false);
  const [light, setLight] = useState(false);
  const [height, setHeight] = useState(DEFAULT_EDITOR_HEIGHT);
  const [wrap, setWrap] = useState(true);
  const autoFormat = Boolean(data.autoFormat);
  const [formatting, setFormatting] = useState(false);
  const [formatMessage, setFormatMessage] = useState("");
  const [publicFormat, setPublicFormat] = useState<{ key: string; code: string } | null>(null);
  const formatKey = file.language + "\0" + file.code;
  const formatSupported = Boolean(codeFormatParser(file.language));
  const latest = useRef({ data, workspace, onChange });
  useLayoutEffect(() => { latest.current = { data, workspace, onChange }; }, [data, workspace, onChange]);
  const pendingFormats = useRef(new Set<string>());
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputVersion = useRef(0);
  const pendingCaret = useRef<{ element: HTMLTextAreaElement; path: string; code: string; cursor: number } | null>(null);
  useLayoutEffect(() => {
    const caret = pendingCaret.current;
    if (!caret) return;
    pendingCaret.current = null;
    if (caret.path === file.path && caret.code === file.code && textareaRef.current === caret.element &&
      document.activeElement === caret.element) caret.element.setSelectionRange(caret.cursor, caret.cursor);
  }, [file.path, file.code]);
  const [copied, setCopied] = useState(false);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [manage, setManage] = useState(false);
  const [explore, setExplore] = useState(false);
  const [runtimeState, setRuntimeState] = useState<{ source: string; document: string; error: string; key: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [runningKey, setRunningKey] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [heightOpen, setHeightOpen] = useState(false);
  const [fullscreenHeight, setFullscreenHeight] = useState(DEFAULT_EDITOR_HEIGHT);
  const [paneHeight, setPaneHeight] = useState(0);
  const [previewChrome, setPreviewChrome] = useState(82);
  const gridRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const runId = useRef(0);
  const mounted = useRef(true);
  const panelRef = useRef<HTMLDivElement>(null);
  const copyTimer = useRef<number | null>(null);
  const sourceKey = JSON.stringify(workspace);
  const showCode = !visible || layout !== "preview";
  const showOutput = visible && layout !== "code";
  const linkedHeight = layout === "split" && showCode && showOutput;
  const fullscreenStack = expanded && layout === "stack" && showCode && showOutput;
  const fullscreenMax = Math.max(120, Math.floor((paneHeight-previewChrome-220)/20)*20);
  const previewHeight = fullscreenStack ? Math.min(fullscreenHeight,fullscreenMax) : height;
  const adjustableHeight = showOutput && (!expanded || fullscreenStack);
  useLayoutEffect(()=>{
    if (!expanded || !gridRef.current) return;
    const node=gridRef.current;
    const measure=()=>{
      setPaneHeight(node.clientHeight);
      if(previewRef.current && iframeRef.current) setPreviewChrome(previewRef.current.clientHeight-iframeRef.current.clientHeight);
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(node);
    if(previewRef.current)observer.observe(previewRef.current);
    return ()=>observer.disconnect();
  },[expanded,layout,showOutput]);
  const presentationPending = !editable && showCode && formatSupported && publicFormat?.key !== formatKey;
  const displayCode = !editable && publicFormat?.key === formatKey ? publicFormat.code : file.code;
  const displayLines = displayCode.split("\n");
  const displayLineCount = displayLines.length;
  const lineGutter = `max(2.5em, calc(${String(displayLineCount).length}ch + 1.25em))`;

  useEffect(() => {
    if (editable || !showCode || !formatSupported) return;
    let active = true;
    void formatCode(file.code, file.language).catch(() => file.code).then(code => {
      if (active) setPublicFormat({ key: formatKey, code });
    });
    return () => { active = false; };
  }, [editable, file.code, file.language, formatKey, formatSupported, showCode]);

  async function formatFile(target: CodeFile, manual = false, enter?: { element: HTMLTextAreaElement; cursor: number; version: number }) {
    if (!onChange || !codeFormatParser(target.language) || !target.code.trim()) return;
    const key = target.path + "\0" + target.code + (enter ? "\0enter:" + enter.version : "");
    if (pendingFormats.current.has(key)) return;
    pendingFormats.current.add(key);
    setFormatting(true);
    setFormatMessage("");
    try {
      const result = enter ? await formatCodeOnEnter(target.code, target.language, enter.cursor) : { code: await formatCode(target.code, target.language), cursor: 0 };
      const { code } = result;
      if (!mounted.current) return;
      const current = latest.current;
      const unchanged = current.workspace.files.find(item => item.path === target.path);
      // A slow formatter must never overwrite newer edits or recreate deleted files.
      if (!current.onChange || !unchanged || unchanged.code !== target.code || unchanged.language !== target.language || (!manual && !current.data.autoFormat)) return;
      // An Enter-triggered formatter may resolve after another keystroke or
      // navigation. Never disturb a newer edit, selection or focus.
      if (enter && (inputVersion.current !== enter.version || textareaRef.current !== enter.element ||
        document.activeElement !== enter.element || enter.element.value !== target.code ||
        enter.element.selectionStart !== enter.cursor || enter.element.selectionEnd !== enter.cursor)) return;
      if (code !== target.code) {
        const next = { ...current.workspace, files: current.workspace.files.map(item => item.path === target.path ? { ...item, code } : item) };
        if (enter) pendingCaret.current = { element: enter.element, path: target.path, code, cursor: result.cursor };
        update(next);
      } else if (enter && result.cursor !== enter.cursor) {
        enter.element.setSelectionRange(result.cursor, result.cursor);
      }
      if (manual) setFormatMessage(code === target.code ? "Already formatted" : "Formatted");
    } catch {
      if (mounted.current && !enter) setFormatMessage("Could not format this file. Check the syntax; the source was preserved.");
    } finally {
      pendingFormats.current.delete(key);
      if (mounted.current) setFormatting(pendingFormats.current.size > 0);
    }
  }
  function selectFile(path: string) {
    if (editable && autoFormat && path !== file.path) void formatFile(file);
    setActivePath(path);
    setError("");
    setCopied(false);
    setFormatMessage("");
  }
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
    const current = latest.current;
    const nextData = { ...current.data, ...serializeCodeWorkspace(next) };
    latest.current = { ...current, workspace: next, data: nextData };
    current.onChange?.(nextData);
  }
  function changeFile(patch: Partial<CodeFile>) {
    const workspace = latest.current.workspace;
    const file = workspace.files.find(item => item.path === activePath) ?? workspace.files[0];
    const nextPath = patch.language && workspace.files.length === 1 && file.path === defaultFileName(file.language)
      ? defaultFileName(patch.language) : file.path;
    update({ ...workspace, entry: workspace.entry === file.path ? nextPath : workspace.entry,
      files: workspace.files.map(item => item.path === file.path ? { ...item, ...patch, path: nextPath } : item) });
    if (nextPath !== file.path) setActivePath(nextPath);
  }
  function addFile() {
    const workspace = latest.current.workspace;
    const path = fileName.trim();
    if (!validFilePath(path)) { setError("Use a relative filename, e.g. components/Card.tsx."); return; }
    if (workspace.files.some(item => item.path === path)) { setError("That file already exists."); return; }
    if (workspace.files.length >= MAX_CODE_FILES) { setError("This example supports up to 32 files."); return; }
    update({ ...workspace, files: [...workspace.files, { path, language: languageForPath(path), code: "" }] });
    setActivePath(path); setFileName(""); setError(""); setExplore(true);
  }
  function renameFile() {
    const workspace = latest.current.workspace;
    const path = fileName.trim();
    if (!validFilePath(path)) { setError("Use a valid relative filename."); return; }
    if (path !== file.path && workspace.files.some(item => item.path === path)) { setError("That file already exists."); return; }
    update({ ...workspace, entry: workspace.entry === file.path ? path : workspace.entry,
      files: workspace.files.map(item => item.path === file.path ? { ...item, path } : item) });
    setActivePath(path); setFileName(""); setError("");
  }
  function deleteFile() {
    const workspace = latest.current.workspace;
    if (workspace.files.length < 2) return;
    const files = workspace.files.filter(item => item.path !== file.path);
    update({ ...workspace, files, entry: workspace.entry === file.path ? files[0].path : workspace.entry });
    setActivePath(files[0].path); setError("");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(displayCode); setCopied(true);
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

  const dirty = runtimeState?.source !== sourceKey;
  const editor = (
    <div className={cn("min-w-0 overflow-hidden bg-[#101010]",expanded&&"flex min-h-0 flex-col")}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/8 px-4 py-2.5">
        <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-white/75"><FileCode size={15} className="shrink-0 text-white/65" /><span className="break-all">{file.path}</span></span>
        <div className="flex gap-1.5">
          {editable && formatSupported ? <button type="button" title="Format selected file with Prettier" aria-label="Format code" disabled={formatting} className={control} onClick={() => void formatFile(file, true)}><WandSparkles size={14}/> {formatting ? "Formatting…" : "Format"}</button> : null}
          <button type="button" title="Wrap long lines" aria-pressed={wrap} className={cn(control, wrap && activeControl)} onClick={() => setWrap(current => !current)}>{wrap ? <Check size={14}/> : null} Wrap: {wrap ? "On" : "Off"}</button>
          <button type="button" className={control} disabled={presentationPending} onClick={copy}>{copied ? <Check size={14}/> : <Copy size={14}/>} {copied ? "Copied" : "Copy"}</button>
        </div>
      </div>
      {editable && formatMessage ? <p role="status" className="border-b border-white/8 px-4 py-2 text-xs text-white/65">{formatMessage}</p> : null}
      {editable ? (
        <textarea ref={textareaRef} data-code-lab-viewport aria-label={"Code in " + file.path} value={file.code} maxLength={MAX_FILE_CHARS}
          onChange={event => {
            const element = event.currentTarget;
            const code = element.value;
            const version = ++inputVersion.current;
            const native = event.nativeEvent as InputEvent;
            changeFile({ code });
            if (autoFormat && !native.isComposing && (native.inputType === "insertLineBreak" || native.inputType === "insertParagraph")) {
              void formatFile({ ...file, code }, false, { element, cursor: element.selectionStart, version });
            }
          }}
          onBlur={() => { if (autoFormat) void formatFile(file); }}
          wrap={wrap ? "soft" : "off"} spellCheck={false} autoCapitalize="off" autoCorrect="off"
          placeholder="// Write your code here"
          className={cn("block min-h-[160px] w-full overflow-auto bg-transparent p-4 font-mono text-[13px] leading-6 text-white/90 outline-none focus:bg-white/[0.025]", expanded ? "min-h-0 flex-1 resize-none" : linkedHeight ? "resize-none" : "resize-y")}
          style={expanded ? {height:0,minHeight:0} : { height: linkedHeight ? height : DEFAULT_EDITOR_HEIGHT }} />
      ) : (
        <div data-code-lab-viewport className={cn("overflow-auto", expanded ? "min-h-0 flex-1" : !linkedHeight && "max-h-[420px]")}
          style={!expanded && linkedHeight ? { height } : undefined}>
          {presentationPending ? <p role="status" className="p-4 text-xs text-white/55">Formatting code…</p> : <SyntaxHighlighter language={file.language === "xml" ? "markup" : file.language} style={vscDarkPlus}
            showLineNumbers wrapLines wrapLongLines={wrap}
            codeTagProps={{ style: { display: "block", minWidth: 0, whiteSpace: wrap ? "pre-wrap" : "pre", overflowWrap: wrap ? "anywhere" : "normal", wordBreak: "normal" } }}
            lineProps={(lineNumber: number) => {
              const leading = displayLines[lineNumber - 1]?.match(/^[ \t]*/)?.[0] ?? "";
              const columns = [...leading].reduce((count, char) => char === "\t" ? count + 4 - count % 4 : count + 1, 0);
              // Keep hanging continuations at the source indentation. Limit
              // only deep continuation indents to keep narrow previews usable.
              const continuationIndent = wrap ? Math.min(columns, 12) : 0;
              return { "data-code-lab-line": "", style: {
                display: "block", position: "relative", boxSizing: "border-box", minWidth: 0, minHeight: "1.75em",
                paddingInlineStart: `calc(${lineGutter} + ${continuationIndent}ch)`,
                textIndent: `${-continuationIndent}ch`, whiteSpace: wrap ? "pre-wrap" : "pre",
                overflowWrap: wrap ? "anywhere" : "normal",
              } };
            }}
            customStyle={{ margin: 0, padding: "1rem", background: "transparent", fontSize: "0.8rem", lineHeight: 1.75 }}
            lineNumberStyle={{
              color: "#737782", display: "block", position: "absolute", insetInlineStart: 0, top: 0,
              boxSizing: "border-box", width: lineGutter, minWidth: 0, userSelect: "none", textIndent: 0,
            }}>{displayCode || "// Empty file"}</SyntaxHighlighter>}
        </div>
      )}
    </div>
  );
  const output = showOutput ? (
    <div ref={previewRef} className={cn("min-w-0 border-b border-white/10 bg-[#101010]",expanded&&"flex min-h-0 flex-col")}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-emerald-400"/><GripLabel>Preview</GripLabel>{dirty && editable ? <span className="text-[11px] text-amber-200">Run to apply edits</span> : null}</div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={cn(control, !mobile && activeControl)} title="Desktop viewport" aria-label="Desktop viewport" aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor size={15}/></button>
          <button type="button" className={cn(control, mobile && activeControl)} title="Mobile viewport" aria-label="Mobile viewport" aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone size={15}/></button>
          <button type="button" className={control} onClick={() => {setLight(!light); void run(workspace, !light);}} aria-label={light ? "Dark preview theme" : "Light preview theme"}>{light ? <Moon size={15}/> : <Sun size={15}/>}</button>
          <button type="button" className={control} onClick={() => void run(workspace, light)} disabled={running && runningKey === sourceKey} title="Run or reset preview"><RefreshCw size={14}/> {running ? "Running…" : "Run"}</button>
        </div>
      </div>
      <div className={cn("flex justify-center bg-white/[0.015] p-3 sm:p-4",expanded&&"min-h-0 flex-1")}>
        <div className={cn("w-full overflow-hidden rounded-xl border border-white/10 bg-[#101010]",expanded&&"flex min-h-0 flex-col")} style={{maxWidth: mobile ? 390 : "100%"}}>
          {runtimeState?.error ? <p role="alert" className="p-5 text-sm text-rose-200">{runtimeState.error}</p> : runtimeState?.document ?
            <iframe ref={iframeRef} key={runtimeState.key} title="Code lab preview" srcDoc={runtimeState.document} sandbox="allow-scripts" referrerPolicy="no-referrer"
              className={cn("block w-full border-0",expanded&&"min-h-0 flex-1")} style={{height:expanded ? 0 : previewHeight, background: light ? "#f8f8f8" : "#101010"}} /> :
            <div className={cn("grid place-items-center text-sm text-white/55",expanded&&"min-h-0 flex-1")} style={{height:expanded ? 0 : previewHeight}}>{running ? "Preparing the isolated preview…" : "Run the example to see the output."}</div>}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div ref={panelRef} data-tts-skip data-code-lab-shell className={cn("min-w-0 overflow-hidden border backdrop-blur-[16px] fullscreen:overflow-auto fullscreen:rounded-none fullscreen:bg-[#101010]", editable ? "rounded-[2rem] border-white/[0.08] bg-[#151515]/80 shadow-[0_8px_28px_rgba(0,0,0,0.35)]" : "rounded-[1.4rem] border-white/10 bg-white/[0.03]")}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {dragHandle}
          <div className="grid size-9 shrink-0 place-items-center rounded-full border border-white/[0.06] bg-white/[0.04] text-white/70"><Code size={17}/></div>
          <div><div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/85">Code lab</div><p className="mt-0.5 text-xs text-white/55">{workspace.files.length} {workspace.files.length === 1 ? "file" : "files"} · {languageLabel(entry.language)} · {mode ? "Preview available" : "Code only"}</p></div>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-1.5">
          <div data-height-layout-region className="relative flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
          {adjustableHeight ? <>
            <span aria-hidden="true" className={cn(control,"invisible")}>Height</span>
            <CodeLabHeightControl controlClass={control} value={fullscreenStack ? previewHeight : height} min={fullscreenStack ? 120 : MIN_PREVIEW_HEIGHT} max={fullscreenStack ? fullscreenMax : MAX_PREVIEW_HEIGHT} step={PREVIEW_HEIGHT_STEP} onChange={fullscreenStack ? setFullscreenHeight : setHeight} onExpandedChange={setHeightOpen}/>
          </> : null}
          {visible ? <div role="group" aria-label="Code lab layout" inert={adjustableHeight&&heightOpen} className={cn("flex flex-wrap gap-1",adjustableHeight&&heightOpen&&"invisible")}>
            <button type="button" className={cn(control, layout === "stack" && activeControl)} aria-pressed={layout === "stack"} onClick={() => setLayout("stack")}><PanelTop size={14}/> Both</button>
            <button type="button" className={cn(control, layout === "split" && activeControl)} aria-pressed={layout === "split"} onClick={() => setLayout("split")}><Columns2 size={14}/> Split</button>
            <button type="button" className={cn(control, layout === "code" && activeControl)} aria-pressed={layout === "code"} onClick={() => setLayout("code")}>Code</button>
            <button type="button" className={cn(control, layout === "preview" && activeControl)} aria-pressed={layout === "preview"} onClick={() => setLayout("preview")}>Preview</button>
          </div> : null}
          </div>
          <button type="button" className={control} onClick={fullscreen} aria-label={expanded ? "Exit fullscreen" : "Fullscreen"}>{expanded ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</button>
          {editable && (onDuplicate || onDelete) ? <div className="flex items-center gap-0.5 rounded-full bg-white/[0.04] p-1 border border-white/[0.06]">
            {onDuplicate ? <button type="button" title="Duplicate block" aria-label="Duplicate block" onClick={onDuplicate} className="inline-flex size-7 items-center justify-center rounded-full text-white/60 hover:bg-white/[0.08] hover:text-white"><Copy size={14}/></button> : null}
            {onDuplicate && onDelete ? <div className="mx-0.5 h-3.5 w-px bg-white/10"/> : null}
            {onDelete ? <button type="button" title="Delete block" aria-label="Delete block" onClick={onDelete} className="inline-flex size-7 items-center justify-center rounded-full text-white/50 hover:bg-rose-500/20 hover:text-rose-200"><Trash2 size={14}/></button> : null}
          </div> : null}
        </div>
      </header>

      {editable ? <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-white/10 p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-white/60"><span>Language</span>
          <DropdownSelect ariaLabel="File language" className="w-52 max-w-full" buttonClassName={dropdownButton} value={normalizeCodeLanguage(file.language)} options={languageOptions}
            onChange={language => changeFile({ language })} searchable searchPlaceholder="Search languages…" emptyLabel="No matching languages."/>
        </div>
        <button type="button" className={cn(control, workspace.showPreview && activeControl)} disabled={!mode && !workspace.showPreview} aria-pressed={workspace.showPreview}
          onClick={() => {
            const workspace = latest.current.workspace;
            update({ ...workspace, showPreview: !workspace.showPreview });
          }}><Play size={14}/>{workspace.showPreview ? "Preview: On" : "Preview: Off"}</button>
        <button type="button" className={cn(control, autoFormat && activeControl)} aria-pressed={autoFormat}
          title="Automatically format supported code on Enter or when leaving a file"
          onClick={() => {
            const current = latest.current;
            const nextData = { ...current.data, autoFormat: !current.data.autoFormat };
            latest.current = { ...current, data: nextData };
            current.onChange?.(nextData);
          }}><WandSparkles size={14}/> Auto-format: {autoFormat ? "On" : "Off"}</button>
        <button type="button" className={cn(control, manage && activeControl)} aria-expanded={manage} onClick={() => {setManage(current => !current); setFileName(""); setError("");}}><FolderOpen size={14}/> Manage files</button>
        {!mode ? <p className="basis-full text-xs text-white/55">{languageLabel(entry.language)} is displayed as highlighted code; it needs an external runtime to execute.</p> : null}
      </div> : null}

      <div className="shrink-0 border-b border-white/10 bg-black/15">
        <div role="group" aria-label="Virtual files" className="flex gap-1 overflow-x-auto p-2">
          <button type="button" aria-expanded={explore} className={cn(control, "shrink-0", explore && activeControl)} onClick={() => setExplore(current => !current)}><FolderOpen size={14}/> Explorer</button>
          {workspace.files.map(item => <button type="button" key={item.path} aria-pressed={item.path === file.path}
            onClick={() => selectFile(item.path)}
            className={cn("flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 font-mono text-xs transition focus-visible:outline-2 focus-visible:outline-white/80", item.path === file.path ? "border-white/22 bg-white/10 text-white" : "border-white/8 text-white/55 hover:text-white")}>
            <FileCode size={13}/>{item.path}{item.path === workspace.entry ? <span title="Entry file" aria-label="Entry file" className="size-1.5 rounded-full bg-emerald-400"/> : null}
          </button>)}
        </div>
        {explore ? <div className="mx-2 mb-2 max-h-56 overflow-y-auto rounded-lg border border-white/10 bg-black/20 p-2" aria-label="Virtual file explorer">
          {Array.from(new Set(workspace.files.map(item => item.path.split("/").slice(0, -1).join("/")))).sort().map(folder => (
            <div key={folder} className="mb-1">
              <p className="mb-1 flex items-center gap-2 px-2 py-1 font-mono text-[11px] text-white/50"><FolderOpen size={13}/>{folder || "Workspace"}</p>
              {workspace.files.filter(item => item.path.split("/").slice(0, -1).join("/") === folder).map(item => (
                <button type="button" key={item.path} aria-label={"Open file " + item.path} aria-pressed={item.path === file.path} onClick={() => selectFile(item.path)}
                  className={cn("flex w-full items-center gap-2 rounded px-3 py-1.5 text-left font-mono text-xs", item.path === file.path ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5")}>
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
          <div className="flex items-center gap-2 text-xs text-white/60"><span>Entry file</span>
            <DropdownSelect ariaLabel="Entry file" className="w-52 max-w-full" buttonClassName={dropdownButton} value={workspace.entry}
              options={workspace.files.map(item => ({ value: item.path, label: item.path }))}
              onChange={entry => update({ ...latest.current.workspace, entry })} searchable={workspace.files.length > 6} searchPlaceholder="Search files…" emptyLabel="No matching files."/>
          </div>
        </div> : null}
      </div>
      {error ? <p role="alert" className="border-b border-white/10 bg-rose-400/8 px-4 py-2 text-xs text-rose-200">{error}</p> : null}
      {workspace.showPreview && !mode && !editable ? <p className="border-b border-white/10 px-4 py-2 text-xs text-white/60">This language is code-only in the browser.</p> : null}
      <div ref={gridRef} className={cn("grid min-w-0", showCode && showOutput && layout === "split" && "lg:grid-cols-2",expanded && "min-h-[420px] flex-1",expanded&&linkedHeight&&"grid-rows-2 lg:grid-rows-1")}
        style={fullscreenStack ? {gridTemplateRows:`minmax(0,${previewHeight+previewChrome}px) minmax(0,1fr)`} : undefined}>
        {layout === "stack" ? <>{output}{showCode ? editor : null}</> : <>{showCode ? editor : null}{output}</>}
      </div>
      <div className="flex shrink-0 items-center justify-between border-t border-white/10 px-4 py-2 text-[11px] text-white/48">
        <span>{displayLineCount} lines · {languageLabel(file.language)}</span>
        <span>{mode ? "Sandboxed · External resources blocked" : "Syntax-highlighted code"}</span>
      </div>
    </div>
  );
}
export function CodeBlock({ language, code, showPreview = false, files, entry }: { language: string; code: string; showPreview?: boolean; files?: unknown; entry?: unknown }) {
  const data = useMemo(() => ({ language, code, showPreview, files, entry }), [language, code, showPreview, files, entry]);
  return <CodeLab data={data}/>;
}
