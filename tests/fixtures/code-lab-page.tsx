import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { CustomCursor } from "../../src/components/motion/custom-cursor";
import { CodeLab } from "../../src/components/content/code-block";

const sample = {
  layout: "stack",
  language: "tsx",
  showPreview: true,
  entry: "src/App.tsx",
  files: [
    { path: "src/App.tsx", language: "tsx", code: 'import React, { useState } from "react";\nimport "./theme.css";\n\nexport default function App() {\n  // WRAP_GUTTER_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789\n  const [count, setCount] = useState<number>(0);\n  return <section className="example"><p>COMPONENT DEMO</p><h2>Interactive counter</h2><button onClick={() => setCount(count + 1)}>Count: {count}</button></section>;\n}' },
    { path: "src/theme.css", language: "css", code: '.example { margin: 0; padding: 28px; background: #172126; border: 1px solid #374951; border-radius: 14px; } .example p { font-size: 11px; letter-spacing: .2em; color: #a7d9df; } .example h2 { font-size: 28px; } .example button { background: #c6e6ea; color: #192b31; padding: 10px 18px; border-radius: 8px; border: 0; }' },
  ],
};
function Fixture() {
  const [data, setData] = useState<Record<string, unknown>>(sample);
  const [edit, setEdit] = useState(true);
  return <main className="mx-auto max-w-[1000px] p-5 sm:p-10"><CustomCursor/><h1 className="mb-6 text-3xl text-white">Code Lab · test fixture</h1>
    <button type="button" onClick={() => setEdit(current => !current)} className="mb-4 rounded-lg border border-white/20 p-2 text-white">{edit ? "Public view" : "Admin view"}</button>
    <CodeLab data={data} onChange={edit ? setData : undefined} dragHandle={edit ? <button type="button" aria-label="Drag code block">⋮⋮</button> : undefined} onDuplicate={edit ? () => {} : undefined} onDelete={edit ? () => {} : undefined} />
  </main>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
