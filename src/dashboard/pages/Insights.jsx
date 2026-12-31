import { useCallback, useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, Clock3, Download,
  Globe2, Info, Minus, MousePointerClick, ShieldCheck, Sparkles, Timer,
  TrendingDown, TrendingUp
} from "lucide-react";
import { WebsiteFavicon } from "../components/DashboardComponents.jsx";
import InsightsExportDialog from "../components/InsightsExportDialog.jsx";
import { formatSegmentDuration, buildInsightsReport } from "../utils/insightsReport.js";
import { getActivitySiteDomain } from "../../lib/siteDomains.js";

const MAX_VISIBLE_SITES = 8;

const CARD_CLASS = "rounded-[14px] border border-slate-700 bg-slate-900 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white";
const MUTED_CLASS = "text-slate-400 group-data-[theme=light]:text-gray-600";
const SUBTLE_CARD_CLASS = "rounded-xl border border-slate-700/80 bg-slate-900/60 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-slate-50/70";

const BEHAVIOR_ICONS = {
  "most-frequent": CalendarDays,
  "average-active-day": Clock3,
  "weekly-rhythm": BarChart3,
  "longest-interval": Timer
};

function comparisonBadge(item) {
  if (item.key === "site-changes" || item.key === "activity-regularity") return null;
  if (!item.previousValue && !item.currentValue) return { label: "No activity", tone: "neutral", icon: Minus };
  if (!item.previousValue) return { label: "No baseline", tone: "indigo", icon: Info };
  if (!item.changePercent) return { label: "No change", tone: "neutral", icon: Minus };
  const positive = item.changePercent > 0;
  return {
    label: `${positive ? "+" : ""}${item.changePercent.toFixed(1)}%`,
    tone: "indigo",
    icon: positive ? ArrowUpRight : ArrowDownRight
  };
}

function badgeClass(tone) {
  return tone === "indigo"
    ? "border-indigo-400/20 bg-indigo-500/10 text-indigo-300 group-data-[theme=light]:border-indigo-200 group-data-[theme=light]:bg-indigo-50 group-data-[theme=light]:text-indigo-700"
    : "border-slate-700 bg-slate-800 text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600";
}

function comparisonIcon(key) {
  switch (key) {
    case "tracked-time": return Clock3;
    case "sessions": return MousePointerClick;
    case "intervals": return Activity;
    case "average-session": return Timer;
    case "average-interval": return Timer;
    case "site-changes": return Globe2;
    default: return CalendarDays;
  }
}

function siteChangeDisplay(site) {
  if (site.isNew) return { label: "New this period", icon: Sparkles };
  if (site.changePercent === null) return { label: "No prior activity", icon: Minus };
  if (!site.changePercent) return { label: "No change", icon: Minus };
  const positive = site.changePercent > 0;
  return {
    label: `${positive ? "+" : ""}${site.changePercent.toFixed(1)}% vs previous period`,
    icon: positive ? TrendingUp : TrendingDown
  };
}

export default function Insights({
  exportCsv,
  exportJson,
  exportPdf,
  filteredActivity,
  previousActivity,
  period,
  rangeStart,
  rangeEnd
}) {
  const [exportOpen, setExportOpen] = useState(false);
  const closeExport = useCallback(() => setExportOpen(false), []);
  const report = useMemo(
    () => buildInsightsReport({
      filteredActivity,
      previousActivity,
      period,
      rangeStart,
      rangeEnd
    }),
    [filteredActivity, previousActivity, period, rangeStart, rangeEnd]
  );
  const siteUrls = useMemo(() => {
    const urls = new Map();
    (filteredActivity || []).forEach((record) => {
      const domain = record?.domain || getActivitySiteDomain(record);
      if (domain && record?.url && !urls.has(domain)) urls.set(domain, record.url);
    });
    return urls;
  }, [filteredActivity]);
  const { summary, behavior } = report;

  const summaryCards = [
    {
      label: "Tracked time",
      value: summary.trackedTimeDisplay,
      note: "Estimated active-tab time",
      icon: Clock3,
      iconClass: "bg-indigo-500/10 text-indigo-300 group-data-[theme=light]:bg-indigo-50 group-data-[theme=light]:text-indigo-700"
    },
    {
      label: "Active days",
      value: `${summary.activeDays} / ${summary.periodDays}`,
      note: "Days with recorded activity",
      icon: CalendarDays,
      iconClass: "bg-emerald-500/10 text-emerald-300 group-data-[theme=light]:bg-emerald-50 group-data-[theme=light]:text-emerald-700"
    },
    {
      label: "Sessions",
      value: summary.sessions.toLocaleString(),
      note: `${summary.trackedIntervals.toLocaleString()} tracked intervals`,
      icon: Activity,
      iconClass: "bg-sky-500/10 text-sky-300 group-data-[theme=light]:bg-sky-50 group-data-[theme=light]:text-sky-700"
    },
    {
      label: "Sites",
      value: summary.siteCount.toLocaleString(),
      note: "Sites with recorded activity",
      icon: Globe2,
      iconClass: "bg-amber-500/10 text-amber-300 group-data-[theme=light]:bg-amber-50 group-data-[theme=light]:text-amber-700"
    }
  ];

  const behaviorCards = [
    {
      key: "most-frequent",
      label: "Site used on the most days",
      value: behavior.mostFrequentSite?.domain || "No activity",
      description: behavior.siteUsedMostDaysText
    },
    {
      key: "average-active-day",
      label: "Average time on active days",
      value: summary.activeDays ? summary.averageActiveDayDisplay : "No activity",
      description: behavior.averageActiveDayText
    },
    {
      key: "weekly-rhythm",
      label: "Weekly rhythm",
      value: behavior.weeklyRhythm?.weekday || "No activity",
      description: behavior.weeklyRhythmText
    },
    {
      key: "longest-interval",
      label: "Longest tracked interval",
      value: behavior.longestInterval?.durationDisplay || "No activity",
      description: behavior.longestIntervalText
    }
  ];

  const visibleSites = report.sites.slice(0, MAX_VISIBLE_SITES);

  return <>
    <section className={`mb-5 overflow-hidden ${CARD_CLASS}`} aria-labelledby="insights-overview-heading">
      <div className="border-b border-slate-700/80 bg-gradient-to-br from-slate-800/80 via-slate-900 to-slate-900 px-5 py-5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:from-indigo-50/80 group-data-[theme=light]:via-white group-data-[theme=light]:to-white">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0 max-w-2xl flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/20 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 group-data-[theme=light]:border-indigo-200 group-data-[theme=light]:bg-indigo-50 group-data-[theme=light]:text-indigo-700">
              <Sparkles size={12} aria-hidden="true" /> Insights report
            </span>
            <h2 id="insights-overview-heading" className="mt-2.5 mb-0 text-xl font-[720] tracking-[-0.3px]">Your browsing at a glance</h2>
            <p className={`mt-1.5 mb-0 text-[13px] leading-relaxed ${MUTED_CLASS}`}>
              {report.periodLabel}{report.dateRange ? ` · ${report.dateRange.start} to ${report.dateRange.end}` : ""}. Review period changes, behavior patterns and the sites that shaped this range.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              aria-haspopup="dialog"
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-[9px] border border-transparent bg-indigo-500 px-3.5 py-2 text-xs font-[650] text-white shadow-md shadow-indigo-500/20 transition-colors hover:bg-indigo-400"
              onClick={() => setExportOpen(true)}
            >
              <Download size={14} aria-hidden="true" /> Export report
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 p-4 max-[1050px]:grid-cols-2 max-[560px]:grid-cols-1" aria-label="Period summary">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return <div key={card.label} className={`p-3.5 ${SUBTLE_CARD_CLASS}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className={`block text-[11px] font-semibold uppercase tracking-[0.45px] ${MUTED_CLASS}`}>{card.label}</span>
                <strong className="mt-2 block truncate text-[22px] font-[730] leading-none tracking-[-0.5px] tabular-nums">{card.value}</strong>
              </div>
              <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${card.iconClass}`}><Icon size={16} aria-hidden="true" /></span>
            </div>
            <p className={`mt-2 mb-0 text-[11px] leading-snug ${MUTED_CLASS}`}>{card.note}</p>
          </div>;
        })}
      </div>
    </section>

    <section className={`mb-5 p-5 ${CARD_CLASS}`} aria-labelledby="period-changes-heading">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-500/10 text-indigo-300 group-data-[theme=light]:bg-indigo-50 group-data-[theme=light]:text-indigo-700"><BarChart3 size={18} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 id="period-changes-heading" className="m-0 text-base font-bold">Period changes</h2>
          <p className={`mt-1 mb-0 text-[13px] leading-relaxed ${MUTED_CLASS}`}>Compared with the immediately preceding period of equal length</p>
        </div>
      </div>

      {!report.comparisonState.available && <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3.5 py-3 text-xs leading-relaxed text-indigo-200 group-data-[theme=light]:border-indigo-200 group-data-[theme=light]:bg-indigo-50 group-data-[theme=light]:text-indigo-800">
        <Info size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{report.comparisonState.message}</span>
      </div>}

      {report.showComparisonCards && <div className="mt-4 grid grid-cols-2 gap-3 max-[760px]:grid-cols-1">
        {report.comparisons.map((item) => {
          const Icon = comparisonIcon(item.key);
          const badge = comparisonBadge(item);
          const BadgeIcon = badge?.icon;
          return <article key={item.key} className={`p-4 ${SUBTLE_CARD_CLASS}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${MUTED_CLASS}`}><Icon size={14} aria-hidden="true" /></span>
                <h3 className={`m-0 text-xs font-semibold ${MUTED_CLASS}`}>{item.label}</h3>
              </div>
              {badge && <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeClass(badge.tone)}`}>
                {BadgeIcon && <BadgeIcon size={11} aria-hidden="true" />}
                {badge.label}
              </span>}
            </div>
            <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <strong className="text-xl font-[720] tracking-[-0.3px] tabular-nums">{item.currentDisplay}</strong>
              {report.comparisonState.available && <span className={`text-[11px] tabular-nums ${MUTED_CLASS}`}>previous {item.previousDisplay}</span>}
            </div>
            <p className={`mt-1.5 mb-0 text-xs leading-relaxed ${MUTED_CLASS}`}>{item.description}</p>
          </article>;
        })}
      </div>}
    </section>

    <section className={`mb-5 p-5 ${CARD_CLASS}`} aria-labelledby="behavior-patterns-heading">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-300 group-data-[theme=light]:bg-emerald-50 group-data-[theme=light]:text-emerald-700"><Activity size={18} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 id="behavior-patterns-heading" className="m-0 text-base font-bold">Behavior patterns</h2>
          <p className={`mt-1 mb-0 text-[13px] leading-relaxed ${MUTED_CLASS}`}>A plain-language view of when and how you browsed in this period</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-3 max-[1050px]:grid-cols-2 max-[600px]:grid-cols-1">
        {behaviorCards.map((card) => {
          const Icon = BEHAVIOR_ICONS[card.key];
          return <article key={card.key} className={`p-4 ${SUBTLE_CARD_CLASS}`}>
            <div className="flex items-center gap-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-slate-800 text-slate-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600 group-data-[theme=light]:shadow-sm"><Icon size={14} aria-hidden="true" /></span>
              <h3 className={`m-0 text-xs font-semibold ${MUTED_CLASS}`}>{card.label}</h3>
            </div>
            <strong className="mt-3 block truncate text-lg font-[720] tracking-[-0.2px]" title={card.value}>{card.value}</strong>
            <p className={`mt-1.5 mb-0 text-xs leading-relaxed ${MUTED_CLASS}`}>{card.description}</p>
          </article>;
        })}
      </div>
    </section>

    <section className={`mb-5 p-5 ${CARD_CLASS}`} aria-labelledby="site-activity-heading">
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-300 group-data-[theme=light]:bg-amber-50 group-data-[theme=light]:text-amber-700"><Globe2 size={18} aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 id="site-activity-heading" className="m-0 text-base font-bold">Site activity</h2>
            <p className={`mt-1 mb-0 text-[13px] leading-relaxed ${MUTED_CLASS}`}>Sites ranked by estimated active-tab time in the selected period</p>
          </div>
        </div>
        <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold ${MUTED_CLASS} group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-gray-100`}>
          <Globe2 size={12} aria-hidden="true" /> {summary.siteCount.toLocaleString()} site{summary.siteCount === 1 ? "" : "s"}
        </span>
      </div>

      {visibleSites.length ? <div className="mt-4 space-y-2.5">
        {visibleSites.map((site, index) => {
          const change = siteChangeDisplay(site);
          const ChangeIcon = change.icon;
          return <article key={site.domain} className={`p-3.5 ${SUBTLE_CARD_CLASS}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className={`w-4 shrink-0 text-right text-[11px] font-semibold tabular-nums ${MUTED_CLASS}`}>{index + 1}</span>
                <WebsiteFavicon domain={site.domain} pageUrl={siteUrls.get(site.domain)} />
                <strong className="truncate text-[13px] font-semibold">{site.domain}</strong>
              </div>
              <div className="flex shrink-0 items-baseline gap-3 text-right tabular-nums">
                <span className={`text-[11px] ${MUTED_CLASS}`}>{site.sharePercent.toFixed(1)}%</span>
                <strong className="text-[13px] font-semibold">{formatSegmentDuration(site.seconds)}</strong>
              </div>
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-800 group-data-[theme=light]:bg-gray-200" aria-hidden="true">
              <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(100, Math.max(0, site.sharePercent))}%` }} />
            </div>
            <div className={`mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] ${MUTED_CLASS}`}>
              <span>{site.sessions.toLocaleString()} session{site.sessions === 1 ? "" : "s"}</span>
              <span>{site.activeDays.toLocaleString()} active day{site.activeDays === 1 ? "" : "s"}</span>
              <span className="inline-flex items-center gap-1"><ChangeIcon size={11} aria-hidden="true" /> {change.label}</span>
            </div>
          </article>;
        })}
        {report.sites.length > visibleSites.length && <p className={`mb-0 mt-3 text-[11px] ${MUTED_CLASS}`}>Showing the top {visibleSites.length} of {report.sites.length.toLocaleString()} sites. Export the CSV or PDF for the full ranked list.</p>}
      </div> : <div className={`mt-4 flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 px-4 py-8 text-center text-xs group-data-[theme=light]:border-gray-300 ${MUTED_CLASS}`}>
        <Globe2 size={22} aria-hidden="true" />
        <span>No sites recorded for this date range.</span>
      </div>}
    </section>

    <section className={`p-5 ${CARD_CLASS}`} aria-labelledby="insights-notes-heading">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-800 text-slate-300 group-data-[theme=light]:bg-gray-100 group-data-[theme=light]:text-gray-600"><ShieldCheck size={18} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 id="insights-notes-heading" className="m-0 text-[13px] font-bold">About these numbers</h2>
          <ul className={`mt-2.5 mb-0 grid gap-1.5 pl-4 text-xs leading-relaxed ${MUTED_CLASS}`}>
            {report.notes.map((note) => <li key={note}>{note}</li>)}
          </ul>
        </div>
      </div>
    </section>

    {exportOpen && <InsightsExportDialog
      report={report}
      exportPdf={exportPdf}
      exportCsv={exportCsv}
      exportJson={exportJson}
      onClose={closeExport}
    />}
  </>;
}
