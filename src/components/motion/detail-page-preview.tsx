"use client";

import { ChevronLeft, CalendarRange, Tags, Clock, BriefcaseBusiness, FolderKanban, AudioLines, Play, ChevronsUpDown, Sparkles, Link2, Share2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { navLinks } from "@/lib/site-config";
import { DetailIntroCopy } from "@/components/content/detail-intro-copy";
import { MetaTile } from "@/components/content/meta-tile";

export type DetailPreviewData = {
  href: string;
  kind: "blog" | "project";
  title: string;
  summary: string;
  image: string;
  date: string;
  tags: string[];
  readingTime: string;
  role: string;
  sector: string;
  published: string;
  hasContent: boolean;
};

export const PREVIEW_DWELL_MS = 170;
const PREVIEW_MAX_WIDTH = 340;

export function readDetailPreview(anchor: HTMLAnchorElement | null): DetailPreviewData | null {
  // Only explicitly published card summaries are eligible. Never fetch
  // admin routes, drafts, HTML, scripts or private content.
  if (!anchor || anchor.dataset.cursorPreviewEnabled !== "true") return null;
  let url: URL;
  try { url = new URL(anchor.href); } catch { return null; }
  if (url.origin !== location.origin || url.search || url.hash) return null;
  const match = /^\/(blogs|projects)\/[a-zA-Z0-9_-]+$/.exec(url.pathname);
  if (!match || url.pathname.endsWith("/new")) return null;
  const kind = match[1] === "blogs" ? "blog" : "project";
  if (anchor.dataset.cursorPreview !== kind || !anchor.dataset.cursorTitle || !anchor.dataset.cursorSummary) return null;
  let tags: string[] = [];
  try {
    const value: unknown = JSON.parse(anchor.dataset.cursorTags ?? "[]");
    if (Array.isArray(value)) tags = value.filter((tag): tag is string => typeof tag === "string").slice(0, 8);
  } catch { /* malformed optional data is ignored */ }
  return {href:url.pathname, kind, title:anchor.dataset.cursorTitle, summary:anchor.dataset.cursorSummary, image:anchor.dataset.cursorImage ?? "", date:anchor.dataset.cursorDate ?? "", tags, readingTime:anchor.dataset.cursorReadingTime??"", role:anchor.dataset.cursorRole??"", sector:anchor.dataset.cursorSector??"", published:anchor.dataset.cursorPublished??"",hasContent:anchor.dataset.cursorHasContent==="true"};
}

export function previewAllowed() {
  return window.innerWidth >= 768 && window.matchMedia("(pointer: fine)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !document.fullscreenElement;
}

export function viewportSize() {
  return {width:window.innerWidth,height:window.innerHeight};
}

export function previewSize(viewport: {width:number;height:number}) {
  const scale = Math.min(PREVIEW_MAX_WIDTH / viewport.width, 220 / viewport.height, 0.35);
  return {width:viewport.width*scale,height:viewport.height*scale,scale};
}

/** Render real public entry metadata with the actual detail heading typography.
 * This is an inert miniature, not a second application instance. */
export function DetailPagePreview({data, viewport}: {data:DetailPreviewData;viewport:{width:number;height:number}}) {
  const article = data.kind === "blog";
  return (
    <div aria-hidden="true" inert className="relative overflow-hidden bg-[#050505] text-white" style={viewport}>
      <div className="relative mx-auto flex h-12 w-full max-w-[1600px] items-center justify-between px-4 sm:px-8 lg:px-10">
        <span className="font-mono text-sm uppercase text-white/80">Ishant Kumar</span>
        <div className="flex items-center">{navLinks.map(link=><span key={link.href} className="rounded-full px-4 py-2 text-sm text-white">{link.label}</span>)}</div>
      </div>
      <div className={`relative mx-auto w-full ${article ? "max-w-[1100px]" : "max-w-[1300px]"} px-5 pb-24 sm:px-8 lg:px-10 xl:pr-32 2xl:pr-40`}>
        <div className="border-b border-white/8 pb-14 pt-14 sm:pb-18 sm:pt-20">
          <div className="-ml-2 mb-6 flex w-fit items-center rounded-full py-2 pl-2 pr-4 text-sm text-white"><ChevronLeft size={24} /> Back to {article ? "blogs" : "projects"}</div>
          <div className="mt-8 space-y-8">
            <DetailIntroCopy kind={data.kind} title={data.title} summary={data.summary} date={data.date} preview />
            <div className="flex max-w-3xl flex-wrap items-center gap-2">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] sm:h-12 sm:w-12"><Play className="size-4 fill-white text-white"/></div>
              <div className="flex h-11 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 sm:h-12"><AudioLines className="size-4 text-white/40"/><span className="text-[10px] uppercase tracking-[0.14em] text-white/40">Listen</span></div>
              <div className="flex h-11 items-center gap-5 rounded-full border border-white/10 px-4 sm:h-12"><span className="text-xs text-white/75">Auto — best browser voice</span><ChevronsUpDown className="size-3.5 text-white/40"/></div>
            </div>
            <div className="max-w-3xl rounded-[2rem] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.045),rgba(255,255,255,0.02))] p-5">
              <div className="flex items-center gap-2.5"><span className="size-1.5 rounded-full bg-amber-200/70" /><span className="text-[0.65rem] uppercase tracking-[0.32em] text-white/40">{article ? "Post metadata" : "Project metadata"}</span></div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {article ? <>
                  <MetaTile icon={CalendarRange} label="Published"><p className="text-sm leading-6 text-white/80">{data.published||data.date||"—"}</p></MetaTile>
                  {data.readingTime && <MetaTile icon={Clock} label="Reading time"><p className="text-sm leading-6 text-white/80">{data.readingTime}</p></MetaTile>}
                </> : <>
                  {data.role && <MetaTile icon={BriefcaseBusiness} label="Role"><p className="text-sm leading-6 text-white/80">{data.role}</p></MetaTile>}
                  {data.sector && <MetaTile icon={FolderKanban} label="Sector"><p className="text-sm leading-6 text-white/80">{data.sector}</p></MetaTile>}
                  {data.published && <MetaTile icon={CalendarRange} label="Published"><p className="text-sm leading-6 text-white/80">{data.published}</p></MetaTile>}
                </>}
                {!!data.tags.length && <MetaTile icon={Tags} label="Tags" className="sm:col-span-2"><div className="flex flex-wrap gap-1.5">{data.tags.map((tag,index)=><span key={index} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs leading-none text-white/58">{tag}</span>)}</div></MetaTile>}
                {data.hasContent && <MetaTile icon={Sparkles} label="Ask AI" className="sm:col-span-2">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] text-white/70"><Link2 className="size-3.5"/>Copy link</span>
                    <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] text-white/70"><Share2 className="size-3.5"/>Share</span>
                    <span className="text-[11px] text-white/35">link only</span>
                  </div>
                </MetaTile>}
              </div>
            </div>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {data.image && <div className="py-12 sm:py-16"><img src={data.image} alt="" loading="lazy" decoding="async" className="w-full rounded-2xl border border-white/10 object-contain" /></div>}
      </div>
      <div className="absolute right-7 top-1/2 flex -translate-y-1/2 flex-col items-center gap-3 rounded-full bg-white/[0.055] px-4 py-5">
        <span className="text-[10px] uppercase tracking-[0.22em] text-white/70 [writing-mode:vertical-rl] rotate-180">{article?"Blog":"Project"}</span><ChevronLeft className="size-4 text-white/65"/>
      </div>
    </div>
  );
}

export function DetailHoverPreview() {
  const [data,setData] = useState<DetailPreviewData | null>(null);
  const [viewport,setViewport] = useState({width:0,height:0});
  const host = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLAnchorElement | null>(null);
  const point = useRef({x:0,y:0});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function position() {
    const el=host.current;
    if (!el) return;
    const {width,height}=previewSize(viewportSize());
    const {x,y}=point.current;
    const left=Math.max(8,Math.min(window.innerWidth-width-8,x+width+24<=window.innerWidth?x+20:x-width-20));
    const top=Math.max(8,Math.min(window.innerHeight-height-8,y-height*0.5));
    el.style.transform=`translate3d(${left}px,${top}px,0)`;
  }
  useLayoutEffect(() => { position(); }, [data,viewport]);
  useEffect(() => {
    function clear() {
      if(timer.current) clearTimeout(timer.current);
      timer.current=null; target.current=null; setData(current=>current===null?current:null);
    }
    function sync() {
      if(!previewAllowed() || document.querySelector("[data-detail-zoom-overlay]")) {clear();return;}
      const el=document.elementFromPoint(point.current.x,point.current.y);
      const anchor=el?.closest<HTMLAnchorElement>("a[data-cursor-preview-enabled]")??null;
      if(anchor!==target.current) {
        clear();
        const next=readDetailPreview(anchor);
        if(next && anchor){
          target.current=anchor;
          timer.current=setTimeout(()=>{
            if(target.current!==anchor || !anchor.isConnected || !previewAllowed())return;
            const hovered=document.elementFromPoint(point.current.x,point.current.y)?.closest("a");
            if(hovered!==anchor)return;
            setViewport(viewportSize());setData(next);
          },PREVIEW_DWELL_MS);
        }
      }
      position();
    }
    const move=(event:PointerEvent)=>{if(event.pointerType==="touch"){clear();return;}point.current={x:event.clientX,y:event.clientY};sync();};
    const resize=()=>{setViewport(viewportSize());sync();};
    window.addEventListener("pointermove",move,{passive:true});
    window.addEventListener("blur",clear);
    window.addEventListener("mouseleave",clear);
    window.addEventListener("scroll",sync,{passive:true,capture:true});
    window.addEventListener("resize",resize);
    window.addEventListener("popstate",clear);
    window.addEventListener("detail-preview:navigate",clear);
    const reduced=matchMedia("(prefers-reduced-motion: reduce)"),fine=matchMedia("(pointer: fine)");
    reduced.addEventListener("change",clear);fine.addEventListener("change",clear);
    return()=>{if(timer.current)clearTimeout(timer.current);window.removeEventListener("pointermove",move);window.removeEventListener("blur",clear);window.removeEventListener("mouseleave",clear);window.removeEventListener("scroll",sync,true);window.removeEventListener("resize",resize);window.removeEventListener("popstate",clear);window.removeEventListener("detail-preview:navigate",clear);reduced.removeEventListener("change",clear);fine.removeEventListener("change",clear);};
  },[]);
  if(!data || !viewport.width)return null;
  const size=previewSize(viewport);
  return <div ref={host} data-detail-hover-preview={data.href} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[9998] overflow-hidden rounded-xl outline outline-1 outline-white/20 bg-[#050505] shadow-[0_20px_55px_rgba(0,0,0,0.55)]" style={{width:size.width,height:size.height,transform:`translate3d(-9999px,0,0)`}}>
    <div style={{width:viewport.width,height:viewport.height,transform:`scale(${size.scale})`,transformOrigin:"top left"}}><DetailPagePreview data={data} viewport={viewport}/></div>
  </div>;
}
