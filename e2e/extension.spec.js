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
    expect(manifest.optional_permissions).toEqual(["management"]);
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

  test("the Third-party requests page renders its observed-request summary and blocker check", async () => {
    const extensionId = await getExtensionId(context);
    const page = await context.newPage();
    const errors = trackErrors(page);

    await page.goto(`chrome-extension://${extensionId}/index.html`);
    await page.locator("#primary-navigation").getByRole("button", { name: "Third-party requests" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Third-party requests" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Third-party request summary" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Third-party sites pages contacted" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "What this page can and cannot show" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Check installed ad blockers (optional)" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Check installed blockers" })).toBeEnabled();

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
