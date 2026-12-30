import assert from "node:assert/strict";
import { test } from "vitest";
import {
  filterActivityInRange,
  filterRequestsInRange,
  getHourlyActivity,
  splitActivityByLocalDay
} from "./activityRanges.js";

test("activity ranges clip overlaps and exclude records that only touch a boundary", () => {
  const records = [
    { id: "ends-at-start", startedAt: 80, endedAt: 100, durationSeconds: 20 },
    { id: "starts-at-start", startedAt: 100, endedAt: 120, durationSeconds: 20 },
    { id: "spans-start", startedAt: 90, endedAt: 110, durationSeconds: 20 },
    { id: "ends-at-end", startedAt: 180, endedAt: 200, durationSeconds: 20 },
    { id: "starts-at-end", startedAt: 200, endedAt: 220, durationSeconds: 20 }
  ];

  const clipped = filterActivityInRange(records, 100, 200);

  assert.deepEqual(clipped.map((record) => record.id), ["starts-at-start", "spans-start", "ends-at-end"]);
  assert.deepEqual(clipped.map((record) => record.durationSeconds), [20, 10, 20]);
  assert.deepEqual(
    clipped.map((record) => [record.clippedStartedAt, record.clippedEndedAt]),
    [[100, 120], [100, 110], [180, 200]]
  );
});

test("clipping a record across adjacent periods preserves its total duration", () => {
  const record = { id: "spans-period-boundary", startedAt: 100, endedAt: 200, durationSeconds: 100 };

  const current = filterActivityInRange([record], 150, 300);
  const previous = filterActivityInRange([record], 0, 150);

  assert.equal(current[0].durationSeconds, 50);
  assert.equal(previous[0].durationSeconds, 50);
  assert.equal(current[0].durationSeconds + previous[0].durationSeconds, record.durationSeconds);
});

test("activity records without durationSeconds fall back to their timestamp span", () => {
  const clipped = filterActivityInRange(
    [{ id: "record", startedAt: 1000, endedAt: 5000 }],
    3000,
    6000
  );

  assert.equal(clipped.length, 1);
  assert.equal(clipped[0].durationSeconds, 2);
  assert.equal(clipped[0].clippedStartedAt, 3000);
  assert.equal(clipped[0].clippedEndedAt, 5000);
});

test("invalid ranges and records with invalid bounds return no activity", () => {
  const records = [
    { id: "valid", startedAt: 100, endedAt: 200, durationSeconds: 100 },
    { id: "missing-end", startedAt: 100 },
    { id: "reversed", startedAt: 200, endedAt: 100, durationSeconds: 100 }
  ];

  assert.deepEqual(filterActivityInRange(records, 200, 100), []);
  assert.deepEqual(filterActivityInRange(records, 300, 400), []);
  assert.deepEqual(filterActivityInRange(records, 100, 200).map((record) => record.id), ["valid"]);
});

test("activity split by local day assigns each midnight-crossing portion to its day", () => {
  const start = new Date(2025, 4, 10, 23, 59, 30).getTime();
  const end = new Date(2025, 4, 11, 0, 0, 30).getTime();
  const segments = splitActivityByLocalDay([
    { id: "midnight", startedAt: start, endedAt: end, durationSeconds: 60 }
  ]);

  assert.deepEqual(segments.map((segment) => segment.dayKey), ["2025-05-10", "2025-05-11"]);
  assert.deepEqual(segments.map((segment) => segment.durationSeconds), [30, 30]);
  assert.equal(segments.reduce((total, segment) => total + segment.durationSeconds, 0), 60);
});

test("activity split by local day follows DST-sized 23-hour and 25-hour days", () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    const springStart = new Date(2025, 2, 8, 23, 30).getTime();
    const springEnd = new Date(2025, 2, 10, 0, 30).getTime();
    const springSegments = splitActivityByLocalDay([
      { id: "spring", startedAt: springStart, endedAt: springEnd, durationSeconds: (springEnd - springStart) / 1000 }
    ]);
    assert.deepEqual(springSegments.map((segment) => segment.dayKey), ["2025-03-08", "2025-03-09", "2025-03-10"]);
    assert.deepEqual(springSegments.map((segment) => segment.durationSeconds), [1800, 23 * 3600, 1800]);

    const fallStart = new Date(2025, 10, 1, 23, 30).getTime();
    const fallEnd = new Date(2025, 10, 3, 0, 30).getTime();
    const fallSegments = splitActivityByLocalDay([
      { id: "fall", startedAt: fallStart, endedAt: fallEnd, durationSeconds: (fallEnd - fallStart) / 1000 }
    ]);
    assert.deepEqual(fallSegments.map((segment) => segment.dayKey), ["2025-11-01", "2025-11-02", "2025-11-03"]);
    assert.deepEqual(fallSegments.map((segment) => segment.durationSeconds), [1800, 25 * 3600, 1800]);
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});

test("hourly activity splits duration across hour boundaries and clips to the range", () => {
  const start = new Date(2025, 4, 10, 9, 45).getTime();
  const end = new Date(2025, 4, 10, 10, 15).getTime();
  const hourly = getHourlyActivity([
    { id: "cross-hour", startedAt: start, endedAt: end, durationSeconds: 1800 }
  ]);
  assert.equal(hourly.length, 24);
  assert.equal(hourly[9].seconds, 900);
  assert.equal(hourly[10].seconds, 900);
  assert.equal(hourly[9].intervals, 1);
  assert.equal(hourly[10].intervals, 0);

  const midnight = new Date(2025, 4, 11, 0, 0).getTime();
  const clipped = filterActivityInRange(
    [{ id: "previous-night", startedAt: midnight - 10 * 60000, endedAt: midnight + 10 * 60000, durationSeconds: 1200 }],
    midnight,
    midnight + 3600000
  );
  assert.equal(clipped.length, 1);
  assert.equal(clipped[0].durationSeconds, 600);
  assert.equal(getHourlyActivity(clipped)[0].seconds, 600);
});

test("request ranges include the start and exclude the end timestamp", () => {
  const records = [
    { id: "before", startedAt: 99 },
    { id: "start", startedAt: 100 },
    { id: "inside", startedAt: 199 },
    { id: "end", startedAt: 200 }
  ];

  assert.deepEqual(
    filterRequestsInRange(records, 100, 200).map((record) => record.id),
    ["start", "inside"]
  );
});
