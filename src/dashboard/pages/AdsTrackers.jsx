import React from "react";
import { Database, ShieldAlert, ShieldCheck } from "lucide-react";
import { getRequestDomain } from "../dashboardUtils.js";
import { EmptyState, StatCard } from "../components/DashboardComponents.jsx";

export default function AdsTrackers({ classifiedRequests }) {
  return <section className="panel websites-panel">
    <div className="stats-grid page-stats">
      <StatCard icon={ShieldAlert} label="Advertising requests" value={classifiedRequests.filter((item) => item.classification === "Advertising").length.toLocaleString()} note="Detected by domain patterns" />
      <StatCard icon={ShieldCheck} label="Tracker requests" value={classifiedRequests.filter((item) => item.classification === "Tracking").length.toLocaleString()} note="Not confirmed impressions" />
      <StatCard icon={Database} label="Total classified" value={classifiedRequests.filter((item) => item.classification !== "Normal").length.toLocaleString()} note="Heuristic local detection" />
    </div>
    <div className="table-wrap">
      <table><thead><tr><th>REQUEST DOMAIN</th><th>CLASSIFICATION</th><th>RESOURCE</th><th>TIME</th></tr></thead>
        <tbody>{classifiedRequests.filter((item) => item.classification !== "Normal").sort((a, b) => b.startedAt - a.startedAt).slice(0, 200).map((item) =>
          <tr key={item.id || `${item.startedAt}-${item.url}`}><td>{getRequestDomain(item.url)}</td><td>{item.classification}</td><td>{item.resourceType || "other"}</td><td>{new Date(item.startedAt).toLocaleString()}</td></tr>
        )}</tbody>
      </table>
      {!classifiedRequests.some((item) => item.classification !== "Normal") && <EmptyState text="No advertising or tracking requests detected in this range." />}
    </div>
    <p className="fine-print">These are heuristic request detections, not confirmed ad impressions or proof of successful tracking.</p>
  </section>;
}
