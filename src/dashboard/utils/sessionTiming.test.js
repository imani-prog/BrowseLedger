import { afterEach, beforeEach, test, vi } from "vitest";
import { hasAbnormalSessionGap } from "../../background/sessionTiming.js";

const NOW = new Date("2026-12-29T00:00:00Z").getTime();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
});

test("session gaps are bounded using the last successful flush time", () => {
  const lastFlushAt = Date.now();
  const session = { startedAt: lastFlushAt, lastFlushAt };

  vi.advanceTimersByTime(150_000);
  expect(hasAbnormalSessionGap(session, Date.now(), 60_000)).toBe(false);

  vi.advanceTimersByTime(1);
  expect(hasAbnormalSessionGap(session, Date.now(), 60_000)).toBe(true);
});

test("legacy sessions use startedAt when lastFlushAt is missing", () => {
  const session = { startedAt: Date.now() };

  vi.advanceTimersByTime(150_001);
  expect(hasAbnormalSessionGap(session, Date.now(), 60_000)).toBe(true);
});

test("missing or malformed session state is treated as an abnormal gap", () => {
  expect(hasAbnormalSessionGap(null, Date.now(), 60_000)).toBe(true);
  expect(hasAbnormalSessionGap({}, Date.now(), 60_000)).toBe(true);
  expect(hasAbnormalSessionGap({ lastFlushAt: "soon" }, Date.now(), 60_000)).toBe(true);
  // A zero-length flush interval can never prove continuity.
  expect(hasAbnormalSessionGap({ lastFlushAt: Date.now() }, Date.now(), 0)).toBe(true);
  expect(hasAbnormalSessionGap({ lastFlushAt: Date.now() }, NaN, 60_000)).toBe(true);
});
