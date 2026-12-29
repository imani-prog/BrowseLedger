import assert from "node:assert/strict";
import test from "node:test";
import { getLargestType, getPreviousRangeStart, getRange } from "./dashboardUtils.js";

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

test("largest resource type is chosen by bytes rather than request count", () => {
  const records = [
    { resourceType: "script", bytes: 1000 },
    { resourceType: "image", bytes: 4000 },
    { resourceType: "image", bytes: 1000 },
    { resourceType: "script", bytes: 1000 },
    { resourceType: "script", bytes: 1000 }
  ];

  assert.equal(getLargestType(records), "image");
  assert.equal(getLargestType([{ resourceType: "script", bytes: 0 }, { resourceType: "script", bytes: 0 }]), "—");
  assert.equal(getLargestType([]), "—");
});
