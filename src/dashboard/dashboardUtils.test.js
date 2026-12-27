import assert from "node:assert/strict";
import test from "node:test";
import { getPreviousRangeStart, getRange, isClientBlockedRequest } from "./dashboardUtils.js";

test("custom date ranges include the full final day and end at exclusive midnight", (context) => {
  const now = new Date(2025, 5, 20, 12).getTime();
  context.mock.timers.enable({ apis: ["Date"], now });

  const range = getRange("custom", "2025-06-08", "2025-06-10");

  assert.equal(range.start, new Date(2025, 5, 8).getTime());
  assert.equal(range.end, new Date(2025, 5, 11).getTime());
});

test("yesterday ends exactly when today begins", (context) => {
  const now = new Date(2025, 5, 20, 12).getTime();
  context.mock.timers.enable({ apis: ["Date"], now });

  const yesterday = getRange("yesterday");
  const todayStart = new Date(2025, 5, 20).getTime();

  assert.equal(yesterday.end, todayStart);
  assert.equal(yesterday.start, new Date(2025, 5, 19).getTime());
});

test("seven-day ranges and their previous period align to local midnight", (context) => {
  const now = new Date(2025, 5, 20, 12).getTime();
  context.mock.timers.enable({ apis: ["Date"], now });

  const range = getRange("7d");

  assert.equal(range.start, new Date(2025, 5, 14).getTime());
  assert.equal(range.end, new Date(2025, 5, 21).getTime());
  assert.equal(getPreviousRangeStart(range.start, range.end), new Date(2025, 5, 7).getTime());
});

test("only the explicit client-blocked browser error is reported as a block", () => {
  assert.equal(isClientBlockedRequest({ error: "net::ERR_BLOCKED_BY_CLIENT" }), true);
  assert.equal(isClientBlockedRequest({ url: "http://localhost/src/analytics.js", error: "net::ERR_FAILED" }), false);
  assert.equal(isClientBlockedRequest({ url: "http://localhost/src/analytics.js" }), false);
});
