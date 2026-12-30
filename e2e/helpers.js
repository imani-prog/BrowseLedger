import { chromium } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const extensionPath = path.resolve("dist");

/**
 * Launch Chromium (new headless, full browser — the headless shell does not
 * support extensions) with the production build loaded unpacked.
 * Returns the persistent context; callers must close it.
 */
export async function launchWithExtension() {
  const userDataDir = await mkdtemp(path.join(tmpdir(), "browseledger-e2e-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--no-sandbox",
      "--disable-dev-shm-usage"
    ]
  });
  return context;
}

/** Wait for the MV3 background service worker and return its extension id. */
export async function getExtensionId(context) {
  let [serviceWorker] = context.serviceWorkers();
  if (!serviceWorker) {
    serviceWorker = await context.waitForEvent("serviceworker", { timeout: 20_000 });
  }
  return new URL(serviceWorker.url()).host;
}

/** Collect console errors and page errors so tests can assert a clean run. */
export function trackErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
}
