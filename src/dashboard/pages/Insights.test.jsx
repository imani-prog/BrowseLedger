// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import Insights from "./Insights.jsx";

const RANGE_START = new Date(2026, 11, 25).getTime();
const RANGE_END = new Date(2027, 0, 1).getTime();

function activity(partial = {}) {
  const startedAt = partial.startedAt ?? new Date(2026, 11, 29, 10, 0).getTime();
  const durationSeconds = partial.durationSeconds ?? 120;
  return {
    id: 1,
    tabId: 1,
    windowId: 1,
    url: "https://www.example.com/page",
    title: "Example",
    startedAt,
    endedAt: startedAt + durationSeconds * 1000,
    durationSeconds,
    clippedStartedAt: startedAt,
    clippedEndedAt: startedAt + durationSeconds * 1000,
    ...partial
  };
}

function renderInsights({ filteredActivity, previousActivity, exportCsv = vi.fn(), exportJson = vi.fn().mockResolvedValue(undefined), exportPdf = vi.fn().mockResolvedValue(undefined) }) {
  return render(
    <Insights
      exportCsv={exportCsv}
      exportJson={exportJson}
      exportPdf={exportPdf}
      filteredActivity={filteredActivity}
      previousActivity={previousActivity}
      period="7d"
      rangeStart={RANGE_START}
      rangeEnd={RANGE_END}
    />
  );
}

test("shows current-period comparison cards when the previous period has no activity", () => {
  renderInsights({
    filteredActivity: [activity()],
    previousActivity: []
  });

  expect(screen.getByText(/No activity was recorded in the preceding equal-length period/)).toBeInTheDocument();
  expect(screen.getByText("Change in tracked time")).toBeInTheDocument();
  expect(screen.getByText(/The selected period recorded 2m; there was no previous estimated active-tab time to compare\./)).toBeInTheDocument();
  expect(screen.getByText("Change in sessions")).toBeInTheDocument();
  expect(screen.getByText("Change in tracked intervals")).toBeInTheDocument();
  expect(screen.getByText("Average session length")).toBeInTheDocument();
  expect(screen.getByText("Average interval length")).toBeInTheDocument();
  expect(screen.getByText("1 site had tracked time in the selected period; no sites were recorded in the previous period.")).toBeInTheDocument();
  expect(screen.getByText("We recorded activity on example.com on 1 of 7 selected days.")).toBeInTheDocument();
});

test("renders comparison cards with deltas when both periods have activity", () => {
  const previousStartedAt = new Date(2026, 11, 22, 9, 0).getTime();
  renderInsights({
    filteredActivity: [activity()],
    previousActivity: [activity({
      id: 2,
      url: "https://www.other.example/page",
      startedAt: previousStartedAt,
      endedAt: previousStartedAt + 60_000,
      durationSeconds: 60,
      clippedStartedAt: previousStartedAt,
      clippedEndedAt: previousStartedAt + 60_000
    })]
  });

  expect(screen.queryByText(/No activity was recorded in the preceding/)).not.toBeInTheDocument();
  expect(screen.getByText("Change in tracked time")).toBeInTheDocument();
  expect(screen.getAllByText(/increased 100\.0% \(1m\) compared with the previous period\./).length).toBeGreaterThan(0);
  expect(screen.getByText("1 site had tracked time only in the selected period; 1 had tracked time only in the previous period.")).toBeInTheDocument();
});

test("explains when neither period has activity instead of rendering empty comparison cards", () => {
  renderInsights({ filteredActivity: [], previousActivity: [] });

  expect(screen.getByText("No activity was recorded in either the selected period or the preceding equal-length period.")).toBeInTheDocument();
  expect(screen.queryByText("Change in tracked time")).not.toBeInTheDocument();
  expect(screen.getByText("No site activity was recorded in this date range.")).toBeInTheDocument();
});

test("renders the modern overview, site activity and notes sections", () => {
  renderInsights({
    filteredActivity: [activity()],
    previousActivity: []
  });

  expect(screen.getByRole("heading", { name: "Your browsing at a glance" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Period changes" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Behavior patterns" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Site distribution" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "About these numbers" })).toBeInTheDocument();
  expect(screen.getAllByText("Tracked time").length).toBeGreaterThan(0);
  expect(screen.getAllByText("example.com").length).toBeGreaterThan(0);
  expect(screen.getByText("Leading site")).toBeInTheDocument();
  expect(screen.getByText("New vs returning")).toBeInTheDocument();
  expect(screen.getByText("Analysis")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Export report" })).toBeEnabled();
});

test("one export button opens a formal document preview with PDF, CSV and JSON options", () => {
  renderInsights({
    filteredActivity: [activity({ url: "https://www.example.com/page?token=secret" })],
    previousActivity: []
  });

  fireEvent.click(screen.getByRole("button", { name: "Export report" }));
  const dialog = screen.getByRole("dialog", { name: "Export report" });
  expect(within(dialog).getByRole("button", { name: "PDF report" })).toHaveAttribute("aria-pressed", "true");
  expect(within(dialog).getByRole("heading", { name: "Browsing Activity Report" })).toBeInTheDocument();
  expect(within(dialog).getByText("1. Executive Summary")).toBeInTheDocument();
  expect(within(dialog).getByText("2. Period Comparisons")).toBeInTheDocument();
  expect(within(dialog).getByText("3. Behavior Patterns")).toBeInTheDocument();
  expect(within(dialog).getByText("4. Site Distribution")).toBeInTheDocument();
  expect(within(dialog).getByText("Site ranking")).toBeInTheDocument();
  expect(within(dialog).getByText("Leading site")).toBeInTheDocument();
  expect(within(dialog).getByText("5. Notes and Methodology")).toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Download PDF" })).toBeEnabled();

  fireEvent.click(within(dialog).getByRole("button", { name: "CSV" }));
  expect(within(dialog).getByRole("button", { name: "CSV" })).toHaveAttribute("aria-pressed", "true");
  const csvPreview = within(dialog).getByLabelText("CSV preview");
  expect(csvPreview).toHaveTextContent("BrowseLedger insights report");
  expect(csvPreview).toHaveTextContent("Period changes");
  expect(csvPreview).toHaveTextContent("Behavior patterns");
  expect(csvPreview).toHaveTextContent("Site analysis");
  expect(csvPreview).not.toHaveTextContent("token=secret");
  expect(within(dialog).getByRole("button", { name: "Download CSV" })).toBeEnabled();

  fireEvent.click(within(dialog).getByRole("button", { name: "JSON" }));
  expect(within(dialog).getByRole("button", { name: "JSON" })).toHaveAttribute("aria-pressed", "true");
  const jsonPreview = within(dialog).getByLabelText("JSON preview");
  expect(jsonPreview).toHaveTextContent('"summary"');
  expect(jsonPreview).toHaveTextContent('"comparisons"');
  expect(within(dialog).getByText(/downloaded JSON also includes every activity and network record/)).toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Download JSON" })).toBeEnabled();

  fireEvent.click(within(dialog).getByRole("button", { name: "Close export dialog" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("the dialog trap contains the report and downloads the chosen format", async () => {
  const exportCsv = vi.fn();
  const exportJson = vi.fn().mockResolvedValue(undefined);
  const exportPdf = vi.fn().mockResolvedValue(undefined);
  renderInsights({
    filteredActivity: [activity()],
    previousActivity: [],
    exportCsv,
    exportJson,
    exportPdf
  });

  fireEvent.click(screen.getByRole("button", { name: "Export report" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Download PDF" }));
  await waitFor(() => expect(exportPdf).toHaveBeenCalledTimes(1));
  const report = exportPdf.mock.calls[0][0];
  expect(report.summary.trackedSeconds).toBe(120);
  expect(report.comparisons).toHaveLength(7);
  expect(report.sites[0].domain).toBe("example.com");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  fireEvent.click(screen.getByRole("button", { name: "Export report" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "CSV" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Download CSV" }));
  await waitFor(() => expect(exportCsv).toHaveBeenCalledTimes(1));
  expect(exportCsv.mock.calls[0][0].summary.trackedSeconds).toBe(120);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  fireEvent.click(screen.getByRole("button", { name: "Export report" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "JSON" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Download JSON" }));
  await waitFor(() => expect(exportJson).toHaveBeenCalledTimes(1));
  expect(exportJson.mock.calls[0][0].sites[0].domain).toBe("example.com");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

test("closes the preview with Escape", () => {
  renderInsights({ filteredActivity: [activity()], previousActivity: [] });

  fireEvent.click(screen.getByRole("button", { name: "Export report" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("PDF download shows progress and closes when complete", async () => {
  let resolvePdf;
  const exportPdf = vi.fn(() => new Promise((resolve) => { resolvePdf = resolve; }));
  renderInsights({
    filteredActivity: [activity()],
    previousActivity: [],
    exportPdf
  });

  fireEvent.click(screen.getByRole("button", { name: "Export report" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Download PDF" }));

  expect(exportPdf).toHaveBeenCalledTimes(1);
  expect(within(dialog).getByRole("button", { name: "Preparing download…" })).toBeDisabled();
  expect(within(dialog).getByText("Preparing PDF download…")).toBeInTheDocument();

  resolvePdf();
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

test("download failure keeps the preview open and shows an alert", async () => {
  const exportPdf = vi.fn().mockRejectedValue(new Error("PDF engine unavailable"));
  renderInsights({
    filteredActivity: [activity()],
    previousActivity: [],
    exportPdf
  });

  fireEvent.click(screen.getByRole("button", { name: "Export report" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Download PDF" }));

  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Could not export PDF report: PDF engine unavailable");
  expect(within(dialog).getByRole("button", { name: "Download PDF" })).toBeEnabled();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});

test("site distribution analyses concentration and lists all sites in a paginated table", () => {
  const manySites = Array.from({ length: 12 }, (_, index) => activity({
    id: index + 1,
    tabId: index + 1,
    domain: `site-${index + 1}.example`,
    url: `https://site-${index + 1}.example/`,
    durationSeconds: (12 - index) * 60
  }));
  renderInsights({ filteredActivity: manySites, previousActivity: [] });

  expect(screen.getByText("Leading site")).toBeInTheDocument();
  expect(screen.getByText("Top 3 sites")).toBeInTheDocument();
  expect(screen.getByText("Remaining sites")).toBeInTheDocument();
  expect(screen.getByText("New vs returning")).toBeInTheDocument();
  expect(screen.getByText(/site-1\.example led with 12m \(15\.4% of tracked time\)\. The top 3 sites together accounted for 42\.3% of tracked time, while the remaining 9 sites shared 57\.7%\.,?/)).toBeInTheDocument();
  expect(screen.queryByRole("img", { name: /Bar chart/ })).not.toBeInTheDocument();

  const table = screen.getByRole("table");
  expect(within(table).getByRole("columnheader", { name: /share/i })).toBeInTheDocument();
  expect(within(table).getByRole("columnheader", { name: /tracked intervals/i })).toBeInTheDocument();
  expect(within(table).getByRole("columnheader", { name: /avg\. session/i })).toBeInTheDocument();
  expect(within(table).getByRole("columnheader", { name: /avg\. active day/i })).toBeInTheDocument();
  expect(within(table).queryByRole("columnheader", { name: /vs previous/i })).not.toBeInTheDocument();
  expect(within(table).getAllByRole("row")).toHaveLength(11);
  expect(within(table).getByText("site-10.example")).toBeInTheDocument();
  expect(within(table).queryByText("site-11.example")).not.toBeInTheDocument();
  expect(screen.getByText("Showing 1–10 of 12 sites")).toBeInTheDocument();
  expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Next site distribution page" }));
  expect(within(table).getByText("site-12.example")).toBeInTheDocument();
  expect(within(table).queryByText("site-1.example")).not.toBeInTheDocument();
  expect(screen.getByText("Showing 11–12 of 12 sites")).toBeInTheDocument();
  expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Rows per page for site distribution"), { target: { value: "25" } });
  expect(within(table).getAllByRole("row")).toHaveLength(13);
  expect(within(table).getByText("site-12.example")).toBeInTheDocument();
  expect(screen.getByText("Showing 1–12 of 12 sites")).toBeInTheDocument();
  expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
});
