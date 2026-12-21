const DB_NAME = "browseledger";
const DB_VERSION = 1;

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
  return new Promise((resolve) => {
    chrome.storage.local.get("browseledgerSettings", (result) => {
      resolve(result.browseledgerSettings || {
        trackingEnabled: true,
        excludedDomains: [],
        retentionDays: 365
      });
    });
  });
}

export function saveSettings(settings) {
  return chrome.storage.local.set({ browseledgerSettings: settings });
}
