import assert from "node:assert/strict";
import test from "node:test";
import { shouldTrackDomain } from "../../../public/trackingPolicy.js";

test("tracking policy rejects paused tracking and excluded domains", () => {
  assert.equal(shouldTrackDomain({ trackingEnabled: false }, "example.com"), false);
  assert.equal(shouldTrackDomain({ trackingEnabled: true, excludedDomains: ["example.com"] }, "example.com"), false);
});

test("tracking policy permits an active non-excluded domain", () => {
  assert.equal(shouldTrackDomain({ trackingEnabled: true, excludedDomains: ["private.example"] }, "example.com"), true);
});
