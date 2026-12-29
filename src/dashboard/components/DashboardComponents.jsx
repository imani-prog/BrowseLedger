import React, { useEffect, useState } from "react";
import {
  ChevronDown, ChevronLeft, ChevronRight, Database, Download, Eye, Search
} from "lucide-react";
import { domainTitle, formatBytes, formatDuration } from "../dashboardUtils.js";

export function StatCard({ icon: Icon, label, value, note }) {
  return <div className="min-h-27.75 rounded-[10px] border border-slate-700 bg-slate-900 p-[15px_16px] group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
    <div className="flex items-center justify-between text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600"><span>{label}</span><span className="grid size-7.25 place-items-center  text-indigo-300 group-data-[theme=light]:text-blue-700"><Icon size={28} /></span></div>
    <div className="mt-1.75 mb-0.75 text-[23px] font-[730] tracking-[-0.7px]">{value}</div>
    <div className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">{note}</div>
  </div>;
}

export function EmptyState({ text, live = false }) {
  return <div className="flex min-h-32.5 flex-col items-center justify-center gap-2.25 px-5 py-5 text-center text-xs text-slate-400 group-data-[theme=light]:text-gray-600" role={live ? "status" : undefined} aria-live={live ? "polite" : undefined} aria-atomic={live ? "true" : undefined}><Eye size={22} aria-hidden="true" /><span>{text}</span></div>;
}

export function ChartDataTable({ caption, columns, rows }) {
  if (!rows?.length) return null;
  return <div className="sr-only">
    <table>
      <caption>{caption}</caption>
      <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

export function WebsiteFavicon({ domain, pageUrl, transparentBackground = false }) {
  const [failedUrl, setFailedUrl] = useState("");
  const faviconUrl = getFaviconUrl(pageUrl);
  const containerBackground = transparentBackground ? "" : "bg-slate-700 group-data-[theme=light]:bg-indigo-50";
  const imageBackground = transparentBackground ? "" : "bg-slate-700 group-data-[theme=light]:bg-indigo-50";
  return <span className={`relative grid size-5.75 shrink-0 place-items-center overflow-hidden rounded-md text-[11px] font-bold text-indigo-300 group-data-[theme=light]:text-blue-800 ${containerBackground}`}>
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

function formatAverageDuration(seconds) {
  if (seconds > 0 && seconds < 60) return `${Math.round(seconds)}s`;
  return formatDuration(seconds);
}

export function WebsitesPanel({ visibleDomains, query, setQuery, sort, setSort, loading, exportCsv }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const pageCount = Math.max(1, Math.ceil(visibleDomains.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageDomains = visibleDomains.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstWebsite = visibleDomains.length ? (currentPage - 1) * pageSize + 1 : 0;
  const lastWebsite = Math.min(currentPage * pageSize, visibleDomains.length);

  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, pageCount));
  }, [pageCount]);

  return <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 px-4.25 pt-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white" id="websites">
    <div className="flex items-center justify-between gap-2.5">
      <div><h2 className="m-0 text-base font-bold">Sites</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Sites group subdomains together (for example, mail.google.com and docs.google.com count as one site, google.com). Sessions merge contiguous saved intervals for the same tab and site.</p></div>
      <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-2.5 py-1.75 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={exportCsv}><Download size={15} /> Export CSV</button>
    </div>
    <div className="mt-4.25 mb-2.75 flex items-center justify-between">
      <div className="flex w-61.25 items-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-2 text-slate-400 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600"><Search size={16} aria-hidden="true" /><input className="w-full border-0 bg-transparent text-[13px] text-slate-100 outline-none placeholder:text-slate-400 group-data-[theme=light]:text-gray-800 group-data-[theme=light]:placeholder:text-gray-500" aria-label="Search sites" placeholder="Search sites…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></div>
      <label className="flex items-center gap-1.5 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Sort by <select className="appearance-none rounded-[5px] border border-slate-700 bg-slate-800 py-1.5 pr-5.75 pl-2 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="time">Time spent</option><option value="sessions">Sessions</option><option value="intervals">Tracked intervals</option></select><ChevronDown className="-ml-5.5 pointer-events-none" size={14} /></label>
    </div>
    <div className="max-h-96 overflow-auto">
      <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
        <caption className="sr-only">Sites with tracked time, sessions, tracked intervals and last activity</caption>
        <thead><tr><th scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">SITE</th><th scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">TIME SPENT</th><th scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">SESSIONS</th><th scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">TRACKED INTERVALS</th><th scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">LAST ACTIVE</th></tr></thead>
        <tbody>{pageDomains.map((item) => <tr key={item.domain}>
          <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600"><div className="flex items-center gap-2.25"><WebsiteFavicon domain={item.domain} pageUrl={item.url} /><strong className="font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">{domainTitle(item.domain)}</strong></div></td>
          <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{formatDuration(item.seconds)}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{item.sessions}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{item.intervals}</td><td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.lastTrackedAt ? new Date(item.lastTrackedAt).toLocaleString() : "—"}</td>
        </tr>)}</tbody>
      </table>
      {!visibleDomains.length && <EmptyState text={loading ? "Loading activity…" : "No sites match this range or search."} live={loading} />}
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3 group-data-[theme=light]:border-gray-200">
      <span className="text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Showing {firstWebsite}–{lastWebsite} of {visibleDomains.length.toLocaleString()} sites</span>
      <div className="flex items-center gap-2">
        <label className="mr-1 flex items-center gap-1.5 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Rows
          <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" aria-label="Rows per page for sites" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
            <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option>
          </select>
        </label>
        <span className="mr-1 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Page {currentPage} of {pageCount}</span>
        <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Previous sites page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={14} />Previous</button>
        <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Next sites page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next<ChevronRight size={14} /></button>
      </div>
    </div>
  </section>;
}

export function TopWebsitesPanel({ domains, exportCsv }) {
  const topSites = [...domains]
    .sort((a, b) => b.seconds - a.seconds || b.sessions - a.sessions)
    .slice(0, 10);
  const totalSeconds = domains.reduce((total, site) => total + site.seconds, 0);

  return <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 px-4.25 pt-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white" id="websites">
    <div className="flex items-center justify-between gap-2.5">
      <div><h2 className="m-0 text-base font-bold">Top sites</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Sites group subdomains together (for example, mail.google.com and docs.google.com count as one site, google.com) using the most estimated active-tab time. Sessions merge contiguous tracked intervals for the same tab and site.</p></div>
      <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-2.5 py-1.75 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={exportCsv}><Download size={15} /> Export CSV</button>
    </div>
    {topSites.length ? <div className="mt-3.5 max-h-96 overflow-auto">
      <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
        <caption className="sr-only">Top sites ranked by estimated active-tab time</caption>
        <thead><tr>{["SITE", "ACTIVE TIME", "SESSIONS", "AVG. SESSION LENGTH", "TIME SHARE"].map((heading) => <th key={heading} scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">{heading}</th>)}</tr></thead>
        <tbody>{topSites.map((site) => <tr key={site.domain}>
          <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600"><div className="flex items-center gap-2.25"><WebsiteFavicon domain={site.domain} pageUrl={site.url} /><strong className="font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">{domainTitle(site.domain)}</strong></div></td>
          <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{formatDuration(site.seconds)}</td>
          <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{site.sessions.toLocaleString()}</td>
          <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{formatAverageDuration(site.sessions ? site.seconds / site.sessions : 0)}</td>
          <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{totalSeconds ? `${((site.seconds / totalSeconds) * 100).toFixed(1)}%` : "—"}</td>
        </tr>)}</tbody>
      </table>
    </div> : <EmptyState text="No sites recorded for this date range." />}
    <div className="mt-3 border-t border-slate-800 pt-3 group-data-[theme=light]:border-gray-200">
      <span className="text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Showing {topSites.length} of {domains.length.toLocaleString()} sites</span>
    </div>
  </section>
}

export function NetworkPanel({ requestSummary }) {
  const requestCount = requestSummary?.totalRequests || 0;
  return <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white" id="network">
    <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Network activity</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Requests observed by the extension</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><Database size={14} /> {requestCount.toLocaleString()} requests</span></div>
    <div className="mt-4.5 grid grid-cols-3 gap-3 max-[760px]:grid-cols-2">
      <div className="rounded-[7px] bg-slate-800 p-3 group-data-[theme=light]:bg-gray-100"><span className="mb-1.75 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Known response bytes</span><strong className="text-base">{formatBytes(requestSummary?.totalBytes || 0)}</strong></div>
      <div className="rounded-[7px] bg-slate-800 p-3 group-data-[theme=light]:bg-gray-100"><span className="mb-1.75 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Observed requests</span><strong className="text-base">{requestCount.toLocaleString()}</strong></div>
      <div className="rounded-[7px] bg-slate-800 p-3 group-data-[theme=light]:bg-gray-100"><span className="mb-1.75 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Largest recorded resource type</span><strong className="text-base">{requestSummary?.largestResourceType || "—"}</strong></div>
    </div>
    <p className="mt-3 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">Request and page sites group subdomains together as one site. Network figures are estimates. Content-Length is often absent, compressed or cached transfers may not be represented, and request records do not equal total device data usage.</p>
  </section>
}

