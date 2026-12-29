export function downloadCsv(domains, period) {
  const rows = [["domain", "time_seconds", "sessions", "tracked_intervals", "last_tracked_at"]];
  domains.forEach((item) => rows.push([item.domain, item.seconds, item.sessions, item.intervals, new Date(item.lastTrackedAt).toISOString()]));
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `browseledger-${period}-sites.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function downloadJson(activityRecords, networkRecords, selectedPeriod) {
  const report = {
    generatedAt: new Date().toISOString(),
    period: selectedPeriod,
    measurementScope: "active-tab time estimates and observed network response sizes",
    activity: activityRecords,
    network: networkRecords
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `browseledger-${selectedPeriod}-report.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
