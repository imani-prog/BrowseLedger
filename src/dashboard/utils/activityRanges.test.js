import assert from "node:assert/strict";
import test from "node:test";
import { filterActivityInRange, filterRequestsInRange } from "./activityRanges.js";

test("activity ranges include overlaps but exclude records that only touch a boundary", () => {
  const records = [
    { id: "ends-at-start", startedAt: 80, endedAt: 100 },
    { id: "starts-at-start", startedAt: 100, endedAt: 120 },
    { id: "spans-start", startedAt: 90, endedAt: 110 },
    { id: "ends-at-end", startedAt: 180, endedAt: 200 },
    { id: "starts-at-end", startedAt: 200, endedAt: 220 }
  ];

  assert.deepEqual(
    filterActivityInRange(records, 100, 200).map((record) => record.id),
    ["starts-at-start", "spans-start", "ends-at-end"]
  );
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
