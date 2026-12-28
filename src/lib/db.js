const DB_NAME = "browseledger";
const DB_VERSION = 1;
const SETTINGS_KEY = "browseledgerSettings";
const DEFAULT_SETTINGS = {
  trackingEnabled: true,
  excludedDomains: [],
  retentionDays: 365,
  theme: "light"
};

function getLocalSettings() {
  const stored = globalThis.localStorage.getItem(SETTINGS_KEY);
  return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : DEFAULT_SETTINGS;
}

function hasChromeStorage() {
  return typeof chrome !== "undefined" && Boolean(chrome.storage?.local);
}

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("activity")) {
        const store = db.createObjectStore("activity", { keyPath: "id", autoIncrement: true });
        store.createIndex("startedAt", "startedAt");
        store.createIndex("domain", "domain");
      }
      if (!db.objectStoreNames.contains("requests")) {
        const store = db.createObjectStore("requests", { keyPath: "id", autoIncrement: true });
        store.createIndex("startedAt", "startedAt");
        store.createIndex("domain", "domain");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllRecords(storeName) {
  const db = await openDatabase();
  const records = await new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return records;
}

export async function clearAllRecords() {
  if (hasChromeStorage()) {
    if (!chrome.runtime?.sendMessage) {
      throw new Error("The background service worker is unavailable; local data was not cleared.");
    }
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type: "browseledger.clearLocalData" }, (response) => {
        const error = chrome.runtime.lastError;
        if (error) {
          const message = error.message.includes("Receiving end does not exist")
            ? "The BrowseLedger background worker is not responding. Reload the extension from chrome://extensions, reopen the dashboard, and try again."
            : error.message;
          reject(new Error(message));
        } else if (!response?.success) {
          reject(new Error(response?.error || "The background service worker could not clear local data."));
        } else {
          resolve();
        }
      });
    });
  }

  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(["activity", "requests"], "readwrite");
    tx.objectStore("activity").clear();
    tx.objectStore("requests").clear();
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function deleteExpiredRecords() {
  const settings = await getSettings();
  if (!settings.retentionDays) return;
  const cutoff = Date.now() - settings.retentionDays * 86400000;
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(["activity", "requests"], "readwrite");
    for (const storeName of ["activity", "requests"]) {
      const store = tx.objectStore(storeName);
      const index = store.index("startedAt");
      const range = IDBKeyRange.upperBound(cutoff, true);
      const cursorRequest = index.openCursor(range);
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

export function getSettings() {
  if (!hasChromeStorage()) return Promise.resolve(getLocalSettings());
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(SETTINGS_KEY, (result) => {
      const error = chrome.runtime?.lastError;
      if (error) {
        reject(new Error(error.message));
        return;
      }
      resolve(result[SETTINGS_KEY] ? { ...DEFAULT_SETTINGS, ...result[SETTINGS_KEY] } : DEFAULT_SETTINGS);
    });
  });
}

export function saveSettings(settings) {
  if (!hasChromeStorage()) {
    globalThis.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ [SETTINGS_KEY]: settings }, () => {
      const error = chrome.runtime?.lastError;
      if (error) reject(new Error(error.message));
      else resolve();
    });
  });
}
