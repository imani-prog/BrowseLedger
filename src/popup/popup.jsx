import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, Clock3, Download, ExternalLink, Globe2, Moon, Pause, Play, RefreshCw, Sun } from "lucide-react";
import { getAllRecords, getSettings, saveSettings } from "../lib/db.js";
import brandLogo from "../Assets/browseledger-logo.png";
import "../styles.css";

function Popup() {
  const [activityRecords, setActivityRecords] = useState([]);
  const [requestRecords, setRequestRecords] = useState([]);
  const [settings, setSettings] = useState({ trackingEnabled: true, theme: "light" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [activity, requests, prefs] = await Promise.all([
        getAllRecords("activity"), getAllRecords("requests"), getSettings()
      ]);
      setActivityRecords(activity);
      setRequestRecords(requests);
      setSettings(prefs);
      setError("");
    } catch (loadError) {
      setError(`Could not load summary: ${loadError.message}`);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => clearInterval(timer);
  }, [refresh]);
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
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const tomorrowStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime();
  const todayActivity = useMemo(() => activityRecords.map((item) => {
    const start = Math.max(item.startedAt, todayStart);
    const end = Math.min(item.endedAt, tomorrowStart);
    return { ...item, todaySeconds: end > start ? Math.round((end - start) / 1000) : 0 };
  }).filter((item) => item.todaySeconds > 0), [activityRecords, todayStart, tomorrowStart]);
  const seconds = todayActivity.reduce((sum, item) => sum + item.todaySeconds, 0);
  const topSite = useMemo(() => {
    const totals = new Map();
    todayActivity.forEach((item) => {
      const total = totals.get(item.domain) || { domain: item.domain, seconds: 0, segments: 0 };
      total.seconds += item.todaySeconds;
      total.segments += 1;
      totals.set(item.domain, total);
    });
    return [...totals.values()].sort((a, b) => b.seconds - a.seconds)[0] || null;
  }, [todayActivity]);
  const todayRequests = requestRecords.filter((item) => item.startedAt >= todayStart && item.startedAt < tomorrowStart);
  const responseBytes = todayRequests.reduce((sum, item) => sum + (item.bytes || 0), 0);
  const uniqueSites = new Set(todayActivity.map((item) => item.domain)).size;
  const dateLabel = today.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  async function toggle() {
    const next = { ...settings, trackingEnabled: !settings.trackingEnabled };
    await saveSettings(next);
    setSettings(next);
  }
  async function toggleTheme() {
    const next = { ...settings, theme: settings.theme === "dark" ? "light" : "dark" };
    await saveSettings(next);
    setSettings(next);
  }
  function openDashboard() {
    chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
    window.close();
  }
  const durationLabel = formatDuration(seconds);
  const bytesLabel = formatBytes(responseBytes);
  return <div className="popup-shell">
    <div className="popup-brand">
      <div className="brand-mark"><img className="brand-logo" src={brandLogo} alt="" /></div>
      <div><strong>BrowseLedger</strong><small>Today · {dateLabel}</small></div>
      <button className="button button-muted popup-refresh" onClick={refresh} disabled={loading} aria-label="Refresh summary" title="Refresh summary"><RefreshCw size={15} /></button>
    </div>
    <div className="popup-status"><span className={`status-dot ${settings.trackingEnabled ? "" : "paused"}`} />{settings.trackingEnabled ? "Tracking is on" : "Tracking is paused"}</div>
    <div className="popup-stats">
      <div><Clock3 size={17} /><span>Active time</span><strong>{loading ? "…" : durationLabel}</strong></div>
      <div><Globe2 size={17} /><span>Unique websites</span><strong>{loading ? "…" : uniqueSites.toLocaleString()}</strong></div>
      <div><Activity size={17} /><span>Activity segments</span><strong>{loading ? "…" : todayActivity.length.toLocaleString()}</strong></div>
      <div><Download size={17} /><span>Network requests</span><strong>{loading ? "…" : todayRequests.length.toLocaleString()}</strong></div>
    </div>
    <div className="popup-highlights">
      <div className="popup-highlight"><span>Top website by tracked time</span><strong title={topSite?.domain || ""}>{loading ? "…" : topSite?.domain || "No activity yet"}</strong><small>{loading ? "Loading summary…" : topSite ? `${formatDuration(topSite.seconds)} today` : "No tracked website today"}</small></div>
      <div className="popup-highlight"><span>Observed response bytes</span><strong>{loading ? "…" : bytesLabel}</strong><small>Partial network estimate</small></div>
    </div>
    {error && <div className="popup-error" role="alert">{error}</div>}
    <button className="button button-primary popup-action" onClick={openDashboard}>Open full dashboard <ExternalLink size={15} /></button>
    <button className="button button-muted popup-action" onClick={toggle}>{settings.trackingEnabled ? <Pause size={15} /> : <Play size={15} />}{settings.trackingEnabled ? "Pause tracking" : "Resume tracking"}</button>
    <button className="button button-muted popup-action theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${settings.theme === "dark" ? "light" : "dark"} mode`}>
      {settings.theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
      {settings.theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
    <p className="popup-footnote">Active time is estimated from focused-tab activity and updates about once per minute. Network bytes are partial estimates.</p>
  </div>;
}

function formatDuration(seconds) {
  const totalSeconds = Math.max(0, Math.round(seconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;
  if (hours) return `${hours}h ${minutes}m ${remainingSeconds}s`;
  if (minutes) return `${minutes}m ${remainingSeconds}s`;
  return `${remainingSeconds}s`;
}

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes, index = 0;
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index++; }
  return `${value.toFixed(index ? 1 : 0)} ${units[index]}`;
}

createRoot(document.getElementById("root")).render(<Popup />);
