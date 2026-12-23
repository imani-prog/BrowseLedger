const DAY = 86400000;

export const formatDuration = (seconds) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
};

export const formatBytes = (bytes) => {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes, index = 0;
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index++; }
  return `${value.toFixed(index ? 1 : 0)} ${units[index]}`;
};

export const dayKey = (timestamp) => new Date(timestamp).toLocaleDateString("en-CA");
export const domainTitle = (domain) => domain || "Unknown site";

export function getRange(period, customStart, customEnd) {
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

export function pageTitle(page) {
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

export function pageSubtitle(page) {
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

export function getMostActiveHour(hourlyData) {
  const busiest = hourlyData.reduce((best, item) => item.visits > best.visits ? item : best, hourlyData[0]);
  return busiest.visits ? busiest.hour : "—";
}

export function getRequestDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Unknown";
  }
}

export function classifyRequest(record) {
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

export function buildInsights(domains, activity, totalSeconds) {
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

export function getLargestType(records) {
  if (!records.length) return "—";
  const totals = {};
  records.forEach((record) => { totals[record.resourceType] = (totals[record.resourceType] || 0) + 1; });
  return Object.entries(totals).sort((a, b) => b[1] - a[1])[0][0];
}

export function rangeLabel(period) {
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
