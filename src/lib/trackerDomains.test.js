import { expect, test } from "vitest";
import {
  KNOWN_TRACKER_DOMAINS,
  TRACKER_CATEGORIES,
  getTrackerCategory
} from "./trackerDomains.js";

test("the bundled list is well-formed and unique", () => {
  const seen = new Set();
  for (const entry of KNOWN_TRACKER_DOMAINS) {
    expect(entry.domain).toBe(entry.domain.toLowerCase());
    expect(entry.domain).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}$/);
    expect(TRACKER_CATEGORIES).toContain(entry.category);
    expect(seen.has(entry.domain)).toBe(false);
    seen.add(entry.domain);
  }
  expect(KNOWN_TRACKER_DOMAINS.length).toBeGreaterThan(20);
});

test("known domains match exactly and through subdomains", () => {
  expect(getTrackerCategory("doubleclick.net")).toBe("Advertising");
  expect(getTrackerCategory("ad.doubleclick.net")).toBe("Advertising");
  expect(getTrackerCategory("WWW.Google-Analytics.COM.")).toBe("Analytics");
  expect(getTrackerCategory("stats.g.doubleclick.net")).toBe("Advertising");
  expect(getTrackerCategory("connect.facebook.net")).toBe("Advertising");
  expect(getTrackerCategory("facebook.com")).toBe("Social");
});

test("unknown, empty and non-string values return null", () => {
  expect(getTrackerCategory("example.com")).toBeNull();
  expect(getTrackerCategory("notdoubleclick.net")).toBeNull();
  expect(getTrackerCategory("")).toBeNull();
  expect(getTrackerCategory("   ")).toBeNull();
  expect(getTrackerCategory(null)).toBeNull();
  expect(getTrackerCategory(undefined)).toBeNull();
  expect(getTrackerCategory(42)).toBeNull();
});
