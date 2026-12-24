import React from "react";
import { EmptyState } from "../components/DashboardComponents.jsx";
import { domainTitle, formatDuration } from "../dashboardUtils.js";

export default function BrowsingActivity({ filteredActivity }) {
  return <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 px-4.25 pt-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
    <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Browsing timeline</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-500 group-data-[theme=light]:text-gray-500">Chronological active-tab activity</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-slate-600">{filteredActivity.length} visits</span></div>
    <div className="mt-3.5 overflow-x-auto">
      <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0"><thead><tr>{["PAGE", "DOMAIN", "TIME", "DURATION"].map((heading) => <th key={heading} className="border-b border-slate-700 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-500 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:text-gray-500">{heading}</th>)}</tr></thead>
        <tbody>{[...filteredActivity].sort((a, b) => b.startedAt - a.startedAt).map((item) =>
          <tr key={item.id || `${item.startedAt}-${item.domain}`}><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.title || domainTitle(item.domain)}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.domain}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{new Date(item.startedAt).toLocaleString()}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{formatDuration(item.durationSeconds || 0)}</td></tr>
        )}</tbody>
      </table>
      {!filteredActivity.length && <EmptyState text="No browsing activity recorded for this range." />}
    </div>
  </section>;
}
