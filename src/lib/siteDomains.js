import { getDomain as getRegistrableDomain } from "tldts";

const IPV4_PATTERN = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const IPV6_PATTERN = /^\[[0-9a-f:.]+\]$/i;

export const SITE_GROUPING_LABEL = "site";
export const SITE_GROUPING_NOTE = "Sites group subdomains together: mail.google.com and docs.google.com count as one site, google.com.";

export function getUrlHostname(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const candidate = trimmed.includes("://") ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    return parsed.hostname.replace(/\.+$/, "").toLowerCase() || null;
  } catch {
    return null;
  }
}

export function getSiteDomain(value) {
  const hostname = getUrlHostname(value);
  if (!hostname) return null;
  if (
    hostname === "localhost"
    || hostname.endsWith(".localhost")
    || IPV4_PATTERN.test(hostname)
    || IPV6_PATTERN.test(hostname)
  ) {
    return hostname;
  }
  try {
    return getRegistrableDomain(hostname, { allowPrivateDomains: true }) || hostname;
  } catch {
    return hostname;
  }
}

export function getSiteDomainOrDefault(value, fallback = "Unknown site") {
  return getSiteDomain(value) || fallback;
}

export function getActivitySiteDomain(record) {
  return getSiteDomain(record?.url) || getSiteDomain(record?.domain) || "Unknown site";
}
