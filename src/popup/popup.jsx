import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, Clock3, Download, ExternalLink, Globe2, Moon, Pause, Play, RefreshCw, Sun } from "lucide-react";
import { getAllRecords, getSettings, saveSettings } from "../lib/db.js";
import brandLogo from "../Assets/browseledger-logo.png";
import "../index.css";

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
  return <div data-theme={settings.theme} className={`group w-[340px] min-w-[340px] p-[14px_19px] [font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe_UI',sans-serif] [font-synthesis:none] [text-rendering:optimizeLegibility] ${settings.theme === "dark" ? "bg-[#101a2a] text-[#edf2fb]" : "bg-white text-[#1f2937]"}`}>
    <div className="flex items-center gap-[11px] pb-[18px]">
      <div className="grid size-[37px] place-items-center rounded-[11px]"><img className="size-[29px] object-contain" src={brandLogo} alt="" /></div>
      <div><strong className="block text-[15px] tracking-[-0.3px]">BrowseLedger</strong><small className="mt-[3px] block text-[13px] text-[#8190a8] group-data-[theme=light]:text-[#6b7280]">Today · {dateLabel}</small></div>
      <button className="ml-auto inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#2a3a51] bg-[#172438] p-[7px] text-[13px] font-[650] text-[#c4d0e2] hover:bg-[#20314a] disabled:cursor-default group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#374151] group-data-[theme=light]:hover:bg-[#f3f4f6]" onClick={refresh} disabled={loading} aria-label="Refresh summary" title="Refresh summary"><RefreshCw size={15} /></button>
    </div>
    <div className="flex items-center gap-[7px] rounded-[7px] bg-[#172438] px-[11px] py-2 text-xs text-[#9eacc0] group-data-[theme=light]:bg-[#f3f4f6] group-data-[theme=light]:text-[#4b5563]"><span className={`size-[7px] rounded-full ${settings.trackingEnabled ? "bg-[#4fc5a7] shadow-[0_0_0_3px_#4fc5a71c]" : "bg-[#e0a45c] shadow-[0_0_0_3px_#e0a45c1c]"}`} />{settings.trackingEnabled ? "Tracking is on" : "Tracking is paused"}</div>
    <div className="my-3 grid grid-cols-2 gap-[10px]">
      <div className="grid min-w-0 gap-[5px] rounded-lg border border-[#29384e] bg-[#172438] p-[8px_10px] text-[#8ea5d2] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-[#f9fafb] group-data-[theme=light]:text-[#4667b2]"><Clock3 size={17} /><span className="text-[11px] text-[#8494ac] group-data-[theme=light]:text-[#6b7280]">Active time</span><strong className="text-lg text-[#edf2fb] group-data-[theme=light]:text-[#1f2937]">{loading ? "…" : durationLabel}</strong></div>
      <div className="grid min-w-0 gap-[5px] rounded-lg border border-[#29384e] bg-[#172438] p-[8px_10px] text-[#8ea5d2] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-[#f9fafb] group-data-[theme=light]:text-[#4667b2]"><Globe2 size={17} /><span className="text-[11px] text-[#8494ac] group-data-[theme=light]:text-[#6b7280]">Unique websites</span><strong className="text-lg text-[#edf2fb] group-data-[theme=light]:text-[#1f2937]">{loading ? "…" : uniqueSites.toLocaleString()}</strong></div>
      <div className="grid min-w-0 gap-[5px] rounded-lg border border-[#29384e] bg-[#172438] p-[8px_10px] text-[#8ea5d2] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-[#f9fafb] group-data-[theme=light]:text-[#4667b2]"><Activity size={17} /><span className="text-[11px] text-[#8494ac] group-data-[theme=light]:text-[#6b7280]">Activity segments</span><strong className="text-lg text-[#edf2fb] group-data-[theme=light]:text-[#1f2937]">{loading ? "…" : todayActivity.length.toLocaleString()}</strong></div>
      <div className="grid min-w-0 gap-[5px] rounded-lg border border-[#29384e] bg-[#172438] p-[8px_10px] text-[#8ea5d2] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-[#f9fafb] group-data-[theme=light]:text-[#4667b2]"><Download size={17} /><span className="text-[11px] text-[#8494ac] group-data-[theme=light]:text-[#6b7280]">Network requests</span><strong className="text-lg text-[#edf2fb] group-data-[theme=light]:text-[#1f2937]">{loading ? "…" : todayRequests.length.toLocaleString()}</strong></div>
    </div>
    <div className="mb-3 grid grid-cols-2 gap-[10px]">
      <div className="flex min-w-0 flex-col gap-[5px] rounded-lg border border-[#29384e] bg-[#172438] p-[8px_10px] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-[#f9fafb]"><span className="text-[11px] text-[#8494ac] group-data-[theme=light]:text-[#6b7280]">Top website by tracked time</span><strong className="overflow-hidden text-ellipsis whitespace-nowrap text-xs text-[#edf2fb] group-data-[theme=light]:text-[#1f2937]" title={topSite?.domain || ""}>{loading ? "…" : topSite?.domain || "No activity yet"}</strong><small className="text-[11px] text-[#8494ac] group-data-[theme=light]:text-[#6b7280]">{loading ? "Loading summary…" : topSite ? `${formatDuration(topSite.seconds)} today` : "No tracked website today"}</small></div>
      <div className="flex min-w-0 flex-col gap-[5px] rounded-lg border border-[#29384e] bg-[#172438] p-[8px_10px] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-[#f9fafb]"><span className="text-[11px] text-[#8494ac] group-data-[theme=light]:text-[#6b7280]">Observed response bytes</span><strong className="overflow-hidden text-ellipsis whitespace-nowrap text-xs text-[#edf2fb] group-data-[theme=light]:text-[#1f2937]">{loading ? "…" : bytesLabel}</strong><small className="text-[11px] text-[#8494ac] group-data-[theme=light]:text-[#6b7280]">Partial network estimate</small></div>
    </div>
    {error && <div className="mb-[10px] rounded-[7px] border border-[#70404b] bg-[#351f29] px-[11px] py-[9px] text-[10px] text-[#ffc6c6]" role="alert">{error}</div>}
    <button className="mt-[7px] inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-transparent bg-[#5878ec] px-3 py-2 text-[13px] font-[650] text-white shadow-[0_4px_14px_#5878ec30] hover:bg-[#6b88f2]" onClick={openDashboard}>Open full dashboard <ExternalLink size={15} /></button>
    <button className="mt-[7px] inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#2a3a51] bg-[#172438] px-3 py-2 text-[13px] font-[650] text-[#c4d0e2] hover:bg-[#20314a] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#374151] group-data-[theme=light]:hover:bg-[#f3f4f6]" onClick={toggle}>{settings.trackingEnabled ? <Pause size={15} /> : <Play size={15} />}{settings.trackingEnabled ? "Pause tracking" : "Resume tracking"}</button>
    <button className="mt-[7px] inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#2a3a51] bg-[#172438] px-3 py-2 text-[13px] font-[650] text-[#c4d0e2] hover:bg-[#20314a] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#374151] group-data-[theme=light]:hover:bg-[#f3f4f6]" onClick={toggleTheme} aria-label={`Switch to ${settings.theme === "dark" ? "light" : "dark"} mode`}>
      {settings.theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
      {settings.theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
    <p className="mt-[10px] mb-0 text-center text-[10px] leading-[1.5] text-[#71829a] group-data-[theme=light]:text-[#6b7280]">Active time is estimated from focused-tab activity and updates about once per minute. Network bytes are partial estimates.</p>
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
