"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import {
  CalendarRange,
  ChevronLeft,
  Clock,
  Sparkles,
  Tags,
  Trash2,
} from "lucide-react";
import { RevealInView } from "@/components/motion/reveal-in-view";
import { SideNavRail } from "@/components/nav/side-nav-rail";
import { HeroMediaPreview } from "@/components/ui/hero-media-preview";
import { NextEntryCard } from "@/components/content/next-entry-card";
import { DetailIntroCopy } from "@/components/content/detail-intro-copy";
import { BlogRelatedReading } from "@/components/content/blog-related-reading";
import type { RelatedBlog } from "@/lib/blog-related-reading";
import { MetaTile } from "@/components/content/meta-tile";
import { ArticleAITools } from "@/components/content/article-ai-bar";
import { ArticleReader } from "@/components/reader/article-reader";
import { BlockRenderer } from "@/components/content/block-renderer";
import { BlockEditor } from "@/components/editor/block-editor";
import { MediaAssetField } from "@/components/editor/media-asset-field";
import { TagSelector } from "@/components/editor/tag-selector";
import { PublishedDatePicker } from "@/components/editor/published-date-picker";
import { AutoGrowTextarea } from "@/components/admin/auto-grow-textarea";
import { useAdminSession } from "@/components/admin/admin-session-provider";
import { buttonClasses } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { BLOG_BLOCK_TYPES } from "@/lib/editor";
import { countWordsInBlocks, readingTimeLabel } from "@/lib/reading-time";
import type { Blog, HomeSectionItem } from "@/lib/site-config";
import { blogRevision } from "@/lib/blog-session-draft";
import { useBlogSessionDraft } from "./use-blog-session-draft";

function toSectionId(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

type BlogDetailProps = {
  blog: Blog;
  nextBlog: Pick<Blog, "slug" | "title" | "heroImage" | "publishedLabel"> | null;
  relatedBlogs?: RelatedBlog[];
  tagSuggestions: string[];
  isNew?: boolean;
};

export function BlogDetailShell(props: BlogDetailProps) {
  const { user, isAllowedAdmin, viewMode, identityResolved } = useAdminSession();
  const editorUserId = isAllowedAdmin && identityResolved !== false ? user?.id ?? null : null;
  const isEditing = Boolean(editorUserId && viewMode === "admin");
  const identity = JSON.stringify([editorUserId, props.isNew ? null : props.blog.slug, blogRevision(props.blog, Boolean(props.isNew))]);
  return <BlogDetailEditor key={identity} {...props} editorUserId={editorUserId} isEditing={isEditing} />;
}

function BlogDetailEditor({
  blog: initialBlog,
  nextBlog,
  relatedBlogs = [],
  tagSuggestions,
  isNew = false,
  editorUserId,
  isEditing,
}: BlogDetailProps & { editorUserId: string | null; isEditing: boolean }) {
  const articleRef = useRef<HTMLElement | null>(null);
  const { blog, setBlog, notice, omittedMedia, discard, restoreStale, markSaved, clearDeleted } = useBlogSessionDraft(initialBlog, isNew, editorUserId, isEditing);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const confirm = useConfirm();
  const hasCover = Boolean(blog.heroImage.trim());

  const sections: HomeSectionItem[] = useMemo(() => {
    const contentSections = blog.contentBlocks
      .filter((block) => block.type === "heading" && block.data?.level === 2)
      .map((block, index) => ({
        id: toSectionId(String(block.data?.text ?? `section-${index + 1}`)),
        index: String(index + (hasCover ? 2 : 1)).padStart(2, "0"),
        label: String(block.data?.text ?? `Section ${index + 1}`),
        title: String(block.data?.text ?? `Section ${index + 1}`),
      }));

    return [
      { id: "intro", index: "00", label: "Blog", title: "Overview" },
      ...(hasCover ? [{ id: "cover", index: "01", label: "Cover", title: "Cover media" }] : []),
      ...contentSections,
    ];
  }, [blog.contentBlocks, hasCover]);

  async function deleteBlog() {
    if (isNew) return;
    const confirmed = await confirm({
      title: `Delete blog "${blog.title}"?`,
      message: "This cannot be undone.",
      confirmLabel: "Delete",
    });
    if (!confirmed) return;

    setSaveState("saving");

    try {
      const response = await fetch(`/api/admin/blogs/${initialBlog.slug}`, {
        method: "DELETE",
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "delete-failed");

      clearDeleted();
      window.location.href = "/blogs";
    } catch (error) {
      console.error("[blog-editor] delete failed", error);
      setSaveState("error");
    }
  }

  async function saveBlog(nextStatus?: Blog["status"]) {
    if (saveState === "saving" || notice === "stale") return;
    setSaveState("saving");

    try {
      const submitted = { ...blog, status: nextStatus ?? blog.status };
      const payload = {
        title: blog.title,
        excerpt: blog.excerpt,
        readingTime: readingTimeLabel(
          blog.contentBlocks,
          Number.parseInt(blog.readingTime, 10) || 5,
        ),
        tags: blog.tags,
        featured: blog.featured,
        status: nextStatus ?? blog.status,
        heroImage: blog.heroImage,
        publishedLabel: blog.publishedLabel,
        contentBlocks: blog.contentBlocks,
      };

      const endpoint = isNew
        ? "/api/admin/blogs"
        : `/api/admin/blogs/${initialBlog.slug}`;
      const method = isNew ? "POST" : "PATCH";
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "save-failed");

      markSaved(submitted, data.slug || initialBlog.slug);
      if (data.slug && (isNew || data.slug !== initialBlog.slug)) {
        window.location.href = `/blogs/${data.slug}`;
        return;
      }

      setSaveState("saved");
      window.setTimeout(() => setSaveState("idle"), 1200);
    } catch (error) {
      console.error("[blog-editor] save failed", error);
      setSaveState("error");
    }
  }

  return (
    <>
      <SideNavRail sections={sections} detailLandingHref={!isEditing&&!isNew? `/blogs/${blog.slug}`:undefined} />
      <main
        ref={articleRef}
        data-detail-layout
        tabIndex={-1}
        data-detail-ready={!isEditing && !isNew && blog.status === "published" ? `/blogs/${blog.slug}` : undefined}
        data-blog-reveal-fallback
        className="mx-auto w-full max-w-[1100px] px-5 pb-24 sm:px-8 lg:px-10 xl:pr-32 2xl:pr-40"
      >
        <noscript>
          <style>{`[data-blog-reveal-fallback] [data-reveal-in-view] { opacity: 1 !important; filter: none !important; transform: none !important; }`}</style>
        </noscript>
        {isEditing ? (
          <section className="mb-6 rounded-[1.6rem] border border-white/10 bg-white/[0.03] p-4 text-sm text-white/72 mt-24">
            <div className="flex flex-col items-start justify-between gap-3">
              <p>
                {isNew ? "Creating new blog" : `Editing blog: ${blog.title}`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-white/44">
                  {saveState === "saving"
                    ? "Saving…"
                    : saveState === "saved"
                      ? "Saved"
                      : saveState === "error"
                        ? "Save error"
                        : "Ready"}
                </span>
                <button
                  type="button"
                  disabled={saveState === "saving" || notice === "stale"}
                  onClick={() => saveBlog("draft")}
                  className={buttonClasses({ tone: "ghost", size: "sm" })}
                >
                  Save draft
                </button>
                <button
                  type="button"
                  disabled={saveState === "saving" || notice === "stale"}
                  onClick={() => saveBlog("published")}
                  className={buttonClasses({ tone: "primary", size: "sm" })}
                >
                  Publish
                </button>
                {!isNew ? (
                  <button
                    type="button"
                    onClick={() => void deleteBlog()}
                    className={buttonClasses({ tone: "danger", size: "sm" })}
                  >
                    <Trash2 className="size-4" /> Delete
                  </button>
                ) : null}
              </div>
              {notice !== "none" ? (
                <div role="status" className="flex w-full flex-wrap items-center gap-2 border-t border-white/8 pt-3 text-xs text-white/58">
                  <span className="flex-1">
                    {notice === "stale" ? "An unsaved draft exists, but the saved article has changed. Restore it into the editor to review, or discard it before saving."
                      : notice === "unavailable" ? "Temporary draft recovery is unavailable for the latest edits. Save before leaving."
                      : notice === "recovered" ? "Recovered unsaved edits. Nothing has been published."
                      : "Unsaved edits kept in this browser tab until it closes."}
                    {omittedMedia ? " Temporary or signed media URLs were not kept; re-add them before saving." : ""}
                  </span>
                  {notice === "stale" ? <button type="button" onClick={restoreStale} className={buttonClasses({ tone: "muted", size: "sm" })}>Restore older draft</button> : null}
                  <button type="button" onClick={async () => {
                    if (await confirm({ title: "Discard unsaved draft?", message: notice === "stale" ? "Remove the older recovery copy." : "Revert to the last saved version and remove the temporary recovery copy.", confirmLabel: "Discard" })) discard();
                  }} className={buttonClasses({ tone: "ghost", size: "sm" })}>Discard recovery</button>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        <section
          id="intro"
          data-detail-intro
          className="scroll-mt-28 border-b border-white/8 pb-14 pt-14 sm:pb-18 sm:pt-20"
        >
          <Link
            href="/blogs"
            className="text-sm mb-6 -ml-2 mr-0 text-white/44 hover:text-white/72 bg-transparent flex items-center transition-colors w-fit rounded-full pt-2 pb-2 pl-2 pr-4 hover:bg-white/5"
            data-cursor="Back"
          >
            <ChevronLeft size={24} /> Back to blogs
          </Link>
          <div className="mt-8 space-y-8">
            {isEditing ? (
              <div className="space-y-4">
                <AutoGrowTextarea
                  value={blog.title}
                  onChange={(value) =>
                    setBlog((c) => ({
                      ...c,
                      title: value,
                    }))
                  }
                  placeholder="Blog title"
                  className="font-heading min-h-[1lh] w-full resize-none overflow-hidden bg-transparent text-5xl leading-none text-white outline-none sm:text-7xl"
                />
                <AutoGrowTextarea
                  value={blog.excerpt}
                  onChange={(value) =>
                    setBlog((c) => ({ ...c, excerpt: value }))
                  }
                  placeholder="Blog excerpt"
                  className="min-h-[1lh] w-full resize-none overflow-hidden bg-transparent text-lg leading-8 text-white/58 outline-none"
                />
              </div>
            ) : (
              <>
                <DetailIntroCopy kind="blog" title={blog.title} summary={blog.excerpt} />
              </>
            )}

          </div>
        </section>

        {hasCover ? <section id="cover" data-detail-cover className="scroll-mt-28 py-12 sm:py-16">
          <RevealInView instantOnDetailLanding={!isEditing&&!isNew? `/blogs/${blog.slug}`:undefined}>
            <HeroMediaPreview
              image={blog.heroImage}
              title={blog.title}
              subtitle="Cover image"
            />
          </RevealInView>
        </section> : null}

        <section className={`space-y-8 pb-12 sm:pb-16 ${!hasCover ? "pt-12 sm:pt-16" : ""}`}>
          {!isEditing ? <ArticleReader containerRef={articleRef} href={`/blogs/${blog.slug}`} title={blog.title} estimatedMinutes={Math.max(1,Math.round(countWordsInBlocks(blog.contentBlocks)/165))} /> : null}
            <div data-detail-meta className="max-w-3xl rounded-[2rem] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.045),rgba(255,255,255,0.02))] p-5">
              <div className="flex items-center gap-2.5">
                <span className="inline-block size-1.5 rounded-full bg-amber-200/70" />
                <p className="text-[0.65rem] uppercase tracking-[0.32em] text-white/40">
                  Post metadata
                </p>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <MetaTile icon={CalendarRange} label="Published">
                  {isEditing ? (
                    <PublishedDatePicker
                      value={blog.publishedLabel}
                      onChange={(value) =>
                        setBlog((c) => ({ ...c, publishedLabel: value }))
                      }
                    />
                  ) : (
                    blog.publishedAtIso ? (
                      <time dateTime={blog.publishedAtIso.slice(0, 10)} className="block text-sm leading-6 text-white/80">
                        {blog.publishedLabel || "—"}
                      </time>
                    ) : (
                      <p className="text-sm leading-6 text-white/80">
                        {blog.publishedLabel || "—"}
                      </p>
                    )
                  )}
                </MetaTile>
                <MetaTile icon={Clock} label="Reading time">
                  <p className="text-sm leading-6 text-white/80">
                    {readingTimeLabel(
                      blog.contentBlocks,
                      Number.parseInt(blog.readingTime, 10) || null,
                    )}
                    {isEditing ? (
                      <span className="text-white/30">
                        {" "}
                        · auto from content
                      </span>
                    ) : null}
                  </p>
                </MetaTile>
                <MetaTile icon={Tags} label="Tags" className="sm:col-span-2">
                  {isEditing ? (
                    <TagSelector
                      value={blog.tags}
                      onChange={(tags) => setBlog((c) => ({ ...c, tags }))}
                      suggestions={tagSuggestions}
                    />
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {blog.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs leading-none text-white/58"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </MetaTile>
                {!isEditing && blog.contentBlocks.length > 0 ? (
                  <MetaTile
                    icon={Sparkles}
                    label="Ask AI"
                    className="sm:col-span-2"
                  >
                    <ArticleAITools
                      blocks={blog.contentBlocks}
                      title={blog.title}
                    />
                  </MetaTile>
                ) : null}
              </div>
              {isEditing ? (
                <div className="mt-5 border-t border-white/8 pt-4">
                  <MediaAssetField
                    label="Cover image"
                    value={blog.heroImage}
                    onChange={(value) =>
                      setBlog((c) => ({ ...c, heroImage: value }))
                    }
                    bucket="blog-media"
                    accept="image/*"
                  />
                </div>
              ) : null}
            </div>
        </section>

        <section className="border-t border-white/8 py-12 sm:py-16">
          {isEditing ? (
            <BlockEditor
              blocks={blog.contentBlocks}
              onChange={(blocks) =>
                setBlog((c) => ({ ...c, contentBlocks: blocks }))
              }
              blockTypes={BLOG_BLOCK_TYPES}
              mediaBucket="blog-media"
            />
          ) : (
            <div data-tts-read-root className="space-y-10">
              {blog.contentBlocks.map((block, index) => {
                const isHeading = block.type === "heading";
                const sectionId = isHeading
                  ? toSectionId(
                      String(block.data?.text ?? `section-${index + 1}`),
                    )
                  : undefined;
                return (
                  <RevealInView
                    key={block.id}
                    delay={index * 0.01}
                    className={isHeading ? "scroll-mt-28" : undefined}
                  >
                    <div
                      id={sectionId}
                      className={isHeading ? "scroll-mt-28" : undefined}
                    >
                      <BlockRenderer blocks={[block]} />
                    </div>
                  </RevealInView>
                );
              })}
            </div>
          )}
        </section>

        {!isEditing && !isNew && blog.status === "published" ? (
          <>
            <footer className="border-t border-white/8 py-5 text-sm leading-6 text-white/55">
              Published by{" "}
              <Link href="/" className="text-white/85 underline decoration-white/25 underline-offset-4 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/75">
                Ishant Kumar
              </Link>
            </footer>
            <BlogRelatedReading articles={relatedBlogs} />
          </>
        ) : null}

        {nextBlog ? (
          <div className="mt-10 ml-auto max-w-4xl">
            <NextEntryCard
              href={`/blogs/${nextBlog.slug}`}
              eyebrow="Next post"
              title={nextBlog.title}
              meta={nextBlog.publishedLabel}
              image={nextBlog.heroImage}
              cursorLabel="Next blog"
              previewType="blog"
            />
          </div>
        ) : null}
      </main>
    </>
  );
}
