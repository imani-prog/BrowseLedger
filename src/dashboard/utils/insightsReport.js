import { dayKey, domainTitle, formatDuration } from "../dashboardUtils.js";
import { describeChange, getComparisonState } from "./insightComparisons.js";
import { splitActivityByLocalDay } from "./activityRanges.js";
import { buildActivitySessions } from "./activitySessions.js";
import { getActivitySiteDomain } from "../../lib/siteDomains.js";
import { formatDateLabel, formatTimestamp, sanitizeCsvCell } from "./exports.js";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const PERIOD_LABELS = {
  today: "Today",
  yesterday: "Yesterday",
  "7d": "Last 7 days",
  "14d": "Last 14 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "365d": "Last 365 days",
  "this-week": "This week",
  "last-week": "Last week",
  "this-month": "This month",
  "last-month": "Last month",
  custom: "Custom range"
};

export const INSIGHTS_MEASUREMENT_NOTES = [
  "Time spent is an estimate from the active tab while the browser is focused; it is not verified attention.",
  "A tracked interval is one saved stretch of active-tab time, usually about a minute.",
  "Sites group subdomains together as one site. Sessions merge contiguous intervals for the same tab and site when the gap is 30 seconds or less.",
  "All figures are calculated locally from BrowseLedger data and are never sent anywhere."
];

export function formatSegmentDuration(seconds) {
  if (seconds > 0 && seconds < 60) return `${Math.round(seconds)}s`;
  return formatDuration(seconds);
}

export function formatPeriodLabel(period) {
  return PERIOD_LABELS[period] || period || "Selected range";
}

function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function toValidTimestamp(value) {
  const ms = Number(value);
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

export function summarizeActivity(records, rangeStart, rangeEnd) {
  const sites = new Map();
  const daily = new Map();
  const weekdays = WEEKDAYS.map((weekday) => ({ weekday, segments: 0 }));
  let totalSeconds = 0;
  let longestSegment = null;

  (records || []).forEach((record) => {
    const duration = Math.max(0, Number(record.durationSeconds) || 0);
    const domain = getActivitySiteDomain(record);
    const startDate = new Date(record.clippedStartedAt ?? record.startedAt);
    const site = sites.get(domain) || { domain, seconds: 0, segments: 0, url: record.url, activeDates: new Set() };
    site.seconds += duration;
    site.segments += 1;
    site.url ||= record.url;
    sites.set(domain, site);
    totalSeconds += duration;
    weekdays[startDate.getDay()].segments += 1;

    if (!longestSegment || duration > longestSegment.durationSeconds) {
      longestSegment = { ...record, domain, durationSeconds: duration };
    }
  });

  splitActivityByLocalDay(records).forEach((segment) => {
    const day = daily.get(segment.dayKey) || { date: segment.dayKey, seconds: 0 };
    day.seconds += Math.max(0, segment.durationSeconds || 0);
    daily.set(segment.dayKey, day);
    const site = sites.get(getActivitySiteDomain(segment));
    if (site) site.activeDates.add(segment.dayKey);
  });

  if (rangeStart !== undefined && rangeEnd !== undefined) {
    const currentDay = new Date(rangeStart);
    const lastDay = new Date(rangeEnd - 1);
    currentDay.setHours(0, 0, 0, 0);
    lastDay.setHours(0, 0, 0, 0);
    while (currentDay <= lastDay) {
      const date = dayKey(currentDay.getTime());
      if (!daily.has(date)) daily.set(date, { date, seconds: 0 });
      currentDay.setDate(currentDay.getDate() + 1);
    }
  }

  const sessions = buildActivitySessions(records);
  const sessionsByDomain = new Map();
  sessions.forEach((session) => {
    sessionsByDomain.set(session.domain, (sessionsByDomain.get(session.domain) || 0) + 1);
  });

  const sortedSites = [...sites.values()]
    .map(({ activeDates, ...site }) => ({
      ...site,
      activeDays: activeDates.size,
      sessions: sessionsByDomain.get(site.domain) || 0
    }))
    .sort((a, b) => b.seconds - a.seconds || b.segments - a.segments || a.domain.localeCompare(b.domain));

  return {
    totalSeconds,
    sites: sortedSites,
    sitesByDomain: new Map(sortedSites.map((site) => [site.domain, site])),
    daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    weekdays,
    longestSegment,
    averageSegment: totalSeconds / ((records || []).length || 1),
    sessionCount: sessions.length,
    averageSession: totalSeconds / (sessions.length || 1)
  };
}

function changePercent(current, previous) {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

function buildComparisonItem({
  key,
  label,
  currentValue,
  previousValue,
  currentDisplay,
  previousDisplay,
  description
}) {
  return {
    key,
    label,
    currentValue,
    previousValue,
    currentDisplay,
    previousDisplay,
    changePercent: changePercent(currentValue, previousValue),
    description
  };
}

export function buildInsightsReport({
  filteredActivity = [],
  previousActivity = [],
  period = "range",
  rangeStart,
  rangeEnd,
  generatedAt = Date.now()
} = {}) {
  const currentRecords = Array.isArray(filteredActivity) ? filteredActivity : [];
  const previousRecords = Array.isArray(previousActivity) ? previousActivity : [];
  const current = summarizeActivity(currentRecords, rangeStart, rangeEnd);
  const previous = summarizeActivity(previousRecords);
  const comparisonState = getComparisonState(currentRecords, previousRecords);
  const activeDays = current.daily.filter((day) => day.seconds > 0).length;
  const previousActiveDays = previous.daily.filter((day) => day.seconds > 0).length;
  const totalDays = current.daily.length;
  const periodDays = Math.max(totalDays, 1);
  const mostFrequentSite = current.sites.reduce(
    (best, site) => !best || site.activeDays > best.activeDays ? site : best,
    null
  );
  const averageActiveDaySeconds = current.totalSeconds / (activeDays || 1);
  const busiestWeekday = current.weekdays.reduce(
    (best, item) => item.segments > best.segments ? item : best,
    current.weekdays[0]
  );
  const newSites = current.sites.filter((site) => !previous.sitesByDomain.has(site.domain));
  const inactiveSites = previous.sites.filter((site) => !current.sitesByDomain.has(site.domain));

  const siteChangesSummary = previousRecords.length === 0
    ? `${pluralize(current.sites.length, "site")} had tracked time in the selected period; no sites were recorded in the previous period.`
    : `${pluralize(newSites.length, "site")} had tracked time only in the selected period; ${inactiveSites.length} had tracked time only in the previous period.`;
  const regularityDescription = `Active on ${activeDays} of ${periodDays} days; the previous period had activity on ${pluralize(previousActiveDays, "day")}.`;

  const comparisons = [
    buildComparisonItem({
      key: "tracked-time",
      label: "Change in tracked time",
      currentValue: current.totalSeconds,
      previousValue: previous.totalSeconds,
      currentDisplay: formatSegmentDuration(current.totalSeconds),
      previousDisplay: formatSegmentDuration(previous.totalSeconds),
      description: describeChange(
        "estimated active-tab time",
        current.totalSeconds,
        previous.totalSeconds,
        formatSegmentDuration
      )
    }),
    buildComparisonItem({
      key: "sessions",
      label: "Change in sessions",
      currentValue: current.sessionCount,
      previousValue: previous.sessionCount,
      currentDisplay: `${current.sessionCount.toLocaleString()} sessions`,
      previousDisplay: `${previous.sessionCount.toLocaleString()} sessions`,
      description: describeChange(
        "session count",
        current.sessionCount,
        previous.sessionCount,
        (count) => `${count.toLocaleString()} sessions`
      )
    }),
    buildComparisonItem({
      key: "intervals",
      label: "Change in tracked intervals",
      currentValue: currentRecords.length,
      previousValue: previousRecords.length,
      currentDisplay: `${currentRecords.length.toLocaleString()} intervals`,
      previousDisplay: `${previousRecords.length.toLocaleString()} intervals`,
      description: describeChange(
        "tracked interval count",
        currentRecords.length,
        previousRecords.length,
        (count) => `${count.toLocaleString()} intervals`
      )
    }),
    buildComparisonItem({
      key: "average-session",
      label: "Average session length",
      currentValue: current.averageSession,
      previousValue: previous.averageSession,
      currentDisplay: formatSegmentDuration(current.averageSession),
      previousDisplay: formatSegmentDuration(previous.averageSession),
      description: describeChange(
        "average session length",
        current.averageSession,
        previous.averageSession,
        formatSegmentDuration
      )
    }),
    buildComparisonItem({
      key: "average-interval",
      label: "Average interval length",
      currentValue: current.averageSegment,
      previousValue: previous.averageSegment,
      currentDisplay: formatSegmentDuration(current.averageSegment),
      previousDisplay: formatSegmentDuration(previous.averageSegment),
      description: describeChange(
        "average tracked interval length",
        current.averageSegment,
        previous.averageSegment,
        formatSegmentDuration
      )
    }),
    buildComparisonItem({
      key: "site-changes",
      label: "Site changes",
      currentValue: current.sites.length,
      previousValue: previous.sites.length,
      currentDisplay: pluralize(current.sites.length, "site"),
      previousDisplay: pluralize(previous.sites.length, "site"),
      description: siteChangesSummary
    }),
    buildComparisonItem({
      key: "activity-regularity",
      label: "Activity regularity",
      currentValue: activeDays,
      previousValue: previousActiveDays,
      currentDisplay: `${activeDays} of ${periodDays} days`,
      previousDisplay: pluralize(previousActiveDays, "day"),
      description: regularityDescription
    })
  ];

  const hasCurrentActivity = currentRecords.length > 0;
  const showComparisonCards = comparisonState.available || hasCurrentActivity;
  const weeklyRhythm = hasCurrentActivity
    ? {
      weekday: busiestWeekday.weekday,
      intervals: busiestWeekday.segments,
      activeSharePercent: (activeDays / periodDays) * 100
    }
    : null;

  const sites = current.sites.map((site) => {
    const previousSeconds = previous.sitesByDomain.get(site.domain)?.seconds || 0;
    const averageSessionSeconds = site.sessions ? site.seconds / site.sessions : 0;
    const averageActiveDaySeconds = site.activeDays ? site.seconds / site.activeDays : 0;
    return {
      domain: site.domain,
      seconds: site.seconds,
      activeDays: site.activeDays,
      sessions: site.sessions,
      intervals: site.segments,
      sharePercent: current.totalSeconds > 0 ? (site.seconds / current.totalSeconds) * 100 : 0,
      averageSessionSeconds: Math.round(averageSessionSeconds * 10) / 10,
      averageSessionDisplay: formatSegmentDuration(averageSessionSeconds),
      averageActiveDaySeconds: Math.round(averageActiveDaySeconds * 10) / 10,
      averageActiveDayDisplay: formatSegmentDuration(averageActiveDaySeconds),
      previousSeconds,
      changePercent: previousSeconds > 0 ? ((site.seconds - previousSeconds) / previousSeconds) * 100 : null,
      isNew: previousSeconds === 0 && site.seconds > 0
    };
  });

  const topSite = sites[0] || null;
  const topThreeSites = sites.slice(0, 3);
  const topThreeSharePercent = topThreeSites.reduce((total, site) => total + site.sharePercent, 0);
  const remainingSites = sites.slice(3);
  const remainingSharePercent = remainingSites.reduce((total, site) => total + site.sharePercent, 0);
  const newSiteCount = sites.filter((site) => site.isNew).length;
  const returningSiteCount = sites.filter((site) => site.previousSeconds > 0).length;
  const distributionSites = sites.slice(0, 5);
  const distributionRemaining = sites.slice(5);
  const distribution = distributionSites.map((site) => ({
    domain: site.domain,
    label: site.domain,
    seconds: site.seconds,
    sharePercent: site.sharePercent,
    isOther: false
  }));
  if (distributionRemaining.length) {
    const remainingSeconds = distributionRemaining.reduce((total, site) => total + site.seconds, 0);
    distribution.push({
      domain: null,
      label: `Other ${pluralize(distributionRemaining.length, "site")}`,
      seconds: remainingSeconds,
      sharePercent: current.totalSeconds > 0 ? (remainingSeconds / current.totalSeconds) * 100 : 0,
      isOther: true
    });
  }

  let concentrationLabel = "No activity";
  if (sites.length === 1) concentrationLabel = "Single site";
  else if (sites.length > 1 && topThreeSharePercent >= 70) concentrationLabel = "Concentrated";
  else if (sites.length > 1 && topThreeSharePercent >= 45) concentrationLabel = "Mixed";
  else if (sites.length > 1) concentrationLabel = "Spread out";

  let siteSummary = "No site activity was recorded in this range.";
  if (topSite) {
    const leadingSentence = `${topSite.domain} led with ${formatSegmentDuration(topSite.seconds)} (${topSite.sharePercent.toFixed(1)}% of tracked time).`;
    if (sites.length === 1) {
      siteSummary = `${leadingSentence} It was the only site with recorded activity in this period.`;
    } else {
      const topCount = topThreeSites.length;
      const topPhrase = topCount === 2 ? "Both sites" : `The top ${topCount} sites`;
      siteSummary = `${leadingSentence} ${topPhrase} together accounted for ${topThreeSharePercent.toFixed(1)}% of tracked time`;
      siteSummary += remainingSites.length
        ? `, while the remaining ${pluralize(remainingSites.length, "site")} shared ${remainingSharePercent.toFixed(1)}%.`
        : ".";
    }
  }

  const siteAnalysis = {
    topSite: topSite
      ? { domain: topSite.domain, seconds: topSite.seconds, sharePercent: topSite.sharePercent }
      : null,
    topThreeCount: topThreeSites.length,
    topThreeSharePercent,
    remainingSiteCount: remainingSites.length,
    remainingSharePercent,
    newSiteCount,
    returningSiteCount,
    previousSiteCount: previous.sites.length,
    concentrationLabel,
    summary: siteSummary,
    distribution
  };

  const validRange = toValidTimestamp(rangeStart) && toValidTimestamp(rangeEnd);
  const startDate = validRange ? formatDateLabel(rangeStart) : "";
  const endDate = validRange ? formatDateLabel(Number(rangeEnd) - 1) : "";

  return {
    title: "BrowseLedger insights report",
    generatedAt: formatTimestamp(generatedAt),
    period,
    periodLabel: formatPeriodLabel(period),
    dateRange: validRange ? { start: startDate, end: endDate } : null,
    range: validRange ? { start: Number(rangeStart), end: Number(rangeEnd) } : null,
    summary: {
      trackedSeconds: current.totalSeconds,
      trackedTimeDisplay: formatSegmentDuration(current.totalSeconds),
      activeDays,
      periodDays,
      sessions: current.sessionCount,
      trackedIntervals: currentRecords.length,
      siteCount: current.sites.length,
      averageActiveDaySeconds: Math.round(averageActiveDaySeconds * 10) / 10,
      averageActiveDayDisplay: formatSegmentDuration(averageActiveDaySeconds),
      averageSessionSeconds: Math.round(current.averageSession * 10) / 10,
      averageSessionDisplay: formatSegmentDuration(current.averageSession),
      averageIntervalSeconds: Math.round(current.averageSegment * 10) / 10,
      averageIntervalDisplay: formatSegmentDuration(current.averageSegment)
    },
    comparisonState,
    showComparisonCards,
    comparisons,
    behavior: {
      mostFrequentSite: mostFrequentSite
        ? { domain: mostFrequentSite.domain, activeDays: mostFrequentSite.activeDays }
        : null,
      siteUsedMostDaysText: mostFrequentSite
        ? `We recorded activity on ${domainTitle(mostFrequentSite.domain)} on ${mostFrequentSite.activeDays} of ${periodDays} selected days.`
        : "No site activity was recorded in this date range.",
      averageActiveDaySeconds,
      averageActiveDayText: activeDays
        ? `You spent an average of ${formatSegmentDuration(averageActiveDaySeconds)} browsing on each of your ${activeDays} active days.`
        : "No browsing time was recorded in this date range.",
      weeklyRhythm,
      weeklyRhythmText: hasCurrentActivity
        ? `Most tracked intervals began on ${busiestWeekday.weekday} (${busiestWeekday.segments}); browsing was recorded on ${((activeDays / periodDays) * 100).toFixed(1)}% of selected days.`
        : "Available after activity is recorded.",
      longestInterval: current.longestSegment
        ? {
          durationSeconds: current.longestSegment.durationSeconds,
          durationDisplay: formatSegmentDuration(current.longestSegment.durationSeconds),
          domain: current.longestSegment.domain || null
        }
        : null,
      longestIntervalText: current.longestSegment
        ? `${formatSegmentDuration(current.longestSegment.durationSeconds)} on ${current.longestSegment.domain || "an unknown site"}; an activity estimate, not verified attention.`
        : "No tracked intervals in this range."
    },
    siteAnalysis,
    sites,
    notes: INSIGHTS_MEASUREMENT_NOTES
  };
}

function csvRow(row) {
  return row.map((cell) => `"${sanitizeCsvCell(cell).replaceAll('"', '""')}"`).join(",");
}

export function buildInsightsCsv(report) {
  const rows = [
    ["BrowseLedger insights report"],
    ["Generated at", report.generatedAt],
    ["Period", report.periodLabel],
    ["Date range", report.dateRange ? `${report.dateRange.start} to ${report.dateRange.end}` : ""],
    [],
    ["Summary"],
    ["Metric", "Value", "Display value"],
    ["Tracked time (seconds)", report.summary.trackedSeconds, report.summary.trackedTimeDisplay],
    ["Active days", report.summary.activeDays, `${report.summary.activeDays} of ${report.summary.periodDays} days`],
    ["Sessions", report.summary.sessions, `${report.summary.sessions} sessions`],
    ["Tracked intervals", report.summary.trackedIntervals, `${report.summary.trackedIntervals} intervals`],
    ["Sites", report.summary.siteCount, pluralize(report.summary.siteCount, "site")],
    ["Average active day (seconds)", Math.round(report.summary.averageActiveDaySeconds), report.summary.averageActiveDayDisplay],
    ["Average session (seconds)", Math.round(report.summary.averageSessionSeconds), report.summary.averageSessionDisplay],
    ["Average interval (seconds)", Math.round(report.summary.averageIntervalSeconds), report.summary.averageIntervalDisplay],
    [],
    ["Period changes"],
    ["Metric", "Current", "Previous", "Change percent", "Summary"],
    ...report.comparisons.map((item) => [
      item.label,
      item.currentDisplay,
      item.previousDisplay,
      item.changePercent === null ? "" : Number(item.changePercent.toFixed(1)),
      item.description
    ]),
    [],
    ["Behavior patterns"],
    ["Pattern", "Summary"],
    ["Site used on the most days", report.behavior.siteUsedMostDaysText],
    ["Average time on active days", report.behavior.averageActiveDayText],
    ["Weekly rhythm", report.behavior.weeklyRhythmText],
    ["Longest tracked interval", report.behavior.longestIntervalText],
    [],
    ["Site analysis"],
    ["Metric", "Value"],
    ["Leading site", report.siteAnalysis.topSite?.domain || "None"],
    ["Leading site share (%)", report.siteAnalysis.topSite ? Number(report.siteAnalysis.topSite.sharePercent.toFixed(1)) : 0],
    ["Top 3 sites share (%)", Number(report.siteAnalysis.topThreeSharePercent.toFixed(1))],
    ["Remaining sites", report.siteAnalysis.remainingSiteCount],
    ["Remaining sites share (%)", Number(report.siteAnalysis.remainingSharePercent.toFixed(1))],
    ["New sites", report.siteAnalysis.newSiteCount],
    ["Returning sites", report.siteAnalysis.returningSiteCount],
    ["Concentration", report.siteAnalysis.concentrationLabel],
    ["Summary", report.siteAnalysis.summary],
    [],
    ["Sites"],
    [
      "Site", "Time spent (seconds)", "Time spent", "Share (%)", "Sessions",
      "Tracked intervals", "Avg. session (seconds)", "Avg. session",
      "Active days", "Avg. active day (seconds)", "Avg. active day"
    ],
    ...report.sites.map((site) => [
      site.domain,
      site.seconds,
      formatSegmentDuration(site.seconds),
      Number(site.sharePercent.toFixed(1)),
      site.sessions,
      site.intervals,
      site.averageSessionSeconds,
      site.averageSessionDisplay,
      site.activeDays,
      site.averageActiveDaySeconds,
      site.averageActiveDayDisplay
    ]),
    [],
    ["Measurement notes"],
    ...report.notes.map((note) => [note])
  ];
  return rows.map(csvRow).join("\n");
}
