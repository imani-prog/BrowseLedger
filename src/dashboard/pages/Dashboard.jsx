import React, { useEffect, useMemo, useState } from "react";
import {
  Activity, Clock3, Globe2, MousePointerClick, Download, Search,
  CalendarDays, ShieldCheck, RefreshCw, Trash2, Pause, Play,
  ExternalLink, ChevronDown, Database, Eye, Wifi, BarChart3,
  ListFilter, Network, ShieldAlert, Cpu, Lightbulb, FileText, Settings
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip,
  XAxis, YAxis, BarChart, Bar
} from "recharts";
import { clearAllRecords, getAllRecords, getSettings, saveSettings } from "../../lib/db.js";

const DAY = 86400000;
const formatDuration = (seconds) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
};
const formatBytes = (bytes) => {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes, index = 0;
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index++; }
  return `${value.toFixed(index ? 1 : 0)} ${units[index]}`;
};
const dayKey = (timestamp) => new Date(timestamp).toLocaleDateString("en-CA");
const domainTitle = (domain) => domain || "Unknown site";

function getRange(period, customStart, customEnd) {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  if (period === "custom") {
    return {
      start: customStart ? new Date(`${customStart}T00:00:00`).getTime() : end - 7 * DAY,
      end: customEnd ? new Date(`${customEnd}T23:59:59.999`).getTime() : end
    };
  }
  if (period === "yesterday") {
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return { start: todayStart - DAY, end: todayStart };
  }
  if (period === "this-week") {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const mondayOffset = (today.getDay() + 6) % 7;
    return { start: today.getTime() - mondayOffset * DAY, end };
  }
  if (period === "last-week") {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const mondayOffset = (today.getDay() + 6) % 7;
    const thisWeekStart = today.getTime() - mondayOffset * DAY;
    return { start: thisWeekStart - 7 * DAY, end: thisWeekStart };
  }
  if (period === "this-month") {
    return { start: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), end };
  }
  if (period === "last-month") {
    return {
      start: new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(),
      end: new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    };
  }
  const days = period === "today" ? 1 : period === "7d" ? 7 : period === "14d" ? 14 : period === "30d" ? 30 : period === "90d" ? 90 : period === "365d" ? 365 : 7;
  return { start: end - days * DAY, end };
}

function StatCard({ icon: Icon, label, value, note }) {
  return <div className="stat-card">
    <div className="stat-top"><span>{label}</span><span className="stat-icon"><Icon size={18} /></span></div>
    <div className="stat-value">{value}</div>
    <div className="stat-note">{note}</div>
  </div>;
}

export default function Dashboard() {
  const today = dayKey(Date.now());
  const [period, setPeriod] = useState("7d");
  const [activePage, setActivePage] = useState("overview");
  const [customStart, setCustomStart] = useState(dayKey(Date.now() - 6 * DAY));
  const [customEnd, setCustomEnd] = useState(today);
  const [activity, setActivity] = useState([]);
  const [requests, setRequests] = useState([]);
  const [settings, setSettings] = useState({ trackingEnabled: true, excludedDomains: [], retentionDays: 365 });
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

  useEffect(() => { refresh(); }, []);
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
      current.lastVisit = Math.max(current.lastVisit, item.startedAt || 0);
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

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Activity size={21} /></div><div><strong>BrowseLedger</strong><small>Browser insights</small></div></div>
      <div className="side-label">WORKSPACE</div>
      {[
        ["overview", "Overview", Activity],
        ["websites", "Websites", Globe2],
        ["activity", "Browsing activity", MousePointerClick],
        ["time", "Time analytics", BarChart3],
        ["network", "Network usage", Wifi],
        ["ads", "Ads & trackers", ShieldAlert],
        ["resources", "Browser resources", Cpu],
        ["insights", "Insights", Lightbulb],
        ["reports", "Reports", FileText],
        ["settings", "Settings", Settings]
      ].map(([page, label, Icon]) =>
        <button key={page} className={`nav-item ${activePage === page ? "active" : ""}`} onClick={() => setActivePage(page)}>
          <Icon size={17} /> {label}
        </button>
      )}
      <div className="sidebar-bottom">
        <div className="privacy-card"><ShieldCheck size={19} /><strong>Your data stays here</strong><p>Activity records are stored locally in this browser.</p></div>
        <div className="version">BrowseLedger v0.1.0</div>
      </div>
    </aside>

    <main className="main-content">
      <header className="topbar">
        <div><div className="eyebrow">YOUR BROWSER, UNDERSTOOD</div><h1>{pageTitle(activePage)}</h1><p className="subtitle">{pageSubtitle(activePage)}</p></div>
        <div className="top-actions">
          <button className={`button ${settings.trackingEnabled ? "button-muted" : "button-primary"}`} onClick={toggleTracking}>
            {settings.trackingEnabled ? <Pause size={16} /> : <Play size={16} />}
            {settings.trackingEnabled ? "Pause tracking" : "Resume tracking"}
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

      {activePage === "overview" && <section className="stats-grid">
        <StatCard icon={Clock3} label="Time on websites" value={formatDuration(totalSeconds)} note="Tracked active-tab time" />
        <StatCard icon={Globe2} label="Unique websites" value={uniqueSites.toLocaleString()} note="Domains with recorded activity" />
        <StatCard icon={MousePointerClick} label="Recorded visits" value={totalVisits.toLocaleString()} note="Tracked tab activity segments" />
        <StatCard icon={Download} label="Observed response bytes" value={formatBytes(requestBytes)} note="Partial network estimate" />
      </section>}

      {activePage === "overview" && <section className="content-grid">
        <div className="panel chart-panel">
          <div className="panel-heading"><div><h2>Browsing time</h2><p>Time recorded per day</p></div><span className="panel-chip"><Clock3 size={14} /> Minutes</span></div>
          {chartData.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 12, right: 10, left: -16, bottom: 0 }}>
              <defs><linearGradient id="timeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6c8cff" stopOpacity={0.28} /><stop offset="95%" stopColor="#6c8cff" stopOpacity={0.01} /></linearGradient></defs>
              <CartesianGrid stroke="#263246" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: "#8c9ab0", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "#8c9ab0", fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: "#172235", border: "1px solid #2b3a51", borderRadius: 10, color: "#eef3ff" }} />
              <Area type="monotone" dataKey="minutes" stroke="#7895ff" strokeWidth={2.5} fill="url(#timeFill)" />
            </AreaChart>
          </ResponsiveContainer></div> : <EmptyState text="No browsing activity recorded for this period yet." />}
        </div>
        <div className="panel chart-panel">
          <div className="panel-heading"><div><h2>Active hours</h2><p>When browsing activity was recorded</p></div><span className="panel-chip">24 hours</span></div>
          <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourlyData} margin={{ top: 12, right: 4, left: -24, bottom: 0 }}>
              <CartesianGrid stroke="#263246" vertical={false} />
              <XAxis dataKey="hour" interval={5} tick={{ fill: "#8c9ab0", fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: "#8c9ab0", fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: "#172235", border: "1px solid #2b3a51", borderRadius: 10, color: "#eef3ff" }} />
              <Bar dataKey="visits" fill="#43b9a6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer></div>
        </div>
      </section>}

      {["overview", "websites"].includes(activePage) && <section className="panel websites-panel" id="websites">
        <div className="panel-heading websites-heading">
          <div><h2>Websites</h2><p>Domains with tracked activity in this date range</p></div>
          <button className="button button-muted export-button" onClick={exportCsv}><Download size={15} /> Export CSV</button>
        </div>
        <div className="table-tools">
          <div className="search-box"><Search size={16} /><input placeholder="Search websites…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          <label className="sort-select">Sort by <select value={sort} onChange={(event) => setSort(event.target.value)}><option value="time">Time spent</option><option value="visits">Visits</option></select><ChevronDown size={14} /></label>
        </div>
        <div className="table-wrap">
          <table><thead><tr><th>WEBSITE</th><th>TIME SPENT</th><th>VISITS</th><th>LAST ACTIVE</th></tr></thead>
            <tbody>{visibleDomains.map((item) => <tr key={item.domain}>
              <td><div className="domain-cell"><span className="domain-favicon">{item.domain?.[0]?.toUpperCase() || "?"}</span><strong>{domainTitle(item.domain)}</strong></div></td>
              <td className="numeric">{formatDuration(item.seconds)}</td><td className="numeric">{item.visits}</td><td>{item.lastVisit ? new Date(item.lastVisit).toLocaleString() : "—"}</td>
            </tr>)}</tbody>
          </table>
          {!visibleDomains.length && <EmptyState text={loading ? "Loading activity…" : "No websites match this range or search."} />}
        </div>
      </section>}

      {["overview", "network"].includes(activePage) && <section className="panel network-panel" id="network">
        <div className="panel-heading"><div><h2>Network activity</h2><p>Requests observed by the extension</p></div><span className="panel-chip"><Database size={14} /> {filteredRequests.length} requests</span></div>
        <div className="network-summary">
          <div><span>Known response bytes</span><strong>{formatBytes(requestBytes)}</strong></div>
          <div><span>Observed requests</span><strong>{filteredRequests.length.toLocaleString()}</strong></div>
          <div><span>Largest recorded resource type</span><strong>{getLargestType(filteredRequests)}</strong></div>
        </div>
        <p className="fine-print">Network figures are estimates. Content-Length is often absent, compressed or cached transfers may not be represented, and request records do not equal total device data usage.</p>
      </section>}

      {activePage === "activity" && <section className="panel websites-panel">
        <div className="panel-heading"><div><h2>Browsing timeline</h2><p>Chronological active-tab activity</p></div><span className="panel-chip">{filteredActivity.length} visits</span></div>
        <div className="table-wrap activity-table">
          <table><thead><tr><th>PAGE</th><th>DOMAIN</th><th>TIME</th><th>DURATION</th></tr></thead>
            <tbody>{[...filteredActivity].sort((a, b) => b.startedAt - a.startedAt).map((item) =>
              <tr key={item.id || `${item.startedAt}-${item.domain}`}><td>{item.title || domainTitle(item.domain)}</td><td>{item.domain}</td><td>{new Date(item.startedAt).toLocaleString()}</td><td className="numeric">{formatDuration(item.durationSeconds || 0)}</td></tr>
            )}</tbody>
          </table>
          {!filteredActivity.length && <EmptyState text="No browsing activity recorded for this range." />}
        </div>
      </section>}

      {activePage === "time" && <>
        <section className="stats-grid">
          <StatCard icon={Clock3} label="Active time" value={formatDuration(totalSeconds)} note="Selected date range" />
          <StatCard icon={CalendarDays} label="Average per visit" value={formatDuration(totalVisits ? totalSeconds / totalVisits : 0)} note="Estimated segment duration" />
          <StatCard icon={BarChart3} label="Most active hour" value={getMostActiveHour(hourlyData)} note="Based on recorded visits" />
          <StatCard icon={Globe2} label="Top website" value={domains[0]?.domain || "—"} note={domains[0] ? formatDuration(domains[0].seconds) : "No activity"} />
        </section>
        <section className="panel chart-panel"><div className="panel-heading"><div><h2>Hourly distribution</h2><p>Recorded visits by hour of day</p></div></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={hourlyData}><CartesianGrid stroke="#263246" vertical={false}/><XAxis dataKey="hour" interval={5} tick={{ fill: "#8c9ab0", fontSize: 10 }} axisLine={false} tickLine={false}/><YAxis allowDecimals={false} tick={{ fill: "#8c9ab0", fontSize: 10 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ background: "#172235", border: "1px solid #2b3a51", borderRadius: 10, color: "#eef3ff" }}/><Bar dataKey="visits" fill="#7895ff" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div></section>
      </>}

      {activePage === "ads" && <section className="panel websites-panel">
        <div className="stats-grid page-stats">
          <StatCard icon={ShieldAlert} label="Advertising requests" value={classifiedRequests.filter((item) => item.classification === "Advertising").length.toLocaleString()} note="Detected by domain patterns" />
          <StatCard icon={ShieldCheck} label="Tracker requests" value={classifiedRequests.filter((item) => item.classification === "Tracking").length.toLocaleString()} note="Not confirmed impressions" />
          <StatCard icon={Database} label="Total classified" value={classifiedRequests.filter((item) => item.classification !== "Normal").length.toLocaleString()} note="Heuristic local detection" />
        </div>
        <div className="table-wrap">
          <table><thead><tr><th>REQUEST DOMAIN</th><th>CLASSIFICATION</th><th>RESOURCE</th><th>TIME</th></tr></thead>
            <tbody>{classifiedRequests.filter((item) => item.classification !== "Normal").sort((a,b) => b.startedAt-a.startedAt).slice(0,200).map((item) =>
              <tr key={item.id || `${item.startedAt}-${item.url}`}><td>{getRequestDomain(item.url)}</td><td>{item.classification}</td><td>{item.resourceType || "other"}</td><td>{new Date(item.startedAt).toLocaleString()}</td></tr>
            )}</tbody>
          </table>
          {!classifiedRequests.some((item) => item.classification !== "Normal") && <EmptyState text="No advertising or tracking requests detected in this range." />}
        </div>
        <p className="fine-print">These are heuristic request detections, not confirmed ad impressions or proof of successful tracking.</p>
      </section>}

      {activePage === "resources" && <section className="panel websites-panel">
        <div className="panel-heading"><div><h2>Browser resources</h2><p>Measurement scope and availability</p></div><span className="panel-chip"><Cpu size={14}/> Not available</span></div>
        <div className="network-summary resource-summary">
          <div><span>Browser memory</span><strong>Not available</strong></div>
          <div><span>Process memory</span><strong>Not available</strong></div>
          <div><span>Tab count</span><strong>{loading ? "…" : "Not available"}</strong></div>
        </div>
        <p className="fine-print">Standard Chrome extension APIs do not provide reliable per-site memory data. This page does not invent website-specific resource usage.</p>
      </section>}

      {activePage === "insights" && <section className="insights-grid">
        {buildInsights(domains, filteredActivity, totalSeconds).map((insight, index) =>
          <div className="insight-card" key={index}><Lightbulb size={18}/><div><strong>{insight.title}</strong><p>{insight.text}</p></div></div>
        )}
      </section>}

      {activePage === "reports" && <section className="panel websites-panel">
        <div className="panel-heading"><div><h2>Reports and exports</h2><p>Generated locally from the selected date range</p></div></div>
        <div className="report-actions">
          <button className="button button-muted" onClick={exportCsv}><Download size={15}/> Export website CSV</button>
          <button className="button button-primary" onClick={() => exportJson(filteredActivity, filteredRequests, period)}>Export JSON report</button>
        </div>
        <p className="fine-print">Exports can include page titles and URLs. Review them before sharing.</p>
      </section>}

      {activePage === "settings" && <section className="panel websites-panel">
        <div className="panel-heading"><div><h2>Tracking and privacy</h2><p>Local-only data controls</p></div></div>
        <div className="settings-list">
          <div><span><strong>Tracking</strong><small>Record active-tab time and supported network requests</small></span><button className="button button-muted" onClick={toggleTracking}>{settings.trackingEnabled ? "Pause" : "Resume"}</button></div>
          <label><span><strong>Data retention</strong><small>New records automatically expire after this period</small></span><select value={settings.retentionDays || 365} onChange={async (event) => { const next = { ...settings, retentionDays: Number(event.target.value) }; await saveSettings(next); setSettings(next); }}><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option><option value={180}>180 days</option><option value={365}>365 days</option><option value={0}>Keep indefinitely</option></select></label>
          <div><span><strong>Clear local data</strong><small>Delete every activity and network record</small></span><button className="button danger-button" onClick={clearData}><Trash2 size={15}/> Clear data</button></div>
        </div>
      </section>}

      <section className="limitations">
        <ShieldCheck size={18} /><div><strong>Privacy and measurement notes</strong><p>BrowseLedger stores data on this device. Time is estimated from the active tab while the browser window is focused; it cannot know whether you are looking at the page. Historical browser history can provide visit timestamps, but cannot reconstruct past time spent. Per-site memory and confirmed ad impressions are not available through standard Chrome extension APIs.</p></div>
        <button className="button danger-button" onClick={clearData}><Trash2 size={15} /> Clear local data</button>
      </section>
      <footer>BrowseLedger · Local-first browser analytics · <a href="https://developer.chrome.com/docs/extensions/" target="_blank" rel="noreferrer">Chrome extension APIs <ExternalLink size={11} /></a></footer>
    </main>
  </div>;
}

function rangeLabel(period) {
  return {
    today: "Today",
    yesterday: "Yesterday",
    "7d": "7D",
    "14d": "14D",
    "30d": "30D",
    "90d": "90D",
    "this-week": "This week",
    "last-week": "Last week",
    "this-month": "This month",
    "last-month": "Last month",
    custom: "Custom range"
  }[period];
}

function pageTitle(page) {
  return {
    overview: "Overview",
    websites: "Websites",
    activity: "Browsing activity",
    time: "Time analytics",
    network: "Network usage",
    ads: "Ads & trackers",
    resources: "Browser resources",
    insights: "Insights",
    reports: "Reports",
    settings: "Settings"
  }[page] || "Overview";
}

function pageSubtitle(page) {
  return {
    overview: "A clear picture of how you spend time online.",
    websites: "Explore domains, visits, and time spent.",
    activity: "Review enriched, chronological browsing activity.",
    time: "Understand your daily and hourly browsing patterns.",
    network: "Review estimated observed network response sizes.",
    ads: "Inspect heuristic advertising and tracker detections.",
    resources: "See which browser resource measurements are available.",
    insights: "Turn browsing patterns into useful observations.",
    reports: "Export local BrowseLedger analytics.",
    settings: "Control tracking, retention, and local data."
  }[page];
}

function getMostActiveHour(hourlyData) {
  const busiest = hourlyData.reduce((best, item) => item.visits > best.visits ? item : best, hourlyData[0]);
  return busiest.visits ? busiest.hour : "—";
}

function getRequestDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Unknown";
  }
}

function classifyRequest(record) {
  const text = `${getRequestDomain(record.url)} ${record.url || ""}`.toLowerCase();
  const advertising = [
    "doubleclick", "googlesyndication", "googleadservices", "adnxs", "advert", "adsystem",
    "criteo", "taboola", "outbrain", "pubmatic", "rubiconproject"
  ];
  const tracking = [
    "google-analytics", "analytics", "segment.", "mixpanel", "hotjar", "sentry",
    "facebook.net", "connect.facebook", "clarity.ms", "newrelic", "datadoghq"
  ];
  if (advertising.some((pattern) => text.includes(pattern))) return "Advertising";
  if (tracking.some((pattern) => text.includes(pattern))) return "Tracking";
  return "Normal";
}

function buildInsights(domains, activity, totalSeconds) {
  if (!activity.length) {
    return [{ title: "No activity in this range", text: "BrowseLedger has no tracked active-tab segments to analyze yet." }];
  }
  const top = domains[0];
  const hourCounts = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    count: activity.filter((item) => new Date(item.startedAt).getHours() === hour).length
  }));
  const busiest = hourCounts.reduce((best, item) => item.count > best.count ? item : best, hourCounts[0]);
  return [
    {
      title: top ? `${top.domain} is your top domain` : "Top domain unavailable",
      text: top ? `You spent ${formatDuration(top.seconds)} across ${top.visits} recorded segment${top.visits === 1 ? "" : "s"}.` : "No domain data is available."
    },
    {
      title: `${busiest.count ? `${String(busiest.hour).padStart(2, "0")}:00` : "No hour"} was the most active`,
      text: busiest.count ? `${busiest.count} recorded activity segment${busiest.count === 1 ? "" : "s"} began during this hour.` : "No activity segments were available."
    },
    {
      title: "Estimated total active time",
      text: `${formatDuration(totalSeconds)} was recorded across ${activity.length} active-tab segment${activity.length === 1 ? "" : "s"}. This is not verified attention time.`
    }
  ];
}

function getLargestType(records) {
  if (!records.length) return "—";
  const totals = {};
  records.forEach((record) => { totals[record.resourceType] = (totals[record.resourceType] || 0) + 1; });
  return Object.entries(totals).sort((a, b) => b[1] - a[1])[0][0];
}

function EmptyState({ text }) {
  return <div className="empty-state"><Eye size={22} /><span>{text}</span></div>;
}
