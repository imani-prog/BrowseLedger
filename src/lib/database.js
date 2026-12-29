export const DB_NAME = "browseledger";
export const DB_VERSION = 1;
export const ACTIVITY_STORE = "activity";
export const REQUEST_STORE = "requests";
export const RECORD_STORES = Object.freeze([ACTIVITY_STORE, REQUEST_STORE]);

export function ensureDatabaseSchema(db) {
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
}

export function openDatabase({ onVersionChange } = {}) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    let blockedError = null;

    request.onupgradeneeded = () => ensureDatabaseSchema(request.result);

    request.onblocked = () => {
      blockedError = new Error(
        "BrowseLedger database is blocked by another open view. Close other BrowseLedger tabs or windows and try again."
      );
      reject(blockedError);
    };

    request.onsuccess = () => {
      const db = request.result;
      if (blockedError) {
        db.close();
        return;
      }
      db.onversionchange = () => {
        db.close();
        if (typeof onVersionChange === "function") onVersionChange();
      };
      resolve(db);
    };

    request.onerror = () => reject(request.error || new Error("Could not open BrowseLedger database."));
  });
}

export async function deleteRecordsBefore(cutoff) {
  if (!Number.isFinite(cutoff)) throw new Error("A valid retention cutoff is required.");
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(RECORD_STORES, "readwrite");
      for (const storeName of RECORD_STORES) {
        const store = tx.objectStore(storeName);
        const cursorRequest = store.index("startedAt").openCursor(IDBKeyRange.upperBound(cutoff, true));
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (cursor) {
            cursor.delete();
            cursor.continue();
          }
        };
        cursorRequest.onerror = () => reject(cursorRequest.error);
      }
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error("Could not delete expired records."));
      tx.onabort = () => reject(tx.error || new Error("Deleting expired records was aborted."));
    });
  } finally {
    db.close();
  }
}
