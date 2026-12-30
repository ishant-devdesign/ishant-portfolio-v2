"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import {AnimatePresence,motion,useReducedMotion} from "framer-motion";
import {ArrowUpRight,AudioLines,ChevronDown,ChevronUp,Minimize2,Loader2,Pause,Play,SkipBack,SkipForward,Sparkles,X} from "lucide-react";
import {cn} from "@/lib/utils";
import {readerPillClass as pillClass} from "./reader-chrome";
import {useSiteReader} from "./reader-provider";

const roundButton=cn(pillClass,"size-11 shrink-0 justify-center p-0 sm:size-12 focus-visible:outline-2 focus-visible:outline-white");
const stepButton="flex size-8 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 sm:size-9 focus-visible:outline-2 focus-visible:outline-white";

export function PersistentReaderDock(){
  const pathname=usePathname();
  const reduceMotion=useReducedMotion();
  const {reader,source,loading,error,stop}=useSiteReader();
  const [seek,setSeek]=useState<number|null>(null);
  const [transcriptCollapsed,setTranscriptCollapsed]=useState(false);
  const [minimized,setMinimized]=useState(false);
  const [aboveScrollTop,setAboveScrollTop]=useState(false);
  useEffect(()=>{
    if(!minimized)return;
    const update=()=>setAboveScrollTop(window.scrollY>380);
    const raf=window.requestAnimationFrame(update);
    window.addEventListener("scroll",update,{passive:true});
    return()=>{window.cancelAnimationFrame(raf);window.removeEventListener("scroll",update);};
  },[minimized]);
  const commitSeek=()=>{if(seek!==null){reader.seekToPercent(seek/100);setSeek(null);}};
  const visible=Boolean(source&&(reader.sessionActive||loading||error));
  const busy=loading||reader.status==="loading-voice"||reader.status==="processing";
  const transcript=source&&pathname!==source.href;
  const progress=seek??Math.round(reader.progress*100);
  const status=error?"Unavailable":loading?"Loading…":reader.status==="loading-voice"?`Preparing AI voice… ${reader.modelPct}%`:reader.status==="processing"?"Converting…":reader.status==="paused"?"Paused":reader.notice||`~${reader.minutesLeft} min left`;
  return <AnimatePresence mode="wait">{visible&&source&&(minimized?
    <motion.button key="mini-reader" type="button"
      data-minimized-reader
      aria-label="Expand audio player"
      title={`Expand audio player — ${source.title}`}
      data-cursor="Expand audio player"
      onClick={()=>setMinimized(false)}
      className={cn(roundButton,"fixed bottom-6 left-4 z-[240] sm:left-6 md:left-auto md:right-6 xl:right-7 2xl:right-10 motion-safe:transition-[bottom] motion-safe:duration-[280ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",aboveScrollTop&&"md:bottom-[5.25rem]")}
      initial={{opacity:0,scale:0.9,y:12}} animate={{opacity:1,scale:1,y:0}} exit={{opacity:0,scale:0.9,y:12}}
      transition={{duration:0.22,ease:[0.22,1,0.36,1]}}>
      <AudioLines className={cn("size-5",reader.playing?"text-white":"text-white/55")}/>
      {reader.playing&&<span aria-hidden="true" className="absolute right-2 top-2 size-1.5 rounded-full bg-amber-200"/>}
    </motion.button>:
    <motion.aside key="full-reader"
    data-persistent-reader
    aria-label="Article audio player"
    className="fixed bottom-6 left-4 right-20 z-[240] flex flex-col gap-2 sm:right-22 lg:left-1/2 lg:right-auto lg:w-[min(94vw,46rem)] lg:-translate-x-1/2"
    initial={{opacity:0,y:24,scale:0.96}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:16,scale:0.96}}
    transition={{duration:0.25,ease:[0.22,1,0.36,1]}}>
      {transcript&&<div data-reader-transcript className={cn(pillClass,"flex-col items-stretch gap-2 rounded-2xl p-4")}>
        <div className="flex min-w-0 items-center gap-2 text-[11px] text-white/45"><AudioLines size={14} className="shrink-0"/><Link href={source.href} aria-label={`${source.title} — click to return to source`} data-cursor="Return to source" className="group/source relative -ml-1 flex w-fit min-w-0 max-w-full shrink items-center gap-1 rounded-full px-1.5 py-1 font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"><span className="truncate">{source.title}</span><ArrowUpRight size={12} className="shrink-0 text-white/40 transition-colors group-hover/source:text-white group-focus-visible/source:text-white"/><span role="tooltip" className="pointer-events-none absolute bottom-full left-0 z-10 mb-2 whitespace-nowrap rounded-full border border-white/10 bg-black/90 px-2.5 py-1.5 text-[11px] text-white opacity-0 shadow-xl transition-opacity group-hover/source:opacity-100 group-focus-visible/source:opacity-100">Click to return to source</span></Link><span className="ml-auto hidden shrink-0 uppercase tracking-[.13em] sm:block">Now reading</span><button type="button" aria-label={transcriptCollapsed?"Expand transcript":"Collapse transcript"} aria-expanded={!transcriptCollapsed} aria-controls="reader-caption-panel" title={transcriptCollapsed?"Expand transcript":"Collapse transcript"} onClick={()=>setTranscriptCollapsed(value=>!value)} className="ml-auto flex size-7 shrink-0 items-center justify-center rounded-full text-white/65 sm:ml-0 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white">{transcriptCollapsed?<ChevronUp size={16}/>:<ChevronDown size={16}/>}</button></div>
        {!transcriptCollapsed&&<p id="reader-caption-panel" data-reader-caption className="min-h-10 overflow-hidden text-sm leading-relaxed text-white/85">
          <AnimatePresence initial={false} mode="wait">
            {reader.caption?<motion.span key={reader.caption.text} data-reader-caption-line className="block"
              initial={reduceMotion?false:{y:10,filter:"blur(8px)",opacity:0}}
              animate={{y:0,filter:"blur(0px)",opacity:1}}
              exit={reduceMotion?{transition:{duration:0}}:{y:-10,filter:"blur(8px)",opacity:0,transition:{duration:0.14,ease:[0.22,1,0.36,1]}}}
              transition={{duration:reduceMotion?0:0.22,ease:[0.22,1,0.36,1]}}>
              {reader.caption.text.slice(0,reader.caption.wordStart)}<mark className="rounded bg-amber-200/25 px-0.5 text-white underline decoration-amber-200/60 underline-offset-2">{reader.caption.text.slice(reader.caption.wordStart,reader.caption.wordEnd)}</mark>{reader.caption.text.slice(reader.caption.wordEnd)}
            </motion.span>:<span key="reader-caption-placeholder">{loading?"Loading the article…":error||reader.notice||"Preparing the voice…"}</span>}
          </AnimatePresence>
        </p>}
      </div>}
      <div className="flex min-w-0 items-end gap-2">
        <button type="button" className={roundButton} disabled={Boolean(error)} data-cursor={busy?"Cancel":reader.playing?"Pause":"Listen"} aria-label={busy?"Cancel":reader.playing?"Pause reading":"Resume reading"} onClick={busy?stop:reader.toggle}>
          {busy?<Loader2 className="size-5 animate-spin text-white sm:size-[1.35rem]"/>:reader.playing?<Pause className="size-5 fill-white text-white sm:size-[1.35rem]"/>:<Play className="size-5 fill-white text-white sm:size-[1.35rem]"/>}
        </button>
        <div className={cn(pillClass,"hidden h-11 shrink-0 px-1 min-[400px]:flex sm:h-12")}>
          <button type="button" className={stepButton} aria-label="Previous section" disabled={busy||Boolean(error)} onClick={reader.prev}><SkipBack className="size-4"/></button>
          <button type="button" className={stepButton} aria-label="Next section" disabled={busy||Boolean(error)} onClick={reader.next}><SkipForward className="size-4"/></button>
        </div>
        <div data-cursor data-reader-progress-pill className={cn(pillClass,"h-11 min-w-0 flex-1 basis-0 gap-1 p-1 sm:h-12")}>
          <button type="button" className="shrink-0 select-none rounded-full px-2 py-3 text-[11px] font-medium text-white/80 hover:bg-white/10 hover:text-white sm:p-3 sm:text-xs" aria-label="Playback speed" onClick={reader.cycleRate}>{reader.rate} ×</button>
          <div data-reader-timeline className="group relative h-6 min-w-[1rem] flex-1 touch-none min-[360px]:min-w-[2rem] rounded-full">
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-white/25 group-has-[:focus-visible]:bg-white/50">
              <div data-reader-timeline-fill className={cn("h-full rounded-full bg-white",seek===null&&"transition-[width] duration-200")} style={{width:`${progress}%`}}/>
            </div>
            <input data-cursor-snap-parent="true" type="range" min={0} max={100} value={progress} disabled={busy||Boolean(error)} onChange={event=>setSeek(Number(event.currentTarget.value))} onPointerUp={commitSeek} onKeyUp={commitSeek} onBlur={commitSeek} aria-label="Reading progress" className="absolute inset-0 h-full w-full cursor-pointer opacity-0"/>
          </div>
          <span className={cn("hidden shrink-0 select-none whitespace-nowrap px-3 text-[11px] tabular-nums sm:block",reader.notice?"text-amber-200/80":"text-white/70")}>{status}</span>
        </div>
        {reader.engine==="kokoro"&&<div className={cn(pillClass,"hidden h-12 shrink-0 items-center gap-1.5 border-amber-200/20 bg-amber-200/10 px-3 sm:flex")}><Sparkles className="size-3.5 text-amber-100"/><span className="text-[11px] font-medium text-amber-100">AI</span></div>}
        <button type="button" className={roundButton} aria-label="Minimize audio player" title="Minimize audio player" data-cursor="Minimize" onClick={()=>setMinimized(true)}><Minimize2 className="size-4.5 text-white/70"/></button>
        <button type="button" className={roundButton} aria-label="Stop and close reader" onClick={stop}><X className="size-4.5 text-white/70"/></button>
      </div>
    </motion.aside>)}</AnimatePresence>;
}
