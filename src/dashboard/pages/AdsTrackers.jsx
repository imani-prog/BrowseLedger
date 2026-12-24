import React from "react";
import { Database, ShieldAlert, ShieldCheck } from "lucide-react";
import { getRequestDomain } from "../dashboardUtils.js";
import { EmptyState, StatCard } from "../components/DashboardComponents.jsx";

export default function AdsTrackers({ classifiedRequests }) {
  return <section className="mb-[15px] rounded-[10px] border border-[#243249] bg-[#121e30] px-[17px] pt-[17px] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white">
    <div className="mb-[14px] grid grid-cols-3 gap-[13px] max-[1050px]:grid-cols-2">
      <StatCard icon={ShieldAlert} label="Advertising requests" value={classifiedRequests.filter((item) => item.classification === "Advertising").length.toLocaleString()} note="Detected by domain patterns" />
      <StatCard icon={ShieldCheck} label="Tracker requests" value={classifiedRequests.filter((item) => item.classification === "Tracking").length.toLocaleString()} note="Not confirmed impressions" />
      <StatCard icon={Database} label="Total classified" value={classifiedRequests.filter((item) => item.classification !== "Normal").length.toLocaleString()} note="Heuristic local detection" />
    </div>
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left [white-space:nowrap] [&_tbody_tr:last-child_td]:border-b-0"><thead><tr>{["REQUEST DOMAIN", "CLASSIFICATION", "RESOURCE", "TIME"].map((heading) => <th key={heading} className="border-b border-[#27354a] px-[9px] py-[11px] text-xs font-bold tracking-[0.6px] text-[#71829c] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:text-[#6b7280]">{heading}</th>)}</tr></thead>
        <tbody>{classifiedRequests.filter((item) => item.classification !== "Normal").sort((a, b) => b.startedAt - a.startedAt).slice(0, 200).map((item) =>
          <tr key={item.id || `${item.startedAt}-${item.url}`}><td className="border-b border-[#202d40] px-[9px] py-[11px] text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]">{getRequestDomain(item.url)}</td><td className="border-b border-[#202d40] px-[9px] py-[11px] text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]">{item.classification}</td><td className="border-b border-[#202d40] px-[9px] py-[11px] text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]">{item.resourceType || "other"}</td><td className="border-b border-[#202d40] px-[9px] py-[11px] text-[13px] text-[#9eacc0] group-data-[theme=light]:border-[#eef0f3] group-data-[theme=light]:text-[#4b5563]">{new Date(item.startedAt).toLocaleString()}</td></tr>
        )}</tbody>
      </table>
      {!classifiedRequests.some((item) => item.classification !== "Normal") && <EmptyState text="No advertising or tracking requests detected in this range." />}
    </div>
    <p className="mt-3 mb-0 text-xs leading-[1.5] text-[#71829b] group-data-[theme=light]:text-[#6b7280]">These are heuristic request detections, not confirmed ad impressions or proof of successful tracking.</p>
  </section>;
}
