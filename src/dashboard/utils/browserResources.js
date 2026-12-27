export const TAB_MEASUREMENT_TIMEOUT_MS = 5000;
export const TAB_MEASUREMENT_TIMEOUT_MESSAGE = "Tab measurement timed out.";

export function withTimeout(promise, timeoutMs, message) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

export function getMeasurementFailure(error) {
  const message = error?.message || String(error);
  if (message === TAB_MEASUREMENT_TIMEOUT_MESSAGE) {
    return { status: "timed-out", statusMessage: "No response in 5 seconds. Retry after the page loads." };
  }
  if (/cannot access|permission|restricted|cannot be scripted|not allowed/i.test(message)) {
    return { status: "restricted", statusMessage: "The browser blocked tab access." };
  }
  return { status: "failed", statusMessage: message || "The heap check failed unexpectedly." };
}
