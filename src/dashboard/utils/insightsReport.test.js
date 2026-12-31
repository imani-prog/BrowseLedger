import { test } from "vitest";
import assert from "node:assert/strict";
import { buildInsightsCsv, buildInsightsReport, formatPeriodLabel } from "./insightsReport.js";

const RANGE_START = new Date(2026, 11, 25).getTime();
const RANGE_END = new Date(2027, 0, 1).getTime();

function record({ domain = "example.com", day = 29, hour = 10, seconds = 120, tabId = 1 } = {}) {
  const startedAt = new Date(2026, 11, day, hour, 0, 0).getTime();
  return {
    id: `${domain}-${day}-${hour}`,
    tabId,
    windowId: 1,
    url: `https://${domain}/page?token=secret`,
    title: domain,
    startedAt,
    endedAt: startedAt + seconds * 1000,
    clippedStartedAt: startedAt,
    clippedEndedAt: startedAt + seconds * 1000,
    durationSeconds: seconds,
    domain
  };
}

test("buildInsightsReport produces summary, comparisons, behavior and site rankings", () => {
  const report = buildInsightsReport({
    filteredActivity: [
      record({ domain: "www.example.com", day: 29, hour: 10, seconds: 3600, tabId: 1 }),
      record({ domain: "www.example.com", day: 29, hour: 11, seconds: 1800, tabId: 1 }),
      record({ domain: "news.example.org", day: 30, hour: 9, seconds: 900, tabId: 2 })
    ],
    previousActivity: [
      record({ domain: "www.example.com", day: 22, hour: 9, seconds: 1200, tabId: 1 })
    ],
    period: "7d",
    rangeStart: RANGE_START,
    rangeEnd: RANGE_END,
    generatedAt: new Date(2026, 11, 31, 12, 0, 0).getTime()
  });

  assert.equal(report.periodLabel, "Last 7 days");
  assert.deepEqual(report.dateRange, { start: "2026-12-25", end: "2026-12-31" });
  assert.equal(report.summary.trackedSeconds, 6300);
  assert.equal(report.summary.activeDays, 2);
  assert.equal(report.summary.periodDays, 7);
  assert.equal(report.summary.sessions, 2);
  assert.equal(report.summary.trackedIntervals, 3);
  assert.equal(report.summary.siteCount, 2);
  assert.equal(report.comparisonState.available, true);
  assert.equal(report.showComparisonCards, true);
  assert.equal(report.comparisons.length, 7);
  assert.match(report.comparisons[0].description, /increased 425\.0%/);
  assert.equal(report.behavior.mostFrequentSite.domain, "example.com");
  assert.equal(report.behavior.mostFrequentSite.activeDays, 1);
  assert.equal(report.sites[0].domain, "example.com");
  assert.equal(report.sites[0].seconds, 5400);
  assert.equal(report.sites[0].sessions, 1);
  assert.ok(Math.abs(report.sites[0].sharePercent - (5400 / 6300) * 100) < 0.001);
  assert.equal(report.sites[0].changePercent, 350);
  assert.equal(report.sites[1].isNew, true);
  assert.equal(report.sites[0].intervals, 2);
  assert.equal(report.sites[0].averageSessionDisplay, "1h 30m");
  assert.equal(report.sites[0].averageActiveDayDisplay, "1h 30m");
  assert.equal(report.sites[1].averageSessionDisplay, "15m");
  assert.equal(report.sites[1].averageActiveDayDisplay, "15m");
  assert.equal(report.siteAnalysis.topSite.domain, "example.com");
  assert.equal(report.siteAnalysis.topThreeCount, 2);
  assert.equal(report.siteAnalysis.topThreeSharePercent, 100);
  assert.equal(report.siteAnalysis.remainingSiteCount, 0);
  assert.equal(report.siteAnalysis.newSiteCount, 1);
  assert.equal(report.siteAnalysis.returningSiteCount, 1);
  assert.equal(report.siteAnalysis.concentrationLabel, "Concentrated");
  assert.match(report.siteAnalysis.summary, /example\.com led with 1h 30m \(85\.7% of tracked time\)\. Both sites together accounted for 100\.0% of tracked time\./);
  assert.equal(report.siteAnalysis.distribution.length, 2);
  assert.ok(!JSON.stringify(report).includes("token=secret"));
});

test("buildInsightsReport keeps current insights when the previous period is empty", () => {
  const report = buildInsightsReport({
    filteredActivity: [record({ seconds: 120 })],
    previousActivity: [],
    period: "7d",
    rangeStart: RANGE_START,
    rangeEnd: RANGE_END
  });

  assert.equal(report.comparisonState.available, false);
  assert.equal(report.showComparisonCards, true);
  assert.match(report.comparisonState.message, /Current-period insights remain available/);
  assert.match(report.comparisons[0].description, /The selected period recorded 2m/);
  assert.match(report.comparisons[5].description, /1 site had tracked time in the selected period/);
});

test("buildInsightsReport with no activity reports an empty period", () => {
  const report = buildInsightsReport({
    filteredActivity: [],
    previousActivity: [],
    period: "custom",
    rangeStart: RANGE_START,
    rangeEnd: RANGE_END
  });

  assert.equal(report.periodLabel, "Custom range");
  assert.equal(report.summary.trackedSeconds, 0);
  assert.equal(report.summary.siteCount, 0);
  assert.equal(report.showComparisonCards, false);
  assert.match(report.comparisonState.message, /No activity was recorded in either/);
  assert.equal(report.behavior.mostFrequentSite, null);
  assert.equal(report.behavior.weeklyRhythm, null);
  assert.deepEqual(report.sites, []);
  assert.equal(report.siteAnalysis.topSite, null);
  assert.equal(report.siteAnalysis.concentrationLabel, "No activity");
  assert.match(report.siteAnalysis.summary, /No site activity/);
  assert.deepEqual(report.siteAnalysis.distribution, []);
});

test("buildInsightsCsv writes organized sections, numeric values and site rows", () => {
  const report = buildInsightsReport({
    filteredActivity: [
      record({ domain: "example.com", seconds: 3600 }),
      record({ domain: "=cmd.example", seconds: 600 })
    ],
    previousActivity: [],
    period: "7d",
    rangeStart: RANGE_START,
    rangeEnd: RANGE_END
  });
  const csv = buildInsightsCsv(report);

  assert.ok(csv.includes('"BrowseLedger insights report"'));
  assert.ok(csv.includes('"Summary"'));
  assert.ok(csv.includes('"Tracked time (seconds)","4200","1h 10m"'));
  assert.ok(csv.includes('"Period changes"'));
  assert.ok(csv.includes('"Change in tracked time","1h 10m","0m","","The selected period recorded 1h 10m; there was no previous estimated active-tab time to compare."'));
  assert.ok(csv.includes('"Behavior patterns"'));
  assert.ok(csv.includes('"Site analysis"'));
  assert.ok(csv.includes('"Leading site","example.com"'));
  assert.ok(csv.includes('"Tracked intervals","Avg. session (seconds)","Avg. session"'));
  assert.ok(!csv.includes("Change (%)"));
  assert.ok(csv.includes('"Top 3 sites share (%)","100"'));
  assert.ok(csv.includes('"Sites"'));
  assert.ok(csv.includes('"Site","Time spent (seconds)","Time spent","Share (%)","Sessions","Tracked intervals","Avg. session (seconds)","Avg. session","Active days","Avg. active day (seconds)","Avg. active day"'));
  assert.ok(csv.includes('"example.com","3600","1h 0m","85.7","1","1","3600","1h 0m","1","3600","1h 0m"'));
  assert.ok(csv.includes("\"'=cmd.example\""));
  assert.ok(!csv.includes("token=secret"));
  assert.ok(csv.includes('"Measurement notes"'));
  assert.ok(!csv.includes("142857"));
});

test("formatPeriodLabel gives readable names and falls back safely", () => {
  assert.equal(formatPeriodLabel("90d"), "Last 90 days");
  assert.equal(formatPeriodLabel("yesterday"), "Yesterday");
  assert.equal(formatPeriodLabel("weird"), "weird");
  assert.equal(formatPeriodLabel(""), "Selected range");
});
