"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { RevealInView } from "@/components/motion/reveal-in-view";
import { useAdminSession } from "@/components/admin/admin-session-provider";
import { buttonClasses } from "@/components/ui/button";
import type { Blog } from "@/lib/site-config";
import { MockMedia } from "@/components/ui/mock-media";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronLeft, Search } from "lucide-react";
import { collectBlogFilters, matchesBlogFilter, resolveBlogFilter, searchBlogTags, type BlogFilter } from "@/lib/blog-filters";
import { RssSubscribeButton } from "@/components/content/rss-subscribe-button";

export function BlogsArchivePage({ blogs }: { blogs: Blog[] }) {
  const [selection, setSelection] = useState<BlogFilter>({ kind: "all" });
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const [tagQuery, setTagQuery] = useState("");
  const { isAllowedAdmin, viewMode } = useAdminSession();
  const showAdminCreate = isAllowedAdmin && viewMode === "admin";

  const visibleBlogs = useMemo(
    () =>
      showAdminCreate
        ? blogs
        : blogs.filter((blog) => blog.status === "published"),
    [blogs, showAdminCreate],
  );

  // Derive available filters only from posts visible in the current mode.
  const available = useMemo(() => collectBlogFilters(visibleBlogs), [visibleBlogs]);
  const activeFilter = resolveBlogFilter(selection, available);
  const filtered = visibleBlogs.filter((blog) => matchesBlogFilter(blog, activeFilter));
  const matchingTags = searchBlogTags(available.tags, tagQuery);

  const chooseFilter = (filter: BlogFilter) => {
    setSelection(filter);
    setTagsExpanded(false);
    setTagQuery("");
  };

  const filterClasses = (active: boolean) => cn(
    buttonClasses({ tone: active ? "inverted" : "muted", size: "xs" }),
    "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/75",
  );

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
          <div aria-label="Filter blogs by topic" role="group" className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={activeFilter.kind === "all"}
              onClick={() => chooseFilter({ kind: "all" })}
              className={filterClasses(activeFilter.kind === "all")}>
              All
            </button>
            {available.topics.map((topic) => {
              const isActive = activeFilter.kind === "topic" && activeFilter.value === topic.id;
              return (
                <button key={topic.id} type="button" aria-pressed={isActive}
                  className={filterClasses(isActive)}
                  onClick={() => chooseFilter({ kind: "topic", value: topic.id })}>
                  {topic.label}
                  <span className="opacity-60 text-[0.68rem] tracking-normal">{topic.count}</span>
                </button>
              );
            })}
            {activeFilter.kind === "tag" ? (
              <button type="button" aria-pressed="true" className={filterClasses(true)}
                onClick={() => chooseFilter({ kind: "all" })}
                title="Clear selected tag">
                {activeFilter.value.replace(/-/g, " ")} <span aria-hidden="true">×</span>
              </button>
            ) : null}
            {available.tags.length > 0 ? (
              <button type="button" aria-expanded={tagsExpanded} aria-controls="blog-tag-picker"
                onClick={() => { setTagsExpanded((expanded) => !expanded); setTagQuery(""); }}
                className={filterClasses(false)}>
                All tags <span className="opacity-60 text-[0.68rem] tracking-normal">{available.tags.length}</span>
                <ChevronDown size={14} aria-hidden="true" className={cn("transition-transform", tagsExpanded && "rotate-180")} />
              </button>
            ) : null}
          </div>
          {available.tags.length > 0 ? (
            <div id="blog-tag-picker" hidden={!tagsExpanded}
              className="mt-3 max-w-3xl rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <label htmlFor="blog-tag-search" className="sr-only">Search article tags</label>
              <div className="flex items-center gap-3 rounded-full border border-white/12 px-4 focus-within:border-white/55">
                <Search size={16} aria-hidden="true" className="text-white/55" />
                <input id="blog-tag-search" type="search" value={tagQuery}
                  onChange={(event) => setTagQuery(event.target.value)}
                  placeholder="Search article tags…"
                  className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white outline-none placeholder:text-white/45" />
              </div>
              <div className="mt-4 flex max-h-64 flex-wrap content-start gap-2 overflow-y-auto p-1">
                {matchingTags.map(({ tag, count }) => {
                  const isActive = activeFilter.kind === "tag" && activeFilter.value === tag;
                  return (
                    <button key={tag} type="button" aria-pressed={isActive}
                      className={filterClasses(isActive)}
                      onClick={() => chooseFilter({ kind: "tag", value: tag })}>
                      {tag.replace(/-/g, " ")}
                      <span className="opacity-60 text-[0.68rem] tracking-normal">{count}</span>
                    </button>
                  );
                })}
                {matchingTags.length === 0 ? <p className="px-2 py-2 text-sm text-white/58">No matching tags.</p> : null}
              </div>
            </div>
          ) : null}
          <p aria-live="polite" className="mt-3 text-xs text-white/50">{filtered.length} {filtered.length === 1 ? "post" : "posts"}</p>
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
              <Link
                href={`/blogs/${latestBlog.slug}`}
                className="grid gap-5 rounded-[2rem] border border-white/10 bg-white/[0.03] p-4 transition-colors hover:bg-white/[0.05] lg:grid-cols-[minmax(320px,0.95fr)_minmax(0,1.05fr)]"
                data-cursor="Read blog"
                data-cursor-preview="blog"
                data-cursor-title={latestBlog.title}
                data-cursor-image={latestBlog.heroImage}
              >
                {latestBlog.heroImage ? (
                  <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-black/20">
                    <img
                      src={latestBlog.heroImage}
                      alt={latestBlog.title}
                      className="h-full min-h-[260px] w-full object-cover"
                    />
                  </div>
                ) : (
                  <MockMedia
                    title={latestBlog.title}
                    subtitle={latestBlog.tags.join(" · ")}
                    tone="plum"
                  />
                )}
                <div className="flex flex-col justify-between gap-6 p-2 sm:p-4">
                  <div className="space-y-2">
                    <p className="text-[0.66rem] uppercase tracking-[0.36em] text-white/30">
                      {latestBlog.publishedAt} · {latestBlog.readingTime}
                    </p>
                    <h3 className="font-heading text-2xl text-white sm:text-3xl">
                      {latestBlog.title}
                    </h3>
                    {showAdminCreate ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <span
                          className={
                            latestBlog.status === "published"
                              ? "rounded-full border border-emerald-400/18 bg-emerald-500/8 px-3 py-1 text-xs text-emerald-200/80"
                              : "rounded-full border border-amber-400/18 bg-amber-500/8 px-3 py-1 text-xs text-amber-200/80"
                          }
                        >
                          {latestBlog.status}
                        </span>
                      </div>
                    ) : null}
                    <p className="mt-4 max-w-2xl text-base leading-7 text-white/58 sm:text-lg sm:leading-8">
                      {latestBlog.excerpt}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {latestBlog.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/44"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </Link>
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
          {archiveBlogs.map((blog, index) => (
            <RevealInView key={blog.slug} delay={index * 0.04}>
              <Link
                href={`/blogs/${blog.slug}`}
                className="grid gap-4 rounded-[1.6rem] border border-white/8 px-4 py-4 transition-colors hover:bg-white/[0.03] sm:grid-cols-[150px_minmax(0,1fr)_120px] sm:px-5"
                data-cursor="Read"
                data-cursor-preview="blog"
                data-cursor-title={blog.title}
                data-cursor-image={blog.heroImage}
              >
                <p className="text-sm text-white/34">{blog.publishedAt}</p>
                <div>
                  <h3 className="font-heading text-xl text-white sm:text-2xl">
                    {blog.title}
                  </h3>
                  {showAdminCreate ? (
                    <div className="mt-2 flex flex-wrap gap-2 text-xs text-white/38">
                      <span
                        className={
                          blog.status === "published"
                            ? "rounded-full border border-emerald-400/18 bg-emerald-500/8 px-3 py-1 text-emerald-200/80"
                            : "rounded-full border border-amber-400/18 bg-amber-500/8 px-3 py-1 text-amber-200/80"
                        }
                      >
                        {blog.status}
                      </span>
                    </div>
                  ) : null}
                  <p className="mt-3 text-sm leading-6 text-white/56">
                    {blog.excerpt}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {blog.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/42"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-start justify-end text-sm text-white/40 sm:text-right">
                  <p>{blog.readingTime}</p>
                </div>
              </Link>
            </RevealInView>
          ))}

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
