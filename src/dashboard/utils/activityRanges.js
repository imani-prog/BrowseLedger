import { dayKey } from "../dashboardUtils.js";

function getActivitySpan(record) {
  const startedAt = Number(record?.startedAt);
  if (!Number.isFinite(startedAt)) return null;
  const rawDuration = record?.durationSeconds;
  const hasDuration = rawDuration !== undefined && rawDuration !== null && Number.isFinite(Number(rawDuration)) && Number(rawDuration) >= 0;
  const rawEndedAt = record?.endedAt;
  const endedAt = rawEndedAt !== undefined && rawEndedAt !== null && Number.isFinite(Number(rawEndedAt))
    ? Number(rawEndedAt)
    : startedAt + (hasDuration ? Number(rawDuration) * 1000 : 0);
  if (!Number.isFinite(endedAt) || endedAt <= startedAt) return null;
  const durationSeconds = hasDuration ? Number(rawDuration) : (endedAt - startedAt) / 1000;
  return { startedAt, endedAt, durationSeconds };
}

function getClippedSpan(record) {
  const span = getActivitySpan(record);
  if (!span) return null;
  const hasClippedStart = record?.clippedStartedAt !== undefined && record?.clippedStartedAt !== null;
  const hasClippedEnd = record?.clippedEndedAt !== undefined && record?.clippedEndedAt !== null;
  const clippedStartedAt = hasClippedStart && Number.isFinite(Number(record.clippedStartedAt))
    ? Number(record.clippedStartedAt)
    : span.startedAt;
  const clippedEndedAt = hasClippedEnd && Number.isFinite(Number(record.clippedEndedAt))
    ? Number(record.clippedEndedAt)
    : span.endedAt;
  if (!Number.isFinite(clippedStartedAt) || !Number.isFinite(clippedEndedAt) || clippedEndedAt <= clippedStartedAt) {
    return null;
  }
  const durationSeconds = record?.durationSeconds !== undefined
    && record?.durationSeconds !== null
    && Number.isFinite(Number(record.durationSeconds))
    ? Number(record.durationSeconds)
    : span.durationSeconds;
  return { startedAt: clippedStartedAt, endedAt: clippedEndedAt, durationSeconds };
}

export function clipActivityRecord(record, rangeStart, rangeEnd) {
  if (!Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeEnd <= rangeStart) return null;
  const span = getActivitySpan(record);
  if (!span) return null;
  if (span.endedAt <= rangeStart || span.startedAt >= rangeEnd) return null;
  const clippedStartedAt = Math.max(span.startedAt, rangeStart);
  const clippedEndedAt = Math.min(span.endedAt, rangeEnd);
  if (clippedEndedAt <= clippedStartedAt) return null;
  const totalMs = span.endedAt - span.startedAt;
  const clippedMs = clippedEndedAt - clippedStartedAt;
  const durationSeconds = clippedMs === totalMs
    ? span.durationSeconds
    : span.durationSeconds * (clippedMs / totalMs);
  return { ...record, durationSeconds, clippedStartedAt, clippedEndedAt };
}

export function filterActivityInRange(records, rangeStart, rangeEnd) {
  if (!Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeEnd <= rangeStart) return [];
  return records.flatMap((record) => {
    const clipped = clipActivityRecord(record, rangeStart, rangeEnd);
    return clipped ? [clipped] : [];
  });
}

export function splitActivityByLocalDay(records) {
  const segments = [];
  for (const record of records || []) {
    const span = getClippedSpan(record);
    if (!span) continue;
    const totalMs = span.endedAt - span.startedAt;
    let cursor = span.startedAt;
    while (cursor < span.endedAt) {
      const cursorDate = new Date(cursor);
      const nextDayStart = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate() + 1).getTime();
      const segmentEnd = Math.min(span.endedAt, nextDayStart);
      if (!Number.isFinite(segmentEnd) || segmentEnd <= cursor) break;
      segments.push({
        ...record,
        dayKey: dayKey(cursor),
        startedAt: cursor,
        endedAt: segmentEnd,
        clippedStartedAt: cursor,
        clippedEndedAt: segmentEnd,
        durationSeconds: span.durationSeconds * ((segmentEnd - cursor) / totalMs)
      });
      cursor = segmentEnd;
    }
  }
  return segments;
}

export function getHourlyActivity(records) {
  const hours = Array.from({ length: 24 }, (_, hour) => ({
    hour: `${String(hour).padStart(2, "0")}:00`,
    intervals: 0,
    seconds: 0
  }));
  for (const record of records || []) {
    const span = getClippedSpan(record);
    if (!span) continue;
    const totalMs = span.endedAt - span.startedAt;
    hours[new Date(span.startedAt).getHours()].intervals += 1;
    let cursor = span.startedAt;
    while (cursor < span.endedAt) {
      const cursorDate = new Date(cursor);
      const nextHourStart = new Date(
        cursorDate.getFullYear(),
        cursorDate.getMonth(),
        cursorDate.getDate(),
        cursorDate.getHours() + 1,
        0,
        0,
        0
      ).getTime();
      const segmentEnd = Math.min(span.endedAt, nextHourStart);
      if (!Number.isFinite(segmentEnd) || segmentEnd <= cursor) break;
      hours[cursorDate.getHours()].seconds += span.durationSeconds * ((segmentEnd - cursor) / totalMs);
      cursor = segmentEnd;
    }
  }
  return hours;
}

export function filterRequestsInRange(records, rangeStart, rangeEnd) {
  return records.filter((record) => record.startedAt >= rangeStart && record.startedAt < rangeEnd);
}
