"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useAdminSession } from "@/components/admin/admin-session-provider";
import { buttonClasses } from "@/components/ui/button";
import {
  analyticsEligible, analyticsLocation, CONSENT_KEY, createPortfolioAnalytics,
  readAnalyticsPreference, resolveMeasurementId, type AnalyticsPreference,
} from "@/lib/portfolio-analytics";

const measurementId = resolveMeasurementId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID);
const preferenceEvent = "portfolio:analytics-preference";
let memoryOnlyPreference: "granted" | "denied" | null = null;
let runtime: ReturnType<typeof createPortfolioAnalytics> | undefined;

function readPreference(): AnalyticsPreference {
  if (memoryOnlyPreference) return memoryOnlyPreference;
  try { return readAnalyticsPreference(window.localStorage.getItem(CONSENT_KEY)); }
  catch { return "unset"; }
}

function subscribe(onChange: () => void) {
  function handleStorage(event: StorageEvent) {
    if (event.key === CONSENT_KEY || event.key === null) {
      memoryOnlyPreference = null;
      if (readPreference() !== "granted") runtime?.disable(true);
      onChange();
    }
  }
  window.addEventListener("storage", handleStorage);
  window.addEventListener(preferenceEvent, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(preferenceEvent, onChange);
  };
}

function writePreference(choice: "granted" | "denied") {
  if (choice === "denied") runtime?.disable(true);
  try {
    window.localStorage.setItem(CONSENT_KEY, choice);
    memoryOnlyPreference = null;
  } catch { memoryOnlyPreference = choice; }
  window.dispatchEvent(new Event(preferenceEvent));
}

function serverPreference(): AnalyticsPreference { return "loading"; }

export function PortfolioAnalytics() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const admin = useAdminSession();
  const preference = useSyncExternalStore(subscribe, readPreference, serverPreference);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef(false);
  const safePath = analyticsLocation("https://portfolio.invalid", pathname, search);
  const eligible = analyticsEligible(admin, safePath);
  const enabled = eligible && preference === "granted";

  // Stop as soon as a private route/session or denied choice commits, not after paint.
  useLayoutEffect(() => {
    if (!enabled) runtime?.disable(preference === "denied");
  }, [enabled, preference]);

  // App Router transitions are measured manually; query/hash-only changes are ignored.
  useEffect(() => {
    runtime ??= createPortfolioAnalytics(window, document, measurementId);
    runtime.update(eligible ? analyticsLocation(window.location.origin, pathname, search) : null,
      preference === "loading" ? preference : readPreference());
  }, [eligible, pathname, search, preference]);

  const beforeSend = useCallback((event: { type: "vital"; url: string; route?: string }) => {
    if (!enabled || readPreference() !== "granted") return null;
    try {
      const original = new URL(event.url, window.location.origin);
      if (original.origin !== window.location.origin) return null;
      const url = analyticsLocation(original.origin, original.pathname, original.search);
      const current = analyticsLocation(window.location.origin, window.location.pathname, window.location.search);
      if (!url || !current || url !== current) return null;
      return { ...event, url, route: new URL(url).pathname };
    } catch { return null; }
  }, [enabled]);

  // Keep the already-injected Speed Insights callback fail-closed after a
  // revocation or session change; its script may remain in memory.
  useLayoutEffect(() => {
    window.si?.("beforeSend", beforeSend);
  }, [beforeSend]);

  const showBanner = preference === "unset" || settingsOpen;
  useLayoutEffect(() => {
    if (settingsOpen) panelHeading.current?.focus();
    else if (!showBanner && returnFocus.current) {
      returnFocus.current = false;
      settingsButton.current?.focus();
    }
  }, [settingsOpen, showBanner]);

  const choose = (value: "granted" | "denied") => {
    returnFocus.current = true;
    writePreference(value);
    setSettingsOpen(false);
  };

  if (!eligible || preference === "loading") return null;

  return (
    <>
      {enabled && <SpeedInsights beforeSend={beforeSend} />}
      <div className="fixed bottom-4 left-4 z-[85] max-w-[calc(100vw-2rem)] sm:bottom-6 sm:left-6">
        {showBanner ? (
          <section
            id="analytics-privacy-settings" aria-label="Analytics privacy settings"
            className="w-[22rem] max-w-full rounded-[1.5rem] border border-white/15 bg-[#111111] p-5 text-white shadow-2xl shadow-black/40"
          >
            <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-white/66">Privacy settings</p>
            <h2 ref={panelHeading} tabIndex={-1} className="font-heading text-lg font-semibold tracking-tight">Make analytics your choice.</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/75">
              Optional Google Analytics and performance measurement help me understand how the portfolio is used.
              No advertising tracking. The site works without them.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
              <button type="button" className={buttonClasses({tone:"secondary",className:"min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"})} onClick={() => choose("denied")}>
                Decline analytics
              </button>
              <button type="button" className={buttonClasses({tone:"secondary",className:"min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"})} onClick={() => choose("granted")}>
                Allow analytics
              </button>
            </div>
            {preference !== "unset" && (
              <button type="button" className="mt-3 rounded p-1 text-xs text-white/70 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-white" onClick={() => { returnFocus.current = true; setSettingsOpen(false); }}>Keep current choice</button>
            )}
          </section>
        ) : (
          <button type="button" ref={settingsButton} aria-expanded={false} aria-controls="analytics-privacy-settings" onClick={() => setSettingsOpen(true)} className="rounded-full border border-white/15 bg-[#111111] px-3 py-2 text-xs text-white/78 shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            Privacy settings
          </button>
        )}
      </div>
    </>
  );
}
