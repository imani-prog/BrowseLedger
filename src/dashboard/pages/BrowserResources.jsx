import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Cpu, RefreshCw } from "lucide-react";
import { WebsiteFavicon } from "../components/DashboardComponents.jsx";
import { formatBytes } from "../dashboardUtils.js";
import { getSiteDomain } from "../../lib/siteDomains.js";
import {
  getMeasurementFailure,
  TAB_MEASUREMENT_TIMEOUT_MESSAGE,
  TAB_MEASUREMENT_TIMEOUT_MS,
  withTimeout
} from "../utils/browserResources.js";
const TAB_STATUS_LABELS = {
  unsupported: "API unavailable",
  restricted: "Access blocked",
  "timed-out": "Timed out",
  failed: "Check failed"
};

function readPageHeap() {
  const memory = performance.memory;
  if (!memory) return { supported: false };
  const usedBytes = memory.usedJSHeapSize;
  return Number.isFinite(usedBytes) ? { supported: true, usedBytes } : { supported: false };
}

function getWebTabUrl(tab) {
  if (!tab.id || !tab.url) return null;
  try {
    const url = new URL(tab.url);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export default function BrowserResources() {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (typeof chrome === "undefined" || !chrome.tabs?.query || !chrome.scripting?.executeScript) {
        throw new Error("Live measurements are available only in the installed extension.");
      }

      const tabs = await withTimeout(
        chrome.tabs.query({}),
        TAB_MEASUREMENT_TIMEOUT_MS,
        "Timed out while reading open browser tabs."
      );
      const webTabs = tabs.flatMap((tab) => {
        const url = getWebTabUrl(tab);
        return url ? [{ tab, url }] : [];
      });
      const tabResults = await Promise.all(webTabs.map(async ({ tab, url }) => {
        const siteDomain = getSiteDomain(url.hostname) || url.hostname;
        const tabInfo = {
          id: tab.id,
          title: tab.title || siteDomain,
          domain: siteDomain,
          url: tab.url
        };
        try {
          const [injection] = await withTimeout(
            chrome.scripting.executeScript({
              target: { tabId: tab.id },
              world: "MAIN",
              func: readPageHeap
            }),
            TAB_MEASUREMENT_TIMEOUT_MS,
            TAB_MEASUREMENT_TIMEOUT_MESSAGE
          );
          const heap = injection?.result;
          if (!heap?.supported || !Number.isFinite(heap.usedBytes)) {
            return { ...tabInfo, status: "unsupported", statusMessage: "Chromium does not expose performance.memory on this page." };
          }
          return { ...tabInfo, status: "measured", usedBytes: heap.usedBytes };
        } catch (measurementError) {
          return { ...tabInfo, ...getMeasurementFailure(measurementError) };
        }
      }));
      tabResults.sort((a, b) => {
        if (a.status === "measured" && b.status !== "measured") return -1;
        if (b.status === "measured" && a.status !== "measured") return 1;
        if (a.status === "measured") return b.usedBytes - a.usedBytes;
        return a.title.localeCompare(b.title);
      });
      setSnapshot({
        openTabCount: tabs.length,
        eligibleTabCount: webTabs.length,
        tabResults
      });
    } catch (loadError) {
      setError(`Could not read browser resources: ${loadError.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [refresh]);

  const tabResults = snapshot?.tabResults || [];
  const measuredTabs = tabResults.filter((tab) => tab.status === "measured");
  const largestHeapBytes = measuredTabs[0]?.usedBytes || 0;
  const skippedTabs = snapshot ? snapshot.openTabCount - snapshot.eligibleTabCount : 0;
  const pageCount = Math.max(1, Math.ceil(tabResults.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleTabs = tabResults.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstTab = tabResults.length ? (currentPage - 1) * pageSize + 1 : 0;
  const lastTab = Math.min(currentPage * pageSize, tabResults.length);

  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, pageCount));
  }, [pageCount]);

  return <>
    <section className="mb-4.25 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
    <div className="flex items-start justify-between gap-2.5">
      <div>
        <h2 className="m-0 text-base font-bold">Browser resources</h2>
        <p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Live readings for currently open web tabs; date filters do not apply</p>
      </div>
      <div className="flex items-center gap-2">
        <button
          className="inline-flex cursor-pointer items-center justify-center rounded-[5px] border border-slate-700 bg-slate-800 p-1.5 text-slate-300 disabled:cursor-default group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700"
          type="button"
          onClick={refresh}
          disabled={loading}
          aria-label="Refresh browser resource measurements"
          title="Refresh measurements"
        >
          <RefreshCw size={14} />
        </button>
        <span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600">
          <Cpu size={14} /> Live sample
        </span>
      </div>
    </div>
    <div className="mt-4.5 grid grid-cols-3 gap-3 max-[760px]:grid-cols-2">
      <div className="rounded-[7px] bg-slate-800 p-3 group-data-[theme=light]:bg-gray-100">
        <span className="mb-1.75 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Largest JS heap reading</span>
        <strong className="text-base">{loading && !snapshot ? "…" : measuredTabs.length ? formatBytes(largestHeapBytes) : "—"}</strong>
      </div>
      <div className="rounded-[7px] bg-slate-800 p-3 group-data-[theme=light]:bg-gray-100">
        <span className="mb-1.75 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Tabs measured</span>
        <strong className="text-base">{loading && !snapshot ? "…" : snapshot ? `${measuredTabs.length} / ${snapshot.eligibleTabCount}` : "—"}</strong>
      </div>
      <div className="rounded-[7px] bg-slate-800 p-3 group-data-[theme=light]:bg-gray-100">
        <span className="mb-1.75 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Open tabs</span>
        <strong className="text-base">{loading && !snapshot ? "…" : snapshot?.openTabCount ?? "—"}</strong>
      </div>
    </div>

    {error && <p className="mt-3 mb-0 text-xs leading-normal text-red-300 group-data-[theme=light]:text-red-700" role="alert" aria-live="assertive" aria-atomic="true">{error}</p>}
    {loading && tabResults.length > 0 && <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">Refreshing browser resources…</span>}
    {snapshot && skippedTabs > 0 && <p className="mt-3 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{skippedTabs} non-web tab{skippedTabs === 1 ? " was" : "s were"} skipped. Only regular HTTP or HTTPS pages can be checked.</p>}
    </section>

    <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
    <div className="mt-4.5 max-h-96 overflow-auto">
      <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
        <caption className="sr-only">Open web tabs and their JavaScript heap readings</caption>
        <thead><tr>
          <th scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">TAB</th>
          <th scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">SITE</th>
          <th scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">HEAP READING</th>
        </tr></thead>
        <tbody>
          {visibleTabs.map((tab) => <tr key={tab.id}>
            <td className="max-w-75 overflow-hidden text-ellipsis border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{tab.title}</td>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600"><div className="flex items-center gap-2.25"><WebsiteFavicon domain={tab.domain} pageUrl={tab.url} transparentBackground /><span>{tab.domain}</span></div></td>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{tab.status === "measured" ? formatBytes(tab.usedBytes) : <div className="whitespace-normal"><strong className="font-semibold text-slate-300 group-data-[theme=light]:text-gray-700">{TAB_STATUS_LABELS[tab.status]}</strong><span className="mt-0.5 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">{tab.statusMessage}</span></div>}</td>
          </tr>)}
        </tbody>
      </table>
      {loading && !tabResults.length && <div className="flex min-h-32.5 flex-col items-center justify-center gap-2.25 px-5 py-5 text-center text-xs text-slate-400 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">Checking open tabs for JavaScript heap readings…</div>}
      {!loading && !tabResults.length && <div className="flex min-h-32.5 flex-col items-center justify-center gap-2.25 px-5 py-5 text-center text-xs text-slate-400 group-data-[theme=light]:text-gray-600">{error ? "No tab results are available. See the message above." : "No regular web tabs are open to check."}</div>}
    </div>

    <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3 group-data-[theme=light]:border-gray-200">
      <span className="text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Showing {firstTab}–{lastTab} of {tabResults.length.toLocaleString()} web tabs</span>
      <div className="flex items-center gap-2">
        <label className="mr-1 flex items-center gap-1.5 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Rows
          <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
            <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option>
          </select>
        </label>
        <span className="mr-1 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Page {currentPage} of {pageCount}</span>
        <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Previous browser resources page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={14} />Previous</button>
        <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Next browser resources page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next<ChevronRight size={14} /></button>
      </div>
    </div>

    <p className="mt-3 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">
      Readings come from Chromium’s non-standard JavaScript heap API, not total tab or process memory. Pages can share heaps, so a reading may over- or under-estimate a site’s usage and may differ from the browser’s memory tooltip. Samples are not stored.
    </p>
    <p className="mt-2 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">
      API unavailable: page lacks performance.memory. Access blocked: browser denied access. Timed out or Check failed: reading did not complete.
    </p>
    </section>
  </>;
}
