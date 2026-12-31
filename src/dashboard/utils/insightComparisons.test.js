import assert from "node:assert/strict";
import { test } from "vitest";
import { describeChange, getComparisonState } from "./insightComparisons.js";

test("comparison state explains an empty previous period without hiding current insights", () => {
  const state = getComparisonState([{ durationSeconds: 30 }], []);

  assert.equal(state.available, false);
  assert.match(state.message, /preceding equal-length period/);
  assert.match(state.message, /Current-period totals are shown/);
  assert.match(state.message, /previous-period baseline/);
});

test("percentage comparisons with a zero baseline avoid division by zero", () => {
  assert.equal(
    describeChange("tracked time", 120, 0, (seconds) => `${seconds}s`),
    "The selected period recorded 120s; there was no previous tracked time to compare."
  );
});
