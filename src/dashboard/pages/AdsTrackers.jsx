import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Database, ShieldAlert, Timer } from "lucide-react";
import { formatBytes, formatDuration, getRequestDomain } from "../dashboardUtils.js";
import { EmptyState, StatCard } from "../components/DashboardComponents.jsx";
import { estimateBlockedSavings } from "../utils/blockedRequestStats.js";

export default function AdsTrackers({ filteredRequests, blockedRequests, adBlockingEnabled }) {
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const matchingRequests = useMemo(
    () => [...blockedRequests].sort((a, b) => b.startedAt - a.startedAt),
    [blockedRequests]
  );
  const savings = useMemo(
    () => estimateBlockedSavings([...filteredRequests, ...blockedRequests]),
    [filteredRequests, blockedRequests]
  );
  const pageCount = Math.max(1, Math.ceil(matchingRequests.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleRequests = matchingRequests.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstRequest = matchingRequests.length ? (currentPage - 1) * pageSize + 1 : 0;
  const lastRequest = Math.min(currentPage * pageSize, matchingRequests.length);
  const estimatedTime = savings.durationMs
    ? savings.durationMs < 60000
      ? `${Math.round(savings.durationMs / 1000)} sec`
      : formatDuration(savings.durationMs / 1000)
    : "—";

  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, pageCount));
  }, [pageCount]);

  return <>
    <section className="mb-4.25 grid grid-cols-3 gap-3.25 max-[1050px]:grid-cols-2">
      <StatCard icon={ShieldAlert} label="Blocked requests observed" value={matchingRequests.length.toLocaleString()} note={`BrowseLedger filter rules ${adBlockingEnabled ? "enabled" : "paused"}`} />
      <StatCard icon={Database} label="Estimated bandwidth saved" value={savings.byteRequests ? formatBytes(savings.bytes) : "—"} note={`${savings.byteRequests.toLocaleString()} of ${matchingRequests.length.toLocaleString()} blocks estimated from observed response sizes`} />
      <StatCard icon={Timer} label="Estimated request time avoided" value={savings.durationRequests ? estimatedTime : "—"} note="Uses observed request durations; not page-load time" />
    </section>
    <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
      <div className="mb-3 rounded-md bg-slate-800 px-3 py-2.5 text-xs leading-relaxed text-slate-400 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-gray-600">
        BrowseLedger can block ad and tracker requests using the optional EasyList and EasyPrivacy rules in Settings. This table contains requests surfaced to the extension as <code className="text-slate-300 group-data-[theme=light]:text-gray-700">ERR_BLOCKED_BY_CLIENT</code>. That signal may also come from other browser protections or extensions and does not prove every request was an ad or tracker; Chromium does not expose Brave Shields' private totals. Savings are estimates based only on successful requests of the same resource type. Older records cannot be reconstructed.
      </div>
      <div className="max-h-96 overflow-auto">
        <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
          <thead><tr>{["REQUEST DOMAIN", "BLOCK SIGNAL", "RESOURCE", "TIME"].map((heading) => <th key={heading} className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-500 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-500">{heading}</th>)}</tr></thead>
          <tbody>{visibleRequests.map((item) =>
            <tr key={item.id || `${item.startedAt}-${item.url}`}><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{getRequestDomain(item.url)}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.error}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.resourceType || "other"}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{new Date(item.startedAt).toLocaleString()}</td></tr>
          )}</tbody>
        </table>
        {!matchingRequests.length && <EmptyState text="No requests marked ERR_BLOCKED_BY_CLIENT in this date range." />}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3 group-data-[theme=light]:border-gray-200">
        <span className="text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Showing {firstRequest}–{lastRequest} of {matchingRequests.length.toLocaleString()} requests</span>
        <div className="flex items-center gap-2">
          <label className="mr-1 flex items-center gap-1.5 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Rows
            <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
              <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option>
            </select>
          </label>
          <span className="mr-1 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Page {currentPage} of {pageCount}</span>
          <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Previous ads and trackers page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={14} />Previous</button>
          <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Next ads and trackers page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next<ChevronRight size={14} /></button>
        </div>
      </div>
    </section>
  </>;
}
