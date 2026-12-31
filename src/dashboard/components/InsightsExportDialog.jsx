import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileJson, FileSpreadsheet, FileText, LoaderCircle, X } from "lucide-react";
import { buildExportFilename } from "../utils/exports.js";
import { buildInsightsCsv, formatSegmentDuration } from "../utils/insightsReport.js";

const FORMATS = [
  {
    id: "pdf",
    label: "PDF report",
    shortLabel: "PDF",
    icon: FileText,
    description: "A formal, print-ready document with every insight.",
    extension: "pdf"
  },
  {
    id: "csv",
    label: "CSV",
    shortLabel: "CSV",
    icon: FileSpreadsheet,
    description: "Structured sections that open cleanly in a spreadsheet.",
    extension: "csv"
  },
  {
    id: "json",
    label: "JSON",
    shortLabel: "JSON",
    icon: FileJson,
    description: "Structured insights plus the complete underlying records.",
    extension: "json"
  }
];

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
}

function comparisonChange(item) {
  if (item.key === "site-changes" || item.key === "activity-regularity") return "-";
  if (!item.previousValue && !item.currentValue) return "-";
  if (!item.previousValue) return "n/a";
  if (!item.changePercent) return "0.0%";
  return `${item.changePercent > 0 ? "+" : ""}${item.changePercent.toFixed(1)}%`;
}

function ReportDocumentPreview({ report }) {
  const { summary, behavior } = report;
  const range = report.dateRange ? `${report.dateRange.start} to ${report.dateRange.end}` : report.periodLabel;
  const summarySentence = summary.trackedSeconds > 0
    ? `During the selected period, BrowseLedger recorded ${summary.trackedTimeDisplay} of estimated active-tab time across ${summary.siteCount} ${summary.siteCount === 1 ? "site" : "sites"}, grouped into ${summary.sessions} ${summary.sessions === 1 ? "session" : "sessions"} from ${summary.trackedIntervals} tracked ${summary.trackedIntervals === 1 ? "interval" : "intervals"}. Activity was recorded on ${summary.activeDays} of ${summary.periodDays} days.`
    : "No browsing activity was recorded during the selected period.";

  const metricRows = [
    ["Tracked time", summary.trackedTimeDisplay, "Active days", `${summary.activeDays} of ${summary.periodDays} days`],
    ["Sessions", summary.sessions.toLocaleString(), "Tracked intervals", summary.trackedIntervals.toLocaleString()],
    ["Sites", summary.siteCount.toLocaleString(), "Average active day", summary.averageActiveDayDisplay],
    ["Average session", summary.averageSessionDisplay, "Average interval", summary.averageIntervalDisplay]
  ];

  const siteAnalysis = report.siteAnalysis;
  const siteMetricRows = siteAnalysis?.topSite ? [
    ["Leading site", siteAnalysis.topSite.domain, siteAnalysis.topThreeCount === 1 ? "Top site share" : `Top ${siteAnalysis.topThreeCount} sites share`, `${siteAnalysis.topThreeSharePercent.toFixed(1)}%`],
    ["Concentration", siteAnalysis.concentrationLabel, "Remaining sites", siteAnalysis.remainingSiteCount.toLocaleString()],
    ["Remaining share", `${siteAnalysis.remainingSharePercent.toFixed(1)}%`, "New sites", siteAnalysis.newSiteCount.toLocaleString()],
    ["Returning sites", siteAnalysis.returningSiteCount.toLocaleString(), "Previous-period sites", siteAnalysis.previousSiteCount.toLocaleString()]
  ] : [];

  const behaviorRows = [
    ["Site used on the most days", behavior.mostFrequentSite?.domain || "No activity", behavior.siteUsedMostDaysText],
    ["Average time on active days", summary.activeDays ? summary.averageActiveDayDisplay : "No activity", behavior.averageActiveDayText],
    ["Weekly rhythm", behavior.weeklyRhythm?.weekday || "No activity", behavior.weeklyRhythmText],
    ["Longest tracked interval", behavior.longestInterval?.durationDisplay || "No activity", behavior.longestIntervalText]
  ];

  return <div className="mx-auto min-h-full w-full max-w-[760px] bg-white px-8 py-8 text-[#212529] shadow-xl sm:px-12 sm:py-10">
    <div className="flex items-center justify-between border-b border-[#94a0ae] pb-2 font-sans text-[9px] font-semibold tracking-[0.14em] text-[#5c6570]">
      <span>BROWSELEDGER</span>
      <span>LOCAL-FIRST BROWSER ANALYTICS</span>
    </div>

    <h2 className="mt-7 mb-0 font-serif text-[34px] font-bold leading-tight text-[#1f3864]">Browsing Activity Report</h2>
    <p className="mt-2 mb-0 font-serif text-[15px] text-[#5c6570]">{report.periodLabel} &nbsp;|&nbsp; {range}</p>
    <p className="mt-3 mb-0 max-w-[640px] font-serif text-[12.5px] leading-relaxed text-[#5c6570]">
      This report summarises locally recorded browsing activity for the selected period. Figures are estimates derived from active-tab tracked intervals and are not verified attention.
    </p>

    <dl className="mt-5 mb-0 grid grid-cols-[120px_1fr] gap-x-5 gap-y-1.5 border-b border-[#d1d7de] pb-4 font-serif text-[12px]">
      {[
        ["REPORT PERIOD", report.periodLabel],
        ["DATE RANGE", range],
        ["GENERATED", report.generatedAt],
        ["PREPARED BY", "BrowseLedger (local browser extension)"],
        ["DATA LOCATION", "This device only"]
      ].map(([label, value]) => <div key={label} className="contents">
        <dt className="font-sans text-[9px] font-bold tracking-[0.08em] text-[#5c6570] pt-0.5">{label}</dt>
        <dd className="m-0">{value}</dd>
      </div>)}
    </dl>

    <section className="mt-8">
      <h3 className="border-b border-[#94a0ae] pb-1.5 font-serif text-[19px] font-bold text-[#1f3864]">1. Executive Summary</h3>
      <p className="mt-3 mb-0 font-serif text-[12.5px] leading-relaxed">{summarySentence}</p>
      <div className="mt-5 border-t border-b border-[#94a0ae]">
        {metricRows.map((row, index) => <div key={row[0]} className={`grid grid-cols-2 gap-6 py-2 font-serif text-[12px] ${index > 0 ? "border-t border-[#d1d7de]" : ""}`}>
          {[0, 1].map((column) => <div key={column} className="flex items-baseline justify-between gap-4">
            <span className="text-[#5c6570]">{row[column * 2]}</span>
            <strong className="font-bold text-[#212529]">{row[column * 2 + 1]}</strong>
          </div>)}
        </div>)}
      </div>
    </section>

    <section className="mt-8">
      <h3 className="border-b border-[#94a0ae] pb-1.5 font-serif text-[19px] font-bold text-[#1f3864]">2. Period Comparisons</h3>
      <p className="mt-3 mb-0 font-serif text-[12px] leading-relaxed text-[#5c6570]">
        {report.comparisonState.available
          ? "The selected period is compared with the immediately preceding period of equal length."
          : report.comparisonState.message}
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left font-serif text-[11px]">
          <thead>
            <tr className="border-t-2 border-b border-[#1f3864] font-sans text-[9px] font-bold uppercase tracking-[0.04em] text-[#5c6570]">
              <th className="py-2 pr-3">Metric</th>
              <th className="py-2 pr-3">Current</th>
              <th className="py-2 pr-3">Previous</th>
              <th className="py-2 pr-3 text-right">Change</th>
              <th className="py-2">Summary</th>
            </tr>
          </thead>
          <tbody>
            {report.comparisons.map((item) => <tr key={item.key} className="border-b border-[#d1d7de] align-top">
              <th scope="row" className="py-2.5 pr-3 font-serif font-bold">{item.label}</th>
              <td className="py-2.5 pr-3 font-bold whitespace-nowrap">{item.currentDisplay}</td>
              <td className="py-2.5 pr-3 whitespace-nowrap text-[#5c6570]">{item.previousDisplay}</td>
              <td className={`py-2.5 pr-3 text-right whitespace-nowrap ${comparisonChange(item).startsWith("+") || comparisonChange(item).startsWith("-") && comparisonChange(item) !== "-" ? "font-bold text-[#1f3864]" : "text-[#5c6570]"}`}>{comparisonChange(item)}</td>
              <td className="py-2.5 text-[10.5px] leading-snug text-[#5c6570]">{item.description}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </section>

    <section className="mt-8">
      <h3 className="border-b border-[#94a0ae] pb-1.5 font-serif text-[19px] font-bold text-[#1f3864]">3. Behavior Patterns</h3>
      <div className="mt-4 border-t-2 border-b border-[#94a0ae]">
        <div className="grid grid-cols-[180px_1fr] gap-4 border-b border-[#94a0ae] py-2 font-sans text-[9px] font-bold uppercase tracking-[0.04em] text-[#5c6570]">
          <span>Pattern</span><span>Finding</span>
        </div>
        {behaviorRows.map(([label, value, description], index) => <div key={label} className={`grid grid-cols-[180px_1fr] gap-4 py-3 ${index > 0 ? "border-t border-[#d1d7de]" : ""}`}>
          <strong className="font-serif text-[12px]">{label}</strong>
          <div>
            <strong className="block font-serif text-[13px] text-[#1f3864]">{value}</strong>
            <span className="mt-1 block font-serif text-[11px] leading-relaxed text-[#5c6570]">{description}</span>
          </div>
        </div>)}
      </div>
    </section>

    <section className="mt-8">
      <h3 className="border-b border-[#94a0ae] pb-1.5 font-serif text-[19px] font-bold text-[#1f3864]">4. Site Distribution</h3>
      {report.sites.length && siteAnalysis?.topSite ? <>
        <p className="mt-3 mb-0 font-serif text-[12.5px] leading-relaxed">{siteAnalysis.summary}</p>
        <div className="mt-5 border-t border-b border-[#94a0ae]">
          {siteMetricRows.map((row, index) => <div key={row[0]} className={`grid grid-cols-2 gap-6 py-2 font-serif text-[12px] ${index > 0 ? "border-t border-[#d1d7de]" : ""}`}>
            {[0, 1].map((column) => <div key={column} className="flex items-baseline justify-between gap-4">
              <span className="text-[#5c6570]">{row[column * 2]}</span>
              <strong className="font-bold break-all text-right text-[#212529]">{row[column * 2 + 1]}</strong>
            </div>)}
          </div>)}
        </div>
        <h4 className="mt-5 mb-0 font-serif text-[14px] font-bold text-[#1f3864]">Site ranking</h4>
        <p className="mt-2 mb-0 font-serif text-[12px] leading-relaxed text-[#5c6570]">
          Sites are ranked by estimated active-tab time during the selected period. The share column shows each site's proportion of total tracked time.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left font-serif text-[11px]">
            <thead>
              <tr className="border-t-2 border-b border-[#1f3864] font-sans text-[9px] font-bold uppercase tracking-[0.04em] text-[#5c6570]">
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-3">Site</th>
                <th className="py-2 pr-3 text-right">Time</th>
                <th className="py-2 pr-3 text-right">Share</th>
                <th className="py-2 pr-3 text-right">Sessions</th>
                <th className="py-2 pr-3 text-right">Intervals</th>
                <th className="py-2 pr-3 text-right">Avg. session</th>
                <th className="py-2 pr-3 text-right">Active days</th>
                <th className="py-2 text-right">Avg. active day</th>
              </tr>
            </thead>
            <tbody>
              {report.sites.map((site, index) => <tr key={site.domain} className="border-b border-[#d1d7de]">
                <td className="py-2 pr-2 text-[#5c6570]">{index + 1}</td>
                <th scope="row" className="py-2 pr-3 font-serif font-bold break-all">{site.domain}</th>
                <td className="py-2 pr-3 text-right whitespace-nowrap">{formatSegmentDuration(site.seconds)}</td>
                <td className="py-2 pr-3 text-right whitespace-nowrap text-[#5c6570]">{site.sharePercent.toFixed(1)}%</td>
                <td className="py-2 pr-3 text-right text-[#5c6570]">{site.sessions.toLocaleString()}</td>
                <td className="py-2 pr-3 text-right text-[#5c6570]">{site.intervals.toLocaleString()}</td>
                <td className="py-2 pr-3 text-right whitespace-nowrap text-[#5c6570]">{site.averageSessionDisplay}</td>
                <td className="py-2 pr-3 text-right text-[#5c6570]">{site.activeDays.toLocaleString()}</td>
                <td className="py-2 text-right whitespace-nowrap text-[#5c6570]">{site.averageActiveDayDisplay}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </> : <p className="mt-3 mb-0 font-serif text-[12px] leading-relaxed text-[#5c6570]">No site activity was recorded during the selected period.</p>}
    </section>

    <section className="mt-8">
      <h3 className="border-b border-[#94a0ae] pb-1.5 font-serif text-[19px] font-bold text-[#1f3864]">5. Notes and Methodology</h3>
      <p className="mt-3 mb-0 font-serif text-[12px] leading-relaxed text-[#5c6570]">
        The following notes explain how these figures are produced and how they should be interpreted.
      </p>
      <ol className="mt-2 mb-0 list-decimal space-y-1.5 pl-7 font-serif text-[11.5px] leading-relaxed">
        {report.notes.map((note) => <li key={note} className="pl-1">{note}</li>)}
      </ol>
    </section>

    <div className="mt-9 flex items-center justify-between border-t border-[#d1d7de] pt-2 font-sans text-[9px] text-[#5c6570]">
      <span>BrowseLedger | Browsing Activity Report</span>
      <span>Document preview</span>
    </div>
  </div>;
}

export default function InsightsExportDialog({
  report,
  exportPdf,
  exportCsv,
  exportJson,
  onClose
}) {
  const [format, setFormat] = useState("pdf");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const panelRef = useRef(null);
  const activeFormat = FORMATS.find((item) => item.id === format) || FORMATS[0];

  const csvPreview = useMemo(() => buildInsightsCsv(report), [report]);
  const jsonPreview = useMemo(() => JSON.stringify(report, null, 2), [report]);

  const filename = useMemo(() => buildExportFilename({
    kind: "insights",
    period: report.period,
    rangeStart: report.range?.start,
    rangeEnd: report.range?.end,
    extension: activeFormat.extension
  }), [activeFormat.extension, report.period, report.range]);

  const previewMeta = useMemo(() => {
    if (format === "csv") {
      const bytes = new TextEncoder().encode(csvPreview).length;
      return `${csvPreview.split("\n").length} rows · ${formatBytes(bytes)}`;
    }
    if (format === "json") {
      const bytes = new TextEncoder().encode(jsonPreview).length;
      return `${formatBytes(bytes)} · insights section`;
    }
    return "A4 · formal report";
  }, [csvPreview, format, jsonPreview]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const panel = panelRef.current;
    const getFocusable = () => panel
      ? [...panel.querySelectorAll("button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex=\"-1\"])")]
      : [];
    getFocusable()[0]?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
    };
  }, [onClose]);

  const handleDownload = useCallback(async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError("");
    try {
      if (format === "pdf") await exportPdf(report);
      else if (format === "csv") await exportCsv(report);
      else await exportJson(report);
      onClose();
    } catch (error) {
      console.error(`Could not export ${activeFormat.shortLabel} report:`, error);
      setDownloadError(`Could not export ${activeFormat.shortLabel} report: ${error?.message || String(error)}`);
    } finally {
      setDownloading(false);
    }
  }, [activeFormat.shortLabel, downloading, exportCsv, exportJson, exportPdf, format, onClose, report]);

  async function handleFormatChange(nextFormat) {
    if (downloading || nextFormat === format) return;
    setFormat(nextFormat);
    setDownloadError("");
  }

  return <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-[2px] sm:p-5"
    onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
  >
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="insights-export-heading"
      className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-900"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-700 px-5 py-4 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-slate-50/80">
        <div className="min-w-0">
          <h2 id="insights-export-heading" className="m-0 text-base font-bold">Export report</h2>
          <p className="mt-0.5 mb-0 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">
            Preview the document, then download it in the format you need.
          </p>
        </div>
        <button
          type="button"
          aria-label="Close export dialog"
          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600 group-data-[theme=light]:hover:bg-gray-100"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-700 px-5 py-3 group-data-[theme=light]:border-gray-200">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Export format">
          {FORMATS.map((item) => {
            const Icon = item.icon;
            const selected = format === item.id;
            return <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${selected ? "bg-indigo-500 text-white" : "border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100"}`}
              disabled={downloading}
              onClick={() => handleFormatChange(item.id)}
            >
              <Icon size={14} aria-hidden="true" /> {item.label}
            </button>;
          })}
        </div>
        <span className="ml-auto text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600" aria-hidden="true">{previewMeta}</span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-slate-950/50 p-3 group-data-[theme=light]:bg-slate-100 sm:p-5" role="region" aria-label="Export preview">
        {format === "pdf" && <ReportDocumentPreview report={report} />}
        {format === "csv" && <pre className="m-0 min-h-full overflow-x-auto rounded-xl bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-800 shadow-sm" aria-label="CSV preview">{csvPreview}</pre>}
        {format === "json" && <div className="min-h-full">
          <p className="mb-2 mt-0 rounded-lg bg-slate-900/80 px-3 py-2 text-[11px] text-slate-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-600">
            Preview shows the structured insights section. The downloaded JSON also includes every activity and network record for the selected date range.
          </p>
          <pre className="m-0 overflow-x-auto rounded-xl bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-800 shadow-sm" aria-label="JSON preview">{jsonPreview}</pre>
        </div>}
      </div>

      <div className="flex flex-col gap-2 border-t border-slate-700 px-5 py-4 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="m-0 text-xs font-semibold text-slate-200 group-data-[theme=light]:text-gray-800">{activeFormat.description}</p>
          <p className="m-0 mt-0.5 truncate font-mono text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">{filename}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100"
            disabled={downloading}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-transparent bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={downloading}
            onClick={handleDownload}
          >
            {downloading ? <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
            {downloading ? "Preparing download…" : `Download ${activeFormat.shortLabel}`}
          </button>
        </div>
      </div>

      {downloadError && <p className="mx-5 mb-4 mt-0 rounded-lg border border-rose-900 bg-rose-950 px-3 py-2 text-xs text-rose-200 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" role="alert" aria-live="assertive" aria-atomic="true">{downloadError}</p>}
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{downloading ? `Preparing ${activeFormat.shortLabel} download…` : ""}</span>
    </div>
  </div>;
}
