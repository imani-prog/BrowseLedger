import React, { useCallback, useEffect, useState } from "react";
import { Cpu, RefreshCw } from "lucide-react";
import { WebsiteFavicon } from "../components/DashboardComponents.jsx";
import { formatBytes } from "../dashboardUtils.js";

function readPageHeap() {
  const usedBytes = performance.memory?.usedJSHeapSize;
  return Number.isFinite(usedBytes) ? usedBytes : null;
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

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (typeof chrome === "undefined" || !chrome.tabs?.query || !chrome.scripting?.executeScript) {
        throw new Error("Live measurements are available only in the installed extension.");
      }

      const tabs = await chrome.tabs.query({});
      const webTabs = tabs.flatMap((tab) => {
        const url = getWebTabUrl(tab);
        return url ? [{ tab, url }] : [];
      });
      const results = await Promise.allSettled(webTabs.map(async ({ tab, url }) => {
        const [injection] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          world: "MAIN",
          func: readPageHeap
        });
        const usedBytes = injection?.result;
        if (!Number.isFinite(usedBytes)) return null;
        return {
          id: tab.id,
          title: tab.title || url.hostname,
          domain: url.hostname,
          url: tab.url,
          usedBytes
        };
      }));
      const measuredTabs = results.flatMap((result) =>
        result.status === "fulfilled" && result.value ? [result.value] : []
      ).sort((a, b) => b.usedBytes - a.usedBytes);
      setSnapshot({
        openTabCount: tabs.length,
        eligibleTabCount: webTabs.length,
        measuredTabs
      });
      if (webTabs.length && !measuredTabs.length) {
        setError("No open web tabs exposed a JavaScript heap reading. Check site access, or try again after pages finish loading.");
      }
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

  const largestHeapBytes = snapshot?.measuredTabs[0]?.usedBytes || 0;
  const unmeasuredWebTabs = snapshot ? snapshot.eligibleTabCount - snapshot.measuredTabs.length : 0;

  return <section className="mb-3.75 rounded-[10px] border border-[#243249] bg-[#121e30] px-4.25 pt-4.25 pb-3.5 group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white">
    <div className="flex items-start justify-between gap-2.5">
      <div>
        <h2 className="m-0 text-base font-bold">Browser resources</h2>
        <p className="mt-1.25 mb-0 text-[13px] text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">Best-effort live measurements</p>
      </div>
      <div className="flex items-center gap-2">
        <button
          className="inline-flex cursor-pointer items-center justify-center rounded-[5px] border border-[#2b3a50] bg-[#172438] p-1.5 text-[#d2dced] disabled:cursor-default group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#374151]"
          type="button"
          onClick={refresh}
          disabled={loading}
          aria-label="Refresh browser resource measurements"
          title="Refresh measurements"
        >
          <RefreshCw size={14} />
        </button>
        <span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-[#1a2a41] px-2 py-1.5 text-[11px] text-[#9eb0cb] group-data-[theme=light]:bg-[#f3f4f6] group-data-[theme=light]:text-[#596579]">
          <Cpu size={14} /> Live sample
        </span>
      </div>
    </div>
    <div className="mt-4.5 grid grid-cols-3 gap-3 max-[760px]:grid-cols-2">
      <div className="rounded-[7px] bg-[#17263b] p-3 group-data-[theme=light]:bg-[#f3f5f8]">
        <span className="mb-1.75 block text-xs text-[#8192aa] group-data-[theme=light]:text-[#6b7280]">Largest JS heap reading</span>
        <strong className="text-base">{loading && !snapshot ? "…" : snapshot?.measuredTabs.length ? formatBytes(largestHeapBytes) : "—"}</strong>
      </div>
      <div className="rounded-[7px] bg-[#17263b] p-3 group-data-[theme=light]:bg-[#f3f5f8]">
        <span className="mb-1.75 block text-xs text-[#8192aa] group-data-[theme=light]:text-[#6b7280]">Tabs measured</span>
        <strong className="text-base">{loading && !snapshot ? "…" : snapshot ? `${snapshot.measuredTabs.length} / ${snapshot.eligibleTabCount}` : "—"}</strong>
      </div>
      <div className="rounded-[7px] bg-[#17263b] p-3 group-data-[theme=light]:bg-[#f3f5f8]">
        <span className="mb-1.75 block text-xs text-[#8192aa] group-data-[theme=light]:text-[#6b7280]">Open tabs</span>
        <strong className="text-base">{loading && !snapshot ? "…" : snapshot?.openTabCount ?? "—"}</strong>
      </div>
    </div>

    {error && <p className="mt-3 mb-0 text-xs leading-normal text-[#ffb4b4] group-data-[theme=light]:text-[#b42318]" role="status">{error}</p>}
    {!error && unmeasuredWebTabs > 0 && <p className="mt-3 mb-0 text-xs leading-normal text-[#71829b] group-data-[theme=light]:text-[#6b7280]">{unmeasuredWebTabs} web tab{unmeasuredWebTabs === 1 ? "" : "s"} could not be measured. Restricted pages and pages without the Chromium heap API are skipped.</p>}

    <div className="mt-4.5 overflow-x-auto">
      <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
        <thead><tr>
          <th className="border-b border-[#27354a] px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-[#71829c] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:text-[#6b7280]">TAB</th>
          <th className="border-b border-[#27354a] px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-[#71829c] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:text-[#6b7280]">WEBSITE</th>
          <th className="border-b border-[#27354a] px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-[#71829c] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:text-[#6b7280]">JS HEAP ESTIMATE</th>
        </tr></thead>
        <tbody>
          {snapshot?.measuredTabs.map((tab) => <tr key={tab.id}>
            <td className="max-w-75 overflow-hidden text-ellipsis border-b border-[#202d40] px-2.25 py-2.75 text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]">{tab.title}</td>
            <td className="border-b border-[#202d40] px-2.25 py-2.75 text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]"><div className="flex items-center gap-2.25"><WebsiteFavicon domain={tab.domain} pageUrl={tab.url} transparentBackground /><span>{tab.domain}</span></div></td>
            <td className="border-b border-[#202d40] px-2.25 py-2.75 text-[13px] tabular-nums text-[#cbd7e8] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#374151]">{formatBytes(tab.usedBytes)}</td>
          </tr>)}
        </tbody>
      </table>
      {!loading && !snapshot?.measuredTabs.length && !error && <div className="flex min-h-32.5 flex-col items-center justify-center gap-2.25 px-5 py-5 text-center text-xs text-[#73849e] group-data-[theme=light]:text-[#6b7280]">No measurable web tabs are open.</div>}
    </div>

    <p className="mt-3 mb-0 text-xs leading-normal text-[#71829b] group-data-[theme=light]:text-[#6b7280]">
      Readings come from Chromium’s non-standard JavaScript heap API, not total tab or process memory. Pages can share heaps, so a reading may over- or under-estimate a site’s usage and may differ from the browser’s memory tooltip. Samples are not stored.
    </p>
  </section>;
}
