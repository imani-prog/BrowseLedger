import React from "react";
import { EmptyState } from "../components/DashboardComponents.jsx";
import { domainTitle, formatDuration } from "../dashboardUtils.js";

export default function BrowsingActivity({ filteredActivity }) {
  return <section className="panel websites-panel">
    <div className="panel-heading"><div><h2>Browsing timeline</h2><p>Chronological active-tab activity</p></div><span className="panel-chip">{filteredActivity.length} visits</span></div>
    <div className="table-wrap activity-table">
      <table><thead><tr><th>PAGE</th><th>DOMAIN</th><th>TIME</th><th>DURATION</th></tr></thead>
        <tbody>{[...filteredActivity].sort((a, b) => b.startedAt - a.startedAt).map((item) =>
          <tr key={item.id || `${item.startedAt}-${item.domain}`}><td>{item.title || domainTitle(item.domain)}</td><td>{item.domain}</td><td>{new Date(item.startedAt).toLocaleString()}</td><td className="numeric">{formatDuration(item.durationSeconds || 0)}</td></tr>
        )}</tbody>
      </table>
      {!filteredActivity.length && <EmptyState text="No browsing activity recorded for this range." />}
    </div>
  </section>;
}
