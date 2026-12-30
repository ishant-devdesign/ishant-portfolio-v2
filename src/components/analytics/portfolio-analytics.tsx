"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useAdminSession } from "@/components/admin/admin-session-provider";
import { COOKIE_SETTINGS_EVENT } from "./cookie-settings-trigger";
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
  const [draftAnalytics, setDraftAnalytics] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const manageButton = useRef<HTMLButtonElement>(null);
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
  useEffect(()=>{
    const openSettings=(event:Event)=>{
      if(!eligible||preference==="loading")return;
      const trigger=(event as CustomEvent<unknown>).detail;
      if(!(trigger instanceof HTMLButtonElement)||!trigger.matches("[data-cookie-settings-trigger]"))return;
      settingsButton.current=trigger;
      setDraftAnalytics(preference==="granted");
      setSettingsOpen(true);
    };
    window.addEventListener(COOKIE_SETTINGS_EVENT,openSettings);
    return()=>window.removeEventListener(COOKIE_SETTINGS_EVENT,openSettings);
  },[eligible,preference]);

  useLayoutEffect(() => {
    if(settingsButton.current)settingsButton.current.setAttribute("aria-expanded",String(settingsOpen));
    if (settingsOpen) panelHeading.current?.focus({preventScroll:true});
    else if (returnFocus.current) {
      returnFocus.current = false;
      (showBanner ? manageButton : settingsButton).current?.focus({preventScroll:true});
      settingsButton.current=null;
    }
  }, [settingsOpen, showBanner]);

  const choose = (value: "granted" | "denied") => {
    returnFocus.current = true;
    writePreference(value);
    setSettingsOpen(false);
  };

  const manage = () => {
    setDraftAnalytics(preference === "granted");
    setSettingsOpen(true);
  };
  const closePreferences = () => {
    returnFocus.current = true;
    setSettingsOpen(false);
  };

  if (!eligible || preference === "loading") return null;

  const choiceClass = buttonClasses({
    tone: "secondary",
    className: "min-h-11 w-full px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
  });

  return (
    <>
      {enabled && <SpeedInsights beforeSend={beforeSend} />}
      {showBanner && <div className="fixed bottom-4 left-4 z-[265] max-w-[calc(100vw-2rem)] sm:bottom-6 sm:left-6">
          <section
            id="analytics-privacy-settings"
            aria-labelledby="cookie-preferences-heading"
            className="max-h-[calc(100dvh-2rem)] w-[24rem] max-w-full overflow-y-auto rounded-[1.5rem] border border-white/15 bg-[#111111] p-5 text-white shadow-2xl shadow-black/40"
          >
            <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-white/66">Your privacy</p>
            <h2 id="cookie-preferences-heading" ref={panelHeading} tabIndex={-1} className="font-heading text-lg font-semibold tracking-tight">
              Cookie preferences
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/75">
              Necessary technologies keep the site working. Optional analytics helps me understand how the portfolio is used.
              The site works the same if you decline.
            </p>

            <div className="mt-4 space-y-2">
              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p id="necessary-label" className="text-sm font-medium">Necessary</p>
                    {settingsOpen && <p className="mt-1 text-[11px] text-white/75">Always active</p>}
                  </div>
                  {settingsOpen ? (
                    <label className="flex w-11 shrink-0 flex-col items-center gap-1">
                      <input type="checkbox" role="switch" className="sr-only" checked disabled aria-labelledby="necessary-label" aria-describedby="necessary-description" />
                      <span aria-hidden="true" className="flex h-6 w-11 items-center rounded-full border border-white/20 bg-white/20 px-[3px]">
                        <span className="size-4 shrink-0 translate-x-5 rounded-full bg-white/50" />
                      </span>
                    </label>
                  ) : (
                    <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/75">Always active</span>
                  )}
                </div>
                <p id="necessary-description" className="mt-1 text-xs leading-relaxed text-white/66">
                  Core functionality, security and saving your privacy choice. These cannot be turned off here.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p id="optional-label" className="text-sm font-medium">Optional analytics</p>
                    <p id="optional-description" className="mt-1 text-xs leading-relaxed text-white/66">
                      Google Analytics and performance measurement. No advertising tracking.
                    </p>
                  </div>
                  {settingsOpen ? (
                    <label className="flex w-11 shrink-0 cursor-pointer flex-col items-center gap-1">
                      <input
                        type="checkbox"
                        role="switch"
                        className="peer sr-only"
                        aria-labelledby="optional-label"
                        aria-describedby="optional-description"
                        checked={draftAnalytics}
                        onChange={(event) => setDraftAnalytics(event.target.checked)}
                      />
                      <span aria-hidden="true" className={`flex h-6 w-11 items-center rounded-full border px-[3px] transition-colors motion-reduce:transition-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-white ${draftAnalytics ? "border-white/65 bg-white/90" : "border-white/25 bg-white/12"}`}>
                        <span className={`size-4 shrink-0 rounded-full transition-transform motion-reduce:transition-none ${draftAnalytics ? "translate-x-5 bg-black" : "translate-x-0 bg-white/70"}`} />
                      </span>
                      <span aria-hidden="true" className="text-[11px] text-white/70">{draftAnalytics ? "On" : "Off"}</span>
                    </label>
                  ) : (
                    <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/75">Off by default</span>
                  )}
                </div>
                {settingsOpen && (
                  <p className="mt-2 text-[11px] leading-relaxed text-white/65">
                    Changes take effect only after you save your preferences.
                  </p>
                )}
              </div>
            </div>

            {settingsOpen ? (
              <>
                <button type="button" className={`${choiceClass} mt-4`} onClick={() => choose(draftAnalytics ? "granted" : "denied")}>
                  Save preferences
                </button>
                <button type="button" className="mt-2 min-h-11 w-full rounded-full border border-transparent px-3 text-xs text-white/75 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-white" onClick={closePreferences}>
                  {preference === "unset" ? "Back to choices" : "Close without changes"}
                </button>
              </>
            ) : (
              <>
                <div className="mt-4 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
                  <button type="button" className={choiceClass} onClick={() => choose("denied")}>
                    Reject optional
                  </button>
                  <button type="button" className={choiceClass} onClick={() => choose("granted")}>
                    Accept all
                  </button>
                </div>
                <button type="button" ref={manageButton} aria-expanded={false} aria-controls="analytics-privacy-settings" className="mt-2 min-h-11 w-full rounded-full border border-transparent px-3 text-xs text-white/75 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-white" onClick={manage}>
                  Manage preferences
                </button>
              </>
            )}
          </section>
      </div>}
    </>
  );
}
