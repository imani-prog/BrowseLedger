import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from "recharts";
import { Clock3, Download, Globe2, MousePointerClick } from "lucide-react";
import { formatBytes, formatDuration } from "../dashboardUtils.js";
import { EmptyState, StatCard, NetworkPanel, WebsitesPanel } from "../components/DashboardComponents.jsx";

export default function Overview({
  totalSeconds, uniqueSites, totalVisits, requestBytes, chartData, hourlyData,
  visibleDomains, query, setQuery, sort, setSort, loading, exportCsv, filteredRequests, theme
}) {
  const chartColors = theme === "dark"
    ? { grid: "#263246", axis: "#8c9ab0", tooltipBackground: "#172235", tooltipBorder: "#2b3a51", tooltipText: "#eef3ff", activeBar: "#43b9a6" }
    : { grid: "#e5e7eb", axis: "#6b7280", tooltipBackground: "#ffffff", tooltipBorder: "#d1d5db", tooltipText: "#1f2937", activeBar: "#5878ec" };
  return <>
    <section className="mb-[17px] grid grid-cols-4 gap-[13px] max-[1050px]:grid-cols-2">
      <StatCard icon={Clock3} label="Time on websites" value={formatDuration(totalSeconds)} note="Tracked active-tab time" />
      <StatCard icon={Globe2} label="Unique websites" value={uniqueSites.toLocaleString()} note="Domains with recorded activity" />
      <StatCard icon={MousePointerClick} label="Recorded visits" value={totalVisits.toLocaleString()} note="Tracked tab activity segments" />
      <StatCard icon={Download} label="Observed response bytes" value={formatBytes(requestBytes)} note="Partial network estimate" />
    </section>
    <section className="mb-[15px] grid grid-cols-[1.4fr_1fr] gap-[14px] max-[760px]:grid-cols-1">
      <div className="min-w-0 rounded-[10px] border border-[#243249] bg-[#121e30] px-[17px] pt-[17px] pb-[10px] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white">
        <div className="flex items-start justify-between gap-[10px]"><div><h2 className="m-0 text-base font-bold">Browsing time</h2><p className="mt-[5px] mb-0 text-[13px] text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">Time recorded per day</p></div><span className="flex items-center gap-[6px] whitespace-nowrap rounded-[5px] bg-[#1a2a41] px-2 py-[6px] text-[11px] text-[#9eb0cb] group-data-[theme=light]:bg-[#f3f4f6] group-data-[theme=light]:text-[#596579]"><Clock3 size={14} /> Minutes</span></div>
        {chartData.length ? <div className="mt-[14px] h-[205px]"><ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 12, right: 10, left: -16, bottom: 0 }}>
            <defs><linearGradient id="timeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6c8cff" stopOpacity={0.28} /><stop offset="95%" stopColor="#6c8cff" stopOpacity={0.01} /></linearGradient></defs>
            <CartesianGrid stroke={chartColors.grid} vertical={false} />
            <XAxis dataKey="date" tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ background: chartColors.tooltipBackground, border: `1px solid ${chartColors.tooltipBorder}`, borderRadius: 10, color: chartColors.tooltipText }} />
            <Area type="monotone" dataKey="minutes" stroke="#7895ff" strokeWidth={2.5} fill="url(#timeFill)" />
          </AreaChart>
        </ResponsiveContainer></div> : <EmptyState text="No browsing activity recorded for this period yet." />}
      </div>
      <div className="min-w-0 rounded-[10px] border border-[#243249] bg-[#121e30] px-[17px] pt-[17px] pb-[10px] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white">
        <div className="flex items-start justify-between gap-[10px]"><div><h2 className="m-0 text-base font-bold">Active hours</h2><p className="mt-[5px] mb-0 text-[13px] text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">When browsing activity was recorded</p></div><span className="flex items-center gap-[6px] whitespace-nowrap rounded-[5px] bg-[#1a2a41] px-2 py-[6px] text-[11px] text-[#9eb0cb] group-data-[theme=light]:bg-[#f3f4f6] group-data-[theme=light]:text-[#596579]">24 hours</span></div>
        <div className="mt-[14px] h-[205px]"><ResponsiveContainer width="100%" height="100%">
          <BarChart data={hourlyData} margin={{ top: 12, right: 4, left: -24, bottom: 0 }}>
            <CartesianGrid stroke={chartColors.grid} vertical={false} />
            <XAxis dataKey="hour" interval={5} tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: chartColors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ background: chartColors.tooltipBackground, border: `1px solid ${chartColors.tooltipBorder}`, borderRadius: 10, color: chartColors.tooltipText }} />
            <Bar dataKey="visits" fill={chartColors.activeBar} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer></div>
      </div>
    </section>
    <WebsitesPanel {...{ visibleDomains, query, setQuery, sort, setSort, loading, exportCsv }} />
    <NetworkPanel filteredRequests={filteredRequests} requestBytes={requestBytes} />
  </>;
}
