/**
 * Global Flow Radar — Shared Pooled Quant Web Worker Client
 * Consolidates all heavy off-main-thread quant workloads (`mc_bootstrap`, `strategy_lab`, `life_swr`)
 * onto a single lazily-spawned ES module Web Worker with:
 *   - Request ID multiplexing (`Map<reqId, pending>`) for safe concurrent callers
 *   - Per-job timeout protection (prevents stuck UI on runaway/crashed workers)
 *   - Seamless automatic fallback to synchronous `executeQuantJob()` under `file://`, Node tests,
 *     or browsers blocking module Workers.
 */

import { executeQuantJob } from "../workers/quant.worker.js";

const DEFAULT_TIMEOUT_MS = 15000;

let sharedWorker = null;
let workerUnavailable = false;
let nextReqId = 0;
const pendingJobs = new Map();

function settleFallback(reqId, entry) {
  clearTimeout(entry.timer);
  pendingJobs.delete(reqId);
  try {
    entry.resolve({ ...executeQuantJob(entry.task, entry.payload), engine: "main" });
  } catch (err) {
    entry.resolve({ error: err?.message || "量化计算异常", engine: "main" });
  }
}

function failAllPendingAndDisable() {
  workerUnavailable = true;
  if (sharedWorker) {
    try {
      sharedWorker.terminate();
    } catch (_) {}
    sharedWorker = null;
  }
  const entries = Array.from(pendingJobs.entries());
  for (const [reqId, entry] of entries) {
    settleFallback(reqId, entry);
  }
}

function ensureWorker() {
  if (workerUnavailable || typeof Worker === "undefined") return null;
  if (typeof window !== "undefined" && window.location?.protocol === "file:") {
    workerUnavailable = true;
    return null;
  }
  if (sharedWorker) return sharedWorker;
  try {
    const w = new Worker(new URL("../workers/quant.worker.js", import.meta.url), { type: "module" });
    w.addEventListener("message", (ev) => {
      const data = ev?.data;
      const reqId = data?.reqId;
      const entry = pendingJobs.get(reqId);
      if (!entry) return;
      clearTimeout(entry.timer);
      pendingJobs.delete(reqId);
      if (data.ok) {
        entry.resolve(data.result);
      } else {
        settleFallback(reqId, entry);
      }
    });
    w.addEventListener("error", () => {
      failAllPendingAndDisable();
    });
    sharedWorker = w;
    return sharedWorker;
  } catch (_) {
    workerUnavailable = true;
    return null;
  }
}

/**
 * Execute a quant task on the shared pooled Web Worker with automatic main-thread fallback.
 */
export function runQuantWorkerJob(task, payload, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const w = ensureWorker();
  if (!w) {
    return Promise.resolve({ ...executeQuantJob(task, payload), engine: "main" });
  }
  return new Promise((resolve) => {
    const reqId = ++nextReqId;
    const timer = setTimeout(() => {
      const entry = pendingJobs.get(reqId);
      if (entry) settleFallback(reqId, entry);
    }, Math.max(1000, Number(timeoutMs) || DEFAULT_TIMEOUT_MS));

    const entry = { resolve, timer, task, payload };
    pendingJobs.set(reqId, entry);
    try {
      w.postMessage({ reqId, task, payload });
    } catch (_) {
      failAllPendingAndDisable();
    }
  });
}

export function getQuantWorkerState() {
  return {
    active: Boolean(sharedWorker),
    unavailable: workerUnavailable,
    pendingCount: pendingJobs.size,
  };
}

export function terminateQuantWorker() {
  if (sharedWorker) {
    try {
      sharedWorker.terminate();
    } catch (_) {}
    sharedWorker = null;
  }
  for (const [, entry] of pendingJobs.entries()) {
    clearTimeout(entry.timer);
  }
  pendingJobs.clear();
  workerUnavailable = false;
}
