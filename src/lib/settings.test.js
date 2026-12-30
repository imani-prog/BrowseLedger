import assert from "node:assert/strict";
import { test } from "vitest";
import { DEFAULT_SETTINGS, normalizeSettings } from "./settings.js";

test("partial stored settings merge with safe defaults", () => {
  assert.deepEqual(normalizeSettings({}), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings({ theme: "dark" }), {
    trackingEnabled: true,
    excludedDomains: [],
    retentionDays: 365,
    theme: "dark"
  });
});

test("settings validation preserves explicit values and rejects invalid ones", () => {
  const normalized = normalizeSettings({
    trackingEnabled: false,
    excludedDomains: [" example.com ", 42, "", "news.example"],
    retentionDays: 0,
    theme: "dark"
  });
  assert.deepEqual(normalized, {
    trackingEnabled: false,
    excludedDomains: ["example.com", "news.example"],
    retentionDays: 0,
    theme: "dark"
  });
  assert.equal(normalizeSettings({ retentionDays: -1 }).retentionDays, 365);
  assert.equal(normalizeSettings({ retentionDays: null }).retentionDays, 365);
  assert.equal(normalizeSettings({ theme: "sepia" }).theme, "light");
});
