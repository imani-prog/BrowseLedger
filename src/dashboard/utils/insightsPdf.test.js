import { test } from "vitest";
import assert from "node:assert/strict";
import { buildInsightsReport } from "./insightsReport.js";
import { createInsightsPdf } from "./insightsPdf.js";

const RANGE_START = new Date(2026, 11, 25).getTime();
const RANGE_END = new Date(2027, 0, 1).getTime();

function activity(day, seconds) {
  const startedAt = new Date(2026, 11, day, 10, 0, 0).getTime();
  return {
    tabId: 1,
    windowId: 1,
    url: "https://www.example.com/page",
    title: "Example",
    startedAt,
    endedAt: startedAt + seconds * 1000,
    clippedStartedAt: startedAt,
    clippedEndedAt: startedAt + seconds * 1000,
    durationSeconds: seconds,
    domain: "example.com"
  };
}

test("createInsightsPdf builds a multi-page PDF report with metadata", async () => {
  const report = buildInsightsReport({
    filteredActivity: [
      activity(29, 3600),
      {
        ...activity(30, 1800),
        tabId: 2,
        url: "https://news.example.org/story",
        domain: "example.org"
      }
    ],
    previousActivity: [activity(22, 1200)],
    period: "7d",
    rangeStart: RANGE_START,
    rangeEnd: RANGE_END
  });
  const doc = await createInsightsPdf(report, { compress: false });
  const bytes = new Uint8Array(doc.output("arraybuffer"));

  assert.equal(doc.getNumberOfPages(), 2);
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), "%PDF");
  const pdfText = Buffer.from(bytes).toString("latin1");
  assert.ok(pdfText.includes("Browsing Activity Report"));
  assert.ok(pdfText.includes("Executive Summary"));
  assert.ok(pdfText.includes("Period Comparisons"));
  assert.ok(pdfText.includes("Behavior Patterns"));
  assert.ok(pdfText.includes("Site Distribution"));
  assert.ok(pdfText.includes("Site ranking"));
  assert.ok(pdfText.includes("Notes and Methodology"));
});

test("createInsightsPdf handles an empty period without failing", async () => {
  const report = buildInsightsReport({
    filteredActivity: [],
    previousActivity: [],
    period: "today",
    rangeStart: RANGE_START,
    rangeEnd: RANGE_END
  });
  const doc = await createInsightsPdf(report, { compress: false });

  assert.ok(doc.getNumberOfPages() >= 1);
  assert.ok(doc.output("arraybuffer").byteLength > 1000);
  const pdfText = Buffer.from(new Uint8Array(doc.output("arraybuffer"))).toString("latin1");
  assert.ok(pdfText.includes("No browsing activity was recorded during the selected period."));
});
