import { afterEach, beforeEach, expect, test } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { REQUEST_STORE } from "./database.js";
import { buildTrackerSummary, getTrackerSummary } from "./db.js";
import { writeStore } from "../../test/helpers/fakeChrome.js";

const dbModule = { openDatabase: null };

let factory;
let previousIndexedDB;
let previousKeyRange;

beforeEach(async () => {
  factory = new IDBFactory();
  previousIndexedDB = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  previousKeyRange = Object.getOwnPropertyDescriptor(globalThis, "IDBKeyRange");
  globalThis.indexedDB = factory;
  globalThis.IDBKeyRange = IDBKeyRange;
});

afterEach(() => {
  if (previousIndexedDB) Object.defineProperty(globalThis, "indexedDB", previousIndexedDB);
  else delete globalThis.indexedDB;
  if (previousKeyRange) Object.defineProperty(globalThis, "IDBKeyRange", previousKeyRange);
  else delete globalThis.IDBKeyRange;
});

const RANGE_START = new Date(2026, 11, 1).getTime();
const RANGE_END = new Date(2026, 11, 8).getTime();

function request(partial = {}) {
  return {
    url: "https://www.example.com/app.js",
    documentUrl: "https://www.example.com/articles/one",
    tabUrl: "https://www.example.com/articles/one",
    resourceType: "script",
    frameId: 0,
    tabId: 4,
    statusCode: 200,
    bytes: 100,
    startedAt: RANGE_START + 1_000,
    ...partial
  };
}

async function seed(records) {
  const { openDatabase } = await import("./database.js");
  dbModule.openDatabase = openDatabase;
  await writeStore(dbModule, REQUEST_STORE, records);
}

const SAMPLE_RECORDS = [
  // First-party request; counted in total but not in third-party figures.
  request({ url: "https://www.example.com/app.js", bytes: 500 }),
  // Recognized ad domain loaded by example.com twice.
  request({ url: "https://ad.doubleclick.net/ads.js", bytes: 300, resourceType: "script" }),
  request({ url: "https://doubleclick.net/pixel.gif", bytes: 50, resourceType: "image" }),
  // Recognized analytics domain loaded by example.com.
  request({ url: "https://www.google-analytics.com/analytics.js", bytes: 200 }),
  // Unrecognized third-party CDN loaded by example.com.
  request({ url: "https://cdn.example.net/lib.js", bytes: 1_000 }),
  // Another page site loading doubleclick and an unrecognized third party.
  request({
    url: "https://doubleclick.net/ads.js",
    documentUrl: "https://news.example.org/story",
    tabUrl: "https://news.example.org/story",
    bytes: 120,
    resourceType: "script"
  }),
  request({
    url: "https://static.example.io/widget.js",
    documentUrl: "https://news.example.org/story",
    tabUrl: "https://news.example.org/story",
    bytes: 400,
    resourceType: "script"
  })
];

test("buildTrackerSummary separates first-party, third-party and unattributed requests", () => {
  const summary = buildTrackerSummary(SAMPLE_RECORDS);

  expect(summary.totalRequests).toBe(7);
  expect(summary.thirdPartyRequests).toBe(6);
  expect(summary.thirdPartyBytes).toBe(300 + 50 + 200 + 1_000 + 120 + 400);
  expect(summary.thirdPartyDomainCount).toBe(4);
  expect(summary.recognizedDomainCount).toBe(2);
  expect(summary.recognizedRequestCount).toBe(4);
  expect(summary.pageSiteCount).toBe(2);
});

test("buildTrackerSummary ranks sites and counts distinct page sites per request site", () => {
  const summary = buildTrackerSummary(SAMPLE_RECORDS);

  expect(summary.thirdPartySites.map((site) => site.domain)).toEqual([
    "doubleclick.net",
    "example.net",
    "example.io",
    "google-analytics.com"
  ]);
  const doubleclick = summary.thirdPartySites[0];
  expect(doubleclick).toMatchObject({
    category: "Advertising",
    requests: 3,
    bytes: 470,
    pageSiteCount: 2,
    url: "https://ad.doubleclick.net/ads.js"
  });
  const cdn = summary.thirdPartySites.find((site) => site.domain === "example.net");
  expect(cdn).toMatchObject({ category: null, requests: 1, bytes: 1_000, pageSiteCount: 1 });
  expect(summary.recognizedSites.map((site) => site.domain)).toEqual([
    "doubleclick.net",
    "google-analytics.com"
  ]);
});

test("buildTrackerSummary ranks page sites and ignores unattributed requests for page totals", () => {
  const summary = buildTrackerSummary(SAMPLE_RECORDS);

  expect(summary.pages).toEqual([
    {
      pageDomain: "example.com",
      pageUrl: "https://www.example.com/articles/one",
      thirdPartyRequests: 4,
      thirdPartyBytes: 300 + 50 + 200 + 1_000,
      thirdPartyDomainCount: 3
    },
    {
      pageDomain: "example.org",
      pageUrl: "https://news.example.org/story",
      thirdPartyRequests: 2,
      thirdPartyBytes: 120 + 400,
      thirdPartyDomainCount: 2
    }
  ]);
});

test("buildTrackerSummary handles empty and malformed input", () => {
  expect(buildTrackerSummary([])).toMatchObject({
    totalRequests: 0,
    thirdPartyRequests: 0,
    thirdPartyBytes: 0,
    thirdPartyDomainCount: 0,
    recognizedDomainCount: 0,
    recognizedRequestCount: 0,
    pageSiteCount: 0,
    thirdPartySites: [],
    recognizedSites: [],
    pages: []
  });
  expect(buildTrackerSummary(null).totalRequests).toBe(0);
});

test("getTrackerSummary respects the half-open range and returns the same shape", async () => {
  await seed([
    request({ url: "https://doubleclick.net/inside.js", startedAt: RANGE_START }),
    request({ url: "https://doubleclick.net/before.js", startedAt: RANGE_START - 1 }),
    request({ url: "https://doubleclick.net/at-end.js", startedAt: RANGE_END }),
    request({
      url: "https://www.google-analytics.com/inside2.js",
      startedAt: RANGE_END - 1,
      bytes: 200
    })
  ]);

  const summary = await getTrackerSummary({ rangeStart: RANGE_START, rangeEnd: RANGE_END });
  expect(summary.totalRequests).toBe(2);
  expect(summary.thirdPartyRequests).toBe(2);
  expect(summary.thirdPartySites.map((site) => site.domain)).toEqual([
    "google-analytics.com",
    "doubleclick.net"
  ]);
  expect(summary.recognizedRequestCount).toBe(2);
});

test("getTrackerSummary returns an empty summary for an invalid range", async () => {
  await seed([request({ url: "https://doubleclick.net/inside.js" })]);

  const summary = await getTrackerSummary({ rangeStart: RANGE_END, rangeEnd: RANGE_START });
  expect(summary.totalRequests).toBe(0);
  expect(summary.thirdPartySites).toEqual([]);
  expect(summary.pages).toEqual([]);
});
