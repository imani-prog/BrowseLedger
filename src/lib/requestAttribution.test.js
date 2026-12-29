import assert from "node:assert/strict";
import test from "node:test";
import {
  getRequestPageDomain,
  getRequestPageUrl,
  getRequestParty,
  matchesRequestFilters,
  normalizeRequestDomain
} from "./requestAttribution.js";

test("request attribution prefers documentUrl and normalizes www", () => {
  const record = {
    url: "https://cdn.example.net/app.js",
    documentUrl: "https://www.example.com/articles/one",
    initiator: "https://example.com"
  };

  assert.equal(getRequestPageUrl(record), record.documentUrl);
  assert.equal(getRequestPageDomain(record), "example.com");
  assert.equal(getRequestParty(record), "third-party");
});

test("main-frame, initiator, tabUrl, pageUrl, and legacy page fallbacks", () => {
  assert.equal(getRequestPageDomain({
    url: "https://www.example.com/start",
    resourceType: "main_frame",
    frameId: 0
  }), "example.com");
  assert.equal(getRequestParty({
    url: "https://example.com/",
    resourceType: "main_frame",
    frameId: 0
  }), "first-party");

  assert.equal(getRequestPageDomain({
    url: "https://example.com/script.js",
    initiator: "https://www.example.com"
  }), "example.com");
  assert.equal(getRequestParty({
    url: "https://example.com/script.js",
    initiator: "https://www.example.com"
  }), "first-party");

  assert.equal(getRequestPageDomain({
    url: "https://cdn.example.net/image.png",
    tabUrl: "https://www.example.com/page"
  }), "example.com");
  assert.equal(getRequestParty({
    url: "https://cdn.example.net/image.png",
    tabUrl: "https://www.example.com/page"
  }), "third-party");

  assert.equal(getRequestPageDomain({
    url: "https://example.com/script.js",
    pageUrl: "https://other.example/page"
  }), "other.example");
});

test("subresources in frame zero do not use their own URL as their page", () => {
  const record = {
    url: "https://cdn.example.net/image.png",
    resourceType: "image",
    frameId: 0
  };
  assert.equal(getRequestPageDomain(record), null);
  assert.equal(getRequestParty(record), "unknown");
});

test("legacy records without page metadata remain unknown", () => {
  const record = { url: "https://example.com/legacy.js" };
  assert.equal(getRequestPageDomain(record), null);
  assert.equal(getRequestParty(record), "unknown");
});

test("non-http URLs do not produce a page domain", () => {
  assert.equal(getRequestPageDomain({
    url: "https://example.com/script.js",
    documentUrl: "about:blank"
  }), null);
});

test("request filters match normalized domains and party", () => {
  const record = {
    url: "https://cdn.example.net/app.js",
    documentUrl: "https://www.example.com/articles/one",
    tabId: 12
  };
  assert.equal(normalizeRequestDomain("https://www.example.com/path"), "example.com");
  assert.equal(normalizeRequestDomain("example.com"), "example.com");
  assert.equal(normalizeRequestDomain("*.example.com"), "example.com");

  assert.equal(matchesRequestFilters(record, {
    party: "third-party",
    pageDomain: "example.com",
    requestDomain: "cdn.example.net",
    tabId: 12
  }), true);
  assert.equal(matchesRequestFilters(record, { party: "first-party" }), false);
  assert.equal(matchesRequestFilters(record, { pageDomain: "other.example" }), false);
  assert.equal(matchesRequestFilters(record, { tabId: 11 }), false);
  assert.equal(matchesRequestFilters({ ...record, error: "blocked" }, {}), false);
});
