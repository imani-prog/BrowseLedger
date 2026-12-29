function normalizeHostname(url) {
  if (typeof url !== "string" || !url) return null;
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    return parsed.hostname.replace(/^www\./i, "").toLowerCase() || null;
  } catch {
    return null;
  }
}

export function normalizeRequestDomain(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const trimmed = value.trim();
  if (trimmed.includes("://")) return normalizeHostname(trimmed);
  return normalizeHostname(`https://${trimmed.replace(/^\*\./, "")}`);
}

export function getRequestDomain(url) {
  return normalizeHostname(url) || "Unknown";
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
  const pageUrl = getRequestPageUrl(record);
  return normalizeHostname(pageUrl);
}

export function getRequestParty(record) {
  const requestDomain = normalizeHostname(record?.url);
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
