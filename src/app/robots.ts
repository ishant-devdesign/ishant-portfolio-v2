import type { MetadataRoute } from "next";

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://ishant-devdesign.vercel.app";

export default function robots(): MetadataRoute.Robots {
  // Avoid crawling private mutation/auth action routes; authentication remains
  // the security boundary. Public docs and noindex editor/auth pages stay crawlable.
  const privateActions = ["/api/admin/", "/auth/callback", "/auth/sign-out"];
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: privateActions,
      },
      {
        // AI assistants & search-grounding crawlers — explicitly welcome.
        userAgent: [
          "GPTBot",
          "OAI-SearchBot",
          "ChatGPT-User",
          "ClaudeBot",
          "Claude-User",
          "anthropic-ai",
          "PerplexityBot",
          "Perplexity-User",
          "Google-Extended",
          "Applebot-Extended",
          "Meta-ExternalAgent",
          "CCBot",
        ],
        allow: "/",
        disallow: privateActions,
      },
    ],

    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
