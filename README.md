# BrowseLedger

**Private, local-first browser analytics for Chromium.**

BrowseLedger is a Manifest V3 browser extension built with JavaScript, React JSX, Vite, Tailwind CSS, Recharts, jsPDF and IndexedDB. It includes a compact popup and a full dashboard for exploring browsing activity, network requests, browser resources and local data controls.

## Features

- Active-tab time tracking while the browser window is focused, paused after 60 seconds without system input or immediately when the screen is locked. Long gaps beyond two flush intervals plus a 30-second tolerance are discarded rather than counted as browsing time.
- The service worker enforces pause and excluded-domain settings; changing either stops the current interval promptly, and resuming rechecks the active tab.
- Local IndexedDB storage for tracked time intervals and observed network requests. Clear local data runs through the background worker's serialized operation queue so active sessions and pre-clear pending requests cannot repopulate it.
- Popup summary of today's active time, unique sites, merged sessions, top site, network requests and estimated response bytes, with manual and periodic refresh.
- Dashboard pages for Overview, Sites & activity, Time analytics, Network usage, Third-party requests, Browser resources, Insights and Settings. Reports are combined into Insights rather than shown as a separate page.
- Shared date filters for today, yesterday, preset day ranges, this/last week, this/last month and a custom range.
- A fixed dashboard header and date-filter toolbar; page statistics and content scroll beneath them. Long tables scroll independently with sticky column headings, and long lists have pagination.
- Site grouping uses registrable domains (eTLD+1) via the `tldts` public suffix list, so subdomains such as `mail.google.com` and `docs.google.com` count as one `google.com` site. Private suffixes are included, keeping hosted sites such as separate `github.io` subdomains distinct. IP addresses, localhost and unknown internal suffixes fall back to their hostname. In the UI these grouped entries are labeled simply as sites.
- A Sites & activity page with searchable, sortable site and session tables, browser-provided site favicons and configurable pagination. Sessions merge contiguous tracked intervals for the same tab and site when the gap is 30 seconds or less; saved intervals remain visible as a separate measure.
- An Overview top-10 sites table showing estimated active-tab time, sessions, average session length and share of tracked time.
- Browsing-time and active-hour charts.
- Network breakdowns by date, page site, request site, resource type and recent request, using partial response `Content-Length` estimates. Requests recorded with page site context show first-party versus third-party attribution using registrable sites, and each page site can be expanded to see the request sites and resource types it loaded.
- A Third-party requests page summarising observed third-party requests for the selected date range: requests are third-party when the request's registrable site differs from the attributed page site (unattributed requests are excluded), grouped by request site and page site. It includes a recognized-only filter for a small bundled list of common ad, analytics and social domains (matched by registrable site as a heuristic, not a behavioral tracker list), page sites ranked by third-party activity with drill-down into Network usage, a third-party CSV export, skeleton placeholders while loading, and a short explanation of what can and cannot be measured.
- Insights combines a period summary, comparisons, plain-language behavior patterns and site-distribution analysis in a dashboard-style layout. Comparisons use the immediately preceding interval of equal length; when that period has no activity, the page still shows the selected period's comparison cards against a zero baseline and explains that percentage comparisons are unavailable rather than hiding the section. The site-distribution section combines analysis with a compact paginated table: summary cards highlight the leading site, concentration across the top sites, remaining-site share and new versus returning sites; a plain-language analysis sits above a ranked table with share, sessions, tracked intervals, average session, active days and average active day, plus page-size and previous/next controls matching the other dashboard tables. A single **Export report** button opens a preview dialog where you can inspect the formal PDF document, CSV data or JSON report before downloading.
- Insights exports are previewed before download in a single dialog with PDF report, CSV and JSON formats. The PDF is a formal, locally generated A4 document with numbered sections, standard navy/slate typography, aligned tables, page numbers and a generated timestamp; the CSV contains structured summary/comparison/behavior/site sections; the JSON adds the structured insights alongside all activity and network records. Site CSV, network CSV and existing JSON exports keep local timestamps, spreadsheet formula-injection protection and URL query-string redaction, alongside pause/resume tracking, configurable data retention and clear-local-data controls.
- Light theme by default, with a persistent dark-mode option shared by the dashboard and popup.
- No account, backend or analytics service.

## Requirements

- Node.js 20.19+ or 22.12+ recommended.
- npm.
- Google Chrome 102 or newer, or another Chromium browser of the same vintage that supports Manifest V3. The manifest declares `minimum_chrome_version: 102` because the extension relies on `chrome.storage.session` and on `chrome.scripting.executeScript()` with `world: "MAIN"`.

## Install dependencies

```bash
npm install
```

## Build

```bash
npm run build
```

Vite outputs the extension into `dist/`. The background service worker is bundled from `src/background/background.js` into `dist/background.js`, and static files from `public/` such as `manifest.json` and the icons are copied into that directory.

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

## Testing

```bash
npm test                # unit and component tests (Vitest)
npm run test:watch      # watch mode
npm run test:coverage   # same, with a V8 coverage report in coverage/
npm run lint            # ESLint
npm run test:e2e        # production build + Playwright extension smoke tests
```

The test suite covers the riskiest code paths:

- **Background service worker** (`src/background/background.test.js`) runs the real `background.js` module against an in-memory Chrome API (`test/helpers/fakeChrome.js`) and fake-indexeddb: session start/stop on tab switch, idle pause/resume, excluded domains, disabled tracking, navigation, tab close, flush alarms, MV3 sleep-gap detection, retention cleanup, clear-data and webRequest attribution.
- **IndexedDB layer** (`src/lib/database.test.js`) exercises the real schema: store/index creation, idempotent schema application, `versionchange` handling, retention cutoffs and close/reopen survival.
- **Settings** (`src/lib/db.settings.test.js`) covers write-time merge, cross-view serialization, rollback-free failure handling and corrupted-storage fallback to defaults.
- **Ranges and comparisons** (`src/dashboard/utils/activityRanges.test.js`, `src/dashboard/dashboardUtils.test.js`, `src/dashboard/utils/insightComparisons.test.js`) cover overlap clipping, local-day/hour splitting including DST, and previous-period comparisons.
- **Exports** (`src/dashboard/utils/exports.test.js`, `src/dashboard/utils/insightsReport.test.js`, `src/dashboard/utils/insightsPdf.test.js`) cover CSV formula-injection neutralisation, URL query/fragment redaction, timestamp formatting, filename generation, structured insights, report CSV sections and PDF generation.
- **Insights UI** (`src/dashboard/pages/Insights.test.jsx`) covers zero-baseline comparisons, behavior summaries, site rankings, the single-button export dialog, live PDF/CSV/JSON previews, format downloads and export error states.
- **UI components** (`src/dashboard/Dashboard.test.jsx`, `src/popup/popup.test.jsx`) run in jsdom with Testing Library: navigation and `aria-current`, the mobile drawer and Escape handling, theming, live-region roles, optimistic settings updates with rollback, and the popup's today-only queries.
- **Manifest guard** (`src/manifest.test.js`) fails if permissions or host access drift from what this README documents.

`npm run test:e2e` builds the extension and loads `dist/` unpacked into real Chromium with Playwright, asserting the packaged manifest's permissions, a live service worker, error-free dashboard and popup rendering, and the mobile navigation flow.

Continuous integration (`.github/workflows/ci.yml`) runs lint, the full test suite with coverage, the production build and the Playwright smoke tests on every push and pull request.

## Data model

IndexedDB database: `browseledger`

- `activity`: one record per measured stretch of active-tab time, usually about a minute or less, including the tab and window IDs where available. The saved `domain` field is the registrable domain. These saved intervals are not necessarily separate site visits. Dashboard sessions are derived by merging contiguous intervals for the same tab and site when the gap between them is 30 seconds or less; legacy records saved with a subdomain hostname are re-grouped to their registrable site on read.
- `requests`: observed completed HTTP(S) requests and available response metadata, including the request's `tabId`, `frameId`, `parentFrameId`, `initiator`, `documentUrl` and a tab-root `tabUrl` fallback when the browser exposes them. Requests are linked to a page site through the document URL, tab URL fallback or initiator; the request site and page site use the same registrable-site grouping to determine first-party versus third-party attribution. Legacy records without these fields remain visible and are grouped as unattributed. Older extension versions may have saved generic client-block errors; these are not ad classifications and are excluded from network reports.

Settings, including the selected theme, are stored in `chrome.storage.local`. The active session checkpoint is stored in `chrome.storage.session`. The light theme is used unless dark mode is selected. Stored settings are merged with defaults and validated on read and save. Settings changes are merged with the latest stored value at write time and serialized across open dashboard and popup views; the UI rolls back optimistic changes and shows an error if saving fails. Expired records are pruned on startup/install and by a daily retention alarm throttled to roughly once per day.

## Exports

- **Site CSV** exports the currently filtered site list, so an active search is respected; when a search is active the filename ends with `_filtered`. Columns: `site`, `time_spent_seconds`, `sessions`, `tracked_intervals`, `last_tracked_at`.
- **Network CSV** exports the requests matching the current Network page filters (search query, party, page site and sort order), keeping request/page attribution and response metadata.
- **Insights CSV** exports a structured report with separate sections for summary metrics, period changes, behavior patterns, site-distribution analysis, every ranked site and measurement notes. Column values stay numeric where possible so the file remains spreadsheet-friendly.
- **Insights PDF** downloads a formal, print-ready A4 report generated locally with jsPDF. It is a plain document rather than a card layout: a title block, report metadata, numbered sections for the executive summary, period comparisons, behavior patterns, site distribution and notes, aligned ruled tables, standard navy/slate colours, page numbers and a generated timestamp. All text is rendered from aggregated local data; raw URLs are not included.
- **JSON report** includes all activity and network records for the selected date range plus a title, generation time and date range. When exported from Insights it adds a structured `insights` section with the same summary, comparisons, behavior patterns and site rankings used by the CSV and PDF reports, and all Insights exports share the `browseledger_insights_<range>` filename pattern.
- Filenames carry the selected date range, for example `browseledger_sites_2026-12-24_to_2026-12-30.csv`, falling back to the period name when no range is available.
- Dates are written as local `YYYY-MM-DD HH:MM:SS` values with no timezone suffix (`Z`). Missing or invalid timestamps become empty cells instead of failing the export.
- CSV string cells that start with `=`, `+`, `-` or `@` are prefixed with a single quote so spreadsheet applications treat them as text; numeric cells (including negative numbers) stay numeric.
- Query strings and fragments are removed from exported URLs in both CSV and JSON because they often contain tokens; sites and paths are preserved.
- Downloads append the anchor to the document, click it, remove the anchor, and revoke the object URL after a short delay for broader browser compatibility.

## Measurement limitations — read before relying on the numbers

- **Time spent is an estimate.** BrowseLedger attributes elapsed time to the active tab while the browser window is focused and Chrome reports recent user activity. Tracking pauses after 60 seconds without keyboard or mouse input or immediately when the screen is locked. Reading without input for over a minute may be undercounted; the extension does not measure gaze, attention, scrolling or whether the user is actually reading. BrowseLedger saves tracked time about once per minute, which limits lost data if its background process is suspended but can cause small timing inaccuracies around tab switches and browser lifecycle events. Merged sessions are a heuristic based on those saved intervals and a 30-second gap threshold; older records without a saved tab ID are grouped by site.
- **Historical time cannot be reconstructed.** The Chrome History API exposes visit metadata, not how long a user spent on each page. BrowseLedger begins measuring after installation.
- **Network bytes are partial estimates.** The extension records response `Content-Length` only when it is exposed. It may be missing or differ from actual transferred bytes due to compression, caching, streaming, service workers and browser/network behavior. It is not a complete device data meter.
- **Site grouping is based on the Public Suffix List.** Sites are registrable domains (eTLD+1) supplied by `tldts`, including private suffixes. This means subdomains of one registrable site are combined (for example `mail.google.com` and `docs.google.com` become `google.com`), while separate hosted subdomains such as `alice.github.io` and `bob.github.io` stay distinct. The list can lag new suffixes or differ from an organization's own definition of a site; IP addresses, localhost and unknown internal suffixes fall back to the raw hostname. Legacy records saved with a subdomain are grouped to the same registrable site in dashboard views.
- **Network page attribution is best-effort.** BrowseLedger uses the request's document URL, a tab-root URL fallback or the initiating origin (which may be only an origin rather than a full page URL) to associate requests with the page that loaded them. Subresource requests from some cached, service-worker, browser-initiated, cross-origin frame or legacy records may have no usable page context and appear as unattributed. First-party versus third-party status compares the request site with the attributed page site, so cross-site redirects, CNAMEs, third-party CDNs and embedded frames can differ from a site's visible branding.
- **Memory readings are best-effort estimates.** Browser Resources samples Chromium's non-standard `performance.memory.usedJSHeapSize` in each accessible web tab. It reports JavaScript heap usage, not total tab/process memory; pages may share heaps, making attribution approximate. Each tab shows whether its reading is unavailable, access was blocked, the check timed out or the check failed, so unsupported pages are distinguishable from measurement problems. Non-web browser pages are skipped. Samples are only taken while Browser Resources is open and are not stored.
- **Third-party requests are based on observed completed requests, not a blocklist.** A request is third-party when its registrable request site (eTLD+1 via `tldts`) differs from the attributed page site; subdomains of the same registrable site remain first-party, and requests without usable page context are unattributed and excluded from third-party figures. Recognized tracker labels match a small, bundled, hand-curated list of common ad, analytics and social domains by registrable site. That list is not exhaustive, is not downloaded or updated from a third-party blocklist, and a match only means a request to a recognized domain completed — not that an ad was shown, seen or that in-page tracking occurred. Fonts, CDNs and APIs are third-party requests too. Requests stopped by a blocker never complete and are not recorded.
- **Blocked-ad reports are not available through standard extension APIs.** Chrome and Brave do not let ordinary extensions read other blockers' private per-request histories or Brave Shields' aggregate totals. A generic `ERR_BLOCKED_BY_CLIENT` failure does not identify the blocker or prove that the request was an ad, so BrowseLedger does not count it as an ad block or block requests itself. Use the browser or installed blocker to view its own reports.
- **All visited pages are not yet a full history mirror.** The initial version records tracked active-tab intervals and associated URLs, not every redirect, background navigation or historical browser visit.
- Incognito is not enabled by default. Do not add the `incognito` manifest mode unless you intentionally design and disclose that behavior.

## Privacy

BrowseLedger does not transmit browsing records to a server. Activity and request records stay in the browser's local IndexedDB; settings stay in extension storage. Exports are generated locally in the browser as file downloads, and exported URLs have their query strings and fragments removed. The extension requests `http://` and `https://` host access so it can observe network request metadata across websites; this is why the browser may say it “has access to this site.” That message describes the extension's access to a page, not the site's access to BrowseLedger's stored data. BrowseLedger does **not** request the `history` or `webNavigation` permissions: it never reads your browsing history, and history could not reconstruct time spent anyway. Users can limit site access in the browser's extension settings, though tracking and request details may then be unavailable on restricted sites. The Third-party requests page uses a bundled domain list that ships with the extension and checks it locally; no blocklist is fetched. BrowseLedger uses Chrome's idle state (active, idle or locked) to pause active-tab timing; this observes state only and does not collect keystrokes or pointer data. While the Browser Resources page is open, it injects a read-only sampler into eligible tabs to read their JavaScript heap estimate; these live samples are not saved. Site favicons are read through Chromium's favicon API, not a third-party service. Tracking can be paused and records can be cleared from the dashboard. Retention can be configured in Settings; per-site exclusions are not currently configurable in the UI.

## Permissions

Every permission in `public/manifest.json` maps to a concrete feature, and nothing else is requested. `src/manifest.test.js` fails if an unused permission is added back.

| Permission | Why it is needed |
| --- | --- |
| `storage` | Settings, the daily-retention marker and the in-memory session record. |
| `alarms` | The periodic session flush and the once-a-day throttled retention cleanup. |
| `idle` | Pauses active-tab timing after 60 seconds without input, or when the screen locks. |
| `webRequest` | Observes completed HTTP(S) responses — URL, status, size, resource type and initiator — for the Network usage page. |
| `favicon` | Reads site favicons through Chromium's `/_favicon/` endpoint instead of a third-party service. |
| `scripting` | The Browser Resources page injects a read-only sampler to read a tab's JavaScript heap estimate. |
| `http://*/*`, `https://*/*` (host) | Grants `webRequest` visibility over page and request URLs, plus `tab.url`/`tab.title` for http(s) tabs and the `scripting`/`favicon` targets. This is the core of the feature set. |

Deliberately **not** requested:

- **`history`** — BrowseLedger never reads browser history. It is one of the most sensitive permissions, it would contradict the local-first story, and history cannot reconstruct time spent on a page anyway.
- **`webNavigation`** — no `chrome.webNavigation` call exists; tab navigation is already tracked through `chrome.tabs` events and `webRequest`.
- **`tabs`** — host permissions already expose `tab.url`, `tab.title` and `changeInfo.url` for every http(s) tab, which is all the code reads. Non-http tabs (`chrome://`, `about:`) are excluded from tracking regardless.
- **`<all_urls>`** — narrowed to `http://*/*` and `https://*/*`. Every `webRequest` listener already discards non-http(s) traffic, and `file://`/`ftp://` pages are not tracked, so the extra schemes bought nothing.
- **`management`** — BrowseLedger does not inspect or list other installed extensions, and no longer requests this optional permission.

Host access is still broad because request metadata is the feature. It is granted at install time rather than through `optional_host_permissions` so network tracking works out of the box; users who prefer to can revoke site access in Chrome's extension settings, after which BrowseLedger stops collecting rather than failing loudly.

## Project structure

Generated `dist/` output and installed `node_modules/` are omitted.

```text
BrowseLedger/
├── .gitignore
├── README.md
├── public/
│   ├── icons/
│   │   ├── icon16.png
│   │   ├── icon32.png
│   │   ├── icon48.png
│   │   └── icon128.png
│   └── manifest.json
├── src/
│   ├── Assets/
│   │   ├── Blue Analytics  Logo.png
│   │   └── browseledger-logo.png
│   ├── background/
│   │   ├── background.js
│   │   ├── retentionPolicy.js
│   │   ├── retentionPolicy.test.js
│   │   ├── sessionTiming.js
│   │   └── trackingPolicy.js
│   ├── dashboard/
│   │   ├── dashboardUtils.js
│   │   ├── dashboardUtils.test.js
│   │   ├── Dashboard.jsx
│   │   ├── components/
│   │   │   ├── DashboardComponents.jsx
│   │   │   ├── InsightsExportDialog.jsx
│   │   │   └── Sidebar.jsx
│   │   ├── hooks/
│   │   │   └── useDashboardData.js
│   │   ├── utils/
│   │   │   ├── activityRanges.js
│   │   │   ├── activityRanges.test.js
│   │   │   ├── activitySessions.js
│   │   │   ├── activitySessions.test.js
│   │   │   ├── browserResources.js
│   │   │   ├── browserResources.test.js
│   │   │   ├── insightComparisons.js
│   │   │   ├── insightComparisons.test.js
│   │   │   ├── insightsExport.js
│   │   │   ├── insightsPdf.js
│   │   │   ├── insightsPdf.test.js
│   │   │   ├── insightsReport.js
│   │   │   ├── insightsReport.test.js
│   │   │   ├── sessionTiming.test.js
│   │   │   ├── trackingPolicy.test.js
│   │   │   ├── exports.js
│   │   │   └── exports.test.js
│   │   └── pages/
│   │       ├── Overview.jsx
│   │       ├── Websites.jsx
│   │       ├── BrowsingActivity.jsx
│   │       ├── TimeAnalytics.jsx
│   │       ├── NetworkUsage.jsx
│   │       ├── AdsTrackers.jsx
│   │       ├── BrowserResources.jsx
│   │       ├── Insights.jsx
│   │       ├── Insights.test.jsx
│   │       └── Settings.jsx
│   ├── App.jsx
│   ├── main.jsx
│   ├── manifest.test.js
│   ├── popup/
│   │   └── popup.jsx
│   ├── lib/
│   │   ├── database.js
│   │   ├── db.js
│   │   ├── db.settings.test.js
│   │   ├── db.test.js
│   │   ├── db.trackers.test.js
│   │   ├── trackerDomains.js
│   │   ├── trackerDomains.test.js
│   │   ├── requestAttribution.js
│   │   ├── requestAttribution.test.js
│   │   ├── settings.js
│   │   ├── settings.test.js
│   │   ├── siteDomains.js
│   │   └── siteDomains.test.js
│   └── index.css
├── package.json
├── package-lock.json
├── index.html
├── popup.html
└── vite.config.js
```

Dashboard and popup styling uses Tailwind utility classes directly in their React components. `src/index.css` loads Tailwind's generated utilities and adds the shared keyboard `focus-visible` outline rules; it contains no other app-specific styles.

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
