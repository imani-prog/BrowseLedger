import React, { useEffect, useState } from "react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import {
  ChevronLeft, ChevronRight, Database, Globe2, Search, ShieldAlert, Wifi
} from "lucide-react";
import { EmptyState, StatCard, WebsiteFavicon } from "../components/DashboardComponents.jsx";
import { formatBytes, getRequestDomain } from "../dashboardUtils.js";
import { getRequestsPage } from "../../lib/db.js";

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

export default function NetworkUsage({ rangeStart, rangeEnd, requestSummary, theme }) {
  const [requestQuery, setRequestQuery] = useState("");
  const [requestSort, setRequestSort] = useState("recent");
  const [requestPageSize, setRequestPageSize] = useState(10);
  const [requestPage, setRequestPage] = useState(1);
  const [requestPageData, setRequestPageData] = useState({
    records: [], totalCount: 0, page: 1, pageSize: 10, pageCount: 1
  });
  const [pageLoading, setPageLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const chartColors = theme === "dark"
    ? { grid: "var(--color-slate-800)", axis: "var(--color-slate-400)", tooltipBackground: "var(--color-slate-800)", tooltipBorder: "var(--color-slate-700)", tooltipText: "var(--color-slate-100)" }
    : { grid: "var(--color-gray-200)", axis: "var(--color-gray-500)", tooltipBackground: "var(--color-white)", tooltipBorder: "var(--color-gray-300)", tooltipText: "var(--color-gray-800)" };

  const totalRequests = requestSummary?.totalRequests || 0;
  const requestBytes = requestSummary?.totalBytes || 0;
  const knownSizeRequests = requestSummary?.knownSizeRequests || 0;
  const sizeCoverage = totalRequests ? (knownSizeRequests / totalRequests) * 100 : 0;
  const clientErrors = requestSummary?.clientErrorRequests || 0;
  const serverErrors = requestSummary?.serverErrorRequests || 0;
  const errorResponses = clientErrors + serverErrors;
  const dailyTraffic = requestSummary?.dailyTraffic || [];
  const websiteTraffic = requestSummary?.topWebsites || [];
  const websiteCount = requestSummary?.websiteCount || 0;
  const resourceTypes = requestSummary?.resourceTypes || [];

  useEffect(() => {
    setRequestPage(1);
  }, [rangeStart, rangeEnd]);

  useEffect(() => {
    let cancelled = false;
    setPageLoading(true);
    setPageError("");
    getRequestsPage({
      rangeStart,
      rangeEnd,
      query: requestQuery,
      sort: requestSort,
      page: requestPage,
      pageSize: requestPageSize
    }).then((result) => {
      if (cancelled) return;
      setRequestPageData(result);
      if (result.page !== requestPage) setRequestPage(result.page);
    }).catch((error) => {
      if (cancelled) return;
      setRequestPageData({ records: [], totalCount: 0, page: 1, pageSize: requestPageSize, pageCount: 1 });
      setPageError(`Could not load requests: ${error.message}`);
    }).finally(() => {
      if (!cancelled) setPageLoading(false);
    });
    return () => { cancelled = true; };
  }, [rangeStart, rangeEnd, requestQuery, requestSort, requestPage, requestPageSize, requestSummary]);

  const matchingCount = requestPageData.totalCount;
  const pageCount = requestPageData.pageCount;
  const currentPage = requestPageData.page;
  const visibleRequests = requestPageData.records;
  const firstRequest = matchingCount ? (currentPage - 1) * requestPageSize + 1 : 0;
  const lastRequest = Math.min(currentPage * requestPageSize, matchingCount);

  return <>
    <section className="mb-4.25 grid grid-cols-4 gap-3.25 max-[1050px]:grid-cols-2">
      <StatCard icon={Database} label="Estimated response data" value={formatBytes(requestBytes)} note="Partial Content-Length estimate" />
      <StatCard icon={Wifi} label="Observed requests" value={totalRequests.toLocaleString()} note="HTTP(S) requests in this range" />
      <StatCard icon={Globe2} label="Requests with size" value={knownSizeRequests.toLocaleString()} note={`${sizeCoverage.toFixed(1)}% with a non-zero size`} />
      <StatCard icon={ShieldAlert} label="HTTP error responses" value={errorResponses.toLocaleString()} note={`${clientErrors.toLocaleString()} client · ${serverErrors.toLocaleString()} server`} />
    </section>

    <section className="mb-3.75 grid grid-cols-[1.4fr_1fr] gap-3.5 max-[760px]:grid-cols-1">
      <div className="min-w-0 rounded-[10px] border border-slate-700 bg-slate-900 px-4.25 pt-4.25 pb-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
        <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Response data over time</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-500 group-data-[theme=light]:text-gray-500">Daily response-size estimates</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><Wifi size={14} /> Selected range</span></div>
        {totalRequests && dailyTraffic.length ? <div className="mt-3.5 h-64">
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
      <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Top websites by response data</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-500 group-data-[theme=light]:text-gray-500">Top 10 domains ranked by available response-size estimates</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600">Showing {Math.min(websiteTraffic.length, 10)} of {websiteCount.toLocaleString()} websites</span></div>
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
        <span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><Database size={14} /> {matchingCount.toLocaleString()} requests</span>
      </div>
      {pageError && <p className="mt-3 mb-0 rounded-[7px] border border-rose-900 bg-rose-950 px-2.75 py-2.25 text-xs text-red-200 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" role="alert">{pageError}</p>}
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
        {!pageLoading && !visibleRequests.length && <EmptyState text={totalRequests ? "No requests match your search." : "No network requests recorded for this range."} />}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3 group-data-[theme=light]:border-gray-200">
        <span className="text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Showing {firstRequest}–{lastRequest} of {matchingCount.toLocaleString()} requests</span>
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
