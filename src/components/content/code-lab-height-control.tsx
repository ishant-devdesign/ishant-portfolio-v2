"use client";

import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { mediaControlPillClass } from "@/components/ui/media-control-styles";
import { cn } from "@/lib/utils";

export function CodeLabHeightControl({value,min,max,step,onChange,onExpandedChange,controlClass}:{
  value:number;min:number;max:number;step:number;onChange:(value:number)=>void;onExpandedChange:(expanded:boolean)=>void;controlClass:string;
}) {
  const [hover,setHover]=useState(false);
  const [focus,setFocus]=useState(false);
  const [pinned,setPinned]=useState(false);
  const [drag,setDrag]=useState(false);
  const [dismissed,setDismissed]=useState(false);
  const touchOpen=useRef(false);
  const suppressClick=useRef(false);
  const expanded=!dismissed&&(hover||focus||pinned||drag);
  useLayoutEffect(()=>{onExpandedChange(expanded);return ()=>onExpandedChange(false)},[expanded,onExpandedChange]);
  const clamp=(next:number)=>Math.min(max,Math.max(min,Math.round((next-min)/step)*step+min));
  const position=(event:PointerEvent<HTMLDivElement>)=>{
    const rail=event.currentTarget.querySelector("[data-height-rail]")!.getBoundingClientRect();
    onChange(clamp(min+(event.clientX-rail.left)/Math.max(1,rail.width)*(max-min)));
  };
  const close=()=>{setPinned(false);setDismissed(true)};
  return <div data-cursor data-height-capsule className={cn(expanded ? cn(mediaControlPillClass,"h-[34px] w-full") : cn(controlClass,"w-fit p-0"),"absolute left-0 top-0 z-10 flex min-w-0 items-center")}
    onPointerEnter={event=>{if(event.pointerType==="mouse"){setHover(true);setDismissed(false)}}}
    onPointerLeave={event=>{if(event.pointerType==="mouse")setHover(false)}}
    onFocusCapture={event=>{if(event.target.matches(":focus-visible")){setFocus(true);setDismissed(false)}}}
    onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node)){setFocus(false);setPinned(false)}}}
    onKeyDown={event=>{if(event.key==="Escape")close()}}>
    <div role="button" tabIndex={0} aria-label="Adjust height" aria-expanded={expanded} title="Adjust height"
      className={cn("code-lab-height-trigger inline-flex shrink-0 items-center justify-center rounded-full px-3 py-2 text-xs leading-4",expanded ? "text-white/70" : "text-inherit")}
      onPointerDown={event=>{if(event.pointerType!=="mouse"){touchOpen.current=expanded;suppressClick.current=true;event.preventDefault()}}}
      onPointerUp={event=>{if(event.pointerType!=="mouse"){if(touchOpen.current)close();else{setDismissed(false);setPinned(true)}}}}
      onClick={event=>{if(suppressClick.current){suppressClick.current=false;return}if(event.detail===0){setDismissed(false);setPinned(true)}}}
      onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setDismissed(false);setPinned(true)}}}>
      Height
    </div>
    <AnimatePresence initial={false}>
      {expanded&&<motion.div key="height" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:.18}}
        className="flex min-w-0 flex-1 items-center overflow-hidden">
        <div role="slider" tabIndex={0} aria-label="Preview height" aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={value+" pixels"}
          className="code-lab-height-track relative mx-2 flex h-[32px] min-w-0 flex-1 touch-none items-center rounded-full"
          onPointerDown={event=>{if(event.button!==0)return;event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);setDrag(true);position(event)}}
          onPointerMove={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId))position(event)}}
          onPointerUp={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);setDrag(false)}}
          onLostPointerCapture={()=>setDrag(false)}
          onKeyDown={event=>{let next:number;switch(event.key){case "ArrowLeft":case "ArrowDown":next=value-step;break;case "ArrowUp":case "ArrowRight":next=value+step;break;case "PageDown":next=value-5*step;break;case "PageUp":next=value+5*step;break;case "Home":next=min;break;case "End":next=max;break;default:return}event.preventDefault();onChange(clamp(next))}}>
          <div data-height-rail className="h-[6px] w-full rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{width:((value-min)/Math.max(1,max-min)*100)+"%"}}/></div>
        </div>
        <span className="mr-3 w-[6ch] shrink-0 whitespace-nowrap text-right text-xs font-medium tabular-nums text-white">{value}px</span>
      </motion.div>}
    </AnimatePresence>
  </div>
}
