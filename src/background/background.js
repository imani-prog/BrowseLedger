// BrowseLedger MV3 service worker.
// Tracking is approximate: elapsed time is attributed to the active tab while
// the browser window is focused and Chrome reports recent user activity.
import { shouldTrackDomain } from "./trackingPolicy.js";
import { hasAbnormalSessionGap } from "./sessionTiming.js";

const DB_NAME = "browseledger";
const DB_VERSION = 1;
const ACTIVITY_STORE = "activity";
const REQUEST_STORE = "requests";
const SESSION_KEY = "browseledgerActiveSession";
const SETTINGS_KEY = "browseledgerSettings";
const CLEAR_LOCAL_DATA_MESSAGE = "browseledger.clearLocalData";
const FLUSH_INTERVAL_MINUTES = 1;
const FLUSH_INTERVAL_MS = FLUSH_INTERVAL_MINUTES * 60 * 1000;
const IDLE_DETECTION_INTERVAL_SECONDS = 60;
const DEFAULT_SETTINGS = Object.freeze({
  trackingEnabled: true,
  excludedDomains: [],
  retentionDays: 365
});
const REQUEST_START_TTL_MS = 5 * 60 * 1000;
const MAX_REQUEST_START_ENTRIES = 2000;
const REQUEST_START_PRUNE_INTERVAL_MS = 60 * 1000;
const REQUEST_BATCH_SIZE = 100;
const MAX_PENDING_REQUEST_RECORDS = 1000;
const REQUEST_FLUSH_DELAY_MS = 250;
const MAX_TAB_URL_ENTRIES = 500;
const requestStartTimes = new Map();
const tabUrls = new Map();
let lastRequestStartPruneAt = 0;
let cachedSettings = null;
let settingsLoadPromise = null;
let settingsRevision = 0;
let requestGeneration = 0;
let pendingRequestRecords = [];
let requestFlushTimer = null;
let requestWriteQueue = Promise.resolve();

let sessionOperationQueue = Promise.resolve();

function queueSessionOperation(operation) {
  const result = sessionOperationQueue.then(operation);
  sessionOperationQueue = result.catch((error) => console.error("BrowseLedger session update failed:", error));
  return result;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ACTIVITY_STORE)) {
        const store = db.createObjectStore(ACTIVITY_STORE, { keyPath: "id", autoIncrement: true });
        store.createIndex("startedAt", "startedAt");
        store.createIndex("domain", "domain");
      }
      if (!db.objectStoreNames.contains(REQUEST_STORE)) {
        const store = db.createObjectStore(REQUEST_STORE, { keyPath: "id", autoIncrement: true });
        store.createIndex("startedAt", "startedAt");
        store.createIndex("domain", "domain");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getDomain(url) {
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function normalizeSettings(settings) {
  const retentionDays = Number(settings?.retentionDays);
  return {
    trackingEnabled: typeof settings?.trackingEnabled === "boolean" ? settings.trackingEnabled : DEFAULT_SETTINGS.trackingEnabled,
    excludedDomains: Array.isArray(settings?.excludedDomains)
      ? settings.excludedDomains.filter((domain) => typeof domain === "string")
      : DEFAULT_SETTINGS.excludedDomains,
    retentionDays: Number.isFinite(retentionDays) && retentionDays >= 0 ? retentionDays : DEFAULT_SETTINGS.retentionDays
  };
}

function readSettingsFromStorage() {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(SETTINGS_KEY, (result) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
        return;
      }
      resolve(normalizeSettings(result[SETTINGS_KEY]));
    });
  });
}

function getSettings() {
  if (cachedSettings) return Promise.resolve(cachedSettings);
  if (!settingsLoadPromise) {
    const revision = settingsRevision;
    settingsLoadPromise = readSettingsFromStorage()
      .then((settings) => {
        if (revision === settingsRevision) {
          cachedSettings = settings;
          settingsLoadPromise = null;
        }
        return cachedSettings || settings;
      })
      .catch((error) => {
        if (revision === settingsRevision) settingsLoadPromise = null;
        throw error;
      });
  }
  return settingsLoadPromise;
}

function pruneRequestStartTimes(now = Date.now(), force = false) {
  if (
    !force
    && now - lastRequestStartPruneAt < REQUEST_START_PRUNE_INTERVAL_MS
    && requestStartTimes.size <= MAX_REQUEST_START_ENTRIES
  ) return;
  lastRequestStartPruneAt = now;
  for (const [requestId, request] of requestStartTimes) {
    if (now - request.startedAt > REQUEST_START_TTL_MS) requestStartTimes.delete(requestId);
  }
  while (requestStartTimes.size > MAX_REQUEST_START_ENTRIES) {
    const oldestRequestId = requestStartTimes.keys().next().value;
    requestStartTimes.delete(oldestRequestId);
  }
}

function rememberRequestStart(requestId, startedAt, generation) {
  pruneRequestStartTimes();
  if (requestStartTimes.size >= MAX_REQUEST_START_ENTRIES) {
    const oldestRequestId = requestStartTimes.keys().next().value;
    requestStartTimes.delete(oldestRequestId);
  }
  requestStartTimes.set(requestId, { startedAt, generation });
}

function takeRequestStart(requestId) {
  const request = requestStartTimes.get(requestId);
  requestStartTimes.delete(requestId);
  if (!request || Date.now() - request.startedAt > REQUEST_START_TTL_MS) return null;
  return request;
}

function rememberTabUrl(tabId, url) {
  if (!Number.isInteger(tabId) || tabId < 0 || typeof url !== "string" || !url) return;
  tabUrls.delete(tabId);
  tabUrls.set(tabId, url);
  while (tabUrls.size > MAX_TAB_URL_ENTRIES) {
    tabUrls.delete(tabUrls.keys().next().value);
  }
}

function getTabUrl(tabId) {
  if (!Number.isInteger(tabId) || tabId < 0) return null;
  return tabUrls.get(tabId) || null;
}

async function writeRequestBatch(batch) {
  if (!batch.length) return;
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(REQUEST_STORE, "readwrite");
      const store = tx.objectStore(REQUEST_STORE);
      batch.forEach((record) => store.add(record));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Could not store request batch."));
    });
  } finally {
    db.close();
  }
}

async function flushPendingRequests() {
  if (requestFlushTimer !== null) {
    clearTimeout(requestFlushTimer);
    requestFlushTimer = null;
  }
  if (!pendingRequestRecords.length) return;
  const batch = pendingRequestRecords.splice(0, pendingRequestRecords.length);
  try {
    await writeRequestBatch(batch);
  } catch (error) {
    console.error(`BrowseLedger request batch write failed (${batch.length} records):`, error);
  }
}

function enqueueRequestFlush() {
  requestWriteQueue = requestWriteQueue
    .then(flushPendingRequests)
    .catch((error) => console.error("BrowseLedger request queue failed:", error));
  return requestWriteQueue;
}

function flushRequestQueueNow() {
  if (requestFlushTimer !== null) {
    clearTimeout(requestFlushTimer);
    requestFlushTimer = null;
  }
  return enqueueRequestFlush();
}

function scheduleRequestFlush(delay = REQUEST_FLUSH_DELAY_MS) {
  if (delay <= 0) {
    flushRequestQueueNow();
    return;
  }
  if (requestFlushTimer !== null) return;
  requestFlushTimer = setTimeout(() => {
    requestFlushTimer = null;
    enqueueRequestFlush();
  }, delay);
}

function queueRequestRecord(record) {
  if (pendingRequestRecords.length >= MAX_PENDING_REQUEST_RECORDS) {
    const overflow = pendingRequestRecords.length - MAX_PENDING_REQUEST_RECORDS + 1;
    pendingRequestRecords.splice(0, overflow);
    console.warn(`BrowseLedger request queue reached its limit; dropped ${overflow} oldest record(s).`);
  }
  pendingRequestRecords.push(record);
  scheduleRequestFlush(pendingRequestRecords.length >= REQUEST_BATCH_SIZE ? 0 : REQUEST_FLUSH_DELAY_MS);
}

async function discardPendingRequests() {
  pendingRequestRecords = [];
  if (requestFlushTimer !== null) {
    clearTimeout(requestFlushTimer);
    requestFlushTimer = null;
  }
  await requestWriteQueue;
}

async function deleteExpiredRecords() {
  const settings = await getSettings();
  if (!settings.retentionDays) return;
  const cutoff = Date.now() - settings.retentionDays * 86400000;
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction([ACTIVITY_STORE, REQUEST_STORE], "readwrite");
    for (const storeName of [ACTIVITY_STORE, REQUEST_STORE]) {
      const store = tx.objectStore(storeName);
      const cursorRequest = store.index("startedAt").openCursor(IDBKeyRange.upperBound(cutoff, true));
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
    }
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

function getSession() {
  return new Promise((resolve) => {
    chrome.storage.session.get(SESSION_KEY, (result) => resolve(result[SESSION_KEY] || null));
  });
}

function setSession(session) {
  return chrome.storage.session.set({ [SESSION_KEY]: session });
}

function getUserActivityState() {
  return new Promise((resolve, reject) => {
    chrome.idle.queryState(IDLE_DETECTION_INTERVAL_SECONDS, (state) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
        return;
      }
      resolve(state);
    });
  });
}

async function recordActivity(session, endedAt) {
  if (!session || !session.startedAt || endedAt <= session.startedAt) return;
  const seconds = Math.round((endedAt - session.startedAt) / 1000);
  if (seconds < 1 || !session.domain) return;
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(ACTIVITY_STORE, "readwrite");
    tx.objectStore(ACTIVITY_STORE).add({
      domain: session.domain,
      url: session.url,
      title: session.title || session.domain,
      startedAt: session.startedAt,
      endedAt,
      durationSeconds: seconds,
      tabId: Number.isInteger(session.tabId) ? session.tabId : null,
      windowId: Number.isInteger(session.windowId) ? session.windowId : null,
      source: "active-tab"
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function clearAllRecords() {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction([ACTIVITY_STORE, REQUEST_STORE], "readwrite");
      tx.objectStore(ACTIVITY_STORE).clear();
      tx.objectStore(REQUEST_STORE).clear();
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Could not clear local records."));
    });
  } finally {
    db.close();
  }
}

async function stopCurrentSession(endedAt = Date.now()) {
  const session = await getSession();
  if (session && !hasAbnormalSessionGap(session, endedAt, FLUSH_INTERVAL_MS)) {
    await recordActivity(session, endedAt);
  }
  await setSession(null);
}

async function startSession(tabId) {
  if (await getUserActivityState() !== "active") {
    await setSession(null);
    return;
  }
  const settings = await getSettings();
  if (!settings.trackingEnabled) {
    await setSession(null);
    return;
  }
  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch {
    await setSession(null);
    return;
  }
  const domain = getDomain(tab.url || "");
  if (!shouldTrackDomain(settings, domain)) {
    await setSession(null);
    return;
  }
  if (await getUserActivityState() !== "active") {
    await setSession(null);
    return;
  }
  const startedAt = Date.now();
  await setSession({
    tabId,
    windowId: tab.windowId,
    domain,
    url: tab.url,
    title: tab.title || domain,
    startedAt,
    lastFlushAt: startedAt
  });
}

async function switchToTab(tabId) {
  if (await getUserActivityState() !== "active") {
    await stopCurrentSession();
    return;
  }
  await stopCurrentSession();
  await startSession(tabId);
}

async function refreshActiveTab() {
  const windows = await chrome.windows.getLastFocused({ populate: false });
  if (windows && windows.focused && windows.id !== chrome.windows.WINDOW_ID_NONE) {
    const tabs = await chrome.tabs.query({ active: true, windowId: windows.id });
    if (tabs[0]) await switchToTab(tabs[0].id);
  } else {
    await stopCurrentSession();
  }
}

chrome.idle.setDetectionInterval(IDLE_DETECTION_INTERVAL_SECONDS);
chrome.idle.onStateChanged.addListener((state) => {
  queueSessionOperation(() => {
    if (state === "active") return refreshActiveTab();
    return stopCurrentSession();
  });
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  queueSessionOperation(() => switchToTab(tabId));
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!changeInfo.url && changeInfo.status !== "complete") return;
  queueSessionOperation(async () => {
    const session = await getSession();
    if (session && session.tabId === tabId) await switchToTab(tabId);
    else if (tab.active && changeInfo.status === "complete") await refreshActiveTab();
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabUrls.delete(tabId);
  queueSessionOperation(async () => {
    const session = await getSession();
    if (session && session.tabId === tabId) {
      await stopCurrentSession();
      await refreshActiveTab();
    }
  });
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  queueSessionOperation(async () => {
    if (windowId === chrome.windows.WINDOW_ID_NONE) {
      await stopCurrentSession();
    } else {
      const tabs = await chrome.tabs.query({ active: true, windowId });
      if (tabs[0]) await switchToTab(tabs[0].id);
    }
  });
});

chrome.alarms.create("browseledger-flush", { periodInMinutes: FLUSH_INTERVAL_MINUTES });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== "browseledger-flush") return;
  queueSessionOperation(async () => {
    pruneRequestStartTimes(Date.now(), true);
    await flushRequestQueueNow();
    await deleteExpiredRecords();
    const session = await getSession();
    if (!session) return;
    const settings = await getSettings();
    if (!shouldTrackDomain(settings, session.domain)) {
      await stopCurrentSession();
      return;
    }
    if (await getUserActivityState() !== "active") {
      await stopCurrentSession();
      return;
    }
    const endedAt = Date.now();
    if (hasAbnormalSessionGap(session, endedAt, FLUSH_INTERVAL_MS)) {
      await stopCurrentSession(endedAt);
      await refreshActiveTab();
      return;
    }
    await recordActivity(session, endedAt);
    await setSession({ ...session, startedAt: endedAt, lastFlushAt: endedAt });
  });
});

chrome.runtime.onStartup.addListener(() => {
  queueSessionOperation(async () => {
    await deleteExpiredRecords();
    await refreshActiveTab();
  });
});
chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setBadgeText({ text: "" });
  queueSessionOperation(async () => {
    await deleteExpiredRecords();
    await refreshActiveTab();
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== CLEAR_LOCAL_DATA_MESSAGE) return;
  queueSessionOperation(async () => {
    requestGeneration += 1;
    requestStartTimes.clear();
    tabUrls.clear();
    await discardPendingRequests();
    await chrome.storage.session.remove(SESSION_KEY);
    await clearAllRecords();
    await refreshActiveTab();
  }).then(
    () => sendResponse({ success: true }),
    (error) => sendResponse({
      success: false,
      error: error instanceof Error ? error.message : String(error)
    })
  );
  return true;
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  const settingChange = changes[SETTINGS_KEY];
  if (areaName !== "local" || !settingChange) return;
  settingsRevision += 1;
  cachedSettings = normalizeSettings(settingChange.newValue);
  settingsLoadPromise = null;
  const previousSettings = settingChange.oldValue || {};
  const nextSettings = settingChange.newValue || {};
  const trackingChanged = previousSettings.trackingEnabled !== nextSettings.trackingEnabled;
  const excludedDomainsChanged = JSON.stringify(previousSettings.excludedDomains || [])
    !== JSON.stringify(nextSettings.excludedDomains || []);
  if (!trackingChanged && !excludedDomainsChanged) return;

  queueSessionOperation(async () => {
    const settings = await getSettings();
    if (!settings.trackingEnabled) {
      await stopCurrentSession();
      return;
    }
    await refreshActiveTab();
  });
});

chrome.webRequest.onBeforeRequest.addListener((details) => {
  if (details.type === "main_frame" && ["http://", "https://"].some((prefix) => details.url.startsWith(prefix))) {
    rememberTabUrl(details.tabId, details.url);
  }
  rememberRequestStart(details.requestId, details.timeStamp || Date.now(), requestGeneration);
}, { urls: ["http://*/*", "https://*/*"] });

chrome.webRequest.onBeforeRedirect.addListener((details) => {
  requestStartTimes.delete(details.requestId);
}, { urls: ["http://*/*", "https://*/*"] });

chrome.webRequest.onCompleted.addListener((details) => {
  if (!["http://", "https://"].some((prefix) => details.url.startsWith(prefix))) return;
  const domain = getDomain(details.url);
  if (!domain) return;
  // Start times are only a best-effort approximation: the MV3 service worker
  // can be suspended and lose this Map. The completion timestamp remains
  // authoritative, so record the request even when no start time is available.
  const request = takeRequestStart(details.requestId);
  const completedAt = details.timeStamp || Date.now();
  const generation = request ? request.generation : requestGeneration;
  const contentLength = details.responseHeaders?.find((header) => header.name?.toLowerCase() === "content-length")?.value;
  const parsedBytes = Number.parseInt(contentLength || "", 10);
  const bytes = Number.isSafeInteger(parsedBytes) && parsedBytes > 0 ? parsedBytes : 0;
  const tabId = Number.isInteger(details.tabId) && details.tabId >= 0 ? details.tabId : null;
  const record = {
    domain,
    url: details.url,
    startedAt: completedAt,
    completedAt,
    bytes,
    durationMs: request ? Math.max(0, completedAt - request.startedAt) : null,
    resourceType: details.type || "other",
    statusCode: details.statusCode,
    tabId,
    frameId: Number.isInteger(details.frameId) ? details.frameId : null,
    parentFrameId: Number.isInteger(details.parentFrameId) ? details.parentFrameId : null,
    initiator: typeof details.initiator === "string" && details.initiator ? details.initiator : null,
    documentUrl: typeof details.documentUrl === "string" && details.documentUrl ? details.documentUrl : null,
    tabUrl: getTabUrl(tabId)
  };
  getSettings().then((settings) => {
    if (generation !== requestGeneration) return;
    if (!shouldTrackDomain(settings, domain)) return;
    queueRequestRecord(record);
  }).catch((error) => console.error("BrowseLedger request settings failed:", error));
}, { urls: ["<all_urls>"] }, ["responseHeaders"]);

chrome.webRequest.onErrorOccurred.addListener((details) => {
  requestStartTimes.delete(details.requestId);
}, { urls: ["<all_urls>"] });

getSettings().catch((error) => console.error("BrowseLedger settings load failed:", error));
