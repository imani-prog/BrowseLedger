import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clearAllRecords, getAllRecords, getSettings, saveSettings } from "../../lib/db.js";
import { dayKey, getPreviousRangeStart, getRange } from "../dashboardUtils.js";
import { filterActivityInRange, filterRequestsInRange } from "../utils/activityRanges.js";

export default function useDashboardData({ period, customStart, customEnd, query, sort }) {
  const [activity, setActivity] = useState([]);
  const [requests, setRequests] = useState([]);
  const [settings, setSettings] = useState({ trackingEnabled: true, excludedDomains: [], retentionDays: 365, theme: "light" });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const refreshRequestId = useRef(0);
  const mounted = useRef(false);
  const clearing = useRef(false);

  const refresh = useCallback(async () => {
    if (!mounted.current || clearing.current) return false;
    const requestId = ++refreshRequestId.current;
    setLoading(true);
    try {
      const [activityRecords, requestRecords, currentSettings] = await Promise.all([
        getAllRecords("activity"), getAllRecords("requests"), getSettings()
      ]);
      if (requestId !== refreshRequestId.current) return false;
      setActivity(activityRecords);
      setRequests(requestRecords);
      setSettings(currentSettings);
      return true;
    } catch (error) {
      if (requestId === refreshRequestId.current) setMessage(`Could not load local data: ${error.message}`);
      return false;
    } finally {
      if (requestId === refreshRequestId.current) setLoading(false);
    }
  }, []);

  const range = getRange(period, customStart, customEnd);
  const filteredActivity = useMemo(
    () => filterActivityInRange(activity, range.start, range.end),
    [activity, range.start, range.end]
  );
  const filteredRequests = useMemo(
    () => filterRequestsInRange(requests, range.start, range.end).filter((request) => !request.error),
    [requests, range.start, range.end]
  );
  const previousRangeStart = getPreviousRangeStart(range.start, range.end);
  const previousActivity = useMemo(
    () => filterActivityInRange(activity, previousRangeStart, range.start),
    [activity, range.start, previousRangeStart]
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
  const visibleDomains = useMemo(
    () => domains.filter((item) => item.domain.toLowerCase().includes(query.toLowerCase())),
    [domains, query]
  );

  async function toggleTracking() {
    const next = { ...settings, trackingEnabled: !settings.trackingEnabled };
    await saveSettings(next);
    setSettings(next);
    setMessage(next.trackingEnabled ? "Tracking enabled." : "Tracking paused.");
  }

  async function toggleTheme() {
    const next = { ...settings, theme: settings.theme === "dark" ? "light" : "dark" };
    await saveSettings(next);
    setSettings(next);
  }

  async function clearData() {
    if (!window.confirm("Delete all BrowseLedger activity and request records stored in this browser?")) return;
    if (clearing.current) return;
    clearing.current = true;
    refreshRequestId.current += 1;
    setLoading(true);
    try {
      await clearAllRecords();
      clearing.current = false;
      if (!mounted.current) return;
      if (await refresh()) setMessage("Local BrowseLedger data cleared.");
    } catch (error) {
      clearing.current = false;
      if (!mounted.current) return;
      setLoading(false);
      setMessage(`Could not clear local data: ${error.message}`);
    }
  }

  useEffect(() => {
    mounted.current = true;
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      mounted.current = false;
      refreshRequestId.current += 1;
      clearInterval(timer);
    };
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

  return {
    chartData,
    clearData,
    domains,
    filteredActivity,
    filteredRequests,
    hourlyData,
    loading,
    message,
    previousActivity,
    range,
    refresh,
    requestBytes,
    setMessage,
    setSettings,
    settings,
    toggleTheme,
    toggleTracking,
    totalSeconds,
    totalVisits,
    uniqueSites,
    visibleDomains
  };
}
