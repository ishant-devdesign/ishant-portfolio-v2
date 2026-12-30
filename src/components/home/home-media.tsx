"use client";

import Image from "next/image";
import { Music4 } from "lucide-react";
import { useState } from "react";

export function DeferredSpotifyEmbed({ src, title }: { src?: string; title?: string }) {
  const [loaded, setLoaded] = useState(false);

  if (loaded && src) {
    return (
      <iframe
        className="spotify-iframe h-full w-full flex-1 rounded-2xl"
        data-cursor-hide="true"
        src={src}
        width="100%"
        frameBorder="0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        title={title || "Listen with me"}
      />
    );
  }

  return (
    <div className="spotify-iframe flex h-full w-full flex-1 flex-col items-center justify-center gap-4 rounded-2xl px-6 text-center">
      <div className="rounded-full border border-white/10 bg-white/[0.06] p-4 text-white/72">
        <Music4 className="size-6" aria-hidden="true" />
      </div>
      <p className="font-heading text-lg text-white">{title || "Listen with me"}</p>
      <p className="max-w-48 text-sm leading-6 text-white/60">
        {src ? "Load the Spotify player to listen along." : "A playlist will appear here soon."}
      </p>
      {src && (
        <button
          type="button"
          onClick={() => setLoaded(true)}
          className="rounded-full border border-white/15 bg-white/10 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          Load Spotify player
        </button>
      )}
    </div>
  );
}

function canOptimizePetImage(src: string) {
  try {
    const image = new URL(src);
    const storage = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
    return (
      image.protocol === "https:" &&
      image.origin === storage.origin &&
      image.pathname.startsWith("/storage/v1/object/public/pet-media/") &&
      !image.search &&
      /\.(?:jpe?g|png|webp|avif)$/i.test(image.pathname)
    );
  } catch {
    return false;
  }
}

export function HomePetImage({ src, alt }: { src: string; alt: string }) {
  const [failedSource, setFailedSource] = useState<string | null>(null);

  return (
    <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-white/10 bg-black/20">
      {canOptimizePetImage(src) && failedSource !== src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(max-width: 1279px) 90vw, 28vw"
          className="object-cover"
          loading="lazy"
          onError={() => setFailedSource(src)}
        />
      ) : (
        // Preserve the original image if it is external or optimization fails.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      )}
    </div>
  );
}
