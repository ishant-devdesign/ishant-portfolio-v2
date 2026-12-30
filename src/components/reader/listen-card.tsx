"use client";

import {useEffect,useRef,useState,type ReactNode} from "react";
import {AudioLines,Headphones,Play,X} from "lucide-react";
import {AUTO_VOICE_KEY} from "@/hooks/use-article-reader";
import {KOKORO_VOICES} from "@/lib/reader/kokoro";
import {useListenMenu} from "./reader-provider";

/** An ordinary link remains the card's primary action. The independent
 * Listen button and menu are siblings, never nested interactive controls. */
export function ListenCard({href,title,children}:{href:string;title:string;children:ReactNode}){
  const site=useListenMenu();
  const [open,setOpen]=useState(false);
  const [voice,setVoice]=useState(AUTO_VOICE_KEY);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const buttonRef=useRef<HTMLButtonElement|null>(null);
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
  function cancelTimer(){if(timer.current)clearTimeout(timer.current);timer.current=null;}
  function close(){cancelTimer();setOpen(false);}
  if(!site)return <>{children}</>;
  const current=site.source?.href===href&&(site.sessionActive||site.loading);
  return <div className={`group/listen-card relative h-full min-w-0 ${open?"z-30":""}`}
    onPointerEnter={event=>{if(event.pointerType==="mouse"&&window.matchMedia("(hover: hover)").matches){cancelTimer();timer.current=setTimeout(()=>setOpen(true),220);}}}
    onPointerLeave={()=>{cancelTimer();timer.current=setTimeout(()=>{if(!buttonRef.current?.parentElement?.contains(document.activeElement))setOpen(false);},180);}}
    onBlur={event=>{if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget))close();}}
    onKeyDown={event=>{if(event.key==="Escape"){close();buttonRef.current?.focus();}}}>
      {children}
      <div className={`absolute right-3 top-3 z-10 transition-opacity sm:right-4 sm:top-4 ${open?"opacity-100":"[@media(hover:hover)]:opacity-0 group-hover/listen-card:opacity-100 group-focus-within/listen-card:opacity-100"}`}>
        <button ref={buttonRef} type="button" aria-label={`Listen to ${title}`} aria-expanded={open}
          className="flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-black/85 px-3 text-xs text-white/85 shadow-lg backdrop-blur-lg hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-white"
          onClick={()=>{cancelTimer();setOpen(value=>!value);}}
          ><Headphones size={15}/><span>{current?(site.playing?"Playing":site.loading?"Preparing":"Paused"):"Listen"}</span></button>
        {open&&<div data-listen-menu role="group" aria-label={`Listen options for ${title}`} className="absolute right-0 top-12 w-[min(17rem,calc(100vw-4rem))] rounded-2xl border border-white/15 bg-[#111]/98 p-3 shadow-2xl backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-xs font-medium text-white/80"><AudioLines size={15}/> Article audio</span><button type="button" aria-label="Close Listen menu" className="rounded-full p-1 text-white/65 hover:bg-white/10" onClick={close}><X size={15}/></button></div>
          <label className="block text-[11px] text-white/60">Voice
            <select aria-label="Voice" value={voice} onChange={event=>setVoice(event.target.value)} className="mt-1.5 block h-10 w-full rounded-xl border border-white/10 bg-neutral-900 px-2 text-xs text-white">
              <option value={AUTO_VOICE_KEY}>Auto — best browser voice</option>
              {site.browserVoices.map(item=><option key={item.voiceURI} value={item.voiceURI}>{item.name}</option>)}
              <optgroup label="AI voices (local processing)">{KOKORO_VOICES.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>
            </select>
          </label>
          <button type="button" className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white text-xs font-semibold text-black hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-white" onClick={()=>{
            if(current){if(!site.loading)site.toggle();}else site.start({href,title},voice);
            close();
          }}><Play size={14} fill="currentColor"/>{current?(site.loading?"Preparing":site.playing?"Pause":"Resume"):"Start listening"}</button>
        </div>}
      </div>
    </div>;
}
