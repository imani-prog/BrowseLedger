import assert from "node:assert/strict";
import test from "node:test";
import { buildDailyTraffic } from "./db.js";

test("daily traffic sorts by timestamp and fills missing days", () => {
  const rangeStart = new Date(2026, 8, 2).getTime();
  const rangeEnd = new Date(2026, 10, 2).getTime();
  const septemberSecond = new Date(2026, 8, 2).getTime();
  const novemberFirst = new Date(2026, 10, 1).getTime();

  const dailyTraffic = buildDailyTraffic(
    new Map([
      [novemberFirst, 400],
      [septemberSecond, 200]
    ]),
    rangeStart,
    rangeEnd
  );

  assert.equal(dailyTraffic.length, 61);
  assert.equal(dailyTraffic[0].bytes, 200);
  assert.equal(dailyTraffic[0].date, new Date(septemberSecond).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  assert.equal(dailyTraffic[dailyTraffic.length - 1].bytes, 400);
  assert.equal(dailyTraffic[dailyTraffic.length - 1].date, new Date(novemberFirst).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  assert.equal(dailyTraffic.filter((day) => day.bytes === 0).length, 59);
});
