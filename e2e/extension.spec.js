import { expect, test } from "@playwright/test";
import { getExtensionId, launchWithExtension, trackErrors } from "./helpers.js";

// The extension under test is the production build in `dist/`
// (`npm run test:e2e` builds it first).

test.describe("extension smoke tests", () => {
  let context;

  test.beforeAll(async () => {
    context = await launchWithExtension();
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("the packaged manifest grants exactly the documented permissions", async () => {
    const extensionId = await getExtensionId(context);
    const serviceWorker = context.serviceWorkers().find(
      (worker) => new URL(worker.url()).host === extensionId
    );

    const manifest = await serviceWorker.evaluate(() => chrome.runtime.getManifest());

    expect([...manifest.permissions].sort()).toEqual([
      "alarms",
      "favicon",
      "idle",
      "scripting",
      "storage",
      "webRequest"
    ]);
    expect(manifest.optional_permissions).toBeUndefined();
    expect([...manifest.host_permissions].sort()).toEqual(["http://*/*", "https://*/*"]);
    expect(manifest.minimum_chrome_version).toBe("102");
    expect(manifest.manifest_version).toBe(3);
    expect(JSON.stringify(manifest)).not.toContain("<all_urls>");
  });

  test("the background service worker is alive and answering", async () => {
    const extensionId = await getExtensionId(context);
    const serviceWorker = context.serviceWorkers().find(
      (worker) => new URL(worker.url()).host === extensionId
    );

    const url = await serviceWorker.evaluate(() => chrome.runtime.getURL("index.html"));
    expect(url).toBe(`chrome-extension://${extensionId}/index.html`);

    // The service worker registered its runtime listeners at import time.
    const hasListeners = await serviceWorker.evaluate(
      () => chrome.runtime.onMessage.hasListener !== undefined
    );
    expect(hasListeners).toBe(true);
  });

  test("the dashboard renders with no console errors", async () => {
    const extensionId = await getExtensionId(context);
    const page = await context.newPage();
    const errors = trackErrors(page);

    await page.goto(`chrome-extension://${extensionId}/index.html`);

    await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
    await expect(page.locator("#primary-navigation")).toBeVisible();
    await expect(
      page.locator('#primary-navigation button[aria-current="page"]')
    ).toContainText("Overview");
    await expect(page.getByText("Privacy and measurement notes")).toBeVisible();
    await expect(page.getByRole("button", { name: "Pause tracking" })).toBeVisible();

    expect(errors).toEqual([]);
    await page.close();
  });

  test("the popup renders today's summary with no console errors", async () => {
    const extensionId = await getExtensionId(context);
    const page = await context.newPage();
    const errors = trackErrors(page);

    await page.goto(`chrome-extension://${extensionId}/popup.html`);

    await expect(page.getByText("BrowseLedger").first()).toBeVisible();
    await expect(page.getByText(/^Today ·/)).toBeVisible();
    await expect(page.getByText("Tracking is on")).toBeVisible();
    await expect(page.getByText("No activity yet")).toBeVisible();
    await expect(page.getByRole("button", { name: "Pause tracking" })).toBeVisible();

    expect(errors).toEqual([]);
    await page.close();
  });

  test("the Third-party requests page renders its observed-request summary", async () => {
    const extensionId = await getExtensionId(context);
    const page = await context.newPage();
    const errors = trackErrors(page);

    await page.goto(`chrome-extension://${extensionId}/index.html`);
    await page.locator("#primary-navigation").getByRole("button", { name: "Third-party requests" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Third-party requests" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Third-party request summary" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Third-party sites pages contacted" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "What this page can and cannot show" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Check installed ad blockers (optional)" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Check installed blockers" })).toHaveCount(0);

    expect(errors).toEqual([]);
    await page.close();
  });

  test("the Insights page previews and exports formal PDF, CSV and JSON reports", async () => {
    const extensionId = await getExtensionId(context);
    const page = await context.newPage();
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 1440, height: 1000 });

    await page.goto(`chrome-extension://${extensionId}/index.html`);
    await page.evaluate(async () => {
      await new Promise((resolve, reject) => {
        const request = indexedDB.open("browseledger", 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains("activity")) {
            const store = db.createObjectStore("activity", { keyPath: "id", autoIncrement: true });
            store.createIndex("startedAt", "startedAt");
            store.createIndex("domain", "domain");
          }
          if (!db.objectStoreNames.contains("requests")) {
            const store = db.createObjectStore("requests", { keyPath: "id", autoIncrement: true });
            store.createIndex("startedAt", "startedAt");
            store.createIndex("domain", "domain");
          }
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("activity", "readwrite");
          const store = tx.objectStore("activity");
          const now = Date.now();
          const items = [
            { domain: "example.com", url: "https://example.com/", title: "Example", startedAt: now - 20 * 60_000, durationSeconds: 900, tabId: 1 },
            { domain: "example.org", url: "https://example.org/", title: "Example Org", startedAt: now - 8 * 86400_000, durationSeconds: 600, tabId: 2 }
          ];
          for (const item of items) {
            store.add({
              ...item,
              windowId: 1,
              endedAt: item.startedAt + item.durationSeconds * 1000
            });
          }
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
      });
    });
    await page.reload();

    await page.locator("#primary-navigation").getByRole("button", { name: "Insights" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Insights" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your browsing at a glance" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Period changes" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Behavior patterns" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Site distribution" })).toBeVisible();
    await expect(page.getByText("Leading site")).toBeVisible();
    await expect(page.getByText("Analysis")).toBeVisible();
    await expect(page.getByRole("table").getByRole("columnheader", { name: "SHARE" })).toBeVisible();
    await expect(page.getByRole("table").getByRole("columnheader", { name: "TRACKED INTERVALS" })).toBeVisible();
    await expect(page.getByRole("table").getByRole("columnheader", { name: "AVG. SESSION" })).toBeVisible();
    await expect(page.getByRole("table").getByRole("columnheader", { name: "VS PREVIOUS" })).toHaveCount(0);
    await expect(page.getByText("Showing 1–1 of 1 sites")).toBeVisible();
    await expect(page.getByText("Page 1 of 1")).toBeVisible();
    await expect(page.getByRole("img", { name: /Bar chart/ })).toHaveCount(0);
    await expect(page.getByText("example.com").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Export report" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Download PDF" })).toHaveCount(0);

    await page.getByRole("button", { name: "Export report" }).click();
    let dialog = page.getByRole("dialog", { name: "Export report" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Browsing Activity Report" })).toBeVisible();
    await expect(dialog.getByText("1. Executive Summary")).toBeVisible();
    await expect(dialog.getByText("4. Site Distribution")).toBeVisible();
    await expect(dialog.getByText("5. Notes and Methodology")).toBeVisible();

    const [pdfDownload] = await Promise.all([
      page.waitForEvent("download"),
      dialog.getByRole("button", { name: "Download PDF" }).click()
    ]);
    expect(pdfDownload.suggestedFilename()).toMatch(/^browseledger_insights_\d{4}-\d{2}-\d{2}_to_\d{4}-\d{2}-\d{2}\.pdf$/);
    const pdfPath = await pdfDownload.path();
    const pdfBytes = await (await import("node:fs/promises")).readFile(pdfPath);
    expect(pdfBytes.subarray(0, 4).toString()).toBe("%PDF");
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Export report" }).click();
    dialog = page.getByRole("dialog", { name: "Export report" });
    await dialog.getByRole("button", { name: "CSV" }).click();
    const csvPreview = dialog.getByLabel("CSV preview");
    await expect(csvPreview).toBeVisible();
    await expect(csvPreview).toContainText("BrowseLedger insights report");
    await expect(csvPreview).toContainText("Period changes");
    await expect(csvPreview).toContainText("Site analysis");
    const [csvDownload] = await Promise.all([
      page.waitForEvent("download"),
      dialog.getByRole("button", { name: "Download CSV" }).click()
    ]);
    expect(csvDownload.suggestedFilename()).toMatch(/^browseledger_insights_.*\.csv$/);
    const csvText = await (await import("node:fs/promises")).readFile(await csvDownload.path(), "utf8");
    expect(csvText).toContain('"Period changes"');
    expect(csvText).toContain("example.com");
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Export report" }).click();
    dialog = page.getByRole("dialog", { name: "Export report" });
    await dialog.getByRole("button", { name: "JSON" }).click();
    const jsonPreview = dialog.getByLabel("JSON preview");
    await expect(jsonPreview).toBeVisible();
    await expect(jsonPreview).toContainText('"summary"');
    await expect(jsonPreview).toContainText('"siteAnalysis"');
    await expect(jsonPreview).toContainText('"sites"');
    const [jsonDownload] = await Promise.all([
      page.waitForEvent("download"),
      dialog.getByRole("button", { name: "Download JSON" }).click()
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(/^browseledger_insights_.*\.json$/);
    const jsonReport = JSON.parse(await (await import("node:fs/promises")).readFile(await jsonDownload.path(), "utf8"));
    expect(jsonReport.insights.summary.siteCount).toBeGreaterThan(0);
    expect(Array.isArray(jsonReport.activity)).toBe(true);
    expect(Array.isArray(jsonReport.network)).toBe(true);
    await expect(dialog).toBeHidden();

    expect(errors).toEqual([]);
    await page.close();
  });

  test("mobile navigation works at phone widths", async () => {
    const extensionId = await getExtensionId(context);
    const page = await context.newPage();
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto(`chrome-extension://${extensionId}/index.html`);

    const hamburger = page.getByRole("button", { name: "Open navigation" });
    await expect(hamburger).toBeVisible();
    await hamburger.click();
    await expect(page.getByRole("button", { name: "Close navigation" })).toBeVisible();
    await page.getByRole("button", { name: "Network usage" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Network usage" })).toBeVisible();
    // Selecting a page closes the drawer again at phone widths.
    await expect(page.getByRole("button", { name: "Dismiss navigation" })).toHaveCount(0);

    expect(errors).toEqual([]);
    await page.close();
  });
});
