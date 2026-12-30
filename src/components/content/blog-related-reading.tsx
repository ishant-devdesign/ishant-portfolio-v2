import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { RelatedBlog } from "@/lib/blog-related-reading";

export function BlogRelatedReading({ articles }: { articles: readonly RelatedBlog[] }) {
  if (articles.length === 0) return null;

  return (
    <section
      aria-labelledby="related-reading-title"
      data-related-reading
      className="border-t border-white/8 py-8 sm:py-10"
    >
      <div className="mb-5">
        <p className="text-[0.65rem] uppercase tracking-[0.32em] text-white/45">Explore the topic</p>
        <h2 id="related-reading-title" className="font-heading mt-2 text-2xl tracking-[-0.03em] text-white sm:text-3xl">
          Related reading
        </h2>
      </div>
      <ul role="list" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {articles.map(article => (
          <li key={article.slug} className="min-w-0">
            <Link
              href={`/blogs/${article.slug}`}
              className="group flex h-full min-w-0 flex-col justify-between gap-4 rounded-[1.35rem] border border-white/10 bg-white/[0.03] p-4 transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/75 motion-reduce:transition-none sm:p-5"
              data-cursor="Read related"
            >
              <div className="min-w-0">
                <h3 className="font-heading break-words text-lg leading-snug tracking-[-0.025em] text-white">{article.title}</h3>
                {article.reason ? <p className="mt-3 break-words text-sm leading-6 text-white/56">{article.reason}</p> : null}
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-white/58 transition-colors group-hover:text-white" aria-hidden="true">
                Read article <ArrowUpRight size={14} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
