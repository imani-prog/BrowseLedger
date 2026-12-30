/**
 * An in-memory Chrome extension API sufficient to load and drive
 * `src/background/background.js` outside of Chromium.
 *
 * The background service worker registers its listeners as a side effect of
 * importing the module, so a test installs this fake on `globalThis`, imports
 * the module fresh (after `vi.resetModules()`) and then emits events through
 * the helpers below.
 */

const SESSION_KEY = "browseledgerActiveSession";

function deferredCallback() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

export function createFakeChrome({
  local = {},
  session = {},
  idleState = "active",
  tabs = [],
  focusedWindow = { id: 1, focused: true },
  alarms = {}
} = {}) {
  const state = {
    local: new Map(Object.entries(local)),
    session: new Map(Object.entries(session)),
    idleState,
    tabs: tabs.map((tab) => ({ ...tab })),
    focusedWindow: { ...focusedWindow },
    alarms: new Map(Object.entries(alarms)),
    detectionInterval: null,
    badges: [],
    lastError: undefined,
    nextTabId: 1000
  };

  const listeners = new Map();

  function event(name) {
    return {
      addListener(fn) {
        if (!listeners.has(name)) listeners.set(name, []);
        listeners.get(name).push(fn);
      },
      removeListener(fn) {
        listeners.set(name, (listeners.get(name) || []).filter((item) => item !== fn));
      },
      hasListener(fn) {
        return (listeners.get(name) || []).includes(fn);
      }
    };
  }

  function emit(name, ...args) {
    return (listeners.get(name) || []).map((fn) => fn(...args));
  }

  function notifyChanged(changes, areaName) {
    for (const fn of listeners.get("onChanged") || []) fn(changes, areaName);
  }

  function readStorage(map, key, callback) {
    const result = {};
    if (typeof key === "string") {
      if (map.has(key)) result[key] = map.get(key);
    } else if (Array.isArray(key)) {
      for (const item of key) if (map.has(item)) result[item] = map.get(item);
    } else if (key && typeof key === "object") {
      for (const item of Object.keys(key)) result[item] = map.has(item) ? map.get(item) : key[item];
    }
    queueMicrotask(() => callback?.(result));
  }

  function writeStorage(map, areaName, items, callback) {
    const changes = {};
    for (const [name, value] of Object.entries(items)) {
      changes[name] = { oldValue: map.get(name), newValue: value };
      map.set(name, value);
    }
    queueMicrotask(() => {
      notifyChanged(changes, areaName);
      callback?.();
    });
  }

  function removeStorage(map, areaName, keys, callback) {
    const list = Array.isArray(keys) ? keys : [keys];
    const changes = {};
    for (const name of list) {
      if (!map.has(name)) continue;
      changes[name] = { oldValue: map.get(name), newValue: undefined };
      map.delete(name);
    }
    queueMicrotask(() => {
      if (Object.keys(changes).length) notifyChanged(changes, areaName);
      callback?.();
    });
  }

  const chrome = {
    runtime: {
      get lastError() { return state.lastError; },
      onStartup: event("onStartup"),
      onInstalled: event("onInstalled"),
      onMessage: event("onMessage"),
      getURL: (path) => `chrome-extension://browseledger-test/${String(path).replace(/^\//, "")}`,
      sendMessage(message, callback) {
        const responses = [];
        const sendResponse = (response) => responses.push(response);
        for (const fn of listeners.get("onMessage") || []) fn(message, {}, sendResponse);
        queueMicrotask(() => {
          if (responses.length) callback?.(responses[0]);
          else {
            state.lastError = { message: "Receiving end does not exist." };
            callback?.(undefined);
            state.lastError = undefined;
          }
        });
      }
    },
    storage: {
      local: {
        get: (key, callback) => readStorage(state.local, key, callback),
        set: (items, callback) => writeStorage(state.local, "local", items, callback),
        remove: (keys, callback) => removeStorage(state.local, "local", keys, callback)
      },
      session: {
        get: (key, callback) => readStorage(state.session, key, callback),
        set: (items) => new Promise((resolve) => writeStorage(state.session, "session", items, resolve)),
        remove: (keys) => new Promise((resolve) => removeStorage(state.session, "session", keys, resolve))
      },
      onChanged: event("onChanged")
    },
    idle: {
      setDetectionInterval: (seconds) => { state.detectionInterval = seconds; },
      queryState: (interval, callback) => queueMicrotask(() => callback(state.idleState)),
      onStateChanged: event("onStateChanged")
    },
    tabs: {
      get(tabId) {
        const tab = state.tabs.find((item) => item.id === tabId);
        return tab ? Promise.resolve({ ...tab }) : Promise.reject(new Error(`No tab with id: ${tabId}.`));
      },
      query(query = {}) {
        const matches = state.tabs.filter((tab) => {
          if (query.active !== undefined && tab.active !== query.active) return false;
          if (query.windowId !== undefined && tab.windowId !== query.windowId) return false;
          return true;
        });
        return Promise.resolve(matches.map((tab) => ({ ...tab })));
      },
      create({ url } = {}) {
        const tab = { id: state.nextTabId++, url, active: true, windowId: state.focusedWindow.id, title: url };
        state.tabs.push(tab);
        return Promise.resolve({ ...tab });
      },
      onActivated: event("onActivated"),
      onUpdated: event("onUpdated"),
      onRemoved: event("onRemoved")
    },
    windows: {
      WINDOW_ID_NONE: -1,
      getLastFocused: () => Promise.resolve({ ...state.focusedWindow }),
      onFocusChanged: event("onFocusChanged")
    },
    alarms: {
      get(name, callback) {
        const alarm = state.alarms.get(name);
        queueMicrotask(() => callback(alarm ? { name, ...alarm } : undefined));
      },
      create(name, info) { state.alarms.set(name, info); },
      onAlarm: event("onAlarm")
    },
    action: {
      setBadgeText: ({ text }) => { state.badges.push(text); }
    },
    webRequest: {
      onBeforeRequest: event("onBeforeRequest"),
      onBeforeRedirect: event("onBeforeRedirect"),
      onCompleted: event("onCompleted"),
      onErrorOccurred: event("onErrorOccurred")
    },
    permissions: {
      getAll: () => Promise.resolve({ origins: [], permissions: [] })
    }
  };

  const api = {
    chrome,
    state,
    listenerNames: () => [...listeners.keys()],
    listenerCount: (name) => (listeners.get(name) || []).length,

    // --- storage -----------------------------------------------------------
    getLocal: (key) => state.local.get(key),
    setLocal: (key, value) => state.local.set(key, value),
    getSession: (key = SESSION_KEY) => state.session.get(key) ?? null,
    setSession: (value) => state.session.set(SESSION_KEY, value),

    // --- environment -------------------------------------------------------
    setIdleState: (value) => { state.idleState = value; },
    setTabs: (value) => { state.tabs = value.map((tab) => ({ ...tab })); },
    setFocusedWindow: (value) => { state.focusedWindow = { ...value }; },
    setLastError: (value) => { state.lastError = value; },

    // --- events ------------------------------------------------------------
    emitAlarm: (name) => emit("onAlarm", { name }),
    emitActivated: (tabId) => emit("onActivated", { tabId }),
    emitUpdated: (tabId, changeInfo, tab) => emit("onUpdated", tabId, changeInfo, tab),
    emitRemoved: (tabId) => {
      state.tabs = state.tabs.filter((tab) => tab.id !== tabId);
      emit("onRemoved", tabId);
    },
    emitFocusChanged: (windowId) => emit("onFocusChanged", windowId),
    emitIdleState: (value) => { state.idleState = value; emit("onStateChanged", value); },
    emitStorageChanged: (changes, areaName = "local") => notifyChanged(changes, areaName),
    emitStartup: () => emit("onStartup"),
    emitInstalled: () => emit("onInstalled"),

    /** Resolves with whatever the background service worker replies. */
    emitMessage(message) {
      const { promise, resolve } = deferredCallback();
      const sendResponse = (response) => resolve(response);
      for (const fn of listeners.get("onMessage") || []) fn(message, {}, sendResponse);
      const safety = new Promise((r) => setTimeout(() => r(null), 2000));
      return Promise.race([promise, safety]);
    },

    emitWebRequest: (name, details) => emit(name, details)
  };

  return api;
}

/** Install the fake on globalThis and return a function that removes it. */
export function installFakeChrome(options) {
  const api = createFakeChrome(options);
  const previousDescriptor = Object.getOwnPropertyDescriptor(globalThis, "chrome");
  globalThis.chrome = api.chrome;
  return {
    ...api,
    uninstall() {
      if (previousDescriptor) Object.defineProperty(globalThis, "chrome", previousDescriptor);
      else delete globalThis.chrome;
    }
  };
}

/** Poll until `predicate` returns a truthy value, then return it. */
export async function waitFor(predicate, { timeout = 4000, interval = 5, label = "condition" } = {}) {
  const startedAt = Date.now();
  let lastError = null;
  while (Date.now() - startedAt < timeout) {
    try {
      const value = await predicate();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
  if (lastError) throw lastError;
  throw new Error(`Timed out waiting for ${label}.`);
}

/** Let every queued background operation and IndexedDB transaction settle. */
export async function settleBackground(turns = 40) {
  for (let index = 0; index < turns; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

/** Read every record out of a store using the production schema/open path. */
export async function readStore(dbModule, storeName) {
  const db = await dbModule.openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, "readonly");
      const cursor = transaction.objectStore(storeName).openCursor();
      const records = [];
      cursor.onsuccess = () => {
        if (!cursor.result) {
          resolve(records);
          return;
        }
        records.push(cursor.result.value);
        cursor.result.continue();
      };
      cursor.onerror = () => reject(cursor.error);
    });
  } finally {
    db.close();
  }
}

/** Add records to a store using the production schema/open path. */
export async function writeStore(dbModule, storeName, records) {
  const db = await dbModule.openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, "readwrite");
      const store = transaction.objectStore(storeName);
      for (const record of records) store.add(record);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
