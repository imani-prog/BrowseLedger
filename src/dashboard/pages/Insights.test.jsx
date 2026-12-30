// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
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

function renderInsights({ filteredActivity, previousActivity }) {
  return render(
    <Insights
      exportCsv={vi.fn()}
      exportJson={vi.fn()}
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
