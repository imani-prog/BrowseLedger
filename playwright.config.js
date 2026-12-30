import { defineConfig } from "@playwright/test";

// End-to-end smoke tests run against the production build (`npm run build`
// first — see the `test:e2e` script) with the extension loaded unpacked.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    trace: "retain-on-failure"
  }
});
