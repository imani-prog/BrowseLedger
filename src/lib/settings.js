export const SETTINGS_KEY = "browseledgerSettings";

export const DEFAULT_SETTINGS = Object.freeze({
  trackingEnabled: true,
  excludedDomains: Object.freeze([]),
  retentionDays: 365,
  theme: "light"
});

function normalizeExcludedDomains(excludedDomains) {
  if (!Array.isArray(excludedDomains)) return [];
  return excludedDomains
    .filter((domain) => typeof domain === "string")
    .map((domain) => domain.trim())
    .filter(Boolean);
}

export function normalizeSettings(settings) {
  const rawRetentionDays = settings?.retentionDays;
  const retentionDays = rawRetentionDays === null || rawRetentionDays === ""
    ? NaN
    : Number(rawRetentionDays);
  return {
    trackingEnabled: typeof settings?.trackingEnabled === "boolean"
      ? settings.trackingEnabled
      : DEFAULT_SETTINGS.trackingEnabled,
    excludedDomains: normalizeExcludedDomains(settings?.excludedDomains),
    retentionDays: Number.isFinite(retentionDays) && retentionDays >= 0
      ? retentionDays
      : DEFAULT_SETTINGS.retentionDays,
    theme: settings?.theme === "dark" ? "dark" : DEFAULT_SETTINGS.theme
  };
}
