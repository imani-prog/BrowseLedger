import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, Clock3, Download, ExternalLink, Globe2, Moon, Pause, Play, RefreshCw, Sun } from "lucide-react";
import { getActivityRecordsInRange, getRequestsSummary, getSettings, updateSettings } from "../lib/db.js";
import { filterActivityInRange } from "../dashboard/utils/activityRanges.js";
import { buildActivitySessions } from "../dashboard/utils/activitySessions.js";
import { getActivitySiteDomain } from "../lib/siteDomains.js";
import { SETTINGS_KEY, normalizeSettings } from "../lib/settings.js";
import brandLogo from "../Assets/browseledger-logo.png";
import "../index.css";

function Popup() {
  const [activityRecords, setActivityRecords] = useState([]);
  const [requestSummary, setRequestSummary] = useState({ totalRequests: 0, totalBytes: 0 });
  const [settings, setSettings] = useState(() => normalizeSettings());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState(null);
  const mounted = useRef(true);
  const settingsUpdateId = useRef(0);
  const pendingSettingsUpdates = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const tomorrowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
      const [activity, summary, prefs] = await Promise.all([
        getActivityRecordsInRange(todayStart, tomorrowStart),
        getRequestsSummary(todayStart, tomorrowStart),
        getSettings()
      ]);
      setActivityRecords(activity);
      setRequestSummary(summary);
      if (pendingSettingsUpdates.current === 0) setSettings(prefs);
      setError("");
    } catch (loadError) {
      setError(`Could not load summary: ${loadError.message}`);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    let timer = null;
    const stopTimer = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const startTimer = () => {
      stopTimer();
      if (document.visibilityState === "visible") {
        timer = setInterval(refresh, 15000);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refresh();
        startTimer();
      } else {
        stopTimer();
      }
    };
    refresh();
    startTimer();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      stopTimer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refresh]);
  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return undefined;
    const syncSettings = (changes, areaName) => {
      if (areaName !== "local" || !changes[SETTINGS_KEY]?.newValue) return;
      setSettings(normalizeSettings(changes[SETTINGS_KEY].newValue));
    };
    chrome.storage.onChanged.addListener(syncSettings);
    return () => chrome.storage.onChanged.removeListener(syncSettings);
  }, []);
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const tomorrowStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime();
  const todayActivity = useMemo(
    () => filterActivityInRange(activityRecords, todayStart, tomorrowStart)
      .map((item) => ({
        ...item,
        domain: getActivitySiteDomain(item),
        todaySeconds: item.durationSeconds
      }))
      .filter((item) => item.todaySeconds > 0),
    [activityRecords, todayStart, tomorrowStart]
  );
  const todaySessions = useMemo(() => buildActivitySessions(todayActivity), [todayActivity]);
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
  const todayRequestCount = requestSummary.totalRequests || 0;
  const responseBytes = requestSummary.totalBytes || 0;
  const uniqueSites = new Set(todayActivity.map((item) => item.domain)).size;
  const dateLabel = today.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const applySettingsChange = useCallback(async ({
    optimistic,
    update,
    successMessage,
    errorPrefix
  }) => {
    const updateId = ++settingsUpdateId.current;
    pendingSettingsUpdates.current += 1;
    const previousSettings = settings;
    setSettings(optimistic);

    try {
      const saved = await updateSettings(update);
      if (mounted.current && updateId === settingsUpdateId.current) {
        setSettings(saved);
        setFeedback({
          tone: "success",
          text: typeof successMessage === "function" ? successMessage(saved) : successMessage
        });
      }
      return saved;
    } catch (changeError) {
      if (mounted.current && updateId === settingsUpdateId.current) {
        try {
          const persistedSettings = await getSettings();
          if (mounted.current && updateId === settingsUpdateId.current) setSettings(persistedSettings);
        } catch {
          if (mounted.current && updateId === settingsUpdateId.current) setSettings(previousSettings);
        }
        setFeedback({
          tone: "error",
          text: `${errorPrefix}: ${changeError?.message || String(changeError)}`
        });
      }
      return null;
    } finally {
      pendingSettingsUpdates.current = Math.max(0, pendingSettingsUpdates.current - 1);
    }
  }, [settings]);

  const toggle = useCallback(() => applySettingsChange({
    optimistic: (current) => ({ ...current, trackingEnabled: !current.trackingEnabled }),
    update: (current) => ({ ...current, trackingEnabled: !current.trackingEnabled }),
    successMessage: (saved) => saved.trackingEnabled ? "Tracking enabled." : "Tracking paused.",
    errorPrefix: "Could not update tracking"
  }), [applySettingsChange]);

  const toggleTheme = useCallback(() => applySettingsChange({
    optimistic: (current) => ({ ...current, theme: current.theme === "dark" ? "light" : "dark" }),
    update: (current) => ({ ...current, theme: current.theme === "dark" ? "light" : "dark" }),
    successMessage: (saved) => saved.theme === "dark" ? "Dark mode enabled." : "Light mode enabled.",
    errorPrefix: "Could not update theme"
  }), [applySettingsChange]);
  function openDashboard() {
    chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
    window.close();
  }
  const durationLabel = formatDuration(seconds);
  const bytesLabel = formatBytes(responseBytes);
  return <div data-theme={settings.theme} aria-busy={loading} className={`group w-85 min-w-85 p-[14px_19px] font-[Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe_UI',sans-serif] [font-synthesis:none] [text-rendering:optimizeLegibility] ${settings.theme === "dark" ? "bg-slate-900 text-slate-100" : "bg-white text-gray-800"}`}>
    <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{loading ? "Loading today's summary…" : ""}</span>
    <div className="flex items-center gap-2.75 pb-4.5">
      <div className="grid size-9.25 place-items-center rounded-[11px]"><img className="size-7.25 object-contain" src={brandLogo} alt="" /></div>
      <div><strong className="block text-[15px] tracking-[-0.3px]">BrowseLedger</strong><small className="mt-0.75 block text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Today · {dateLabel}</small></div>
      <button className="ml-auto inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 p-1.75 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 disabled:cursor-default group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={refresh} disabled={loading} aria-label="Refresh summary" title="Refresh summary"><RefreshCw size={15} aria-hidden="true" /></button>
    </div>
    <div className="flex items-center gap-1.75 rounded-[7px] bg-slate-800 px-2.75 py-2 text-xs text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><span aria-hidden="true" className={`size-1.75 rounded-full ring-[3px] ${settings.trackingEnabled ? "bg-emerald-400 ring-emerald-400/10" : "bg-amber-400 ring-amber-400/10"}`} />{settings.trackingEnabled ? "Tracking is on" : "Tracking is paused"}</div>
    <div className="my-3 grid grid-cols-2 gap-2.5">
      <div className="grid min-w-0 gap-1.25 rounded-lg border border-slate-700 bg-slate-800 p-[8px_10px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-blue-700"><Clock3 size={17} /><span className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">Active time</span><strong className="text-lg text-slate-100 group-data-[theme=light]:text-gray-800">{loading ? "…" : durationLabel}</strong></div>
      <div className="grid min-w-0 gap-1.25 rounded-lg border border-slate-700 bg-slate-800 p-[8px_10px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-blue-700"><Globe2 size={17} /><span className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">Unique sites</span><strong className="text-lg text-slate-100 group-data-[theme=light]:text-gray-800">{loading ? "…" : uniqueSites.toLocaleString()}</strong></div>
      <div className="grid min-w-0 gap-1.25 rounded-lg border border-slate-700 bg-slate-800 p-[8px_10px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-blue-700"><Activity size={17} /><span className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">Sessions</span><strong className="text-lg text-slate-100 group-data-[theme=light]:text-gray-800">{loading ? "…" : todaySessions.length.toLocaleString()}</strong></div>
      <div className="grid min-w-0 gap-1.25 rounded-lg border border-slate-700 bg-slate-800 p-[8px_10px] text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-blue-700"><Download size={17} /><span className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">Network requests</span><strong className="text-lg text-slate-100 group-data-[theme=light]:text-gray-800">{loading ? "…" : todayRequestCount.toLocaleString()}</strong></div>
    </div>
    <div className="mb-3 grid grid-cols-2 gap-2.5">
      <div className="flex min-w-0 flex-col gap-1.25 rounded-lg border border-slate-700 bg-slate-800 p-[8px_10px] group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-gray-50"><span className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">Top site by tracked time</span><strong className="overflow-hidden text-ellipsis whitespace-nowrap text-xs text-slate-100 group-data-[theme=light]:text-gray-800" title={topSite?.domain || ""}>{loading ? "…" : topSite?.domain || "No activity yet"}</strong><small className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">{loading ? "Loading summary…" : topSite ? `${formatDuration(topSite.seconds)} today` : "No tracked site today"}</small></div>
      <div className="flex min-w-0 flex-col gap-1.25 rounded-lg border border-slate-700 bg-slate-800 p-[8px_10px] group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-gray-50"><span className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">Observed response bytes</span><strong className="overflow-hidden text-ellipsis whitespace-nowrap text-xs text-slate-100 group-data-[theme=light]:text-gray-800">{loading ? "…" : bytesLabel}</strong><small className="text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">Partial network estimate</small></div>
    </div>
    {feedback && <div className={`mb-2.5 rounded-[7px] border px-2.75 py-2.25 text-xs leading-normal ${feedback.tone === "error" ? "border-rose-900 bg-rose-950 text-red-200 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" : "border-emerald-900 bg-emerald-950 text-emerald-200 group-data-[theme=light]:border-emerald-200 group-data-[theme=light]:bg-emerald-50 group-data-[theme=light]:text-emerald-800"}`} role={feedback.tone === "error" ? "alert" : "status"} aria-live={feedback.tone === "error" ? "assertive" : "polite"} aria-atomic="true">{feedback.text}</div>}
    {error && <div className="mb-2.5 rounded-[7px] border border-rose-900 bg-rose-950 px-2.75 py-2.25 text-xs leading-normal text-red-200 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" role="alert" aria-live="assertive" aria-atomic="true">{error}</div>}
    <button className="mt-1.75 inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-transparent bg-indigo-500 px-3 py-2 text-[13px] font-[650] text-white shadow-md shadow-indigo-500/20 hover:bg-indigo-400" onClick={openDashboard}>Open full dashboard <ExternalLink size={15} /></button>
    <button className="mt-1.75 inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-3 py-2 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={toggle}>{settings.trackingEnabled ? <Pause size={15} /> : <Play size={15} />}{settings.trackingEnabled ? "Pause tracking" : "Resume tracking"}</button>
    <button className="mt-1.75 inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-3 py-2 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={toggleTheme} aria-label={`Switch to ${settings.theme === "dark" ? "light" : "dark"} mode`}>
      {settings.theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
      {settings.theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
    <p className="mt-2.5 mb-0 text-center text-[10px] leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">Sites group subdomains together (mail.google.com and docs.google.com count as one site, google.com). Sessions merge contiguous saved intervals for the same tab and site; a continuous hour is one session. Network bytes are partial estimates.</p>
  </div>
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
