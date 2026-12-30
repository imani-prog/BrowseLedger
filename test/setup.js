// Shared Vitest setup.
// jest-dom's matchers only make sense where a DOM exists, so they are loaded
// lazily; plain node-environment suites skip them entirely.
if (typeof document !== "undefined") {
  await import("@testing-library/jest-dom/vitest");
}
