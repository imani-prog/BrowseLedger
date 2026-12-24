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
    <section className="mb-[17px] grid grid-cols-4 gap-[13px] max-[1050px]:grid-cols-2">
      <StatCard icon={Clock3} label="Active time" value={formatDuration(totalSeconds)} note="Selected date range" />
      <StatCard icon={CalendarDays} label="Average per visit" value={formatDuration(totalVisits ? totalSeconds / totalVisits : 0)} note="Estimated segment duration" />
      <StatCard icon={BarChart3} label="Most active hour" value={getMostActiveHour(hourlyData)} note="Based on recorded visits" />
      <StatCard icon={Globe2} label="Top website" value={domains[0]?.domain || "—"} note={domains[0] ? formatDuration(domains[0].seconds) : "No activity"} />
    </section>
    <section className="rounded-[10px] border border-[#243249] bg-[#121e30] px-[17px] pt-[17px] pb-[10px] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white"><div className="flex items-start justify-between gap-[10px]"><div><h2 className="m-0 text-base font-bold">Hourly distribution</h2><p className="mt-[5px] mb-0 text-[13px] text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">Recorded visits by hour of day</p></div></div><div className="mt-[14px] h-[205px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={hourlyData}><CartesianGrid stroke={chartColors.grid} vertical={false}/><XAxis dataKey="hour" interval={5} tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false}/><YAxis allowDecimals={false} tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ background: chartColors.tooltipBackground, border: `1px solid ${chartColors.tooltipBorder}`, borderRadius: 10, color: chartColors.tooltipText }}/><Bar dataKey="visits" fill="#7895ff" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div></section>
  </>;
}
