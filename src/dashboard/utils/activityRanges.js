export function filterActivityInRange(records, rangeStart, rangeEnd) {
  return records.filter((record) => record.startedAt < rangeEnd && record.endedAt > rangeStart);
}

export function filterRequestsInRange(records, rangeStart, rangeEnd) {
  return records.filter((record) => record.startedAt >= rangeStart && record.startedAt < rangeEnd);
}
