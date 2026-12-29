import { getSiteDomain } from "../lib/siteDomains.js";

function normalizeListedSite(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const trimmed = value.trim();
  return getSiteDomain(trimmed) || trimmed.replace(/^\.+|\.+$/g, "").toLowerCase() || null;
}

export function shouldTrackDomain(settings, domain) {
  if (!settings?.trackingEnabled || !domain) return false;
  const site = normalizeListedSite(domain);
  if (!site) return false;
  return !(settings.excludedDomains || []).some((excludedDomain) => normalizeListedSite(excludedDomain) === site);
}
