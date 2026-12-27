# BrowseLedger

**Private, local-first browser analytics for Chromium.**

BrowseLedger is a Manifest V3 browser extension built with JavaScript, React JSX, Vite, Tailwind CSS, Recharts and IndexedDB. It includes a compact popup and a full dashboard for exploring browsing activity, network requests, browser resources and local data controls.

## Features

- Active-tab time tracking while the browser window is focused, paused after 60 seconds without system input or immediately when the screen is locked.
- Local IndexedDB storage for tracked time intervals and observed network requests.
- Popup summary of today's active time, unique websites, tracked intervals, top website, network requests and estimated response bytes, with manual and periodic refresh.
- Dashboard pages for Overview, Websites & activity, Time analytics, Network usage, Ads & trackers, Browser resources, Insights and Settings. Reports are combined into Insights rather than shown as a separate page.
- Shared date filters for today, yesterday, preset day ranges, this/last week, this/last month and a custom range.
- A fixed dashboard header and date-filter toolbar; page statistics and content scroll beneath them. Long tables scroll independently with sticky column headings, and long lists have pagination.
- A Websites & activity page with searchable, sortable domain and activity tables, browser-provided website favicons and configurable pagination. Interval counts are saved stretches of active-tab time, not individual visits.
- An Overview top-10 websites table showing estimated active-tab time, tracked intervals, average interval length and share of tracked time.
- Browsing-time and active-hour charts.
- Network breakdowns by date, website, resource type and recent request, using partial response `Content-Length` estimates.
- An opt-in Ads & trackers blocker using Chromium's Declarative Net Request API with EasyList and EasyPrivacy network rules.
- Insights combines period comparisons, plain-language activity summaries and the largest website time changes. Comparisons use the immediately preceding interval of equal length; when it has no activity, the page explains that comparisons are unavailable and still shows current website changes against zero.
- Website CSV and JSON report exports from Insights, plus pause/resume tracking, configurable data retention and clear-local-data controls.
- Light theme by default, with a persistent dark-mode option shared by the dashboard and popup.
- No account, backend or analytics service.

## Requirements

- Node.js 20.19+ or 22.12+ recommended.
- npm.
- Google Chrome or another Chromium browser that supports Manifest V3.

## Install dependencies

```bash
npm install
```

## Build

```bash
npm run build
```

Vite outputs the extension into `dist/`. The `public/manifest.json` and `public/background.js` files are copied into that directory.

## Load the extension in Chrome or Brave

1. Run `npm run build`.
2. Open `chrome://extensions` in Chrome or `brave://extensions` in Brave.
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose this project's `dist/` directory.
6. Approve the requested site access, then pin BrowseLedger from the extensions menu and open it.

After changing source files, run `npm run build` again and press the extension's **Reload** button on the extensions page.

## Development

```bash
npm run dev
```

The Vite development server previews the React dashboard and popup pages. The preview is for UI development: browser extension APIs and the background service worker are only available when the built extension is loaded in Chromium. Data in the preview is separate from the installed extension's data, and browsing collection starts after installation; historical browsing time is not imported.

## Data model

IndexedDB database: `browseledger`

- `activity`: one record per measured stretch of active-tab time, usually about a minute or less. These intervals are not necessarily separate website visits.
- `requests`: observed completed HTTP(S) requests and available response metadata, plus surfaced `ERR_BLOCKED_BY_CLIENT` events. Block events have no response bytes or completion duration; network usage metrics exclude them.

Settings, including the selected theme, are stored in `chrome.storage.local`. The active session checkpoint is stored in `chrome.storage.session`. The light theme is used unless dark mode is selected.

## Measurement limitations — read before relying on the numbers

- **Time spent is an estimate.** BrowseLedger attributes elapsed time to the active tab while the browser window is focused and Chrome reports recent user activity. Tracking pauses after 60 seconds without keyboard or mouse input or immediately when the screen is locked. Reading without input for over a minute may be undercounted; the extension does not measure gaze, attention, scrolling or whether the user is actually reading. BrowseLedger saves tracked time about once per minute, which limits lost data if its background process is suspended but can cause small timing inaccuracies around tab switches and browser lifecycle events.
- **Historical time cannot be reconstructed.** The Chrome History API exposes visit metadata, not how long a user spent on each page. BrowseLedger begins measuring after installation.
- **Network bytes are partial estimates.** The extension records response `Content-Length` only when it is exposed. It may be missing or differ from actual transferred bytes due to compression, caching, streaming, service workers and browser/network behavior. It is not a complete device data meter.
- **Memory readings are best-effort estimates.** Browser Resources samples Chromium's non-standard `performance.memory.usedJSHeapSize` in each accessible web tab. It reports JavaScript heap usage, not total tab/process memory; pages may share heaps, making attribution approximate. Each tab shows whether its reading is unavailable, access was blocked, the check timed out or the check failed, so unsupported pages are distinguishable from measurement problems. Non-web browser pages are skipped. Samples are only taken while Browser Resources is open and are not stored.
- **Ad blocking is opt-in and separate from browser Shields.** BrowseLedger can enable its own EasyList and EasyPrivacy DNR rules from Settings. It also records `ERR_BLOCKED_BY_CLIENT` events surfaced to the extension, but Chromium does not identify which blocker caused an event or expose Brave Shields' private totals. Blocked-request bandwidth and duration are estimates based on successful requests of the same resource type; they are not exact savings or page-load time.
- **Filter-list coverage depends on browser rule capacity.** The generated rules include supported blocking and exception rules from EasyList and EasyPrivacy. Enabling the blocker requires enough static-rule capacity in Chromium; BrowseLedger checks the available quota before enabling both lists. Update them explicitly with `npm run update:filters`; this downloads current lists from the official sources and regenerates local rulesets.
- **Filter-list attribution.** EasyList and EasyPrivacy are dual licensed under [CC BY-SA 3.0](https://easylist.to/pages/licence.html) and GPLv3; the compiled network rules are derived from those lists.
- **All visited pages are not yet a full history mirror.** The initial version records tracked active-tab intervals and associated URLs, not every redirect, background navigation or historical browser visit.
- Incognito is not enabled by default. Do not add the `incognito` manifest mode unless you intentionally design and disclose that behavior.

## Privacy

BrowseLedger does not transmit browsing records to a server. Activity and request records stay in the browser's local IndexedDB; settings stay in extension storage. The extension requests broad host access so it can observe network request metadata across websites. It declares Chromium's `declarativeNetRequest` permission because its manifest packages static filter lists; the rules remain disabled unless the user enables blocking in Settings. It uses Chrome's idle state (active, idle or locked) to pause active-tab timing; this observes state only and does not collect keystrokes or pointer data. While the Browser Resources page is open, it injects a read-only sampler into eligible tabs to read their JavaScript heap estimate; these live samples are not saved. Website favicons are read through Chromium's favicon API, not a third-party service. Tracking can be paused and records can be cleared from the dashboard. Retention can be configured in Settings; per-domain exclusions are not currently configurable in the UI.

## Project structure

Generated `dist/` output and installed `node_modules/` are omitted.

```text
BrowseLedger/
├── .gitignore
├── README.md
├── public/
│   ├── background.js
│   ├── icons/
│   │   ├── icon16.png
│   │   ├── icon32.png
│   │   ├── icon48.png
│   │   └── icon128.png
│   ├── rulesets/
│   │   ├── easylist.json
│   │   ├── easyprivacy.json
│   │   ├── metadata.json
│   │   └── NOTICE.txt
│   └── manifest.json
├── scripts/
│   └── updateFilterLists.mjs
├── src/
│   ├── Assets/
│   │   ├── Blue Analytics  Logo.png
│   │   └── browseledger-logo.png
│   ├── dashboard/
│   │   ├── dashboardUtils.js
│   │   ├── dashboardUtils.test.js
│   │   ├── Dashboard.jsx
│   │   ├── components/
│   │   │   ├── DashboardComponents.jsx
│   │   │   └── Sidebar.jsx
│   │   ├── hooks/
│   │   │   └── useDashboardData.js
│   │   ├── utils/
│   │   │   ├── activityRanges.js
│   │   │   ├── activityRanges.test.js
│   │   │   ├── blockedRequestStats.js
│   │   │   ├── blockedRequestStats.test.js
│   │   │   ├── browserResources.js
│   │   │   ├── browserResources.test.js
│   │   │   ├── insightComparisons.js
│   │   │   ├── insightComparisons.test.js
│   │   │   └── exports.js
│   │   └── pages/
│   │       ├── Overview.jsx
│   │       ├── Websites.jsx
│   │       ├── BrowsingActivity.jsx
│   │       ├── TimeAnalytics.jsx
│   │       ├── NetworkUsage.jsx
│   │       ├── AdsTrackers.jsx
│   │       ├── BrowserResources.jsx
│   │       ├── Insights.jsx
│   │       └── Settings.jsx
│   ├── App.jsx
│   ├── main.jsx
│   ├── popup/
│   │   └── popup.jsx
│   ├── lib/
│   │   └── db.js
│   └── index.css
├── package.json
├── package-lock.json
├── index.html
├── popup.html
└── vite.config.js
```

Dashboard and popup styling uses Tailwind utility classes directly in their React components. `src/index.css` only loads Tailwind's generated utilities; it contains no app-specific styles.

## Roadmap

1. Harden service-worker session accounting and add automated tests.
2. Import historical visit metadata from `chrome.history`, clearly labeling visits as historical and duration as unavailable.
3. Add a searchable all-pages history view with grouping and filters.
4. Add a user interface for excluding specific domains from tracking.
5. Add browser-specific blocked-item attribution only where a browser officially exposes it to extensions.
6. Replace approximate JavaScript heap readings if a stable, accurate per-tab memory API becomes available.
7. Add backup/restore and data integrity checks.

## License

Choose and add a license before distributing this project.
