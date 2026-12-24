import React, { useState } from "react";
import Dashboard from "./dashboard/Dashboard.jsx";
import AdsTrackers from "./dashboard/pages/AdsTrackers.jsx";
import BrowserResources from "./dashboard/pages/BrowserResources.jsx";
import BrowsingActivity from "./dashboard/pages/BrowsingActivity.jsx";
import Insights from "./dashboard/pages/Insights.jsx";
import NetworkUsage from "./dashboard/pages/NetworkUsage.jsx";
import Overview from "./dashboard/pages/Overview.jsx";
import Reports from "./dashboard/pages/Reports.jsx";
import Settings from "./dashboard/pages/Settings.jsx";
import TimeAnalytics from "./dashboard/pages/TimeAnalytics.jsx";
import Websites from "./dashboard/pages/Websites.jsx";
import { downloadCsv, downloadJson } from "./dashboard/utils/exports.js";
import { dayKey } from "./dashboard/dashboardUtils.js";
import useDashboardData from "./dashboard/hooks/useDashboardData.js";

const DAY = 86400000;

export default function App() {
  const today = dayKey(Date.now());
  const [period, setPeriod] = useState("7d");
  const [activePage, setActivePage] = useState("overview");
  const [customStart, setCustomStart] = useState(dayKey(Date.now() - 6 * DAY));
  const [customEnd, setCustomEnd] = useState(today);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("time");
  const dashboardData = useDashboardData({ period, customStart, customEnd, query, sort });
  const {
    classifiedRequests,
    chartData,
    clearData,
    domains,
    filteredActivity,
    filteredRequests,
    hourlyData,
    loading,
    message,
    range,
    refresh,
    requestBytes,
    setMessage,
    setSettings,
    settings,
    toggleTracking,
    toggleTheme,
    totalSeconds,
    totalVisits,
    uniqueSites,
    visibleDomains
  } = dashboardData;

  function exportCsv() {
    downloadCsv(domains, period);
  }

  function exportJson(activityRecords, networkRecords, selectedPeriod) {
    downloadJson(activityRecords, networkRecords, selectedPeriod);
  }

  const websiteProps = { visibleDomains, query, setQuery, sort, setSort, loading, exportCsv };
  const pageViews = {
    overview: <Overview {...{
      totalSeconds, uniqueSites, totalVisits, requestBytes, chartData, hourlyData,
      ...websiteProps, filteredRequests, theme: settings.theme
    }} />,
    websites: <Websites {...websiteProps} />,
    activity: <BrowsingActivity filteredActivity={filteredActivity} />,
    time: <TimeAnalytics {...{ totalSeconds, totalVisits, hourlyData, domains, theme: settings.theme }} />,
    network: <NetworkUsage filteredRequests={filteredRequests} requestBytes={requestBytes} />,
    ads: <AdsTrackers classifiedRequests={classifiedRequests} />,
    resources: <BrowserResources loading={loading} />,
    insights: <Insights {...{ domains, filteredActivity, totalSeconds }} />,
    reports: <Reports {...{ exportCsv, exportJson, filteredActivity, filteredRequests, period }} />,
    settings: <Settings {...{ settings, setSettings, toggleTracking, clearData }} />
  };

  return <Dashboard
    activePage={activePage}
    clearData={clearData}
    customEnd={customEnd}
    customStart={customStart}
    message={message}
    onPageChange={setActivePage}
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
