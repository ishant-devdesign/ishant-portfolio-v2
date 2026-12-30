const parsers: Record<string, string> = {
  javascript: "babel", jsx: "babel", typescript: "typescript", tsx: "typescript",
  html: "html", css: "css", scss: "scss", json: "json", markdown: "markdown", yaml: "yaml",
};
export function codeFormatParser(language: string) { return parsers[language.toLowerCase()] ?? null; }
/** Format only supported languages. Callers retain the original if parsing fails. */
export async function formatCode(source: string, language: string): Promise<string> {
  const parser = codeFormatParser(language);
  if (!parser || !source.trim()) return source;
  const { format } = await import("prettier/standalone");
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
  return format(source, { parser, plugins, tabWidth: 2, printWidth: 80, semi: true });
}
