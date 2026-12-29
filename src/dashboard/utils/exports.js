import { describeRequestAttribution } from "../../lib/requestAttribution.js";

function toCsv(rows) {
  return rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
}

function downloadFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function downloadCsv(domains, period) {
  const rows = [["domain", "time_seconds", "sessions", "tracked_intervals", "last_tracked_at"]];
  domains.forEach((item) => rows.push([item.domain, item.seconds, item.sessions, item.intervals, new Date(item.lastTrackedAt).toISOString()]));
  downloadFile(`browseledger-${period}-sites.csv`, toCsv(rows), "text/csv;charset=utf-8");
}

export function downloadNetworkCsv(records, period) {
  const rows = [[
    "completed_at", "page_domain", "page_url", "request_domain", "request_url",
    "resource_type", "status_code", "bytes", "party", "tab_id", "frame_id",
    "initiator", "document_url", "tab_url"
  ]];
  (records || []).forEach((record) => {
    const attribution = describeRequestAttribution(record);
    const completedAt = Number(record.completedAt ?? record.startedAt);
    rows.push([
      Number.isFinite(completedAt) ? new Date(completedAt).toISOString() : "",
      attribution.pageDomain || "",
      attribution.pageUrl || "",
      attribution.requestDomain,
      record.url || "",
      record.resourceType || "",
      record.statusCode ?? "",
      Number(record.bytes) > 0 ? Number(record.bytes) : 0,
      attribution.party,
      record.tabId ?? "",
      record.frameId ?? "",
      record.initiator || "",
      record.documentUrl || "",
      record.tabUrl || ""
    ]);
  });
  downloadFile(`browseledger-${period}-network.csv`, toCsv(rows), "text/csv;charset=utf-8");
}

export function downloadJson(activityRecords, networkRecords, selectedPeriod) {
  const report = {
    generatedAt: new Date().toISOString(),
    period: selectedPeriod,
    measurementScope: "active-tab time estimates, observed network response sizes, and request page attribution",
    activity: activityRecords,
    network: networkRecords
  };
  downloadFile(
    `browseledger-${selectedPeriod}-report.json`,
    JSON.stringify(report, null, 2),
    "application/json;charset=utf-8"
  );
}
