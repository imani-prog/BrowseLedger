import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clearAllRecords,
  getActivityRecordsInRange,
  getRequestsSummary,
  getSettings,
  updateSettings
} from "../../lib/db.js";
import { getPreviousRangeStart, getRange } from "../dashboardUtils.js";
import {
  filterActivityInRange,
  getHourlyActivity,
  splitActivityByLocalDay
} from "../utils/activityRanges.js";
import { buildActivitySessions } from "../utils/activitySessions.js";
import { getActivitySiteDomain, getUrlHostname } from "../../lib/siteDomains.js";
import { SETTINGS_KEY, normalizeSettings } from "../../lib/settings.js";

function normalizeActivityRecord(record) {
  return {
    ...record,
    domain: getActivitySiteDomain(record),
    hostname: getUrlHostname(record.url) || record.hostname || record.domain || null
  };
}

const EMPTY_REQUEST_SUMMARY = {
  totalRequests: 0,
  totalBytes: 0,
  knownSizeRequests: 0,
  clientErrorRequests: 0,
  serverErrorRequests: 0,
  dailyTraffic: [],
  resourceTypes: [],
  topWebsites: [],
  websiteCount: 0,
  largestResourceType: "—"
};

export default function useDashboardData({ period, customStart, customEnd, query, sort }) {
  const [activity, setActivity] = useState([]);
  const [previousActivityRecords, setPreviousActivityRecords] = useState([]);
  const [requestSummary, setRequestSummary] = useState(EMPTY_REQUEST_SUMMARY);
  const [settings, setSettings] = useState({ trackingEnabled: true, excludedDomains: [], retentionDays: 365, theme: "light" });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const refreshRequestId = useRef(0);
  const settingsUpdateId = useRef(0);
  const pendingSettingsUpdates = useRef(0);
  const mounted = useRef(false);
  const clearing = useRef(false);

  const showMessage = useCallback((text, type = "success") => {
    if (!text) {
      setMessage("");
      return;
    }
    setMessageType(type);
    setMessage(text);
  }, []);

  const range = useMemo(
    () => getRange(period, customStart, customEnd),
    [period, customStart, customEnd]
  );
  const previousRangeStart = useMemo(
    () => getPreviousRangeStart(range.start, range.end),
    [range.start, range.end]
  );

  const refresh = useCallback(async () => {
    if (!mounted.current || clearing.current) return false;
    const requestId = ++refreshRequestId.current;
    setLoading(true);
    try {
      const [activityRecords, previousRecords, summary, currentSettings] = await Promise.all([
        getActivityRecordsInRange(range.start, range.end),
        getActivityRecordsInRange(previousRangeStart, range.start),
        getRequestsSummary(range.start, range.end),
        getSettings()
      ]);
      if (requestId !== refreshRequestId.current) return false;
      setActivity(activityRecords);
      setPreviousActivityRecords(previousRecords);
      setRequestSummary(summary);
      if (pendingSettingsUpdates.current === 0) setSettings(currentSettings);
      return true;
    } catch (error) {
      if (requestId === refreshRequestId.current) showMessage(`Could not load local data: ${error.message}`, "error");
      return false;
    } finally {
      if (requestId === refreshRequestId.current) setLoading(false);
    }
  }, [range.start, range.end, previousRangeStart, showMessage]);

  const filteredActivity = useMemo(
    () => filterActivityInRange(activity, range.start, range.end).map(normalizeActivityRecord),
    [activity, range.start, range.end]
  );
  const previousActivity = useMemo(
    () => filterActivityInRange(previousActivityRecords, previousRangeStart, range.start).map(normalizeActivityRecord),
    [previousActivityRecords, range.start, previousRangeStart]
  );
  const activitySessions = useMemo(
    () => buildActivitySessions(filteredActivity),
    [filteredActivity]
  );
  const domains = useMemo(() => {
    const map = new Map();
    filteredActivity.forEach((item) => {
      const current = map.get(item.domain) || {
        domain: item.domain,
        seconds: 0,
        intervals: 0,
        sessions: 0,
        lastTrackedAt: 0
      };
      current.seconds += item.durationSeconds || 0;
      current.intervals += 1;
      if ((item.startedAt || 0) >= current.lastTrackedAt) {
        current.lastTrackedAt = item.startedAt || 0;
        current.url = item.url;
      }
      map.set(item.domain, current);
    });
    activitySessions.forEach((session) => {
      const current = map.get(session.domain);
      if (current) current.sessions += 1;
    });
    return [...map.values()].sort((a, b) => {
      if (sort === "sessions") return b.sessions - a.sessions || b.seconds - a.seconds;
      if (sort === "intervals") return b.intervals - a.intervals || b.seconds - a.seconds;
      return b.seconds - a.seconds || b.sessions - a.sessions;
    });
  }, [filteredActivity, activitySessions, sort]);

  const totalSeconds = filteredActivity.reduce((sum, item) => sum + (item.durationSeconds || 0), 0);
  const totalVisits = filteredActivity.length;
  const totalSessions = activitySessions.length;
  const uniqueSites = new Set(filteredActivity.map((item) => item.domain)).size;
  const requestBytes = requestSummary.totalBytes || 0;
  const chartData = useMemo(() => {
    const map = new Map();
    splitActivityByLocalDay(filteredActivity).forEach((segment) => {
      map.set(segment.dayKey, (map.get(segment.dayKey) || 0) + (segment.durationSeconds || 0));
    });
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, seconds]) => ({
      date: new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      minutes: Math.round(seconds / 60)
    }));
  }, [filteredActivity]);
  const hourlyData = useMemo(
    () => getHourlyActivity(filteredActivity).map((item) => ({
      ...item,
      minutes: Number((item.seconds / 60).toFixed(1))
    })),
    [filteredActivity]
  );
  const visibleDomains = useMemo(
    () => domains.filter((item) => item.domain.toLowerCase().includes(query.toLowerCase())),
    [domains, query]
  );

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
        showMessage(typeof successMessage === "function" ? successMessage(saved) : successMessage, "success");
      }
      return saved;
    } catch (error) {
      if (mounted.current && updateId === settingsUpdateId.current) {
        try {
          const persistedSettings = await getSettings();
          if (mounted.current && updateId === settingsUpdateId.current) setSettings(persistedSettings);
        } catch {
          if (mounted.current && updateId === settingsUpdateId.current) setSettings(previousSettings);
        }
        showMessage(`${errorPrefix}: ${error?.message || String(error)}`, "error");
      }
      return null;
    } finally {
      pendingSettingsUpdates.current = Math.max(0, pendingSettingsUpdates.current - 1);
    }
  }, [settings, showMessage]);

  const toggleTracking = useCallback(() => applySettingsChange({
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

  const updateRetentionDays = useCallback((retentionDays) => applySettingsChange({
    optimistic: (current) => ({ ...current, retentionDays }),
    update: (current) => ({ ...current, retentionDays }),
    successMessage: (saved) => saved.retentionDays === 0
      ? "Retention set to keep data indefinitely."
      : `Retention set to ${saved.retentionDays} days.`,
    errorPrefix: "Could not update data retention"
  }), [applySettingsChange]);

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
      if (await refresh()) showMessage("Local BrowseLedger data cleared.", "success");
    } catch (error) {
      clearing.current = false;
      if (!mounted.current) return;
      setLoading(false);
      showMessage(`Could not clear local data: ${error.message}`, "error");
    }
  }

  useEffect(() => {
    mounted.current = true;
    refresh();
    let timer = null;
    const stopTimer = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const startTimer = () => {
      stopTimer();
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        timer = setInterval(refresh, 30000);
      }
    };
    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        refresh();
        startTimer();
      } else {
        stopTimer();
      }
    };
    startTimer();
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    return () => {
      mounted.current = false;
      refreshRequestId.current += 1;
      stopTimer();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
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

  return {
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
    setMessage: showMessage,
    settings,
    toggleTheme,
    toggleTracking,
    updateRetentionDays,
    totalSeconds,
    totalSessions,
    totalVisits,
    uniqueSites,
    visibleDomains
  };
}
