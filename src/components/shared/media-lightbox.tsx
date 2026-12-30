"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Download, X } from "lucide-react";
import { archiveDownloadUrl, isArchiveVideo } from "@/lib/archive-media";
import { CustomVideoPlayer } from "@/components/ui/custom-video-player";
import { PanZoomImage } from "@/components/shared/pan-zoom-image";
import type { CreativeArchiveItem } from "@/lib/site-config";

export function MediaLightbox({
  items,
  activeIndex,
  onChangeIndex,
  onClose,
}: {
  items: CreativeArchiveItem[];
  activeIndex: number | null;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (activeIndex === null) return;

    const previousOverflow = document.body.style.overflow;
    const currentIndex = activeIndex;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }

      if (items.length <= 1) return;

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onChangeIndex((currentIndex - 1 + items.length) % items.length);
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        onChangeIndex((currentIndex + 1) % items.length);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeIndex, items.length, onChangeIndex, onClose]);

  if (
    typeof document === "undefined" ||
    activeIndex === null ||
    !items[activeIndex]
  ) {
    return null;
  }

  const item = items[activeIndex];
  const isVideo = isArchiveVideo(item);
  const downloadUrl = archiveDownloadUrl(item.url);
  const canNavigate = items.length > 1;
  const caption = item.description?.trim() || item.title?.trim() || "";
  const altLabel =
    item.title?.trim() || item.filename?.trim() || "Archive media";

  return createPortal(
    <div
      className="fixed inset-0 z-[260] bg-black/95 text-white"
      onClick={onClose}
    >
      <div
        className="absolute inset-x-0 top-0 z-[3] flex h-20 items-center justify-between gap-4 border-b border-white/10 bg-black/45 px-5 backdrop-blur-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="text-[0.68rem] uppercase tracking-[0.34em] text-white/40">
            Creative Archive
          </p>
          <p className="mt-1 text-xs text-white/42">
            {activeIndex + 1} / {items.length}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {downloadUrl ? (
            <a
              href={downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Download original"
              title="Download original"
              className="inline-flex size-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/78 hover:bg-white/[0.08]"
            >
              <Download className="size-4" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/78 hover:bg-white/[0.08]"
          >
            <X className="size-4" /> Close
          </button>
        </div>
      </div>

      <div
        className="absolute inset-x-0 bottom-0 top-20 z-[1]"
        onClick={(event) => event.stopPropagation()}
      >
        {isVideo ? (
          <div className="flex h-full w-full items-center justify-center px-4 py-4 sm:px-6 sm:py-6">
            <CustomVideoPlayer
              src={item.url}
              autoPlay
              onEnded={() => {
                if (canNavigate) {
                  onChangeIndex((activeIndex + 1) % items.length);
                }
              }}
              className="max-h-full w-auto max-w-full object-contain"
            />
          </div>
        ) : (
          <PanZoomImage
            key={item.url}
            src={item.url}
            alt={altLabel}
            caption={caption}
          />
        )}

        {canNavigate ? (
          <button
            type="button"
            onClick={() =>
              onChangeIndex((activeIndex - 1 + items.length) % items.length)
            }
            className="absolute left-3 top-1/2 z-[4] -translate-y-1/2 rounded-full border border-white/10 bg-black/45 p-3 text-white/84 backdrop-blur hover:bg-white/[0.08] sm:left-6"
            aria-label="Previous item"
          >
            <ArrowLeft className="size-5" />
          </button>
        ) : null}

        {canNavigate ? (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
            className="absolute right-3 top-1/2 z-[4] -translate-y-1/2 rounded-full border border-white/10 bg-black/45 p-3 text-white/84 backdrop-blur hover:bg-white/[0.08] sm:right-6"
            aria-label="Next item"
          >
            <ArrowRight className="size-5" />
          </button>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
