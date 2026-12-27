import React from "react";
import { Activity, BarChart3, Globe2, MousePointerClick } from "lucide-react";
import BrowsingActivity from "./BrowsingActivity.jsx";
import { StatCard, WebsitesPanel } from "../components/DashboardComponents.jsx";

export default function Websites({
  visibleDomains, query, setQuery, sort, setSort, loading, exportCsv,
  filteredActivity, rangeStart, rangeEnd
}) {
  const topSite = [...visibleDomains].sort((a, b) => b.visits - a.visits || b.seconds - a.seconds)[0];
  const returningSites = visibleDomains.filter((site) => site.visits > 1).length;
  const singleVisitSites = visibleDomains.filter((site) => site.visits === 1).length;
  const averageVisits = visibleDomains.length
    ? (visibleDomains.reduce((total, site) => total + site.visits, 0) / visibleDomains.length).toFixed(1)
    : "—";
  const topSiteValue = topSite
    ? <span className="block truncate text-[17px]" title={topSite.domain}>{topSite.domain}</span>
    : "—";

  return <>
    <section className="mb-4.25 grid grid-cols-4 gap-3.25 max-[1050px]:grid-cols-2">
      <StatCard icon={MousePointerClick} label="Most tracked website" value={topSiteValue} note={topSite ? `${topSite.visits.toLocaleString()} tracked intervals` : "No matching website"} />
      <StatCard icon={Globe2} label="Websites with multiple intervals" value={returningSites.toLocaleString()} note="More than one tracked time interval" />
      <StatCard icon={Activity} label="Websites with one interval" value={singleVisitSites.toLocaleString()} note="One saved stretch of tracked time" />
      <StatCard icon={BarChart3} label="Average intervals per website" value={averageVisits} note="For matching websites" />
    </section>
    <WebsitesPanel {...{ visibleDomains, query, setQuery, sort, setSort, loading, exportCsv }} />
    <BrowsingActivity {...{ filteredActivity, rangeStart, rangeEnd }} />
  </>;
}
