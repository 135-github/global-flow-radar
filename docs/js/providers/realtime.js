/**
 * Direct-Browser Quasi-Realtime Quote Provider (Tencent Finance JSONP)
 * - Zero CORS issues, zero external server/Cloudflare account needed.
 * - Supports A-share (sh/sz), HK (hk), and US (us) quotes via <script> JSONP.
 * - Strictly labels source latency; never claims official Level-1 exchange feed.
 * - v4.1: Auto-wakeup market-open watcher (30s zero-network clock check while closed),
 *   user-selectable cadence (5s / 10s / 30s / manual), exchange timestamp parsing,
 *   exponential backoff, and Page Visibility pause/resume.
 */

import {
  CROSS_ASSET_WORKER_SYMBOLS,
  fetchWorkerQuotes,
  getWorkerBaseUrl,
  isWorkerQuotesCoolingDown,
  resetWorkerCircuitBreaker,
} from "./worker.js";

const DEFAULT_POLL_MS = 10000;
const WAKE_CHECK_MS = 30000;
const MAX_BACKOFF_MS = 120000;

// Equity and cross-asset requests finish independently. A delayed response
// must neither drop other markets nor move an instrument back in time.
export function mergeQuotes(previous, incoming) {
  const next = { ...previous };
  for (const [key,quote] of Object.entries(incoming)) {
    const before = previous[key]?.quoteTime;
    if (before && quote.quoteTime && quote.quoteTime < before) continue;
    next[key] = quote;
  }
  return next;
}

function formatRawQuoteTime(raw) {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim();
  if (/^\d{14}$/.test(s)) {
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)} ${s.slice(8, 10)}:${s.slice(10, 12)}:${s.slice(12, 14)}`;
  }
  if (/^\d{4}[/-]\d{2}[/-]\d{2}/.test(s)) {
    return s.replace(/\//g, "-").slice(0, 19);
  }
  return null;
}

export function parseTencentQuoteString(qtCode, rawStr) {
  if (!rawStr || typeof rawStr !== "string") return null;
  const p = rawStr.split("~");
  if (p.length < 35) return null;

  const price = Number(p[3]);
  const prevClose = Number(p[4]);
  const open = Number(p[5]);
  const quoteTime = formatRawQuoteTime(p[30]);
  const changePct = p[32]?.trim() ? Number(p[32]) : NaN;
  const high = Number(p[33]);
  const low = Number(p[34]);
  const volume = p[36]?.trim() ? Number(p[36]) : NaN;
  const turnover = p[37]?.trim() ? Number(p[37]) : NaN;

  if (!Number.isFinite(price) || price <= 0) return null;
  const pct = Number.isFinite(changePct) ? changePct : prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : null;
  if (pct != null && (!Number.isFinite(pct) || Math.abs(pct) > 40)) return null;

  const isHk = qtCode.startsWith("hk");
  const isUs = qtCode.startsWith("us");

  return {
    qtCode,
    price,
    prevClose: Number.isFinite(prevClose) && prevClose > 0 ? prevClose : null,
    open: Number.isFinite(open) && open > 0 ? open : null,
    high: Number.isFinite(high) && high > 0 ? high : null,
    low: Number.isFinite(low) && low > 0 ? low : null,
    changePct: pct,
    volume: Number.isFinite(volume) ? volume : null,
    turnover: Number.isFinite(turnover) ? turnover : null,
    quoteTime,
    ts: new Date().toISOString(),
    delayLabel: isHk ? "延迟15分钟(公开源)" : isUs ? "美股公开准实时" : "A股盘中准实时",
    source: "腾讯公开行情(JSONP)",
  };
}

export function fetchTencentBatch(qtCodes, timeoutMs = 6000) {
  const unique = Array.from(new Set((qtCodes || []).filter(Boolean)));
  if (!unique.length) return Promise.resolve({});

  return new Promise((resolve, reject) => {
    // An omitted symbol in this response must not inherit yesterday's JSONP value.
    for (const code of unique) window[`v_${code}`] = undefined;
    const script = document.createElement("script");
    script.charset = "gbk";
    script.async = true;
    const url = `https://qt.gtimg.cn/q=${unique.join(",")}&_=${Date.now()}`;
    let finished = false;

    const cleanup = () => {
      if (script.parentNode) script.parentNode.removeChild(script);
    };

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error("实时行情接口超时"));
    }, timeoutMs);

    script.onload = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      const out = {};
      for (const code of unique) {
        const raw = window[`v_${code}`];
        const parsed = parseTencentQuoteString(code, raw);
        if (parsed) out[code] = parsed;
      }
      cleanup();
      resolve(out);
    };

    script.onerror = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      cleanup();
      reject(new Error("实时行情网络不可达"));
    };

    script.src = url;
    document.head.appendChild(script);
  });
}

export class RealtimePoller {
  constructor({ getTargets, isTradingNow, getTradingStatus, onQuotes, onStatus, intervalMs = DEFAULT_POLL_MS }) {
    this.getTargets = getTargets;
    this.isTradingNow = isTradingNow;
    this.getTradingStatus = getTradingStatus || (() => {
      const open = Boolean(isTradingNow?.());
      return { equity: open, crossAsset: open, any: open };
    });
    this.onQuotes = onQuotes;
    this.onStatus = onStatus;
    this.basePollMs = Number.isFinite(Number(intervalMs)) ? Math.max(0, Number(intervalMs)) : DEFAULT_POLL_MS;
    this.backoffMs = Math.max(5000, this.basePollMs || DEFAULT_POLL_MS);
    this.nextAt = 0;
    this.timerId = null;
    this.wakeTimerId = null;
    this.tickId = null;
    this.active = false;
    this.inFlight = false;
    this.lastSuccessTs = null;
    this.lastQuoteTime = null;
    this.lastCount = 0;
    this.quoteState = "waiting";
    this.networkEpoch = 0;
    globalThis.addEventListener?.("offline", () => this.disconnect());
    globalThis.addEventListener?.("online", () => {
      if (this.active && !document.hidden) this.triggerNow(false);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.pause();
      } else if (this.active) {
        if (this.basePollMs === 0) {
          this.emitManualStatus();
        } else if (this.getTradingStatus().any) {
          this.schedule(800);
        } else {
          this.startWakeWatcher(true);
        }
      }
    });
  }

  clearTimers() {
    if (this.timerId) clearTimeout(this.timerId);
    if (this.wakeTimerId) clearTimeout(this.wakeTimerId);
    this.timerId = null;
    this.wakeTimerId = null;
    this.nextAt = 0;
  }

  disconnect() {
    // An outstanding response may finish after the offline event, even after
    // reconnection. Do not let it replace a newer quote or restart its timer.
    this.networkEpoch++;
    this.inFlight = false;
    this.clearTimers();
    this.quoteState = "fallback";
    this.lastSuccessTs = this.lastQuoteTime = null;
    this.lastCount = 0;
    this.onStatus?.({mode: "fallback", text: "网络已断开 · 使用快照"});
  }

  emitManualStatus() {
    this.onStatus?.({
      mode: this.quoteState === "fallback" ? "fallback" : "manual",
      text: "使用快照 · 手动重试",
      lastTs: this.lastSuccessTs,
      quoteTime: this.lastQuoteTime,
      count: this.lastCount,
    });
  }

  setIntervalMs(ms) {
    const val = Number(ms);
    this.basePollMs = Number.isFinite(val) && val >= 0 ? val : DEFAULT_POLL_MS;
    this.backoffMs = Math.max(5000, this.basePollMs || DEFAULT_POLL_MS);
    this.clearTimers();

    if (!this.active) return;
    if (this.basePollMs === 0) {
      this.emitManualStatus();
      return;
    }
    if (document.hidden) return;
    if (this.getTradingStatus().any) {
      this.triggerNow(false);
    } else {
      this.startWakeWatcher(true);
    }
  }

  start() {
    this.active = true;
    this.startCountdownTicker();
    if (this.basePollMs === 0) {
      this.emitManualStatus();
      return;
    }
    this.triggerNow(false);
  }

  pause() {
    this.clearTimers();
    this.onStatus?.({ mode: "paused", text: "后台暂停轮询", lastTs: this.lastSuccessTs });
  }

  startCountdownTicker() {
    if (this.tickId) clearInterval(this.tickId);
    this.tickId = setInterval(() => {
      if (!this.nextAt || this.basePollMs === 0) return;
      const st = this.getTradingStatus();
      if (!st.any) return;
      const sec = Math.max(0, Math.ceil((this.nextAt - Date.now()) / 1000));
      if (this.quoteState !== "live") {
        const text = this.quoteState === "partial" ? "部分行情可用" :
          this.quoteState === "fallback" ? "使用快照" : "等待行情";
        this.onStatus?.({ mode: this.quoteState, text: `${text} · ${sec}秒后重试` });
        return;
      }
      this.onStatus?.({
        mode: "countdown",
        sec,
        crossOnly: !st.equity && st.crossAsset,
        lastTs: this.lastSuccessTs,
        quoteTime: this.lastQuoteTime,
        count: this.lastCount,
      });
    }, 1000);
  }

  startWakeWatcher(emitStatus = true) {
    this.clearTimers();
    if (!this.active || document.hidden || this.basePollMs === 0) return;
    if (emitStatus) {
      this.onStatus?.({
        mode: "closed",
        intervalSec: Math.round(this.basePollMs / 1000),
        lastTs: this.lastSuccessTs,
        quoteTime: this.lastQuoteTime,
      });
    }
    this.wakeTimerId = setTimeout(() => {
      if (!this.active || document.hidden || this.basePollMs === 0) return;
      if (this.getTradingStatus().any) {
        this.triggerNow(false);
      } else {
        this.startWakeWatcher(false);
      }
    }, WAKE_CHECK_MS);
  }

  schedule(delayMs) {
    this.clearTimers();
    if (!this.active || document.hidden) return;
    if (this.basePollMs === 0) {
      this.emitManualStatus();
      return;
    }
    const st = this.getTradingStatus();
    if (!st.any) {
      this.startWakeWatcher(true);
      return;
    }
    // Gentle cadence when only 24h FX/Gold/Oil is open (equities closed)
    const effDelay = !st.equity && st.crossAsset ? Math.max(delayMs, 15000) : delayMs;
    this.nextAt = Date.now() + effDelay;
    this.timerId = setTimeout(() => this.triggerNow(false), effDelay);
  }

  async triggerNow(force = false) {
    if (globalThis.navigator?.onLine === false) {
      this.disconnect();
      return;
    }
    if (this.inFlight) return;
    const targets = this.getTargets();
    if (!targets.length) return;

    this.clearTimers();
    const tradingSt = this.getTradingStatus();

    if (!force && this.basePollMs === 0) {
      this.emitManualStatus();
      return;
    }
    if (!force && !tradingSt.any) {
      this.startWakeWatcher(true);
      return;
    }

    const epoch = this.networkEpoch;
    this.inFlight = true;
    try {
      this.onStatus?.({ mode: "fetching", text: this.quoteState === "fallback" ? "使用快照 · 重试中" : "正在同步行情..." });
      if (force) resetWorkerCircuitBreaker();
      const workerEnabled = Boolean(getWorkerBaseUrl());
      const workerCoolingDown = !force && isWorkerQuotesCoolingDown();
      const fetchEquity = force || tradingSt.equity;
      const fetchCross = workerEnabled && !workerCoolingDown && (force || tradingSt.crossAsset);
      const [qtRes, cfRes] = await Promise.allSettled([
        fetchEquity ? fetchTencentBatch(targets) : Promise.resolve({}),
        fetchCross ? fetchWorkerQuotes(CROSS_ASSET_WORKER_SYMBOLS, 8000, { bypassBreaker: force }) : Promise.resolve({}),
      ]);
      if (epoch !== this.networkEpoch) return;
      const qtQuotes = qtRes.status === "fulfilled" ? qtRes.value : {};
      const cfQuotes = cfRes.status === "fulfilled" ? cfRes.value : {};
      const quotes = { ...cfQuotes, ...qtQuotes };
      const list = Object.values(quotes);
      const count = list.length;
      const cfCount = Object.keys(cfQuotes).length;
      if (count > 0) {
        const equityIncomplete = fetchEquity && Object.keys(qtQuotes).length < new Set(targets).size;
        const crossIncomplete = fetchCross && !isWorkerQuotesCoolingDown() && cfCount < CROSS_ASSET_WORKER_SYMBOLS.length;
        const partial = equityIncomplete || (!fetchEquity && crossIncomplete);
        this.quoteState = partial ? "partial" : "live";
        this.backoffMs = Math.max(5000, this.basePollMs || DEFAULT_POLL_MS);
        this.lastSuccessTs = new Date().toLocaleTimeString("zh-CN", { hour12: false });
        this.lastCount = count;
        const times = list.map((q) => q.quoteTime).filter(Boolean).sort();
        this.lastQuoteTime = times.at(-1) || null;

        this.onQuotes?.(quotes);

        if (partial) {
          this.onStatus?.({ mode: "partial", text: `部分行情可用 · ${count} 项` });
        } else if (tradingSt.any) {
          this.onStatus?.({
            mode: "live",
            crossOnly: !tradingSt.equity && tradingSt.crossAsset,
            ts: this.lastSuccessTs,
            count,
            cfCount,
            quoteTime: this.lastQuoteTime,
          });
        } else {
          this.onStatus?.({
            mode: "checked_closed",
            ts: this.lastSuccessTs,
            count,
            cfCount,
            quoteTime: this.lastQuoteTime,
            intervalSec: Math.round(this.basePollMs / 1000),
          });
        }
      } else {
        throw new Error("返回为空");
      }
    } catch (err) {
      this.backoffMs = Math.min(MAX_BACKOFF_MS, this.backoffMs * 2);
      this.quoteState = "fallback";
      this.lastSuccessTs = this.lastQuoteTime = null;
      this.lastCount = 0;
      this.onStatus?.({ mode: "fallback", text: this.basePollMs ? "使用快照 · 等待重试" : "使用快照 · 手动重试" });
    } finally {
      if (epoch === this.networkEpoch) this.inFlight = false;
    }

    if (this.basePollMs === 0) return;
    if (this.getTradingStatus().any) {
      this.schedule(this.backoffMs);
    } else {
      // Silently watch market clock so page auto-resumes live polling as soon as market opens
      this.startWakeWatcher(false);
    }
  }
}
