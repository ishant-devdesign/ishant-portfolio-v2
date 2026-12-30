// Shared visible heading and summary for actual article/project pages and
// their non-interactive preview. Preview has no duplicate semantic heading.
export function DetailIntroCopy({
  kind, title, summary, date, preview = false,
}: {
  kind: "blog" | "project";
  title: string;
  summary: string;
  date?: string;
  preview?: boolean;
}) {
  const Heading = preview ? "div" : "h1";
  const article = kind === "blog";
  return <>
    {!article && <p className="text-[0.66rem] uppercase tracking-[0.36em] text-white/30">{date}</p>}
    <Heading
      data-detail-title
      data-tts-read={preview ? undefined : true}
      className={`font-heading ${article ? "" : "mt-4 "}max-w-5xl text-balance text-5xl leading-none text-white sm:text-7xl`}
    >{title}</Heading>
    <p data-detail-summary data-tts-read={preview ? undefined : true} className={`${article ? "" : "mt-6 "}max-w-3xl text-balance text-lg leading-8 text-white/58`}>{summary}</p>
  </>;
}
