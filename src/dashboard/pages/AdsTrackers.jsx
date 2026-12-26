import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Database, ShieldAlert, ShieldCheck } from "lucide-react";
import { getRequestDomain } from "../dashboardUtils.js";
import { EmptyState, StatCard } from "../components/DashboardComponents.jsx";

export default function AdsTrackers({ classifiedRequests }) {
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const matchingRequests = useMemo(() => classifiedRequests
    .filter((item) => item.classification !== "Normal")
    .sort((a, b) => b.startedAt - a.startedAt), [classifiedRequests]);
  const pageCount = Math.max(1, Math.ceil(matchingRequests.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleRequests = matchingRequests.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstRequest = matchingRequests.length ? (currentPage - 1) * pageSize + 1 : 0;
  const lastRequest = Math.min(currentPage * pageSize, matchingRequests.length);

  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, pageCount));
  }, [pageCount]);

  return <>
    <section className="mb-4.25 grid grid-cols-3 gap-3.25 max-[1050px]:grid-cols-2">
      <StatCard icon={ShieldAlert} label="Advertising requests" value={classifiedRequests.filter((item) => item.classification === "Advertising").length.toLocaleString()} note="Detected by domain patterns" />
      <StatCard icon={ShieldCheck} label="Tracker requests" value={classifiedRequests.filter((item) => item.classification === "Tracking").length.toLocaleString()} note="Not confirmed impressions" />
      <StatCard icon={Database} label="Total classified" value={classifiedRequests.filter((item) => item.classification !== "Normal").length.toLocaleString()} note="Heuristic local detection" />
    </section>
    <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
      <div className="max-h-96 overflow-auto">
        <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
          <thead><tr>{["REQUEST DOMAIN", "CLASSIFICATION", "RESOURCE", "TIME"].map((heading) => <th key={heading} className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-500 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-500">{heading}</th>)}</tr></thead>
          <tbody>{visibleRequests.map((item) =>
            <tr key={item.id || `${item.startedAt}-${item.url}`}><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{getRequestDomain(item.url)}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.classification}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.resourceType || "other"}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{new Date(item.startedAt).toLocaleString()}</td></tr>
          )}</tbody>
        </table>
        {!matchingRequests.length && <EmptyState text="No advertising or tracking requests detected in this range." />}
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
      <p className="mt-3 mb-0 text-xs leading-normal text-slate-500 group-data-[theme=light]:text-gray-500">These are heuristic request detections, not confirmed ad impressions or proof of successful tracking.</p>
    </section>
  </>;
}
