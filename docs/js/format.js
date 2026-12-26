/**
 * Pure formatting and accessibility helpers (no DOM side effects).
 */

export function escHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function isValidNum(v) {
  return v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
}

// Reuse the same locale rules across quote cards, tables and live refreshes.
const numberFormats = new Map();
function decimal(value, digits) {
  let format = numberFormats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: digits, maximumFractionDigits: digits,
    });
    numberFormats.set(digits, format);
  }
  return format.format(value);
}

export function fmtNum(v, decimals = 2, suffix = "") {
  if (!isValidNum(v)) return "—";
  return `${decimal(Number(v), decimals)}${suffix}`;
}

export function fmtSigned(v, decimals = 2, suffix = "") {
  if (!isValidNum(v)) return "—";
  const n = Number(v);
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${decimal(Math.abs(n), decimals)}${suffix}`;
}

export function fmtArrowChange(v, decimals = 2, suffix = "%") {
  if (!isValidNum(v)) return "—";
  const n = Number(v);
  if (n > 0) return `▲ +${n.toFixed(decimals)}${suffix}`;
  if (n < 0) return `▼ −${Math.abs(n).toFixed(decimals)}${suffix}`;
  return `0.${"0".repeat(decimals)}${suffix}`;
}

export function valClass(v) {
  if (!isValidNum(v)) return "val-flat";
  const n = Number(v);
  if (n > 0) return "val-up";
  if (n < 0) return "val-down";
  return "val-flat";
}

export function badgeHtml(text, level = "neutral", tooltip = "") {
  const allowed = new Set(["high", "mid", "low", "neutral", "missing", "ok", "warn", "err"]);
  const safeLevel = allowed.has(level) ? level : "neutral";
  const titleAttr = tooltip ? ` title="${escHtml(tooltip)}"` : "";
  return `<span class="badge badge-${safeLevel}"${titleAttr}>${escHtml(text || "—")}</span>`;
}

export function sourceStatus(status) {
  return ({ ok: "数据完整", partial: "部分缺失", stale: "数据延迟",
    degraded: "部分受限", fallback: "备用来源", missing: "数据不可用" })[status] || "状态未知";
}

export function sourceDotClass(status) {
  if (status === "partial") return "dot-warn";
  if (status === "ok") return "dot-ok";
  if (status === "fallback" || status === "stale" || status === "degraded") return "dot-warn";
  if (status === "missing") return "dot-err";
  return "dot-muted";
}

export function fmtAbsTime(isoStr) {
  if (!isoStr) return "—";
  return String(isoStr).replace("T", " ").replace("+08:00", " (UTC+8)");
}

export function fmtRelTime(isoStr) {
  if (!isoStr) return "时间未知";
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return fmtAbsTime(isoStr);
  const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
  if (diffSec < 60) return "刚刚";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  return `${Math.floor(diffSec / 86400)} 天前`;
}

export function formatChartFooter(sourceMeta, fallbackLabel = "公开数据源") {
  const name = sourceMeta?.name || fallbackLabel;
  const ts = sourceMeta?.fetched_at ? fmtAbsTime(sourceMeta.fetched_at) : sourceMeta?.as_of || "—";
  return `数据来源：${escHtml(name)} · ${sourceMeta?.flow_as_of ? "申赎日 " + escHtml(sourceMeta.flow_as_of) + " · " : ""}采集于 ${escHtml(ts)}`;
}

export function getCssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Concise, untruncated Chinese display names for ticker strip, chart legends & tooltips.
 * Any future custom stock/ETF not listed here automatically falls back to its full `name`.
 */
export const SHORT_NAMES = {
  SPY: "标普500ETF",
  QQQ: "纳斯达克100ETF",
  DJI: "道琼斯工业指数",
  VIX: "标普500波动率指数",
  "000001": "上证指数",
  "399001": "深证成指",
  "510300": "华泰柏瑞沪深300ETF",
  "510310": "易方达沪深300ETF",
  "159919": "嘉实沪深300ETF",
  "510050": "华夏上证50ETF",
  "512050": "华夏中证A500ETF",
  "159338": "国泰中证A500ETF",
  "510500": "南方中证500ETF",
  "512100": "南方中证1000ETF",
  "588000": "华夏科创50ETF",
  "159915": "易方达创业板ETF",
  "512890": "华泰柏瑞红利低波ETF",
  "513130": "华泰柏瑞恒生科技ETF",
  "513100": "国泰纳指ETF",
  "513500": "博时标普500ETF",
  "518880": "华安黄金ETF",
  "511010": "国泰5年期国债ETF",
  "511090": "鹏扬30年期国债ETF",
  HSI: "恒生指数",
  "2800": "盈富基金",
  "2828": "恒生国企ETF",
  "3033": "南方恒生科技ETF",
  GLD: "黄金现货ETF",
  GOLD: "纽约金期货",
  BRENT: "布伦特原油",
  TLT: "美国20年期以上国债ETF",
  DXY: "美元指数",
  USDCNY: "美元/人民币",
  USDHKD: "美元/港元",
  US10Y: "美债10Y",
  CN10Y: "中债10Y",
};

export function getShortName(id, fallbackName = "") {
  const key = String(id || "").trim();
  if (SHORT_NAMES[key]) return SHORT_NAMES[key];
  if (fallbackName) return String(fallbackName).trim();
  return key || "—";
}
