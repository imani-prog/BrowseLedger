export const RETENTION_ALARM_NAME = "browseledger-retention";
export const RETENTION_ALARM_INTERVAL_MINUTES = 24 * 60;
// Allow a small buffer for alarm timing jitter while still running roughly daily.
export const RETENTION_THROTTLE_MS = 23 * 60 * 60 * 1000;

export function isRetentionCleanupDue(lastCleanupAt, now = Date.now()) {
  if (!Number.isFinite(lastCleanupAt) || lastCleanupAt <= 0) return true;
  if (!Number.isFinite(now)) return false;
  return now < lastCleanupAt || now - lastCleanupAt >= RETENTION_THROTTLE_MS;
}

export function getRetentionCutoff(now, retentionDays) {
  const days = Number(retentionDays);
  if (!Number.isFinite(now) || !Number.isFinite(days) || days <= 0) return null;
  return now - days * 86400000;
}
