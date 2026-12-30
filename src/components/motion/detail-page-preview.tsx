"use client";

import { ChevronLeft, CalendarRange, Tags, Clock, BriefcaseBusiness, FolderKanban, AudioLines, Play, ChevronsUpDown, Sparkles, Link2, Share2 } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useIsPresent, useMotionValue, useSpring } from "framer-motion";
import { HeroMediaPreview } from "@/components/ui/hero-media-preview";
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
    if (Array.isArray(value)) tags = value.filter((tag): tag is string => typeof tag === "string");
  } catch { /* malformed optional data is ignored */ }
  return {href:url.pathname, kind, title:anchor.dataset.cursorTitle, summary:anchor.dataset.cursorSummary, image:anchor.dataset.cursorImage ?? "", date:anchor.dataset.cursorDate ?? "", tags, readingTime:anchor.dataset.cursorReadingTime??"", role:anchor.dataset.cursorRole??"", sector:anchor.dataset.cursorSector??"", published:anchor.dataset.cursorPublished??"",hasContent:anchor.dataset.cursorHasContent==="true"};
}

export function previewAllowed() {
  return window.innerWidth >= 768 && window.matchMedia("(pointer: fine)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !document.fullscreenElement;
}

export function viewportSize() {
  return {width:document.documentElement.clientWidth||window.innerWidth,height:document.documentElement.clientHeight||window.innerHeight};
}

export function previewSize(viewport: {width:number;height:number}) {
  const scale = Math.min(PREVIEW_MAX_WIDTH / viewport.width, 220 / viewport.height, 0.35);
  return {width:viewport.width*scale,height:viewport.height*scale,scale};
}

/** Render real public entry metadata with the actual detail heading typography.
 * This is an inert miniature, not a second application instance. */
export function DetailPagePreview({data, viewport}: {data:DetailPreviewData;viewport:{width:number;height:number}}) {
  const article = data.kind === "blog";
  const reader = <div data-detail-reader className="flex max-w-3xl flex-wrap items-center gap-2">
    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/55 sm:h-12 sm:w-12"><Play className="size-5 fill-white text-white sm:size-[1.35rem]"/></div>
    <div className="relative flex h-11 min-w-0 items-center rounded-full border border-white/10 bg-black/55 px-3.5 sm:h-12"><AudioLines className="size-4 shrink-0 text-white/40"/><div className="ml-2 flex min-w-0 gap-3"><span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/40">Listen</span><span className="min-w-[4.5rem] text-[10px] text-white/40 sm:text-[11px]"> </span></div></div>
    <div className="relative flex h-11 w-44 shrink-0 items-center justify-between rounded-full border border-white/10 bg-black/55 px-3.5 sm:h-12 sm:w-56"><span className="truncate text-[11px] text-white/80 sm:text-xs">Auto — best browser voice</span><ChevronsUpDown className="size-3.5 shrink-0 text-white/40"/></div>
  </div>;
  return (
    <div aria-hidden="true" inert className="relative overflow-hidden bg-[#050505] text-white" style={viewport}>
      <div className="relative mx-auto flex h-12 w-full max-w-[1600px] items-center justify-between px-4 sm:px-8 lg:px-10">
        <span className="font-mono text-sm uppercase text-white/80">Ishant Kumar</span>
        <div className="flex items-center">{navLinks.map(link=><span key={link.href} className="rounded-full px-4 py-2 text-sm text-white">{link.label}</span>)}</div>
      </div>
      <div data-detail-layout className={`relative mx-auto w-full ${article ? "max-w-[1100px]" : "max-w-[1300px]"} px-5 pb-24 sm:px-8 lg:px-10 xl:pr-32 2xl:pr-40`}>
        <div data-detail-intro className="scroll-mt-28 border-b border-white/8 pb-14 pt-14 sm:pb-18 sm:pt-20">
          <div className="-ml-2 mb-6 flex w-fit items-center rounded-full py-2 pl-2 pr-4 text-sm text-white"><ChevronLeft size={24} /> Back to {article ? "blogs" : "projects"}</div>
          <div className="mt-8 space-y-8">
            {article ? <DetailIntroCopy kind="blog" title={data.title} summary={data.summary} preview /> :
              <div><DetailIntroCopy kind="project" title={data.title} summary={data.summary} date={data.date} preview /></div>}
          </div>
        </div>
        {(!article || data.image) && <div data-detail-cover className="scroll-mt-28 py-12 sm:py-16"><HeroMediaPreview image={data.image} title={data.title} subtitle={article?"Cover image":data.sector} miniature /></div>}
        <div className={`space-y-8 pb-12 sm:pb-16 ${article&&!data.image?"pt-12 sm:pt-16":""}`}>
          {reader}
            <div data-detail-meta className="max-w-3xl rounded-[2rem] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.045),rgba(255,255,255,0.02))] p-5">
              <div className="flex items-center gap-2.5"><span className="size-1.5 rounded-full bg-amber-200/70" /><span className="text-[0.65rem] uppercase tracking-[0.32em] text-white/40">{article ? "Post metadata" : "Project metadata"}</span></div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {article ? <>
                  <MetaTile icon={CalendarRange} label="Published"><p className="text-sm leading-6 text-white/80">{data.published||data.date||"—"}</p></MetaTile>
                  <MetaTile icon={Clock} label="Reading time"><p className="text-sm leading-6 text-white/80">{data.readingTime||"—"}</p></MetaTile>
                </> : <>
                  <MetaTile icon={BriefcaseBusiness} label="Role"><p className="text-sm leading-6 text-white/80">{data.role||"—"}</p></MetaTile>
                  <MetaTile icon={FolderKanban} label="Sector"><p className="text-sm leading-6 text-white/80">{data.sector||"—"}</p></MetaTile>
                  <MetaTile icon={CalendarRange} label="Published"><p className="text-sm leading-6 text-white/80">{data.published||"—"}</p></MetaTile>
                </>}
                <MetaTile icon={Tags} label="Tags" className="sm:col-span-2"><div className="flex flex-wrap gap-1.5">{data.tags.map((tag,index)=><span key={index} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs leading-none text-white/58">{tag}</span>)}</div></MetaTile>
                {data.hasContent && <MetaTile icon={Sparkles} label="Ask AI" className="sm:col-span-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 text-[11px] font-medium text-white/70"><Link2 className="size-3.5"/>Copy link</span>
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 text-[11px] font-medium text-white/70"><Share2 className="size-3.5"/>Share</span>
                    <span className="mx-1 h-4 w-px bg-white/10"/>{[0,1,2].map(i=><span key={i} className="inline-flex size-8 items-center justify-center rounded-full border border-white/10 bg-[#1e1e1e]"><span className="size-3.5 rounded-full border border-white/30"/></span>)}<span className="ml-1.5 text-[11px] text-white/25">link only</span>
                  </div>
                </MetaTile>}
              </div>
            </div>
        </div>
      </div>
      <div className="absolute right-4 top-1/2 flex w-[44px] -translate-y-1/2 flex-col items-center gap-3 rounded-full bg-white/[0.05] py-4 shadow-[0_14px_40px_rgba(0,0,0,0.35)] sm:right-6 xl:right-7 2xl:right-10">
        <span className="text-[0.62rem] uppercase leading-tight tracking-[0.28em] text-white/68 [writing-mode:vertical-rl] rotate-180">{article?"Blog":"Project"}</span><span className="flex size-7 items-center justify-center"><ChevronLeft className="size-4 text-white/70" strokeWidth={1.75}/></span>
      </div>
    </div>
  );
}

type MovePreview = (left:number,top:number)=>void;

function HoverPreviewFrame({data,viewport,moveRef,position}:{data:DetailPreviewData;viewport:{width:number;height:number};moveRef:React.RefObject<MovePreview|null>;position:()=>void}) {
  const present=useIsPresent();
  const size=previewSize(viewport);
  const x=useSpring(-9999,{stiffness:480,damping:45,mass:0.75});
  const y=useMotionValue(0);
  useLayoutEffect(()=>{
    if(!present)return;
    let first=true;
    const move:MovePreview=(left,top)=>{
      if(first){x.jump(left);first=false;}else{x.set(left);}
      y.set(top);
    };
    moveRef.current=move;
    position();
    return ()=>{if(moveRef.current===move)moveRef.current=null;x.stop();};
  },[present,moveRef,position,x,y]);
  useLayoutEffect(()=>{if(present)position();},[present,viewport,position]);
  return <motion.div data-detail-hover-preview={present?data.href:undefined} data-detail-hover-frame aria-hidden="true"
    className="pointer-events-none fixed left-0 top-0 z-[9998] overflow-hidden rounded-xl outline outline-1 outline-white/20 bg-[#050505] shadow-[0_20px_55px_rgba(0,0,0,0.55)]"
    style={{width:size.width,height:size.height,x,y,transformOrigin:"center bottom"}}
    initial={{opacity:0,filter:"blur(12px)",scale:1}}
    animate={{opacity:1,filter:"blur(0px)",scale:1}}
    exit={{opacity:0,filter:"blur(10px)",scale:0.94,transition:{duration:0.2,ease:[0.33,1,0.68,1]}}}
    transition={{duration:0.25,ease:[0.16,1,0.3,1]}}>
      <div style={{width:viewport.width,height:viewport.height,transform:`scale(${size.scale})`,transformOrigin:"top left"}}><DetailPagePreview data={data} viewport={viewport}/></div>
    </motion.div>;
}

export function DetailHoverPreview() {
  const [data,setData] = useState<DetailPreviewData | null>(null);
  const [viewport,setViewport] = useState({width:0,height:0});
  const moveRef = useRef<MovePreview | null>(null);
  const target = useRef<HTMLAnchorElement | null>(null);
  const point = useRef({x:0,y:0});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const position=useCallback(() => {
    if (!moveRef.current) return;
    const viewport=viewportSize();
    const {width,height}=previewSize(viewport);
    const {x,y}=point.current;
    const left=Math.max(8,Math.min(viewport.width-width-8,x+width+24<=viewport.width?x+20:x-width-20));
    const top=Math.max(8,Math.min(viewport.height-height-8,y-height*0.5));
    moveRef.current(left,top);
  },[]);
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
  },[position]);
  return <AnimatePresence>
    {data && viewport.width>0 && <HoverPreviewFrame key={data.href} data={data} viewport={viewport} moveRef={moveRef} position={position}/>}
  </AnimatePresence>;
}
