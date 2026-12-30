import { useEffect, useRef, useState } from "react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import {
  ChevronLeft, ChevronRight, Database, Download, Globe2, Search, ShieldAlert, Wifi, X
} from "lucide-react";
import { ChartDataTable, EmptyState, StatCard, WebsiteFavicon } from "../components/DashboardComponents.jsx";
import { formatBytes } from "../dashboardUtils.js";
import { describeRequestAttribution } from "../../lib/requestAttribution.js";
import { getPageRequestBreakdown, getRequestsPage, getRequestRecordsFiltered } from "../../lib/db.js";
import { downloadNetworkCsv } from "../utils/exports.js";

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

function getPartyClass(party) {
  if (party === "first-party") return "bg-emerald-950 text-emerald-300 group-data-[theme=light]:bg-emerald-50 group-data-[theme=light]:text-emerald-700";
  if (party === "third-party") return "bg-amber-950 text-amber-300 group-data-[theme=light]:bg-amber-50 group-data-[theme=light]:text-amber-700";
  return "bg-slate-800 text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600";
}

function getPartyLabel(party) {
  if (party === "first-party") return "First-party";
  if (party === "third-party") return "Third-party";
  return "Unknown";
}

function percentOf(part, total) {
  return total ? `${((part / total) * 100).toFixed(1)}%` : "0%";
}

export default function NetworkUsage({ period, rangeStart, rangeEnd, requestSummary, theme, initialPageDomain }) {
  const initialPageFilter = initialPageDomain || "all";
  const [requestQuery, setRequestQuery] = useState("");
  const [requestSort, setRequestSort] = useState("recent");
  const [partyFilter, setPartyFilter] = useState("all");
  const [pageFilter, setPageFilter] = useState(initialPageFilter);
  const rangeRef = useRef({ rangeStart, rangeEnd });
  const [requestPageSize, setRequestPageSize] = useState(10);
  const [requestPage, setRequestPage] = useState(1);
  const [requestPageData, setRequestPageData] = useState({
    records: [], totalCount: 0, page: 1, pageSize: 10, pageCount: 1
  });
  const [pageLoading, setPageLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [pageBreakdown, setPageBreakdown] = useState(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [breakdownError, setBreakdownError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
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
  const firstPartyRequests = requestSummary?.firstPartyRequests || 0;
  const firstPartyBytes = requestSummary?.firstPartyBytes || 0;
  const thirdPartyRequests = requestSummary?.thirdPartyRequests || 0;
  const thirdPartyBytes = requestSummary?.thirdPartyBytes || 0;
  const unknownPartyRequests = requestSummary?.unknownPartyRequests || 0;
  const unknownPartyBytes = requestSummary?.unknownPartyBytes || 0;
  const topPages = requestSummary?.topPages || [];
  const pageCount = requestSummary?.pageCount || 0;
  const pageDomains = requestSummary?.pageDomains || [];
  const pageOptions = pageFilter !== "all" && !pageDomains.includes(pageFilter)
    ? [pageFilter, ...pageDomains]
    : pageDomains;
  const busiestTrafficDay = dailyTraffic.reduce((best, item) => !best || item.bytes > best.bytes ? item : best, null);
  const trafficSummary = dailyTraffic.length
    ? `Daily known response data from ${dailyTraffic[0].date} to ${dailyTraffic[dailyTraffic.length - 1].date}. Highest: ${formatBytes(busiestTrafficDay.bytes)} on ${busiestTrafficDay.date}.`
    : "No network response data was recorded for this date range.";

  useEffect(() => {
    if (rangeRef.current.rangeStart === rangeStart && rangeRef.current.rangeEnd === rangeEnd) return;
    rangeRef.current = { rangeStart, rangeEnd };
    setRequestPage(1);
    setPartyFilter("all");
    setPageFilter("all");
    setExportError("");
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
      pageSize: requestPageSize,
      party: partyFilter,
      pageDomain: pageFilter === "all" ? "" : pageFilter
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
  }, [rangeStart, rangeEnd, requestQuery, requestSort, requestPage, requestPageSize, partyFilter, pageFilter, requestSummary]);

  useEffect(() => {
    if (pageFilter === "all") {
      setPageBreakdown(null);
      setBreakdownError("");
      setBreakdownLoading(false);
      return undefined;
    }
    let cancelled = false;
    setBreakdownLoading(true);
    setBreakdownError("");
    getPageRequestBreakdown({ rangeStart, rangeEnd, pageDomain: pageFilter })
      .then((result) => {
        if (!cancelled) setPageBreakdown(result);
      })
      .catch((error) => {
        if (cancelled) return;
        setPageBreakdown(null);
        setBreakdownError(`Could not load page breakdown: ${error.message}`);
      })
      .finally(() => {
        if (!cancelled) setBreakdownLoading(false);
      });
    return () => { cancelled = true; };
  }, [rangeStart, rangeEnd, pageFilter, requestSummary]);

  const matchingCount = requestPageData.totalCount;
  const currentPage = requestPageData.page;
  const visibleRequests = requestPageData.records;
  const firstRequest = matchingCount ? (currentPage - 1) * requestPageSize + 1 : 0;
  const lastRequest = Math.min(currentPage * requestPageSize, matchingCount);

  function togglePageFilter(pageDomain) {
    setPageFilter((current) => current === pageDomain ? "all" : pageDomain);
    setRequestPage(1);
  }

  async function exportNetworkCsv() {
    if (exporting) return;
    setExporting(true);
    setExportError("");
    try {
      const records = await getRequestRecordsFiltered({
        rangeStart,
        rangeEnd,
        query: requestQuery,
        sort: requestSort,
        party: partyFilter,
        pageDomain: pageFilter === "all" ? "" : pageFilter
      });
      downloadNetworkCsv(records, {
        period: period || "range",
        rangeStart,
        rangeEnd
      });
    } catch (error) {
      setExportError(`Could not export network CSV: ${error.message}`);
    } finally {
      setExporting(false);
    }
  }

  return <>
    <section className="mb-4.25 grid grid-cols-4 gap-3.25 max-[1050px]:grid-cols-2">
      <StatCard icon={Database} label="Estimated response data" value={formatBytes(requestBytes)} note="Partial Content-Length estimate" />
      <StatCard icon={Wifi} label="Observed requests" value={totalRequests.toLocaleString()} note="HTTP(S) requests in this range" />
      <StatCard icon={Globe2} label="Requests with size" value={knownSizeRequests.toLocaleString()} note={`${sizeCoverage.toFixed(1)}% with a non-zero size`} />
      <StatCard icon={ShieldAlert} label="HTTP error responses" value={errorResponses.toLocaleString()} note={`${clientErrors.toLocaleString()} client · ${serverErrors.toLocaleString()} server`} />
    </section>

    <section className="mb-3.75 grid grid-cols-3 gap-3.25 max-[1050px]:grid-cols-1" aria-label="Request party breakdown">
      <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
        <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-400 group-data-[theme=light]:text-gray-600">First-party requests</span><span className="rounded bg-emerald-950 px-1.5 py-0.75 text-[11px] font-semibold text-emerald-300 group-data-[theme=light]:bg-emerald-50 group-data-[theme=light]:text-emerald-700">{percentOf(firstPartyRequests, totalRequests)}</span></div>
        <strong className="mt-1.5 block text-lg">{firstPartyRequests.toLocaleString()}</strong>
        <p className="mt-1 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">{formatBytes(firstPartyBytes)} known data · requested from the page's own site</p>
      </div>
      <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
        <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-400 group-data-[theme=light]:text-gray-600">Third-party requests</span><span className="rounded bg-amber-950 px-1.5 py-0.75 text-[11px] font-semibold text-amber-300 group-data-[theme=light]:bg-amber-50 group-data-[theme=light]:text-amber-700">{percentOf(thirdPartyRequests, totalRequests)}</span></div>
        <strong className="mt-1.5 block text-lg">{thirdPartyRequests.toLocaleString()}</strong>
        <p className="mt-1 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">{formatBytes(thirdPartyBytes)} known data · requested from another site by a page</p>
      </div>
      <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
        <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-400 group-data-[theme=light]:text-gray-600">Unattributed requests</span><span className="rounded bg-slate-800 px-1.5 py-0.75 text-[11px] font-semibold text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600">{percentOf(unknownPartyRequests, totalRequests)}</span></div>
        <strong className="mt-1.5 block text-lg">{unknownPartyRequests.toLocaleString()}</strong>
        <p className="mt-1 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">{formatBytes(unknownPartyBytes)} known data · no page context (often older records)</p>
      </div>
    </section>

    <section className="mb-3.75 grid grid-cols-[1.4fr_1fr] gap-3.5 max-[760px]:grid-cols-1">
      <div className="min-w-0 rounded-[10px] border border-slate-700 bg-slate-900 px-4.25 pt-4.25 pb-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
        <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Response data over time</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Daily response-size estimates</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><Wifi size={14} /> Selected range</span></div>
        {totalRequests && dailyTraffic.length ? <>
          <div className="mt-3.5" role="img" aria-label={trafficSummary}>
            <div className="h-64" aria-hidden="true">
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
            </div>
          </div>
          <ChartDataTable caption="Daily known response data" columns={["Date", "Known response data"]} rows={dailyTraffic.map((item) => [item.date, formatBytes(item.bytes)])} />
        </> : <EmptyState text="No network requests were recorded for this date range." />}
      </div>

      <div className="min-w-0 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
        <div><h2 className="m-0 text-base font-bold">Resource types</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Request counts and known response data</p></div>
        {resourceTypes.length ? <div className="mt-3.5 max-h-64 overflow-auto">
          <table className="w-full border-collapse text-left [&_tbody_tr:last-child_td]:border-b-0">
            <caption className="sr-only">Resource types requested and their known response data</caption>
            <thead><tr>{["TYPE", "REQUESTS", "DATA"].map((heading) => <th key={heading} scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2 py-2.5 text-[11px] font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">{heading}</th>)}</tr></thead>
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
      <div className="flex items-start justify-between gap-2.5 max-[760px]:flex-col">
        <div><h2 className="m-0 text-base font-bold">Requests by page site</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Page sites that loaded network resources, with first-party and third-party breakdowns</p></div>
        <span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><Globe2 size={14} /> {pageCount.toLocaleString()} page sites with context</span>
      </div>
      {topPages.length ? <div className="mt-3.5 max-h-96 overflow-auto">
        <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
          <caption className="sr-only">Page sites that loaded network resources, with request counts and first-party and third-party breakdowns</caption>
          <thead><tr>{["PAGE SITE", "REQUESTS", "KNOWN DATA", "FIRST-PARTY", "THIRD-PARTY", ""].map((heading) => <th key={heading || "actions"} scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">{heading || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
          <tbody>{topPages.map((page) => {
            const selected = pageFilter === page.pageDomain;
            return <tr key={page.pageDomain} className={selected ? "bg-slate-800/60 group-data-[theme=light]:bg-indigo-50/60" : ""}>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">
                <div className="flex min-w-0 items-center gap-2"><WebsiteFavicon domain={page.pageDomain} pageUrl={page.pageUrl} /><div className="min-w-0"><div className="max-w-72 truncate font-medium" title={page.pageUrl || page.pageDomain}>{page.pageDomain}</div><div className="max-w-72 truncate text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600" title={page.pageUrl || ""}>{getRequestPath(page.pageUrl || page.pageDomain)}</div></div></div>
              </td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{page.requests.toLocaleString()}</td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{formatBytes(page.bytes)}</td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{page.firstPartyRequests.toLocaleString()} <span className="text-slate-400 group-data-[theme=light]:text-gray-600">· {formatBytes(page.firstPartyBytes)}</span></td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{page.thirdPartyRequests.toLocaleString()} <span className="text-slate-400 group-data-[theme=light]:text-gray-600">· {formatBytes(page.thirdPartyBytes)}</span></td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-right group-data-[theme=light]:border-gray-100">
                <button className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${selected ? "border-indigo-500 bg-indigo-950 text-indigo-200 group-data-[theme=light]:bg-indigo-50 group-data-[theme=light]:text-indigo-700" : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100"}`} onClick={() => togglePageFilter(page.pageDomain)}>{selected ? <><X size={13} /> Clear</> : "Drill down"}</button>
              </td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <EmptyState text="Page site attribution will appear after new requests include document or tab context." />}

      {pageFilter !== "all" && <div className="mt-4 border-t border-slate-800 pt-4 group-data-[theme=light]:border-gray-200">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div><h3 className="m-0 text-[15px] font-bold">Requests loaded by {pageFilter}</h3><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Request sites and resource types observed while this page site was the document context</p></div>
          <button className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={() => setPageFilter("all")}><X size={13} /> Close drilldown</button>
        </div>
        {breakdownError && <p className="mt-3 mb-0 rounded-[7px] border border-rose-900 bg-rose-950 px-2.75 py-2.25 text-xs text-red-200 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" role="alert" aria-live="assertive" aria-atomic="true">{breakdownError}</p>}
        {breakdownLoading && !pageBreakdown && <p className="mt-3 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">Loading page breakdown…</p>}
        {pageBreakdown && <div className="mt-3.5">
          <div className="grid grid-cols-4 gap-2.5 max-[760px]:grid-cols-2">
            <div className="rounded-[7px] bg-slate-800 p-3 group-data-[theme=light]:bg-gray-100"><span className="mb-1 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Requests</span><strong className="text-base">{pageBreakdown.requests.toLocaleString()}</strong></div>
            <div className="rounded-[7px] bg-slate-800 p-3 group-data-[theme=light]:bg-gray-100"><span className="mb-1 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Known data</span><strong className="text-base">{formatBytes(pageBreakdown.bytes)}</strong></div>
            <div className="rounded-[7px] bg-slate-800 p-3 group-data-[theme=light]:bg-gray-100"><span className="mb-1 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">First-party</span><strong className="text-base">{pageBreakdown.firstPartyRequests.toLocaleString()} <span className="text-xs font-normal text-slate-400 group-data-[theme=light]:text-gray-600">· {formatBytes(pageBreakdown.firstPartyBytes)}</span></strong></div>
            <div className="rounded-[7px] bg-slate-800 p-3 group-data-[theme=light]:bg-gray-100"><span className="mb-1 block text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Third-party</span><strong className="text-base">{pageBreakdown.thirdPartyRequests.toLocaleString()} <span className="text-xs font-normal text-slate-400 group-data-[theme=light]:text-gray-600">· {formatBytes(pageBreakdown.thirdPartyBytes)}</span></strong></div>
          </div>
          <div className="mt-3.5 grid grid-cols-2 gap-3.5 max-[900px]:grid-cols-1">
            <div className="min-w-0 rounded-lg border border-slate-800 p-3 group-data-[theme=light]:border-gray-200">
              <div className="flex items-center justify-between gap-2"><h4 className="m-0 text-[13px] font-bold">Third-party sites</h4><span className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">{pageBreakdown.thirdPartyDomainCount} of {pageBreakdown.domainCount} sites</span></div>
              {pageBreakdown.thirdPartyDomains.length ? <div className="mt-2 max-h-64 overflow-auto">
                <table className="w-full border-collapse text-left [&_tbody_tr:last-child_td]:border-b-0">
                  <caption className="sr-only">Third-party sites loaded by {pageFilter}</caption>
                  <thead><tr>{["SITE", "REQUESTS", "DATA"].map((heading) => <th key={heading} scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2 py-2 text-[11px] font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">{heading}</th>)}</tr></thead>
                  <tbody>{pageBreakdown.thirdPartyDomains.map((domain) => <tr key={domain.domain}>
                    <td className="border-b border-slate-800 px-2 py-2 text-[13px] text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700"><div className="flex items-center gap-2"><WebsiteFavicon domain={domain.domain} pageUrl={domain.url} /><span>{domain.domain}</span></div></td>
                    <td className="border-b border-slate-800 px-2 py-2 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{domain.requests.toLocaleString()}</td>
                    <td className="border-b border-slate-800 px-2 py-2 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{formatBytes(domain.bytes)}</td>
                  </tr>)}</tbody>
                </table>
              </div> : <EmptyState text="This page site loaded only first-party requests in this range." />}
            </div>
            <div className="min-w-0 rounded-lg border border-slate-800 p-3 group-data-[theme=light]:border-gray-200">
              <div className="flex items-center justify-between gap-2"><h4 className="m-0 text-[13px] font-bold">Resource types</h4><span className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">{pageBreakdown.resourceTypes.length} types</span></div>
              {pageBreakdown.resourceTypes.length ? <div className="mt-2 max-h-64 overflow-auto">
                <table className="w-full border-collapse text-left [&_tbody_tr:last-child_td]:border-b-0">
                  <caption className="sr-only">Resource types loaded by {pageFilter}</caption>
                  <thead><tr>{["TYPE", "REQUESTS", "DATA"].map((heading) => <th key={heading} scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2 py-2 text-[11px] font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">{heading}</th>)}</tr></thead>
                  <tbody>{pageBreakdown.resourceTypes.map((item) => <tr key={item.resourceType}>
                    <td className="border-b border-slate-800 px-2 py-2 text-[13px] text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{item.resourceType}</td>
                    <td className="border-b border-slate-800 px-2 py-2 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.requests.toLocaleString()}</td>
                    <td className="border-b border-slate-800 px-2 py-2 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{formatBytes(item.bytes)}</td>
                  </tr>)}</tbody>
                </table>
              </div> : <EmptyState text="No resource type data for this page." />}
            </div>
          </div>
        </div>}
      </div>}
    </section>

    <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
      <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Top request sites by response data</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Top 10 request sites ranked by available response-size estimates</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600">Showing {Math.min(websiteTraffic.length, 10)} of {websiteCount.toLocaleString()} sites</span></div>
      {websiteTraffic.length ? <div className="mt-3.5 max-h-96 overflow-auto">
        <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
          <caption className="sr-only">Top request sites ranked by known response data</caption>
          <thead><tr>{["REQUEST SITE", "KNOWN DATA", "REQUESTS", "SIZED RESPONSES"].map((heading) => <th key={heading} scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">{heading}</th>)}</tr></thead>
          <tbody>{websiteTraffic.slice(0, 10).map((item) => <tr key={item.domain}>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700"><div className="flex items-center gap-2"><WebsiteFavicon domain={item.domain} pageUrl={item.url} /><span>{item.domain}</span></div></td>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{formatBytes(item.bytes)}</td>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.requests.toLocaleString()}</td>
            <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{item.knownSizeRequests.toLocaleString()}</td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState text="No request sites were observed in this date range." />}
    </section>

    <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 p-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
      <div className="flex items-start justify-between gap-2.5 max-[760px]:flex-col">
        <div><h2 className="m-0 text-base font-bold">Recent requests</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Inspect observed HTTP(S) requests, their page site context, and first-party or third-party attribution</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-2.5 py-1.75 text-xs font-[650] text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" disabled={exporting || !totalRequests} onClick={exportNetworkCsv}><Download size={14} /> {exporting ? "Exporting…" : "Export network CSV"}</button>
          <span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><Database size={14} aria-hidden="true" /> {matchingCount.toLocaleString()} requests</span>
          <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{exporting ? "Exporting network CSV…" : ""}</span>
        </div>
      </div>
      {exportError && <p className="mt-3 mb-0 rounded-[7px] border border-rose-900 bg-rose-950 px-2.75 py-2.25 text-xs text-red-200 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" role="alert" aria-live="assertive" aria-atomic="true">{exportError}</p>}
      {pageError && <p className="mt-3 mb-0 rounded-[7px] border border-rose-900 bg-rose-950 px-2.75 py-2.25 text-xs text-red-200 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" role="alert" aria-live="assertive" aria-atomic="true">{pageError}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
        <label className="flex w-72 items-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-2 text-slate-400 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">
          <Search size={16} aria-hidden="true" />
          <input className="w-full border-0 bg-transparent text-[13px] text-slate-100 outline-none placeholder:text-slate-400 group-data-[theme=light]:text-gray-800 group-data-[theme=light]:placeholder:text-gray-500" aria-label="Search network requests" placeholder="Search URL, site, type or status…" value={requestQuery} onChange={(event) => { setRequestQuery(event.target.value); setRequestPage(1); }} />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Party
            <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={partyFilter} onChange={(event) => { setPartyFilter(event.target.value); setRequestPage(1); }}>
              <option value="all">All requests</option><option value="first-party">First-party</option><option value="third-party">Third-party</option><option value="unknown">Unknown / legacy</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Page site
            <select className="max-w-52 rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={pageFilter} onChange={(event) => { setPageFilter(event.target.value); setRequestPage(1); }}>
              <option value="all">All page sites</option>
              {pageOptions.map((domain) => <option key={domain} value={domain}>{domain}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Sort
            <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={requestSort} onChange={(event) => { setRequestSort(event.target.value); setRequestPage(1); }}>
              <option value="recent">Most recent</option><option value="largest">Largest response</option><option value="errors">HTTP errors first</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Rows
            <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={requestPageSize} onChange={(event) => { setRequestPageSize(Number(event.target.value)); setRequestPage(1); }}>
              <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option>
            </select>
          </label>
        </div>
      </div>
      {pageLoading && visibleRequests.length > 0 && <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">Loading network requests…</span>}
      <div className="mt-3.5 max-h-96 overflow-auto" aria-busy={pageLoading}>
        <table className="w-full min-w-275 border-collapse text-left [&_tbody_tr:last-child_td]:border-b-0">
          <caption className="sr-only">Recent observed network requests with page context, party, resource type, status, response data and time</caption>
          <thead><tr>{["REQUEST SITE", "PAGE SITE", "PARTY", "RESOURCE", "STATUS", "RESPONSE DATA", "TIME"].map((heading) => <th key={heading} scope="col" className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2.75 text-xs font-bold tracking-[0.6px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">{heading}</th>)}</tr></thead>
          <tbody>{visibleRequests.map((request, index) => {
            const attribution = describeRequestAttribution(request);
            const domain = attribution.requestDomain;
            const status = Number(request.statusCode) || 0;
            const pageTitle = `${attribution.pageUrl || "No page metadata"}${request.tabId !== null && request.tabId !== undefined ? ` · tab ${request.tabId}` : ""}${request.frameId !== null && request.frameId !== undefined ? ` · frame ${request.frameId}` : ""}`;
            return <tr key={request.id || `${request.startedAt}-${request.url}-${index}`}>
              <td className="max-w-0 border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">
                <div className="flex min-w-0 items-center gap-2"><WebsiteFavicon domain={domain} pageUrl={request.url} /><div className="min-w-0"><div className="truncate font-medium" title={`${domain}${getRequestPath(request.url)}`}>{domain}</div><div className="truncate text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">{getRequestPath(request.url)}</div></div></div>
              </td>
              <td className="max-w-0 border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">
                <div className="min-w-0" title={pageTitle}>
                  <div className="max-w-64 truncate font-medium">{attribution.pageDomain || "Unknown page site"}</div>
                  <div className="max-w-64 truncate text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">{attribution.pageUrl ? getRequestPath(attribution.pageUrl) : "Legacy or unattributed request"}</div>
                </div>
              </td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] group-data-[theme=light]:border-gray-100"><span className={`rounded px-1.5 py-0.75 text-[11px] font-semibold ${getPartyClass(attribution.party)}`}>{getPartyLabel(attribution.party)}</span></td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{request.resourceType || "other"}</td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] group-data-[theme=light]:border-gray-100"><span className={`rounded px-1.5 py-0.75 text-[11px] font-semibold ${getResponseStatusClass(status)}`}>{status || "—"}</span></td>
              <td className="border-b border-slate-800 px-2.25 py-2.75 text-[13px] tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{formatBytes(request.bytes || 0)}</td>
              <td className="whitespace-nowrap border-b border-slate-800 px-2.25 py-2.75 text-[13px] text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{new Date(request.startedAt).toLocaleString()}</td>
            </tr>;
          })}</tbody>
        </table>
        {pageLoading && !visibleRequests.length && <EmptyState text="Loading network requests…" live />}
        {!pageLoading && !visibleRequests.length && <EmptyState text={totalRequests ? "No requests match your search or filters." : "No network requests recorded for this range."} />}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3 group-data-[theme=light]:border-gray-200">
        <span className="text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Showing {firstRequest}–{lastRequest} of {matchingCount.toLocaleString()} requests</span>
        <div className="flex items-center gap-2">
          <span className="mr-1 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Page {currentPage} of {requestPageData.pageCount}</span>
          <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Previous request page" disabled={currentPage <= 1} onClick={() => setRequestPage(currentPage - 1)}><ChevronLeft size={14} />Previous</button>
          <button className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" aria-label="Next request page" disabled={currentPage >= requestPageData.pageCount} onClick={() => setRequestPage(currentPage + 1)}>Next<ChevronRight size={14} /></button>
        </div>
      </div>
      <p className="mt-3 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">Response-size figures use available Content-Length values. They do not include all uploads, cached or streamed transfers, other apps, or data without an exposed size; they are not a total internet-usage meter.</p>
      <p className="mt-2 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">Request and page sites group subdomains together, so subdomains of the same site are combined. Page attribution uses the document URL, tab URL fallback, and request initiator recorded by the browser. Legacy records, some cached or service-worker requests, and browser-initiated requests may have no page context and appear as unknown.</p>
    </section>
  </>;
}
