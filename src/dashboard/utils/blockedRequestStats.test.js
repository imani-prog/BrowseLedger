import assert from "node:assert/strict";
import test from "node:test";
import { estimateBlockedSavings } from "./blockedRequestStats.js";

test("savings use observed averages for matching resource types only", () => {
  const estimate = estimateBlockedSavings([
    { resourceType: "script", bytes: 100, durationMs: 50 },
    { resourceType: "script", bytes: 300, durationMs: 150 },
    { resourceType: "script", error: "net::ERR_BLOCKED_BY_CLIENT" },
    { resourceType: "image", error: "net::ERR_BLOCKED_BY_CLIENT" },
    { resourceType: "image", bytes: 0, durationMs: 0 }
  ]);

  assert.deepEqual(estimate, {
    bytes: 200,
    byteRequests: 1,
    durationMs: 100,
    durationRequests: 1
  });
});

test("savings stay zero without successful request samples", () => {
  assert.deepEqual(
    estimateBlockedSavings([{ resourceType: "script", error: "net::ERR_BLOCKED_BY_CLIENT" }]),
    { bytes: 0, byteRequests: 0, durationMs: 0, durationRequests: 0 }
  );
});
