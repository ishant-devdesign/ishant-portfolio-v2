"use client";

import {usePathname,useSearchParams} from "next/navigation";
import {useAdminSession} from "@/components/admin/admin-session-provider";
import {analyticsEligible,analyticsLocation} from "@/lib/portfolio-analytics";

export const COOKIE_SETTINGS_EVENT="portfolio:open-cookie-settings";

/** Footer link only; the existing root consent controller owns the panel. */
export function CookieSettingsTrigger(){
  const pathname=usePathname();
  const search=useSearchParams().toString();
  const admin=useAdminSession();
  if(!analyticsEligible(admin,analyticsLocation("https://portfolio.invalid",pathname,search)))return null;
  return <button type="button" aria-expanded={false} aria-controls="analytics-privacy-settings"
    className="w-fit min-h-11 rounded-full px-3 text-sm text-white/50 transition-colors hover:bg-white/[0.05] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    data-cookie-settings-trigger data-cursor="Cookie settings"
    onClick={event=>window.dispatchEvent(new CustomEvent(COOKIE_SETTINGS_EVENT,{detail:event.currentTarget}))}>
    Cookie settings
  </button>;
}
