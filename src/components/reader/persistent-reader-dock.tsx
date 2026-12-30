"use client";

import Link from "next/link";
import {useState} from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence,motion } from "framer-motion";
import { AudioLines,Loader2,Pause,Play,SkipBack,SkipForward,X } from "lucide-react";
import { useSiteReader } from "./reader-provider";

const button="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/80 transition hover:bg-white/10 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white";

export function PersistentReaderDock(){
  const pathname=usePathname();
  const {reader,source,loading,error,stop}=useSiteReader();
  const [seek,setSeek]=useState<number|null>(null);
  const commitSeek=()=>{if(seek!==null){reader.seekToPercent(seek/100);setSeek(null);}};
  const visible=Boolean(source&&(reader.sessionActive||loading||error));
  const busy=loading||reader.status==="loading-voice"||reader.status==="processing";
  const transcript=source&&pathname!==source.href;
  return <AnimatePresence>{visible&&source&&<motion.aside
    data-persistent-reader
    aria-label="Article audio player"
    className="fixed bottom-4 left-4 right-4 z-[240] mx-auto flex max-w-[44rem] flex-col gap-2 sm:bottom-6"
    initial={{opacity:0,y:18}} animate={{opacity:1,y:0}} exit={{opacity:0,y:14}}
    transition={{duration:0.22,ease:[0.22,1,0.36,1]}}>
      {transcript&&<div data-reader-transcript className="rounded-2xl border border-white/10 bg-[#101010]/95 p-4 shadow-xl backdrop-blur-xl">
        <div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[.18em] text-white/45"><AudioLines size={14}/><span>Now reading</span></div>
        <p className="max-h-28 overflow-y-auto text-sm leading-relaxed text-white/85">{reader.currentText|| (loading?"Loading the article…":error||reader.notice||"Preparing the voice…")}</p>
      </div>}
      <div className="flex flex-col gap-2 rounded-[1.75rem] border border-white/10 bg-black/85 p-2.5 shadow-[0_12px_42px_rgba(0,0,0,.45)] backdrop-blur-xl">
        <div className="flex items-center gap-2 px-2">
          <AudioLines size={15} className="shrink-0 text-white/40"/>
          <Link href={source.href} className="min-w-0 flex-1 truncate text-xs font-medium text-white/75 hover:text-white">{source.title}</Link>
          <span className="shrink-0 text-[10px] text-white/50">{error?"Unavailable":busy?"Preparing…":reader.status==="paused"?"Paused":reader.notice||`${reader.minutesLeft} min left`}</span>
        </div>
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <button type="button" className={button} disabled={busy||Boolean(error)} aria-label={reader.playing?"Pause reading":"Resume reading"} onClick={reader.toggle}>{busy?<Loader2 className="animate-spin" size={18}/>:reader.playing?<Pause size={18} fill="currentColor"/>:<Play size={16} fill="currentColor"/>}</button>
          <button type="button" className={button+" hidden sm:flex"} aria-label="Previous section" disabled={busy||Boolean(error)} onClick={reader.prev}><SkipBack size={15}/></button>
          <button type="button" className={button+" hidden sm:flex"} aria-label="Next section" disabled={busy||Boolean(error)} onClick={reader.next}><SkipForward size={15}/></button>
          <button type="button" className={button+" text-xs"} aria-label="Playback speed" onClick={reader.cycleRate}>{reader.rate}×</button>
          <input type="range" min={0} max={100} value={seek??Math.round(reader.progress*100)} disabled={busy||Boolean(error)} onChange={event=>setSeek(Number(event.currentTarget.value))} onPointerUp={commitSeek} onKeyUp={commitSeek} onBlur={commitSeek} aria-label="Reading progress" className="min-w-0 flex-1 accent-white"/>
          <button type="button" className={button} aria-label="Stop and close reader" onClick={stop}><X size={18}/></button>
        </div>
      </div>
    </motion.aside>}</AnimatePresence>;
}
