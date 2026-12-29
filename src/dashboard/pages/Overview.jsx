import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from "recharts";
import { Clock3, Download, Globe2, MousePointerClick } from "lucide-react";
import { formatBytes, formatDuration } from "../dashboardUtils.js";
import { ChartDataTable, EmptyState, StatCard, NetworkPanel, TopWebsitesPanel } from "../components/DashboardComponents.jsx";

export default function Overview({
  totalSeconds, uniqueSites, totalSessions, totalVisits, requestBytes, chartData, hourlyData,
  domains, exportCsv, requestSummary, theme
}) {
  const chartColors = theme === "dark"
    ? { grid: "var(--color-slate-800)", axis: "var(--color-slate-400)", tooltipBackground: "var(--color-slate-800)", tooltipBorder: "var(--color-slate-700)", tooltipText: "var(--color-slate-100)", activeBar: "var(--color-emerald-400)" }
    : { grid: "var(--color-gray-200)", axis: "var(--color-gray-500)", tooltipBackground: "var(--color-white)", tooltipBorder: "var(--color-gray-300)", tooltipText: "var(--color-gray-800)", activeBar: "var(--color-indigo-500)" };
  const busiestDay = chartData.reduce((best, item) => !best || item.minutes > best.minutes ? item : best, null);
  const busiestHour = hourlyData.reduce((best, item) => !best || item.minutes > best.minutes ? item : best, null);
  const browsingSummary = chartData.length
    ? `Browsing time per day from ${chartData[0].date} to ${chartData[chartData.length - 1].date}. Peak: ${busiestDay.minutes} minutes on ${busiestDay.date}.`
    : "No browsing activity recorded for this period.";
  const hourlySummary = busiestHour && busiestHour.minutes > 0
    ? `Tracked time by hour of day. Peak: ${busiestHour.minutes} minutes at ${busiestHour.hour}.`
    : "No tracked time by hour of day for this period.";
  return <>
    <section className="mb-4.25 grid grid-cols-4 gap-3.25 max-[1050px]:grid-cols-2">
      <StatCard icon={Clock3} label="Time on sites" value={formatDuration(totalSeconds)} note="Tracked active-tab time" />
      <StatCard icon={Globe2} label="Unique sites" value={uniqueSites.toLocaleString()} note="Sites with recorded activity" />
      <StatCard icon={MousePointerClick} label="Sessions" value={totalSessions.toLocaleString()} note={`Merged from ${totalVisits.toLocaleString()} tracked intervals by tab and site`} />
      <StatCard icon={Download} label="Observed response bytes" value={formatBytes(requestBytes)} note="Partial network estimate" />
    </section>
    <section className="mb-3.75 grid grid-cols-[1.4fr_1fr] gap-3.5 max-[760px]:grid-cols-1">
      <div className="min-w-0 rounded-[10px] border border-slate-700 bg-slate-900 px-4.25 pt-4.25 pb-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
        <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Browsing time</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Time recorded per day</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><Clock3 size={14} /> Minutes</span></div>
        {chartData.length ? <>
          <div className="mt-3.5" role="img" aria-label={browsingSummary}>
            <div className="h-51.25" aria-hidden="true"><ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 12, right: 10, left: -16, bottom: 0 }}>
                <defs><linearGradient id="timeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-indigo-400)" stopOpacity={0.28} /><stop offset="95%" stopColor="var(--color-indigo-400)" stopOpacity={0.01} /></linearGradient></defs>
                <CartesianGrid stroke={chartColors.grid} vertical={false} />
                <XAxis dataKey="date" tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: chartColors.tooltipBackground, border: `1px solid ${chartColors.tooltipBorder}`, borderRadius: 10, color: chartColors.tooltipText }} />
                <Area type="monotone" dataKey="minutes" stroke="var(--color-indigo-400)" strokeWidth={2.5} fill="url(#timeFill)" />
              </AreaChart>
            </ResponsiveContainer></div>
          </div>
          <ChartDataTable caption="Browsing time by day" columns={["Date", "Minutes"]} rows={chartData.map((item) => [item.date, `${item.minutes} minutes`])} />
        </> : <EmptyState text="No browsing activity recorded for this period yet." />}
      </div>
      <div className="min-w-0 rounded-[10px] border border-slate-700 bg-slate-900 px-4.25 pt-4.25 pb-2.5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
        <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Active hours</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Tracked time by hour of day</p></div><span className="flex items-center gap-1.5 whitespace-nowrap rounded-[5px] bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600">24 hours</span></div>
        <div className="mt-3.5" role="img" aria-label={hourlySummary}>
          <div className="h-51.25" aria-hidden="true"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourlyData} margin={{ top: 12, right: 4, left: -24, bottom: 0 }}>
              <CartesianGrid stroke={chartColors.grid} vertical={false} />
              <XAxis dataKey="hour" interval={5} tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: chartColors.tooltipBackground, border: `1px solid ${chartColors.tooltipBorder}`, borderRadius: 10, color: chartColors.tooltipText }} />
              <Bar dataKey="minutes" fill={chartColors.activeBar} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer></div>
        </div>
        <ChartDataTable caption="Tracked time by hour of day" columns={["Hour", "Minutes"]} rows={hourlyData.map((item) => [item.hour, `${item.minutes} minutes`])} />
      </div>
    </section>
    <TopWebsitesPanel domains={domains} exportCsv={exportCsv} />
    <NetworkPanel requestSummary={requestSummary} />
  </>;
}
