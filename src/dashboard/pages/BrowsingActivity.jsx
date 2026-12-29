import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { EmptyState, WebsiteFavicon } from "../components/DashboardComponents.jsx";
import { domainTitle, formatDuration } from "../dashboardUtils.js";

function formatActivityDuration(seconds) {
  if (seconds > 0 && seconds < 60) return `${seconds}s`;
  return formatDuration(seconds);
}

export default function BrowsingActivity({ activitySessions, rangeStart, rangeEnd }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const matchingActivity = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return activitySessions
      .filter((item) => !normalizedQuery || `${item.title || ""} ${item.domain || ""} ${item.url || ""}`.toLowerCase().includes(normalizedQuery))
      .sort((a, b) => {
        if (sort === "oldest") return a.startedAt - b.startedAt;
        if (sort === "longest") return (b.durationSeconds || 0) - (a.durationSeconds || 0) || b.startedAt - a.startedAt;
        return b.startedAt - a.startedAt;
      });
  }, [activitySessions, query, sort]);
  const pageCount = Math.max(1, Math.ceil(matchingActivity.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleActivity = matchingActivity.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstRecord = matchingActivity.length ? (currentPage - 1) * pageSize + 1 : 0;
  const lastRecord = Math.min(currentPage * pageSize, matchingActivity.length);

  useEffect(() => {
    setPage(1);
  }, [rangeStart, rangeEnd]);
  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, pageCount));
  }, [pageCount]);

  return <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
    <div className="flex items-start justify-between gap-2.5 max-[760px]:flex-col">
      <div><h2 className="m-0 text-base font-bold">Browsing activity</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Active-tab sessions merged from contiguous tracked intervals for the same tab and site</p></div>
      <span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600">{matchingActivity.length.toLocaleString()} sessions</span>
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
      <label className="flex w-72 items-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-2 text-slate-400 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">
        <Search size={16} aria-hidden="true" />
        <input className="w-full border-0 bg-transparent text-[13px] text-slate-100 outline-none placeholder:text-slate-400 group-data-[theme=light]:text-gray-800 group-data-[theme=light]:placeholder:text-gray-500" aria-label="Search browsing activity" placeholder="Search pages or sites…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Sort
          <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
            <option value="recent">Most recent</option><option value="oldest">Oldest</option><option value="longest">Longest</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Rows
          <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
            <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option>
          </select>
        </label>
      </div>
    </div>
    <div className="mt-3.5 max-h-96 overflow-auto">
      <table className="w-full min-w-190 table-fixed border-collapse text-left [&_tbody_tr:last-child_td]:border-b-0">
        <caption className="sr-only">Browsing activity sessions with page, site, start time, interval count and duration</caption>
        <thead><tr>{[["PAGE", "w-[32%]"], ["SITE", "w-[24%]"], ["STARTED", "w-[20%]"], ["INTERVALS", "w-[12%]"], ["DURATION", "w-[12%]"]].map(([heading, width]) => <th key={heading} scope="col" className={`${width} sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600`}>{heading}</th>)}</tr></thead>
        <tbody>{visibleActivity.map((item, index) =>
          <tr key={item.id || `${item.startedAt}-${item.domain}-${index}`}>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700"><div className="truncate font-medium" title={item.title || domainTitle(item.domain)}>{item.title || domainTitle(item.domain)}</div></td>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600"><div className="flex min-w-0 items-center gap-2"><WebsiteFavicon domain={item.domain} pageUrl={item.url} /><span className="truncate" title={item.domain}>{domainTitle(item.domain)}</span></div></td>
            <td className="whitespace-nowrap border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{new Date(item.startedAt).toLocaleString()}</td>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.intervalCount.toLocaleString()}</td>
            <td className="whitespace-nowrap border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{formatActivityDuration(item.durationSeconds || 0)}</td>
          </tr>
        )}</tbody>
      </table>
      {!matchingActivity.length && <EmptyState text={activitySessions.length ? "No activity matches your search." : "No browsing activity recorded for this range."} />}
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3 group-data-[theme=light]:border-gray-200">
      <span className="text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Showing {firstRecord}–{lastRecord} of {matchingActivity.length.toLocaleString()} sessions</span>
      <div className="flex items-center gap-2">
        <span className="mr-1 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Page {currentPage} of {pageCount}</span>
        <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Previous activity page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={14} />Previous</button>
        <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Next activity page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next<ChevronRight size={14} /></button>
      </div>
    </div>
  </section>;
}
