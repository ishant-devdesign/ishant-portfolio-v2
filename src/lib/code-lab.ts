export const CODE_LANGUAGES = [
  ["javascript", "JavaScript"], ["typescript", "TypeScript"], ["jsx", "JSX"], ["tsx", "TSX"],
  ["html", "HTML"], ["css", "CSS"], ["scss", "SCSS"], ["json", "JSON"], ["markdown", "Markdown"],
  ["yaml", "YAML"], ["xml", "XML"], ["sql", "SQL (SQLite)"], ["bash", "Bash / Shell"], ["python", "Python"],
  ["java", "Java"], ["c", "C"], ["cpp", "C++"], ["csharp", "C#"], ["go", "Go"], ["rust", "Rust"],
  ["php", "PHP"], ["ruby", "Ruby"], ["swift", "Swift"], ["kotlin", "Kotlin"], ["text", "Plain text"],
] as const;
const aliases: Record<string, string> = {
  js: "javascript", ts: "typescript", markup: "html", md: "markdown", yml: "yaml",
  shell: "bash", sh: "bash", zsh: "bash", py: "python", "c++": "cpp", cs: "csharp",
  golang: "go", rs: "rust", rb: "ruby", kt: "kotlin",
};
const suffix: Record<string, string> = {
  javascript: "js", typescript: "ts", jsx: "jsx", tsx: "tsx", html: "html", css: "css", scss: "scss",
  json: "json", markdown: "md", yaml: "yaml", xml: "xml", sql: "sql", bash: "sh", python: "py",
  java: "java", c: "c", cpp: "cpp", csharp: "cs", go: "go", rust: "rs", php: "php", ruby: "rb", swift: "swift", kotlin: "kt", text: "txt",
};
export type CodeFile = { path: string; language: string; code: string };
export type CodeWorkspace = { files: CodeFile[]; entry: string; showPreview: boolean };
export const MAX_CODE_FILES = 32;
export const MAX_FILE_CHARS = 120_000;
export function normalizeCodeLanguage(value: string) {
  const language = value.trim().toLowerCase();
  return aliases[language] ?? (CODE_LANGUAGES.some(([key]) => key === language) ? language : "text");
}
export function languageForPath(path: string) {
  const ext = path.split(".").at(-1)?.toLowerCase();
  return Object.keys(suffix).find((key) => suffix[key] === ext) ?? "text";
}
export function languageLabel(language: string) {
  return CODE_LANGUAGES.find(([key]) => key === normalizeCodeLanguage(language))?.[1] ?? "Plain text";
}
export function defaultFileName(language: string) { return "index." + (suffix[normalizeCodeLanguage(language)] ?? "txt"); }
export function validFilePath(path: string) {
  return path.length > 0 && path.length <= 120 && path.split("/").every(part =>
    /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(part) && part !== "." && part !== "..");
}
export function previewMode(language: string): "web" | "data" | "sql" | null {
  const normalized = normalizeCodeLanguage(language);
  if (["javascript", "typescript", "jsx", "tsx", "html", "css"].includes(normalized)) return "web";
  if (["json", "markdown", "yaml", "xml"].includes(normalized)) return "data";
  if (normalized === "sql") return "sql";
  return null;
}
export function readCodeWorkspace(data: Record<string, unknown> = {}): CodeWorkspace {
  const files: CodeFile[] = [];
  if (Array.isArray(data.files)) {
    for (const item of data.files.slice(0, MAX_CODE_FILES)) {
      if (!item || typeof item !== "object" || typeof item.path !== "string" || typeof item.code !== "string") continue;
      if (!validFilePath(item.path) || files.some(file => file.path === item.path)) continue;
      files.push({ path: item.path, language: normalizeCodeLanguage(typeof item.language === "string" ? item.language : languageForPath(item.path)), code: item.code.slice(0, MAX_FILE_CHARS) });
    }
  }
  if (!files.length) {
    const language = normalizeCodeLanguage(typeof data.language === "string" ? data.language : "javascript");
    files.push({ path: defaultFileName(language), language, code: String(data.code ?? "").slice(0, MAX_FILE_CHARS) });
  }
  const entry = typeof data.entry === "string" && files.some(file => file.path === data.entry) ? data.entry : files[0].path;
  return { files, entry, showPreview: Boolean(data.showPreview) };
}
export function serializeCodeWorkspace(workspace: CodeWorkspace) {
  const entry = workspace.files.find(file => file.path === workspace.entry) ?? workspace.files[0];
  return { files: workspace.files, entry: entry.path, language: entry.language, code: entry.code, showPreview: workspace.showPreview };
}
export function escapeScriptData(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
export const PREVIEW_CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'";
export function codeLabDocument(workspace: CodeWorkspace, runtime: string, light = false) {
  const entry = workspace.files.find(file => file.path === workspace.entry);
  if (!entry || !previewMode(entry.language)) return "";
  const theme = light ? "light" : "dark";
  return `<!doctype html><html lang="en" data-theme="${theme}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}">
<style>
:root{color-scheme:${theme};--bg:${light ? "#f8f8f8" : "#101010"};--fg:${light ? "#222222" : "#e7e7e7"};--border:${light ? "#cccccc" : "#303030"};--muted:${light ? "#515151" : "#a0a0a0"}}
html,body{background:var(--bg);color:var(--fg);margin:0;min-height:100%;font:14px/1.6 system-ui,sans-serif}*{box-sizing:border-box}
#lab-stage{padding:20px;min-height:100px;overflow-wrap:anywhere}#lab-console{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:16px 20px;border-top:1px solid var(--border);color:var(--fg);font:13px/1.65 ui-monospace,monospace}#lab-console[data-error]{color:#fb7185}
#lab-stage pre{white-space:pre-wrap;overflow:auto;font:13px/1.6 ui-monospace,monospace}#lab-stage code{font-family:ui-monospace,monospace}#lab-stage table{border-collapse:collapse;width:100%;margin:12px 0}#lab-stage td,#lab-stage th{border:1px solid var(--border);padding:8px 10px;text-align:left}#lab-stage th{background:color-mix(in srgb,var(--muted) 12%,transparent)}
#lab-stage .card{padding:20px;border:1px solid var(--border);border-radius:12px}#lab-stage .eyebrow{color:var(--muted);text-transform:uppercase;letter-spacing:.12em;font-size:11px}#lab-stage button{cursor:pointer}
</style></head><body><div id="lab-stage"><p>Initializing preview…</p></div><pre id="lab-console" role="log" hidden></pre>
<script id="lab-payload" type="application/json">${escapeScriptData({files: workspace.files, entry: workspace.entry})}</script>
<script>${runtime.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
}
