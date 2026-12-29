import React from "react";
import { Activity, BarChart3, Globe2, MousePointerClick } from "lucide-react";
import BrowsingActivity from "./BrowsingActivity.jsx";
import { StatCard, WebsitesPanel } from "../components/DashboardComponents.jsx";

export default function Websites({
  visibleDomains, query, setQuery, sort, setSort, loading, exportCsv,
  activitySessions, rangeStart, rangeEnd
}) {
  const topSite = [...visibleDomains].sort((a, b) => b.sessions - a.sessions || b.seconds - a.seconds)[0];
  const returningSites = visibleDomains.filter((site) => site.sessions > 1).length;
  const singleSessionSites = visibleDomains.filter((site) => site.sessions === 1).length;
  const averageSessions = visibleDomains.length
    ? (visibleDomains.reduce((total, site) => total + site.sessions, 0) / visibleDomains.length).toFixed(1)
    : "—";
  const topSiteValue = topSite
    ? <span className="block truncate text-[17px]" title={topSite.domain}>{topSite.domain}</span>
    : "—";

  return <>
    <section className="mb-4.25 grid grid-cols-4 gap-3.25 max-[1050px]:grid-cols-2">
      <StatCard icon={MousePointerClick} label="Most tracked site" value={topSiteValue} note={topSite ? `${topSite.sessions.toLocaleString()} sessions · ${topSite.intervals.toLocaleString()} tracked intervals` : "No matching site"} />
      <StatCard icon={Globe2} label="Sites with multiple sessions" value={returningSites.toLocaleString()} note="Sites with more than one merged active-tab session" />
      <StatCard icon={Activity} label="Sites with one session" value={singleSessionSites.toLocaleString()} note="Sites with one merged active-tab session" />
      <StatCard icon={BarChart3} label="Average sessions per site" value={averageSessions} note="For matching sites" />
    </section>
    <WebsitesPanel {...{ visibleDomains, query, setQuery, sort, setSort, loading, exportCsv }} />
    <BrowsingActivity {...{ activitySessions, rangeStart, rangeEnd }} />
  </>;
}
