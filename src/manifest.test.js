import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(ROOT, "public", "manifest.json"), "utf8"));

const FORBIDDEN_PERMISSIONS = ["history", "webNavigation", "tabs"];

/** Each granted permission must be referenced by real code. */
const PERMISSION_EVIDENCE = {
  idle: "chrome.idle",
  scripting: "chrome.scripting",
  favicon: "_favicon",
  storage: "chrome.storage",
  alarms: "chrome.alarms",
  webRequest: "chrome.webRequest"
};

const HOST_PERMISSIONS = ["http://*/*", "https://*/*"];

function walk(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(path));
    // Evidence must come from shipped code, not from this file or its siblings.
    else if (/\.(js|jsx)$/.test(entry.name) && !/\.test\.(js|jsx)$/.test(entry.name)) files.push(path);
  }
  return files;
}

const source = walk(join(ROOT, "src"))
  .map((file) => readFileSync(file, "utf8"))
  .join("\n");

test("the manifest declares no unused or over-broad permissions", () => {
  for (const permission of FORBIDDEN_PERMISSIONS) {
    assert.ok(
      !manifest.permissions?.includes(permission),
      `the "${permission}" permission is not used anywhere in src/ and must not be requested`
    );
    assert.ok(!manifest.optional_permissions?.includes(permission));
  }
  assert.deepEqual(
    manifest.permissions?.filter((permission) => !(permission in PERMISSION_EVIDENCE)),
    [],
    "every requested permission needs an entry in PERMISSION_EVIDENCE so this test keeps it honest"
  );
});

test("every requested permission is actually used by the source", () => {
  for (const [permission, token] of Object.entries(PERMISSION_EVIDENCE)) {
    assert.ok(manifest.permissions.includes(permission), `expected "${permission}" to be requested`);
    assert.ok(source.includes(token), `the "${permission}" permission is requested but ${token} never appears in src/`);
  }
});

test("host access is limited to http and https", () => {
  assert.deepEqual(manifest.host_permissions, HOST_PERMISSIONS);
  assert.ok(
    !JSON.stringify(manifest.host_permissions).includes("<all_urls>"),
    "<all_urls> would grant file://, ftp:// and other schemes the extension never reads"
  );
  assert.ok(source.includes('urls: ["http://*/*", "https://*/*"]'), "webRequest listeners should match the declared host patterns");
  assert.ok(!source.includes("<all_urls>"), "no webRequest listener should still filter on <all_urls>");
});

test("minimum_chrome_version covers the APIs the code depends on", () => {
  const declared = manifest.minimum_chrome_version;
  assert.ok(declared, "minimum_chrome_version must be declared");
  assert.ok(
    Number(declared.split(".")[0]) >= 102,
    "chrome.storage.session and scripting world MAIN need Chrome 102"
  );
  assert.ok(source.includes("chrome.storage.session"), "expected chrome.storage.session usage to justify the floor");
  assert.ok(source.includes('world: "MAIN"'), "expected a world MAIN injection to justify the floor");
});

test("the manifest keeps only the supported MV3 fields", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background?.type, "module");
  assert.ok(!("content_scripts" in manifest), "the extension injects on demand instead of declaring content scripts");
  assert.ok(!("incognito" in manifest), "incognito must stay an explicit, deliberate decision");
});
