# Portfolio Analytics rollout

The portfolio uses basic consent mode, with Google Analytics disabled until
an anonymous visitor explicitly chooses **Accept all** or enables optional analytics and saves preferences. The default
public measurement ID is `G-3M3JTMZS15`, verified for the Portfolio Web stream.
If deployment configuration intentionally changes the property, set
`NEXT_PUBLIC_GA_MEASUREMENT_ID` to its validated GA4 measurement ID; do not
use a different site's ID. No database migration or secret is needed.

The choice persists locally on the first-party site. The banner separates necessary site technologies (always active) from optional analytics (off by default). Visitors can reject optional analytics
without losing functionality, and can reopen **Cookie settings** at any time
to decline or opt in again. Withdrawal sets Google's disable flag, clears
only GA first-party cookies and stops Vercel Speed Insights delivery.
Signed-in users (including an administrator using public preview), auth
routes, editors, API and unrecognized paths are excluded. On eligible public
routes the implementation reports manual pageviews only; query strings and
fragments are discarded. Referrals retain only a safe public path or the
external origin. It does not attach click, search, form, or advertising
tracking. It disables ad storage, ad user data, ad personalization and Google
Signals. The Google script loads asynchronously only after opt-in.

## Property settings before validating the production rollout

In GA4 **Admin → Data streams → Portfolio Web**, turn off Enhanced Measurement
for this stream (or individually disable all enhanced events, particularly
automatic history-based pageviews, site search, form interactions and outbound
clicks). The code emits manual pageviews with `send_page_view: false`; GA4
history-based auto events otherwise can both duplicate those views and collect
URL/event parameters. Leave any ad linking, advertising data collection and
Google Signals off. Verify that only the Portfolio Web stream is configured.
Do not change other properties.

After deployment, test in a clean **signed-out** browser:
1. Before deciding, and after decline, verify no Google tag request or GA
   cookies and no GA4 Realtime event for that visit.
2. Reopen Cookie settings, enable optional analytics, and save preferences. Confirm one script request with
   the correct measurement ID. Check Realtime/DebugView for one initial
   `page_view`; navigate to another public route and confirm one new view.
3. Change only a query string or hash; confirm no additional pageview.
4. Revoke consent. Confirm the disable flag and removal of GA cookies, and no
   subsequent pageview on navigation.
5. Sign in as admin, including public-preview mode; confirm no tag request or
   pageview. Repeat on /auth, /blogs/new and /projects/new.
6. If live checks pass, the stream/property display name can be updated in
   Google Analytics; no application code change is needed for a rename.

Official implementation references:
- [Google tag consent mode (basic)](https://developers.google.com/tag-platform/security/guides/consent?consentmode=basic)
- [GA4 manual pageviews](https://developers.google.com/analytics/devguides/collection/ga4/views)
- [Google tag privacy settings](https://developers.google.com/tag-platform/security/guides/privacy)

## Local checks

```sh
npm run test:analytics
npx tsc --noEmit
npm run build
```

The browser regression uses the real consent UI with local router/auth
adapters and an intercepted Google tag, so it sends no external telemetry.
Use `CODE_LAB_CHROMIUM=/path/to/chromium` when browser binaries are installed
system-wide, as supported by existing Code Lab tests.
