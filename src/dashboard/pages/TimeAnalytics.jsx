import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays, Clock3, Globe2 } from "lucide-react";
import { formatDuration, getMostActiveHour } from "../dashboardUtils.js";
import { StatCard } from "../components/DashboardComponents.jsx";

export default function TimeAnalytics({ totalSeconds, totalVisits, hourlyData, domains, theme }) {
  const chartColors = theme === "dark"
    ? { grid: "#263246", axis: "#8c9ab0", tooltipBackground: "#172235", tooltipBorder: "#2b3a51", tooltipText: "#eef3ff" }
    : { grid: "#e5e7eb", axis: "#6b7280", tooltipBackground: "#ffffff", tooltipBorder: "#d1d5db", tooltipText: "#1f2937" };
  return <>
    <section className="stats-grid">
      <StatCard icon={Clock3} label="Active time" value={formatDuration(totalSeconds)} note="Selected date range" />
      <StatCard icon={CalendarDays} label="Average per visit" value={formatDuration(totalVisits ? totalSeconds / totalVisits : 0)} note="Estimated segment duration" />
      <StatCard icon={BarChart3} label="Most active hour" value={getMostActiveHour(hourlyData)} note="Based on recorded visits" />
      <StatCard icon={Globe2} label="Top website" value={domains[0]?.domain || "—"} note={domains[0] ? formatDuration(domains[0].seconds) : "No activity"} />
    </section>
    <section className="panel chart-panel"><div className="panel-heading"><div><h2>Hourly distribution</h2><p>Recorded visits by hour of day</p></div></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={hourlyData}><CartesianGrid stroke={chartColors.grid} vertical={false}/><XAxis dataKey="hour" interval={5} tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false}/><YAxis allowDecimals={false} tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ background: chartColors.tooltipBackground, border: `1px solid ${chartColors.tooltipBorder}`, borderRadius: 10, color: chartColors.tooltipText }}/><Bar dataKey="visits" fill="#7895ff" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div></section>
  </>;
}
