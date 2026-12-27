import { isClientBlockedRequest } from "../dashboardUtils.js";

export function estimateBlockedSavings(requests) {
  const samplesByType = new Map();
  const blockedRequests = requests.filter(isClientBlockedRequest);

  requests.forEach((request) => {
    if (request.error || !request.resourceType) return;
    const sample = samplesByType.get(request.resourceType) || {
      byteTotal: 0,
      byteSamples: 0,
      durationTotal: 0,
      durationSamples: 0
    };
    if (Number.isFinite(request.bytes) && request.bytes > 0) {
      sample.byteTotal += request.bytes;
      sample.byteSamples += 1;
    }
    if (Number.isFinite(request.durationMs) && request.durationMs > 0) {
      sample.durationTotal += request.durationMs;
      sample.durationSamples += 1;
    }
    samplesByType.set(request.resourceType, sample);
  });

  return blockedRequests.reduce((estimate, request) => {
    const sample = samplesByType.get(request.resourceType);
    if (!sample) return estimate;
    if (sample.byteSamples) {
      estimate.bytes += sample.byteTotal / sample.byteSamples;
      estimate.byteRequests += 1;
    }
    if (sample.durationSamples) {
      estimate.durationMs += sample.durationTotal / sample.durationSamples;
      estimate.durationRequests += 1;
    }
    return estimate;
  }, { bytes: 0, byteRequests: 0, durationMs: 0, durationRequests: 0 });
}
