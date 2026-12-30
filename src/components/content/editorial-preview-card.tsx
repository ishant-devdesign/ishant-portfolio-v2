import Link from "next/link";
import { ListenCard } from "@/components/reader/listen-card";
import { PreviewCardImage } from "./preview-card-image";
import { MockMedia } from "@/components/ui/mock-media";
import { cn } from "@/lib/utils";
import type { Blog, Project } from "@/lib/site-config";

type EditorialPreviewCardProps = (
  | { kind: "blog"; entry: Blog }
  | { kind: "project"; entry: Project }
) & {
  featured?: boolean;
  showStatus?: boolean;
  showTags?: boolean;
  showSector?: boolean;
  indexLabel?: string;
  cursorLabel: string;
};

export function EditorialPreviewCard(props: EditorialPreviewCardProps) {
  const { entry, kind, featured = false, showStatus = false, showTags = true, showSector = true, indexLabel, cursorLabel } = props;
  const isBlog = props.kind === "blog";
  const date = isBlog ? props.entry.publishedAt : props.entry.yearLabel;
  const summary = isBlog ? props.entry.excerpt : props.entry.summary;
  const trailingMeta = isBlog ? props.entry.readingTime : undefined;
  const role = isBlog ? undefined : props.entry.role;
  const sector = isBlog || !showSector ? undefined : props.entry.sector;
  const supportingMeta = role || sector ? (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/42">
      {role ? <span>{role}</span> : null}
      {role && sector ? <span aria-hidden="true">·</span> : null}
      {sector ? <span>{sector}</span> : null}
    </div>
  ) : null;
  const tags = showTags && entry.tags.length > 0 ? (
    <div className={cn("flex flex-wrap gap-2", supportingMeta && "mt-3")}>
      {entry.tags.map(tag => (
        <span key={tag} className="max-w-full break-words rounded-full border border-white/10 px-3 py-1 text-xs text-white/44">{tag}</span>
      ))}
    </div>
  ) : null;

  const meta = (
    <div
      data-preview-meta=""
      className={cn(
        "mb-3 flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1 text-xs leading-5 text-white/50",
        !featured && "px-1",
      )}
    >
      <div className="flex min-w-0 flex-wrap items-start gap-x-2">
        {indexLabel ? <span className="uppercase tracking-[0.22em] text-white/36">{indexLabel}</span> : null}
        {date ? <span>{date}</span> : null}
      </div>
      {trailingMeta ? <span>{trailingMeta}</span> : null}
    </div>
  );

  const href=`/${kind === "blog" ? "blogs" : "projects"}/${entry.slug}`;
  const card=(
    <Link
      href={href}
      data-editorial-preview={featured ? "featured" : "grid"}
      data-cursor={cursorLabel}
      data-cursor-preview={kind}
      data-cursor-title={entry.title}
      data-cursor-image={entry.heroImage}
      data-cursor-summary={summary}
      data-cursor-date={date}
      data-cursor-preview-enabled={entry.status === "published" ? "true" : undefined}
      data-cursor-tags={JSON.stringify(entry.tags)}
      data-cursor-reading-time={trailingMeta}
      data-cursor-role={role}
      data-cursor-sector={isBlog ? undefined : props.entry.sector}
      data-cursor-published={entry.publishedLabel}
      data-cursor-has-content={entry.contentBlocks.length>0?"true":undefined}
      className={cn(
        "group/preview-card flex h-full min-w-0 flex-col rounded-[1.7rem] border border-white/10 bg-white/[0.03] p-3 transition-colors hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/75 motion-reduce:transition-none sm:p-4",
        featured && "rounded-[2rem]",
      )}
    >
      {!featured ? meta : null}
      <div data-preview-body="" className={cn(
        "flex min-w-0 flex-1 flex-col gap-4",
        featured && "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-6",
      )}>
        {entry.heroImage ? (
          <PreviewCardImage src={entry.heroImage} featured={featured} />
        ) : featured ? (
          <div aria-hidden="true">
            <MockMedia title={entry.title} subtitle={isBlog ? props.entry.tags.join(" · ") : props.entry.sector} tone={isBlog ? "plum" : "blue"} />
          </div>
        ) : null}
        <div data-preview-copy="" className={cn("flex min-w-0 flex-1 flex-col gap-3 px-1 pb-1", featured && "lg:min-h-full lg:px-2 lg:pt-0 lg:pb-3")}>
          <div className="min-w-0">
            {featured ? meta : null}
            <h3 className={cn(
              "font-heading break-words text-xl leading-tight tracking-[-0.03em] text-white",
              featured && "text-2xl sm:text-3xl",
            )}>{entry.title}</h3>
            {showStatus ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <span className={entry.status === "published"
                  ? "rounded-full border border-emerald-400/18 bg-emerald-500/8 px-3 py-1 text-xs text-emerald-200/80"
                  : "rounded-full border border-amber-400/18 bg-amber-500/8 px-3 py-1 text-xs text-amber-200/80"
                }>{entry.status}</span>
              </div>
            ) : null}
            <p className={cn("mt-3 break-words text-sm leading-6 text-white/56", featured && "sm:text-lg sm:leading-8")}>{summary}</p>
          </div>
          {featured ? (
            <div data-featured-card-footer className={cn("mt-auto flex min-w-0 items-end gap-3",entry.status==="published"&&"-mr-1 -mb-1 lg:-mr-2 lg:-mb-3")}>
              <div data-featured-card-metadata className="min-w-0 flex-1">{supportingMeta}{tags}</div>
              {entry.status==="published" ? <span data-featured-listen-slot aria-hidden="true" className="size-10 shrink-0" /> : null}
            </div>
          ) : null}
        </div>
      </div>
      {!featured && (supportingMeta || tags || entry.status==="published") ? (
        <div data-grid-card-footer className="mt-3 flex min-w-0 items-end gap-3 pl-1">
          <div data-grid-card-metadata className="min-w-0 flex-1">{supportingMeta}{tags}</div>
          {entry.status==="published" ? <span data-grid-listen-slot aria-hidden="true" className="size-10 shrink-0" /> : null}
        </div>
      ) : null}
    </Link>
  );
  return entry.status==="published" ? <ListenCard href={href} title={entry.title} placement={featured?"featured":"grid"}>{card}</ListenCard> : card;
}
