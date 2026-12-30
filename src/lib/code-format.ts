const parsers: Record<string, string> = {
  javascript: "babel", jsx: "babel", typescript: "typescript", tsx: "typescript",
  html: "html", css: "css", scss: "scss", json: "json", markdown: "markdown", yaml: "yaml",
};
export function codeFormatParser(language: string) { return parsers[language.toLowerCase()] ?? null; }
async function formatOptions(parser: string) {
  const plugins = await (async () => {
    switch (parser) {
      case "typescript": return [(await import("prettier/plugins/typescript")).default, (await import("prettier/plugins/estree")).default];
      case "babel": case "json": return [(await import("prettier/plugins/babel")).default, (await import("prettier/plugins/estree")).default];
      case "html": return [(await import("prettier/plugins/html")).default];
      case "css": case "scss": return [(await import("prettier/plugins/postcss")).default];
      case "markdown": return [(await import("prettier/plugins/markdown")).default];
      case "yaml": return [(await import("prettier/plugins/yaml")).default];
      default: return [];
    }
  })();
  return { parser, plugins, tabWidth: 2, printWidth: 80, semi: true };
}

/** Format only supported languages. Callers retain the original if parsing fails. */
export async function formatCode(source: string, language: string): Promise<string> {
  const parser = codeFormatParser(language);
  if (!parser || !source.trim()) return source;
  const { format } = await import("prettier/standalone");
  return format(source, await formatOptions(parser));
}

/** Format a freshly inserted line without taking away the line the author is typing on. */
export async function formatCodeOnEnter(source: string, language: string, cursor: number): Promise<{ code: string; cursor: number }> {
  const unchanged = { code: source, cursor };
  const parser = codeFormatParser(language);
  if (!parser || !source.trim()) return unchanged;
  try {
    const { formatWithCursor } = await import("prettier/standalone");
    const { formatted, cursorOffset } = await formatWithCursor(source, {
      ...await formatOptions(parser), cursorOffset: cursor,
    });
    const prefix = source.slice(0, cursor);
    const originalNewlines = (prefix.match(/(?:\n[ \t]*)+$/)?.[0].match(/\n/g) ?? []).length;
    const formattedPrefix = formatted.slice(0, cursorOffset);
    // Some formatters collapse intentionally opened lines (e.g. between empty
    // braces, or inline array values). Do not put the caret back on the old line.
    if (originalNewlines && !/(?:^|\n)[ \t]*$/.test(formattedPrefix)) {
      // An empty code container is a common place to press Enter. Prettier
      // compacts it; reopen it with one indented editing line when we can
      // confidently identify the same matching delimiters before/after.
      const opening = prefix.match(/([{[(])[ \t]*(?:\n[ \t]*)+$/)?.[1];
      const closing = opening === "{" ? "}" : opening === "[" ? "]" : opening === "(" ? ")" : null;
      const left = formattedPrefix.replace(/[ \t]+$/, "");
      const right = formatted.slice(cursorOffset).replace(/^[ \t]+/, "");
      if (["javascript", "jsx", "typescript", "tsx", "json", "css", "scss"].includes(language.toLowerCase()) &&
        opening && closing && source.slice(cursor).trimStart().startsWith(closing) &&
        left.endsWith(opening) && right.startsWith(closing)) {
        const line = left.slice(left.lastIndexOf("\n") + 1);
        const base = line.match(/^[ \t]*/)?.[0] ?? "";
        const editLine = "\n".repeat(originalNewlines) + base + "  ";
        return { code: left + editLine + "\n" + base + right, cursor: left.length + editLine.length };
      }
      return unchanged;
    }
    if (originalNewlines && !formattedPrefix.includes("\n")) return unchanged;
    const formattedNewlines = (formattedPrefix.match(/(?:\n[ \t]*)+$/)?.[0].match(/\n/g) ?? []).length;
    const extra = "\n".repeat(Math.max(0, originalNewlines - formattedNewlines));
    // When Prettier indents the next existing line, keep its indentation before
    // the caret, so the next character continues at the formatted indentation.
    const indent = originalNewlines ? (formatted.slice(cursorOffset).match(/^[ \t]*/)?.[0] ?? "").length : 0;
    return {
      code: formattedPrefix + extra + formatted.slice(cursorOffset),
      cursor: cursorOffset + extra.length + indent,
    };
  } catch {
    // Incomplete syntax is normal while composing; keep the native edit intact.
    return unchanged;
  }
}
