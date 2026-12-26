import React, { useMemo } from "react";
import { Download } from "lucide-react";
import { dayKey, domainTitle, formatDuration } from "../dashboardUtils.js";
import { WebsiteFavicon } from "../components/DashboardComponents.jsx";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function summarizeActivity(records, rangeStart, rangeEnd) {
  const sites = new Map();
  const daily = new Map();
  const weekdays = WEEKDAYS.map((weekday) => ({ weekday, segments: 0 }));
  const durationBands = [
    { label: "Short · under 5 min", segments: 0 },
    { label: "Medium · 5–30 min", segments: 0 },
    { label: "Long · over 30 min", segments: 0 }
  ];
  let totalSeconds = 0;
  let longestSegment = null;

  records.forEach((record) => {
    const duration = Math.max(0, record.durationSeconds || 0);
    const domain = record.domain || "Unknown site";
    const startDate = new Date(record.startedAt);
    const site = sites.get(domain) || { domain, seconds: 0, segments: 0, url: record.url };
    site.seconds += duration;
    site.segments += 1;
    site.url ||= record.url;
    sites.set(domain, site);
    totalSeconds += duration;

    const date = dayKey(record.startedAt);
    const day = daily.get(date) || { date, seconds: 0 };
    day.seconds += duration;
    daily.set(date, day);
    weekdays[startDate.getDay()].segments += 1;
    durationBands[duration < 300 ? 0 : duration <= 1800 ? 1 : 2].segments += 1;

    if (!longestSegment || duration > longestSegment.durationSeconds) {
      longestSegment = { ...record, durationSeconds: duration };
    }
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

  const sortedSites = [...sites.values()].sort((a, b) => b.seconds - a.seconds || b.segments - a.segments);
  return {
    totalSeconds,
    sites: sortedSites,
    sitesByDomain: sites,
    daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    weekdays,
    durationBands,
    longestSegment,
    averageSegment: totalSeconds / (records.length || 1)
  };
}

function formatSegmentDuration(seconds) {
  if (seconds > 0 && seconds < 60) return `${Math.round(seconds)}s`;
  return formatDuration(seconds);
}

function describeChange(label, current, previous, formatValue) {
  if (!previous && !current) return `There was no ${label} in either period.`;
  if (!previous) return `The selected period recorded ${formatValue(current)}; there was no previous ${label} to compare.`;
  const difference = current - previous;
  if (!difference) return `${label[0].toUpperCase()}${label.slice(1)} was unchanged from the previous period.`;
  const change = ((Math.abs(difference) / previous) * 100).toFixed(1);
  const direction = difference > 0 ? "increased" : "decreased";
  return `${label[0].toUpperCase()}${label.slice(1)} ${direction} ${change}% (${formatValue(Math.abs(difference))}) compared with the previous period.`;
}

function formatSiteChange(seconds) {
  if (!seconds) return "—";
  return `${seconds > 0 ? "+" : "−"}${formatSegmentDuration(Math.abs(seconds))}`;
}

export default function Insights({
  exportCsv,
  exportJson,
  filteredActivity,
  filteredRequests,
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
  const activeDays = current.daily.filter((day) => day.seconds > 0).length;
  const totalDays = current.daily.length;
  const topThreeSeconds = current.sites.slice(0, 3).reduce((sum, site) => sum + site.seconds, 0);
  const topThreeShare = current.totalSeconds ? (topThreeSeconds / current.totalSeconds) * 100 : 0;
  const topSite = current.sites[0];
  const topSiteShare = topSite && current.totalSeconds ? (topSite.seconds / current.totalSeconds) * 100 : 0;
  const busiestWeekday = current.weekdays.reduce((best, item) => item.segments > best.segments ? item : best, current.weekdays[0]);
  const siteMovers = [...new Set([...current.sitesByDomain.keys(), ...previous.sitesByDomain.keys()])]
    .map((domain) => {
      const currentSite = current.sitesByDomain.get(domain);
      const previousSite = previous.sitesByDomain.get(domain);
      const currentSeconds = currentSite?.seconds || 0;
      const previousSeconds = previousSite?.seconds || 0;
      return {
        domain,
        url: currentSite?.url || previousSite?.url,
        currentSeconds,
        previousSeconds,
        change: currentSeconds - previousSeconds
      };
    })
    .filter((site) => site.change !== 0)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 8);

  const periodDays = Math.max(totalDays, 1);
  const newSites = current.sites.filter((site) => !previous.sitesByDomain.has(site.domain));
  const inactiveSites = previous.sites.filter((site) => !current.sitesByDomain.has(site.domain));
  const durationBandTotal = filteredActivity.length || 1;

  return <>
    <section className="mb-3 flex items-center justify-between gap-4 rounded-[10px] border border-slate-700 bg-slate-900 p-3 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white max-[760px]:items-start max-[760px]:flex-col">
      <div><h2 className="m-0 text-base font-bold">Exports</h2><p className="mt-1 mb-0 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Review exported page titles and URLs before sharing.</p></div>
      <div className="flex gap-2 max-[760px]:w-full max-[760px]:flex-col">
        <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-2.5 py-1.75 text-xs font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={exportCsv}><Download size={14} /> Export website CSV</button>
        <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-transparent bg-indigo-500 px-2.5 py-1.75 text-xs font-[650] text-white shadow-md shadow-indigo-500/20 hover:bg-indigo-400" onClick={() => exportJson(filteredActivity, filteredRequests, period)}><Download size={14} /> Export JSON report</button>
      </div>
    </section>

    <section className="mb-4">
      <div className="flex items-baseline justify-between gap-4 max-[760px]:items-start max-[760px]:flex-col">
        <h2 className="m-0 text-base font-bold">Period changes</h2>
        <p className="m-0 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Compared with the immediately preceding period of equal length</p>
      </div>
      {previousActivity.length ? <div className="mt-3 grid grid-cols-3 gap-2.5 max-[1050px]:grid-cols-2 max-[760px]:grid-cols-1">
        <div className="rounded-lg border border-slate-700 border-l-2 border-l-indigo-400 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:border-l-indigo-400 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Time shift</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{describeChange("estimated active-tab time", current.totalSeconds, previous.totalSeconds, formatSegmentDuration)}</p>
        </div>
        <div className="rounded-lg border border-slate-700 border-l-2 border-l-indigo-400 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:border-l-indigo-400 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Segment shift</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{describeChange("recorded segment count", filteredActivity.length, previousActivity.length, (count) => `${count.toLocaleString()} segments`)}</p>
        </div>
        <div className="rounded-lg border border-slate-700 border-l-2 border-l-indigo-400 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:border-l-indigo-400 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Segment length</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{describeChange("average segment length", current.averageSegment, previous.averageSegment, formatSegmentDuration)}</p>
        </div>
        <div className="rounded-lg border border-slate-700 border-l-2 border-l-indigo-400 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:border-l-indigo-400 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Site turnover</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{newSites.length} site{newSites.length === 1 ? "" : "s"} appeared; {inactiveSites.length} previous site{inactiveSites.length === 1 ? "" : "s"} had no activity this period.</p>
        </div>
        <div className="rounded-lg border border-slate-700 border-l-2 border-l-indigo-400 bg-slate-900 p-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:border-l-indigo-400 group-data-[theme=light]:bg-white">
          <strong className="text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Activity regularity</strong>
          <p className="mt-1 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">Active on {activeDays} of {periodDays} days; the previous period had activity on {previous.daily.length} days.</p>
        </div>
      </div> : <p className="mt-3 mb-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-slate-500 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-500">No activity was recorded in the preceding equal-length period. Current-period insights remain available, but period-over-period comparisons cannot be calculated.</p>}
    </section>

    <section className="mb-4">
      <h2 className="m-0 text-base font-bold">Behavior patterns</h2>
      <div className="mt-3 grid grid-cols-4 gap-3 max-[1050px]:grid-cols-2 max-[760px]:grid-cols-1">
        <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-3 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <h3 className="m-0 text-[13px] font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Browsing concentration</h3>
          {topSite ? <p className="mt-1.5 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">The leading site accounts for {topSiteShare.toFixed(1)}% of estimated active-tab time; the top three account for {topThreeShare.toFixed(1)}%.</p> : <p className="mt-1.5 mb-0 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Available after activity is recorded.</p>}
        </div>

        <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-3 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <h3 className="m-0 text-[13px] font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Segment profile</h3>
          {filteredActivity.length ? <div className="mt-3 grid grid-cols-3 gap-1.5">
            {current.durationBands.map((band) => {
            const share = (band.segments / durationBandTotal) * 100;
            const barHeight = band.segments ? Math.max(share, 5) : 0;
            const [bandName, durationRange] = band.label.split(" · ");
            return <div key={band.label} className="flex min-w-0 flex-col items-center rounded-md bg-slate-800 px-1.5 py-2 text-center group-data-[theme=light]:bg-gray-50">
              <strong className="text-xs font-semibold tabular-nums text-slate-200 group-data-[theme=light]:text-gray-800">{band.segments.toLocaleString()}</strong>
              <div className="mt-2 flex h-10 w-full items-end justify-center"><div className="w-3 rounded-t-sm bg-indigo-500" style={{ height: `${barHeight}%` }} /></div>
              <span className="mt-1 text-[11px] font-semibold tabular-nums text-slate-300 group-data-[theme=light]:text-gray-700">{share.toFixed(1)}%</span>
              <span className="mt-0.5 text-[10px] leading-tight text-slate-500 group-data-[theme=light]:text-gray-500" title={band.label}>{bandName}<br />{durationRange}</span>
            </div>;
            })}
          </div> : <p className="mt-1.5 mb-0 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Available after activity is recorded.</p>}
        </div>

        <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-3 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <h3 className="m-0 text-[13px] font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Weekly rhythm</h3>
          {filteredActivity.length ? <p className="mt-1.5 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{busiestWeekday.weekday} had the most activity starts ({busiestWeekday.segments}); activity occurred on {((activeDays / periodDays) * 100).toFixed(1)}% of days.</p> : <p className="mt-1.5 mb-0 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Available after activity is recorded.</p>}
        </div>

        <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-3 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
          <h3 className="m-0 text-[13px] font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">Longest segment</h3>
          {current.longestSegment ? <p className="mt-1.5 mb-0 text-xs leading-normal text-slate-400 group-data-[theme=light]:text-gray-600">{formatSegmentDuration(current.longestSegment.durationSeconds)} on {current.longestSegment.domain || "an unknown website"}; an activity estimate, not verified attention.</p> : <p className="mt-1.5 mb-0 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">No activity segments in this range.</p>}
        </div>
      </div>
    </section>

    <section className="mb-3 rounded-[10px] border border-slate-700 bg-slate-900 p-3.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
      <div className="flex items-baseline justify-between gap-4 max-[760px]:items-start max-[760px]:flex-col"><div><h2 className="m-0 text-base font-bold">Largest website changes</h2><p className="mt-1 mb-0 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">Estimated active-tab time gained or lost against the previous period</p></div><span className="text-xs text-slate-500 group-data-[theme=light]:text-gray-500">{siteMovers.length} notable changes</span></div>
      {siteMovers.length ? <div className="mt-2.5 max-h-72 overflow-auto">
        <table className="w-full border-collapse text-left whitespace-nowrap [&_tbody_tr:last-child_td]:border-b-0">
          <thead><tr>{["WEBSITE", "PREVIOUS", "SELECTED", "CHANGE"].map((heading) => <th key={heading} className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2.25 py-2 text-[11px] font-bold tracking-[0.6px] text-slate-500 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-500">{heading}</th>)}</tr></thead>
          <tbody>{siteMovers.map((site) => <tr key={site.domain}>
            <td className="border-b border-slate-800 px-2.25 py-2 text-xs text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700"><div className="flex items-center gap-2"><WebsiteFavicon domain={site.domain} pageUrl={site.url} /><span className="font-medium text-slate-200 group-data-[theme=light]:text-gray-800">{domainTitle(site.domain)}</span></div></td>
            <td className="border-b border-slate-800 px-2.25 py-2 text-xs tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{formatSegmentDuration(site.previousSeconds)}</td>
            <td className="border-b border-slate-800 px-2.25 py-2 text-xs tabular-nums text-slate-400 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-600">{formatSegmentDuration(site.currentSeconds)}</td>
            <td className="border-b border-slate-800 px-2.25 py-2 text-xs tabular-nums text-slate-300 group-data-[theme=light]:border-gray-100 group-data-[theme=light]:text-gray-700">{formatSiteChange(site.change)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="mt-2 mb-0 text-xs text-slate-500 group-data-[theme=light]:text-gray-500">{previousActivity.length ? "Website activity was unchanged between these periods." : filteredActivity.length ? "No website time changes were recorded in the selected period." : "No activity was recorded in the selected or preceding period."}</p>}
    </section>
  </>;
}
