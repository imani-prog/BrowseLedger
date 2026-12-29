export const SESSION_GAP_TOLERANCE_MS = 30_000;

export function hasAbnormalSessionGap(session, currentTime, expectedIntervalMs) {
  const lastFlushAt = session?.lastFlushAt ?? session?.startedAt;
  if (
    !Number.isFinite(lastFlushAt)
    || !Number.isFinite(currentTime)
    || !Number.isFinite(expectedIntervalMs)
    || expectedIntervalMs <= 0
  ) return true;
  return currentTime - lastFlushAt > expectedIntervalMs * 2 + SESSION_GAP_TOLERANCE_MS;
}
