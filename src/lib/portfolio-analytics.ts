/** An analytics preference is not required for the site to work. */
export type AnalyticsPreference = "granted" | "denied" | "unset" | "loading";
export const CONSENT_KEY = "portfolio.analytics-consent.v1";
export const DEFAULT_MEASUREMENT_ID = "G-3M3JTMZS15";

const PUBLIC_PAGES = new Set(["/", "/projects", "/blogs", "/certifications", "/archive", "/pets"]);
const PRIVATE_SLUGS = new Set(["new", "edit", "preview", "draft", "admin"]);
const PRIVATE_QUERY = new Set(["preview", "draft", "admin", "edit", "token", "code", "access_token", "refresh_token"]);

export function publicAnalyticsPath(pathname: string | null, search = ""): string | null {
  if (!pathname || !pathname.startsWith("/") || pathname.startsWith("//")) return null;
  for (const key of new URLSearchParams(search).keys()) {
    if (PRIVATE_QUERY.has(key.toLowerCase())) return null;
  }
  const path = pathname === "/" ? "/" : pathname.replace(/\/$/, "");
  if (PUBLIC_PAGES.has(path)) return path;
  const entry = /^\/(blogs|projects)\/([a-z0-9][a-z0-9-]{0,160})$/.exec(path);
  return entry && !PRIVATE_SLUGS.has(entry[2]) ? path : null;
}

export function analyticsLocation(
  origin: string,
  pathname: string | null,
  search = "",
): string | null {
  const safePath = publicAnalyticsPath(pathname, search);
  if (!safePath) return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin + safePath;
  } catch {
    return null;
  }
}

export function analyticsEligible(
  auth: { user: unknown; authEnabled: boolean; isAllowedAdmin: boolean; identityResolved?: boolean },
  path: string | null,
): boolean {
  return Boolean(path && auth.authEnabled && auth.identityResolved !== false && !auth.user && !auth.isAllowedAdmin);
}

export function resolveMeasurementId(candidate?: string): string {
  const id = candidate?.trim();
  return id && /^G-[A-Z0-9]+$/.test(id) ? id : DEFAULT_MEASUREMENT_ID;
}

export function readAnalyticsPreference(value: string | null): AnalyticsPreference {
  return value === "granted" || value === "denied" ? value : "unset";
}

/** Keep a referral's origin for channel attribution, never its query or private path. */
export function analyticsReferrer(referrer: string, siteOrigin: string): string {
  try {
    const ref = new URL(referrer);
    if (ref.protocol !== "https:" && ref.protocol !== "http:") return "";
    return ref.origin === siteOrigin
      ? analyticsLocation(ref.origin, ref.pathname, ref.search) ?? ""
      : ref.origin + "/";
  } catch { return ""; }
}

/** GA4 first-party cookies only; never touch authentication or site cookies. */
export function clearAnalyticsCookies(doc: Document, host: string) {
  for (const pair of doc.cookie.split(";")) {
    const name = pair.split("=")[0].trim();
    if (name !== "_ga" && !name.startsWith("_ga_")) continue;
    doc.cookie = `${name}=; Max-Age=0; Path=/`;
    if (host) {
      doc.cookie = `${name}=; Max-Age=0; Path=/; Domain=${host}`;
    }
  }
}

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

const denied = {
  analytics_storage: "denied",
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
};
const granted = { ...denied, analytics_storage: "granted" };

/**
 * Basic consent mode: no third-party script is requested until consent.
 * An explicit GA disable flag additionally blocks the already-loaded tag
 * after withdrawal or upon entering a private route.
 */
export function createPortfolioAnalytics(win: Window, doc: Document, id: string) {
  const w = win as AnalyticsWindow;
  const disableKey = `ga-disable-${id}`;
  const flags = w as unknown as Record<string, unknown>;
  let script: HTMLScriptElement | null = null;
  let loaded = false;
  let configured = false;
  let active = false;
  let desired: string | null = null;
  let lastPage: string | null = null;

  function command(...args: unknown[]) {
    w.gtag?.(...args);
  }

  function disable(revokeCookies = false) {
    desired = null;
    lastPage = null;
    flags[disableKey] = true;
    if (active) command("consent", "update", denied);
    active = false;
    // Remove the DOM script on withdrawal. If the tag was already loaded,
    // it stays disabled in memory until explicit re-consent; never inject it twice.
    if (script) {
      script.onload = null;
      script.onerror = null;
      script.remove();
      script = null;
    }
    if (revokeCookies) {
      try { clearAnalyticsCookies(doc, win.location.hostname); } catch { /* storage denied */ }
    }
  }

  function syncPage() {
    if (!loaded || !desired) return;
    const livePath = analyticsLocation(win.location.origin, win.location.pathname, win.location.search);
    if (livePath !== desired) return; // Client router may have moved before its effect runs.
    const location = desired;
    if (active && configured && lastPage === location) return;
    flags[disableKey] = false;
    if (!active) command("consent", "update", granted);
    active = true;
    const page = {
      page_location: location,
      page_referrer: lastPage ?? analyticsReferrer(doc.referrer, win.location.origin),
      page_title: new URL(location).pathname,
    };
    // Explicitly supply safe location/referrer for automatic engagement events too.
    command("set", page);
    if (!configured) {
      command("config", id, {
        ...page,
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_domain: win.location.hostname,
      });
      configured = true;
    }
    if (lastPage !== location) {
      command("event", "page_view", { ...page, send_to: id });
      lastPage = location;
    }
  }

  function update(location: string | null, preference: AnalyticsPreference) {
    if (!location || preference !== "granted") {
      disable(preference === "denied");
      return;
    }
    desired = location;
    if (loaded) {
      syncPage();
      return;
    }
    flags[disableKey] = true;
    if (script) return;
    w.dataLayer ??= [];
    // Google documents the gtag queue as an Arguments object, not an event object.
    // eslint-disable-next-line prefer-rest-params
    w.gtag ??= function () { w.dataLayer!.push(arguments); };
    command("consent", "default", denied);
    command("js", new Date());
    const tag = doc.createElement("script");
    tag.async = true;
    tag.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    tag.dataset.portfolioAnalytics = "google";
    tag.referrerPolicy = "no-referrer";
    script = tag;
    tag.onload = () => {
      if (script !== tag) return;
      loaded = true;
      syncPage();
    };
    tag.onerror = () => {
      if (script !== tag) return;
      tag.remove();
      script = null;
    };
    doc.head.appendChild(tag);
  }

  return { update, disable, isActive: () => active };
}
