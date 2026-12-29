import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays, Clock3, Globe2 } from "lucide-react";
import { formatDuration, getMostActiveHour } from "../dashboardUtils.js";
import { ChartDataTable, StatCard } from "../components/DashboardComponents.jsx";

export default function TimeAnalytics({ totalSeconds, totalVisits, hourlyData, domains, theme }) {
  const chartColors = theme === "dark"
    ? { grid: "var(--color-slate-800)", axis: "var(--color-slate-400)", tooltipBackground: "var(--color-slate-800)", tooltipBorder: "var(--color-slate-700)", tooltipText: "var(--color-slate-100)" }
    : { grid: "var(--color-gray-200)", axis: "var(--color-gray-500)", tooltipBackground: "var(--color-white)", tooltipBorder: "var(--color-gray-300)", tooltipText: "var(--color-gray-800)" };
  const busiestHour = hourlyData.reduce((best, item) => !best || item.minutes > best.minutes ? item : best, null);
  const hourlySummary = busiestHour && busiestHour.minutes > 0
    ? `Tracked time by hour of day. Peak: ${busiestHour.minutes} minutes at ${busiestHour.hour}.`
    : "No tracked time by hour of day for this period.";
  return <>
    <section className="mb-4.25 grid grid-cols-4 gap-3.25 max-[1050px]:grid-cols-2">
      <StatCard icon={Clock3} label="Active time" value={formatDuration(totalSeconds)} note="Selected date range" />
      <StatCard icon={CalendarDays} label="Average interval length" value={formatDuration(totalVisits ? totalSeconds / totalVisits : 0)} note="Average time in each tracked interval" />
      <StatCard icon={BarChart3} label="Most active hour" value={getMostActiveHour(hourlyData)} note="Hour with the most tracked time" />
      <StatCard icon={Globe2} label="Top site" value={domains[0]?.domain || "—"} note={domains[0] ? formatDuration(domains[0].seconds) : "No activity"} />
    </section>
    <section className="rounded-[10px] border border-slate-700 bg-slate-900 px-4.25 pt-4.25 pb-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
      <div className="flex items-start justify-between gap-2.5">
        <div><h2 className="m-0 text-base font-bold">Tracked time by hour</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Time recorded in each hour of the day</p></div>
      </div>
      <div className="mt-3.5" role="img" aria-label={hourlySummary}>
        <div className="h-51.25" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourlyData}>
              <CartesianGrid stroke={chartColors.grid} vertical={false}/>
              <XAxis dataKey="hour" interval={5} tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false}/>
              <YAxis tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false}/>
              <Tooltip contentStyle={{ background: chartColors.tooltipBackground, border: `1px solid ${chartColors.tooltipBorder}`, borderRadius: 10, color: chartColors.tooltipText }}/>
              <Bar dataKey="minutes" fill="var(--color-indigo-400)" radius={[4,4,0,0]}/>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <ChartDataTable caption="Tracked time by hour of day" columns={["Hour", "Minutes"]} rows={hourlyData.map((item) => [item.hour, `${item.minutes} minutes`])} />
    </section>
  </>;
}
