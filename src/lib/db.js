const DB_NAME = "browseledger";
const DB_VERSION = 1;
const SETTINGS_KEY = "browseledgerSettings";
const ACTIVITY_STORE = "activity";
const REQUEST_STORE = "requests";
const ACTIVITY_OVERLAP_LOOKBACK_MS = 24 * 60 * 60 * 1000;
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

function isValidRange(rangeStart, rangeEnd) {
  return Number.isFinite(rangeStart) && Number.isFinite(rangeEnd) && rangeEnd > rangeStart;
}

function getActivityEndedAt(record) {
  const startedAt = Number(record?.startedAt);
  if (!Number.isFinite(startedAt)) return NaN;
  const rawEndedAt = record?.endedAt;
  if (rawEndedAt !== undefined && rawEndedAt !== null && Number.isFinite(Number(rawEndedAt))) {
    return Number(rawEndedAt);
  }
  const durationSeconds = Number(record?.durationSeconds);
  return Number.isFinite(durationSeconds) && durationSeconds >= 0
    ? startedAt + durationSeconds * 1000
    : startedAt;
}

function getLocalDayStart(timestamp) {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function buildDailyTraffic(dailyTotals, rangeStart, rangeEnd) {
  const daily = new Map(dailyTotals);
  if (isValidRange(rangeStart, rangeEnd)) {
    const firstDay = getLocalDayStart(rangeStart);
    const lastDay = getLocalDayStart(rangeEnd - 1);
    let cursor = firstDay;
    while (cursor <= lastDay) {
      if (!daily.has(cursor)) daily.set(cursor, 0);
      const date = new Date(cursor);
      const nextDay = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
      if (!Number.isFinite(nextDay) || nextDay <= cursor) break;
      cursor = nextDay;
    }
  }
  return [...daily.entries()]
    .sort(([a], [b]) => a - b)
    .map(([dayStart, bytes]) => ({
      date: new Date(dayStart).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      bytes
    }));
}

function getRequestDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Unknown";
  }
}

export function openDatabase() {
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

async function scanIndex(storeName, indexName, keyRange, direction, onRecord) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const index = tx.objectStore(storeName).index(indexName);
      const request = index.openCursor(keyRange, direction);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        try {
          onRecord(cursor.value);
        } catch (error) {
          reject(error);
          return;
        }
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function getActivityRecordsInRange(
  rangeStart,
  rangeEnd,
  { overlapLookbackMs = ACTIVITY_OVERLAP_LOOKBACK_MS } = {}
) {
  if (!isValidRange(rangeStart, rangeEnd)) return [];
  const lookback = Number.isFinite(overlapLookbackMs) && overlapLookbackMs >= 0
    ? overlapLookbackMs
    : ACTIVITY_OVERLAP_LOOKBACK_MS;
  const records = [];
  const keyRange = IDBKeyRange.bound(rangeStart - lookback, rangeEnd, false, true);
  await scanIndex(ACTIVITY_STORE, "startedAt", keyRange, "next", (record) => {
    const startedAt = Number(record?.startedAt);
    if (!Number.isFinite(startedAt) || startedAt >= rangeEnd) return;
    const endedAt = getActivityEndedAt(record);
    if (Number.isFinite(endedAt) && endedAt > rangeStart) records.push(record);
  });
  return records;
}

function createRequestSummaryAccumulator() {
  return {
    totalRequests: 0,
    totalBytes: 0,
    knownSizeRequests: 0,
    clientErrorRequests: 0,
    serverErrorRequests: 0,
    daily: new Map(),
    websites: new Map(),
    resourceTypes: new Map()
  };
}

function accumulateRequestSummary(accumulator, record) {
  if (!record || record.error) return;
  const startedAt = Number(record.startedAt);
  if (!Number.isFinite(startedAt)) return;
  const numericBytes = Number(record.bytes);
  const bytes = Number.isFinite(numericBytes) && numericBytes > 0 ? numericBytes : 0;
  const statusCode = Number(record.statusCode) || 0;
  const resourceType = record.resourceType || "other";

  accumulator.totalRequests += 1;
  accumulator.totalBytes += bytes;
  if (bytes > 0) accumulator.knownSizeRequests += 1;
  if (statusCode >= 400 && statusCode < 500) accumulator.clientErrorRequests += 1;
  if (statusCode >= 500 && statusCode < 600) accumulator.serverErrorRequests += 1;

  const dayStart = getLocalDayStart(startedAt);
  accumulator.daily.set(dayStart, (accumulator.daily.get(dayStart) || 0) + bytes);

  const domain = getRequestDomain(record.url);
  const site = accumulator.websites.get(domain) || {
    domain,
    url: record.url,
    bytes: 0,
    requests: 0,
    knownSizeRequests: 0
  };
  site.bytes += bytes;
  site.requests += 1;
  if (bytes > 0) site.knownSizeRequests += 1;
  accumulator.websites.set(domain, site);

  const type = accumulator.resourceTypes.get(resourceType) || { resourceType, bytes: 0, requests: 0 };
  type.bytes += bytes;
  type.requests += 1;
  accumulator.resourceTypes.set(resourceType, type);
}

function finalizeRequestSummary(accumulator, rangeStart, rangeEnd) {
  const dailyTraffic = buildDailyTraffic(accumulator.daily, rangeStart, rangeEnd);
  const websites = [...accumulator.websites.values()]
    .sort((a, b) => b.bytes - a.bytes || b.requests - a.requests);
  const resourceTypes = [...accumulator.resourceTypes.values()]
    .sort((a, b) => b.bytes - a.bytes || b.requests - a.requests);
  const largestResourceType = resourceTypes.length
    ? resourceTypes.reduce((best, item) => item.requests > best.requests ? item : best, resourceTypes[0]).resourceType
    : "—";

  return {
    totalRequests: accumulator.totalRequests,
    totalBytes: accumulator.totalBytes,
    knownSizeRequests: accumulator.knownSizeRequests,
    clientErrorRequests: accumulator.clientErrorRequests,
    serverErrorRequests: accumulator.serverErrorRequests,
    dailyTraffic,
    resourceTypes,
    topWebsites: websites.slice(0, 10),
    websiteCount: websites.length,
    largestResourceType
  };
}

export async function getRequestsSummary(rangeStart, rangeEnd) {
  const accumulator = createRequestSummaryAccumulator();
  if (!isValidRange(rangeStart, rangeEnd)) return finalizeRequestSummary(accumulator);
  const keyRange = IDBKeyRange.bound(rangeStart, rangeEnd, false, true);
  await scanIndex(REQUEST_STORE, "startedAt", keyRange, "next", (record) => {
    accumulateRequestSummary(accumulator, record);
  });
  return finalizeRequestSummary(accumulator, rangeStart, rangeEnd);
}

function getRequestComparator(sort) {
  if (sort === "largest") {
    return (a, b) => (Number(b.bytes) || 0) - (Number(a.bytes) || 0)
      || (Number(b.startedAt) || 0) - (Number(a.startedAt) || 0)
      || (Number(b.id) || 0) - (Number(a.id) || 0);
  }
  if (sort === "errors") {
    return (a, b) => Number((Number(b.statusCode) || 0) >= 400) - Number((Number(a.statusCode) || 0) >= 400)
      || (Number(b.startedAt) || 0) - (Number(a.startedAt) || 0)
      || (Number(b.id) || 0) - (Number(a.id) || 0);
  }
  return (a, b) => (Number(b.startedAt) || 0) - (Number(a.startedAt) || 0)
    || (Number(b.id) || 0) - (Number(a.id) || 0);
}

export async function getRequestsPage({
  rangeStart,
  rangeEnd,
  query = "",
  sort = "recent",
  page = 1,
  pageSize = 10
} = {}) {
  const normalizedPageSize = Math.min(100, Math.max(1, Math.floor(Number(pageSize)) || 10));
  const requestedPage = Math.max(1, Math.floor(Number(page)) || 1);
  if (!isValidRange(rangeStart, rangeEnd)) {
    return { records: [], totalCount: 0, page: 1, pageSize: normalizedPageSize, pageCount: 1 };
  }

  const normalizedQuery = String(query || "").trim().toLowerCase();
  const compare = getRequestComparator(sort);
  const offset = (requestedPage - 1) * normalizedPageSize;
  const limit = offset + normalizedPageSize;
  const topRecords = [];
  let totalCount = 0;

  const considerRecord = (record) => {
    if (!record || record.error) return;
    if (normalizedQuery) {
      const haystack = `${record.url || ""} ${record.resourceType || ""} ${record.statusCode || ""}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return;
    }
    totalCount += 1;
    if (topRecords.length === limit && compare(record, topRecords[topRecords.length - 1]) >= 0) return;
    let low = 0;
    let high = topRecords.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (compare(record, topRecords[mid]) < 0) high = mid;
      else low = mid + 1;
    }
    if (low < limit) {
      topRecords.splice(low, 0, record);
      if (topRecords.length > limit) topRecords.pop();
    }
  };

  const keyRange = IDBKeyRange.bound(rangeStart, rangeEnd, false, true);
  await scanIndex(REQUEST_STORE, "startedAt", keyRange, "next", considerRecord);

  const pageCount = Math.max(1, Math.ceil(totalCount / normalizedPageSize));
  const currentPage = Math.min(requestedPage, pageCount);
  const currentOffset = (currentPage - 1) * normalizedPageSize;
  return {
    records: topRecords.slice(currentOffset, currentOffset + normalizedPageSize),
    totalCount,
    page: currentPage,
    pageSize: normalizedPageSize,
    pageCount
  };
}

export async function getRequestRecordsInRange(rangeStart, rangeEnd) {
  if (!isValidRange(rangeStart, rangeEnd)) return [];
  const records = [];
  const keyRange = IDBKeyRange.bound(rangeStart, rangeEnd, false, true);
  await scanIndex(REQUEST_STORE, "startedAt", keyRange, "next", (record) => {
    if (record && !record.error) records.push(record);
  });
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
    const tx = db.transaction([ACTIVITY_STORE, REQUEST_STORE], "readwrite");
    tx.objectStore(ACTIVITY_STORE).clear();
    tx.objectStore(REQUEST_STORE).clear();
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
    const tx = db.transaction([ACTIVITY_STORE, REQUEST_STORE], "readwrite");
    for (const storeName of [ACTIVITY_STORE, REQUEST_STORE]) {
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
