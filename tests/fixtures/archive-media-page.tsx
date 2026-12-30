import { useState } from "react";
import { createRoot } from "react-dom/client";
import { MediaMasonry } from "../../src/components/shared/media-masonry";
import { MediaLightbox } from "../../src/components/shared/media-lightbox";
import type { CreativeArchiveItem } from "../../src/lib/site-config";

const base = "https://archive-fixture.example/storage/v1/object/public/archive-media";
const items: CreativeArchiveItem[] = [
  ...Array.from({ length: 75 }, (_, index): CreativeArchiveItem => ({
    id: `art-${index}`,
    title: `Artwork ${index + 1}`,
    url: `${base}/art-${index}.png`,
    type: "image",
    column_index: index % 3,
  })),
  { id: "animated", title: "Animated original", url: `${base}/animation.gif`, type: "image", column_index: 0 },
  { id: "video", title: "Archive video", url: `${base}/motion.mp4`, type: "video", column_index: 0 },
];

function Fixture() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const adminMode = new URL(window.location.href).searchParams.has("admin");
  const galleryItems = adminMode ? items.slice(0, 4) : items;
  return (
    <>
      <main className="mx-auto w-full max-w-[1300px] px-5 pb-24 sm:px-8 lg:px-10 xl:pr-32 2xl:pr-40">
        <header className="space-y-4 py-10">
          <p>Creative Archive</p>
          <h1 className="text-4xl font-semibold">Representative artwork gallery</h1>
        </header>
        <MediaMasonry
          items={galleryItems}
          prioritizeFirst
          adminMode={adminMode}
          onItemClick={(id) => setActiveIndex(items.findIndex((item) => item.id === id))}
        />
      </main>
      <MediaLightbox items={items} activeIndex={activeIndex} onChangeIndex={setActiveIndex} onClose={() => setActiveIndex(null)} />
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Fixture />);
