import React from "react";
import { EmptyState } from "../components/DashboardComponents.jsx";
import { domainTitle, formatDuration } from "../dashboardUtils.js";

export default function BrowsingActivity({ filteredActivity }) {
  return <section className="mb-[15px] rounded-[10px] border border-[#243249] bg-[#121e30] px-[17px] pt-[17px] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white">
    <div className="flex items-start justify-between gap-[10px]"><div><h2 className="m-0 text-base font-bold">Browsing timeline</h2><p className="mt-[5px] mb-0 text-[13px] text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">Chronological active-tab activity</p></div><span className="flex items-center gap-[6px] whitespace-nowrap rounded-[5px] bg-[#1a2a41] px-2 py-[6px] text-[11px] text-[#9eb0cb] group-data-[theme=light]:bg-[#f3f4f6] group-data-[theme=light]:text-[#596579]">{filteredActivity.length} visits</span></div>
    <div className="mt-[14px] overflow-x-auto">
      <table className="w-full border-collapse text-left [white-space:nowrap] [&_tbody_tr:last-child_td]:border-b-0"><thead><tr>{["PAGE", "DOMAIN", "TIME", "DURATION"].map((heading) => <th key={heading} className="border-b border-[#27354a] px-[9px] py-[11px] text-xs font-bold tracking-[0.6px] text-[#71829c] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:text-[#6b7280]">{heading}</th>)}</tr></thead>
        <tbody>{[...filteredActivity].sort((a, b) => b.startedAt - a.startedAt).map((item) =>
          <tr key={item.id || `${item.startedAt}-${item.domain}`}><td className="border-b border-[#202d40] px-[9px] py-[11px] text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]">{item.title || domainTitle(item.domain)}</td><td className="border-b border-[#202d40] px-[9px] py-[11px] text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]">{item.domain}</td><td className="border-b border-[#202d40] px-[9px] py-[11px] text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]">{new Date(item.startedAt).toLocaleString()}</td><td className="border-b border-[#202d40] px-[9px] py-[11px] text-[13px] tabular-nums text-[#cbd7e8] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#374151]">{formatDuration(item.durationSeconds || 0)}</td></tr>
        )}</tbody>
      </table>
      {!filteredActivity.length && <EmptyState text="No browsing activity recorded for this range." />}
    </div>
  </section>;
}
