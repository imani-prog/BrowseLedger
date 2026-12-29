import { getSiteDomain } from "./siteDomains.js";

export function normalizeRequestDomain(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const trimmed = value.trim();
  const candidate = trimmed.includes("://") ? trimmed : trimmed.replace(/^\*\./, "");
  return getSiteDomain(candidate);
}

export function getRequestDomain(url) {
  return getSiteDomain(url) || "Unknown site";
}

export function getRequestPageUrl(record) {
  if (record?.resourceType === "main_frame" && typeof record?.url === "string" && record.url) return record.url;
  if (typeof record?.documentUrl === "string" && record.documentUrl) return record.documentUrl;
  if (typeof record?.pageUrl === "string" && record.pageUrl) return record.pageUrl;
  if (typeof record?.tabUrl === "string" && record.tabUrl) return record.tabUrl;
  if (typeof record?.initiator === "string" && record.initiator && record.initiator !== "null") return record.initiator;
  return null;
}

export function getRequestPageDomain(record) {
  return getSiteDomain(getRequestPageUrl(record));
}

export function getRequestParty(record) {
  const requestDomain = getSiteDomain(record?.url);
  const pageDomain = getRequestPageDomain(record);
  if (!requestDomain || !pageDomain) return "unknown";
  return requestDomain === pageDomain ? "first-party" : "third-party";
}

export function describeRequestAttribution(record) {
  const requestDomain = getRequestDomain(record?.url);
  const pageDomain = getRequestPageDomain(record);
  return {
    requestDomain,
    pageDomain,
    pageUrl: getRequestPageUrl(record),
    party: getRequestParty(record)
  };
}

export function matchesRequestFilters(record, { party = "all", pageDomain = null, requestDomain = null, tabId = null } = {}) {
  if (!record || record.error) return false;
  if (tabId !== null && tabId !== undefined && Number(record.tabId) !== tabId) return false;
  if (requestDomain && getRequestDomain(record.url) !== requestDomain) return false;
  const recordPageDomain = getRequestPageDomain(record);
  if (pageDomain && recordPageDomain !== pageDomain) return false;
  if (party && party !== "all" && getRequestParty(record) !== party) return false;
  return true;
}
