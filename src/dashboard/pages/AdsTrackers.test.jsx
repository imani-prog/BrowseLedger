// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("../../lib/db.js", () => ({
  getTrackerSummary: vi.fn(),
  getRequestRecordsFiltered: vi.fn()
}));

vi.mock("../utils/exports.js", () => ({
  downloadNetworkCsv: vi.fn()
}));

import AdsTrackers from "./AdsTrackers.jsx";
import { getTrackerSummary, getRequestRecordsFiltered } from "../../lib/db.js";
import { downloadNetworkCsv } from "../utils/exports.js";

const RANGE_START = new Date(2026, 11, 24).getTime();
const RANGE_END = new Date(2026, 11, 31).getTime();

function emptySummary(overrides = {}) {
  return {
    totalRequests: 0,
    thirdPartyRequests: 0,
    thirdPartyBytes: 0,
    thirdPartyDomainCount: 0,
    recognizedDomainCount: 0,
    recognizedRequestCount: 0,
    pageSiteCount: 0,
    thirdPartySites: [],
    recognizedSites: [],
    pages: [],
    ...overrides
  };
}

const RECOGNIZED_SITE = {
  domain: "doubleclick.net",
  url: "https://ad.doubleclick.net/ads.js",
  category: "Advertising",
  requests: 3,
  bytes: 1_024,
  pageSiteCount: 1
};
const UNRECOGNIZED_SITE = {
  domain: "cdn.example.net",
  url: "https://cdn.example.net/lib.js",
  category: null,
  requests: 1,
  bytes: 512,
  pageSiteCount: 1
};
const PAGE = {
  pageDomain: "example.com",
  pageUrl: "https://www.example.com/article",
  thirdPartyRequests: 4,
  thirdPartyBytes: 1_536,
  thirdPartyDomainCount: 2
};
const SUMMARY = emptySummary({
  totalRequests: 10,
  thirdPartyRequests: 4,
  thirdPartyBytes: 1_536,
  thirdPartyDomainCount: 2,
  recognizedDomainCount: 1,
  recognizedRequestCount: 3,
  pageSiteCount: 1,
  thirdPartySites: [RECOGNIZED_SITE, UNRECOGNIZED_SITE],
  recognizedSites: [RECOGNIZED_SITE],
  pages: [PAGE]
});

function renderPage(props = {}) {
  return render(
    <AdsTrackers
      period="7d"
      rangeStart={RANGE_START}
      rangeEnd={RANGE_END}
      onOpenPageSite={vi.fn()}
      {...props}
    />
  );
}

beforeEach(() => {
  delete globalThis.chrome;
  getTrackerSummary.mockReset();
  getRequestRecordsFiltered.mockReset();
  downloadNetworkCsv.mockReset();
});

test("loads the period summary and renders metric cards, tables and categories", async () => {
  getTrackerSummary.mockResolvedValue(SUMMARY);
  const { rerender } = renderPage();

  // While loading, every expected section keeps its place with skeleton content.
  expect(screen.getByText("Loading third-party summary…")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Third-party sites pages contacted" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Page sites contacting the most third parties" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "What this page can and cannot show" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Check installed ad blockers (optional)" })).toBeInTheDocument();
  expect(screen.getByText("Loading observed third-party request sites…")).toBeInTheDocument();
  expect(screen.getByText("Loading page-site ranking…")).toBeInTheDocument();
  await screen.findByText("Third-party sites pages contacted");
  expect(getTrackerSummary).toHaveBeenCalledWith({ rangeStart: RANGE_START, rangeEnd: RANGE_END });

  const summaryRegion = screen.getByRole("region", { name: "Third-party request summary" });
  expect(within(summaryRegion).getByText("Third-party requests")).toBeInTheDocument();
  expect(within(summaryRegion).getByText("4")).toBeInTheDocument();
  expect(within(summaryRegion).getByText("40.0% of observed requests")).toBeInTheDocument();
  expect(within(summaryRegion).getByText("Recognized ad, analytics & social domains")).toBeInTheDocument();
  expect(within(summaryRegion).getByText("Matched on a bundled domain list")).toBeInTheDocument();

  expect(screen.getByText("doubleclick.net")).toBeInTheDocument();
  expect(screen.getByText("Advertising")).toBeInTheDocument();
  expect(screen.getByText("cdn.example.net")).toBeInTheDocument();
  expect(screen.getByText("example.com")).toBeInTheDocument();
  expect(screen.getByText("/article")).toBeInTheDocument();
  expect(screen.getByText("What this page can and cannot show")).toBeInTheDocument();

  // Reloading for a new range re-queries the new bounds.
  rerender(
    <AdsTrackers
      period="30d"
      rangeStart={RANGE_START - 1}
      rangeEnd={RANGE_END}
      onOpenPageSite={vi.fn()}
    />
  );
  await waitFor(() =>
    expect(getTrackerSummary).toHaveBeenLastCalledWith({ rangeStart: RANGE_START - 1, rangeEnd: RANGE_END })
  );
});

test("the recognized-only filter narrows the third-party site table", async () => {
  getTrackerSummary.mockResolvedValue(SUMMARY);
  renderPage();
  await screen.findByText("Third-party sites pages contacted");

  fireEvent.click(screen.getByRole("button", { name: "Recognized only" }));
  expect(screen.getByRole("button", { name: "Recognized only" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("doubleclick.net")).toBeInTheDocument();
  expect(screen.queryByText("cdn.example.net")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "All third-party" }));
  expect(screen.getByText("cdn.example.net")).toBeInTheDocument();
});

test("recognized-only shows an empty state when no known domains were observed", async () => {
  getTrackerSummary.mockResolvedValue(emptySummary({
    ...SUMMARY,
    recognizedDomainCount: 0,
    recognizedRequestCount: 0,
    recognizedSites: [],
    thirdPartySites: [UNRECOGNIZED_SITE],
    pages: [{ ...PAGE, thirdPartyRequests: 1, thirdPartyDomainCount: 1 }]
  }));
  renderPage();
  await screen.findByText("Third-party sites pages contacted");

  fireEvent.click(screen.getByRole("button", { name: "Recognized only" }));
  expect(screen.getByText(/No recognized ad, analytics or social domains were observed/)).toBeInTheDocument();
});

test("page-site drill-down calls onOpenPageSite with the page domain", async () => {
  getTrackerSummary.mockResolvedValue(SUMMARY);
  const onOpenPageSite = vi.fn();
  renderPage({ onOpenPageSite });
  await screen.findByText("Third-party sites pages contacted");

  fireEvent.click(screen.getByRole("button", { name: "View example.com requests in Network usage" }));
  expect(onOpenPageSite).toHaveBeenCalledWith("example.com");
});

test("exporting third-party requests queries the third-party filter and names the file", async () => {
  getTrackerSummary.mockResolvedValue(SUMMARY);
  const records = [{ url: "https://ad.doubleclick.net/ads.js" }];
  getRequestRecordsFiltered.mockResolvedValue(records);
  renderPage();
  await screen.findByText("Third-party sites pages contacted");

  fireEvent.click(screen.getByRole("button", { name: "Export third-party CSV" }));
  await waitFor(() => expect(downloadNetworkCsv).toHaveBeenCalledWith(records, {
    period: "7d",
    rangeStart: RANGE_START,
    rangeEnd: RANGE_END,
    kind: "third-party-network"
  }));
  expect(getRequestRecordsFiltered).toHaveBeenCalledWith({
    rangeStart: RANGE_START,
    rangeEnd: RANGE_END,
    sort: "recent",
    party: "third-party"
  });
});

test("export failures are reported in an alert", async () => {
  getTrackerSummary.mockResolvedValue(SUMMARY);
  getRequestRecordsFiltered.mockRejectedValue(new Error("IndexedDB unavailable"));
  renderPage();
  await screen.findByText("Third-party sites pages contacted");

  fireEvent.click(screen.getByRole("button", { name: "Export third-party CSV" }));
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Could not export third-party CSV: IndexedDB unavailable");
});

test("an empty range shows zero metrics and explains why the tables are empty", async () => {
  getTrackerSummary.mockResolvedValue(emptySummary());
  renderPage();

  await screen.findByText("Third-party sites pages contacted");
  expect(screen.getByText("No network requests were recorded for this date range.")).toBeInTheDocument();
  expect(screen.getByText("No page requests were observed in this range.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Export third-party CSV" })).toBeDisabled();
  // The installed-blocker check is disabled outside the extension.
  expect(screen.getByRole("button", { name: "Check installed blockers" })).toBeDisabled();
  expect(screen.getByText("Available when BrowseLedger is loaded as the installed Chromium extension.")).toBeInTheDocument();
});

test("a first-party-only range explains that no third-party requests were observed", async () => {
  getTrackerSummary.mockResolvedValue(emptySummary({ totalRequests: 3 }));
  renderPage();

  await screen.findByText("Third-party sites pages contacted");
  expect(screen.getByText("No third-party requests were observed. Every recorded request went to the page's own site.")).toBeInTheDocument();
  expect(screen.getByText("No page site loaded a third-party request in this range.")).toBeInTheDocument();
});

test("summary load failures leave the blocker check usable and show an alert", async () => {
  getTrackerSummary.mockRejectedValue(new Error("Database blocked"));
  renderPage();

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Could not load third-party summary: Database blocked");
  expect(screen.getByRole("button", { name: "Check installed blockers" })).toBeInTheDocument();
});

test("checking installed blockers requests optional permission and lists recognized extensions", async () => {
  getTrackerSummary.mockResolvedValue(SUMMARY);
  const permissionsContains = vi.fn().mockResolvedValue(false);
  const permissionsRequest = vi.fn().mockResolvedValue(true);
  const getAll = vi.fn().mockResolvedValue([
    {
      id: "ddkjiahejlhfcafbddmgiahcphecmpfh",
      name: "uBlock Origin Lite",
      type: "extension",
      enabled: true
    }
  ]);
  globalThis.chrome = {
    runtime: { id: "browseledger-test", getURL: (path) => `chrome-extension://browseledger-test${path}` },
    permissions: { contains: permissionsContains, request: permissionsRequest },
    management: { getAll }
  };

  renderPage();
  await screen.findByText("Third-party sites pages contacted");

  const button = screen.getByRole("button", { name: "Check installed blockers" });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);

  await screen.findByText("uBlock Origin Lite (enabled)");
  expect(permissionsContains).toHaveBeenCalledWith({ permissions: ["management"] });
  expect(permissionsRequest).toHaveBeenCalledWith({ permissions: ["management"] });
  expect(getAll).toHaveBeenCalled();
});

test("declining the optional permission shows guidance and a store link", async () => {
  getTrackerSummary.mockResolvedValue(SUMMARY);
  globalThis.chrome = {
    runtime: { id: "browseledger-test", getURL: (path) => `chrome-extension://browseledger-test${path}` },
    permissions: {
      contains: vi.fn().mockResolvedValue(false),
      request: vi.fn().mockResolvedValue(false)
    },
    management: { getAll: vi.fn() }
  };

  renderPage();
  await screen.findByText("Third-party sites pages contacted");
  const button = screen.getByRole("button", { name: "Check installed blockers" });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);

  await screen.findByText(/Permission was not granted/);
  expect(screen.getByRole("link", { name: "Chrome Web Store" })).toHaveAttribute(
    "href",
    "https://chromewebstore.google.com/search/ad%20blocker"
  );
});
