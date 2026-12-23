/**
 * Global Flow Radar V17.0 — Transactional IndexedDB Sovereign Storage Layer
 * Mirrors all personal localStorage keys into IndexedDB (`gfr_sovereign_ledger_v1`) to break
 * the 5 MB localStorage quota ceiling and provide durable, non-blocking local-first persistence.
 * Gracefully degrades to no-op in environments without IndexedDB (Node tests / private mode).
 */

import { PERSONAL_STORAGE_KEYS } from "../cryptoVault.js";

export const IDB_NAME = "gfr_sovereign_ledger_v1";
export const IDB_STORE = "kv";
export const IDB_VERSION = 1;

export function isIndexedDbAvailable() {
  return Boolean(typeof globalThis !== "undefined" && globalThis.indexedDB && typeof globalThis.indexedDB.open === "function");
}

export function openSovereignDb() {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = globalThis.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

export async function idbSet(key, value) {
  const db = await openSovereignDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put({
        key: String(key),
        value: typeof value === "string" ? value : JSON.stringify(value),
        updated_at: new Date().toISOString(),
      });
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch (_) {
      try { db.close(); } catch (__) {}
      resolve(false);
    }
  });
}

export async function idbGetAll() {
  const db = await openSovereignDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const res = Array.isArray(req.result) ? req.result : [];
        db.close();
        resolve(res);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch (_) {
      try { db.close(); } catch (__) {}
      resolve([]);
    }
  });
}

/**
 * Mirror all present whitelisted personal localStorage keys into IndexedDB in one atomic transaction.
 */
export async function mirrorLocalToIdb(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  const db = await openSovereignDb();
  if (!db || !storage) {
    return { supported: Boolean(db), mirroredCount: 0, totalBytes: 0 };
  }
  const now = new Date().toISOString();
  const entries = [];
  let totalBytes = 0;

  for (const key of PERSONAL_STORAGE_KEYS) {
    try {
      const val = storage.getItem(key);
      if (val != null) {
        totalBytes += val.length * 2;
        entries.push({ key, value: val, updated_at: now });
      }
    } catch (_) {}
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      for (const rec of entries) {
        store.put(rec);
      }
      tx.oncomplete = () => {
        db.close();
        resolve({ supported: true, mirroredCount: entries.length, totalBytes, syncedAt: now });
      };
      tx.onerror = () => {
        db.close();
        resolve({ supported: true, mirroredCount: 0, totalBytes: 0 });
      };
    } catch (_) {
      try { db.close(); } catch (__) {}
      resolve({ supported: false, mirroredCount: 0, totalBytes: 0 });
    }
  });
}

/**
 * Recover any missing whitelisted keys from IndexedDB back into localStorage.
 */
export async function hydrateLocalFromIdb(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage || !isIndexedDbAvailable()) return { hydratedCount: 0 };
  const rows = await idbGetAll();
  const allowed = new Set(PERSONAL_STORAGE_KEYS);
  let hydratedCount = 0;
  for (const row of rows) {
    if (!row?.key || !allowed.has(row.key) || typeof row.value !== "string") continue;
    try {
      if (storage.getItem(row.key) == null) {
        storage.setItem(row.key, row.value);
        hydratedCount += 1;
      }
    } catch (_) {}
  }
  return { hydratedCount };
}

/**
 * Query browser storage quota telemetry cleanly.
 */
export async function getSovereignStorageStats(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  const idbOk = isIndexedDbAvailable();
  let localCount = 0;
  let localBytes = 0;
  if (storage) {
    for (const k of PERSONAL_STORAGE_KEYS) {
      try {
        const v = storage.getItem(k);
        if (v != null) {
          localCount += 1;
          localBytes += v.length * 2;
        }
      } catch (_) {}
    }
  }
  const idbRows = idbOk ? await idbGetAll() : [];
  let quotaMb = null;
  let usageMb = null;
  try {
    if (globalThis.navigator?.storage?.estimate) {
      const est = await globalThis.navigator.storage.estimate();
      if (est.quota) quotaMb = Math.round((est.quota / (1024 * 1024)) * 10) / 10;
      if (est.usage != null) usageMb = Math.round((est.usage / (1024 * 1024)) * 100) / 100;
    }
  } catch (_) {}

  return {
    idbAvailable: idbOk,
    localKeyCount: localCount,
    idbKeyCount: idbRows.length,
    localKb: Math.round((localBytes / 1024) * 10) / 10,
    quotaMb,
    usageMb,
  };
}
