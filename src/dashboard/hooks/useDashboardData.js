import { useCallback, useEffect, useMemo, useState } from "react";
import { clearAllRecords, getAllRecords, getSettings, saveSettings } from "../../lib/db.js";
import { dayKey, getPreviousRangeStart, getRange, isClientBlockedRequest } from "../dashboardUtils.js";
import { filterActivityInRange, filterRequestsInRange } from "../utils/activityRanges.js";

export default function useDashboardData({ period, customStart, customEnd, query, sort }) {
  const [activity, setActivity] = useState([]);
  const [requests, setRequests] = useState([]);
  const [settings, setSettings] = useState({ trackingEnabled: true, adBlockingEnabled: false, excludedDomains: [], retentionDays: 365, theme: "light" });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [activityRecords, requestRecords, currentSettings] = await Promise.all([
        getAllRecords("activity"), getAllRecords("requests"), getSettings()
      ]);
      setActivity(activityRecords);
      setRequests(requestRecords);
      setSettings(currentSettings);
    } catch (error) {
      setMessage(`Could not load local data: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  const range = getRange(period, customStart, customEnd);
  const filteredActivity = useMemo(
    () => filterActivityInRange(activity, range.start, range.end),
    [activity, range.start, range.end]
  );
  const rangeRequests = useMemo(
    () => filterRequestsInRange(requests, range.start, range.end),
    [requests, range.start, range.end]
  );
  const filteredRequests = useMemo(
    () => rangeRequests.filter((request) => !request.error),
    [rangeRequests]
  );
  const blockedRequests = useMemo(
    () => rangeRequests.filter(isClientBlockedRequest),
    [rangeRequests]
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

  async function toggleAdBlocking() {
    const enabling = !settings.adBlockingEnabled;
    if (typeof chrome === "undefined" || !chrome.declarativeNetRequest) {
      setMessage("Ad and tracker blocking is only available in the installed Chromium extension.");
      return;
    }
    try {
      if (enabling) {
        const rulesetResponse = await fetch(chrome.runtime.getURL("rulesets/metadata.json"));
        if (!rulesetResponse.ok) throw new Error("Could not read the packaged filter-list metadata.");
        const metadata = await rulesetResponse.json();
        const requiredRules = metadata.lists.reduce((total, list) => total + list.ruleCount, 0);
        const availableRules = await chrome.declarativeNetRequest.getAvailableStaticRuleCount?.();
        if (Number.isFinite(availableRules) && availableRules < requiredRules) {
          throw new Error(`The browser has room for ${availableRules.toLocaleString()} static rules; these lists require ${requiredRules.toLocaleString()}.`);
        }
        await chrome.declarativeNetRequest.updateEnabledRulesets({
          enableRulesetIds: ["easylist", "easyprivacy"]
        });
      } else {
        await chrome.declarativeNetRequest.updateEnabledRulesets({
          disableRulesetIds: ["easylist", "easyprivacy"]
        });
      }
      await chrome.declarativeNetRequest.setExtensionActionOptions({
        displayActionCountAsBadgeText: enabling
      });
      if (!enabling) await chrome.action.setBadgeText({ text: "" });

      const next = { ...settings, adBlockingEnabled: enabling };
      await saveSettings(next);
      setSettings(next);
      setMessage(enabling ? "BrowseLedger ad and tracker blocking enabled." : "BrowseLedger ad and tracker blocking paused.");
    } catch (error) {
      console.error("BrowseLedger blocking setting failed:", error);
      setMessage(`Could not update ad and tracker blocking: ${error.message}`);
    }
  }

  async function toggleTheme() {
    const next = { ...settings, theme: settings.theme === "dark" ? "light" : "dark" };
    await saveSettings(next);
    setSettings(next);
  }

  async function clearData() {
    if (!window.confirm("Delete all BrowseLedger activity and request records stored in this browser?")) return;
    await clearAllRecords();
    await refresh();
    setMessage("Local BrowseLedger data cleared.");
  }

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 30000);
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

  return {
    chartData,
    blockedRequests,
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
    toggleAdBlocking,
    totalSeconds,
    totalVisits,
    uniqueSites,
    visibleDomains
  };
}
