import { buildExportFilename, downloadFile } from "./exports.js";
import { formatSegmentDuration } from "./insightsReport.js";

const PAGE = {
  width: 210,
  height: 297,
  marginX: 20,
  contentWidth: 170,
  contentTop: 28,
  contentBottom: 274,
  footerLineY: 282
};

// Formal, print-friendly palette: dark ink, standard navy, neutral grays.
const COLORS = {
  ink: [33, 37, 41],
  navy: [31, 56, 100],
  gray: [92, 101, 112],
  rule: [148, 160, 174],
  hairline: [209, 215, 222],
  white: [255, 255, 255]
};

function ascii(value) {
  return String(value ?? "")
    .replace(/[—–]/g, "-")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/·/g, "|")
    .replace(/[^\x20-\x7E]/g, "-");
}

function setText(doc, color) {
  doc.setTextColor(color[0], color[1], color[2]);
}

function setDraw(doc, color) {
  doc.setDrawColor(color[0], color[1], color[2]);
}

function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatDateRange(report) {
  if (!report.dateRange) return report.periodLabel;
  return `${report.dateRange.start} to ${report.dateRange.end}`;
}

function drawRule(doc, y, color = COLORS.rule, width = 0.3) {
  setDraw(doc, color);
  doc.setLineWidth(width);
  doc.line(PAGE.marginX, y, PAGE.width - PAGE.marginX, y);
}

function ensureSpace(doc, y, needed, report) {
  if (y + needed <= PAGE.contentBottom) return y;
  doc.addPage();
  drawContinuationHeader(doc, report);
  return PAGE.contentTop + 2;
}

function drawContinuationHeader(doc, report) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.8);
  setText(doc, COLORS.gray);
  doc.text("BROWSELEDGER", PAGE.marginX, 16, { charSpace: 0.5 });
  doc.setFont("helvetica", "normal");
  doc.text(ascii(formatDateRange(report)), PAGE.width - PAGE.marginX, 16, { align: "right" });
  drawRule(doc, 19, COLORS.hairline, 0.2);
}

function drawParagraph(doc, text, y, report, options = {}) {
  const {
    x = PAGE.marginX,
    width = PAGE.contentWidth,
    font = "times",
    style = "normal",
    size = 9.3,
    color = COLORS.ink,
    lineHeight = 4.6,
    after = 3.5
  } = options;
  doc.setFont(font, style);
  doc.setFontSize(size);
  const lines = doc.splitTextToSize(ascii(text), width);
  let cursor = y;
  for (const line of lines) {
    cursor = ensureSpace(doc, cursor, lineHeight, report);
    doc.setFont(font, style);
    doc.setFontSize(size);
    setText(doc, color);
    doc.text(line, x, cursor);
    cursor += lineHeight;
  }
  return cursor + after;
}

function drawSectionHeading(doc, number, title, y, report) {
  y = ensureSpace(doc, y, 20, report);
  doc.setFont("times", "bold");
  doc.setFontSize(13);
  setText(doc, COLORS.navy);
  doc.text(`${number}. ${ascii(title)}`, PAGE.marginX, y);
  drawRule(doc, y + 2.4, COLORS.rule, 0.35);
  return y + 8.5;
}

function drawDocumentTitle(doc, report) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  setText(doc, COLORS.gray);
  doc.text("BROWSELEDGER", PAGE.marginX, 17, { charSpace: 0.8 });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.text("LOCAL-FIRST BROWSER ANALYTICS", PAGE.width - PAGE.marginX, 17, { align: "right" });
  drawRule(doc, 20.5, COLORS.rule, 0.35);

  doc.setFont("times", "bold");
  doc.setFontSize(24);
  setText(doc, COLORS.navy);
  doc.text("Browsing Activity Report", PAGE.marginX, 39);

  doc.setFont("times", "normal");
  doc.setFontSize(11);
  setText(doc, COLORS.gray);
  doc.text(ascii(`${report.periodLabel}  |  ${formatDateRange(report)}`), PAGE.marginX, 46.5);

  let y = drawParagraph(
    doc,
    "This report summarises locally recorded browsing activity for the selected period. Figures are estimates derived from active-tab tracked intervals and are not verified attention.",
    52.5,
    report,
    { size: 9.2, color: COLORS.gray, lineHeight: 4.4, after: 0 }
  );

  const fields = [
    ["Report period", report.periodLabel],
    ["Date range", formatDateRange(report)],
    ["Generated", report.generatedAt],
    ["Prepared by", "BrowseLedger (local browser extension)"],
    ["Data location", "This device only"]
  ];
  y += 4;
  for (const [label, value] of fields) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.7);
    setText(doc, COLORS.gray);
    doc.text(ascii(label).toUpperCase(), PAGE.marginX, y);
    doc.setFont("times", "normal");
    doc.setFontSize(9.4);
    setText(doc, COLORS.ink);
    doc.text(ascii(value), PAGE.marginX + 36, y);
    y += 4.8;
  }
  drawRule(doc, y + 0.5, COLORS.hairline, 0.2);
  return y + 8;
}

function drawMetricPairs(doc, report, rows, y) {
  const positions = [
    { label: PAGE.marginX, value: PAGE.marginX + 33 },
    { label: PAGE.marginX + 89, value: PAGE.marginX + 126 }
  ];
  const rowHeight = 7.6;
  y = ensureSpace(doc, y, rows.length * rowHeight + 2, report);
  drawRule(doc, y, COLORS.rule, 0.3);
  y += 5;
  rows.forEach((row, rowIndex) => {
    positions.forEach((position, columnIndex) => {
      const label = row[columnIndex * 2];
      const value = row[columnIndex * 2 + 1];
      doc.setFont("times", "normal");
      doc.setFontSize(8.6);
      setText(doc, COLORS.gray);
      doc.text(ascii(label), position.label, y);
      doc.setFont("times", "bold");
      doc.setFontSize(9.8);
      setText(doc, COLORS.ink);
      doc.text(ascii(value), position.value, y);
    });
    if (rowIndex < rows.length - 1) drawRule(doc, y + 3.1, COLORS.hairline, 0.15);
    y += rowHeight;
  });
  drawRule(doc, y - 3.6, COLORS.rule, 0.3);
  return y;
}

function drawKeyMetricsTable(doc, report, y) {
  const { summary } = report;
  const rows = [
    ["Tracked time", summary.trackedTimeDisplay, "Active days", `${summary.activeDays} of ${summary.periodDays} days`],
    ["Sessions", summary.sessions.toLocaleString(), "Tracked intervals", summary.trackedIntervals.toLocaleString()],
    ["Sites", summary.siteCount.toLocaleString(), "Average active day", summary.averageActiveDayDisplay],
    ["Average session", summary.averageSessionDisplay, "Average interval", summary.averageIntervalDisplay]
  ];
  return drawMetricPairs(doc, report, rows, y);
}

function fitSingleLine(doc, text, maxWidth, { font = "times", style = "normal", size = 8.6, minSize = 6.6 } = {}) {
  const content = ascii(text);
  let currentSize = size;
  doc.setFont(font, style);
  doc.setFontSize(currentSize);
  while (currentSize > minSize && doc.getTextWidth(content) > maxWidth) {
    currentSize -= 0.25;
    doc.setFontSize(currentSize);
  }
  if (doc.getTextWidth(content) <= maxWidth) return content;
  let truncated = content;
  while (truncated.length > 1 && doc.getTextWidth(`${truncated}...`) > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}...`;
}

function drawTableHeader(doc, columns, y) {
  drawRule(doc, y, COLORS.navy, 0.55);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.3);
  setText(doc, COLORS.gray);
  columns.forEach((column) => {
    const x = column.align === "right" ? column.x + column.width : column.x;
    doc.text(ascii(column.label).toUpperCase(), x, y + 5, { align: column.align || "left" });
  });
  drawRule(doc, y + 7.5, COLORS.rule, 0.3);
  return y + 7.5;
}

function cellLines(doc, cell, column) {
  const value = typeof cell === "object" ? cell.text : cell;
  const font = typeof cell === "object" && cell.font ? cell.font : column.font || "times";
  const style = typeof cell === "object" && cell.bold ? "bold" : "normal";
  const size = typeof cell === "object" && cell.size ? cell.size : column.size || 8.2;
  doc.setFont(font, style);
  doc.setFontSize(size);
  return doc.splitTextToSize(ascii(value), column.width - 1);
}

function drawTableRow(doc, cells, columns, y, rowHeight) {
  setDraw(doc, COLORS.hairline);
  doc.setLineWidth(0.15);
  doc.line(PAGE.marginX, y, PAGE.width - PAGE.marginX, y);
  cells.forEach((cell, index) => {
    const column = columns[index];
    const font = typeof cell === "object" && cell.font ? cell.font : column.font || "times";
    const style = typeof cell === "object" && cell.bold ? "bold" : "normal";
    const size = typeof cell === "object" && cell.size ? cell.size : column.size || 8.2;
    const color = typeof cell === "object" && cell.color ? cell.color : column.color || COLORS.ink;
    doc.setFont(font, style);
    doc.setFontSize(size);
    setText(doc, color);
    const lines = cellLines(doc, cell, column);
    const lineHeight = size * 0.46;
    const x = column.align === "right" ? column.x + column.width : column.x;
    doc.text(lines, x, y + 4.7, { align: column.align || "left", lineHeightFactor: lineHeight / (size * 0.3528) });
  });
  return rowHeight;
}

function drawFormalTable(doc, { columns, rows, y, report, headerLabels }) {
  y = ensureSpace(doc, y, 16, report);
  y = drawTableHeader(doc, columns, y);
  rows.forEach((row) => {
    const maxLines = Math.max(...row.map((cell, index) => cellLines(doc, cell, columns[index]).length), 1);
    const firstSize = typeof row[0] === "object" && row[0].size ? row[0].size : columns[0].size || 8.2;
    const rowHeight = Math.max(6.8, maxLines * (firstSize * 0.47) + 4.0);
    if (y + rowHeight > PAGE.contentBottom) {
      doc.addPage();
      drawContinuationHeader(doc, report);
      y = PAGE.contentTop + 2;
      y = drawTableHeader(doc, headerLabels ? columns.map((column, index) => ({ ...column, label: headerLabels[index] || column.label })) : columns, y);
    }
    drawTableRow(doc, row, columns, y, rowHeight);
    y += rowHeight;
  });
  drawRule(doc, y, COLORS.rule, 0.3);
  return y;
}

function changeCell(item) {
  if (item.key === "site-changes" || item.key === "activity-regularity") return { text: "-", color: COLORS.gray };
  if (!item.previousValue && !item.currentValue) return { text: "-", color: COLORS.gray };
  if (!item.previousValue) return { text: "n/a", color: COLORS.gray };
  if (!item.changePercent) return { text: "0.0%", color: COLORS.ink };
  const sign = item.changePercent > 0 ? "+" : "";
  return { text: `${sign}${item.changePercent.toFixed(1)}%`, bold: true, color: COLORS.navy };
}

function drawPeriodComparisons(doc, report, y) {
  const intro = report.comparisonState.available
    ? "The selected period is compared with the immediately preceding period of equal length."
    : report.comparisonState.message;
  y = drawParagraph(doc, intro, y, report, { size: 9.1, color: COLORS.gray, after: 2.5 });

  const columns = [
    { label: "Metric", x: PAGE.marginX, width: 40, size: 8.2 },
    { label: "Current", x: PAGE.marginX + 40, width: 21, size: 8.1 },
    { label: "Previous", x: PAGE.marginX + 61, width: 21, size: 8.1, color: COLORS.gray },
    { label: "Change", x: PAGE.marginX + 82, width: 18, size: 7.9, align: "right" },
    { label: "Summary", x: PAGE.marginX + 102, width: 68, size: 7.0, color: COLORS.gray }
  ];
  const rows = report.comparisons.map((item) => [
    { text: item.label, bold: true, size: 7.9 },
    { text: item.currentDisplay, bold: true, size: 8.0 },
    { text: item.previousDisplay, size: 7.9, color: COLORS.gray },
    changeCell(item),
    { text: item.description, size: 7.0, color: COLORS.gray }
  ]);
  return drawFormalTable(doc, { columns, rows, y, report });
}

function drawBehaviorPatterns(doc, report, y) {
  const behavior = report.behavior;
  const rows = [
    ["Site used on the most days", behavior.mostFrequentSite?.domain || "No activity", behavior.siteUsedMostDaysText],
    ["Average time on active days", report.summary.activeDays ? report.summary.averageActiveDayDisplay : "No activity", behavior.averageActiveDayText],
    ["Weekly rhythm", behavior.weeklyRhythm?.weekday || "No activity", behavior.weeklyRhythmText],
    ["Longest tracked interval", behavior.longestInterval?.durationDisplay || "No activity", behavior.longestIntervalText]
  ];
  const labelWidth = 48;
  const findingWidth = PAGE.contentWidth - labelWidth;
  y = ensureSpace(doc, y, 16, report);
  drawRule(doc, y, COLORS.navy, 0.55);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.7);
  setText(doc, COLORS.gray);
  doc.text("PATTERN", PAGE.marginX, y + 5);
  doc.text("FINDING", PAGE.marginX + labelWidth, y + 5);
  drawRule(doc, y + 7.5, COLORS.rule, 0.3);
  y += 7.5;

  rows.forEach(([label, value, description]) => {
    doc.setFont("times", "bold");
    doc.setFontSize(8.4);
    const labelLines = doc.splitTextToSize(ascii(label), labelWidth - 4);
    doc.setFont("times", "bold");
    doc.setFontSize(9.2);
    const valueLines = doc.splitTextToSize(ascii(value), findingWidth - 1);
    doc.setFont("times", "normal");
    doc.setFontSize(8);
    const descLines = doc.splitTextToSize(ascii(description), findingWidth - 1);
    const lineHeight = 3.5;
    const rowHeight = Math.max(14, valueLines.length * 3.9 + descLines.length * lineHeight + 6);
    if (y + rowHeight > PAGE.contentBottom) {
      doc.addPage();
      drawContinuationHeader(doc, report);
      y = PAGE.contentTop + 2;
      drawRule(doc, y, COLORS.navy, 0.55);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.7);
      setText(doc, COLORS.gray);
      doc.text("PATTERN", PAGE.marginX, y + 5);
      doc.text("FINDING", PAGE.marginX + labelWidth, y + 5);
      drawRule(doc, y + 7.5, COLORS.rule, 0.3);
      y += 7.5;
    }
    setDraw(doc, COLORS.hairline);
    doc.setLineWidth(0.15);
    doc.line(PAGE.marginX, y, PAGE.width - PAGE.marginX, y);
    doc.setFont("times", "bold");
    doc.setFontSize(8.4);
    setText(doc, COLORS.ink);
    doc.text(labelLines, PAGE.marginX, y + 4.8);
    doc.setFont("times", "bold");
    doc.setFontSize(9.2);
    setText(doc, COLORS.navy);
    doc.text(valueLines, PAGE.marginX + labelWidth, y + 4.8);
    let detailY = y + 5.2 + valueLines.length * 3.9;
    doc.setFont("times", "normal");
    doc.setFontSize(8);
    setText(doc, COLORS.gray);
    descLines.forEach((line) => {
      doc.text(line, PAGE.marginX + labelWidth, detailY);
      detailY += lineHeight;
    });
    y += rowHeight;
  });
  drawRule(doc, y, COLORS.rule, 0.3);
  return y;
}

function drawSiteDistribution(doc, report, y) {
  const sites = report.sites || [];
  const analysis = report.siteAnalysis;
  if (!sites.length || !analysis?.topSite) {
    return drawParagraph(doc, "No site activity was recorded during the selected period.", y, report, {
      size: 9.1,
      color: COLORS.gray
    });
  }

  y = drawParagraph(doc, analysis.summary, y, report, { size: 9.3, after: 2.5 });
  const topShareLabel = analysis.topThreeCount === 1 ? "Top site share" : `Top ${analysis.topThreeCount} sites share`;
  const metricRows = [
    ["Leading site", analysis.topSite.domain, topShareLabel, `${analysis.topThreeSharePercent.toFixed(1)}%`],
    ["Concentration", analysis.concentrationLabel, "Remaining sites", analysis.remainingSiteCount.toLocaleString()],
    ["Remaining share", `${analysis.remainingSharePercent.toFixed(1)}%`, "New sites", analysis.newSiteCount.toLocaleString()],
    ["Returning sites", analysis.returningSiteCount.toLocaleString(), "Previous-period sites", analysis.previousSiteCount.toLocaleString()]
  ];
  y = drawMetricPairs(doc, report, metricRows, y);

  y += 5;
  y = ensureSpace(doc, y, 24, report);
  doc.setFont("times", "bold");
  doc.setFontSize(10.4);
  setText(doc, COLORS.navy);
  doc.text("Site ranking", PAGE.marginX, y);
  y += 5;
  y = drawParagraph(
    doc,
    "Sites are ranked by estimated active-tab time during the selected period. The share column shows each site's proportion of total tracked time.",
    y,
    report,
    { size: 8.8, color: COLORS.gray, after: 2 }
  );
  const columns = [
    { label: "#", x: PAGE.marginX, width: 6, size: 7.4, color: COLORS.gray },
    { label: "Site", x: PAGE.marginX + 6, width: 38, size: 7.8, bold: true },
    { label: "Time", x: PAGE.marginX + 44, width: 18, size: 7.8, align: "right" },
    { label: "Share", x: PAGE.marginX + 62, width: 14, size: 7.5, align: "right", color: COLORS.gray },
    { label: "Sessions", x: PAGE.marginX + 76, width: 17, size: 7.5, align: "right", color: COLORS.gray },
    { label: "Intervals", x: PAGE.marginX + 93, width: 17, size: 7.5, align: "right", color: COLORS.gray },
    { label: "Avg. session", x: PAGE.marginX + 110, width: 20, size: 7.5, align: "right", color: COLORS.gray },
    { label: "Active days", x: PAGE.marginX + 130, width: 18, size: 7.3, align: "right", color: COLORS.gray },
    { label: "Avg. active day", x: PAGE.marginX + 148, width: 22, size: 7.3, align: "right", color: COLORS.gray }
  ];
  const rows = sites.map((site, index) => [
    { text: String(index + 1), size: 7.4, color: COLORS.gray },
    { text: site.domain, bold: true, size: 7.8 },
    { text: formatSegmentDuration(site.seconds), size: 7.8 },
    { text: `${site.sharePercent.toFixed(1)}%`, size: 7.5, color: COLORS.gray },
    { text: site.sessions.toLocaleString(), size: 7.5, color: COLORS.gray },
    { text: site.intervals.toLocaleString(), size: 7.5, color: COLORS.gray },
    { text: site.averageSessionDisplay, size: 7.5, color: COLORS.gray },
    { text: site.activeDays.toLocaleString(), size: 7.3, color: COLORS.gray },
    { text: site.averageActiveDayDisplay, size: 7.3, color: COLORS.gray }
  ]);

  y = ensureSpace(doc, y, 16, report);
  y = drawTableHeader(doc, columns, y);
  const rowHeight = 7.2;
  rows.forEach((row) => {
    if (y + rowHeight > PAGE.contentBottom) {
      doc.addPage();
      drawContinuationHeader(doc, report);
      y = PAGE.contentTop + 2;
      y = drawTableHeader(doc, columns, y);
    }
    setDraw(doc, COLORS.hairline);
    doc.setLineWidth(0.15);
    doc.line(PAGE.marginX, y, PAGE.width - PAGE.marginX, y);
    row.forEach((cell, columnIndex) => {
      const column = columns[columnIndex];
      const value = cell.text;
      const size = cell.size || 7.8;
      const font = "times";
      const style = cell.bold ? "bold" : "normal";
      const content = columnIndex === 1
        ? fitSingleLine(doc, value, column.width - 1, { font, style, size, minSize: 6.0 })
        : ascii(value);
      doc.setFont(font, style);
      doc.setFontSize(size);
      setText(doc, cell.color || COLORS.ink);
      const x = column.align === "right" ? column.x + column.width : column.x;
      doc.text(content, x, y + 4.9, { align: column.align || "left" });
    });
    y += rowHeight;
  });
  drawRule(doc, y, COLORS.rule, 0.3);
  return y;
}

function drawNotes(doc, report, y) {
  y = drawParagraph(
    doc,
    "The following notes explain how these figures are produced and how they should be interpreted.",
    y,
    report,
    { size: 9.1, color: COLORS.gray, after: 2.5 }
  );
  report.notes.forEach((note, index) => {
    const indent = 6;
    const text = `${index + 1}. ${ascii(note)}`;
    doc.setFont("times", "normal");
    doc.setFontSize(8.7);
    const lines = doc.splitTextToSize(text, PAGE.contentWidth - indent);
    for (const line of lines) {
      y = ensureSpace(doc, y, 4.5, report);
      doc.setFont("times", "normal");
      doc.setFontSize(8.7);
      setText(doc, COLORS.ink);
      doc.text(line, PAGE.marginX + indent, y);
      y += 4.3;
    }
    y += 1.6;
  });
  return y;
}

function drawFooters(doc, report) {
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawRule(doc, PAGE.footerLineY, COLORS.hairline, 0.2);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    setText(doc, COLORS.gray);
    doc.text("BrowseLedger | Browsing Activity Report", PAGE.marginX, 287);
    doc.text(`Generated ${ascii(report.generatedAt)}`, PAGE.width / 2, 287, { align: "center" });
    doc.text(`Page ${page} of ${totalPages}`, PAGE.width - PAGE.marginX, 287, { align: "right" });
  }
}

export async function createInsightsPdf(report, { compress = true } = {}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress });
  doc.setProperties({
    title: "Browsing Activity Report",
    subject: `${report.periodLabel} - ${formatDateRange(report)}`,
    author: "BrowseLedger",
    creator: "BrowseLedger"
  });

  let y = drawDocumentTitle(doc, report);

  y = drawSectionHeading(doc, 1, "Executive Summary", y, report);
  const { summary } = report;
  const summaryParagraph = summary.trackedSeconds > 0
    ? `During the selected period, BrowseLedger recorded ${summary.trackedTimeDisplay} of estimated active-tab time across ${pluralize(summary.siteCount, "site")}, grouped into ${pluralize(summary.sessions, "session")} from ${pluralize(summary.trackedIntervals, "tracked interval")}. Activity was recorded on ${summary.activeDays} of ${summary.periodDays} days.`
    : "No browsing activity was recorded during the selected period.";
  y = drawParagraph(doc, summaryParagraph, y, report, { size: 9.4, after: 4.5 });
  y = drawKeyMetricsTable(doc, report, y);

  y += 6;
  y = drawSectionHeading(doc, 2, "Period Comparisons", y, report);
  y = drawPeriodComparisons(doc, report, y);

  y += 6;
  y = ensureSpace(doc, y, 30, report);
  y = drawSectionHeading(doc, 3, "Behavior Patterns", y, report);
  y = drawBehaviorPatterns(doc, report, y);

  y += 6;
  y = ensureSpace(doc, y, 30, report);
  y = drawSectionHeading(doc, 4, "Site Distribution", y, report);
  y = drawSiteDistribution(doc, report, y);

  y += 10;
  y = ensureSpace(doc, y, 30, report);
  y = drawSectionHeading(doc, 5, "Notes and Methodology", y, report);
  drawNotes(doc, report, y);

  drawFooters(doc, report);
  return doc;
}

export async function downloadInsightsPdf(report) {
  const doc = await createInsightsPdf(report);
  const filename = buildExportFilename({
    kind: "insights",
    period: report.period,
    rangeStart: report.range?.start,
    rangeEnd: report.range?.end,
    extension: "pdf"
  });
  downloadFile(filename, doc.output("blob"), "application/pdf");
}
