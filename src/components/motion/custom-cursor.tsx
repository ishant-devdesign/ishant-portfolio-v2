"use client";

import {
  motion,
  useMotionValue,
  useSpring,
} from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

type PreviewKind = "blog" | "project" | null;
type CursorMode = "zoom" | "pan" | "panning" | null;

type CursorSnapshot = {
  visible: boolean;
  active: boolean;
  textMode: boolean;
  previewTitle: string;
  previewKind: PreviewKind;
  previewImage: string;
  snapWidth: number;
  snapHeight: number;
  snapRadius: number;
  cursorMode: CursorMode;
};

function parseRadius(value: string, fallback: number) {
  const radius = Number.parseFloat(value);
  if (Number.isNaN(radius)) return fallback;
  return radius;
}

function getFullscreenElement(): Element | null {
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    mozFullScreenElement?: Element | null;
    msFullscreenElement?: Element | null;
  };
  return (
    doc.fullscreenElement ??
    doc.webkitFullscreenElement ??
    doc.mozFullScreenElement ??
    doc.msFullscreenElement ??
    null
  );
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;
const CURSOR_FRAME_SPRING = {
  type: "spring" as const,
  stiffness: 280,
  damping: 24,
  mass: 0.56,
};
const CURSOR_GLYPH_SPRING = {
  type: "spring" as const,
  stiffness: 320,
  damping: 24,
  mass: 0.48,
};

export function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [active, setActive] = useState(false);
  const [textMode, setTextMode] = useState(false);
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewKind, setPreviewKind] = useState<PreviewKind>(null);
  const [snapWidth, setSnapWidth] = useState(0);
  const [snapHeight, setSnapHeight] = useState(0);
  const [snapRadius, setSnapRadius] = useState(999);
  const [portalHost, setPortalHost] = useState<Element | null>(null);
  const [cursorMode, setCursorMode] = useState<CursorMode>(null);

  const pointerRef = useRef({ x: -100, y: -100 });

  const dotX = useMotionValue(-100);
  const dotY = useMotionValue(-100);
  const orbTargetX = useMotionValue(-100);
  const orbTargetY = useMotionValue(-100);

  const orbX = useSpring(orbTargetX, {
    stiffness: 170,
    damping: 24,
    mass: 0.7,
  });

  const orbY = useSpring(orbTargetY, {
    stiffness: 170,
    damping: 24,
    mass: 0.7,
  });

  const cursorStateRef = useRef<CursorSnapshot>({
    visible: false,
    active: false,
    textMode: false,
    previewTitle: "",
    previewKind: null,
    previewImage: "",
    snapWidth: 0,
    snapHeight: 0,
    snapRadius: 999,
    cursorMode: null,
  });

  const MIN_CURSOR_WIDTH = 768;

  useEffect(() => {
    if (typeof window === "undefined") return;

    const pointerFine = window.matchMedia("(pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let rafId = 0;

    const isWideEnough = () => window.innerWidth >= MIN_CURSOR_WIDTH;

    const resolvePortalHost = () => {
      const fs = getFullscreenElement();
      setPortalHost(fs ?? document.body);
    };

    const updateEnabled = () => {
      const nextEnabled =
        pointerFine.matches && !reduced.matches && isWideEnough();
      setEnabled(nextEnabled);
      document.body.dataset.cursorEnabled = String(nextEnabled);
    };

    const onResize = () => {
      updateEnabled();
    };

    const applySnapshot = (next: CursorSnapshot) => {
      const previous = cursorStateRef.current;
      if (previous.visible !== next.visible) setVisible(next.visible);
      if (previous.active !== next.active) setActive(next.active);
      if (previous.textMode !== next.textMode) setTextMode(next.textMode);
      if (previous.previewTitle !== next.previewTitle)
        setPreviewTitle(next.previewTitle);
      if (previous.previewKind !== next.previewKind)
        setPreviewKind(next.previewKind);
      if (previous.snapWidth !== next.snapWidth) setSnapWidth(next.snapWidth);
      if (previous.snapHeight !== next.snapHeight)
        setSnapHeight(next.snapHeight);
      if (previous.snapRadius !== next.snapRadius)
        setSnapRadius(next.snapRadius);
      if (previous.cursorMode !== next.cursorMode)
        setCursorMode(next.cursorMode);
      cursorStateRef.current = next;
    };

    const clearState = (hide = false) => {
      const { x, y } = pointerRef.current;
      orbTargetX.set(x);
      orbTargetY.set(y);
      applySnapshot({
        visible: hide ? false : cursorStateRef.current.visible,
        active: false,
        textMode: false,
        previewTitle: "",
        previewKind: null,
        previewImage: "",
        snapWidth: 0,
        snapHeight: 0,
        snapRadius: 999,
        cursorMode: null,
      });
    };

    const syncFromPoint = (clientX: number, clientY: number) => {
      pointerRef.current = { x: clientX, y: clientY };

      const target = document.elementFromPoint(
        clientX,
        clientY,
      ) as HTMLElement | null;

      if (!target || (document.body.hasAttribute("data-code-lab-resizing") || document.body.hasAttribute("data-code-lab-panning")) || target.closest('[data-cursor-hide="true"]')) {
        clearState(true);
        return;
      }

      const previewHost = target.closest(
        "[data-cursor-preview]",
      ) as HTMLElement | null;
      // Some accessible range inputs have a media-style outer pill. Snap
      // the ring to that pill, not the invisible native input hit area.
      const parentSnap=target.closest("[data-cursor-snap-parent='true']")?.parentElement?.closest<HTMLElement>("[data-cursor]")??null;
      const interactiveTarget =
        previewHost ?? parentSnap ??
        (target.closest(
          "[data-cursor], button, input, textarea",
        ) as HTMLElement | null);

      const nextPreviewKind =
        (previewHost?.dataset.cursorPreview as PreviewKind) ??
        (interactiveTarget?.dataset.cursorPreview as PreviewKind) ??
        null;

      const nextCursorMode =
        (interactiveTarget?.dataset.cursorMode as CursorMode) ?? null;

      const nextTextMode = !parentSnap && Boolean(
        target.closest(
          "input, textarea, [contenteditable='true'], [contenteditable='']",
        ),
      );

      const previewLock = Boolean(nextPreviewKind);

      const shouldSnap =
        Boolean(interactiveTarget) &&
        !previewLock &&
        !nextTextMode &&
        !interactiveTarget?.closest("[data-cursor-no-snap='true']");

      let nextSnapWidth = 0;
      let nextSnapHeight = 0;
      let nextSnapRadius = 999;

      if (shouldSnap && interactiveTarget) {
        const rect = interactiveTarget.getBoundingClientRect();
        const computed = window.getComputedStyle(interactiveTarget);
        orbTargetX.set(rect.left + rect.width / 2);
        orbTargetY.set(rect.top + rect.height / 2);
        nextSnapWidth = Math.max(rect.width, 16);
        nextSnapHeight = Math.max(rect.height, 16);
        nextSnapRadius = parseRadius(
          computed.borderTopLeftRadius || computed.borderRadius,
          Math.min(nextSnapWidth, nextSnapHeight) / 2,
        );
      } else {
        orbTargetX.set(clientX);
        orbTargetY.set(clientY);
      }

      applySnapshot({
        visible: true,
        active: Boolean(interactiveTarget) && !nextTextMode,
        textMode: nextTextMode,
        previewTitle:
          previewHost?.dataset.cursorTitle ??
          interactiveTarget?.dataset.cursorTitle ??
          "",
        previewKind: nextPreviewKind,
        previewImage:
          previewHost?.dataset.cursorImage ??
          interactiveTarget?.dataset.cursorImage ??
          "",
        snapWidth: nextSnapWidth,
        snapHeight: nextSnapHeight,
        snapRadius: nextSnapRadius,
        cursorMode: nextTextMode || nextPreviewKind ? null : nextCursorMode,
      });
    };

    // Pointer capture and a canceled pointerdown can suppress compatibility
    // mousemove events. Track the real pointer so the dot follows dragging
    // media-style sliders as well as ordinary hover.
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      pointerRef.current = { x: event.clientX, y: event.clientY };
      dotX.set(event.clientX);
      dotY.set(event.clientY);
      syncFromPoint(event.clientX, event.clientY);
    };

    const onLeaveWindow = () => {
      clearState(true);
    };

    const tick = () => {
      const { x, y } = pointerRef.current;
      if (x >= 0 && y >= 0) {
        syncFromPoint(x, y);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    resolvePortalHost();
    updateEnabled();
    pointerFine.addEventListener("change", updateEnabled);
    reduced.addEventListener("change", updateEnabled);
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onMove, { passive: true, capture: true });
    window.addEventListener("pointerdown", onMove, { passive: true, capture: true });
    window.addEventListener("blur", onLeaveWindow);
    window.addEventListener("mouseleave", onLeaveWindow);
    document.addEventListener("fullscreenchange", resolvePortalHost);
    document.addEventListener("webkitfullscreenchange", resolvePortalHost);
    document.addEventListener("mozfullscreenchange", resolvePortalHost);
    document.addEventListener("MSFullscreenChange", resolvePortalHost);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      pointerFine.removeEventListener("change", updateEnabled);
      reduced.removeEventListener("change", updateEnabled);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerdown", onMove, true);
      window.removeEventListener("blur", onLeaveWindow);
      window.removeEventListener("mouseleave", onLeaveWindow);
      document.removeEventListener("fullscreenchange", resolvePortalHost);
      document.removeEventListener("webkitfullscreenchange", resolvePortalHost);
      document.removeEventListener("mozfullscreenchange", resolvePortalHost);
      document.removeEventListener("MSFullscreenChange", resolvePortalHost);
      window.cancelAnimationFrame(rafId);
      delete document.body.dataset.cursorEnabled;
    };
  }, [dotX, dotY, orbTargetX, orbTargetY]);

  const previewLive = active && !!previewKind && !!previewTitle;

  const orbFrame = useMemo(() => {
    if (textMode) {
      return { width: 3, height: 24, radius: 999, kind: "text" as const };
    }
    if (previewLive) {
      return { width: 12, height: 12, radius: 999, kind: "preview" as const };
    }
    if (cursorMode) {
      return { width: 30, height: 30, radius: 10, kind: "mode" as const };
    }
    if (active && snapWidth > 0 && snapHeight > 0) {
      return {
        width: snapWidth,
        height: snapHeight,
        radius: snapRadius,
        kind: "snap" as const,
      };
    }
    if (active) {
      return { width: 16, height: 16, radius: 999, kind: "active" as const };
    }
    return { width: 34, height: 34, radius: 999, kind: "idle" as const };
  }, [
    active,
    cursorMode,
    previewLive,
    snapHeight,
    snapRadius,
    snapWidth,
    textMode,
  ]);

  if (!enabled || !portalHost) return null;

  const isText = orbFrame.kind === "text";
  const isSnap = orbFrame.kind === "snap" || orbFrame.kind === "active";
  const isPreviewOrb = orbFrame.kind === "preview";
  const isModeOrb = orbFrame.kind === "mode";
  const showModeGlyph = Boolean(cursorMode) && !isText && !isPreviewOrb;

  const cursorTree = (
    <>
      {/* ── Center dot / transformed glyph z=9999 ── */}
      <motion.div
        className="pointer-events-none fixed left-0 top-0 z-[999999] hidden md:block"
        style={{ x: dotX, y: dotY }}
        animate={{ opacity: visible ? 1 : 0 }}
        transition={{ duration: 0.12, ease: EASE_OUT }}
      >
        <motion.div
          data-custom-cursor-dot
          className="relative flex items-center justify-center"
          style={{
            x: "-50%",
            y: "-50%",
            transformOrigin: "center center",
          }}
          animate={{
            width: isText ? 2 : showModeGlyph ? 14 : 6,
            height: isText ? 22 : showModeGlyph ? 14 : 6,
            rotate: cursorMode === "panning" ? 45 : 0,
            scale: cursorMode === "panning" ? 1.03 : 1,
          }}
          transition={CURSOR_FRAME_SPRING}
        >
          <motion.span
            className="absolute left-1/2 top-1/2 rounded-full bg-white"
            style={{ x: "-50%", y: "-50%" }}
            animate={{
              width: isText ? 2 : showModeGlyph ? 2 : 6,
              height: isText ? 22 : showModeGlyph ? 2 : 6,
              opacity: showModeGlyph ? 0.9 : 1,
              boxShadow: isText
                ? "0 0 0 1px rgba(0,0,0,0.35)"
                : "0 0 0 1px rgba(0,0,0,0.2), 0 1px 3px rgba(0,0,0,0.24)",
            }}
            transition={CURSOR_GLYPH_SPRING}
          />

          <motion.span
            className="absolute left-1/2 top-1/2 rounded-full bg-white"
            style={{ x: "-50%", y: "-50%" }}
            animate={{
              width: showModeGlyph ? 10 : 0,
              height: showModeGlyph ? 1.5 : 0,
              opacity: showModeGlyph ? 1 : 0,
              filter: showModeGlyph ? "blur(0px)" : "blur(2px)",
            }}
            transition={CURSOR_GLYPH_SPRING}
          />

          <motion.span
            className="absolute left-1/2 top-1/2 rounded-full bg-white"
            style={{ x: "-50%", y: "-50%" }}
            animate={{
              width: showModeGlyph ? 1.5 : 0,
              height: showModeGlyph ? 10 : 0,
              opacity: showModeGlyph ? 1 : 0,
              filter: showModeGlyph ? "blur(0px)" : "blur(2px)",
            }}
            transition={CURSOR_GLYPH_SPRING}
          />
        </motion.div>
      </motion.div>

      {/* ── Outer orb / ring z=9998 ── */}
      <motion.div
        className="pointer-events-none fixed left-0 top-0 z-[999998] hidden md:block"
        style={{ x: orbX, y: orbY }}
        animate={{ opacity: visible ? 1 : 0 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
      >
        <motion.div
          data-custom-cursor-ring
          className="box-border"
          style={{
            x: "-50%",
            y: "-50%",
            transformOrigin: "center center",
          }}
          animate={{
            width: orbFrame.width,
            height: orbFrame.height,
            borderRadius: orbFrame.radius,
            borderWidth: 1.5,
            borderStyle: "solid",
            borderColor: isText
              ? "rgba(0,0,0,0.45)"
              : isSnap
                ? "rgba(0,0,0,0.35)"
                : isModeOrb
                  ? "rgba(0,0,0,0.22)"
                  : "rgba(0,0,0,0.28)",
            backgroundColor: isModeOrb
              ? "rgba(255,255,255,0.035)"
              : "rgba(255,255,255,0.01)",
            boxShadow: isText
              ? "0 0 0 1px rgba(255,255,255,0.55), 0 1px 4px rgba(0,0,0,0.2)"
              : isModeOrb
                ? "0 0 0 1px rgba(255,255,255,0.28), 0 4px 14px rgba(0,0,0,0.14)"
                : "0 0 0 1px rgba(255,255,255,0.45), 0 2px 10px rgba(0,0,0,0.12)",
            backdropFilter: isText || isSnap ? "blur(0px)" : "blur(3px)",
            opacity: isPreviewOrb ? 0.55 : 1,
            rotate: cursorMode === "panning" ? 45 : 0,
            scale: cursorMode === "zoom" ? 1.02 : 1,
          }}
          transition={{
            type: "spring",
            stiffness: 190,
            damping: 22,
            mass: 0.68,
          }}
        />
      </motion.div>

    </>
  );

  return createPortal(cursorTree, portalHost);
}
