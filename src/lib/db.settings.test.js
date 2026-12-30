import { expect, test } from "vitest";
import { getSettings, saveSettings, updateSettings } from "./db.js";

function createLocalStorage() {
  const store = new Map();
  return {
    getItem: (key) => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, String(value))
  };
}

/** Swap in a fresh localStorage for the duration of `run`, then restore it. */
async function withLocalStorage(run) {
  const previousDescriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    value: createLocalStorage(),
    configurable: true,
    writable: true
  });
  try {
    await run();
  } finally {
    if (previousDescriptor) Object.defineProperty(globalThis, "localStorage", previousDescriptor);
    else delete globalThis.localStorage;
  }
}

test("settings updates merge current storage at write time and serialize", async () => {
  await withLocalStorage(async () => {
    await saveSettings({ trackingEnabled: true, excludedDomains: [], retentionDays: 30, theme: "dark" });
    const updated = await updateSettings({ trackingEnabled: false });
    expect(updated).toEqual({
      trackingEnabled: false,
      excludedDomains: [],
      retentionDays: 30,
      theme: "dark"
    });

    // Simulate another view changing a different field after the first view rendered.
    await saveSettings({ ...(await getSettings()), excludedDomains: ["news.example"] });
    const patched = await updateSettings((current) => ({ ...current, theme: "light" }));
    expect(patched).toEqual({
      trackingEnabled: false,
      excludedDomains: ["news.example"],
      retentionDays: 30,
      theme: "light"
    });

    const [first, second] = await Promise.all([
      updateSettings((current) => ({ ...current, theme: "dark" })),
      updateSettings((current) => ({ ...current, retentionDays: 7 }))
    ]);
    expect(first.theme).toBe("dark");
    expect(first.retentionDays).toBe(30);
    expect(second.theme).toBe("dark");
    expect(second.retentionDays).toBe(7);
    expect(await getSettings()).toEqual({
      trackingEnabled: false,
      excludedDomains: ["news.example"],
      retentionDays: 7,
      theme: "dark"
    });
  });
});

test("failed settings updates reject without blocking later updates", async () => {
  await withLocalStorage(async () => {
    await expect(
      updateSettings(() => {
        throw new Error("invalid update");
      })
    ).rejects.toThrow(/invalid update/);

    const updated = await updateSettings({ retentionDays: 14 });
    expect(updated.retentionDays).toBe(14);
    expect(updated.trackingEnabled).toBe(true);
  });
});

test("a corrupted stored settings value falls back to defaults", async () => {
  await withLocalStorage(async () => {
    globalThis.localStorage.setItem("browseledgerSettings", "{not json");
    expect(await getSettings()).toEqual({
      trackingEnabled: true,
      excludedDomains: [],
      retentionDays: 365,
      theme: "light"
    });

    globalThis.localStorage.setItem("browseledgerSettings", JSON.stringify({ retentionDays: 90 }));
    expect((await getSettings()).retentionDays).toBe(90);
  });
});

test("saving normalises invalid values before they reach storage", async () => {
  await withLocalStorage(async () => {
    await saveSettings({ trackingEnabled: "yes", retentionDays: -3, theme: "neon", excludedDomains: [42, "ok.example"] });
    expect(await getSettings()).toEqual({
      trackingEnabled: true,
      excludedDomains: ["ok.example"],
      retentionDays: 365,
      theme: "light"
    });
  });
});
