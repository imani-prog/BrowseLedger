export function shouldTrackDomain(settings, domain) {
  if (!settings?.trackingEnabled || !domain) return false;
  return !(settings.excludedDomains || []).includes(domain);
}
