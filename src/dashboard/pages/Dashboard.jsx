import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDays, ExternalLink, Moon, Pause, Play, RefreshCw, Sun,
  ShieldCheck, Trash2
} from "lucide-react";
import { clearAllRecords, getAllRecords, getSettings, saveSettings } from "../../lib/db.js";
import Sidebar from "../Sidebar.jsx";
import {
  classifyRequest, dayKey, getRange, pageTitle, rangeLabel
} from "../dashboardUtils.js";
import AdsTrackers from "./AdsTrackers.jsx";
import BrowserResources from "./BrowserResources.jsx";
import BrowsingActivity from "./BrowsingActivity.jsx";
import Insights from "./Insights.jsx";
import NetworkUsage from "./NetworkUsage.jsx";
import Overview from "./Overview.jsx";
import Reports from "./Reports.jsx";
import Settings from "./Settings.jsx";
import TimeAnalytics from "./TimeAnalytics.jsx";
import Websites from "./Websites.jsx";

const DAY = 86400000;

export default function Dashboard() {
  const today = dayKey(Date.now());
  const [period, setPeriod] = useState("7d");
  const [activePage, setActivePage] = useState("overview");
  const [customStart, setCustomStart] = useState(dayKey(Date.now() - 6 * DAY));
  const [customEnd, setCustomEnd] = useState(today);
  const [activity, setActivity] = useState([]);
  const [requests, setRequests] = useState([]);
  const [settings, setSettings] = useState({ trackingEnabled: true, excludedDomains: [], retentionDays: 365, theme: "light" });
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("time");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const [a, r, s] = await Promise.all([
        getAllRecords("activity"), getAllRecords("requests"), getSettings()
      ]);
      setActivity(a);
      setRequests(r);
      setSettings(s);
    } catch (error) {
      setMessage(`Could not load local data: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function toggleTheme() {
    const next = { ...settings, theme: settings.theme === "dark" ? "light" : "dark" };
    await saveSettings(next);
    setSettings(next);
  }

  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme === "dark" ? "dark" : "light";
  }, [settings.theme]);
  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return undefined;
    const syncSettings = (changes, areaName) => {
      if (areaName !== "local" || !changes.browseledgerSettings?.newValue) return;
      setSettings((current) => ({ ...current, ...changes.browseledgerSettings.newValue }));
    };
    chrome.storage.onChanged.addListener(syncSettings);
    return () => chrome.storage.onChanged.removeListener(syncSettings);
  }, []);
  useEffect(() => {
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, []);

  const range = getRange(period, customStart, customEnd);
  const filteredActivity = useMemo(
    () => activity.filter((item) => item.startedAt < range.end && item.endedAt > range.start),
    [activity, range.start, range.end]
  );
  const filteredRequests = useMemo(
    () => requests.filter((item) => item.startedAt >= range.start && item.startedAt <= range.end),
    [requests, range.start, range.end]
  );
  const classifiedRequests = useMemo(
    () => filteredRequests.map((item) => ({ ...item, classification: classifyRequest(item) })),
    [filteredRequests]
  );

  const domains = useMemo(() => {
    const map = new Map();
    filteredActivity.forEach((item) => {
      const current = map.get(item.domain) || { domain: item.domain, seconds: 0, visits: 0, lastVisit: 0 };
      current.seconds += item.durationSeconds || 0;
      current.visits += 1;
      if ((item.startedAt || 0) >= current.lastVisit) {
        current.lastVisit = item.startedAt || 0;
        current.url = item.url;
      }
      map.set(item.domain, current);
    });
    return [...map.values()].sort((a, b) => sort === "visits" ? b.visits - a.visits : b.seconds - a.seconds);
  }, [filteredActivity, sort]);

  const totalSeconds = filteredActivity.reduce((sum, item) => sum + (item.durationSeconds || 0), 0);
  const totalVisits = filteredActivity.length;
  const uniqueSites = new Set(filteredActivity.map((item) => item.domain)).size;
  const requestBytes = filteredRequests.reduce((sum, item) => sum + (item.bytes || 0), 0);
  const chartData = useMemo(() => {
    const map = new Map();
    filteredActivity.forEach((item) => {
      const key = dayKey(item.startedAt);
      map.set(key, (map.get(key) || 0) + (item.durationSeconds || 0));
    });
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, seconds]) => ({
      date: new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      minutes: Math.round(seconds / 60)
    }));
  }, [filteredActivity]);
  const hourlyData = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, hour) => ({ hour: `${String(hour).padStart(2, "0")}:00`, visits: 0 }));
    filteredActivity.forEach((item) => { hours[new Date(item.startedAt).getHours()].visits += 1; });
    return hours;
  }, [filteredActivity]);
  const visibleDomains = domains.filter((item) => item.domain.toLowerCase().includes(query.toLowerCase()));

  async function toggleTracking() {
    const next = { ...settings, trackingEnabled: !settings.trackingEnabled };
    await saveSettings(next);
    setSettings(next);
    setMessage(next.trackingEnabled ? "Tracking enabled." : "Tracking paused.");
  }

  async function clearData() {
    if (!window.confirm("Delete all BrowseLedger activity and request records stored in this browser?")) return;
    await clearAllRecords();
    await refresh();
    setMessage("Local BrowseLedger data cleared.");
  }

  function exportCsv() {
    const rows = [["domain", "time_seconds", "visits", "last_visit"]];
    domains.forEach((item) => rows.push([item.domain, item.seconds, item.visits, new Date(item.lastVisit).toISOString()]));
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `browseledger-${period}-sites.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function exportJson(activityRecords, networkRecords, selectedPeriod) {
    const report = {
      generatedAt: new Date().toISOString(),
      period: selectedPeriod,
      measurementScope: "active-tab time estimates and observed network response sizes",
      activity: activityRecords,
      network: networkRecords
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `browseledger-${selectedPeriod}-report.json`;
    anchor.click();
    URL.revokeObjectURL(url);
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

  return <div className="app-shell">
    <Sidebar activePage={activePage} onPageChange={setActivePage} />
    <main className="main-content">
      <header className="topbar">
        <div><h1>{pageTitle(activePage)}</h1></div>
        <div className="top-actions">
          <button className={`button ${settings.trackingEnabled ? "button-muted" : "button-primary"}`} onClick={toggleTracking}>
            {settings.trackingEnabled ? <Pause size={16} /> : <Play size={16} />}
            {settings.trackingEnabled ? "Pause tracking" : "Resume tracking"}
          </button>
          <button className="button button-muted theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${settings.theme === "dark" ? "light" : "dark"} mode`}>
            {settings.theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            {settings.theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <button className="button button-muted" onClick={refresh}><RefreshCw size={16} /> Refresh</button>
        </div>
      </header>

      {message && <div className="notice" role="status">{message}<button onClick={() => setMessage("")}>×</button></div>}

      <section className="filter-bar">
        <div className="period-tabs">
          {["today", "yesterday", "7d", "14d", "30d", "90d", "this-week", "last-week", "this-month", "last-month", "custom"].map((item) =>
            <button key={item} className={period === item ? "period active-period" : "period"} onClick={() => setPeriod(item)}>
              {rangeLabel(item)}
            </button>
          )}
        </div>
        {period === "custom" && <div className="custom-dates">
          <label>From <input type="date" value={customStart} max={customEnd} onChange={(event) => setCustomStart(event.target.value)} /></label>
          <label>To <input type="date" value={customEnd} min={customStart} max={today} onChange={(event) => setCustomEnd(event.target.value)} /></label>
        </div>}
        <div className="range-caption"><CalendarDays size={15} /> {new Date(range.start).toLocaleDateString()} – {new Date(range.end - 1).toLocaleDateString()}</div>
      </section>

      {pageViews[activePage]}

      <section className="limitations">
        <ShieldCheck size={18} /><div><strong>Privacy and measurement notes</strong><p>BrowseLedger stores data on this device. Time is estimated from the active tab while the browser window is focused; it cannot know whether you are looking at the page. Historical browser history can provide visit timestamps, but cannot reconstruct past time spent. Per-site memory and confirmed ad impressions are not available through standard Chrome extension APIs.</p></div>
        <button className="button danger-button" onClick={clearData}><Trash2 size={15} /> Clear local data</button>
      </section>
      <footer>BrowseLedger · Local-first browser analytics · <a href="https://developer.chrome.com/docs/extensions/" target="_blank" rel="noreferrer">Chrome extension APIs <ExternalLink size={11} /></a></footer>
    </main>
  </div>;
}
