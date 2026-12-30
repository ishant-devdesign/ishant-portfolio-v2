"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Point={x:number;y:number};
const center:Point={x:0,y:0};

export function CodeLabPreviewCanvas({expanded,mobile,height,children,resetKey}:{
  expanded:boolean;mobile:boolean;height:number;children:ReactNode;resetKey:number;
}) {
  const canvasRef=useRef<HTMLDivElement>(null);
  const frameRef=useRef<HTMLDivElement>(null);
  const drag=useRef<{id:number;x:number;y:number;origin:Point}|null>(null);
  const [offset,setOffset]=useState<Point>(center);
  const [dragging,setDragging]=useState(false);
  const bounds=()=>{
    const canvas=canvasRef.current,frame=frameRef.current;
    return {x:Math.max(0,((canvas?.clientWidth??0)-(frame?.offsetWidth??0))/2-8),
      y:Math.max(0,((canvas?.clientHeight??0)-(frame?.offsetHeight??0))/2-8)};
  };
  const clamp=(point:Point)=>{
    const limit=bounds();
    return {x:Math.max(-limit.x,Math.min(limit.x,point.x)),y:Math.max(-limit.y,Math.min(limit.y,point.y))};
  };
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(()=>setOffset(old=>{
      const next=clamp(old);return next.x===old.x&&next.y===old.y?old:next;
    }));
    if(canvasRef.current)observer.observe(canvasRef.current);
    if(frameRef.current)observer.observe(frameRef.current);
    return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{setOffset(center)},[resetKey,mobile,expanded]);
  const finish=()=>{drag.current=null;setDragging(false);delete document.body.dataset.codeLabPanning};
  useEffect(()=>()=>{if(drag.current)delete document.body.dataset.codeLabPanning},[]);;
  return <div ref={canvasRef} data-code-lab-preview-canvas
    className={cn("relative isolate min-w-0 overflow-hidden bg-[#151515]",expanded&&"min-h-0 flex-1")}
    style={expanded?undefined:{height:height+58}}>
    <div data-code-lab-pan-surface tabIndex={0} role="region" aria-label="Preview canvas. Drag background to pan, arrow keys move view, Home centers view."
      data-cursor-hide="true" className={cn("absolute inset-0 touch-none bg-[radial-gradient(circle,rgba(255,255,255,.09)_1px,transparent_1px)] bg-[length:18px_18px] outline-none focus-visible:outline-2 focus-visible:outline-white/60",dragging?"cursor-grabbing":"cursor-grab")}
      onPointerDown={event=>{
        if(event.button!==0||drag.current)return;
        event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);
        drag.current={id:event.pointerId,x:event.clientX,y:event.clientY,origin:offset};document.body.dataset.codeLabPanning="true";setDragging(true);
      }}
      onPointerMove={event=>{
        const active=drag.current;if(!active||active.id!==event.pointerId)return;
        setOffset(clamp({x:active.origin.x+event.clientX-active.x,y:active.origin.y+event.clientY-active.y}));
      }}
      onPointerUp={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);finish()}}
      onPointerCancel={finish} onLostPointerCapture={finish}
      onKeyDown={event=>{
        let next:Point;
        switch(event.key){
          case "ArrowLeft":next={x:offset.x-24,y:offset.y};break;
          case "ArrowRight":next={x:offset.x+24,y:offset.y};break;
          case "ArrowUp":next={x:offset.x,y:offset.y-24};break;
          case "ArrowDown":next={x:offset.x,y:offset.y+24};break;
          case "Home":next=center;break;
          default:return;
        }
        event.preventDefault();setOffset(clamp(next));
      }}
    />
    <div ref={frameRef} data-code-lab-preview-frame
      className="absolute left-1/2 top-1/2 flex min-h-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#101010] shadow-lg"
      style={{width:mobile?390:1080,maxWidth:"calc(100% - 32px)",maxHeight:"calc(100% - 32px)",height:expanded?"min(720px, calc(100% - 32px))":height+2,
        transform:`translate(calc(-50% + ${offset.x}px),calc(-50% + ${offset.y}px))`}}>
      {children}
    </div>
  </div>;
}
