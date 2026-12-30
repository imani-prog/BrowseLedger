import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    // Most suites exercise pure logic or IndexedDB against fake-indexeddb and
    // do not need a DOM. Component suites opt into jsdom with the
    // `@vitest-environment jsdom` docblock at the top of the file.
    environment: "node",
    setupFiles: ["./test/setup.js"],
    include: ["src/**/*.test.{js,jsx}", "test/**/*.test.{js,jsx}"],
    exclude: ["node_modules/**", "dist/**", "e2e/**"],
    restoreMocks: true,
    clearMocks: true,
    coverage: {
      provider: "v8",
      reportsDirectory: "coverage",
      include: ["src/**/*.{js,jsx}"],
      exclude: [
        "src/**/*.test.{js,jsx}",
        // Entry points only mount a root component.
        "src/main.jsx",
        "src/popup/popup.jsx",
        "src/dashboard/pages/*.jsx"
      ],
      reporter: ["text", "html", "lcov"]
    }
  }
});
