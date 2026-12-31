import { describeRequestAttribution } from "../../lib/requestAttribution.js";

const DANGEROUS_CELL_PREFIX = /^[=+\-@\t\r]/;
const REVOKE_DELAY_MS = 1000;

function padPart(part, width = 2) {
  return String(part).padStart(width, "0");
}

function toValidDate(value) {
  const ms = Number(value);
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const date = new Date(ms);
  return Number.isFinite(date.getTime()) ? date : null;
}

/** Local timestamp without timezone suffix, e.g. `2026-12-30 14:05:12`. */
export function formatTimestamp(value) {
  const date = toValidDate(value);
  if (!date) return "";
  return `${padPart(date.getFullYear(), 4)}-${padPart(date.getMonth() + 1)}-${padPart(date.getDate())} ${padPart(date.getHours())}:${padPart(date.getMinutes())}:${padPart(date.getSeconds())}`;
}

/** Local calendar date label, e.g. `2026-12-30`. */
export function formatDateLabel(value) {
  const date = toValidDate(value);
  if (!date) return "";
  return `${padPart(date.getFullYear(), 4)}-${padPart(date.getMonth() + 1)}-${padPart(date.getDate())}`;
}

export function sanitizeFilenameToken(value, fallback = "range") {
  const token = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return token || fallback;
}

/** Neutralise spreadsheet formula injection while keeping numbers numeric. */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "true" : "false";
  const text = String(value);
  return DANGEROUS_CELL_PREFIX.test(text) ? `'${text}` : text;
}

/** Strip query strings and fragments from http(s) URLs; other values pass through. */
export function redactUrl(value) {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return value;
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return value;
  }
}

/** Recursively remove query strings and fragments from URL-looking strings. */
export function redactUrlsDeep(value) {
  if (Array.isArray(value)) return value.map((item) => redactUrlsDeep(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, redactUrlsDeep(entry)])
    );
  }
  if (typeof value === "string" && /^https?:\/\//i.test(value)) return redactUrl(value);
  return value;
}

function toCsv(rows) {
  return rows
    .map((row) => row.map((cell) => `"${sanitizeCsvCell(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");
}

export function buildExportFilename({ kind, period = "range", rangeStart, rangeEnd, filtered = false, extension = "csv" } = {}) {
  const startLabel = formatDateLabel(rangeStart);
  const endLabel = toValidDate(rangeEnd) ? formatDateLabel(Number(rangeEnd) - 1) : "";
  const rangePart = startLabel && endLabel
    ? `${startLabel}_to_${endLabel}`
    : sanitizeFilenameToken(period, "range");
  const filteredPart = filtered ? "_filtered" : "";
  return `browseledger_${sanitizeFilenameToken(kind, "export")}_${rangePart}${filteredPart}.${extension}`;
}

export function buildSitesCsv(domains) {
  const rows = [["site", "time_spent_seconds", "sessions", "tracked_intervals", "last_tracked_at"]];
  (domains || []).forEach((item) => {
    rows.push([
      item?.domain || "",
      Number(item?.seconds) || 0,
      Number(item?.sessions) || 0,
      Number(item?.intervals) || 0,
      formatTimestamp(item?.lastTrackedAt)
    ]);
  });
  return toCsv(rows);
}

export function buildNetworkCsv(records) {
  const rows = [[
    "completed_at", "page_site", "page_url", "request_site", "request_url",
    "resource_type", "status_code", "bytes", "party", "tab_id", "frame_id",
    "initiator", "document_url", "tab_url"
  ]];
  (records || []).forEach((record) => {
    const attribution = describeRequestAttribution(record || {});
    const completedAt = Number(record?.completedAt ?? record?.startedAt);
    rows.push([
      formatTimestamp(completedAt),
      attribution.pageDomain || "",
      redactUrl(attribution.pageUrl || ""),
      attribution.requestDomain,
      redactUrl(record?.url || ""),
      record?.resourceType || "",
      record?.statusCode ?? "",
      Number(record?.bytes) > 0 ? Number(record.bytes) : 0,
      attribution.party,
      record?.tabId ?? "",
      record?.frameId ?? "",
      redactUrl(record?.initiator || ""),
      redactUrl(record?.documentUrl || ""),
      redactUrl(record?.tabUrl || "")
    ]);
  });
  return toCsv(rows);
}

export function buildJsonReport(activityRecords, networkRecords, options = {}) {
  const { period = "", rangeStart, rangeEnd, insights } = options || {};
  const hasRange = toValidDate(rangeStart) && toValidDate(rangeEnd);
  const report = {
    title: insights ? "BrowseLedger insights report" : "BrowseLedger local data report",
    generatedAt: formatTimestamp(Date.now()),
    period: period || "",
    dateRange: hasRange
      ? { start: formatDateLabel(rangeStart), end: formatDateLabel(Number(rangeEnd) - 1) }
      : null,
    privacyNote: "Query strings and fragments are removed from exported URLs.",
    measurementScope: "active-tab time estimates, observed network response sizes, and request page attribution",
    ...(insights ? { insights: redactUrlsDeep(insights) } : {}),
    activity: redactUrlsDeep(activityRecords || []),
    network: redactUrlsDeep(networkRecords || [])
  };
  return JSON.stringify(report, null, 2);
}

export function downloadFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

function normalizeOptions(periodOrOptions, maybeOptions) {
  if (typeof periodOrOptions === "string") return { ...(maybeOptions || {}), period: periodOrOptions };
  return periodOrOptions || {};
}

export function downloadCsv(domains, periodOrOptions = {}, maybeOptions = {}) {
  const options = normalizeOptions(periodOrOptions, maybeOptions);
  const { period = "range", query = "", rangeStart, rangeEnd } = options;
  const filename = buildExportFilename({
    kind: "sites",
    period,
    rangeStart,
    rangeEnd,
    filtered: Boolean(String(query || "").trim())
  });
  downloadFile(filename, buildSitesCsv(domains), "text/csv;charset=utf-8");
}

export function downloadNetworkCsv(records, periodOrOptions = {}, maybeOptions = {}) {
  const options = normalizeOptions(periodOrOptions, maybeOptions);
  const { period = "range", rangeStart, rangeEnd, kind = "network" } = options;
  const filename = buildExportFilename({ kind, period, rangeStart, rangeEnd });
  downloadFile(filename, buildNetworkCsv(records), "text/csv;charset=utf-8");
}

export function downloadJson(activityRecords, networkRecords, periodOrOptions = {}, maybeOptions = {}) {
  const options = normalizeOptions(periodOrOptions, maybeOptions);
  const { period = "range", rangeStart, rangeEnd, insights } = options;
  const filename = buildExportFilename({
    kind: insights ? "insights" : "report",
    period,
    rangeStart,
    rangeEnd,
    extension: "json"
  });
  downloadFile(
    filename,
    buildJsonReport(activityRecords, networkRecords, { period, rangeStart, rangeEnd, insights }),
    "application/json;charset=utf-8"
  );
}
