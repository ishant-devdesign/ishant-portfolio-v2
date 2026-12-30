import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
await mkdir("public/code-lab", { recursive: true });
await build({
  entryPoints: ["scripts/code-lab-runtime.mjs"], outfile: "public/code-lab/web.js",
  bundle: true, minify: true, platform: "browser", format: "iife",
  define: { "process.env.NODE_ENV": '"production"' }, legalComments: "eof",
});
await copyFile("node_modules/sql.js/dist/sql-asm.js", "public/code-lab/sql.js");
await copyFile("node_modules/sql.js/LICENSE", "public/code-lab/sql-LICENSE.txt");
