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
const requestStartTimes = new Map();
let requestGeneration = 0;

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

function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get(SETTINGS_KEY, (result) => {
      resolve(result[SETTINGS_KEY] || { trackingEnabled: true, excludedDomains: [], retentionDays: 365 });
    });
  });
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
      source: "active-tab"
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function storeRequestRecord(record) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(REQUEST_STORE, "readwrite");
      tx.objectStore(REQUEST_STORE).add(record);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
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
    await chrome.storage.session.remove(SESSION_KEY);
    requestGeneration += 1;
    requestStartTimes.clear();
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
  requestStartTimes.set(details.requestId, {
    startedAt: details.timeStamp || Date.now(),
    generation: requestGeneration
  });
}, { urls: ["http://*/*", "https://*/*"] });

chrome.webRequest.onBeforeRedirect.addListener((details) => {
  requestStartTimes.delete(details.requestId);
}, { urls: ["http://*/*", "https://*/*"] });

chrome.webRequest.onCompleted.addListener((details) => {
  if (!["http://", "https://"].some((prefix) => details.url.startsWith(prefix))) return;
  const domain = getDomain(details.url);
  if (!domain) return;
  const request = requestStartTimes.get(details.requestId);
  requestStartTimes.delete(details.requestId);
  if (!request) return;
  const completedAt = details.timeStamp || Date.now();
  queueSessionOperation(async () => {
    if (request.generation !== requestGeneration) return;
    const settings = await getSettings();
    if (!shouldTrackDomain(settings, domain)) return;
    const contentLength = details.responseHeaders?.find((header) => header.name?.toLowerCase() === "content-length")?.value;
    const parsedBytes = Number.parseInt(contentLength || "", 10);
    const bytes = Number.isSafeInteger(parsedBytes) && parsedBytes > 0 ? parsedBytes : 0;
    await storeRequestRecord({
      domain,
      url: details.url,
      startedAt: completedAt,
      bytes,
      durationMs: Math.max(0, completedAt - request.startedAt),
      resourceType: details.type || "other",
      statusCode: details.statusCode
    });
  });
}, { urls: ["<all_urls>"] }, ["responseHeaders"]);

chrome.webRequest.onErrorOccurred.addListener((details) => {
  requestStartTimes.delete(details.requestId);
}, { urls: ["<all_urls>"] });
