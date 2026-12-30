import assert from "node:assert/strict";
import { test } from "vitest";
import { ACTIVITY_SESSION_GAP_MS, buildActivitySessions } from "./activitySessions.js";

function interval(startedAt, durationSeconds, overrides = {}) {
  return {
    domain: "example.com",
    url: "https://example.com/page",
    title: "Example",
    startedAt,
    endedAt: startedAt + durationSeconds * 1000,
    durationSeconds,
    tabId: 7,
    windowId: 2,
    ...overrides
  };
}

test("contiguous intervals for the same tab and domain merge into one session", () => {
  const start = new Date(2026, 0, 1, 9, 0, 0).getTime();
  const records = Array.from({ length: 60 }, (_, index) => interval(start + index * 60_000, 60));
  const sessions = buildActivitySessions(records);

  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].durationSeconds, 3600);
  assert.equal(sessions[0].intervalCount, 60);
  assert.equal(sessions[0].startedAt, start);
  assert.equal(sessions[0].endedAt, start + 3600_000);
  assert.equal(sessions[0].tabId, 7);
  assert.equal(sessions[0].windowId, 2);
});

test("sessions split across a gap larger than the threshold", () => {
  const start = new Date(2026, 0, 1, 9, 0, 0).getTime();
  const sessions = buildActivitySessions([
    interval(start, 60),
    interval(start + 60_000 + ACTIVITY_SESSION_GAP_MS + 1, 60)
  ]);

  assert.equal(sessions.length, 2);
  assert.equal(sessions[0].intervalCount, 1);
  assert.equal(sessions[1].intervalCount, 1);
});

test("sessions split by tab and by domain even when intervals are contiguous", () => {
  const start = new Date(2026, 0, 1, 9, 0, 0).getTime();
  const sessions = buildActivitySessions([
    interval(start, 60, { tabId: 1 }),
    interval(start + 60_000, 60, { tabId: 2 }),
    interval(start + 120_000, 60, {
      tabId: 1,
      domain: "other.example",
      url: "https://other.example/page"
    })
  ]);

  assert.equal(sessions.length, 3);
  assert.deepEqual(sessions.map((session) => [session.tabId, session.domain]), [
    [1, "example.com"],
    [2, "example.com"],
    [1, "other.example"]
  ]);
});

test("subdomains of the same eTLD+1 site merge into one session", () => {
  const start = new Date(2026, 0, 1, 9, 0, 0).getTime();
  const sessions = buildActivitySessions([
    interval(start, 60, {
      domain: "mail.google.com",
      url: "https://mail.google.com/mail",
      tabId: 3
    }),
    interval(start + 60_000, 60, {
      domain: "docs.google.com",
      url: "https://docs.google.com/document",
      tabId: 3
    })
  ]);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].domain, "google.com");
  assert.equal(sessions[0].intervalCount, 2);
  assert.equal(sessions[0].durationSeconds, 120);
});

test("legacy intervals without tab IDs merge by domain", () => {
  const start = new Date(2026, 0, 1, 9, 0, 0).getTime();
  const sessions = buildActivitySessions([
    interval(start, 60, { tabId: undefined, windowId: undefined }),
    interval(start + 60_000, 60, { tabId: undefined, windowId: undefined })
  ]);

  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].intervalCount, 2);
  assert.equal(sessions[0].durationSeconds, 120);
  assert.equal(sessions[0].tabId, null);
  assert.equal(sessions[0].windowId, null);
});

test("session durations use clipped interval durations and the latest page metadata", () => {
  const start = new Date(2026, 0, 1, 9, 0, 0).getTime();
  const sessions = buildActivitySessions([
    interval(start, 30, {
      clippedStartedAt: start,
      clippedEndedAt: start + 30_000,
      title: "First page",
      url: "https://example.com/first"
    }),
    interval(start + 60_000, 30, {
      clippedStartedAt: start + 60_000,
      clippedEndedAt: start + 90_000,
      title: "Second page",
      url: "https://example.com/second"
    })
  ]);

  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].durationSeconds, 60);
  assert.equal(sessions[0].title, "Second page");
  assert.equal(sessions[0].url, "https://example.com/second");
});
