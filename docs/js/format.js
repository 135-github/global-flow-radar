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

export function fmtNum(v, decimals = 2, suffix = "") {
  if (!isValidNum(v)) return "—";
  return `${Number(v).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}${suffix}`;
}

export function fmtSigned(v, decimals = 2, suffix = "") {
  if (!isValidNum(v)) return "—";
  const n = Number(v);
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}${suffix}`;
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

export function sourceDotClass(status) {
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
  return `数据来源：${escHtml(name)} · 截至 ${escHtml(ts)}`;
}

export function getCssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
