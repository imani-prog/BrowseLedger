import assert from "node:assert/strict";
import { test } from "vitest";
import { findInstalledBlockers } from "./blockerDetection.js";

test("detects known ad blockers by extension ID, including disabled installs", () => {
  const blockers = findInstalledBlockers([
    { id: "ddkjiahejlhfcafbddmgiahcphecmpfh", name: "uBlock Origin Lite", type: "extension", enabled: true },
    { id: "cfhdojbkjhnklbpkdaibdccddilifddb", name: "Adblock Plus", type: "extension", enabled: false },
    { id: "gighmmpiobklfepjocnamgkkbiglidom", name: "AdBlock", type: "extension", enabled: true },
    { id: "theme-id", name: "Adblock Theme", type: "theme", enabled: true }
  ]);

  assert.deepEqual(blockers.map(({ name, enabled }) => ({ name, enabled })), [
    { name: "uBlock Origin Lite", enabled: true },
    { name: "Adblock Plus", enabled: false },
    { name: "AdBlock", enabled: true }
  ]);
});

test("labels name-based matches separately from verified extension IDs", () => {
  const blockers = findInstalledBlockers([
    { id: "other-id", name: "Ghostery Privacy Extension", type: "extension", enabled: true }
  ]);

  assert.equal(blockers[0].identifiedBy, "extension name");
});
