// BrowseLedger MV3 service worker.
// Tracking is approximate: elapsed time is attributed to the active tab while
// the browser window is focused. It does not measure attention or idle time.
const DB_NAME = "browseledger";
const DB_VERSION = 1;
const ACTIVITY_STORE = "activity";
const REQUEST_STORE = "requests";
const SESSION_KEY = "browseledgerActiveSession";
const SETTINGS_KEY = "browseledgerSettings";
const FLUSH_INTERVAL_MINUTES = 1;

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

async function stopCurrentSession() {
  const session = await getSession();
  if (session) await recordActivity(session, Date.now());
  await setSession(null);
}

async function startSession(tabId) {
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
  await setSession({
    tabId,
    domain,
    url: tab.url,
    title: tab.title || domain,
    startedAt: Date.now()
  });
}

async function switchToTab(tabId) {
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

chrome.tabs.onActivated.addListener(({ tabId }) => {
  switchToTab(tabId).catch(() => {});
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!changeInfo.url && changeInfo.status !== "complete") return;
  getSession().then(async (session) => {
    if (session && session.tabId === tabId) await switchToTab(tabId);
    else if (tab.active && changeInfo.status === "complete") await refreshActiveTab();
  }).catch(() => {});
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const session = await getSession();
  if (session && session.tabId === tabId) {
    await stopCurrentSession();
    await refreshActiveTab();
  }
});

chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    await stopCurrentSession();
  } else {
    const tabs = await chrome.tabs.query({ active: true, windowId });
    if (tabs[0]) await switchToTab(tabs[0].id);
  }
});

chrome.alarms.create("browseledger-flush", { periodInMinutes: FLUSH_INTERVAL_MINUTES });
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== "browseledger-flush") return;
  await deleteExpiredRecords();
  const session = await getSession();
  if (!session) return;
  await recordActivity(session, Date.now());
  await setSession({ ...session, startedAt: Date.now() });
});

chrome.runtime.onStartup.addListener(() => {
  deleteExpiredRecords().catch(() => {});
  refreshActiveTab().catch(() => {});
});
chrome.runtime.onInstalled.addListener(() => {
  deleteExpiredRecords().catch(() => {});
  refreshActiveTab().catch(() => {});
});

chrome.webRequest.onCompleted.addListener((details) => {
  if (!["http://", "https://"].some((prefix) => details.url.startsWith(prefix))) return;
  const domain = getDomain(details.url);
  if (!domain) return;
  getSettings().then((settings) => {
    if (!settings.trackingEnabled || (settings.excludedDomains || []).includes(domain)) return;
    const contentLength = details.responseHeaders?.find((header) => header.name?.toLowerCase() === "content-length")?.value;
    const parsedBytes = Number.parseInt(contentLength || "", 10);
    const bytes = Number.isSafeInteger(parsedBytes) && parsedBytes > 0 ? parsedBytes : 0;
    openDatabase().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(REQUEST_STORE, "readwrite");
      tx.objectStore(REQUEST_STORE).add({
        domain,
        url: details.url,
        startedAt: details.timeStamp || Date.now(),
        bytes,
        resourceType: details.type || "other",
        statusCode: details.statusCode
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    }).finally(() => db.close())).catch(() => {});
  }).catch(() => {});
}, { urls: ["<all_urls>"] }, ["responseHeaders"]);
