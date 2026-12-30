"use client";

import { Eye, GripVertical, Play, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { archiveThumbnail, isArchiveVideo } from "@/lib/archive-media";
import { OrderedMasonry } from "@/components/shared/ordered-masonry";
import type { CreativeArchiveItem } from "@/lib/site-config";
import { cn } from "@/lib/utils";

type MediaMasonryProps = {
  items: CreativeArchiveItem[];
  onItemClick?: (itemId: string) => void;
  adminMode?: boolean;
  onDeleteItem?: (itemId: string) => void;
  onReorder?: (nextItems: CreativeArchiveItem[]) => void;
  prioritizeFirst?: boolean;
};

const floatingIconButtonClass =
  "inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black/55 text-white/78 shadow-[0_8px_28px_rgba(0,0,0,0.35)] backdrop-blur-xl transition-colors hover:bg-black/72 hover:text-white";

const floatingActionPillClass =
  "absolute bottom-3 right-3 z-10 inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/55 p-1.5 shadow-[0_8px_28px_rgba(0,0,0,0.35)] backdrop-blur-xl";

// Videos have no native lazy-loading attribute. Delay attaching a source until
// the gallery card is near the viewport; the lightbox still uses the real file.
function GalleryVideo({
  item, interactive, defer,
}: {
  item: CreativeArchiveItem;
  interactive: boolean;
  defer: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  useEffect(() => {
    if (!defer || nearViewport) return;
    const node = container.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      const frame = window.requestAnimationFrame(() => setNearViewport(true));
      return () => window.cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNearViewport(true);
        observer.disconnect();
      }
    }, { rootMargin: "240px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [defer, nearViewport]);

  return (
    <div ref={container} className="relative">
      <video
        src={!defer || nearViewport ? item.url : undefined}
        muted
        playsInline
        preload="metadata"
        style={defer ? { aspectRatio: "auto 16 / 9" } : undefined}
        className={cn(
          "h-auto w-full object-cover",
          interactive &&
            "transition-transform duration-500 group-hover:scale-[1.02]",
        )}
      />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div
          className={cn(
            "flex items-center justify-center rounded-full bg-black/45 backdrop-blur-sm transition-transform duration-200",
            interactive ? "h-12 w-12 group-hover:scale-110" : "h-14 w-14",
          )}
        >
          <Play
            className={cn("text-white", interactive ? "size-5" : "size-6")}
          />
        </div>
      </div>
    </div>
  );
}

function MediaPreview({
  item,
  interactive = false,
  optimize = false,
  priority = false,
}: {
  item: CreativeArchiveItem;
  interactive?: boolean;
  optimize?: boolean;
  priority?: boolean;
}) {
  const [failedThumbnail, setFailedThumbnail] = useState<string | null>(null);
  const [visibleFallback, setVisibleFallback] = useState<string | null>(null);
  const [nearPreview, setNearPreview] = useState<string | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const candidate = optimize ? archiveThumbnail(item.url) : null;
  const eager = optimize && priority && Boolean(candidate);
  const sourceReady = !optimize || eager || nearPreview === item.url;
  const previewMargin = candidate ? "320px 0px" : "120px 0px";

  useEffect(() => {
    const node = imageRef.current;
    if (sourceReady || !node) return;
    if (typeof IntersectionObserver === "undefined") {
      const frame = window.requestAnimationFrame(() => setNearPreview(item.url));
      return () => window.cancelAnimationFrame(frame);
    }
    // Native lazy loading can still fetch dozens of previews within its broad
    // prefetch threshold. Gate real sources to nearby gallery cards first.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNearPreview(item.url);
        observer.disconnect();
      }
    }, { rootMargin: previewMargin });
    observer.observe(node);
    return () => observer.disconnect();
  }, [sourceReady, previewMargin, item.url]);

  const fallbackPending = optimize && failedThumbnail === item.url && visibleFallback !== item.url;
  useEffect(() => {
    const node = imageRef.current;
    if (!fallbackPending || !node) return;
    if (typeof IntersectionObserver === "undefined") {
      const frame = window.requestAnimationFrame(() => setVisibleFallback(item.url));
      return () => window.cancelAnimationFrame(frame);
    }
    // Don't eagerly fetch large originals if a thumbnail fails or the
    // hosting image-optimization quota is temporarily unavailable.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisibleFallback(item.url);
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [fallbackPending, item.url]);

  if (isArchiveVideo(item)) {
    return <GalleryVideo item={item} interactive={interactive} defer={optimize} />;
  }

  const thumbnail = failedThumbnail !== item.url ? candidate : null;

  return (
    // Native img is intentional: use bounded Next optimizer srcSet URLs while
    // allowing the browser to discover intrinsic ratios of unknown-size art.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imageRef}
      src={!sourceReady || fallbackPending ? undefined : thumbnail?.src ?? item.url}
      srcSet={sourceReady && !fallbackPending ? thumbnail?.srcSet : undefined}
      sizes={sourceReady ? thumbnail?.sizes : undefined}
      alt={item.title?.trim() || item.filename?.trim() || "Archive media"}
      loading={optimize ? (eager ? "eager" : "lazy") : undefined}
      fetchPriority={eager ? "high" : undefined}
      decoding={optimize ? "async" : undefined}
      // The fallback aspect ratio gives unloaded cards a tangible size so all
      // zero-height lazy images don't appear near the viewport simultaneously.
      // "auto" takes over as soon as the actual intrinsic ratio is known.
      style={optimize ? { aspectRatio: "auto 4 / 3" } : undefined}
      onError={thumbnail ? () => setFailedThumbnail(item.url) : undefined}
      className={cn(
        "h-auto w-full object-cover",
        interactive &&
          "transition-transform duration-500 group-hover:scale-[1.02]",
      )}
    />
  );
}

export function MediaMasonry({
  items,
  onItemClick,
  adminMode = false,
  onDeleteItem,
  onReorder,
  prioritizeFirst = false,
}: MediaMasonryProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <OrderedMasonry
      items={items}
      gap={16}
      sortable={adminMode}
      onReorder={onReorder}
      getItemId={(item) => item.id}
      getItemColumn={(item) => item.column_index ?? null}
      setItemColumn={(item, columnIndex) => ({
        ...item,
        column_index: columnIndex,
      })}
      renderItem={({ item, index, dragHandleProps, isDragOverlay, isDragging }) => {
        if (adminMode) {
          return (
            <div
              className={cn(
                "group relative",
                isDragOverlay &&
                  "rotate-[1.2deg] scale-[1.01] shadow-[0_18px_50px_rgba(0,0,0,0.34)]",
                isDragging && "opacity-0",
              )}
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => onItemClick?.(item.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onItemClick?.(item.id);
                  }
                }}
                className="relative block w-full overflow-hidden rounded-[1.6rem] border border-white/10 bg-black/20 text-left outline-none"
              >
                <button
                  type="button"
                  {...(dragHandleProps?.attributes ?? {})}
                  {...(dragHandleProps?.listeners ?? {})}
                  onClick={(event) => event.stopPropagation()}
                  className={cn(
                    floatingIconButtonClass,
                    "absolute left-3 top-3 z-10 cursor-grab active:cursor-grabbing",
                  )}
                  aria-label="Drag to reorder"
                  title="Drag to reorder"
                >
                  <GripVertical className="size-4" />
                </button>

                <div
                  className={floatingActionPillClass}
                  onClick={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onItemClick?.(item.id)}
                    className={floatingIconButtonClass}
                    aria-label="Preview item"
                    title="Preview"
                  >
                    <Eye className="size-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteItem?.(item.id)}
                    className={floatingIconButtonClass}
                    aria-label="Remove item"
                    title="Remove"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>

                <MediaPreview item={item} interactive />
              </div>
            </div>
          );
        }

        return (
          <button
            type="button"
            onClick={() => onItemClick?.(item.id)}
            className="group block w-full overflow-hidden rounded-[1.6rem] border border-white/10 bg-black/20 text-left"
          >
            <MediaPreview item={item} interactive optimize priority={prioritizeFirst && index === 0} />
          </button>
        );
      }}
    />
  );
}
