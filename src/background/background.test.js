import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { ACTIVITY_STORE, REQUEST_STORE, openDatabase } from "../lib/database.js";
import { RETENTION_ALARM_NAME } from "./retentionPolicy.js";
import {
  installFakeChrome,
  readStore,
  settleBackground,
  waitFor,
  writeStore
} from "../../test/helpers/fakeChrome.js";

const SETTINGS_KEY = "browseledgerSettings";
const RETENTION_KEY = "browseledgerLastRetentionCleanupAt";
const FLUSH_ALARM = "browseledger-flush";
const dbModule = { openDatabase };

const EXAMPLE_TAB = {
  id: 5,
  url: "https://www.example.com/articles/one",
  title: "Example Article",
  active: true,
  windowId: 1
};
const OTHER_TAB = {
  id: 6,
  url: "https://news.example.org/",
  title: "Example News",
  active: false,
  windowId: 1
};

function settings(partial = {}) {
  return { trackingEnabled: true, excludedDomains: [], retentionDays: 365, theme: "light", ...partial };
}

let environment = null;

async function loadBackground(options = {}) {
  vi.resetModules();
  const chromeApi = installFakeChrome(options);
  const factory = new IDBFactory();
  const previousIndexedDB = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  const previousKeyRange = Object.getOwnPropertyDescriptor(globalThis, "IDBKeyRange");
  globalThis.indexedDB = factory;
  globalThis.IDBKeyRange = IDBKeyRange;
  await import("./background.js");
  await settleBackground(10);
  environment = {
    chromeApi,
    factory,
    restore() {
      chromeApi.uninstall();
      if (previousIndexedDB) Object.defineProperty(globalThis, "indexedDB", previousIndexedDB);
      else delete globalThis.indexedDB;
      if (previousKeyRange) Object.defineProperty(globalThis, "IDBKeyRange", previousKeyRange);
      else delete globalThis.IDBKeyRange;
    }
  };
  return environment;
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  environment?.restore();
  environment = null;
});

/** Backdate the live session so a flush has a measurable duration. */
function backdateSession(chromeApi, { startedAtMs = 60_000, lastFlushAtMs = 1_000 } = {}) {
  const session = chromeApi.getSession();
  expect(session).not.toBeNull();
  chromeApi.setSession({
    ...session,
    startedAt: Date.now() - startedAtMs,
    lastFlushAt: Date.now() - lastFlushAtMs
  });
  return chromeApi.getSession();
}

test("an eligible active tab starts a session", async () => {
  const { chromeApi } = await loadBackground({ tabs: [EXAMPLE_TAB] });

  chromeApi.emitActivated(5);

  const session = await waitFor(() => chromeApi.getSession(), { label: "session to start" });
  expect(session).toMatchObject({
    tabId: 5,
    windowId: 1,
    domain: "example.com",
    url: EXAMPLE_TAB.url,
    title: EXAMPLE_TAB.title
  });
  expect(session.startedAt).toBeTypeOf("number");
  expect(session.lastFlushAt).toBe(session.startedAt);
});

test("a tab whose site is excluded never starts a session", async () => {
  const { chromeApi } = await loadBackground({
    tabs: [EXAMPLE_TAB],
    local: { [SETTINGS_KEY]: settings({ excludedDomains: ["example.com"] }) }
  });

  chromeApi.emitActivated(5);
  await settleBackground(20);

  expect(chromeApi.getSession()).toBeNull();
});

test("tracking being disabled never starts a session", async () => {
  const { chromeApi } = await loadBackground({
    tabs: [EXAMPLE_TAB],
    local: { [SETTINGS_KEY]: settings({ trackingEnabled: false }) }
  });

  chromeApi.emitActivated(5);
  await settleBackground(20);

  expect(chromeApi.getSession()).toBeNull();
});

test("a non-http tab never starts a session", async () => {
  const { chromeApi } = await loadBackground({
    tabs: [{ id: 9, url: "chrome://extensions", title: "Extensions", active: true, windowId: 1 }]
  });

  chromeApi.emitActivated(9);
  await settleBackground(20);

  expect(chromeApi.getSession()).toBeNull();
});

test("an idle user never starts a session", async () => {
  const { chromeApi } = await loadBackground({ tabs: [EXAMPLE_TAB], idleState: "idle" });

  chromeApi.emitActivated(5);
  await settleBackground(20);

  expect(chromeApi.getSession()).toBeNull();
});

test("switching tabs records the outgoing session and starts the incoming one", async () => {
  const { chromeApi, factory } = await loadBackground({ tabs: [EXAMPLE_TAB, OTHER_TAB] });

  chromeApi.emitActivated(5);
  await waitFor(() => chromeApi.getSession(), { label: "first session" });
  backdateSession(chromeApi);

  chromeApi.emitActivated(6);
  const next = await waitFor(
    () => {
      const session = chromeApi.getSession();
      return session && session.tabId === 6 ? session : null;
    },
    { label: "session on tab 6" }
  );

  expect(next.domain).toBe("example.org");
  const records = await readStore(dbModule, ACTIVITY_STORE);
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({ domain: "example.com", tabId: 5, windowId: 1, durationSeconds: 60 });
  expect(records[0].startedAt).toBeLessThan(Date.now() - 55_000);
  expect(factory).toBeTruthy();
});

test("becoming idle records the session and resuming restarts it", async () => {
  const { chromeApi } = await loadBackground({ tabs: [EXAMPLE_TAB] });

  chromeApi.emitActivated(5);
  await waitFor(() => chromeApi.getSession(), { label: "session" });
  backdateSession(chromeApi);

  chromeApi.emitIdleState("idle");
  await waitFor(
    async () => (await readStore(dbModule, ACTIVITY_STORE)).length === 1,
    { label: "activity record on idle" }
  );
  expect(chromeApi.getSession()).toBeNull();

  chromeApi.emitIdleState("active");
  await waitFor(() => chromeApi.getSession(), { label: "session after resume" });
  const records = await readStore(dbModule, ACTIVITY_STORE);
  expect(records[0].durationSeconds).toBe(60);
});

test("the flush alarm records elapsed time and rolls the session forward", async () => {
  const { chromeApi } = await loadBackground({ tabs: [EXAMPLE_TAB] });

  chromeApi.emitActivated(5);
  await waitFor(() => chromeApi.getSession(), { label: "session" });
  backdateSession(chromeApi, { startedAtMs: 60_000, lastFlushAtMs: 1_000 });

  chromeApi.emitAlarm(FLUSH_ALARM);
  await waitFor(
    async () => (await readStore(dbModule, ACTIVITY_STORE)).length === 1,
    { label: "flush record" }
  );

  const [record] = await readStore(dbModule, ACTIVITY_STORE);
  expect(record.durationSeconds).toBe(60);
  expect(record).toMatchObject({ domain: "example.com", tabId: 5, source: "active-tab" });

  const session = chromeApi.getSession();
  expect(session).not.toBeNull();
  expect(Date.now() - session.startedAt).toBeLessThan(5_000);
  expect(session.startedAt).toBe(session.lastFlushAt);
});

test("a service-worker sleep gap discards the session instead of recording phantom time", async () => {
  const { chromeApi } = await loadBackground({ tabs: [EXAMPLE_TAB] });

  chromeApi.emitActivated(5);
  await waitFor(() => chromeApi.getSession(), { label: "session" });
  // Ten minutes without a flush: far beyond the 150s tolerance.
  backdateSession(chromeApi, { startedAtMs: 600_000, lastFlushAtMs: 600_000 });

  chromeApi.emitAlarm(FLUSH_ALARM);

  const restarted = await waitFor(
    () => {
      const session = chromeApi.getSession();
      return session && Date.now() - session.startedAt < 5_000 ? session : null;
    },
    { label: "session restart after the gap" }
  );
  expect(restarted.tabId).toBe(5);
  expect(await readStore(dbModule, ACTIVITY_STORE)).toHaveLength(0);
});

test("navigating the tracked tab records the old page and follows the new one", async () => {
  const { chromeApi } = await loadBackground({ tabs: [{ ...EXAMPLE_TAB }] });

  chromeApi.emitActivated(5);
  await waitFor(() => chromeApi.getSession(), { label: "session" });
  backdateSession(chromeApi);

  const navigated = { ...EXAMPLE_TAB, url: "https://news.example.org/latest", title: "Latest" };
  chromeApi.setTabs([navigated]);
  chromeApi.emitUpdated(5, { url: navigated.url, status: "loading" }, navigated);

  const next = await waitFor(
    () => {
      const session = chromeApi.getSession();
      return session && session.domain === "example.org" ? session : null;
    },
    { label: "session after navigation" },
  );
  expect(next.url).toBe(navigated.url);

  const records = await readStore(dbModule, ACTIVITY_STORE);
  expect(records).toHaveLength(1);
  expect(records[0].domain).toBe("example.com");
});

test("closing the tracked tab stops the session without losing the recorded time", async () => {
  const { chromeApi } = await loadBackground({ tabs: [EXAMPLE_TAB, OTHER_TAB] });

  chromeApi.emitActivated(5);
  await waitFor(() => chromeApi.getSession(), { label: "session" });
  backdateSession(chromeApi);

  chromeApi.emitRemoved(5);

  await waitFor(
    async () => (await readStore(dbModule, ACTIVITY_STORE)).length === 1,
    { label: "record for the closed tab" }
  );
  // Tab 6 remains but is not active, so nothing new is tracked.
  expect(chromeApi.getSession()).toBeNull();
});

test("turning tracking off from storage stops the live session", async () => {
  const { chromeApi } = await loadBackground({ tabs: [EXAMPLE_TAB] });

  chromeApi.emitActivated(5);
  await waitFor(() => chromeApi.getSession(), { label: "session" });
  backdateSession(chromeApi);

  await chromeApi.chrome.storage.local.set({ [SETTINGS_KEY]: settings({ trackingEnabled: false }) });

  await waitFor(() => chromeApi.getSession() === null, { label: "session to stop" });
  const records = await readStore(dbModule, ACTIVITY_STORE);
  expect(records).toHaveLength(1);
});

test("clearing local data empties both stores, drops the session and discards pending requests", async () => {
  const { chromeApi } = await loadBackground({ tabs: [EXAMPLE_TAB] });

  await writeStore(dbModule, ACTIVITY_STORE, [
    { domain: "example.com", url: EXAMPLE_TAB.url, title: "t", startedAt: 1, endedAt: 2, durationSeconds: 1, source: "active-tab" }
  ]);
  await writeStore(dbModule, REQUEST_STORE, [
    { domain: "example.com", url: "https://example.com/a.js", startedAt: 1, completedAt: 1, bytes: 10, resourceType: "script", statusCode: 200 }
  ]);
  chromeApi.emitActivated(5);
  await waitFor(() => chromeApi.getSession(), { label: "session" });

  const response = await chromeApi.emitMessage({ type: "browseledger.clearLocalData" });

  expect(response).toEqual({ success: true });
  await waitFor(
    async () => (await readStore(dbModule, ACTIVITY_STORE)).length === 0
      && (await readStore(dbModule, REQUEST_STORE)).length === 0,
    { label: "both stores to be empty" }
  );
  // Clearing is not a pause: the active tab is picked up again straight away.
  const restarted = await waitFor(() => chromeApi.getSession(), { label: "session restart after clearing" });
  expect(Date.now() - restarted.startedAt).toBeLessThan(5_000);
});

test("retention cleanup deletes only records older than the cutoff", async () => {
  const now = Date.now();
  const { chromeApi } = await loadBackground({
    tabs: [EXAMPLE_TAB],
    local: { [SETTINGS_KEY]: settings({ retentionDays: 7 }) }
  });
  await writeStore(dbModule, ACTIVITY_STORE, [
    { domain: "old.example", url: "https://old.example/", title: "old", startedAt: now - 10 * 86400000, endedAt: now - 10 * 86400000 + 60_000, durationSeconds: 60, source: "active-tab" },
    { domain: "recent.example", url: "https://recent.example/", title: "recent", startedAt: now - 86400000, endedAt: now - 86400000 + 60_000, durationSeconds: 60, source: "active-tab" }
  ]);

  chromeApi.emitAlarm(RETENTION_ALARM_NAME);

  await waitFor(
    async () => {
      const records = await readStore(dbModule, ACTIVITY_STORE);
      return records.length === 1 ? records : null;
    },
    { label: "expired records to be deleted" }
  );
  const remaining = await readStore(dbModule, ACTIVITY_STORE);
  expect(remaining[0].domain).toBe("recent.example");
  expect(chromeApi.getLocal(RETENTION_KEY)).toBeTypeOf("number");
});

test("retention of 0 days keeps every record", async () => {
  const now = Date.now();
  const { chromeApi } = await loadBackground({
    local: { [SETTINGS_KEY]: settings({ retentionDays: 0 }) }
  });
  await writeStore(dbModule, ACTIVITY_STORE, [
    { domain: "ancient.example", url: "https://ancient.example/", title: "a", startedAt: now - 400 * 86400000, endedAt: now - 400 * 86400000 + 60_000, durationSeconds: 60, source: "active-tab" }
  ]);

  chromeApi.emitAlarm(RETENTION_ALARM_NAME);

  await waitFor(() => chromeApi.getLocal(RETENTION_KEY), { label: "retention marker" });
  expect(await readStore(dbModule, ACTIVITY_STORE)).toHaveLength(1);
});

test("a completed web request is stored with its attribution and response size", async () => {
  const { chromeApi } = await loadBackground({ tabs: [EXAMPLE_TAB] });

  chromeApi.emitWebRequest("onBeforeRequest", {
    requestId: "req-1",
    url: "https://cdn.example.net/app.js",
    type: "script",
    tabId: 5,
    timeStamp: Date.now()
  });
  chromeApi.emitWebRequest("onBeforeRequest", {
    requestId: "req-frame",
    url: "https://www.example.com/articles/one",
    type: "main_frame",
    tabId: 5,
    timeStamp: Date.now()
  });
  chromeApi.emitWebRequest("onCompleted", {
    requestId: "req-1",
    url: "https://cdn.example.net/app.js",
    type: "script",
    tabId: 5,
    frameId: 0,
    parentFrameId: -1,
    statusCode: 200,
    initiator: "https://www.example.com/",
    documentUrl: "https://www.example.com/articles/one",
    responseHeaders: [{ name: "Content-Length", value: "2048" }],
    timeStamp: Date.now()
  });

  const [record] = await waitFor(
    async () => {
      const records = await readStore(dbModule, REQUEST_STORE);
      return records.length ? records : null;
    },
    { label: "request record to flush" }
  );
  expect(record).toMatchObject({
    domain: "example.net",
    bytes: 2048,
    resourceType: "script",
    statusCode: 200,
    tabId: 5,
    frameId: 0,
    tabUrl: "https://www.example.com/articles/one"
  });
  expect(record.durationMs).toBeTypeOf("number");
});

test("requests for an excluded site are not stored", async () => {
  const { chromeApi } = await loadBackground({
    local: { [SETTINGS_KEY]: settings({ excludedDomains: ["example.com"] }) }
  });

  chromeApi.emitWebRequest("onCompleted", {
    requestId: "blocked-by-policy",
    url: "https://www.example.com/track.gif",
    type: "image",
    tabId: 5,
    frameId: 0,
    statusCode: 200,
    responseHeaders: [{ name: "content-length", value: "99" }],
    timeStamp: Date.now()
  });

  await settleBackground(60);
  expect(await readStore(dbModule, REQUEST_STORE)).toHaveLength(0);
});

test("non-http responses are ignored", async () => {
  const { chromeApi } = await loadBackground();

  chromeApi.emitWebRequest("onCompleted", {
    requestId: "extension-resource",
    url: "chrome-extension://browseledger-test/asset.js",
    type: "script",
    tabId: 5,
    frameId: 0,
    statusCode: 200,
    timeStamp: Date.now()
  });

  await settleBackground(40);
  expect(await readStore(dbModule, REQUEST_STORE)).toHaveLength(0);
});

test("a response without a content-length header is stored with zero bytes", async () => {
  const { chromeApi } = await loadBackground();

  chromeApi.emitWebRequest("onCompleted", {
    requestId: "chunked",
    url: "https://example.com/stream",
    type: "other",
    tabId: 3,
    frameId: 0,
    statusCode: 204,
    timeStamp: Date.now()
  });

  const [record] = await waitFor(
    async () => {
      const records = await readStore(dbModule, REQUEST_STORE);
      return records.length ? records : null;
    },
    { label: "chunked response record" }
  );
  expect(record.bytes).toBe(0);
  expect(record.tabUrl).toBeNull();
});

test("startup refreshes the active tab so tracking resumes after a browser restart", async () => {
  const { chromeApi } = await loadBackground({ tabs: [EXAMPLE_TAB] });

  chromeApi.emitStartup();

  const session = await waitFor(() => chromeApi.getSession(), { label: "session after startup" });
  expect(session.tabId).toBe(5);
  expect(session.domain).toBe("example.com");
});

test("the service worker registers every listener it depends on", async () => {
  const { chromeApi } = await loadBackground();

  chromeApi.emitInstalled();
  await settleBackground(15);

  for (const name of [
    "onAlarm", "onStartup", "onInstalled", "onMessage", "onChanged",
    "onActivated", "onUpdated", "onRemoved", "onFocusChanged", "onStateChanged",
    "onBeforeRequest", "onBeforeRedirect", "onCompleted", "onErrorOccurred"
  ]) {
    expect(chromeApi.listenerCount(name), `expected a ${name} listener`).toBeGreaterThan(0);
  }
  expect(chromeApi.state.detectionInterval).toBe(60);
  expect([...chromeApi.state.alarms.keys()]).toEqual(
    expect.arrayContaining([FLUSH_ALARM, RETENTION_ALARM_NAME])
  );
  expect(chromeApi.state.badges).toContain("");
});
