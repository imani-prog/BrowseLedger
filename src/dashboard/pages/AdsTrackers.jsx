import { useEffect, useState } from "react";
import {
  Database, Download, ExternalLink, Globe2, ShieldAlert, ShieldCheck
} from "lucide-react";
import { EmptyState, StatCard, WebsiteFavicon } from "../components/DashboardComponents.jsx";
import { formatBytes } from "../dashboardUtils.js";
import { findInstalledBlockers } from "../utils/blockerDetection.js";
import { downloadNetworkCsv } from "../utils/exports.js";
import { getRequestRecordsFiltered, getTrackerSummary } from "../../lib/db.js";
import { KNOWN_TRACKER_DOMAINS } from "../../lib/trackerDomains.js";

const STORE_SEARCH_URL = "https://chromewebstore.google.com/search/ad%20blocker";
const MAX_SITE_ROWS = 20;
const MAX_PAGE_ROWS = 10;

function percentOf(part, total) {
  return total ? `${((part / total) * 100).toFixed(1)}%` : "0%";
}

function getRequestPath(url) {
  try {
    return new URL(url).pathname || "/";
  } catch {
    return "Unknown path";
  }
}

function getCategoryClass(category) {
  if (category === "Advertising") return "bg-amber-950 text-amber-300 group-data-[theme=light]:bg-amber-50 group-data-[theme=light]:text-amber-700";
  if (category === "Analytics") return "bg-indigo-950 text-indigo-300 group-data-[theme=light]:bg-indigo-50 group-data-[theme=light]:text-indigo-700";
  if (category === "Social") return "bg-sky-950 text-sky-300 group-data-[theme=light]:bg-sky-50 group-data-[theme=light]:text-sky-700";
  return "bg-slate-800 text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600";
}

const TABLE_HEADING_CLASS = "sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600";
const TABLE_CELL_CLASS = "border-b border-slate-800 px-2.25 py-2.75 text-[13px] group-data-[theme=light]:border-gray-100";
const CARD_CLASS = "min-w-0 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white";
const STAT_CARD_CLASS = "min-h-27.75 rounded-[10px] border border-slate-700 bg-slate-900 p-[15px_16px] group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white";
const FIELD_NOTE_CLASS = "text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600";

function SkeletonLine({ className = "" }) {
  return <span aria-hidden="true" className={`block rounded bg-slate-800 motion-safe:animate-pulse group-data-[theme=light]:bg-gray-200 ${className}`} />;
}

function StatCardSkeleton() {
  return <div className={STAT_CARD_CLASS} aria-hidden="true">
    <div className="flex items-center justify-between gap-2">
      <SkeletonLine className="h-3 w-28" />
      <SkeletonLine className="size-7.25 rounded-full" />
    </div>
    <SkeletonLine className="mt-2 h-6 w-16" />
    <SkeletonLine className="mt-2 h-2.5 w-32" />
  </div>;
}

function TableSkeleton({ columns = [40, 24, 16, 16], rows = 4 }) {
  return <div className="mt-3.5 overflow-hidden" aria-hidden="true">
    <div className="flex items-center gap-4 border-b border-slate-700 px-2.25 py-2.75 group-data-[theme=light]:border-gray-200">
      {columns.map((width, index) => <div key={index} className="min-w-0" style={{ width: `${width}%` }}>
        <SkeletonLine className="h-2.5 w-full" />
      </div>)}
    </div>
    {Array.from({ length: rows }, (_, rowIndex) => <div key={rowIndex} className="flex items-center gap-4 border-b border-slate-800 px-2.25 py-3.5 last:border-b-0 group-data-[theme=light]:border-gray-100">
      {columns.map((width, index) => <div key={index} className="min-w-0" style={{ width: `${Math.max(10, width - (rowIndex % 2) * 4)}%` }}>
        <SkeletonLine className="h-3.5 w-full" />
      </div>)}
    </div>)}
  </div>;
}

function SummarySkeleton() {
  return <>
    <section className="mb-4.25 grid grid-cols-4 gap-3.25 max-[1050px]:grid-cols-2" aria-hidden="true">
      {[0, 1, 2, 3].map((item) => <StatCardSkeleton key={item} />)}
    </section>
    <section className={`mb-3.75 ${CARD_CLASS}`}>
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="m-0 text-base font-bold">Third-party sites pages contacted</h2>
          <p className={`mt-1.25 mb-0 ${FIELD_NOTE_CLASS}`}>Loading observed third-party request sites…</p>
        </div>
        <div className="flex flex-wrap items-center gap-2" aria-hidden="true">
          <SkeletonLine className="h-8 w-44" />
          <SkeletonLine className="h-8 w-36" />
        </div>
      </div>
      <TableSkeleton columns={[48, 20, 16, 18, 16]} rows={5} />
      <p className={`mt-3 mb-0 text-xs leading-normal ${FIELD_NOTE_CLASS}`}>Loading bundled domain-list details…</p>
    </section>
    <section className={`mb-3.75 ${CARD_CLASS}`}>
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div>
          <h2 className="m-0 text-base font-bold">Page sites contacting the most third parties</h2>
          <p className={`mt-1.25 mb-0 ${FIELD_NOTE_CLASS}`}>Loading page-site ranking…</p>
        </div>
        <SkeletonLine className="h-8 w-28" />
      </div>
      <TableSkeleton columns={[44, 20, 18, 16]} rows={4} />
    </section>
    <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">Loading third-party summary…</span>
  </>;
}

export default function AdsTrackers({ period, rangeStart, rangeEnd, onOpenPageSite }) {
  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [siteFilter, setSiteFilter] = useState("all");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [blockerError, setBlockerError] = useState("");
  const [braveDetected, setBraveDetected] = useState(false);
  const [managementGranted, setManagementGranted] = useState(false);
  const blockerCheckSupported = typeof chrome !== "undefined"
    && Boolean(chrome.permissions)
    && Boolean(chrome.runtime?.id);

  useEffect(() => {
    let cancelled = false;
    setLoadingSummary(true);
    setSummaryError("");
    setExportError("");
    setSummary(null);
    setSiteFilter("all");
    getTrackerSummary({ rangeStart, rangeEnd })
      .then((nextSummary) => {
        if (!cancelled) setSummary(nextSummary);
      })
      .catch((loadError) => {
        if (cancelled) return;
        setSummary(null);
        setSummaryError(`Could not load third-party summary: ${loadError.message}`);
      })
      .finally(() => {
        if (!cancelled) setLoadingSummary(false);
      });
    return () => { cancelled = true; };
  }, [rangeStart, rangeEnd]);

  useEffect(() => {
    async function detectBrave() {
      if (typeof navigator.brave?.isBrave !== "function") return;
      try {
        setBraveDetected(await navigator.brave.isBrave());
      } catch (detectionError) {
        console.warn("Could not detect Brave:", detectionError);
      }
    }
    detectBrave();
  }, []);

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.permissions?.contains) return;
    chrome.permissions.contains({ permissions: ["management"] })
      .then(setManagementGranted)
      .catch((permissionError) => console.warn("Could not check blocker-list permission:", permissionError));
  }, []);

  async function checkInstalledBlockers() {
    setChecking(true);
    setBlockerError("");
    setResult(null);
    try {
      if (!blockerCheckSupported) {
        throw new Error("Installed-extension detection is only available in the installed Chromium extension.");
      }
      const hadPermission = managementGranted;
      if (!hadPermission) {
        const granted = await chrome.permissions.request({ permissions: ["management"] });
        if (!granted) {
          setResult({ status: "permission-denied", blockers: [] });
          return;
        }
        setManagementGranted(true);
      }
      if (typeof chrome.management?.getAll !== "function") {
        setResult({ status: hadPermission ? "unsupported" : "reload-required", blockers: [] });
        if (hadPermission) {
          await chrome.permissions.remove({ permissions: ["management"] }).catch(() => {});
          setManagementGranted(false);
        }
        return;
      }

      const extensions = await chrome.management.getAll();
      setResult({ status: "checked", blockers: findInstalledBlockers(extensions) });
    } catch (checkError) {
      console.error("Installed ad-blocker check failed:", checkError);
      setBlockerError(`Could not check installed blockers: ${checkError.message}`);
    } finally {
      setChecking(false);
    }
  }

  async function exportThirdPartyCsv() {
    if (exporting) return;
    setExporting(true);
    setExportError("");
    try {
      const records = await getRequestRecordsFiltered({
        rangeStart,
        rangeEnd,
        sort: "recent",
        party: "third-party"
      });
      downloadNetworkCsv(records, {
        period: period || "range",
        rangeStart,
        rangeEnd,
        kind: "third-party-network"
      });
    } catch (exportFailure) {
      setExportError(`Could not export third-party CSV: ${exportFailure.message}`);
    } finally {
      setExporting(false);
    }
  }

  const visibleSites = summary
    ? (siteFilter === "recognized" ? summary.recognizedSites : summary.thirdPartySites)
    : [];
  const shownSites = visibleSites.slice(0, MAX_SITE_ROWS);
  const shownPages = summary ? summary.pages.slice(0, MAX_PAGE_ROWS) : [];
  const thirdPartyShare = summary ? percentOf(summary.thirdPartyRequests, summary.totalRequests) : "0%";

  return <>
    {summaryError && <p className="mb-3.75 mt-0 rounded-[7px] border border-rose-900 bg-rose-950 px-3 py-2.5 text-xs leading-normal text-red-200 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" role="alert" aria-live="assertive" aria-atomic="true">{summaryError}</p>}

    <p className={`mt-0 mb-3.75 text-[13px] leading-relaxed ${FIELD_NOTE_CLASS}`}>Observed requests to sites other than the page's own site for the selected date range. A bundled list flags recognizable ad, analytics and social domains as a heuristic, not as proof of tracking.</p>

    {loadingSummary && !summary && <SummarySkeleton />}

    {summary && <>
      <section className="mb-4.25 grid grid-cols-4 gap-3.25 max-[1050px]:grid-cols-2" aria-label="Third-party request summary">
        <StatCard icon={Globe2} label="Third-party requests" value={summary.thirdPartyRequests.toLocaleString()} note={`${thirdPartyShare} of observed requests`} />
        <StatCard icon={Database} label="Third-party response data" value={formatBytes(summary.thirdPartyBytes)} note="Known Content-Length only" />
        <StatCard icon={ShieldAlert} label="Recognized ad, analytics & social domains" value={summary.recognizedDomainCount.toLocaleString()} note="Matched on a bundled domain list" />
        <StatCard icon={ShieldCheck} label="Page sites contacting third parties" value={summary.pageSiteCount.toLocaleString()} note="Pages that loaded requests from another site" />
      </section>

      <section className={`mb-3.75 ${CARD_CLASS}`}>
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="m-0 text-base font-bold">Third-party sites pages contacted</h2>
            <p className={`mt-1.25 mb-0 ${FIELD_NOTE_CLASS}`}>Sites other than the page's own site that received observed requests in this date range</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-[7px] border border-slate-700 p-0.5 group-data-[theme=light]:border-gray-300" role="group" aria-label="Filter third-party sites">
              <button type="button" aria-pressed={siteFilter === "all"} className={`cursor-pointer rounded-[5px] border-0 px-2.5 py-1.5 text-xs font-[650] ${siteFilter === "all" ? "bg-indigo-500 text-white" : "bg-transparent text-slate-300 hover:bg-slate-800 group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100"}`} onClick={() => setSiteFilter("all")}>All third-party</button>
              <button type="button" aria-pressed={siteFilter === "recognized"} className={`cursor-pointer rounded-[5px] border-0 px-2.5 py-1.5 text-xs font-[650] ${siteFilter === "recognized" ? "bg-indigo-500 text-white" : "bg-transparent text-slate-300 hover:bg-slate-800 group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100"}`} onClick={() => setSiteFilter("recognized")}>Recognized only</button>
            </div>
            <button type="button" className="inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-2.5 py-1.75 text-xs font-[650] text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" disabled={exporting || !summary.thirdPartyRequests} onClick={exportThirdPartyCsv}><Download size={14} aria-hidden="true" /> {exporting ? "Exporting…" : "Export third-party CSV"}</button>
            <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{exporting ? "Exporting third-party CSV…" : ""}</span>
          </div>
        </div>
        {exportError && <p className="mt-3 mb-0 rounded-[7px] border border-rose-900 bg-rose-950 px-2.75 py-2.25 text-xs text-red-200 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" role="alert" aria-live="assertive" aria-atomic="true">{exportError}</p>}

        {summary.totalRequests === 0
          ? <EmptyState text="No network requests were recorded for this date range." />
          : summary.thirdPartyRequests === 0
            ? <EmptyState text="No third-party requests were observed. Every recorded request went to the page's own site." />
            : shownSites.length === 0
              ? <EmptyState text="No recognized ad, analytics or social domains were observed in this range. Switch to All third-party to see every third-party site." />
              : <div className="mt-3.5 max-h-96 overflow-auto">
                <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
                  <caption className="sr-only">Third-party request sites ordered by request count, with bundled category, request count, known response data and number of page sites</caption>
                  <thead><tr>{["SITE", "CATEGORY", "REQUESTS", "KNOWN DATA", "PAGE SITES"].map((heading) => <th key={heading} scope="col" className={TABLE_HEADING_CLASS}>{heading}</th>)}</tr></thead>
                  <tbody>{shownSites.map((site) => <tr key={site.domain}>
                    <td className={`${TABLE_CELL_CLASS} text-slate-300 group-data-[theme=light]:text-gray-700`}>
                      <div className="flex items-center gap-2"><WebsiteFavicon domain={site.domain} pageUrl={site.url} /><span className="font-medium">{site.domain}</span></div>
                    </td>
                    <td className={TABLE_CELL_CLASS}>
                      {site.category
                        ? <span className={`rounded px-1.5 py-0.75 text-[11px] font-semibold ${getCategoryClass(site.category)}`}>{site.category}</span>
                        : <span className="text-slate-400 group-data-[theme=light]:text-gray-600">—</span>}
                    </td>
                    <td className={`${TABLE_CELL_CLASS} tabular-nums text-slate-400 group-data-[theme=light]:text-gray-600`}>{site.requests.toLocaleString()}</td>
                    <td className={`${TABLE_CELL_CLASS} tabular-nums text-slate-300 group-data-[theme=light]:text-gray-700`}>{formatBytes(site.bytes)}</td>
                    <td className={`${TABLE_CELL_CLASS} tabular-nums text-slate-400 group-data-[theme=light]:text-gray-600`}>{site.pageSiteCount.toLocaleString()}</td>
                  </tr>)}</tbody>
                </table>
              </div>}
        {summary.thirdPartyRequests > 0 && shownSites.length > 0 && shownSites.length < visibleSites.length && <p className={`mt-2.5 mb-0 text-xs ${FIELD_NOTE_CLASS}`}>Showing top {shownSites.length} of {visibleSites.length.toLocaleString()} third-party sites.</p>}
        <p className={`mt-3 mb-0 text-xs leading-normal ${FIELD_NOTE_CLASS}`}>A request is third-party when its registrable site differs from the attributed page site. Recognized categories match a bundled list of {KNOWN_TRACKER_DOMAINS.length} common ad, analytics and social domains by site; a match only means a request was observed to complete, not that an ad was shown. Requests stopped by a blocker never complete and are not recorded. Requests with no usable page context are unattributed and excluded from these third-party totals.</p>
      </section>

      <section className={`mb-3.75 ${CARD_CLASS}`}>
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div>
            <h2 className="m-0 text-base font-bold">Page sites contacting the most third parties</h2>
            <p className={`mt-1.25 mb-0 ${FIELD_NOTE_CLASS}`}>Page sites ranked by third-party requests observed in this date range</p>
          </div>
          <span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><Globe2 size={14} aria-hidden="true" /> {summary.pageSiteCount.toLocaleString()} page sites</span>
        </div>
        {summary.totalRequests === 0
          ? <EmptyState text="No page requests were observed in this range." />
          : summary.thirdPartyRequests === 0
            ? <EmptyState text="No page site loaded a third-party request in this range." />
            : <div className="mt-3.5 max-h-96 overflow-auto">
              <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
                <caption className="sr-only">Page sites ranked by third-party requests, with third-party response data and distinct third-party sites</caption>
                <thead><tr>
                  {["PAGE SITE", "THIRD-PARTY REQUESTS", "THIRD-PARTY DATA", "THIRD-PARTY SITES"].map((heading) => <th key={heading} scope="col" className={TABLE_HEADING_CLASS}>{heading}</th>)}
                  {onOpenPageSite && <th scope="col" className={TABLE_HEADING_CLASS}><span className="sr-only">Actions</span></th>}
                </tr></thead>
                <tbody>{shownPages.map((page) => <tr key={page.pageDomain}>
                  <td className={`${TABLE_CELL_CLASS} text-slate-300 group-data-[theme=light]:text-gray-700`}>
                    <div className="flex min-w-0 items-center gap-2">
                      <WebsiteFavicon domain={page.pageDomain} pageUrl={page.pageUrl} />
                      <div className="min-w-0">
                        <div className="max-w-72 truncate font-medium" title={page.pageUrl || page.pageDomain}>{page.pageDomain}</div>
                        <div className={`max-w-72 truncate text-[11px] ${FIELD_NOTE_CLASS}`} title={page.pageUrl || ""}>{getRequestPath(page.pageUrl || page.pageDomain)}</div>
                      </div>
                    </div>
                  </td>
                  <td className={`${TABLE_CELL_CLASS} tabular-nums text-slate-300 group-data-[theme=light]:text-gray-700`}>{page.thirdPartyRequests.toLocaleString()}</td>
                  <td className={`${TABLE_CELL_CLASS} tabular-nums text-slate-400 group-data-[theme=light]:text-gray-600`}>{formatBytes(page.thirdPartyBytes)}</td>
                  <td className={`${TABLE_CELL_CLASS} tabular-nums text-slate-400 group-data-[theme=light]:text-gray-600`}>{page.thirdPartyDomainCount.toLocaleString()}</td>
                  {onOpenPageSite && <td className={`${TABLE_CELL_CLASS} text-right`}>
                    <button type="button" className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label={`View ${page.pageDomain} requests in Network usage`} onClick={() => onOpenPageSite(page.pageDomain)}>View requests</button>
                  </td>}
                </tr>)}</tbody>
              </table>
            </div>}
        {shownPages.length > 0 && shownPages.length < summary.pages.length && <p className={`mt-2.5 mb-0 text-xs ${FIELD_NOTE_CLASS}`}>Showing top {shownPages.length} of {summary.pages.length.toLocaleString()} page sites.</p>}
      </section>

    </>}

    <section className={`mb-3.75 ${CARD_CLASS}`}>
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 shrink-0 text-indigo-300 group-data-[theme=light]:text-blue-700" size={22} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-base font-bold">What this page can and cannot show</h2>
          <div className="mt-3 grid grid-cols-2 gap-4 max-[760px]:grid-cols-1">
            <div>
              <h3 className="m-0 text-[13px] font-bold">Can show</h3>
              <ul className={`mt-1.5 mb-0 list-disc pl-5 text-[13px] leading-relaxed ${FIELD_NOTE_CLASS}`}>
                <li>Observed requests that completed to a different registrable site than the attributed page site, grouped by request site and page site. Subdomains of the same registrable site stay first-party; requests without page context are unattributed and excluded.</li>
                <li>Response-size estimates where the server exposed a Content-Length.</li>
                <li>Common ad, analytics and social domains recognized from the bundled list. This is a name-based heuristic, not a behavioral tracker list.</li>
              </ul>
            </div>
            <div>
              <h3 className="m-0 text-[13px] font-bold">Cannot show</h3>
              <ul className={`mt-1.5 mb-0 list-disc pl-5 text-[13px] leading-relaxed ${FIELD_NOTE_CLASS}`}>
                <li>Requests blocked before they completed, or other blockers' private reports and Brave Shields totals.</li>
                <li>Whether an ad was actually displayed or seen, or in-page tracking that makes no network request.</li>
                <li>Why a request was made — fonts, CDNs, APIs and embeds are third-party too.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className={`mb-3.75 ${CARD_CLASS}`}>
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 shrink-0 text-amber-400 group-data-[theme=light]:text-amber-700" size={22} aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="m-0 text-base font-bold">Check installed ad blockers (optional)</h2>
          <p className={`mt-2 mb-0 text-[13px] leading-relaxed ${FIELD_NOTE_CLASS}`}>
            Ad blockers do not share their blocked-item counts with other extensions. BrowseLedger can check whether a common blocker extension is installed; your browser asks for an optional permission to read the installed-extension list, which is checked locally and is never saved or sent. This check cannot show how much a blocker blocked.
          </p>
          {braveDetected && <p className={`mt-2 mb-0 text-[13px] leading-relaxed ${FIELD_NOTE_CLASS}`}>Brave detected: Shields is built in. This does not reveal whether Shields is enabled for a site or how many items it blocked.</p>}
          {!blockerCheckSupported && <p className={`mt-2 mb-0 text-[13px] leading-relaxed ${FIELD_NOTE_CLASS}`}>Available when BrowseLedger is loaded as the installed Chromium extension.</p>}
          <button
            className="mt-3 inline-flex cursor-pointer items-center justify-center gap-2 rounded-[7px] border border-slate-700 bg-slate-800 px-3 py-2 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100"
            disabled={checking || !blockerCheckSupported}
            onClick={checkInstalledBlockers}
          >
            {checking ? "Checking…" : "Check installed blockers"}
          </button>
          <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{checking ? "Checking installed blockers…" : ""}</span>

          {blockerError && <p className="mt-3 mb-0 text-[13px] text-rose-300 group-data-[theme=light]:text-red-700" role="alert" aria-live="assertive" aria-atomic="true">{blockerError}</p>}

          {result?.status === "permission-denied" && <div className="mt-3 rounded-md bg-slate-800 px-3 py-2.5 text-[13px] text-slate-400 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">
            Permission was not granted, so BrowseLedger could not check installed extensions. You can still browse blockers in the <a className="text-blue-400 underline group-data-[theme=light]:text-blue-700" href={STORE_SEARCH_URL} target="_blank" rel="noreferrer">Chrome Web Store</a>.
          </div>}

          {result?.status === "reload-required" && <div className="mt-3 rounded-md bg-slate-800 px-3 py-2.5 text-[13px] text-slate-400 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">
            Permission granted. Reload this BrowseLedger tab, then click <strong>Check installed blockers</strong> again to activate the installed-extension API.
          </div>}

          {result?.status === "unsupported" && <div className="mt-3 rounded-md bg-slate-800 px-3 py-2.5 text-[13px] text-slate-400 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">
            This browser does not expose its installed-extension list to BrowseLedger, so other blockers cannot be checked here. {braveDetected && "Brave Shields is built in, but its blocked-item totals are not available to extensions."} <a className="text-blue-400 underline group-data-[theme=light]:text-blue-700" href={STORE_SEARCH_URL} target="_blank" rel="noreferrer">Browse ad blockers in the Chrome Web Store</a>.
          </div>}

          {result?.status === "checked" && <div className="mt-3 rounded-md bg-slate-800 px-3 py-2.5 text-[13px] leading-relaxed text-slate-400 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">
            {result.blockers.length > 0
              ? <>
                <p className="mt-0 mb-1.5">{braveDetected ? "Other " : ""}possible installed blockers:</p>
                <ul className="mt-0 mb-2 pl-5">{result.blockers.map((blocker) =>
                  <li key={blocker.id}>{blocker.name} ({blocker.enabled ? "enabled" : "disabled"}{blocker.identifiedBy === "extension name" ? ", identified by name" : ""})</li>
                )}</ul>
              </>
              : !braveDetected && <p className="m-0">No common ad blocker was recognized. Other or renamed blockers may not be detected.</p>}
            <p className="mt-2 mb-0">Browser extensions do not expose their private blocked-ad history to BrowseLedger, so this check cannot show their blocked counts. View reports in the browser or blocker itself.</p>
            {result.blockers.length === 0 && !braveDetected && <p className="mt-2 mb-0"><a className="inline-flex items-center gap-1 text-blue-400 underline group-data-[theme=light]:text-blue-700" href={STORE_SEARCH_URL} target="_blank" rel="noreferrer">Find an ad blocker in the Chrome Web Store <ExternalLink size={13} aria-hidden="true" /></a></p>}
          </div>}
        </div>
      </div>
    </section>
  </>;
}
