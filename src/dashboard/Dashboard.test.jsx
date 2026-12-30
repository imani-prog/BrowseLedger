// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import Dashboard from "./Dashboard.jsx";

const RANGE = { start: new Date(2026, 11, 24).getTime(), end: new Date(2026, 11, 31).getTime() };

function renderDashboard(overrides = {}) {
  const handlers = {
    clearData: vi.fn(),
    onPageChange: vi.fn(),
    refresh: vi.fn(),
    setCustomEnd: vi.fn(),
    setCustomStart: vi.fn(),
    setMessage: vi.fn(),
    setPeriod: vi.fn(),
    toggleTheme: vi.fn(),
    toggleTracking: vi.fn(),
    ...overrides
  };
  const props = {
    activePage: "overview",
    customEnd: "",
    customStart: "",
    loading: false,
    message: "",
    messageType: "success",
    pageContent: <p>Page body</p>,
    period: "7d",
    range: RANGE,
    settings: { theme: "dark", trackingEnabled: true, retentionDays: 365, excludedDomains: [] },
    today: "2026-12-30",
    ...handlers,
    ...overrides
  };
  const result = render(<Dashboard {...props} />);
  return { ...result, handlers };
}

test("renders the active page, its nav item is marked current, and nav clicks switch pages", () => {
  const { handlers } = renderDashboard();

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Overview");
  expect(screen.getByText("Page body")).toBeInTheDocument();

  const current = screen.getByRole("button", { name: /Overview/ });
  expect(current).toHaveAttribute("aria-current", "page");

  fireEvent.click(screen.getByRole("button", { name: /Network usage/ }));
  expect(handlers.onPageChange).toHaveBeenCalledWith("network");
});

test("the mobile hamburger opens the drawer and Escape closes it", () => {
  const { handlers } = renderDashboard({ activePage: "websites" });

  const hamburger = screen.getByRole("button", { name: "Open navigation" });
  expect(hamburger).toHaveAttribute("aria-expanded", "false");
  expect(hamburger).toHaveAttribute("aria-controls", "primary-navigation");

  fireEvent.click(hamburger);
  expect(hamburger).toHaveAttribute("aria-expanded", "true");
  // The drawer switches to visible and the backdrop appears.
  expect(screen.getByRole("button", { name: "Dismiss navigation" })).toBeInTheDocument();
  expect(document.getElementById("primary-navigation").className).toContain("max-[760px]:visible");

  fireEvent.click(screen.getByRole("button", { name: "Dismiss navigation" }));
  expect(hamburger).toHaveAttribute("aria-expanded", "false");

  fireEvent.click(hamburger);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(hamburger).toHaveAttribute("aria-expanded", "false");
  expect(handlers.onPageChange).not.toHaveBeenCalled();
});

test("theme and tracking controls reflect state and call their handlers", () => {
  const { handlers } = renderDashboard();

  expect(screen.getByRole("main").closest("[data-theme]")).toHaveAttribute("data-theme", "dark");

  const themeButton = screen.getByRole("button", { name: "Switch to light mode" });
  fireEvent.click(themeButton);
  expect(handlers.toggleTheme).toHaveBeenCalledTimes(1);

  expect(screen.getByRole("button", { name: "Pause tracking" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Pause tracking" }));
  expect(handlers.toggleTracking).toHaveBeenCalledTimes(1);
});

test("the pause control switches to resume when tracking is off", () => {
  renderDashboard({ settings: { theme: "light", trackingEnabled: false, retentionDays: 365, excludedDomains: [] } });

  expect(screen.getByRole("button", { name: "Resume tracking" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBeInTheDocument();
});

test("success messages are polite and error messages are assertive alerts", () => {
  const { rerender, handlers } = renderDashboard({ message: "Saved.", messageType: "success" });
  expect(screen.getByRole("status")).toHaveTextContent("Saved.");

  rerender(
    <Dashboard
      activePage="overview"
      customEnd=""
      customStart=""
      loading={false}
      message="Something broke"
      messageType="error"
      onPageChange={handlers.onPageChange}
      pageContent={<p>Page body</p>}
      period="7d"
      range={RANGE}
      refresh={handlers.refresh}
      setCustomEnd={handlers.setCustomEnd}
      setCustomStart={handlers.setCustomStart}
      setMessage={handlers.setMessage}
      setPeriod={handlers.setPeriod}
      settings={{ theme: "dark", trackingEnabled: true, retentionDays: 365, excludedDomains: [] }}
      today="2026-12-30"
      toggleTheme={handlers.toggleTheme}
      toggleTracking={handlers.toggleTracking}
    />
  );

  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("Something broke");
  fireEvent.click(within(alert).getByRole("button", { name: "Dismiss message" }));
  expect(handlers.setMessage).toHaveBeenCalledWith("");
});

test("custom periods expose labelled date inputs constrained to the selected range", () => {
  renderDashboard({ period: "custom", customStart: "2026-12-01", customEnd: "2026-12-10" });

  const from = screen.getByLabelText("From");
  const to = screen.getByLabelText("To");
  expect(from).toHaveValue("2026-12-01");
  expect(from).toHaveAttribute("max", "2026-12-10");
  expect(to).toHaveValue("2026-12-10");
  expect(to).toHaveAttribute("min", "2026-12-01");
  expect(to).toHaveAttribute("max", "2026-12-30");
});

test("a first load announces itself while the dashboard is busy", () => {
  renderDashboard({ loading: true, pageContent: null });

  expect(screen.getByRole("status")).toHaveTextContent("Loading dashboard data…");
  expect(screen.getByRole("main")).toHaveAttribute("aria-busy", "true");
});
