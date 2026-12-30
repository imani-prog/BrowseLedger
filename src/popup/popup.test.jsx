// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";

// The popup mounts itself into #root as an import side effect, so each test
// re-imports the module against a fresh DOM. createRoot is wrapped so the
// previous instance can be unmounted between tests.
vi.mock("react-dom/client", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, createRoot: vi.fn(actual.createRoot) };
});

vi.mock("../lib/db.js", () => ({
  getActivityRecordsInRange: vi.fn(),
  getRequestsSummary: vi.fn(),
  getSettings: vi.fn(),
  updateSettings: vi.fn()
}));

const DEFAULT_SETTINGS = { trackingEnabled: true, excludedDomains: [], retentionDays: 365, theme: "light" };

function createChrome() {
  const changeListeners = new Set();
  return {
    storage: {
      onChanged: {
        addListener: (fn) => changeListeners.add(fn),
        removeListener: (fn) => changeListeners.delete(fn)
      }
    },
    tabs: { create: vi.fn() },
    runtime: { getURL: (path) => `chrome-extension://browseledger-test/${path}` },
    __emitChange(changes, areaName = "local") {
      for (const fn of changeListeners) fn(changes, areaName);
    }
  };
}

function activityRecord(partial = {}) {
  return {
    id: 1,
    tabId: 5,
    windowId: 1,
    domain: "example.com",
    url: "https://www.example.com/",
    title: "Example",
    startedAt: Date.now() - 1_000,
    endedAt: Date.now(),
    durationSeconds: 60,
    source: "active-tab",
    ...partial
  };
}

let chromeApi;
let lastCreateRoot = null;

async function mountPopup(setup = () => {}) {
  // Tear down the previous instance, then start from a clean module graph.
  lastCreateRoot?.mock.results.at(-1)?.value?.unmount();
  vi.resetModules();

  document.body.innerHTML = '<div id="root"></div>';
  chromeApi = createChrome();
  globalThis.chrome = chromeApi;

  const db = await import("../lib/db.js");
  db.getActivityRecordsInRange.mockResolvedValue([activityRecord()]);
  db.getRequestsSummary.mockResolvedValue({ totalRequests: 42, totalBytes: 2048 });
  db.getSettings.mockResolvedValue({ ...DEFAULT_SETTINGS });
  db.updateSettings.mockImplementation(async (update) => ({
    ...DEFAULT_SETTINGS,
    ...(typeof update === "function" ? update(DEFAULT_SETTINGS) : update)
  }));
  setup(db);

  const client = await import("react-dom/client");
  lastCreateRoot = client.createRoot;

  await import("./popup.jsx");
  await waitFor(() => expect(screen.getByText("BrowseLedger")).toBeInTheDocument());
  return db;
}

test("the popup queries only today and renders the summary", async () => {
  const db = await mountPopup();

  await waitFor(() => expect(db.getActivityRecordsInRange).toHaveBeenCalled());
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const tomorrowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  expect(db.getActivityRecordsInRange.mock.calls[0]).toEqual([todayStart, tomorrowStart]);
  expect(db.getRequestsSummary.mock.calls[0]).toEqual([todayStart, tomorrowStart]);

  await screen.findByText("42");
  expect(screen.getByText("example.com")).toBeInTheDocument();
  expect(screen.getByText("Tracking is on")).toBeInTheDocument();
  expect(screen.getByText("1m 0s")).toBeInTheDocument();
});

test("a failed load surfaces as an assertive error", async () => {
  await mountPopup((db) => {
    db.getActivityRecordsInRange.mockRejectedValue(new Error("storage unavailable"));
  });

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Could not load summary: storage unavailable");
});

test("pausing tracking applies optimistically and confirms on success", async () => {
  await mountPopup();

  fireEvent.click(await screen.findByRole("button", { name: "Pause tracking" }));

  // Optimistic state flips before the write resolves.
  expect(screen.getByText("Tracking is paused")).toBeInTheDocument();

  await screen.findByText("Tracking paused.");
  expect(screen.getByText("Tracking paused.")).toHaveAttribute("role", "status");
});

test("a rejected settings write rolls back and reports the failure", async () => {
  await mountPopup((db) => {
    db.updateSettings.mockRejectedValue(new Error("quota exceeded"));
  });

  fireEvent.click(await screen.findByRole("button", { name: "Pause tracking" }));

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Could not update tracking: quota exceeded");
  // Rolled back to the persisted state rather than staying on the optimistic one.
  expect(screen.getByText("Tracking is on")).toBeInTheDocument();
});

test("the theme toggle switches mode and confirms it", async () => {
  await mountPopup();

  fireEvent.click(await screen.findByRole("button", { name: "Switch to dark mode" }));

  await screen.findByText("Dark mode enabled.");
  expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeInTheDocument();
  expect(document.getElementById("root").firstChild).toHaveAttribute("data-theme", "dark");
});

test("storage changes from another view update the popup live", async () => {
  await mountPopup();

  chromeApi.__emitChange({
    browseledgerSettings: { newValue: { ...DEFAULT_SETTINGS, trackingEnabled: false, theme: "dark" } }
  });

  await screen.findByText("Tracking is paused");
  expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeInTheDocument();
});

test("opening the dashboard creates a new tab with the extension page", async () => {
  await mountPopup();

  fireEvent.click(await screen.findByRole("button", { name: /Open full dashboard/ }));

  expect(chromeApi.tabs.create).toHaveBeenCalledWith({
    url: "chrome-extension://browseledger-test/index.html"
  });
});
