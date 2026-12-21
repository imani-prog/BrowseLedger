# BrowseLedger

**Private, local-first browser analytics for Chromium.**

BrowseLedger is a Manifest V3 browser extension starter built with JavaScript, React JSX, Vite, Tailwind CSS, Recharts and IndexedDB. It has a compact popup and a full analytics dashboard.

## Features in this starter

- Active-tab time tracking while the browser window is focused.
- Local IndexedDB storage for activity segments and observed network requests.
- Dashboard date filters: Today, 7 days, 30 days, 90 days and custom range.
- Domain-level time and visit summaries.
- Browsing-time and active-hour charts.
- Basic network request count and response `Content-Length` estimates.
- CSV export, pause/resume tracking and clear-local-data controls.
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

## Load the extension in Chrome

1. Run `npm run build`.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose this project's `dist/` directory.
6. Pin BrowseLedger from the extensions menu and open it.

After changing source files, run `npm run build` again and press the extension's Reload button on `chrome://extensions`.

## Development

```bash
npm run dev
```

The Vite development server previews the React dashboard and popup pages. Browser extension APIs and the service worker are only available when the built extension is loaded in Chromium.

## Data model

IndexedDB database: `browseledger`

- `activity`: one record per measured active-tab segment.
- `requests`: observed completed HTTP(S) requests and available response metadata.

Settings are stored in `chrome.storage.local`. The active session checkpoint is stored in `chrome.storage.session`.

## Measurement limitations — read before relying on the numbers

- **Time spent is an estimate.** BrowseLedger attributes elapsed time to the active tab while the browser window is focused. It does not measure gaze, attention, scrolling or whether the user is actually reading. The one-minute checkpoint reduces loss if the service worker is suspended, but can create small timing inaccuracies around tab switches and browser lifecycle events.
- **Historical time cannot be reconstructed.** The Chrome History API exposes visit metadata, not how long a user spent on each page. This starter begins measuring after installation.
- **Network bytes are partial estimates.** The extension records response `Content-Length` only when it is exposed. It may be missing or differ from actual transferred bytes due to compression, caching, streaming, service workers and browser/network behavior. It is not a complete device data meter.
- **Memory is not attributed per website.** Standard stable extension APIs do not provide reliable per-origin memory usage. Browser process memory can include multiple tabs and shared resources.
- **Ad requests are not ad impressions.** A request to a known ad/tracker domain does not prove that an ad was displayed. This starter does not yet implement a maintained ad/tracker classification list or ad-impression measurement.
- **All visited pages are not yet a full history mirror.** The initial version records active-tab segments and associated URLs, not every redirect, background navigation or historical browser visit.
- Incognito is not enabled by default. Do not add the `incognito` manifest mode unless you intentionally design and disclose that behavior.

## Privacy

The starter does not transmit browsing records to a server. Records stay in the browser's local IndexedDB and settings in extension storage. The extension requests broad host access so it can observe network request metadata across websites; explain this clearly to users before publishing. Add retention controls, domain exclusions, a pause state that immediately stops collection, and a complete data-deletion flow before production release.

## Project structure

```text
BrowseLedger/
├── public/
│   ├── background.js
│   └── manifest.json
├── src/
│   ├── dashboard/
│   │   ├── main.jsx
│   │   └── pages/Dashboard.jsx
│   ├── popup/main.jsx
│   ├── lib/db.js
│   └── styles.css
├── index.html
├── popup.html
├── vite.config.js
└── package.json
```

## Roadmap

1. Harden service-worker session accounting and add automated tests.
2. Import historical visit metadata from `chrome.history` (clearly label imported visits as historical and duration as unavailable).
3. Add a searchable all-pages history view, grouping, filters and retention management.
4. Add domain exclusions and settings UI.
5. Add request classification for resource types and optional ad/tracker domain lists, with clear distinction between requests and displayed ads.
6. Investigate supported memory diagnostics without presenting process-level values as per-site memory.
7. Add JSON export, backup/restore and data integrity checks.

## License

Choose and add a license before distributing this project.
