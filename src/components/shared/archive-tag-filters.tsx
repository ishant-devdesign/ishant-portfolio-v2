"use client";

import { useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  searchContentTags,
  type ContentFilter,
  type collectContentFilters,
} from "@/lib/content-filters";

export function ArchiveTagFilters({
  archiveName,
  tagLabel,
  resultSingular,
  resultPlural,
  available,
  activeFilter,
  resultCount,
  onChange,
}: {
  archiveName: "blogs" | "projects";
  tagLabel: string;
  resultSingular: string;
  resultPlural: string;
  available: ReturnType<typeof collectContentFilters>;
  activeFilter: ContentFilter;
  resultCount: number;
  onChange: (filter: ContentFilter) => void;
}) {
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const [tagQuery, setTagQuery] = useState("");
  const pickerId =
    archiveName === "blogs" ? "blog-tag-picker" : "project-tag-picker";
  const searchId =
    archiveName === "blogs" ? "blog-tag-search" : "project-tag-search";
  const matchingTags = searchContentTags(available.tags, tagQuery);

  const chooseFilter = (filter: ContentFilter) => {
    onChange(filter);
    setTagsExpanded(false);
    setTagQuery("");
  };

  const filterClasses = (active: boolean) =>
    cn(
      buttonClasses({ tone: active ? "inverted" : "muted", size: "xs" }),
      "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/75",
    );

  return (
    <>
      <div
        aria-label={`Filter ${archiveName} by topic`}
        role="group"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          aria-pressed={activeFilter.kind === "all"}
          onClick={() => chooseFilter({ kind: "all" })}
          className={filterClasses(activeFilter.kind === "all")}
        >
          All
        </button>
        {available.topics.map((topic) => {
          const isActive =
            activeFilter.kind === "topic" && activeFilter.value === topic.id;
          return (
            <button
              key={topic.id}
              type="button"
              aria-pressed={isActive}
              className={filterClasses(isActive)}
              onClick={() => chooseFilter({ kind: "topic", value: topic.id })}
            >
              {topic.label}
              <span className="opacity-60 text-[0.68rem] tracking-normal">
                {topic.count}
              </span>
            </button>
          );
        })}
        {activeFilter.kind === "tag" ? (
          <button
            type="button"
            aria-pressed="true"
            className={cn(
              filterClasses(true),
              "max-w-full whitespace-normal [overflow-wrap:anywhere]",
            )}
            onClick={() => chooseFilter({ kind: "all" })}
            title="Clear selected tag"
          >
            <span className="min-w-0">
              {activeFilter.value.replace(/-/g, " ")}
            </span>{" "}
            <span aria-hidden="true">×</span>
          </button>
        ) : null}
        {available.tags.length > 0 ? (
          <button
            type="button"
            aria-expanded={tagsExpanded}
            aria-controls={pickerId}
            onClick={() => {
              setTagsExpanded((expanded) => !expanded);
              setTagQuery("");
            }}
            className={filterClasses(false)}
          >
            All tags{" "}
            <span className="opacity-60 text-[0.68rem] tracking-normal">
              {available.tags.length}
            </span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={cn(
                "transition-transform",
                tagsExpanded && "rotate-180",
              )}
            />
          </button>
        ) : null}
      </div>
      {available.tags.length > 0 ? (
        <div
          id={pickerId}
          hidden={!tagsExpanded}
          className="mt-3 max-w-3xl rounded-2xl border border-white/10 bg-white/[0.03] p-4"
        >
          <label htmlFor={searchId} className="sr-only">
            Search {tagLabel}
          </label>
          <div className="flex items-center gap-3 rounded-full border border-white/12 px-4 focus-within:border-white/55">
            <Search size={16} aria-hidden="true" className="text-white/55" />
            <input
              id={searchId}
              type="search"
              value={tagQuery}
              onChange={(event) => setTagQuery(event.target.value)}
              placeholder={`Search ${tagLabel}…`}
              className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white outline-none placeholder:text-white/45"
            />
          </div>
          <div className="mt-4 flex max-h-64 flex-wrap content-start gap-2 overflow-y-auto p-1">
            {matchingTags.map(({ tag, count }) => {
              const isActive =
                activeFilter.kind === "tag" && activeFilter.value === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={isActive}
                  className={cn(
                    filterClasses(isActive),
                    "max-w-full whitespace-normal [overflow-wrap:anywhere]",
                  )}
                  onClick={() => chooseFilter({ kind: "tag", value: tag })}
                >
                  <span className="min-w-0">{tag.replace(/-/g, " ")}</span>
                  <span className="opacity-60 text-[0.68rem] tracking-normal">
                    {count}
                  </span>
                </button>
              );
            })}
            {matchingTags.length === 0 ? (
              <p className="px-2 py-2 text-sm text-white/58">
                No matching tags.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-3 text-xs text-white/50">
        {resultCount} {resultCount === 1 ? resultSingular : resultPlural}
      </p>
    </>
  );
}
