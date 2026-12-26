import React, { useEffect, useMemo, useState } from "react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import {
  ChevronLeft, ChevronRight, Database, Globe2, Search, ShieldAlert, Wifi
} from "lucide-react";
import { EmptyState, StatCard, WebsiteFavicon } from "../components/DashboardComponents.jsx";
import { formatBytes, getRequestDomain } from "../dashboardUtils.js";

function getRequestPath(url) {
  try {
    return new URL(url).pathname || "/";
  } catch {
    return "Unknown path";
  }
}

function getResponseStatusClass(status) {
  if (status >= 500) return "bg-rose-950 text-rose-300 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700";
  if (status >= 400) return "bg-amber-950 text-amber-300 group-data-[theme=light]:bg-amber-50 group-data-[theme=light]:text-amber-700";
  if (status >= 200) return "bg-emerald-950 text-emerald-300 group-data-[theme=light]:bg-emerald-50 group-data-[theme=light]:text-emerald-700";
  return "bg-slate-800 text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600";
}

export default function NetworkUsage({ filteredRequests, requestBytes, theme }) {
  const [requestQuery, setRequestQuery] = useState("");
  const [requestSort, setRequestSort] = useState("recent");
  const [requestPageSize, setRequestPageSize] = useState(10);
  const [requestPage, setRequestPage] = useState(1);
  const chartColors = theme === "dark"
    ? { grid: "var(--color-slate-800)", axis: "var(--color-slate-400)", tooltipBackground: "var(--color-slate-800)", tooltipBorder: "var(--color-slate-700)", tooltipText: "var(--color-slate-100)" }
    : { grid: "var(--color-gray-200)", axis: "var(--color-gray-500)", tooltipBackground: "var(--color-white)", tooltipBorder: "var(--color-gray-300)", tooltipText: "var(--color-gray-800)" };

  const knownSizeRequests = filteredRequests.filter((request) => request.bytes > 0).length;
  const sizeCoverage = filteredRequests.length ? (knownSizeRequests / filteredRequests.length) * 100 : 0;
  const clientErrors = filteredRequests.filter((request) => request.statusCode >= 400 && request.statusCode < 500).length;
  const serverErrors = filteredRequests.filter((request) => request.statusCode >= 500 && request.statusCode < 600).length;
  const errorResponses = clientErrors + serverErrors;

  const dailyTraffic = useMemo(() => {
    const totals = new Map();
    filteredRequests.forEach((request) => {
      const date = new Date(request.startedAt);
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      const item = totals.get(key) || {
        date: date.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        bytes: 0
      };
      item.bytes += request.bytes || 0;
      totals.set(key, item);
    });
    return [...totals.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, item]) => item);
  }, [filteredRequests]);

  const websiteTraffic = useMemo(() => {
    const totals = new Map();
    filteredRequests.forEach((request) => {
      const domain = getRequestDomain(request.url);
      const item = totals.get(domain) || {
        domain,
        url: request.url,
        bytes: 0,
        requests: 0,
        knownSizeRequests: 0
      };
      item.bytes += request.bytes || 0;
      item.requests += 1;
      if (request.bytes > 0) item.knownSizeRequests += 1;
      totals.set(domain, item);
    });
    return [...totals.values()].sort((a, b) => b.bytes - a.bytes || b.requests - a.requests);
  }, [filteredRequests]);

  const resourceTypes = useMemo(() => {
    const totals = new Map();
    filteredRequests.forEach((request) => {
      const resourceType = request.resourceType || "other";
      const item = totals.get(resourceType) || { resourceType, bytes: 0, requests: 0 };
      item.bytes += request.bytes || 0;
      item.requests += 1;
      totals.set(resourceType, item);
    });
    return [...totals.values()].sort((a, b) => b.bytes - a.bytes || b.requests - a.requests);
  }, [filteredRequests]);

  const matchingRequests = useMemo(() => {
    const normalizedQuery = requestQuery.trim().toLowerCase();
    return filteredRequests
      .filter((request) => !normalizedQuery || `${request.url || ""} ${request.resourceType || ""} ${request.statusCode || ""}`.toLowerCase().includes(normalizedQuery))
      .sort((a, b) => {
        if (requestSort === "largest") return (b.bytes || 0) - (a.bytes || 0) || b.startedAt - a.startedAt;
        if (requestSort === "errors") return Number(b.statusCode >= 400) - Number(a.statusCode >= 400) || b.startedAt - a.startedAt;
        return b.startedAt - a.startedAt;
      });
  }, [filteredRequests, requestQuery, requestSort]);
  const pageCount = Math.max(1, Math.ceil(matchingRequests.length / requestPageSize));
  const currentPage = Math.min(requestPage, pageCount);
  const visibleRequests = matchingRequests.slice((currentPage - 1) * requestPageSize, currentPage * requestPageSize);
  const firstRequest = matchingRequests.length ? (currentPage - 1) * requestPageSize + 1 : 0;
  const lastRequest = Math.min(currentPage * requestPageSize, matchingRequests.length);

  useEffect(() => {
    setRequestPage((page) => Math.min(page, pageCount));
  }, [pageCount]);

  return <>
    <section className="mb-4.25 grid grid-cols-4 gap-3.25 max-[1050px]:grid-cols-2">
      <StatCard icon={Database} label="Estimated response data" value={formatBytes(requestBytes)} note="Partial Content-Length estimate" />
      <StatCard icon={Wifi} label="Observed requests" value={filteredRequests.length.toLocaleString()} note="HTTP(S) requests in this range" />
      <StatCard icon={Globe2} label="Requests with size" value={knownSizeRequests.toLocaleString()} note={`${sizeCoverage.toFixed(1)}% with a non-zero size`} />
      <StatCard icon={ShieldAlert} label="HTTP error responses" value={errorResponses.toLocaleString()} note={`${clientErrors.toLocaleString()} client · ${serverErrors.toLocaleString()} server`} />
    </section>

    <section className="mb-3.75 grid grid-cols-[1.4fr_1fr] gap-3.5 max-[760px]:grid-cols-1">
      <div className="min-w-0 rounded-[10px] border border-slate-700 bg-slate-900 px-4.25 pt-4.25 pb-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
        <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Response data over time</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-500 group-data-[theme=light]:text-gray-500">Daily response-size estimates</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><Wifi size={14} /> Selected range</span></div>
        {dailyTraffic.length ? <div className="mt-3.5 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyTraffic} margin={{ top: 8, right: 4, left: 8, bottom: 0 }}>
              <defs><linearGradient id="networkBytesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-indigo-500)" stopOpacity={0.25} /><stop offset="95%" stopColor="var(--color-indigo-500)" stopOpacity={0.02} /></linearGradient></defs>
              <CartesianGrid stroke={chartColors.grid} vertical={false} />
              <XAxis dataKey="date" interval={Math.max(0, Math.ceil(dailyTraffic.length / 10) - 1)} tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(value) => value ? formatBytes(value) : "0 B"} tick={{ fill: chartColors.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
              <Tooltip contentStyle={{ background: chartColors.tooltipBackground, border: `1px solid ${chartColors.tooltipBorder}`, borderRadius: 10, color: chartColors.tooltipText }} formatter={(value) => [formatBytes(value), "Known response data"]} />
              <Area type="monotone" dataKey="bytes" stroke="var(--color-indigo-500)" strokeWidth={2} fill="url(#networkBytesFill)" />
            </AreaChart>
          </ResponsiveContainer>
        </div> : <EmptyState text="No network requests were recorded for this date range." />}
      </div>

      <div className="min-w-0 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
        <div><h2 className="m-0 text-base font-bold">Resource types</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-500 group-data-[theme=light]:text-gray-500">Request counts and known response data</p></div>
        {resourceTypes.length ? <div className="mt-3.5 max-h-64 overflow-auto">
          <table className="w-full border-collapse text-left [&_tbody_tr:last-child_td]:border-b-0">
            <thead><tr>{["TYPE", "REQUESTS", "DATA"].map((heading) => <th key={heading} className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2 py-2.5 text-[11px] font-bold tracking-[0.6px] text-slate-500 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-500">{heading}</th>)}</tr></thead>
            <tbody>{resourceTypes.map((item) => <tr key={item.resourceType}>
              <td className="border-b border-slate-800 px-2 py-2.5 text-[13px] text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{item.resourceType}</td>
              <td className="border-b border-slate-800 px-2 py-2.5 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.requests.toLocaleString()}</td>
              <td className="border-b border-slate-800 px-2 py-2.5 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{formatBytes(item.bytes)}</td>
            </tr>)}</tbody>
          </table>
        </div> : <EmptyState text="Resource type data will appear after requests are observed." />}
      </div>
    </section>

    <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
      <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Top websites by response data</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-500 group-data-[theme=light]:text-gray-500">Top 10 domains ranked by available response-size estimates</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600">Showing {Math.min(websiteTraffic.length, 10)} of {websiteTraffic.length.toLocaleString()} websites</span></div>
      {websiteTraffic.length ? <div className="mt-3.5 max-h-96 overflow-auto">
        <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
          <thead><tr>{["WEBSITE", "KNOWN DATA", "REQUESTS", "SIZED RESPONSES"].map((heading) => <th key={heading} className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-500 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-500">{heading}</th>)}</tr></thead>
          <tbody>{websiteTraffic.slice(0, 10).map((item) => <tr key={item.domain}>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700"><div className="flex items-center gap-2"><WebsiteFavicon domain={item.domain} pageUrl={item.url} /><span>{item.domain}</span></div></td>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{formatBytes(item.bytes)}</td>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.requests.toLocaleString()}</td>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.knownSizeRequests.toLocaleString()}</td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState text="No websites were observed in this date range." />}
    </section>

    <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
      <div className="flex items-start justify-between gap-2.5 max-[760px]:flex-col">
        <div><h2 className="m-0 text-base font-bold">Recent requests</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-500 group-data-[theme=light]:text-gray-500">Inspect observed HTTP(S) request details in this range</p></div>
        <span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><Database size={14} /> {matchingRequests.length.toLocaleString()} requests</span>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
        <label className="flex w-72 items-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-2 text-slate-400 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-500">
          <Search size={16} />
          <input className="w-full border-0 bg-transparent text-[13px] text-slate-100 outline-none placeholder:text-slate-500 group-data-[theme=light]:text-gray-800 group-data-[theme=light]:placeholder:text-gray-400" aria-label="Search network requests" placeholder="Search URL, type or status…" value={requestQuery} onChange={(event) => { setRequestQuery(event.target.value); setRequestPage(1); }} />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Sort
            <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={requestSort} onChange={(event) => { setRequestSort(event.target.value); setRequestPage(1); }}>
              <option value="recent">Most recent</option><option value="largest">Largest response</option><option value="errors">HTTP errors first</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Rows
            <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={requestPageSize} onChange={(event) => { setRequestPageSize(Number(event.target.value)); setRequestPage(1); }}>
              <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option>
            </select>
          </label>
        </div>
      </div>
      <div className="mt-3.5 max-h-96 overflow-auto">
        <table className="w-full min-w-212.5 border-collapse text-left [&_tbody_tr:last-child_td]:border-b-0">
          <thead><tr>{["REQUEST", "RESOURCE", "STATUS", "RESPONSE DATA", "TIME"].map((heading) => <th key={heading} className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-500 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-500">{heading}</th>)}</tr></thead>
          <tbody>{visibleRequests.map((request, index) => {
            const domain = getRequestDomain(request.url);
            const status = Number(request.statusCode) || 0;
            return <tr key={request.id || `${request.startedAt}-${request.url}-${index}`}>
              <td className="max-w-0 border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">
                <div className="flex min-w-0 items-center gap-2"><WebsiteFavicon domain={domain} pageUrl={request.url} /><div className="min-w-0"><div className="truncate font-medium" title={`${domain}${getRequestPath(request.url)}`}>{domain}</div><div className="truncate text-[11px] text-slate-500 group-data-[theme=light]:text-gray-500">{getRequestPath(request.url)}</div></div></div>
              </td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{request.resourceType || "other"}</td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] group-data-[theme=light]:border-gray-100"><span className={`rounded px-1.5 py-0.75 text-[11px] font-semibold ${getResponseStatusClass(status)}`}>{status || "—"}</span></td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{formatBytes(request.bytes || 0)}</td>
              <td className="whitespace-nowrap border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{new Date(request.startedAt).toLocaleString()}</td>
            </tr>;
          })}</tbody>
        </table>
        {!matchingRequests.length && <EmptyState text={filteredRequests.length ? "No requests match your search." : "No network requests recorded for this range."} />}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3 group-data-[theme=light]:border-gray-200">
        <span className="text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Showing {firstRequest}–{lastRequest} of {matchingRequests.length.toLocaleString()} requests</span>
        <div className="flex items-center gap-2">
          <span className="mr-1 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Page {currentPage} of {pageCount}</span>
          <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Previous request page" disabled={currentPage <= 1} onClick={() => setRequestPage(currentPage - 1)}><ChevronLeft size={14} />Previous</button>
          <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Next request page" disabled={currentPage >= pageCount} onClick={() => setRequestPage(currentPage + 1)}>Next<ChevronRight size={14} /></button>
        </div>
      </div>
      <p className="mt-3 mb-0 text-xs leading-normal text-slate-500 group-data-[theme=light]:text-gray-500">Response-size figures use available Content-Length values. They do not include all uploads, cached or streamed transfers, other apps, or data without an exposed size; they are not a total internet-usage meter.</p>
    </section>
  </>;
}
