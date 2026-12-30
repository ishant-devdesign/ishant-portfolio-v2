import { discoveryBaseUrl, getPublishedRssBlogs } from "@/lib/discovery-content";

// Request-time reads keep RSS in sync with new publications and withdrawals.
export const dynamic = "force-dynamic";

const CHANNEL_TITLE = "Ishant Kumar — Frontend Engineering & UI/UX Design";
const CHANNEL_DESCRIPTION =
  "Thoughts on frontend development, UI/UX design, and building thoughtful digital experiences.";

/** Escape XML text/attributes, and text inserted into the HTML snippet. */
function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function cdata(value: string) {
  // Split a literal closing delimiter into adjacent CDATA sections.
  return `<![CDATA[${value.replace(/\]\]>/g, "]]]]><![CDATA[>")}]]>`;
}

export async function GET() {
  const baseUrl = discoveryBaseUrl();
  const publishedBlogs = await getPublishedRssBlogs();
  const xmlBaseUrl = escapeXml(baseUrl);

  const rssFeed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${cdata(CHANNEL_TITLE)}</title>
    <description>${cdata(CHANNEL_DESCRIPTION)}</description>
    <link>${xmlBaseUrl}</link>
    <language>en-US</language>
    <atom:link href="${xmlBaseUrl}/rss.xml" rel="self" type="application/rss+xml"/>
    <image>
      <url>${xmlBaseUrl}/favicon-96x96.png</url>
      <title>${cdata(CHANNEL_TITLE)}</title>
      <link>${xmlBaseUrl}</link>
      <width>96</width>
      <height>96</height>
    </image>
    ${publishedBlogs
      .map((blog) => {
        const heroImage = blog.heroImage
          ? blog.heroImage.startsWith("http")
            ? blog.heroImage
            : `${baseUrl}${blog.heroImage}`
          : `${baseUrl}/og-image.png`;
        const imageUrl = escapeXml(heroImage);
        const imageAlt = escapeXml(blog.title);
        const url = escapeXml(`${baseUrl}/blogs/${encodeURIComponent(blog.slug)}`);
        const contentHtml = `<p><img src="${imageUrl}" alt="${imageAlt}" /></p><p>${escapeXml(blog.excerpt)}</p>`;

        return `
    <item>
      <title>${cdata(blog.title)}</title>
      <description>${cdata(blog.excerpt)}</description>
      <link>${url}</link>
      <guid isPermaLink="false">${url}</guid>
      ${blog.publishedAt ? `<pubDate>${blog.publishedAt.toUTCString()}</pubDate>` : ""}
      <media:content url="${imageUrl}" medium="image" />
      <content:encoded>${cdata(contentHtml)}</content:encoded>
      ${blog.tags.map((tag: string) => `<category>${cdata(tag)}</category>`).join("")}
    </item>`;
      })
      .join("")}
  </channel>
</rss>`;

  return new Response(rssFeed, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
