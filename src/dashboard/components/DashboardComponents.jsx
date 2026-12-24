import React, { useState } from "react";
import {
  ChevronDown, Database, Download, Eye, Search
} from "lucide-react";
import { domainTitle, formatBytes, formatDuration, getLargestType } from "../dashboardUtils.js";

export function StatCard({ icon: Icon, label, value, note }) {
  return <div className="min-h-27.75 rounded-[10px] border border-[#243249] bg-[#121e30] p-[15px_16px] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white">
    <div className="flex items-center justify-between text-[13px] text-[#94a3b8] group-data-[theme=light]:text-[#6b7280]"><span>{label}</span><span className="grid size-7.25 place-items-center rounded-lg bg-[#1e304b] text-[#8ba5ff] group-data-[theme=light]:bg-[#eff4ff] group-data-[theme=light]:text-[#4667b2]"><Icon size={18} /></span></div>
    <div className="mt-1.75 mb-0.75 text-[23px] font-[730] tracking-[-0.7px]">{value}</div>
    <div className="text-[11px] text-[#71829c] group-data-[theme=light]:text-[#6b7280]">{note}</div>
  </div>;
}

export function EmptyState({ text }) {
  return <div className="flex min-h-32.5 flex-col items-center justify-center gap-2.25 px-5 py-5 text-center text-xs text-[#73849e] group-data-[theme=light]:text-[#6b7280]"><Eye size={22} /><span>{text}</span></div>;
}

export function WebsiteFavicon({ domain, pageUrl, transparentBackground = false }) {
  const [failedUrl, setFailedUrl] = useState("");
  const faviconUrl = getFaviconUrl(pageUrl);
  const containerBackground = transparentBackground ? "" : "bg-[#263a58] group-data-[theme=light]:bg-[#eaf0fb]";
  const imageBackground = transparentBackground ? "" : "bg-[#263a58] group-data-[theme=light]:bg-[#eaf0fb]";
  return <span className={`relative grid size-5.75 shrink-0 place-items-center overflow-hidden rounded-md text-[11px] font-bold text-[#9fb4ff] group-data-[theme=light]:text-[#36558f] ${containerBackground}`}>
    <span aria-hidden="true">{domain?.[0]?.toUpperCase() || "?"}</span>
    {faviconUrl && failedUrl !== faviconUrl && <img className={`absolute inset-0 size-full p-0.5 object-contain ${imageBackground}`} src={faviconUrl} alt="" onError={() => setFailedUrl(faviconUrl)} />}
  </span>;
}

function getFaviconUrl(pageUrl) {
  if (!pageUrl || typeof chrome === "undefined" || !chrome.runtime?.getURL) return "";
  const url = new URL(chrome.runtime.getURL("/_favicon/"));
  url.searchParams.set("pageUrl", pageUrl);
  url.searchParams.set("size", "32");
  return url.toString();
}

export function WebsitesPanel({ visibleDomains, query, setQuery, sort, setSort, loading, exportCsv }) {
  return <section className="mb-3.75 rounded-[10px] border border-[#243249] bg-[#121e30] px-4.25 pt-4.25 group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white" id="websites">
    <div className="flex items-center justify-between gap-2.5">
      <div><h2 className="m-0 text-base font-bold">Websites</h2><p className="mt-1.25 mb-0 text-[13px] text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">Domains with tracked activity in this date range</p></div>
      <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#2a3a51] bg-[#172438] px-2.5 py-1.75 text-[13px] font-[650] text-[#c4d0e2] hover:bg-[#20314a] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#374151] group-data-[theme=light]:hover:bg-[#f3f4f6]" onClick={exportCsv}><Download size={15} /> Export CSV</button>
    </div>
    <div className="mt-4.25 mb-2.75 flex items-center justify-between">
      <div className="flex w-61.25 items-center gap-2 rounded-md border border-[#29384e] bg-[#0e1929] px-2.5 py-2 text-[#8293ac] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#6b7280]"><Search size={16} /><input className="w-full border-0 bg-transparent text-[13px] text-[#e6edf8] outline-none placeholder:text-[#697b95] group-data-[theme=light]:text-[#1f2937] group-data-[theme=light]:placeholder:text-[#9ca3af]" placeholder="Search websites…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      <label className="flex items-center gap-1.5 text-xs text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">Sort by <select className="appearance-none rounded-[5px] border border-[#2b3a50] bg-[#172438] py-1.5 pr-5.75 pl-2 text-xs text-[#d2dced] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#1f2937]" value={sort} onChange={(event) => setSort(event.target.value)}><option value="time">Time spent</option><option value="visits">Visits</option></select><ChevronDown className="-ml-5.5 pointer-events-none" size={14} /></label>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0"><thead><tr><th className="border-b border-[#27354a] px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-[#71829c] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:text-[#6b7280]">WEBSITE</th><th className="border-b border-[#27354a] px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-[#71829c] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:text-[#6b7280]">TIME SPENT</th><th className="border-b border-[#27354a] px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-[#71829c] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:text-[#6b7280]">VISITS</th><th className="border-b border-[#27354a] px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-[#71829c] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:text-[#6b7280]">LAST ACTIVE</th></tr></thead>
        <tbody>{visibleDomains.map((item) => <tr key={item.domain}>
          <td className="border-b border-[#202d40] px-2.25 py-2.75 text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]"><div className="flex items-center gap-2.25"><WebsiteFavicon domain={item.domain} pageUrl={item.url} /><strong className="font-semibold text-[#dce5f2] group-data-[theme=light]:text-[#1f2937]">{domainTitle(item.domain)}</strong></div></td>
          <td className="border-b border-[#202d40] px-2.25 py-2.75 text-[13px] tabular-nums text-[#cbd7e8] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#374151]">{formatDuration(item.seconds)}</td><td className="border-b border-[#202d40] px-2.25 py-2.75 text-[13px] tabular-nums text-[#cbd7e8] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#374151]">{item.visits}</td><td className="border-b border-[#202d40] px-2.25 py-2.75 text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]">{item.lastVisit ? new Date(item.lastVisit).toLocaleString() : "—"}</td>
        </tr>)}</tbody>
      </table>
      {!visibleDomains.length && <EmptyState text={loading ? "Loading activity…" : "No websites match this range or search."} />}
    </div>
  </section>;
}

export function NetworkPanel({ filteredRequests, requestBytes }) {
  return <section className="mb-3.75 rounded-[10px] border border-[#243249] bg-[#121e30] p-4.25 group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white" id="network">
    <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Network activity</h2><p className="mt-1.25 mb-0 text-[13px] text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">Requests observed by the extension</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-[#1a2a41] px-2 py-1.5 text-[11px] text-[#9eb0cb] group-data-[theme=light]:bg-[#f3f4f6] group-data-[theme=light]:text-[#596579]"><Database size={14} /> {filteredRequests.length} requests</span></div>
    <div className="mt-4.5 grid grid-cols-3 gap-3 max-[760px]:grid-cols-2">
      <div className="rounded-[7px] bg-[#17263b] p-3 group-data-[theme=light]:bg-[#f3f5f8]"><span className="mb-1.75 block text-xs text-[#8192aa] group-data-[theme=light]:text-[#6b7280]">Known response bytes</span><strong className="text-base">{formatBytes(requestBytes)}</strong></div>
      <div className="rounded-[7px] bg-[#17263b] p-3 group-data-[theme=light]:bg-[#f3f5f8]"><span className="mb-1.75 block text-xs text-[#8192aa] group-data-[theme=light]:text-[#6b7280]">Observed requests</span><strong className="text-base">{filteredRequests.length.toLocaleString()}</strong></div>
      <div className="rounded-[7px] bg-[#17263b] p-3 group-data-[theme=light]:bg-[#f3f5f8]"><span className="mb-1.75 block text-xs text-[#8192aa] group-data-[theme=light]:text-[#6b7280]">Largest recorded resource type</span><strong className="text-base">{getLargestType(filteredRequests)}</strong></div>
    </div>
    <p className="mt-3 mb-0 text-xs leading-normal text-[#71829b] group-data-[theme=light]:text-[#6b7280]">Network figures are estimates. Content-Length is often absent, compressed or cached transfers may not be represented, and request records do not equal total device data usage.</p>
  </section>;
}

