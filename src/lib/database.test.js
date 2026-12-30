import { afterEach, beforeEach, expect, test } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import {
  ACTIVITY_STORE,
  DB_NAME,
  DB_VERSION,
  REQUEST_STORE,
  deleteRecordsBefore,
  ensureDatabaseSchema,
  openDatabase
} from "./database.js";
import { readStore, writeStore } from "../../test/helpers/fakeChrome.js";

const dbModule = { openDatabase };

let factory;
let previousIndexedDB;
let previousKeyRange;

beforeEach(() => {
  factory = new IDBFactory();
  previousIndexedDB = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  previousKeyRange = Object.getOwnPropertyDescriptor(globalThis, "IDBKeyRange");
  globalThis.indexedDB = factory;
  globalThis.IDBKeyRange = IDBKeyRange;
});

afterEach(() => {
  if (previousIndexedDB) Object.defineProperty(globalThis, "indexedDB", previousIndexedDB);
  else delete globalThis.indexedDB;
  if (previousKeyRange) Object.defineProperty(globalThis, "IDBKeyRange", previousKeyRange);
  else delete globalThis.IDBKeyRange;
});

function openAtVersion(version) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, version);
    request.onupgradeneeded = () => ensureDatabaseSchema(request.result);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

test("opening the database creates both stores with their indexes", async () => {
  const db = await openDatabase();

  expect(db.name).toBe(DB_NAME);
  expect(db.version).toBe(DB_VERSION);
  expect([...db.objectStoreNames]).toEqual([ACTIVITY_STORE, REQUEST_STORE]);

  for (const storeName of [ACTIVITY_STORE, REQUEST_STORE]) {
    const indexes = [...db.transaction(storeName, "readonly").objectStore(storeName).indexNames];
    expect(indexes, `${storeName} indexes`).toEqual(expect.arrayContaining(["startedAt", "domain"]));
  }
  db.close();
});

test("applying the schema twice does not duplicate or reset stores", async () => {
  const db = await openDatabase();
  await writeStore(dbModule, ACTIVITY_STORE, [
    { domain: "example.com", startedAt: 1000, durationSeconds: 5 }
  ]);

  expect(() => ensureDatabaseSchema(db)).not.toThrow();
  expect([...db.objectStoreNames]).toEqual([ACTIVITY_STORE, REQUEST_STORE]);

  const records = await readStore(dbModule, ACTIVITY_STORE);
  expect(records).toHaveLength(1);
  db.close();
});

test("a newer writer triggers versionchange, which closes the connection and notifies", async () => {
  let notified = false;
  const db = await openDatabase({ onVersionChange: () => { notified = true; } });

  const newer = await openAtVersion(DB_VERSION + 1);
  expect(notified).toBe(true);
  expect(() => db.transaction(ACTIVITY_STORE)).toThrow();
  newer.close();
});

test("opening fails clearly when the stored database is newer than this build", async () => {
  const newer = await openAtVersion(DB_VERSION + 1);
  newer.close();

  await expect(openDatabase()).rejects.toThrow();
});

test("records without a startedAt value are not indexed for retention cleanup", async () => {
  await writeStore(dbModule, ACTIVITY_STORE, [
    { domain: "unindexed.example", durationSeconds: 5 },
    { domain: "old.example", startedAt: 1_000, durationSeconds: 5 },
    { domain: "new.example", startedAt: 9_000, durationSeconds: 5 }
  ]);

  await deleteRecordsBefore(5_000);

  const remaining = await readStore(dbModule, ACTIVITY_STORE);
  // Documents a real limitation: IndexedDB cannot index `undefined`, so a
  // record saved without `startedAt` is invisible to retention cleanup.
  expect(remaining.map((record) => record.domain).sort()).toEqual(["new.example", "unindexed.example"]);
});

test("retention cleanup deletes only records strictly older than the cutoff in both stores", async () => {
  await writeStore(dbModule, ACTIVITY_STORE, [
    { domain: "old", startedAt: 1_000 },
    { domain: "boundary", startedAt: 5_000 },
    { domain: "new", startedAt: 9_000 }
  ]);
  await writeStore(dbModule, REQUEST_STORE, [
    { domain: "old", url: "https://old.example/a", startedAt: 1_000 },
    { domain: "new", url: "https://new.example/a", startedAt: 9_000 }
  ]);

  await deleteRecordsBefore(5_000);

  expect((await readStore(dbModule, ACTIVITY_STORE)).map((r) => r.domain)).toEqual(["boundary", "new"]);
  expect((await readStore(dbModule, REQUEST_STORE)).map((r) => r.domain)).toEqual(["new"]);
});

test("retention cleanup rejects an invalid cutoff instead of deleting everything", async () => {
  await writeStore(dbModule, ACTIVITY_STORE, [{ domain: "keep.example", startedAt: 1 }]);

  await expect(deleteRecordsBefore(Number.NaN)).rejects.toThrow(/valid retention cutoff/);
  await expect(deleteRecordsBefore(Infinity)).rejects.toThrow(/valid retention cutoff/);
  expect(await readStore(dbModule, ACTIVITY_STORE)).toHaveLength(1);
});

test("the schema survives close and reopen without losing data", async () => {
  await writeStore(dbModule, REQUEST_STORE, [
    { domain: "example.com", url: "https://example.com/a", startedAt: 1_500, bytes: 42 }
  ]);

  const reopened = await openDatabase();
  expect([...reopened.objectStoreNames]).toEqual([ACTIVITY_STORE, REQUEST_STORE]);
  reopened.close();

  const records = await readStore(dbModule, REQUEST_STORE);
  expect(records).toHaveLength(1);
  expect(records[0].bytes).toBe(42);
});
