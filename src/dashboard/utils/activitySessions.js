import { getActivitySiteDomain } from "../../lib/siteDomains.js";

export const ACTIVITY_SESSION_GAP_MS = 30_000;

function getActivitySpan(record) {
  const rawStart = record?.clippedStartedAt ?? record?.startedAt;
  const startedAt = Number(rawStart);
  if (!Number.isFinite(startedAt)) return null;
  const rawEndedAt = record?.clippedEndedAt ?? record?.endedAt;
  const rawDuration = Number(record?.durationSeconds);
  const hasDuration = record?.durationSeconds !== undefined
    && record?.durationSeconds !== null
    && Number.isFinite(rawDuration)
    && rawDuration >= 0;
  const explicitEnd = rawEndedAt !== undefined && rawEndedAt !== null ? Number(rawEndedAt) : NaN;
  const endedAt = Number.isFinite(explicitEnd)
    ? explicitEnd
    : startedAt + (hasDuration ? rawDuration * 1000 : 0);
  if (!Number.isFinite(endedAt) || endedAt <= startedAt) return null;
  return {
    startedAt,
    endedAt,
    durationSeconds: hasDuration ? rawDuration : (endedAt - startedAt) / 1000
  };
}

function getSessionGroupKey(record) {
  const domain = getActivitySiteDomain(record);
  const rawTabId = record?.tabId;
  if (rawTabId !== undefined && rawTabId !== null && Number.isFinite(Number(rawTabId))) {
    return `tab:${Number(rawTabId)}:${domain}`;
  }
  // Older activity records did not store a tab ID. Merge by site instead of
  // ignoring them entirely; new records are scoped to a single tab and site.
  return `site:${domain}`;
}

export function buildActivitySessions(records, { gapThresholdMs = ACTIVITY_SESSION_GAP_MS } = {}) {
  const threshold = Number.isFinite(gapThresholdMs) && gapThresholdMs >= 0
    ? gapThresholdMs
    : ACTIVITY_SESSION_GAP_MS;
  const groups = new Map();
  for (const record of records || []) {
    const span = getActivitySpan(record);
    if (!span) continue;
    const key = getSessionGroupKey(record);
    const group = groups.get(key) || [];
    group.push({ record, span });
    groups.set(key, group);
  }

  const sessions = [];
  for (const [key, group] of groups) {
    group.sort((a, b) => a.span.startedAt - b.span.startedAt || a.span.endedAt - b.span.endedAt);
    let current = null;
    for (const item of group) {
      if (current && item.span.startedAt - current.endedAt <= threshold) {
        current.endedAt = Math.max(current.endedAt, item.span.endedAt);
        current.clippedEndedAt = current.endedAt;
        current.durationSeconds += item.span.durationSeconds;
        current.intervalCount += 1;
        current.latestRecord = item.record;
        continue;
      }
      if (current) sessions.push(current);
      current = {
        id: `${key}:${item.span.startedAt}`,
        key,
        domain: getActivitySiteDomain(item.record),
        startedAt: item.span.startedAt,
        endedAt: item.span.endedAt,
        clippedStartedAt: item.span.startedAt,
        clippedEndedAt: item.span.endedAt,
        durationSeconds: item.span.durationSeconds,
        intervalCount: 1,
        latestRecord: item.record
      };
    }
    if (current) sessions.push(current);
  }

  return sessions
    .map(({ latestRecord, ...session }) => ({
      ...session,
      url: latestRecord?.url,
      title: latestRecord?.title || session.domain,
      tabId: latestRecord?.tabId ?? null,
      windowId: latestRecord?.windowId ?? null
    }))
    .sort((a, b) => a.startedAt - b.startedAt || a.domain.localeCompare(b.domain));
}
