// BrowseLedger MV3 service worker.
// Tracking is approximate: elapsed time is attributed to the active tab while
// the browser window is focused and Chrome reports recent user activity.
const DB_NAME = "browseledger";
const DB_VERSION = 1;
const ACTIVITY_STORE = "activity";
const REQUEST_STORE = "requests";
const SESSION_KEY = "browseledgerActiveSession";
const SETTINGS_KEY = "browseledgerSettings";
const FILTER_RULESET_IDS = ["easylist", "easyprivacy"];
const FLUSH_INTERVAL_MINUTES = 1;
const IDLE_DETECTION_INTERVAL_SECONDS = 60;
const requestStartTimes = new Map();

let sessionOperationQueue = Promise.resolve();

function queueSessionOperation(operation) {
  sessionOperationQueue = sessionOperationQueue
    .then(operation)
    .catch((error) => console.error("BrowseLedger session update failed:", error));
  return sessionOperationQueue;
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
      resolve(result[SETTINGS_KEY] || { trackingEnabled: true, adBlockingEnabled: false, excludedDomains: [], retentionDays: 365 });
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

async function syncFilterBlocking() {
  if (!chrome.declarativeNetRequest || !chrome.permissions) return;
  const settings = await getSettings();
  const hasPermission = await chrome.permissions.contains({ permissions: ["declarativeNetRequest"] });
  if (!hasPermission) {
    if (settings.adBlockingEnabled) {
      console.warn("BrowseLedger blocking permission was revoked; disabling the saved setting.");
      await chrome.storage.local.set({
        [SETTINGS_KEY]: { ...settings, adBlockingEnabled: false }
      });
    }
    return;
  }

  const enabledRulesets = await chrome.declarativeNetRequest.getEnabledRulesets();
  const shouldEnable = settings.adBlockingEnabled;
  const enableRulesetIds = shouldEnable
    ? FILTER_RULESET_IDS.filter((id) => !enabledRulesets.includes(id))
    : [];
  const disableRulesetIds = shouldEnable
    ? []
    : FILTER_RULESET_IDS.filter((id) => enabledRulesets.includes(id));
  if (enableRulesetIds.length || disableRulesetIds.length) {
    await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds, disableRulesetIds });
  }
  await chrome.declarativeNetRequest.setExtensionActionOptions({
    displayActionCountAsBadgeText: shouldEnable
  });
}

async function stopCurrentSession(endedAt = Date.now()) {
  const session = await getSession();
  if (session) await recordActivity(session, endedAt);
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
  if (!domain || (settings.excludedDomains || []).includes(domain)) {
    await setSession(null);
    return;
  }
  if (await getUserActivityState() !== "active") {
    await setSession(null);
    return;
  }
  await setSession({
    tabId,
    domain,
    url: tab.url,
    title: tab.title || domain,
    startedAt: Date.now()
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
    if (await getUserActivityState() !== "active") {
      await stopCurrentSession();
      return;
    }
    const endedAt = Date.now();
    await recordActivity(session, endedAt);
    await setSession({ ...session, startedAt: endedAt });
  });
});

chrome.runtime.onStartup.addListener(() => {
  queueSessionOperation(async () => {
    await deleteExpiredRecords();
    await syncFilterBlocking();
    await refreshActiveTab();
  });
});
chrome.runtime.onInstalled.addListener(() => {
  queueSessionOperation(async () => {
    await deleteExpiredRecords();
    await syncFilterBlocking();
    await refreshActiveTab();
  });
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !changes[SETTINGS_KEY]) return;
  queueSessionOperation(syncFilterBlocking);
});

chrome.webRequest.onBeforeRequest.addListener((details) => {
  requestStartTimes.set(details.requestId, details.timeStamp || Date.now());
}, { urls: ["http://*/*", "https://*/*"] });

chrome.webRequest.onBeforeRedirect.addListener((details) => {
  requestStartTimes.delete(details.requestId);
}, { urls: ["http://*/*", "https://*/*"] });

chrome.webRequest.onCompleted.addListener((details) => {
  if (!["http://", "https://"].some((prefix) => details.url.startsWith(prefix))) return;
  const domain = getDomain(details.url);
  if (!domain) return;
  const startedAt = requestStartTimes.get(details.requestId);
  requestStartTimes.delete(details.requestId);
  const completedAt = details.timeStamp || Date.now();
  getSettings().then((settings) => {
    if (!settings.trackingEnabled || (settings.excludedDomains || []).includes(domain)) return;
    const contentLength = details.responseHeaders?.find((header) => header.name?.toLowerCase() === "content-length")?.value;
    const parsedBytes = Number.parseInt(contentLength || "", 10);
    const bytes = Number.isSafeInteger(parsedBytes) && parsedBytes > 0 ? parsedBytes : 0;
    storeRequestRecord({
      domain,
      url: details.url,
      startedAt: completedAt,
      bytes,
      durationMs: startedAt ? Math.max(0, completedAt - startedAt) : 0,
      resourceType: details.type || "other",
      statusCode: details.statusCode
    }).catch((error) => console.error("BrowseLedger request recording failed:", error));
  }).catch((error) => console.error("BrowseLedger request settings failed:", error));
}, { urls: ["<all_urls>"] }, ["responseHeaders"]);

chrome.webRequest.onErrorOccurred.addListener((details) => {
  requestStartTimes.delete(details.requestId);
  if (details.error !== "net::ERR_BLOCKED_BY_CLIENT" || details.tabId < 0) return;
  const domain = getDomain(details.url);
  if (!domain) return;
  getSettings().then(async (settings) => {
    if ((!settings.trackingEnabled && !settings.adBlockingEnabled) || (settings.excludedDomains || []).includes(domain)) return;
    await storeRequestRecord({
      domain,
      url: details.url,
      startedAt: details.timeStamp || Date.now(),
      bytes: 0,
      resourceType: details.type || "other",
      error: details.error,
      blockSource: "client"
    });
  }).catch((error) => console.error("BrowseLedger blocked-request recording failed:", error));
}, { urls: ["<all_urls>"] });
