import { useMemo } from "react";
import { Download } from "lucide-react";
import { dayKey, domainTitle, formatDuration } from "../dashboardUtils.js";
import { describeChange, getComparisonState } from "../utils/insightComparisons.js";
import { splitActivityByLocalDay } from "../utils/activityRanges.js";
import { buildActivitySessions } from "../utils/activitySessions.js";
import { getActivitySiteDomain } from "../../lib/siteDomains.js";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function summarizeActivity(records, rangeStart, rangeEnd) {
  const sites = new Map();
  const daily = new Map();
  const weekdays = WEEKDAYS.map((weekday) => ({ weekday, segments: 0 }));
  let totalSeconds = 0;
  let longestSegment = null;

  records.forEach((record) => {
    const duration = Math.max(0, record.durationSeconds || 0);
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
      longestSegment = { ...record, durationSeconds: duration };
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

  const sortedSites = [...sites.values()]
    .map(({ activeDates, ...site }) => ({ ...site, activeDays: activeDates.size }))
    .sort((a, b) => b.seconds - a.seconds || b.segments - a.segments);
  const sessionCount = buildActivitySessions(records).length;
  return {
    totalSeconds,
    sites: sortedSites,
    sitesByDomain: new Map(sortedSites.map((site) => [site.domain, site])),
    daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    weekdays,
    longestSegment,
    averageSegment: totalSeconds / (records.length || 1),
    sessionCount,
    averageSession: totalSeconds / (sessionCount || 1)
  };
}

function formatSegmentDuration(seconds) {
  if (seconds > 0 && seconds < 60) return `${Math.round(seconds)}s`;
  return formatDuration(seconds);
}

export default function Insights({
  exportCsv,
  exportJson,
  filteredActivity,
  previousActivity,
  period,
  rangeStart,
  rangeEnd
}) {
  const current = useMemo(
    () => summarizeActivity(filteredActivity, rangeStart, rangeEnd),
    [filteredActivity, rangeStart, rangeEnd]
  );
  const previous = useMemo(() => summarizeActivity(previousActivity), [previousActivity]);
  const comparisonState = getComparisonState(filteredActivity, previousActivity);
  const activeDays = current.daily.filter((day) => day.seconds > 0).length;
  const totalDays = current.daily.length;
  const mostFrequentSite = current.sites.reduce(
    (best, site) => !best || site.activeDays > best.activeDays ? site : best,
    null
  );
  const averageActiveDaySeconds = current.totalSeconds / (activeDays || 1);
  const busiestWeekday = current.weekdays.reduce((best, item) => item.segments > best.segments ? item : best, current.weekdays[0]);

  const periodDays = Math.max(totalDays, 1);
  const newSites = current.sites.filter((site) => !previous.sitesByDomain.has(site.domain));
  const inactiveSites = previous.sites.filter((site) => !current.sitesByDomain.has(site.domain));
  const hasCurrentActivity = filteredActivity.length > 0;
  const showComparisonCards = comparisonState.available || hasCurrentActivity;
  const siteChangesMessage = previousActivity.length === 0
    ? `${current.sites.length} site${current.sites.length === 1 ? "" : "s"} had tracked time in the selected period; no sites were recorded in the previous period.`
    : `${newSites.length} site${newSites.length === 1 ? "" : "s"} had tracked time only in the selected period; ${inactiveSites.length} had tracked time only in the previous period.`;

  return <>
    <section className="mb-3 flex items-center justify-between gap-4 rounded-[10px] border border-slate-700 bg-slate-900 p-3 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white max-[760px]:items-start max-[760px]:flex-col">
      <div><h2 className="m-0 text-base font-bold">Exports</h2><p className="mt-1 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Review exported page titles and URLs before sharing.</p></div>
      <div className="flex gap-2 max-[760px]:w-full max-[760px]:flex-col">
        <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-2.5 py-1.75 text-xs font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={exportCsv}><Download size={14} /> Export site CSV</button>
        <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-transparent bg-indigo-500 px-2.5 py-1.75 text-xs font-[650] text-white shadow-md shadow-indigo-500/20 hover:bg-indigo-400" onClick={() => exportJson(filteredActivity, period)}><Download size={14} /> Export JSON report</button>
      </div>
    </section>

    <section className="mb-4">
      <div className="flex items-baseline justify-between gap-4 max-[760px]:items-start max-[760px]:flex-col">
        <h2 className="m-0 text-base font-bold">Period changes</h2>
        <p className="m-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Compared with the immediately preceding period of equal length</p>
      </div>
      <p className="mt-2 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">A tracked interval is one saved stretch of time in the active tab, usually about a minute. Sites group subdomains together (for example, mail.google.com and docs.google.com count as one site, google.com). Sessions merge contiguous intervals for the same tab and site when the gap is 30 seconds or less.</p>
      {!comparisonState.available && hasCurrentActivity && <p className="mt-3 mb-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">{comparisonState.message}</p>}
      {showComparisonCards ? <div className={`${comparisonState.available ? "mt-3" : "mt-2"} grid grid-cols-3 gap-2.5 max-[1050px]:grid-cols-2 max-[760px]:grid-cols-1`}>
        <div className="rounded-lg border border-slate-700 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Change in tracked time</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{describeChange("estimated active-tab time", current.totalSeconds, previous.totalSeconds, formatSegmentDuration)}</p>
        </div>
        <div className="rounded-lg border border-slate-700 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Change in sessions</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{describeChange("session count", current.sessionCount, previous.sessionCount, (count) => `${count.toLocaleString()} sessions`)}</p>
        </div>
        <div className="rounded-lg border border-slate-700 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Change in tracked intervals</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{describeChange("tracked interval count", filteredActivity.length, previousActivity.length, (count) => `${count.toLocaleString()} intervals`)}</p>
        </div>
        <div className="rounded-lg border border-slate-700 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Average session length</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{describeChange("average session length", current.averageSession, previous.averageSession, formatSegmentDuration)}</p>
        </div>
        <div className="rounded-lg border border-slate-700 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Average interval length</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{describeChange("average tracked interval length", current.averageSegment, previous.averageSegment, formatSegmentDuration)}</p>
        </div>
        <div className="rounded-lg border border-slate-700 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Site changes</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{siteChangesMessage}</p>
        </div>
        <div className="rounded-lg border border-slate-700 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Activity regularity</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">Active on {activeDays} of {periodDays} days; the previous period had activity on {previous.daily.length} days.</p>
        </div>
      </div> : <p className="mt-3 mb-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">{comparisonState.message}</p>}
    </section>

    <section className="mb-4">
      <h2 className="m-0 text-base font-bold">Behavior patterns</h2>
      <div className="mt-3 grid grid-cols-4 gap-3 max-[1050px]:grid-cols-2 max-[760px]:grid-cols-1">
        <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-3 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <h3 className="m-0 text-[13px] font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Site used on the most days</h3>
          {mostFrequentSite ? <p className="mt-1.5 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">We recorded activity on {domainTitle(mostFrequentSite.domain)} on {mostFrequentSite.activeDays} of {periodDays} selected days.</p> : <p className="mt-1.5 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">No site activity was recorded in this date range.</p>}
        </div>

        <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-3 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <h3 className="m-0 text-[13px] font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Average time on active days</h3>
          {activeDays ? <p className="mt-1.5 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">You spent an average of {formatSegmentDuration(averageActiveDaySeconds)} browsing on each of your {activeDays} active days.</p> : <p className="mt-1.5 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">No browsing time was recorded in this date range.</p>}
        </div>

        <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-3 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <h3 className="m-0 text-[13px] font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Weekly rhythm</h3>
          {filteredActivity.length ? <p className="mt-1.5 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">Most tracked intervals began on {busiestWeekday.weekday} ({busiestWeekday.segments}); browsing was recorded on {((activeDays / periodDays) * 100).toFixed(1)}% of selected days.</p> : <p className="mt-1.5 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">Available after activity is recorded.</p>}
        </div>

        <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-3 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <h3 className="m-0 text-[13px] font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Longest tracked interval</h3>
          {current.longestSegment ? <p className="mt-1.5 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{formatSegmentDuration(current.longestSegment.durationSeconds)} on {current.longestSegment.domain || "an unknown site"}; an activity estimate, not verified attention.</p> : <p className="mt-1.5 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">No tracked intervals in this range.</p>}
        </div>
      </div>
    </section>
  </>
}
