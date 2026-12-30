import type { CreativeArchiveItem } from "./site-config";

const ARCHIVE_PREFIX = "/storage/v1/object/public/archive-media/";

// Widths are supported by Next's built-in optimizer (default imageSizes and
// deviceSizes). Limit gallery variants to avoid large image/cache transfers
// and unnecessary transformations. Original artwork remains in the lightbox.
const THUMBNAIL_WIDTHS = [384, 640, 828, 1080, 1200] as const;
export const ARCHIVE_IMAGE_SIZES =
  "(min-width: 1280px) 370px, (min-width: 640px) calc((100vw - 80px) / 2), calc(100vw - 40px)";

function publicArchiveUrl(
  source: string,
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
): URL | null {
  if (!supabaseUrl) return null;
  try {
    const url = new URL(source);
    const origin = new URL(supabaseUrl);
    if (
      url.protocol !== "https:" ||
      url.origin !== origin.origin ||
      url.username || url.password || url.search || url.hash ||
      !url.pathname.startsWith(ARCHIVE_PREFIX) ||
      url.pathname.length <= ARCHIVE_PREFIX.length
    ) return null;
    return url;
  } catch {
    return null;
  }
}

export function isArchiveVideo(item: Pick<CreativeArchiveItem, "type" | "url">) {
  return item.type === "video" || /\.(mp4|webm|ogg|mov|avi)(?:[?#]|$)/i.test(item.url);
}

export function archiveThumbnail(
  source: string,
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
) {
  const url = publicArchiveUrl(source, supabaseUrl);
  // Keep vectors and potentially animated formats (GIF, APNG, WebP, AVIF)
  // unchanged. Existing PNG/JPEG artwork can use resized previews.
  if (!url || !/\.(?:png|jpe?g)$/i.test(url.pathname)) return null;

  const optimized = (width: number) =>
    `/_next/image?url=${encodeURIComponent(url.href)}&w=${width}&q=75`;

  return {
    src: optimized(640),
    srcSet: THUMBNAIL_WIDTHS.map((width) => `${optimized(width)} ${width}w`).join(", "),
    sizes: ARCHIVE_IMAGE_SIZES,
  };
}

export function archiveDownloadUrl(
  source: string,
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
): string | null {
  const url = publicArchiveUrl(source, supabaseUrl);
  if (!url) return null;
  // Supabase serves the unchanged original with an attachment disposition.
  return `${url.href}?download`;
}
