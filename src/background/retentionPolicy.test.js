import assert from "node:assert/strict";
import { test } from "vitest";
import {
  RETENTION_THROTTLE_MS,
  getRetentionCutoff,
  isRetentionCleanupDue
} from "./retentionPolicy.js";

test("retention cleanup is throttled between runs", () => {
  const now = new Date("2026-12-29T12:00:00Z").getTime();
  assert.equal(isRetentionCleanupDue(0, now), true);
  assert.equal(isRetentionCleanupDue(now - RETENTION_THROTTLE_MS + 1, now), false);
  assert.equal(isRetentionCleanupDue(now - RETENTION_THROTTLE_MS, now), true);
  assert.equal(isRetentionCleanupDue(now + 1, now), true);
});

test("retention cutoff respects indefinite retention", () => {
  const now = new Date("2026-12-29T12:00:00Z").getTime();
  assert.equal(getRetentionCutoff(now, 0), null);
  assert.equal(getRetentionCutoff(now, -5), null);
  assert.equal(getRetentionCutoff(now, 7), now - 7 * 86400000);
});
