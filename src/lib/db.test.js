import assert from "node:assert/strict";
import test from "node:test";
import { buildDailyTraffic, buildPageRequestBreakdown, buildRequestSummary } from "./db.js";

test("daily traffic sorts by timestamp and fills missing days", () => {
  const rangeStart = new Date(2026, 8, 2).getTime();
  const rangeEnd = new Date(2026, 10, 2).getTime();
  const septemberSecond = new Date(2026, 8, 2).getTime();
  const novemberFirst = new Date(2026, 10, 1).getTime();

  const dailyTraffic = buildDailyTraffic(
    new Map([
      [novemberFirst, 400],
      [septemberSecond, 200]
    ]),
    rangeStart,
    rangeEnd
  );

  assert.equal(dailyTraffic.length, 61);
  assert.equal(dailyTraffic[0].bytes, 200);
  assert.equal(dailyTraffic[0].date, new Date(septemberSecond).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  assert.equal(dailyTraffic[dailyTraffic.length - 1].bytes, 400);
  assert.equal(dailyTraffic[dailyTraffic.length - 1].date, new Date(novemberFirst).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  assert.equal(dailyTraffic.filter((day) => day.bytes === 0).length, 59);
});

test("request summary attributes first-party, third-party, page, and legacy requests", () => {
  const rangeStart = new Date(2026, 0, 1).getTime();
  const rangeEnd = new Date(2026, 0, 2).getTime();
  const startedAt = new Date(2026, 0, 1, 12, 0, 0).getTime();
  const records = [
    {
      url: "https://www.example.com/",
      resourceType: "main_frame",
      frameId: 0,
      tabId: 4,
      bytes: 30,
      statusCode: 200,
      startedAt
    },
    {
      url: "https://example.com/app.js",
      documentUrl: "https://www.example.com/articles/one",
      resourceType: "script",
      frameId: 0,
      tabId: 4,
      bytes: 50,
      statusCode: 200,
      startedAt
    },
    {
      url: "https://cdn.example.net/a.js",
      documentUrl: "https://www.example.com/articles/one",
      resourceType: "script",
      frameId: 0,
      tabId: 4,
      bytes: 100,
      statusCode: 200,
      startedAt
    },
    {
      url: "https://legacy.example.org/asset.png",
      resourceType: "image",
      bytes: 20,
      statusCode: 200,
      startedAt
    }
  ];

  const summary = buildRequestSummary(records, rangeStart, rangeEnd);
  assert.equal(summary.totalRequests, 4);
  assert.equal(summary.totalBytes, 200);
  assert.equal(summary.firstPartyRequests, 2);
  assert.equal(summary.firstPartyBytes, 80);
  assert.equal(summary.thirdPartyRequests, 1);
  assert.equal(summary.thirdPartyBytes, 100);
  assert.equal(summary.unknownPartyRequests, 1);
  assert.equal(summary.unknownPartyBytes, 20);
  assert.deepEqual(summary.pageDomains, ["example.com"]);
  assert.equal(summary.pageCount, 1);
  const page = summary.topPages[0];
  assert.equal(page.pageDomain, "example.com");
  assert.equal(page.requests, 3);
  assert.equal(page.bytes, 180);
  assert.equal(page.firstPartyRequests, 2);
  assert.equal(page.firstPartyBytes, 80);
  assert.equal(page.thirdPartyRequests, 1);
  assert.equal(page.thirdPartyBytes, 100);
  assert.equal(page.thirdPartyDomains.length, 1);
  assert.equal(page.thirdPartyDomains[0].domain, "cdn.example.net");
  assert.equal(page.thirdPartyDomains[0].bytes, 100);
  assert.equal(page.resourceTypes[0].resourceType, "script");
  assert.equal(page.resourceTypes[0].bytes, 150);

  const breakdown = buildPageRequestBreakdown(records, "https://www.example.com/articles/one");
  assert.equal(breakdown.pageDomain, "example.com");
  assert.equal(breakdown.requests, 3);
  assert.equal(breakdown.domains.length, 2);
  assert.equal(breakdown.thirdPartyDomainCount, 1);
  assert.equal(breakdown.thirdPartyDomains[0].domain, "cdn.example.net");
});
