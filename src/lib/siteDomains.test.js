import assert from "node:assert/strict";
import { test } from "vitest";
import {
  getActivitySiteDomain,
  getSiteDomain,
  getSiteDomainOrDefault,
  getUrlHostname
} from "./siteDomains.js";

test("subdomains are grouped into registrable eTLD+1 sites", () => {
  assert.equal(getSiteDomain("https://mail.google.com/mail/u/0"), "google.com");
  assert.equal(getSiteDomain("https://docs.google.com/document/d/1"), "google.com");
  assert.equal(getSiteDomain("https://www.google.co.uk/search"), "google.co.uk");
  assert.equal(getSiteDomain("https://a.b.example.com/path"), "example.com");
  assert.equal(getUrlHostname("https://www.example.com./path"), "www.example.com");
});

test("private suffixes keep separate hosted sites", () => {
  assert.equal(getSiteDomain("https://alice.github.io/project"), "alice.github.io");
  assert.equal(getSiteDomain("https://bob.github.io/blog"), "bob.github.io");
  assert.equal(getSiteDomain("https://www.alice.github.io/project"), "alice.github.io");
});

test("IP addresses, localhost and unknown suffixes fall back to the hostname", () => {
  assert.equal(getSiteDomain("http://127.0.0.1:5173/"), "127.0.0.1");
  assert.equal(getSiteDomain("http://localhost:3000/"), "localhost");
  assert.equal(getSiteDomain("https://internal.corp/path"), "internal.corp");
  assert.equal(getSiteDomain("https://www.com/"), "www.com");
  assert.equal(getSiteDomain("chrome://extensions"), null);
  assert.equal(getSiteDomainOrDefault("about:blank"), "Unknown site");
});

test("activity records resolve a site from their URL or stored domain", () => {
  assert.equal(getActivitySiteDomain({ domain: "mail.google.com" }), "google.com");
  assert.equal(getActivitySiteDomain({ domain: "google.com", url: "https://docs.google.com/x" }), "google.com");
  assert.equal(getActivitySiteDomain({ domain: "Unknown site" }), "Unknown site");
});
