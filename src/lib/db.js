import { describeRequestAttribution, normalizeRequestDomain } from "./requestAttribution.js";
import { getTrackerCategory } from "./trackerDomains.js";
import {
  ACTIVITY_STORE,
  REQUEST_STORE,
  RECORD_STORES,
  openDatabase
} from "./database.js";
import { SETTINGS_KEY, normalizeSettings } from "./settings.js";

const ACTIVITY_OVERLAP_LOOKBACK_MS = 24 * 60 * 60 * 1000;

function getLocalSettings() {
  try {
    const stored = globalThis.localStorage.getItem(SETTINGS_KEY);
    return normalizeSettings(stored ? JSON.parse(stored) : undefined);
  } catch {
    return normalizeSettings();
  }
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
    firstPartyRequests: 0,
    firstPartyBytes: 0,
    thirdPartyRequests: 0,
    thirdPartyBytes: 0,
    unknownPartyRequests: 0,
    unknownPartyBytes: 0,
    daily: new Map(),
    websites: new Map(),
    pages: new Map(),
    resourceTypes: new Map()
  };
}

function createPageAccumulator(pageDomain, pageUrl = null) {
  return {
    pageDomain,
    pageUrl,
    bytes: 0,
    requests: 0,
    knownSizeRequests: 0,
    firstPartyRequests: 0,
    firstPartyBytes: 0,
    thirdPartyRequests: 0,
    thirdPartyBytes: 0,
    unknownPartyRequests: 0,
    unknownPartyBytes: 0,
    domains: new Map(),
    resourceTypes: new Map()
  };
}

function addPartyTotals(target, party, bytes) {
  if (party === "first-party") {
    target.firstPartyRequests += 1;
    target.firstPartyBytes += bytes;
  } else if (party === "third-party") {
    target.thirdPartyRequests += 1;
    target.thirdPartyBytes += bytes;
  } else {
    target.unknownPartyRequests += 1;
    target.unknownPartyBytes += bytes;
  }
}

function normalizeRequestRecord(record) {
  if (!record || record.error) return null;
  const startedAt = Number(record.startedAt);
  if (!Number.isFinite(startedAt)) return null;
  const numericBytes = Number(record.bytes);
  const bytes = Number.isFinite(numericBytes) && numericBytes > 0 ? numericBytes : 0;
  return {
    startedAt,
    bytes,
    statusCode: Number(record.statusCode) || 0,
    resourceType: record.resourceType || "other",
    attribution: describeRequestAttribution(record)
  };
}

function accumulatePageRequest(page, attribution, record, bytes, resourceType) {
  page.bytes += bytes;
  page.requests += 1;
  if (bytes > 0) page.knownSizeRequests += 1;
  addPartyTotals(page, attribution.party, bytes);
  if (!page.pageUrl && attribution.pageUrl) page.pageUrl = attribution.pageUrl;

  const domain = page.domains.get(attribution.requestDomain) || {
    domain: attribution.requestDomain,
    url: record.url,
    requests: 0,
    bytes: 0,
    knownSizeRequests: 0,
    party: attribution.party
  };
  domain.requests += 1;
  domain.bytes += bytes;
  if (bytes > 0) domain.knownSizeRequests += 1;
  if (domain.party === "unknown" && attribution.party !== "unknown") domain.party = attribution.party;
  page.domains.set(attribution.requestDomain, domain);

  const type = page.resourceTypes.get(resourceType) || { resourceType, requests: 0, bytes: 0 };
  type.requests += 1;
  type.bytes += bytes;
  page.resourceTypes.set(resourceType, type);
}

function finalizePageAccumulator(page, { domainLimit = Infinity, resourceLimit = Infinity } = {}) {
  const domains = [...page.domains.values()]
    .sort((a, b) => b.bytes - a.bytes || b.requests - a.requests || a.domain.localeCompare(b.domain));
  const resourceTypes = [...page.resourceTypes.values()]
    .sort((a, b) => b.bytes - a.bytes || b.requests - a.requests || a.resourceType.localeCompare(b.resourceType));
  return {
    pageDomain: page.pageDomain,
    pageUrl: page.pageUrl,
    requests: page.requests,
    bytes: page.bytes,
    knownSizeRequests: page.knownSizeRequests,
    firstPartyRequests: page.firstPartyRequests,
    firstPartyBytes: page.firstPartyBytes,
    thirdPartyRequests: page.thirdPartyRequests,
    thirdPartyBytes: page.thirdPartyBytes,
    unknownPartyRequests: page.unknownPartyRequests,
    unknownPartyBytes: page.unknownPartyBytes,
    domainCount: domains.length,
    domains: domains.slice(0, domainLimit),
    thirdPartyDomainCount: domains.filter((item) => item.party === "third-party").length,
    thirdPartyDomains: domains.filter((item) => item.party === "third-party").slice(0, domainLimit),
    resourceTypeCount: resourceTypes.length,
    resourceTypes: resourceTypes.slice(0, resourceLimit),
    topResourceTypes: resourceTypes.slice(0, 10)
  };
}

function accumulateRequestSummary(accumulator, record) {
  const parsed = normalizeRequestRecord(record);
  if (!parsed) return;
  const { startedAt, bytes, statusCode, resourceType, attribution } = parsed;

  accumulator.totalRequests += 1;
  accumulator.totalBytes += bytes;
  if (bytes > 0) accumulator.knownSizeRequests += 1;
  if (statusCode >= 400 && statusCode < 500) accumulator.clientErrorRequests += 1;
  if (statusCode >= 500 && statusCode < 600) accumulator.serverErrorRequests += 1;

  const dayStart = getLocalDayStart(startedAt);
  accumulator.daily.set(dayStart, (accumulator.daily.get(dayStart) || 0) + bytes);

  addPartyTotals(accumulator, attribution.party, bytes);

  const site = accumulator.websites.get(attribution.requestDomain) || {
    domain: attribution.requestDomain,
    url: record.url,
    bytes: 0,
    requests: 0,
    knownSizeRequests: 0
  };
  site.bytes += bytes;
  site.requests += 1;
  if (bytes > 0) site.knownSizeRequests += 1;
  accumulator.websites.set(attribution.requestDomain, site);

  if (attribution.pageDomain) {
    let page = accumulator.pages.get(attribution.pageDomain);
    if (!page) {
      page = createPageAccumulator(attribution.pageDomain, attribution.pageUrl);
      accumulator.pages.set(attribution.pageDomain, page);
    }
    accumulatePageRequest(page, attribution, record, bytes, resourceType);
  }

  const type = accumulator.resourceTypes.get(resourceType) || { resourceType, bytes: 0, requests: 0 };
  type.bytes += bytes;
  type.requests += 1;
  accumulator.resourceTypes.set(resourceType, type);
}

function finalizeRequestSummary(accumulator, rangeStart, rangeEnd) {
  const dailyTraffic = buildDailyTraffic(accumulator.daily, rangeStart, rangeEnd);
  const websites = [...accumulator.websites.values()]
    .sort((a, b) => b.bytes - a.bytes || b.requests - a.requests);
  const pages = [...accumulator.pages.values()]
    .sort((a, b) => b.bytes - a.bytes || b.requests - a.requests || a.pageDomain.localeCompare(b.pageDomain));
  const resourceTypes = [...accumulator.resourceTypes.values()]
    .sort((a, b) => b.bytes - a.bytes || b.requests - a.requests);
  const largestResourceType = resourceTypes.length && resourceTypes[0].bytes > 0
    ? resourceTypes[0].resourceType
    : "—";

  return {
    totalRequests: accumulator.totalRequests,
    totalBytes: accumulator.totalBytes,
    knownSizeRequests: accumulator.knownSizeRequests,
    clientErrorRequests: accumulator.clientErrorRequests,
    serverErrorRequests: accumulator.serverErrorRequests,
    firstPartyRequests: accumulator.firstPartyRequests,
    firstPartyBytes: accumulator.firstPartyBytes,
    thirdPartyRequests: accumulator.thirdPartyRequests,
    thirdPartyBytes: accumulator.thirdPartyBytes,
    unknownPartyRequests: accumulator.unknownPartyRequests,
    unknownPartyBytes: accumulator.unknownPartyBytes,
    dailyTraffic,
    resourceTypes,
    topWebsites: websites.slice(0, 10),
    websiteCount: websites.length,
    topPages: pages.slice(0, 10).map((page) => finalizePageAccumulator(page, { domainLimit: 10, resourceLimit: 8 })),
    pageCount: pages.length,
    pageDomains: pages.map((page) => page.pageDomain).sort((a, b) => a.localeCompare(b)),
    largestResourceType
  };
}

export function buildRequestSummary(records, rangeStart, rangeEnd) {
  const accumulator = createRequestSummaryAccumulator();
  for (const record of records || []) accumulateRequestSummary(accumulator, record);
  return finalizeRequestSummary(accumulator, rangeStart, rangeEnd);
}

export function buildPageRequestBreakdown(records, pageDomain) {
  const normalizedPageDomain = normalizeRequestDomain(pageDomain);
  const page = createPageAccumulator(normalizedPageDomain, null);
  if (!normalizedPageDomain) return finalizePageAccumulator(page);
  for (const record of records || []) {
    const parsed = normalizeRequestRecord(record);
    if (!parsed || parsed.attribution.pageDomain !== normalizedPageDomain) continue;
    if (!page.pageUrl && parsed.attribution.pageUrl) page.pageUrl = parsed.attribution.pageUrl;
    accumulatePageRequest(page, parsed.attribution, record, parsed.bytes, parsed.resourceType);
  }
  return finalizePageAccumulator(page);
}

export async function getPageRequestBreakdown({ rangeStart, rangeEnd, pageDomain } = {}) {
  const normalizedPageDomain = normalizeRequestDomain(pageDomain);
  const page = createPageAccumulator(normalizedPageDomain, null);
  if (!normalizedPageDomain || !isValidRange(rangeStart, rangeEnd)) return finalizePageAccumulator(page);
  const keyRange = IDBKeyRange.bound(rangeStart, rangeEnd, false, true);
  await scanIndex(REQUEST_STORE, "startedAt", keyRange, "next", (record) => {
    const parsed = normalizeRequestRecord(record);
    if (!parsed || parsed.attribution.pageDomain !== normalizedPageDomain) return;
    if (!page.pageUrl && parsed.attribution.pageUrl) page.pageUrl = parsed.attribution.pageUrl;
    accumulatePageRequest(page, parsed.attribution, record, parsed.bytes, parsed.resourceType);
  });
  return finalizePageAccumulator(page);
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

function createTrackerAccumulator() {
  return {
    totalRequests: 0,
    thirdPartyRequests: 0,
    thirdPartyBytes: 0,
    sites: new Map(),
    pages: new Map()
  };
}

function accumulateTrackerRequest(accumulator, record) {
  const parsed = normalizeRequestRecord(record);
  if (!parsed) return;
  const { bytes, attribution } = parsed;
  accumulator.totalRequests += 1;
  if (attribution.party !== "third-party") return;
  accumulator.thirdPartyRequests += 1;
  accumulator.thirdPartyBytes += bytes;

  let site = accumulator.sites.get(attribution.requestDomain);
  if (!site) {
    site = {
      domain: attribution.requestDomain,
      url: record.url || null,
      category: getTrackerCategory(attribution.requestDomain),
      requests: 0,
      bytes: 0,
      pageDomains: new Set()
    };
    accumulator.sites.set(site.domain, site);
  }
  site.requests += 1;
  site.bytes += bytes;
  if (!site.url && record.url) site.url = record.url;
  if (attribution.pageDomain) site.pageDomains.add(attribution.pageDomain);

  if (!attribution.pageDomain) return;
  let page = accumulator.pages.get(attribution.pageDomain);
  if (!page) {
    page = {
      pageDomain: attribution.pageDomain,
      pageUrl: attribution.pageUrl,
      thirdPartyRequests: 0,
      thirdPartyBytes: 0,
      domains: new Set()
    };
    accumulator.pages.set(page.pageDomain, page);
  }
  if (!page.pageUrl && attribution.pageUrl) page.pageUrl = attribution.pageUrl;
  page.thirdPartyRequests += 1;
  page.thirdPartyBytes += bytes;
  page.domains.add(attribution.requestDomain);
}

function finalizeTrackerSummary(accumulator) {
  const thirdPartySites = [...accumulator.sites.values()]
    .map(({ pageDomains, ...site }) => ({ ...site, pageSiteCount: pageDomains.size }))
    .sort((a, b) => b.requests - a.requests || b.bytes - a.bytes || a.domain.localeCompare(b.domain));
  const recognizedSites = thirdPartySites.filter((site) => site.category);
  const pages = [...accumulator.pages.values()]
    .map(({ domains, ...page }) => ({ ...page, thirdPartyDomainCount: domains.size }))
    .sort((a, b) => b.thirdPartyRequests - a.thirdPartyRequests
      || b.thirdPartyBytes - a.thirdPartyBytes
      || a.pageDomain.localeCompare(b.pageDomain));
  return {
    totalRequests: accumulator.totalRequests,
    thirdPartyRequests: accumulator.thirdPartyRequests,
    thirdPartyBytes: accumulator.thirdPartyBytes,
    thirdPartyDomainCount: thirdPartySites.length,
    recognizedDomainCount: recognizedSites.length,
    recognizedRequestCount: recognizedSites.reduce((sum, site) => sum + site.requests, 0),
    pageSiteCount: pages.length,
    thirdPartySites,
    recognizedSites,
    pages
  };
}

/**
 * Summarise observed third-party requests for the Third-party requests page: request
 * sites (with a bundled ad/analytics/social category when recognized) and the
 * page sites that loaded them. Pure so it can be tested without IndexedDB.
 */
export function buildTrackerSummary(records) {
  const accumulator = createTrackerAccumulator();
  for (const record of records || []) accumulateTrackerRequest(accumulator, record);
  return finalizeTrackerSummary(accumulator);
}

export async function getTrackerSummary({ rangeStart, rangeEnd } = {}) {
  const accumulator = createTrackerAccumulator();
  if (!isValidRange(rangeStart, rangeEnd)) return finalizeTrackerSummary(accumulator);
  const keyRange = IDBKeyRange.bound(rangeStart, rangeEnd, false, true);
  await scanIndex(REQUEST_STORE, "startedAt", keyRange, "next", (record) => {
    accumulateTrackerRequest(accumulator, record);
  });
  return finalizeTrackerSummary(accumulator);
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

function createRequestFilter({
  query = "",
  party = "all",
  pageDomain = "",
  requestDomain = "",
  tabId = null
} = {}) {
  const normalizedQuery = String(query || "").trim().toLowerCase();
  const normalizedParty = ["first-party", "third-party", "unknown"].includes(party) ? party : "all";
  const normalizedPageDomain = normalizeRequestDomain(pageDomain);
  const normalizedRequestDomain = normalizeRequestDomain(requestDomain);
  const parsedTabId = tabId === null || tabId === undefined || tabId === "" ? NaN : Number(tabId);
  const normalizedTabId = Number.isInteger(parsedTabId) && parsedTabId >= 0 ? parsedTabId : null;

  return (record) => {
    if (!record || record.error) return false;
    const attribution = describeRequestAttribution(record);
    if (normalizedTabId !== null && Number(record.tabId) !== normalizedTabId) return false;
    if (normalizedRequestDomain && attribution.requestDomain !== normalizedRequestDomain) return false;
    if (normalizedPageDomain && attribution.pageDomain !== normalizedPageDomain) return false;
    if (normalizedParty !== "all" && attribution.party !== normalizedParty) return false;
    if (normalizedQuery) {
      const haystack = [
        record.url, record.resourceType, record.statusCode, record.tabId, record.frameId,
        record.initiator, record.documentUrl, record.tabUrl,
        attribution.requestDomain, attribution.pageDomain, attribution.pageUrl, attribution.party
      ].join(" ").toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  };
}

export async function getRequestsPage({
  rangeStart,
  rangeEnd,
  query = "",
  sort = "recent",
  page = 1,
  pageSize = 10,
  party = "all",
  pageDomain = "",
  requestDomain = "",
  tabId = null
} = {}) {
  const normalizedPageSize = Math.min(100, Math.max(1, Math.floor(Number(pageSize)) || 10));
  const requestedPage = Math.max(1, Math.floor(Number(page)) || 1);
  if (!isValidRange(rangeStart, rangeEnd)) {
    return { records: [], totalCount: 0, page: 1, pageSize: normalizedPageSize, pageCount: 1 };
  }

  const matchesFilters = createRequestFilter({ query, party, pageDomain, requestDomain, tabId });
  const compare = getRequestComparator(sort);
  const offset = (requestedPage - 1) * normalizedPageSize;
  const limit = offset + normalizedPageSize;
  const topRecords = [];
  let totalCount = 0;

  const considerRecord = (record) => {
    if (!matchesFilters(record)) return;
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

/** All matching request records for a range, sorted with the shared request comparator. */
export async function getRequestRecordsFiltered({
  rangeStart,
  rangeEnd,
  query = "",
  sort = "recent",
  party = "all",
  pageDomain = ""
} = {}) {
  if (!isValidRange(rangeStart, rangeEnd)) return [];
  const matchesFilters = createRequestFilter({ query, party, pageDomain });
  const compare = getRequestComparator(sort);
  const records = [];
  const keyRange = IDBKeyRange.bound(rangeStart, rangeEnd, false, true);
  await scanIndex(REQUEST_STORE, "startedAt", keyRange, "next", (record) => {
    if (matchesFilters(record)) records.push(record);
  });
  return records.sort(compare);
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
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(RECORD_STORES, "readwrite");
      tx.objectStore(ACTIVITY_STORE).clear();
      tx.objectStore(REQUEST_STORE).clear();
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error("Could not clear local records."));
      tx.onabort = () => reject(tx.error || new Error("Clearing local records was aborted."));
    });
  } finally {
    db.close();
  }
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
      resolve(normalizeSettings(result[SETTINGS_KEY]));
    });
  });
}

export function saveSettings(settings) {
  const normalized = normalizeSettings(settings);
  if (!hasChromeStorage()) {
    try {
      globalThis.localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalized));
    } catch (error) {
      return Promise.reject(new Error(error?.message || "Could not save settings."));
    }
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ [SETTINGS_KEY]: normalized }, () => {
      const error = chrome.runtime?.lastError;
      if (error) reject(new Error(error.message));
      else resolve();
    });
  });
}

let settingsUpdateQueue = Promise.resolve();
const SETTINGS_UPDATE_LOCK = "browseledger-settings-update";

async function applySettingsUpdate(update) {
  const current = await getSettings();
  const next = typeof update === "function" ? update(current) : { ...current, ...update };
  const normalized = normalizeSettings(next);
  await saveSettings(normalized);
  return normalized;
}

function withSettingsLock(operation) {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request(SETTINGS_UPDATE_LOCK, operation);
  }
  return operation();
}

export function updateSettings(update) {
  const operation = settingsUpdateQueue.then(() => withSettingsLock(() => applySettingsUpdate(update)));
  settingsUpdateQueue = operation.catch(() => {});
  return operation;
}
