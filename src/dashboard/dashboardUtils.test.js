import { afterEach, beforeEach, test, vi } from "vitest";
import { getLargestType, getPreviousRangeStart, getRange } from "./dashboardUtils.js";

function freezeTime(now) {
  vi.useFakeTimers({ toFake: ["Date"], now });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2025, 5, 20, 12).getTime() });
});

afterEach(() => {
  vi.useRealTimers();
});

test("custom date ranges include the full final day and end at exclusive midnight", () => {
  freezeTime(new Date(2025, 5, 20, 12).getTime());

  const range = getRange("custom", "2025-06-08", "2025-06-10");

  expect(range.start).toBe(new Date(2025, 5, 8).getTime());
  expect(range.end).toBe(new Date(2025, 5, 11).getTime());
});

test("yesterday ends exactly when today begins", () => {
  const yesterday = getRange("yesterday");
  const todayStart = new Date(2025, 5, 20).getTime();

  expect(yesterday.end).toBe(todayStart);
  expect(yesterday.start).toBe(new Date(2025, 5, 19).getTime());
});

test("seven-day ranges and their previous period align to local midnight", () => {
  const range = getRange("7d");

  expect(range.start).toBe(new Date(2025, 5, 14).getTime());
  expect(range.end).toBe(new Date(2025, 5, 21).getTime());
  expect(getPreviousRangeStart(range.start, range.end)).toBe(new Date(2025, 5, 7).getTime());
});

test("today, week, month and custom ranges stay inside their exclusive end", () => {
  expect(getRange("today")).toEqual({
    start: new Date(2025, 5, 20).getTime(),
    end: new Date(2025, 5, 21).getTime()
  });

  // 2025-06-20 is a Friday, so this week starts on Monday 2025-06-16.
  expect(getRange("this-week").start).toBe(new Date(2025, 5, 16).getTime());
  expect(getRange("last-week").start).toBe(new Date(2025, 5, 9).getTime());
  expect(getRange("last-week").end).toBe(new Date(2025, 5, 16).getTime());

  expect(getRange("this-month").start).toBe(new Date(2025, 5, 1).getTime());
  expect(getRange("last-month").start).toBe(new Date(2025, 4, 1).getTime());
  expect(getRange("last-month").end).toBe(new Date(2025, 5, 1).getTime());
});

test("a custom range without an explicit start defaults to the previous six days", () => {
  const range = getRange("custom", "", "2025-06-20");

  expect(range.start).toBe(new Date(2025, 5, 14).getTime());
  expect(range.end).toBe(new Date(2025, 5, 21).getTime());
});

test("unknown periods fall back to the seven-day range", () => {
  expect(getRange("something-new")).toEqual(getRange("7d"));
});

test("largest resource type is chosen by bytes rather than request count", () => {
  const records = [
    { resourceType: "script", bytes: 1000 },
    { resourceType: "image", bytes: 4000 },
    { resourceType: "image", bytes: 1000 },
    { resourceType: "script", bytes: 1000 },
    { resourceType: "script", bytes: 1000 }
  ];

  expect(getLargestType(records)).toBe("image");
  expect(getLargestType([{ resourceType: "script", bytes: 0 }, { resourceType: "script", bytes: 0 }])).toBe("—");
  expect(getLargestType([])).toBe("—");
  expect(getLargestType([{ bytes: 500 }])).toBe("other");
});
