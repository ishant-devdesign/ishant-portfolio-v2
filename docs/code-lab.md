# Code Lab

The shared blog/project code block supports one source file or a virtual workspace (up to 32 files). Existing `language`, `code` and `showPreview` fields are preserved; new blocks may store `files` and `entry` in the same JSON block data. No database migration is required.

## Runnable examples

- HTML with local CSS/JS files, JavaScript, TypeScript, JSX and TSX.
- React examples may import React, react-dom/client, relative modules, JSON and CSS. Set a JSX/TSX default component export as the entry or render explicitly into `#root`. No arbitrary npm packages or backend APIs are loaded by the preview.
- CSS uses sample markup. Markdown renders as an article, JSON/YAML/XML display parsed content, SQL executes using fresh in-memory SQLite on each Run.
- Python, shell, Java, C/C++, C#, Go, Rust, PHP, Ruby, Swift, Kotlin and SCSS remain syntax-highlighted code-only. These require a separate runtime; the page does not pretend to execute them.

The preview is an opaque-origin iframe (`sandbox="allow-scripts"`). Its CSP restricts external scripts, connections, images, forms, frames and other resources. Examples must be authored and reviewed by the site administrator; the iframe is **not** a CPU or memory quota for arbitrary hostile code. No server-side code execution or filesystem access is provided.

`npm run build` and `npm run dev` generate the static preview runtimes in ignored `public/code-lab/`; visitors download them only when a runnable preview is enabled. SQLite is loaded only for SQL.

## Checks

Install a Playwright Chromium browser with `npx playwright-core install chromium`, or set `CODE_LAB_CHROMIUM` to your installed executable. Run:

- `npm run test:code-lab` — workspace migration, validation, browser runtime, imports, data rendering and isolation.
- `npm run test:code-lab-ui` — production build and actual shared Code Lab UI, file operations, mode switching and responsive controls.

## Formatting

Prettier is loaded on demand for supported JavaScript/TypeScript, JSX/TSX, HTML, CSS/SCSS, JSON, Markdown and YAML files. The public code panel displays and copies the formatted result without changing saved source. Unsupported or invalid syntax retains the saved text. Admin has an explicit Format action and a per-block Auto-format switch (off by default) that formats on editor blur/file switch. Formatting checks that the source has not changed before applying an asynchronous result.
