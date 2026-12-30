import assert from "node:assert/strict";
import { test } from "vitest";
import { shouldTrackDomain } from "../../background/trackingPolicy.js";

test("tracking policy rejects paused tracking and excluded domains", () => {
  assert.equal(shouldTrackDomain({ trackingEnabled: false }, "example.com"), false);
  assert.equal(shouldTrackDomain({ trackingEnabled: true, excludedDomains: ["example.com"] }, "example.com"), false);
});

test("tracking policy permits an active non-excluded domain", () => {
  assert.equal(shouldTrackDomain({ trackingEnabled: true, excludedDomains: ["private.example"] }, "example.com"), true);
});

test("tracking policy matches excluded sites across subdomains and URL input", () => {
  assert.equal(shouldTrackDomain({ trackingEnabled: true, excludedDomains: ["https://mail.google.com/mail"] }, "google.com"), false);
  assert.equal(shouldTrackDomain({ trackingEnabled: true, excludedDomains: ["google.com"] }, "docs.google.com"), false);
  assert.equal(shouldTrackDomain({ trackingEnabled: true, excludedDomains: ["alice.github.io"] }, "bob.github.io"), true);
});
