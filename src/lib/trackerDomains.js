/**
 * A small, bundled list of well-known advertising, analytics and social
 * domains used to label observed third-party requests on the Third-party requests
 * page. Matching a domain is a heuristic: it identifies common ad/analytics
 * endpoints by registrable site name, not confirmed ads or tracking behavior.
 *
 * Kept deliberately short and hand-curated (no third-party blocklist is
 * bundled or fetched). All entries are registrable sites (eTLD+1).
 */
export const TRACKER_CATEGORIES = Object.freeze(["Advertising", "Analytics", "Social"]);

export const KNOWN_TRACKER_DOMAINS = Object.freeze([
  // Advertising and ad exchange / SSP networks
  { domain: "doubleclick.net", category: "Advertising" },
  { domain: "googlesyndication.com", category: "Advertising" },
  { domain: "googleadservices.com", category: "Advertising" },
  { domain: "googletagservices.com", category: "Advertising" },
  { domain: "amazon-adsystem.com", category: "Advertising" },
  { domain: "adnxs.com", category: "Advertising" },
  { domain: "adsrvr.org", category: "Advertising" },
  { domain: "pubmatic.com", category: "Advertising" },
  { domain: "rubiconproject.com", category: "Advertising" },
  { domain: "openx.net", category: "Advertising" },
  { domain: "casalemedia.com", category: "Advertising" },
  { domain: "criteo.com", category: "Advertising" },
  { domain: "criteo.net", category: "Advertising" },
  { domain: "taboola.com", category: "Advertising" },
  { domain: "outbrain.com", category: "Advertising" },
  { domain: "adroll.com", category: "Advertising" },
  { domain: "moatads.com", category: "Advertising" },
  { domain: "serving-sys.com", category: "Advertising" },
  { domain: "flashtalking.com", category: "Advertising" },
  { domain: "teads.tv", category: "Advertising" },
  { domain: "smartadserver.com", category: "Advertising" },
  { domain: "bidswitch.net", category: "Advertising" },
  { domain: "facebook.net", category: "Advertising" },
  { domain: "licdn.com", category: "Advertising" },

  // Analytics, measurement and tag management
  { domain: "google-analytics.com", category: "Analytics" },
  { domain: "googletagmanager.com", category: "Analytics" },
  { domain: "hotjar.com", category: "Analytics" },
  { domain: "mixpanel.com", category: "Analytics" },
  { domain: "segment.io", category: "Analytics" },
  { domain: "segment.com", category: "Analytics" },
  { domain: "amplitude.com", category: "Analytics" },
  { domain: "fullstory.com", category: "Analytics" },
  { domain: "crazyegg.com", category: "Analytics" },
  { domain: "mouseflow.com", category: "Analytics" },
  { domain: "clarity.ms", category: "Analytics" },
  { domain: "quantserve.com", category: "Analytics" },
  { domain: "scorecardresearch.com", category: "Analytics" },
  { domain: "heap.io", category: "Analytics" },
  { domain: "kissmetrics.com", category: "Analytics" },
  { domain: "chartbeat.com", category: "Analytics" },
  { domain: "parsely.com", category: "Analytics" },
  { domain: "hubspot.com", category: "Analytics" },
  { domain: "hs-scripts.com", category: "Analytics" },
  { domain: "nr-data.net", category: "Analytics" },
  { domain: "statcounter.com", category: "Analytics" },

  // Social embeds, widgets and share buttons
  { domain: "facebook.com", category: "Social" },
  { domain: "twitter.com", category: "Social" },
  { domain: "linkedin.com", category: "Social" },
  { domain: "tiktok.com", category: "Social" },
  { domain: "pinterest.com", category: "Social" },
  { domain: "instagram.com", category: "Social" },
  { domain: "sharethis.com", category: "Social" },
  { domain: "addthis.com", category: "Social" }
]);

const TRACKER_CATEGORY_BY_DOMAIN = new Map(
  KNOWN_TRACKER_DOMAINS.map(({ domain, category }) => [domain, category])
);

/**
 * Return the bundled category for a registrable site (or hostname), matching
 * exact entries and their subdomains. Returns null when the site is not on
 * the bundled list.
 */
export function getTrackerCategory(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase().replace(/\.+$/, "");
  if (!normalized) return null;
  const labels = normalized.split(".");
  for (let index = 0; index < labels.length; index += 1) {
    const candidate = labels.slice(index).join(".");
    const category = TRACKER_CATEGORY_BY_DOMAIN.get(candidate);
    if (category) return category;
  }
  return null;
}
