"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { RevealInView } from "@/components/motion/reveal-in-view";
import { useAdminSession } from "@/components/admin/admin-session-provider";
import type { Blog } from "@/lib/site-config";
import { ChevronLeft } from "lucide-react";
import { BLOG_TOPICS, collectContentFilters, matchesContentFilter, resolveContentFilter, visibleArchiveContent, type ContentFilter } from "@/lib/content-filters";
import { ArchiveTagFilters } from "@/components/shared/archive-tag-filters";
import { EditorialPreviewCard } from "@/components/content/editorial-preview-card";
import { RssSubscribeButton } from "@/components/content/rss-subscribe-button";

export function BlogsArchivePage({ blogs }: { blogs: Blog[] }) {
  const [selection, setSelection] = useState<ContentFilter>({ kind: "all" });
  const { isAllowedAdmin, viewMode } = useAdminSession();
  const showAdminCreate = isAllowedAdmin && viewMode === "admin";

  const visibleBlogs = useMemo(
    () =>
      visibleArchiveContent(blogs, showAdminCreate),
    [blogs, showAdminCreate],
  );

  // Derive available filters only from posts visible in the current mode.
  const available = useMemo(() => collectContentFilters(visibleBlogs, BLOG_TOPICS), [visibleBlogs]);
  const activeFilter = resolveContentFilter(selection, available);
  const filtered = visibleBlogs.filter((blog) => matchesContentFilter(blog, activeFilter, BLOG_TOPICS));

  // Latest post is the first (most recently published) blog
  const latestBlog = filtered[0];
  // Archive shows all posts except the latest
  const archiveBlogs = filtered.slice(1);

  return (
    <main className="mx-auto w-full max-w-[1300px] px-5 pb-24 sm:px-8 lg:px-10">
      <section
        id="intro"
        className="scroll-mt-28 border-b border-white/8 pb-12 pt-14 sm:pb-16 sm:pt-20"
      >
        <RevealInView className="max-w-4xl">
          <Link
            href="/"
            className="text-sm mb-6 -ml-2 mr-0 text-white/44 hover:text-white/72 bg-transparent flex items-center transition-colors w-fit rounded-full pt-2 pb-2 pl-2 pr-4 hover:bg-white/5"
            data-cursor="Back"
          >
            <ChevronLeft size={24} /> Back to home
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-[0.68rem] uppercase tracking-[0.36em] text-white/34">
              00 / Blogs
            </p>
            <RssSubscribeButton />
          </div>

          <h1 className="font-heading mt-5 text-balance text-5xl leading-none text-white sm:text-7xl">
            Writing from inside the work, not around it.
          </h1>
          <p className="mt-6 text-balance text-base leading-7 text-white/60 sm:text-lg">
            Most of these articles begin with something I encountered while
            building. Instead of keeping those lessons to myself, I write them
            down—part documentation, part reflection, part curiosity.
          </p>
        </RevealInView>

        <RevealInView delay={0.08} className="mt-8">
          <ArchiveTagFilters
            archiveName="blogs" tagLabel="article tags" resultSingular="post" resultPlural="posts"
            available={available} activeFilter={activeFilter} resultCount={filtered.length} onChange={setSelection}
          />
        </RevealInView>
      </section>

      <section id="featured" className="scroll-mt-28 py-12 sm:py-16">
        <RevealInView>
          <div className="mb-6">
            <p className="text-[0.66rem] uppercase tracking-[0.36em] text-white/30">
              01 / Latest
            </p>
            <h2 className="font-heading mt-3 text-3xl text-white sm:text-4xl">
              Latest post
            </h2>
          </div>
        </RevealInView>

        <div className="space-y-5">
          {latestBlog ? (
            <RevealInView>
              <EditorialPreviewCard kind="blog" entry={latestBlog} featured showStatus={showAdminCreate} cursorLabel="Read blog" />
            </RevealInView>
          ) : (
            <RevealInView>
              <div className="rounded-[1.6rem] border border-dashed border-white/10 px-5 py-8 text-white/44">
                No published blogs match the current filter.
              </div>
            </RevealInView>
          )}
        </div>
      </section>

      <section
        id="archive"
        className="scroll-mt-28 border-t border-white/8 py-12 sm:py-16"
      >
        <RevealInView>
          <div className="mb-6">
            <p className="text-[0.66rem] uppercase tracking-[0.36em] text-white/30">
              02 / Archive
            </p>
            <h2 className="font-heading mt-3 text-3xl text-white sm:text-4xl">
              Writing index
            </h2>
          </div>
        </RevealInView>

        <div className="space-y-3">
          {showAdminCreate ? (
            <RevealInView>
              <Link
                href="/blogs/new"
                className="grid gap-4 rounded-[1.6rem] border border-dashed border-white/14 px-4 py-5 transition-colors hover:bg-white/[0.03] sm:grid-cols-[150px_minmax(0,1fr)_120px] sm:px-5"
                data-cursor="New blog"
                data-cursor-position="top"
                data-cursor-no-snap="true"
              >
                <p className="text-sm text-white/34">New</p>
                <div>
                  <h3 className="font-heading text-xl text-white sm:text-2xl">
                    Create a new blog
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-white/56">
                    Open the blog editor with empty fields and begin drafting a
                    new post.
                  </p>
                </div>
                <div className="flex items-center sm:justify-end">
                  <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/42">
                    editor
                  </span>
                </div>
              </Link>
            </RevealInView>
          ) : null}
          {archiveBlogs.length > 0 ? (
            <div data-preview-grid="" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {archiveBlogs.map((blog, index) => (
                <RevealInView key={blog.slug} delay={Math.min(index, 6) * 0.04}>
                  <EditorialPreviewCard kind="blog" entry={blog} showStatus={showAdminCreate} cursorLabel="Read" />
                </RevealInView>
              ))}
            </div>
          ) : null}

          {archiveBlogs.length === 0 ? (
            <RevealInView>
              <div className="rounded-[1.6rem] border border-dashed border-white/10 px-5 py-8 text-white/44">
                No archived posts match the current filter.
              </div>
            </RevealInView>
          ) : null}
        </div>
      </section>
    </main>
  );
}
