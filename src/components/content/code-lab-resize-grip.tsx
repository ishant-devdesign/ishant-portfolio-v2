"use client";

import { useEffect, useRef } from "react";

export function CodeLabResizeGrip({height,min,max,step,onChange,stacked}:{
  height:number;min:number;max:number;step:number;onChange:(height:number)=>void;
  stacked:()=>boolean;
}) {
  const drag=useRef<{id:number;startY:number;startHeight:number;factor:number}|null>(null);
  const clamp=(n:number)=>Math.max(min,Math.min(max,Math.round(n)));
  const finish=()=>{drag.current=null;delete document.body.dataset.codeLabResizing};
  useEffect(()=>()=>{if(drag.current)finish()},[]);
  return <div
    role="slider" tabIndex={0} aria-label="Resize Code Lab height" aria-orientation="vertical"
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={height} aria-valuetext={height+" pixels"}
    title="Drag vertically to resize, or use arrow keys"
    data-code-lab-resize-grip data-cursor-hide="true"
    className="code-lab-resize-grip grid size-11 shrink-0 touch-none place-items-end rounded-lg p-2 text-white/50 hover:bg-white/8 hover:text-white"
    onPointerDown={event=>{
      if(event.button!==0||drag.current)return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current={id:event.pointerId,startY:event.clientY,startHeight:height,factor:stacked()?2:1};
      document.body.dataset.codeLabResizing="true";
    }}
    onPointerMove={event=>{
      const active=drag.current;
      if(!active||active.id!==event.pointerId)return;
      onChange(clamp(active.startHeight+(event.clientY-active.startY)/active.factor));
    }}
    onPointerUp={event=>{
      if(drag.current?.id!==event.pointerId)return;
      if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
      finish();
    }}
    onPointerCancel={finish} onLostPointerCapture={finish}
    onKeyDown={event=>{
      let next:number;
      switch(event.key){
        // Up/down are physical resize directions, like dragging the grip.
        case "ArrowDown":case "ArrowRight":next=height+step;break;
        case "ArrowUp":case "ArrowLeft":next=height-step;break;
        case "PageDown":next=height+step*5;break;
        case "PageUp":next=height-step*5;break;
        case "Home":next=min;break;
        case "End":next=max;break;
        default:return;
      }
      event.preventDefault();onChange(clamp(next));
    }}
  >
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 17 17" fill="none" className="pointer-events-none">
      <path d="M3 14 14 3M8 14l6-6M13 14l1-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  </div>;
}
