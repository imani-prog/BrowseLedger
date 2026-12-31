import { lazy, Suspense, useState } from "react";
import Dashboard from "./dashboard/Dashboard.jsx";
import AdsTrackers from "./dashboard/pages/AdsTrackers.jsx";
import NetworkUsage from "./dashboard/pages/NetworkUsage.jsx";
import Overview from "./dashboard/pages/Overview.jsx";
import Settings from "./dashboard/pages/Settings.jsx";
import TimeAnalytics from "./dashboard/pages/TimeAnalytics.jsx";
import Websites from "./dashboard/pages/Websites.jsx";
import { downloadCsv, downloadJson } from "./dashboard/utils/exports.js";
import { downloadInsightsCsv } from "./dashboard/utils/insightsExport.js";
import { downloadInsightsPdf } from "./dashboard/utils/insightsPdf.js";
import { dayKey } from "./dashboard/dashboardUtils.js";
import { getRequestRecordsInRange } from "./lib/db.js";
import useDashboardData from "./dashboard/hooks/useDashboardData.js";

const DAY = 86400000;
const BrowserResources = lazy(() => import("./dashboard/pages/BrowserResources.jsx"));
const Insights = lazy(() => import("./dashboard/pages/Insights.jsx"));

export default function App() {
  const today = dayKey(Date.now());
  const [period, setPeriod] = useState("7d");
  const [activePage, setActivePage] = useState("overview");
  const [networkFocus, setNetworkFocus] = useState(null);
  const [customStart, setCustomStart] = useState(dayKey(Date.now() - 6 * DAY));
  const [customEnd, setCustomEnd] = useState(today);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("time");
  const dashboardData = useDashboardData({ period, customStart, customEnd, query, sort });
  const {
    activitySessions,
    chartData,
    clearData,
    domains,
    filteredActivity,
    hourlyData,
    loading,
    message,
    messageType,
    previousActivity,
    range,
    refresh,
    requestBytes,
    requestSummary,
    setMessage,
    settings,
    toggleTracking,
    toggleTheme,
    totalSeconds,
    totalSessions,
    totalVisits,
    uniqueSites,
    updateRetentionDays,
    visibleDomains
  } = dashboardData;

  function exportCsv() {
    downloadCsv(visibleDomains, {
      period,
      query,
      sort,
      rangeStart: range.start,
      rangeEnd: range.end
    });
  }

  async function exportInsightsJson(report) {
    const networkRecords = await getRequestRecordsInRange(range.start, range.end);
    downloadJson(filteredActivity, networkRecords, {
      period,
      rangeStart: range.start,
      rangeEnd: range.end,
      insights: report
    });
  }

  function exportInsightsCsvReport(report) {
    downloadInsightsCsv(report);
  }

  async function exportInsightsPdfReport(report) {
    await downloadInsightsPdf(report);
  }

  function handlePageChange(nextPage) {
    if (nextPage !== activePage) setNetworkFocus(null);
    setActivePage(nextPage);
  }

  const websiteProps = {
    visibleDomains, query, setQuery, sort, setSort, loading, exportCsv,
    activitySessions, filteredActivity, totalSeconds, totalSessions, totalVisits, uniqueSites,
    rangeStart: range.start, rangeEnd: range.end
  };
  const pageViews = {
    overview: <Overview {...{
      totalSeconds, uniqueSites, totalSessions, totalVisits, requestBytes, chartData, hourlyData,
      ...websiteProps, domains, requestSummary, theme: settings.theme
    }} />,
    websites: <Websites {...websiteProps} />,
    time: <TimeAnalytics {...{ totalSeconds, totalVisits, hourlyData, domains, theme: settings.theme }} />,
    network: <NetworkUsage
      key={networkFocus ? `network-${networkFocus.id}` : "network"}
      period={period}
      rangeStart={range.start}
      rangeEnd={range.end}
      requestSummary={requestSummary}
      theme={settings.theme}
      initialPageDomain={networkFocus?.pageDomain}
    />,
    ads: <AdsTrackers
      period={period}
      rangeStart={range.start}
      rangeEnd={range.end}
      onOpenPageSite={(pageDomain) => {
        setNetworkFocus((current) => ({ id: (current?.id || 0) + 1, pageDomain }));
        setActivePage("network");
      }}
    />,
    resources: <Suspense fallback={<div className="py-5 text-center text-sm text-slate-400 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">Loading browser resources…</div>}>
      <BrowserResources />
    </Suspense>,
    insights: <Suspense fallback={<div className="py-5 text-center text-sm text-slate-400 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">Loading insights…</div>}>
      <Insights {...{
        exportCsv: exportInsightsCsvReport,
        exportJson: exportInsightsJson,
        exportPdf: exportInsightsPdfReport,
        filteredActivity,
        previousActivity,
        period,
        rangeStart: range.start,
        rangeEnd: range.end
      }} />
    </Suspense>,
    settings: <Settings {...{ settings, toggleTracking, updateRetentionDays, clearData }} />
  };

  return <Dashboard
    activePage={activePage}
    clearData={clearData}
    customEnd={customEnd}
    customStart={customStart}
    loading={loading}
    message={message}
    messageType={messageType}
    onPageChange={handlePageChange}
    pageContent={pageViews[activePage]}
    period={period}
    range={range}
    refresh={refresh}
    setCustomEnd={setCustomEnd}
    setCustomStart={setCustomStart}
    setMessage={setMessage}
    setPeriod={setPeriod}
    settings={settings}
    today={today}
    toggleTheme={toggleTheme}
    toggleTracking={toggleTracking}
  />;
}
