"use client";

import { motion, useInView, type HTMLMotionProps } from "framer-motion";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type RevealInViewProps = Omit<HTMLMotionProps<"div">, "children"> & {
  children: ReactNode;
  delay?: number;
  y?: number;
  blur?: number;
  once?: boolean;
  /** The expanded miniature already animates the first screen. */
  instantOnDetailLanding?: string;
};

export function RevealInView({
  children,
  className,
  delay = 0,
  y = 28,
  blur = 10,
  once = false,
  instantOnDetailLanding,
  ...rest
}: RevealInViewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [instantLanding,setInstantLanding]=useState(false);
  useLayoutEffect(()=>{
    if(!instantOnDetailLanding||document.body.dataset.detailZoomTarget!==instantOnDetailLanding||!ref.current)return;
    // Only the initially visible portion is represented in the miniature.
    // Below-fold content retains its usual scroll reveal. Using document
    // coordinates works even before the landing scroll reset.
    const top=ref.current.getBoundingClientRect().top+window.scrollY;
    if(top<window.innerHeight+32)setInstantLanding(true);
  },[instantOnDetailLanding]);

  const isInView = useInView(ref, {
    once,
    margin: "0px 0px -200px 0px",
  });

  return (
    <motion.div
      data-reveal-in-view
      ref={ref}
      className={cn(className)}
      initial={{
        opacity: 0,
        y: y * 0.8,
        scale: 0.985,
        filter: `blur(${blur}px)`,
      }}
      animate={
        isInView || instantLanding
          ? {
              opacity: 1,
              y: 0,
              scale: 1,
              filter: "blur(0px)",
            }
          : {
              opacity: 0,
              y: y * 0.8,
              scale: 0.985,
              filter: `blur(${blur}px)`,
            }
      }
      transition={{
        duration: instantLanding ? 0 : 0.8,
        delay: instantLanding ? 0 : delay,
        ease: [0.16, 1, 0.3, 1],
      }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
