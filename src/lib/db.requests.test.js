import { afterEach, beforeEach, expect, test } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { REQUEST_STORE } from "./database.js";
import { getRequestsPage, getRequestRecordsFiltered } from "./db.js";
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

test("filtered records respect the half-open range and sort most recent first", async () => {
  await seed([
    request({ url: "https://www.example.com/older.js", startedAt: RANGE_START + 1_000 }),
    request({ url: "https://www.example.com/newer.js", startedAt: RANGE_END - 5_000 }),
    request({ url: "https://www.example.com/outside.js", startedAt: RANGE_END }),
    request({ url: "https://www.example.com/before.js", startedAt: RANGE_START - 1 })
  ]);

  const records = await getRequestRecordsFiltered({ rangeStart: RANGE_START, rangeEnd: RANGE_END });

  expect(records.map((record) => record.url)).toEqual([
    "https://www.example.com/newer.js",
    "https://www.example.com/older.js"
  ]);
});

test("largest sort orders by bytes and errors sort failures first", async () => {
  await seed([
    request({ url: "https://www.example.com/small.js", bytes: 10 }),
    request({ url: "https://www.example.com/big.js", bytes: 5_000 }),
    request({ url: "https://www.example.com/mid.js", bytes: 500 })
  ]);

  const bySize = await getRequestRecordsFiltered({ rangeStart: RANGE_START, rangeEnd: RANGE_END, sort: "largest" });
  expect(bySize.map((record) => record.url)).toEqual([
    "https://www.example.com/big.js",
    "https://www.example.com/mid.js",
    "https://www.example.com/small.js"
  ]);

  await seed([
    request({ url: "https://www.example.com/fails.js", statusCode: 500 }),
    request({ url: "https://www.example.com/works.js", statusCode: 200 })
  ]);
  const byErrors = await getRequestRecordsFiltered({ rangeStart: RANGE_START, rangeEnd: RANGE_END, sort: "errors" });
  expect(byErrors[0].statusCode).toBe(500);
});

test("party, page-domain, query and error filters combine", async () => {
  await seed([
    request({ url: "https://www.example.com/first.js", bytes: 10 }),
    request({ url: "https://cdn.example.net/third.js", documentUrl: "https://www.example.com/articles/one", bytes: 20 }),
    request({ url: "https://other.example.org/page.js", documentUrl: "https://other.example.org/", bytes: 30 }),
    request({ url: "https://www.example.com/broken.js", error: "net::ERR_FAILED", bytes: 40 })
  ]);

  const thirdParty = await getRequestRecordsFiltered({ rangeStart: RANGE_START, rangeEnd: RANGE_END, party: "third-party" });
  expect(thirdParty.map((record) => record.url)).toEqual(["https://cdn.example.net/third.js"]);

  const firstParty = await getRequestRecordsFiltered({ rangeStart: RANGE_START, rangeEnd: RANGE_END, party: "first-party" });
  // Both the same-site request and the request whose page is its own site.
  expect(firstParty.map((record) => record.url).sort()).toEqual([
    "https://other.example.org/page.js",
    "https://www.example.com/first.js"
  ]);

  const onPage = await getRequestRecordsFiltered({ rangeStart: RANGE_START, rangeEnd: RANGE_END, pageDomain: "example.com" });
  expect(onPage.map((record) => record.url).sort()).toEqual([
    "https://cdn.example.net/third.js",
    "https://www.example.com/first.js"
  ]);

  const searched = await getRequestRecordsFiltered({ rangeStart: RANGE_START, rangeEnd: RANGE_END, query: "cdn.example.net" });
  expect(searched).toHaveLength(1);

  const all = await getRequestRecordsFiltered({ rangeStart: RANGE_START, rangeEnd: RANGE_END });
  // Failed requests are excluded entirely.
  expect(all.map((record) => record.url)).not.toContain("https://www.example.com/broken.js");
});

test("an invalid range returns no records instead of querying", async () => {
  await seed([request()]);

  expect(await getRequestRecordsFiltered({ rangeStart: RANGE_END, rangeEnd: RANGE_START })).toEqual([]);
  expect(await getRequestRecordsFiltered({ rangeStart: Number.NaN, rangeEnd: RANGE_END })).toEqual([]);
  expect(await getRequestsPage({ rangeStart: Number.NaN, rangeEnd: RANGE_END })).toEqual({
    records: [], totalCount: 0, page: 1, pageSize: 10, pageCount: 1
  });
});

test("paged requests count every match but return only one page", async () => {
  const records = Array.from({ length: 25 }, (_, index) =>
    request({ url: `https://www.example.com/file-${String(index).padStart(2, "0")}.js`, startedAt: RANGE_START + index * 1_000 })
  );
  await seed(records);

  const first = await getRequestsPage({ rangeStart: RANGE_START, rangeEnd: RANGE_END, page: 1, pageSize: 10 });
  expect(first.totalCount).toBe(25);
  expect(first.pageCount).toBe(3);
  expect(first.records).toHaveLength(10);
  // Most recent first: index 24 leads the first page.
  expect(first.records[0].url).toBe("https://www.example.com/file-24.js");

  const last = await getRequestsPage({ rangeStart: RANGE_START, rangeEnd: RANGE_END, page: 3, pageSize: 10 });
  expect(last.records).toHaveLength(5);
  expect(last.page).toBe(3);

  // A page past the end clamps to the final page rather than returning nothing.
  const clamped = await getRequestsPage({ rangeStart: RANGE_START, rangeEnd: RANGE_END, page: 99, pageSize: 10 });
  expect(clamped.page).toBe(3);
  expect(clamped.records).toHaveLength(5);

  // Page sizes are clamped into the 1..100 window.
  const oversized = await getRequestsPage({ rangeStart: RANGE_START, rangeEnd: RANGE_END, pageSize: 9_999 });
  expect(oversized.pageSize).toBe(100);
  expect(oversized.records).toHaveLength(25);
});
