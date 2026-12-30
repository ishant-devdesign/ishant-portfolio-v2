"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AudioLines,
  Loader2,
  Pause,
  Play,
  Sparkles,
} from "lucide-react";
import { AUTO_VOICE_KEY } from "@/hooks/use-article-reader";
import {
  KOKORO_VOICES,
  synthesizeSpeech,
  type KokoroVoiceId,
} from "@/lib/reader/kokoro";
import { useSiteReader } from "./reader-provider";
import { buildReadingModel } from "@/lib/reader/reading-model";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Glass pill chrome shared with the custom video player */
const pillClass = cn(
  "relative flex items-center",
  "rounded-full border border-white/10",
  "bg-black/55 text-white",
  "shadow-[0_8px_28px_rgba(0,0,0,0.4)]",
  "backdrop-blur-xl backdrop-saturate-150",
  "transition-colors",
);

const VOICE_PREVIEW_TEXT =
  "Good design makes complex products feel clear, calm, and easy to use.";

export function ArticleReader({
  containerRef, href, title,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
  href: string;
  title: string;
}) {
  const site=useSiteReader();
  const reader=site.reader;
  const sameSource=site.source?.href===href;
  const [pendingVoice,setPendingVoice]=useState(AUTO_VOICE_KEY);
  const [articleMinutes,setArticleMinutes]=useState(0);
  const browserPreviewRef=useRef(false);
  const register=site.register;
  useEffect(()=>{
    const container=containerRef.current;
    if(!container)return;
    return register(href,container);
  },[href,containerRef,register]);
  useEffect(()=>{
    const timer=window.setTimeout(()=>{
      if(containerRef.current)setArticleMinutes(Math.max(1,Math.round(buildReadingModel(containerRef.current).totalWords/165)));
    },200);
    return()=>window.clearTimeout(timer);
  },[href,containerRef]);
  const [aiNoticeOpen, setAiNoticeOpen] = useState(false);
  const [previewingVoiceKey, setPreviewingVoiceKey] = useState<string | null>(
    null,
  );
  const [previewLoadingVoiceKey, setPreviewLoadingVoiceKey] = useState<
    string | null
  >(null);
  const aiNoticeSeenRef = useRef(false);
  const previewSessionRef = useRef(0);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioUrlRef = useRef<string | null>(null);
  const previewCacheRef = useRef<Map<string, ArrayBuffer>>(new Map());

  useEffect(() => {
    if (!aiNoticeOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAiNoticeOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [aiNoticeOpen]);

  const {
    status: globalStatus,
    engine,
    voiceKey: globalVoiceKey,
    processing,
    minutesLeft,
    totalMinutes: globalMinutes,
    modelPct,
    notice,
    browserVoices,
    speechAvailable,
    playing: globalPlaying,
    sessionActive: globalSessionActive,
    toggle,
    selectVoice,
  } = reader;

  const status=sameSource?globalStatus:"idle";
  const playing=sameSource&&globalPlaying;
  const sessionActive=globalSessionActive||site.loading;
  const voiceKey=sameSource&&sessionActive?globalVoiceKey:pendingVoice;
  const totalMinutes=sameSource&&globalMinutes?globalMinutes:articleMinutes;
  const busy = sameSource&&(site.loading||status === "loading-voice" || status === "processing");

  const clearPreviewAudioPlayback = useCallback(() => {
    if (browserPreviewRef.current && typeof window !== "undefined" && "speechSynthesis" in window) {
      browserPreviewRef.current=false;
      window.speechSynthesis.cancel();
    }

    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.onended = null;
      previewAudioRef.current.onerror = null;
      previewAudioRef.current.removeAttribute("src");
      previewAudioRef.current.load();
      previewAudioRef.current = null;
    }

    if (previewAudioUrlRef.current) {
      URL.revokeObjectURL(previewAudioUrlRef.current);
      previewAudioUrlRef.current = null;
    }
  }, []);

  const stopVoicePreview = useCallback(() => {
    previewSessionRef.current += 1;
    clearPreviewAudioPlayback();
    setPreviewingVoiceKey(null);
    setPreviewLoadingVoiceKey(null);
  }, [clearPreviewAudioPlayback]);

  const handleVoicePreview = useCallback(
    async (value: string) => {
      if (sessionActive) return;

      if (previewingVoiceKey === value || previewLoadingVoiceKey === value) {
        stopVoicePreview();
        return;
      }

      stopVoicePreview();
      const session = previewSessionRef.current;

      const finishPreview = () => {
        if (previewSessionRef.current !== session) return;
        clearPreviewAudioPlayback();
        setPreviewingVoiceKey(null);
        setPreviewLoadingVoiceKey(null);
      };

      const failPreview = () => {
        if (previewSessionRef.current !== session) return;
        clearPreviewAudioPlayback();
        setPreviewingVoiceKey(null);
        setPreviewLoadingVoiceKey(null);
      };

      const browserVoice =
        value === AUTO_VOICE_KEY
          ? browserVoices[0]
          : browserVoices.find((voice) => voice.voiceURI === value);

      if (KOKORO_VOICES.some((voice) => voice.id === value)) {
        setPreviewLoadingVoiceKey(value);
        try {
          const voiceId = value as KokoroVoiceId;
          const cached = previewCacheRef.current.get(voiceId);
          const wav =
            cached ?? (await synthesizeSpeech(VOICE_PREVIEW_TEXT, voiceId));

          if (!cached) {
            previewCacheRef.current.set(voiceId, wav);
          }

          if (previewSessionRef.current !== session) return;

          const audio = new Audio(
            URL.createObjectURL(new Blob([wav], { type: "audio/wav" })),
          );
          previewAudioRef.current = audio;
          previewAudioUrlRef.current = audio.src;
          audio.onended = finishPreview;
          audio.onerror = failPreview;

          setPreviewLoadingVoiceKey(null);
          setPreviewingVoiceKey(value);
          await audio.play();
          return;
        } catch {
          failPreview();
          return;
        }
      }

      if (!browserVoice || !speechAvailable) {
        failPreview();
        return;
      }

      try {
        const utterance = new SpeechSynthesisUtterance(VOICE_PREVIEW_TEXT);
        utterance.voice = browserVoice;
        utterance.rate = 1;
        utterance.pitch = 1;
        utterance.volume = 1;
        utterance.onend = finishPreview;
        utterance.onerror = () => failPreview();

        setPreviewingVoiceKey(value);
        browserPreviewRef.current=true;
      window.speechSynthesis.speak(utterance);
      } catch {
        failPreview();
      }
    },
    [
      browserVoices,
      clearPreviewAudioPlayback,
      previewLoadingVoiceKey,
      previewingVoiceKey,
      sessionActive,
      speechAvailable,
      stopVoicePreview,
    ],
  );

  useEffect(() => {
    return () => {
      stopVoicePreview();
    };
  }, [stopVoicePreview]);

  const handleToggle = () => {
    stopVoicePreview();
    if(sameSource&&site.loading){site.stop();return;}
    if(sameSource&&globalSessionActive){toggle();return;}
    const container=containerRef.current;
    if(container)site.start({href,title,container},pendingVoice);
  };

  const handleVoiceMenuOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        stopVoicePreview();
      }
    },
    [stopVoicePreview],
  );

  /** First AI-voice pick per visit → explain the processing lag up front */
  const handleVoiceChange = (value: string) => {
    stopVoicePreview();
    if (
      KOKORO_VOICES.some((voice) => voice.id === value) &&
      !aiNoticeSeenRef.current
    ) {
      aiNoticeSeenRef.current = true;
      setAiNoticeOpen(true);
    }
    setPendingVoice(value);
    if(sameSource&&globalSessionActive)selectVoice(value);
  };

  const voiceOptions = useMemo(() => {
    const options = [
      { value: AUTO_VOICE_KEY, label: "Auto — best browser voice" },
    ];
    for (const voice of KOKORO_VOICES) {
      options.push({ value: voice.id, label: `✨ ${voice.label}` });
    }
    if (speechAvailable) {
      for (const voice of browserVoices) {
        options.push({ value: voice.voiceURI, label: voice.name });
      }
    }
    return options;
  }, [browserVoices, speechAvailable]);

  const statusLabel = (() => {
    if (sameSource && notice) return notice;
    if (status === "loading-voice") {
      return modelPct > 0
        ? `Preparing AI voice… ${modelPct}%`
        : "Preparing AI voice…";
    }
    if (status === "processing" && processing) {
      return "Converting with AI voice…";
    }
    if (status === "playing") {
      return minutesLeft > 0
        ? `Reading · ~${minutesLeft} min left`
        : "Reading…";
    }
    if (status === "paused") return "Paused";
    if (status === "error") return "Playback failed";
    return totalMinutes > 0 ? `≈ ${totalMinutes} min listen` : "Listen";
  })();

  /* ------------------------------ control pills ----------------------------- */

  const playPill = (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={busy ? "Cancel" : playing ? "Pause reading" : "Play article"}
      data-cursor={busy ? "Cancel" : playing ? "Pause" : "Listen"}
      className={cn(
        pillClass,
        "h-11 w-11 shrink-0 justify-center p-0 sm:h-12 sm:w-12",
      )}
    >
      {busy ? (
        <Loader2 className="size-5 animate-spin text-white sm:size-[1.35rem]" />
      ) : playing ? (
        <Pause className="size-5 fill-white text-white sm:size-[1.35rem]" />
      ) : (
        <Play className="size-5 fill-white text-white sm:size-[1.35rem]" />
      )}
    </button>
  );

  const voicePill = (
    <div
      className={cn(
        pillClass,
        "h-11 w-44 shrink-0 sm:h-12 sm:w-56",
        busy && "pointer-events-none opacity-50",
      )}
      data-cursor
    >
      <DropdownSelect
        value={voiceKey}
        options={voiceOptions}
        onChange={handleVoiceChange}
        onPreview={handleVoicePreview}
        previewingValue={previewingVoiceKey}
        previewLoadingValue={previewLoadingVoiceKey}
        previewDisabled={sessionActive || busy}
        onOpenChange={handleVoiceMenuOpenChange}
        className="h-full w-full [&>button]:h-full [&>button]:rounded-full [&>button]:border-transparent [&>button]:bg-transparent [&>button]:px-3.5 [&>button]:py-0 [&>button]:text-[11px] [&>button]:text-white/80 sm:[&>button]:text-xs [&>button_span]:truncate"
      />
    </div>
  );

  const aiBadgePill =
    sameSource && engine === "kokoro" && sessionActive ? (
      <div
        className={cn(
          pillClass,
          "h-11 shrink-0 items-center gap-1.5 border-amber-200/20 bg-amber-200/10 px-3 sm:h-12",
        )}
      >
        <Sparkles className="size-3.5 text-amber-100" />
        <span className="text-[11px] font-medium text-amber-100">AI</span>
      </div>
    ) : null;

  return (
    <>
      {/* ------------------------------- Inline bar ------------------------------ */}
      <div data-detail-reader className="flex max-w-3xl flex-wrap items-center gap-2">
        {playPill}

        <div className={cn(pillClass, "h-11 min-w-0 px-3.5 sm:h-12")}>
          <AudioLines className="size-4 shrink-0 text-white/40" />
          <div className="ml-2 min-w-0 flex gap-3">
            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/40">
              Listen
            </p>
            <p
              className={cn(
                "max-w-[10rem] truncate text-[10px] sm:max-w-[13rem] sm:text-[11px]",
                notice ? "text-amber-200/80" : "text-white/40",
              )}
            >
              {busy && processing && status === "processing"
                ? "Converting with AI voice…"
                : statusLabel}
            </p>
          </div>
        </div>

        {voicePill}
        {aiBadgePill}
      </div>

      {/* ----------------------- AI voice processing notice ---------------------- */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {aiNoticeOpen ? (
              <div className="fixed inset-0 z-[260] flex items-center justify-center">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-black/80 backdrop-blur-sm"
                  onClick={() => setAiNoticeOpen(false)}
                />
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="About AI voice processing"
                  initial={{ opacity: 0, scale: 0.95, y: -10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  transition={{ duration: 0.15 }}
                  className="relative z-[1] mx-4 w-full max-w-md rounded-[1.8rem] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.045),rgba(255,255,255,0.02))] bg-neutral-950 p-6"
                >
                  <div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-amber-200/15 bg-amber-200/10 text-amber-100">
                      <Sparkles className="size-5" />
                    </div>
                    <h3 className="mt-4 text-lg font-medium text-white">
                      AI voice runs on your device
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-white/64">
                      This voice is generated entirely in your browser — the
                      first run downloads the model (cached afterwards), and
                      while sections are being processed the tab can lag or feel
                      heavy. That&apos;s normal: reading starts as soon as the
                      first couple of sections are ready, and the rest keeps
                      converting in the background.
                    </p>
                  </div>

                  <div className="mt-6 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setAiNoticeOpen(false)}
                      className={buttonClasses({
                        tone: "inverted",
                        size: "sm",
                      })}
                    >
                      Got it
                    </button>
                  </div>
                </motion.div>
              </div>
            ) : null}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
