import React from "react";
import { Activity, Clock3, Globe2, MousePointerClick } from "lucide-react";
import BrowsingActivity from "./BrowsingActivity.jsx";
import { StatCard, WebsitesPanel } from "../components/DashboardComponents.jsx";
import { formatDuration } from "../dashboardUtils.js";

export default function Websites({
  visibleDomains, query, setQuery, sort, setSort, loading, exportCsv,
  filteredActivity, totalSeconds, totalVisits, uniqueSites, rangeStart, rangeEnd
}) {
  const averageSeconds = totalVisits ? Math.round(totalSeconds / totalVisits) : 0;
  const averageSegment = !totalVisits ? "—" : averageSeconds < 60 ? "<1m" : formatDuration(averageSeconds);

  return <>
    <section className="mb-4.25 grid grid-cols-4 gap-3.25 max-[1050px]:grid-cols-2">
      <StatCard icon={Globe2} label="Tracked websites" value={uniqueSites.toLocaleString()} note="Distinct domains in this range" />
      <StatCard icon={MousePointerClick} label="Activity segments" value={totalVisits.toLocaleString()} note="Recorded active-tab segments" />
      <StatCard icon={Clock3} label="Time on websites" value={formatDuration(totalSeconds)} note="Estimated active-tab time" />
      <StatCard icon={Activity} label="Average segment" value={averageSegment} note="Estimated time per segment" />
    </section>
    <WebsitesPanel {...{ visibleDomains, query, setQuery, sort, setSort, loading, exportCsv }} />
    <BrowsingActivity {...{ filteredActivity, rangeStart, rangeEnd }} />
  </>;
}
