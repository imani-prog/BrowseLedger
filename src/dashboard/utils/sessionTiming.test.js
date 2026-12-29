import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { hasAbnormalSessionGap } from "../../background/sessionTiming.js";

test("session gaps are bounded using the last successful flush time", (t) => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-29T00:00:00Z") });
  t.after(() => mock.timers.reset());

  const lastFlushAt = Date.now();
  const session = { startedAt: lastFlushAt, lastFlushAt };
  mock.timers.tick(150_000);
  assert.equal(hasAbnormalSessionGap(session, Date.now(), 60_000), false);

  mock.timers.tick(1);
  assert.equal(hasAbnormalSessionGap(session, Date.now(), 60_000), true);
});

test("legacy sessions use startedAt when lastFlushAt is missing", (t) => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-29T00:00:00Z") });
  t.after(() => mock.timers.reset());

  const session = { startedAt: Date.now() };
  mock.timers.tick(150_001);
  assert.equal(hasAbnormalSessionGap(session, Date.now(), 60_000), true);
});
