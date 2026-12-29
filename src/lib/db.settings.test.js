import assert from "node:assert/strict";
import test from "node:test";
import { getSettings, saveSettings, updateSettings } from "./db.js";

function createLocalStorage() {
  const store = new Map();
  return {
    getItem: (key) => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, String(value))
  };
}

test("settings updates merge current storage at write time and serialize", async (t) => {
  const previousDescriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    value: createLocalStorage(),
    configurable: true,
    writable: true
  });
  t.after(() => {
    if (previousDescriptor) Object.defineProperty(globalThis, "localStorage", previousDescriptor);
    else delete globalThis.localStorage;
  });

  await saveSettings({ trackingEnabled: true, excludedDomains: [], retentionDays: 30, theme: "dark" });
  const updated = await updateSettings({ trackingEnabled: false });
  assert.deepEqual(updated, {
    trackingEnabled: false,
    excludedDomains: [],
    retentionDays: 30,
    theme: "dark"
  });

  // Simulate another view changing a different field after the first view rendered.
  await saveSettings({ ...(await getSettings()), excludedDomains: ["news.example"] });
  const patched = await updateSettings((current) => ({ ...current, theme: "light" }));
  assert.deepEqual(patched, {
    trackingEnabled: false,
    excludedDomains: ["news.example"],
    retentionDays: 30,
    theme: "light"
  });

  const [first, second] = await Promise.all([
    updateSettings((current) => ({ ...current, theme: "dark" })),
    updateSettings((current) => ({ ...current, retentionDays: 7 }))
  ]);
  assert.equal(first.theme, "dark");
  assert.equal(first.retentionDays, 30);
  assert.equal(second.theme, "dark");
  assert.equal(second.retentionDays, 7);
  assert.deepEqual(await getSettings(), {
    trackingEnabled: false,
    excludedDomains: ["news.example"],
    retentionDays: 7,
    theme: "dark"
  });
});

test("failed settings updates reject without blocking later updates", async (t) => {
  const previousDescriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    value: createLocalStorage(),
    configurable: true,
    writable: true
  });
  t.after(() => {
    if (previousDescriptor) Object.defineProperty(globalThis, "localStorage", previousDescriptor);
    else delete globalThis.localStorage;
  });

  await assert.rejects(
    updateSettings(() => {
      throw new Error("invalid update");
    }),
    /invalid update/
  );
  const updated = await updateSettings({ retentionDays: 14 });
  assert.equal(updated.retentionDays, 14);
  assert.equal(updated.trackingEnabled, true);
});
