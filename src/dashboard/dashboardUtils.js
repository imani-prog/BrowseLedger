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
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const end = tomorrow.getTime();
  if (period === "custom") {
    const start = customStart ? new Date(`${customStart}T00:00:00`) : new Date(today);
    if (!customStart) start.setDate(start.getDate() - 6);
    const customEndExclusive = customEnd ? new Date(`${customEnd}T00:00:00`) : tomorrow;
    if (customEnd) customEndExclusive.setDate(customEndExclusive.getDate() + 1);
    return {
      start: start.getTime(),
      end: customEndExclusive.getTime()
    };
  }
  if (period === "yesterday") {
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    return { start: yesterday.getTime(), end: today.getTime() };
  }
  if (period === "this-week") {
    const mondayOffset = (today.getDay() + 6) % 7;
    const monday = new Date(today);
    monday.setDate(monday.getDate() - mondayOffset);
    return { start: monday.getTime(), end };
  }
  if (period === "last-week") {
    const mondayOffset = (today.getDay() + 6) % 7;
    const thisWeekStart = new Date(today);
    thisWeekStart.setDate(thisWeekStart.getDate() - mondayOffset);
    const lastWeekStart = new Date(thisWeekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);
    return { start: lastWeekStart.getTime(), end: thisWeekStart.getTime() };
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
  const start = new Date(today);
  start.setDate(start.getDate() - days + 1);
  return { start: start.getTime(), end };
}

export function getPreviousRangeStart(rangeStart, rangeEnd) {
  const start = new Date(rangeStart);
  const end = new Date(rangeEnd);
  const rangeDays = Math.round((
    Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) -
    Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())
  ) / 86400000);
  start.setDate(start.getDate() - rangeDays);
  return start.getTime();
}

export function pageTitle(page) {
  return {
    overview: "Overview",
    websites: "Websites & activity",
    time: "Time analytics",
    network: "Network usage",
    ads: "Ads & trackers",
    resources: "Browser resources",
    insights: "Insights",
    settings: "Settings"
  }[page] || "Overview";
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
    "7d": "7Days",
    "14d": "14Days",
    "30d": "30Days",
    "90d": "90Days",
    "this-week": "This week",
    "last-week": "Last week",
    "this-month": "This month",
    "last-month": "Last month",
    custom: "Custom range"
  }[period];
}
