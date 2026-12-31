import { test } from "vitest";
import assert from "node:assert/strict";
import {
  buildExportFilename,
  buildJsonReport,
  buildNetworkCsv,
  buildSitesCsv,
  downloadCsv,
  downloadFile,
  downloadJson,
  downloadNetworkCsv,
  formatDateLabel,
  formatTimestamp,
  redactUrl,
  redactUrlsDeep,
  sanitizeCsvCell
} from "./exports.js";

const RANGE_START = new Date(2026, 11, 24).getTime();
const RANGE_END = new Date(2026, 11, 31).getTime();

function withDownloadStubs(run) {
  const originalDocument = globalThis.document;
  const originalSetTimeout = globalThis.setTimeout;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const anchor = {
    href: "",
    download: "",
    style: {},
    clicked: false,
    removed: false,
    click() { this.clicked = true; },
    remove() { this.removed = true; }
  };
  const state = { anchor, appended: [], revoked: [], blobs: [], pending: null };
  const restore = () => {
    globalThis.document = originalDocument;
    globalThis.setTimeout = originalSetTimeout;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  };
  globalThis.document = {
    createElement: () => anchor,
    body: { appendChild: (node) => state.appended.push(node) }
  };
  URL.createObjectURL = (blob) => {
    state.blobs.push(blob);
    return `blob:test-${state.blobs.length}`;
  };
  URL.revokeObjectURL = (value) => state.revoked.push(value);
  globalThis.setTimeout = (callback) => {
    state.pending = callback;
    return 0;
  };
  try {
    run();
  } catch (error) {
    restore();
    throw error;
  }
  state.restore = restore;
  return state;
}

test("formatTimestamp renders local time without a trailing Z", () => {
  const ms = new Date(2026, 11, 30, 14, 5, 12).getTime();
  assert.equal(formatTimestamp(ms), "2026-12-30 14:05:12");
  assert.ok(!formatTimestamp(ms).includes("Z"));
});

test("formatTimestamp returns an empty string for missing or invalid values", () => {
  for (const value of [undefined, null, "", 0, -1, NaN, "not-a-date"]) {
    assert.equal(formatTimestamp(value), "", `expected empty string for ${String(value)}`);
  }
});

test("formatDateLabel renders a local calendar date", () => {
  assert.equal(formatDateLabel(new Date(2026, 0, 5).getTime()), "2026-01-05");
  assert.equal(formatDateLabel(undefined), "");
});

test("sanitizeCsvCell neutralises spreadsheet formula prefixes", () => {
  assert.equal(sanitizeCsvCell("=1+2"), "'=1+2");
  assert.equal(sanitizeCsvCell("+cmd|calc"), "'+cmd|calc");
  assert.equal(sanitizeCsvCell("-2"), "'-2");
  assert.equal(sanitizeCsvCell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(sanitizeCsvCell(-2), "-2");
  assert.equal(sanitizeCsvCell(0), "0");
  assert.equal(sanitizeCsvCell("google.com"), "google.com");
  assert.equal(sanitizeCsvCell(null), "");
  assert.equal(sanitizeCsvCell(undefined), "");
  assert.equal(sanitizeCsvCell(true), "true");
});

test("buildSitesCsv survives a missing last visit and escapes quotes", () => {
  const csv = buildSitesCsv([
    { domain: "example.com", seconds: 60, sessions: 1, intervals: 2, lastTrackedAt: 0 },
    { domain: 'evil"=cmd', seconds: 30, sessions: 1, intervals: 1, lastTrackedAt: new Date(2026, 11, 30, 9, 0, 0).getTime() }
  ]);
  const [header, first, second] = csv.split("\n");
  assert.equal(header, '"site","time_spent_seconds","sessions","tracked_intervals","last_tracked_at"');
  assert.equal(first, '"example.com","60","1","2",""');
  assert.equal(second, '"evil""=cmd","30","1","1","2026-12-30 09:00:00"');
  assert.ok(!csv.includes("Z"));
});

test("buildSitesCsv prefixes dangerous string cells", () => {
  const csv = buildSitesCsv([{ domain: "=HYPERLINK(\"http://evil\")", seconds: 1, sessions: 1, intervals: 1 }]);
  assert.ok(csv.includes('"\'=HYPERLINK'));
});

test("buildNetworkCsv formats dates and redacts URLs", () => {
  const ms = new Date(2026, 11, 30, 8, 30, 0).getTime();
  const csv = buildNetworkCsv([{
    url: "https://cdn.example.com/app.js?v=2",
    documentUrl: "https://news.example.com/story?id=1",
    tabUrl: "https://news.example.com/story?id=1",
    initiator: "https://news.example.com",
    resourceType: "script",
    statusCode: 200,
    bytes: 1024,
    startedAt: ms,
    completedAt: ms,
    tabId: 1,
    frameId: 0
  }]);
  const [, row] = csv.split("\n");
  assert.ok(row.startsWith('"2026-12-30 08:30:00","example.com","https://news.example.com/story","example.com","https://cdn.example.com/app.js"'));
  assert.ok(!csv.includes("?v=2"));
  assert.ok(!csv.includes("?id=1"));
  assert.ok(!csv.includes("Z"));
});

test("buildNetworkCsv leaves invalid timestamps empty instead of throwing", () => {
  const csv = buildNetworkCsv([{ url: "https://example.com/a", startedAt: "bad" }]);
  const [, row] = csv.split("\n");
  assert.ok(row.startsWith('""'));
});

test("redactUrl strips query strings and fragments only for http(s) URLs", () => {
  assert.equal(redactUrl("https://example.com/path?token=abc#frag"), "https://example.com/path");
  assert.equal(redactUrl("https://example.com/"), "https://example.com/");
  assert.equal(redactUrl("not a url"), "not a url");
  assert.equal(redactUrl("null"), "null");
  assert.equal(redactUrl(""), "");
});

test("redactUrlsDeep walks nested records and leaves other strings alone", () => {
  const result = redactUrlsDeep({
    url: "https://a.com/x?k=1",
    nested: [{ tabUrl: "https://b.com/p?z=2" }],
    title: "hello",
    count: 3
  });
  assert.deepEqual(result, {
    url: "https://a.com/x",
    nested: [{ tabUrl: "https://b.com/p" }],
    title: "hello",
    count: 3
  });
});

test("buildExportFilename uses the selected date range and filter marker", () => {
  assert.equal(
    buildExportFilename({ kind: "sites", rangeStart: RANGE_START, rangeEnd: RANGE_END }),
    "browseledger_sites_2026-12-24_to_2026-12-30.csv"
  );
  assert.equal(
    buildExportFilename({ kind: "sites", period: "7 d", rangeStart: RANGE_START, rangeEnd: RANGE_END, filtered: true }),
    "browseledger_sites_2026-12-24_to_2026-12-30_filtered.csv"
  );
  assert.equal(buildExportFilename({ kind: "network", period: "custom" }), "browseledger_network_custom.csv");
  assert.equal(
    buildExportFilename({ kind: "report", period: "7d", rangeStart: RANGE_START, rangeEnd: RANGE_END, extension: "json" }),
    "browseledger_report_2026-12-24_to_2026-12-30.json"
  );
});

test("buildJsonReport includes a title, clean dates and redacted URLs", () => {
  const report = JSON.parse(buildJsonReport(
    [{ url: "https://a.com/x?k=1" }],
    [{ url: "https://b.com/y?k=2" }],
    { period: "7d", rangeStart: RANGE_START, rangeEnd: RANGE_END }
  ));
  assert.equal(report.title, "BrowseLedger local data report");
  assert.equal(report.period, "7d");
  assert.deepEqual(report.dateRange, { start: "2026-12-24", end: "2026-12-30" });
  assert.match(report.generatedAt, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.ok(!report.generatedAt.includes("Z"));
  assert.equal(report.activity[0].url, "https://a.com/x");
  assert.equal(report.network[0].url, "https://b.com/y");
  assert.ok(report.privacyNote.includes("Query strings"));
});

test("buildJsonReport includes an insights section when supplied", () => {
  const report = JSON.parse(buildJsonReport(
    [],
    [],
    {
      period: "7d",
      rangeStart: RANGE_START,
      rangeEnd: RANGE_END,
      insights: { title: "BrowseLedger insights report", summary: { trackedSeconds: 120 } }
    }
  ));
  assert.equal(report.title, "BrowseLedger insights report");
  assert.deepEqual(report.insights.summary, { trackedSeconds: 120 });
});

test("downloadJson uses the insights filename when an insights section is present", () => {
  const state = withDownloadStubs(() => {
    downloadJson([], [], {
      period: "7d",
      rangeStart: RANGE_START,
      rangeEnd: RANGE_END,
      insights: { title: "BrowseLedger insights report" }
    });
  });
  assert.equal(state.anchor.download, "browseledger_insights_2026-12-24_to_2026-12-30.json");
  state.restore();
});

test("downloadFile appends the anchor, clicks it, removes it and defers revocation", () => {
  const state = withDownloadStubs(() => downloadFile("browseledger_test.csv", "a,b", "text/csv;charset=utf-8"));
  try {
    assert.equal(state.appended.length, 1);
    assert.equal(state.appended[0], state.anchor);
    assert.equal(state.anchor.download, "browseledger_test.csv");
    assert.equal(state.anchor.href, "blob:test-1");
    assert.equal(state.anchor.clicked, true);
    assert.equal(state.anchor.removed, true);
    assert.deepEqual(state.revoked, []);
    assert.equal(typeof state.pending, "function");
    state.pending();
    assert.deepEqual(state.revoked, ["blob:test-1"]);
  } finally {
    state.restore();
  }
});

test("downloadCsv writes the filtered set to a range-named file", async () => {
  const state = withDownloadStubs(() => downloadCsv(
    [{ domain: "example.com", seconds: 60, sessions: 1, intervals: 2, lastTrackedAt: 0 }],
    { period: "7d", query: "exa", rangeStart: RANGE_START, rangeEnd: RANGE_END }
  ));
  try {
    assert.equal(state.anchor.download, "browseledger_sites_2026-12-24_to_2026-12-30_filtered.csv");
    const text = await state.blobs[0].text();
    assert.ok(text.includes('"example.com","60","1","2",""'));
    state.pending();
    assert.deepEqual(state.revoked, ["blob:test-1"]);
  } finally {
    state.restore();
  }
});

test("downloadCsv still accepts a plain period string", () => {
  const state = withDownloadStubs(() => downloadCsv([], "7d"));
  try {
    assert.equal(state.anchor.download, "browseledger_sites_7d.csv");
    state.pending();
  } finally {
    state.restore();
  }
});

test("downloadNetworkCsv can use a distinct kind for third-party exports", () => {
  const state = withDownloadStubs(() => downloadNetworkCsv(
    [{ url: "https://ad.doubleclick.net/ads.js", requestDomain: "doubleclick.net", pageDomain: "example.com", party: "third-party" }],
    { period: "7d", rangeStart: RANGE_START, rangeEnd: RANGE_END, kind: "third-party-network" }
  ));
  try {
    assert.equal(state.anchor.download, "browseledger_third-party-network_2026-12-24_to_2026-12-30.csv");
    state.pending();
    assert.deepEqual(state.revoked, ["blob:test-1"]);
  } finally {
    state.restore();
  }
});
