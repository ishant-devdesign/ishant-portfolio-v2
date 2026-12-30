"use client";

import { motion, useInView } from "framer-motion";
import { useLayoutEffect, useRef, useMemo, useState } from "react";

type Props = { children: React.ReactNode };

export function PopCelebration({ children }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref);

  // The enclosing content block already supplies the site's blur reveal.
  // Keep text as a single inline flow; only the gradient moves.
  return (
    <span ref={ref} className="inline-rainbow-pop" data-rainbow-active={isInView}>
      {children}
    </span>
  );
}

// Random organic wave path, freshly generated per line underline.
function generateWavyPath() {
  const segments = 18;
  let d = `M0 5`;
  const basePhase = Math.random() * Math.PI * 2;
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const x = t * 100;
    const freqBase =
      2.5 + Math.sin(t * 3.2 + basePhase * 0.7) * 1.2 + Math.random() * 0.8;
    const ampEnvelope =
      2.0 +
      Math.sin(t * Math.PI * 1.8 + basePhase) * 1.1 +
      Math.sin(t * Math.PI * 0.7) * 0.8;
    const amp = ampEnvelope + (Math.random() - 0.5) * 0.9;
    const phaseJitter = (Math.random() - 0.5) * 0.8 + basePhase;
    const y =
      5 +
      Math.sin(t * freqBase + phaseJitter) * amp +
      (Math.random() - 0.5) * 0.4;
    const prevX = ((i - 1) / segments) * 100;
    const cx = (prevX + x) / 2 + (Math.random() - 0.5) * 0.6;
    const cy = y + (Math.random() - 0.5) * 0.5;
    d += ` Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return d;
}

export function WavyCelebration({ children }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });

  // One rect per wrapped line box of this inline span.
  const [lines, setLines] = useState<
    Array<{ left: number; top: number; width: number }>
  >([]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const rects = Array.from(el.getClientRects()).filter(
          (r) => r.width > 2,
        );
        if (rects.length === 0) {
          setLines((prev) => (prev.length === 0 ? prev : []));
          return;
        }
        // Absolutely positioned children of an inline element are positioned
        // relative to its first line box, so use it as the origin.
        const originLeft = rects[0].left;
        const originTop = rects[0].top;
        const next = rects.map((r) => ({
          left: r.left - originLeft,
          top: r.bottom - originTop + 2, // hang just below the line box
          width: r.width,
        }));
        setLines((prev) => {
          const same =
            prev.length === next.length &&
            prev.every(
              (l, i) =>
                Math.abs(l.left - next[i].left) < 0.5 &&
                Math.abs(l.top - next[i].top) < 0.5 &&
                Math.abs(l.width - next[i].width) < 0.5,
            );
          return same ? prev : next;
        });
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure).catch(() => undefined);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [children]);

  const lineCount = lines.length;
  const paths = useMemo(
    () => Array.from({ length: lineCount }, () => generateWavyPath()),
    [lineCount],
  );

  return (
    <span ref={ref} className="relative">
      {children}
      {lines.map((line, i) => (
        <span
          key={i}
          aria-hidden
          className="pointer-events-none absolute"
          style={{
            left: line.left,
            top: line.top,
            width: line.width,
            height: 8,
          }}
        >
          <motion.svg
            className="block size-full overflow-visible"
            viewBox="0 0 100 10"
            preserveAspectRatio="none"
          >
            <motion.path
              d={paths[i] ?? ""}
              fill="none"
              stroke="rgba(255,255,255,0.78)"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={
                isInView
                  ? { pathLength: 1, opacity: 1 }
                  : { pathLength: 0, opacity: 0 }
              }
              transition={{
                duration: 0.92,
                delay: i * 0.12,
                ease: [1, 0, 0.39, 0.91] as any,
              }}
            />
          </motion.svg>
        </span>
      ))}
    </span>
  );
}
