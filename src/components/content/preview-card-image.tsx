"use client";

import Image from "next/image";
import { useState } from "react";

const imageClass =
  "h-full w-full object-cover scale-100 saturate-[0.72] brightness-[0.88] transition-[filter,scale,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/preview-card:saturate-100 group-hover/preview-card:brightness-100 group-focus-visible/preview-card:saturate-100 group-focus-visible/preview-card:brightness-100 motion-safe:group-hover/preview-card:scale-[1.025] motion-reduce:transition-none";

function canOptimize(src: string) {
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  try {
    const storage = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
    const url = new URL(src);
    return storage.protocol === "https:" && url.origin === storage.origin && !url.search && !url.hash &&
      /^\/storage\/v1\/object\/public\/(blog-media|project-media)\//.test(url.pathname);
  } catch {
    return false;
  }
}

/** Decorative cover art beside the entry's real, linked title. */
export function PreviewCardImage({ src, featured = false }: { src?: string | null; featured?: boolean }) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  if (!src) return null;

  return (
    <div
      data-preview-card-image=""
      className="relative aspect-[3/2] w-full overflow-hidden rounded-[1.15rem] border border-white/10 bg-black/20"
    >
      {canOptimize(src) && failedSource !== src ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={featured ? "(max-width: 1023px) 100vw, 620px" : "(max-width: 767px) 92vw, (max-width: 1279px) 45vw, 420px"}
          loading="lazy"
          decoding="async"
          className={imageClass}
          onError={() => setFailedSource(src)}
        />
      ) : (
        // Preserve arbitrary external URLs and the original source if optimization fails.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" width={900} height={600} className={imageClass} />
      )}
    </div>
  );
}
