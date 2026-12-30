"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { RevealInView } from "@/components/motion/reveal-in-view";
import { EditorialPreviewCard } from "@/components/content/editorial-preview-card";
import { useAdminSession } from "@/components/admin/admin-session-provider";
import type { Project } from "@/lib/site-config";
import { ChevronLeft } from "lucide-react";
import { PROJECT_TOPICS, collectContentFilters, matchesContentFilter, resolveContentFilter, visibleArchiveContent, type ContentFilter } from "@/lib/content-filters";
import { ArchiveTagFilters } from "@/components/shared/archive-tag-filters";

export function ProjectsArchivePage({ projects }: { projects: Project[] }) {
  const [selection, setSelection] = useState<ContentFilter>({ kind: "all" });
  const { isAllowedAdmin, viewMode } = useAdminSession();
  const showAdminCreate = isAllowedAdmin && viewMode === "admin";

  const visibleProjects = useMemo(
    () => visibleArchiveContent(projects, showAdminCreate),
    [projects, showAdminCreate],
  );
  const available = useMemo(() => collectContentFilters(visibleProjects, PROJECT_TOPICS), [visibleProjects]);
  const activeFilter = resolveContentFilter(selection, available);
  const filtered = visibleProjects.filter((project) => matchesContentFilter(project, activeFilter, PROJECT_TOPICS));

  const featuredProjects = filtered.filter((project) => project.featured);
  const archiveProjects = filtered.filter((project) => !project.featured);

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
          <p className="text-[0.68rem] uppercase tracking-[0.36em] text-white/34">
            00 / Projects
          </p>
          <h1 className="font-heading mt-5 text-balance text-5xl leading-none text-white sm:text-7xl">
            From ideas to interfaces that people actually use.
          </h1>
          <p className="mt-6 text-balance text-base leading-7 text-white/60 sm:text-xl">
            Every project here began with a real problem to solve. Some focused
            on simplifying complex workflows, others on improving performance,
            accessibility, or design systems. Together, they reflect how I think
            through products—not just how I build them.
          </p>
        </RevealInView>

        <RevealInView delay={0.08} className="mt-8">
          <ArchiveTagFilters
            archiveName="projects" tagLabel="project tags" resultSingular="project" resultPlural="projects"
            available={available} activeFilter={activeFilter} resultCount={filtered.length} onChange={setSelection}
          />
        </RevealInView>
      </section>

      <section id="featured" className="scroll-mt-28 py-12 sm:py-16">
        <RevealInView>
          <div className="mb-6">
            <p className="text-[0.66rem] uppercase tracking-[0.36em] text-white/30">
              01 / Featured
            </p>
            <h2 className="font-heading mt-3 text-3xl text-white sm:text-4xl">
              Selected cases
            </h2>
          </div>
        </RevealInView>

        <div className="space-y-5">
          {featuredProjects[0] ? (
            <RevealInView>
              <EditorialPreviewCard kind="project" entry={featuredProjects[0]} featured showStatus={showAdminCreate} cursorLabel="View project" />
            </RevealInView>
          ) : null}
          {featuredProjects.length > 1 ? (
            <div data-preview-grid="" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {featuredProjects.slice(1).map((project, index) => (
                <RevealInView key={project.slug} delay={index * 0.04}>
                  <EditorialPreviewCard kind="project" entry={project} showStatus={showAdminCreate} cursorLabel="View project" />
                </RevealInView>
              ))}
            </div>
          ) : null}

          {featuredProjects.length === 0 ? (
            <RevealInView>
              <div className="rounded-[1.6rem] border border-dashed border-white/10 px-5 py-8 text-white/44">
                No featured projects match the current filter.
              </div>
            </RevealInView>
          ) : null}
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
              Project index
            </h2>
          </div>
        </RevealInView>

        <div className="space-y-3">
          {showAdminCreate ? (
            <RevealInView>
              <Link
                href="/projects/new"
                className="grid gap-4 rounded-[1.6rem] border border-dashed border-white/14 px-4 py-5 transition-colors hover:bg-white/[0.03] sm:grid-cols-[150px_minmax(0,1fr)_160px] sm:px-5"
                data-cursor="New project"
                data-cursor-position="top"
                data-cursor-no-snap="true"
              >
                <p className="text-sm text-white/34">New</p>
                <div>
                  <h3 className="font-heading text-xl text-white sm:text-2xl">
                    Create a new project
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-white/56">
                    Open the project editor with empty fields and start building
                    a new case study.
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
          {archiveProjects.length > 0 ? (
            <div data-preview-grid="" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {archiveProjects.map((project, index) => (
                <RevealInView key={project.slug} delay={Math.min(index, 6) * 0.04}>
                  <EditorialPreviewCard kind="project" entry={project} showStatus={showAdminCreate} showSector={false} cursorLabel="Open" />
                </RevealInView>
              ))}
            </div>
          ) : null}

          {archiveProjects.length === 0 ? (
            <RevealInView>
              <div className="rounded-[1.6rem] border border-dashed border-white/10 px-5 py-8 text-white/44">
                No archived items match the current filter.
              </div>
            </RevealInView>
          ) : null}
        </div>
      </section>
    </main>
  );
}
