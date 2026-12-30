import assert from "node:assert/strict";
import { test } from "vitest";
import {
  getMeasurementFailure,
  TAB_MEASUREMENT_TIMEOUT_MESSAGE,
  withTimeout
} from "./browserResources.js";

test("browser-resource measurement reports a tab timeout", async () => {
  await assert.rejects(
    withTimeout(new Promise(() => {}), 10, TAB_MEASUREMENT_TIMEOUT_MESSAGE),
    { message: TAB_MEASUREMENT_TIMEOUT_MESSAGE }
  );
  assert.deepEqual(
    getMeasurementFailure(new Error(TAB_MEASUREMENT_TIMEOUT_MESSAGE)),
    { status: "timed-out", statusMessage: "No response in 5 seconds. Retry after the page loads." }
  );
});
