import { buildExportFilename, downloadFile } from "./exports.js";
import { buildInsightsCsv } from "./insightsReport.js";

export function downloadInsightsCsv(report) {
  const filename = buildExportFilename({
    kind: "insights",
    period: report.period,
    rangeStart: report.range?.start,
    rangeEnd: report.range?.end,
    extension: "csv"
  });
  downloadFile(filename, buildInsightsCsv(report), "text/csv;charset=utf-8");
}
