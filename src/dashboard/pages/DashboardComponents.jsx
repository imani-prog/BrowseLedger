import React, { useState } from "react";
import {
  ChevronDown, Database, Download, Eye, Search
} from "lucide-react";
import { domainTitle, formatBytes, formatDuration, getLargestType } from "../dashboardUtils.js";

export function StatCard({ icon: Icon, label, value, note }) {
  return <div className="stat-card">
    <div className="stat-top"><span>{label}</span><span className="stat-icon"><Icon size={18} /></span></div>
    <div className="stat-value">{value}</div>
    <div className="stat-note">{note}</div>
  </div>;
}

export function EmptyState({ text }) {
  return <div className="empty-state"><Eye size={22} /><span>{text}</span></div>;
}

function WebsiteFavicon({ domain, pageUrl }) {
  const [failedUrl, setFailedUrl] = useState("");
  const faviconUrl = getFaviconUrl(pageUrl);
  return <span className="domain-favicon">
    <span aria-hidden="true">{domain?.[0]?.toUpperCase() || "?"}</span>
    {faviconUrl && failedUrl !== faviconUrl && <img src={faviconUrl} alt="" onError={() => setFailedUrl(faviconUrl)} />}
  </span>;
}

function getFaviconUrl(pageUrl) {
  if (!pageUrl || typeof chrome === "undefined" || !chrome.runtime?.getURL) return "";
  const url = new URL(chrome.runtime.getURL("/_favicon/"));
  url.searchParams.set("pageUrl", pageUrl);
  url.searchParams.set("size", "32");
  return url.toString();
}

export function WebsitesPanel({ visibleDomains, query, setQuery, sort, setSort, loading, exportCsv }) {
  return <section className="panel websites-panel" id="websites">
    <div className="panel-heading websites-heading">
      <div><h2>Websites</h2><p>Domains with tracked activity in this date range</p></div>
      <button className="button button-muted export-button" onClick={exportCsv}><Download size={15} /> Export CSV</button>
    </div>
    <div className="table-tools">
      <div className="search-box"><Search size={16} /><input placeholder="Search websites…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      <label className="sort-select">Sort by <select value={sort} onChange={(event) => setSort(event.target.value)}><option value="time">Time spent</option><option value="visits">Visits</option></select><ChevronDown size={14} /></label>
    </div>
    <div className="table-wrap">
      <table><thead><tr><th>WEBSITE</th><th>TIME SPENT</th><th>VISITS</th><th>LAST ACTIVE</th></tr></thead>
        <tbody>{visibleDomains.map((item) => <tr key={item.domain}>
          <td><div className="domain-cell"><WebsiteFavicon domain={item.domain} pageUrl={item.url} /><strong>{domainTitle(item.domain)}</strong></div></td>
          <td className="numeric">{formatDuration(item.seconds)}</td><td className="numeric">{item.visits}</td><td>{item.lastVisit ? new Date(item.lastVisit).toLocaleString() : "—"}</td>
        </tr>)}</tbody>
      </table>
      {!visibleDomains.length && <EmptyState text={loading ? "Loading activity…" : "No websites match this range or search."} />}
    </div>
  </section>;
}

export function NetworkPanel({ filteredRequests, requestBytes }) {
  return <section className="panel network-panel" id="network">
    <div className="panel-heading"><div><h2>Network activity</h2><p>Requests observed by the extension</p></div><span className="panel-chip"><Database size={14} /> {filteredRequests.length} requests</span></div>
    <div className="network-summary">
      <div><span>Known response bytes</span><strong>{formatBytes(requestBytes)}</strong></div>
      <div><span>Observed requests</span><strong>{filteredRequests.length.toLocaleString()}</strong></div>
      <div><span>Largest recorded resource type</span><strong>{getLargestType(filteredRequests)}</strong></div>
    </div>
    <p className="fine-print">Network figures are estimates. Content-Length is often absent, compressed or cached transfers may not be represented, and request records do not equal total device data usage.</p>
  </section>;
}

