/**
 * Direct-Browser Quasi-Realtime Quote Provider (Tencent Finance JSONP)
 * - Zero CORS issues, zero external server/Cloudflare account needed.
 * - Supports A-share (sh/sz), HK (hk), and US (us) quotes via <script> JSONP.
 * - Strictly labels source latency; never claims official Level-1 exchange feed.
 * - Includes timeout, exponential backoff, market-hours gating, and visibility pause.
 */

const BASE_POLL_MS = 10000;
const MAX_BACKOFF_MS = 120000;

export function parseTencentQuoteString(qtCode, rawStr) {
  if (!rawStr || typeof rawStr !== "string") return null;
  const p = rawStr.split("~");
  if (p.length < 35) return null;

  const price = Number(p[3]);
  const prevClose = Number(p[4]);
  const open = Number(p[5]);
  const changePct = Number(p[32]);
  const high = Number(p[33]);
  const low = Number(p[34]);
  const volume = Number(p[36]);
  const turnover = Number(p[37]);

  if (!Number.isFinite(price) || price <= 0) return null;
  if (Number.isFinite(changePct) && Math.abs(changePct) > 40) return null;

  const isHk = qtCode.startsWith("hk");
  const isUs = qtCode.startsWith("us");

  return {
    qtCode,
    price,
    prevClose: Number.isFinite(prevClose) && prevClose > 0 ? prevClose : null,
    open: Number.isFinite(open) && open > 0 ? open : null,
    high: Number.isFinite(high) && high > 0 ? high : null,
    low: Number.isFinite(low) && low > 0 ? low : null,
    changePct: Number.isFinite(changePct) ? changePct : prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : null,
    volume: Number.isFinite(volume) ? volume : null,
    turnover: Number.isFinite(turnover) ? turnover : null,
    ts: new Date().toISOString(),
    delayLabel: isHk ? "延迟15分钟(公开源)" : isUs ? "美股公开准实时" : "A股盘中准实时",
    source: "腾讯公开行情(JSONP)",
  };
}

export function fetchTencentBatch(qtCodes, timeoutMs = 6000) {
  const unique = Array.from(new Set((qtCodes || []).filter(Boolean)));
  if (!unique.length) return Promise.resolve({});

  return new Promise((resolve, reject) => {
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
  constructor({ getTargets, isTradingNow, onQuotes, onStatus }) {
    this.getTargets = getTargets;
    this.isTradingNow = isTradingNow;
    this.onQuotes = onQuotes;
    this.onStatus = onStatus;
    this.backoffMs = BASE_POLL_MS;
    this.nextAt = 0;
    this.timerId = null;
    this.tickId = null;
    this.active = false;

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.pause();
      } else if (this.active) {
        this.schedule(1000);
      }
    });
  }

  start() {
    this.active = true;
    this.startCountdownTicker();
    this.triggerNow(false);
  }

  pause() {
    if (this.timerId) clearTimeout(this.timerId);
    this.timerId = null;
    this.nextAt = 0;
    this.onStatus?.({ mode: "paused", text: "后台暂停轮询" });
  }

  startCountdownTicker() {
    if (this.tickId) clearInterval(this.tickId);
    this.tickId = setInterval(() => {
      if (!this.nextAt) return;
      const sec = Math.max(0, Math.ceil((this.nextAt - Date.now()) / 1000));
      this.onStatus?.({ mode: "countdown", sec });
    }, 1000);
  }

  schedule(delayMs) {
    if (this.timerId) clearTimeout(this.timerId);
    if (!this.active || document.hidden) return;
    if (!this.isTradingNow()) {
      this.nextAt = 0;
      this.onStatus?.({ mode: "closed", text: "非交易时段（已停止轮询）" });
      return;
    }
    this.nextAt = Date.now() + delayMs;
    this.timerId = setTimeout(() => this.triggerNow(false), delayMs);
  }

  async triggerNow(force = false) {
    const targets = this.getTargets();
    if (!targets.length) return;
    if (!force && !this.isTradingNow()) {
      this.onStatus?.({ mode: "closed", text: "当前市场休市 · 显示最近收盘快照" });
      return;
    }
    try {
      this.onStatus?.({ mode: "fetching", text: "正在同步盘中行情..." });
      const quotes = await fetchTencentBatch(targets);
      const count = Object.keys(quotes).length;
      if (count > 0) {
        this.backoffMs = BASE_POLL_MS;
        this.onQuotes?.(quotes);
        this.onStatus?.({
          mode: "live",
          text: `准实时行情已更新 (${count} 项)`,
          ts: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
        });
      } else {
        throw new Error("返回为空");
      }
    } catch (err) {
      this.backoffMs = Math.min(MAX_BACKOFF_MS, this.backoffMs * 2);
      this.onStatus?.({ mode: "fallback", text: `实时层降级回退快照 (${err.message})` });
    }
    this.schedule(this.backoffMs);
  }
}
