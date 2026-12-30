"use client";

import {useEffect,useId,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {AudioLines,Headphones,Play,Pause,X} from "lucide-react";
import {AUTO_VOICE_KEY} from "@/hooks/use-article-reader";
import {KOKORO_VOICES} from "@/lib/reader/kokoro";
import {DropdownSelect} from "@/components/ui/dropdown-select";
import {useListenMenu} from "./reader-provider";

const MENU_EVENT="portfolio-listen-menu:open";

/** An ordinary link remains the card's primary action. Listen is a small
 * independent, always-visible button at the lower-right edge. */
type ListenPlacement="default"|"featured"|"grid"|"next";

export function ListenCard({href,title,children,placement="default"}:{href:string;title:string;children:ReactNode;placement?:ListenPlacement}){
  const site=useListenMenu();
  const id=useId();
  const [open,setOpen]=useState(false);
  const [voice,setVoice]=useState(AUTO_VOICE_KEY);
  const wrapperRef=useRef<HTMLDivElement|null>(null);
  const buttonRef=useRef<HTMLButtonElement|null>(null);
  const menuRef=useRef<HTMLDivElement|null>(null);
  const dropdownOpen=useRef(false);
  const openWithKeyboard=useRef(false);
  const browserVoices=site?.browserVoices;
  const options=useMemo(()=>[
    {value:AUTO_VOICE_KEY,label:"Auto — best browser voice"},
    ...KOKORO_VOICES.map(item=>({value:item.id,label:`✨ ${item.label}`})),
    ...(browserVoices??[]).map(item=>({value:item.voiceURI,label:item.name})),
  ],[browserVoices]);
  function close(){dropdownOpen.current=false;setOpen(false);}
  useEffect(()=>{
    if(!open)return;
    function outside(event:PointerEvent){
      const target=event.target;
      if(!(target instanceof HTMLElement))return;
      if(buttonRef.current?.contains(target)||menuRef.current?.contains(target)||target.closest(".listen-card-dropdown"))return;
      setOpen(false);
    }
    function key(event:KeyboardEvent){
      if(event.key==="Escape"&&!dropdownOpen.current){
        event.preventDefault();setOpen(false);buttonRef.current?.focus();
      }
    }
    function other(event:Event){if((event as CustomEvent<string>).detail!==id)setOpen(false);}
    document.addEventListener("pointerdown",outside,true);
    document.addEventListener("keydown",key);
    window.addEventListener(MENU_EVENT,other);
    return()=>{dropdownOpen.current=false;document.removeEventListener("pointerdown",outside,true);document.removeEventListener("keydown",key);window.removeEventListener(MENU_EVENT,other);};
  },[id,open]);
  useLayoutEffect(()=>{
    if(!open)return;
    const place=()=>{
      const button=buttonRef.current,menu=menuRef.current;
      if(!button||!menu)return;
      const rect=button.getBoundingClientRect();
      const gutter=12;
      if(rect.bottom<0||rect.top>window.innerHeight){menu.style.visibility="hidden";return;}
      menu.style.visibility="hidden";
      const width=Math.min(272,window.innerWidth-gutter*2);
      menu.style.width=`${width}px`;
      const height=menu.getBoundingClientRect().height;
      const above=rect.top-gutter,below=window.innerHeight-rect.bottom-gutter;
      const putAbove=above>=height+8||above>below;
      menu.style.left=`${Math.max(gutter,Math.min(rect.right-width,window.innerWidth-width-gutter))}px`;
      menu.style.top=`${Math.max(gutter,Math.min(putAbove?rect.top-height-8:rect.bottom+8,window.innerHeight-height-gutter))}px`;
      menu.style.visibility="visible";
    };
    place();
    if(openWithKeyboard.current)menuRef.current?.querySelector<HTMLButtonElement>('button[aria-label="Voice"]')?.focus();
    window.addEventListener("resize",place);
    window.addEventListener("scroll",place,true);
    return()=>{window.removeEventListener("resize",place);window.removeEventListener("scroll",place,true);};
  },[open]);
  // The Next card's text column moves above its image on mobile. Anchor
  // the independent button to the CTA row's fixed-size slot at either layout.
  useLayoutEffect(()=>{
    if(placement!=="next")return;
    const wrapper=wrapperRef.current,button=buttonRef.current;
    const slot=wrapper?.querySelector<HTMLElement>("[data-next-listen-slot]");
    if(!wrapper||!button||!slot)return;
    let active=true;
    const place=()=>{
      if(!active)return;
      const outer=wrapper.getBoundingClientRect(),anchor=slot.getBoundingClientRect();
      button.style.left=`${anchor.left-outer.left}px`;
      button.style.top=`${anchor.top-outer.top}px`;
      button.style.visibility="visible";
    };
    place();
    const observer=new ResizeObserver(place);
    observer.observe(wrapper);observer.observe(slot.parentElement??slot);
    window.addEventListener("resize",place);
    void document.fonts?.ready.then(place);
    return()=>{active=false;observer.disconnect();window.removeEventListener("resize",place);};
  },[placement]);
  if(!site)return <>{children}</>;
  const current=site.source?.href===href&&(site.sessionActive||site.loading);
  return <div ref={wrapperRef} className={`relative h-full min-w-0 ${placement==="default"?"[&>a]:pb-14":""}`}>
      {children}
      <button ref={buttonRef} type="button" aria-label={`Listen to ${title}`} aria-expanded={open} aria-controls={id} title={current?(site.playing?"Playing":"Resume audio"):"Listen"}
        data-listen-card-trigger data-cursor="Listen"
        className={`absolute z-10 flex size-10 items-center justify-center rounded-full border border-white/12 bg-black/65 text-white/85 shadow-lg backdrop-blur-lg transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white ${placement==="next"?"":"bottom-3 right-3 sm:bottom-4 sm:right-4"} ${current?"border-amber-200/30 text-amber-100":""}`}
        style={placement==="next"?{visibility:"hidden"}:undefined}
        onClick={event=>{if(open)close();else{openWithKeyboard.current=event.detail===0;window.dispatchEvent(new CustomEvent(MENU_EVENT,{detail:id}));setOpen(true);}}}
        ><Headphones size={17}/></button>
      {open&&typeof document!=="undefined"&&createPortal(
        <div ref={menuRef} id={id} data-listen-menu role="group" aria-label={`Listen options for ${title}`} className="fixed z-[310] w-[17rem] rounded-2xl border border-white/15 bg-[#111]/98 p-3 shadow-2xl backdrop-blur-xl" style={{visibility:"hidden"}}>
          <div className="mb-3 flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-xs font-medium text-white/80"><AudioLines size={15}/> Article audio</span><button type="button" aria-label="Close Listen menu" className="rounded-full p-1 text-white/65 hover:bg-white/10" onClick={()=>{close();buttonRef.current?.focus();}}><X size={15}/></button></div>
          <p className="mb-1.5 text-[11px] text-white/60">Voice</p>
          <DropdownSelect value={voice} options={options} onChange={setVoice} ariaLabel="Voice" appearance="heading"
            buttonClassName="h-10" searchable searchPlaceholder="Search voices…"
            menuClassName="listen-card-dropdown"
            onOpenChange={value=>{dropdownOpen.current=value;}} />
          <button type="button" className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white text-xs font-semibold text-black hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-white" onClick={()=>{
            if(current){if(!site.loading)site.toggle();}else site.start({href,title},voice);
            close();
          }}>{current&&site.playing?<Pause size={14} fill="currentColor"/>:<Play size={14} fill="currentColor"/>}{current?(site.loading?"Preparing":site.playing?"Pause":"Resume"):"Start listening"}</button>
        </div>,document.body)}
    </div>;
}
