/**
 * Global Flow Radar v4 — K-Line Drawing Tools Persistence & SVG Geometry (Phase 4 B6)
 * Anchors are stored in data coordinates ({ date, price }) so drawings seamlessly follow
 * zoom, pan, resize, and range switching. Stored strictly in browser localStorage.
 */

import { fmtNum, fmtSigned } from "./format.js";

const STORAGE_KEY = "gfr_drawings_v1";
const MAX_PER_SCOPE = 40;

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const FIB_COLORS = ["#8C9BB0", "#5D9CEC", "#3EB4A6", "#CFAF70", "#DC8E55", "#D4749C", "#8C9BB0"];

function readAll() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch (_) {
    return {};
  }
}

function writeAll(map) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch (_) {}
}

export function loadDrawings(scopeKey) {
  if (!scopeKey) return [];
  const list = readAll()[scopeKey];
  return Array.isArray(list) ? list : [];
}

export function saveDrawings(scopeKey, list) {
  if (!scopeKey) return;
  const all = readAll();
  const clean = Array.isArray(list) ? list.slice(-MAX_PER_SCOPE) : [];
  if (clean.length) all[scopeKey] = clean;
  else delete all[scopeKey];
  writeAll(all);
}

/**
 * Resolve a data-space date string to a continuous SVG X coordinate (supports off-screen anchors).
 */
export function resolveAnchorX(dateStr, fullDates, startIdx, endIdx, padLeft, cw) {
  if (!dateStr || !fullDates?.length) return null;
  const span = Math.max(1, endIdx - startIdx);
  let idx = fullDates.indexOf(dateStr);
  if (idx < 0) {
    // Binary/linear fallback to nearest date >= dateStr (handles daily -> weekly/monthly switches)
    const target = String(dateStr).slice(0, 10);
    idx = fullDates.findIndex((d) => String(d).slice(0, 10) >= target);
    if (idx < 0) idx = fullDates.length - 1;
  }
  return padLeft + ((idx - startIdx) / span) * cw;
}

export function renderDrawingsSvg({
  drawings = [],
  draft = null,
  fullDates = [],
  startIdx = 0,
  endIdx = 0,
  pad,
  W,
  cw,
  ch,
  yOf,
  dec = 2,
  clipUid,
  accentColor = "#CFAF70",
  panelBg = "#10151E",
  textPrimary = "#EDF1F7",
}) {
  const items = draft ? [...drawings, { ...draft, _draft: true }] : drawings;
  if (!items.length) return "";

  const xLeft = pad.left;
  const xRight = W - pad.right;
  const yTop = pad.top;
  const yBot = pad.top + ch;
  let clipped = "";
  let axisTags = "";

  for (const d of items) {
    if (!d?.p1 || !Number.isFinite(Number(d.p1.price))) continue;
    const op = d._draft ? 0.72 : 0.95;
    const strokeCol = d.color || accentColor;

    if (d.type === "hline") {
      const y = yOf(Number(d.p1.price));
      if (!Number.isFinite(y)) continue;
      clipped += `<line x1="${xLeft}" y1="${y.toFixed(1)}" x2="${xRight}" y2="${y.toFixed(1)}" stroke="${strokeCol}" stroke-width="1.35" stroke-dasharray="5,3" opacity="${op}" />`;
      if (y >= yTop - 6 && y <= yBot + 6) {
        const cy = Math.max(yTop + 8, Math.min(yBot - 8, y));
        axisTags += `<g opacity="${op}">
          <rect x="${xRight + 2}" y="${(cy - 8).toFixed(1)}" width="${Math.max(36, pad.right - 4)}" height="16" rx="2.5" fill="${strokeCol}" />
          <text x="${xRight + 5}" y="${(cy + 3).toFixed(1)}" fill="var(--btn-primary-ink, #090C11)" font-size="9" font-weight="700">${fmtNum(d.p1.price, dec)}</text>
        </g>`;
      }
      continue;
    }

    if (!d.p2 || !Number.isFinite(Number(d.p2.price))) {
      // First anchor dot while waiting for second click
      const x1 = resolveAnchorX(d.p1.date, fullDates, startIdx, endIdx, pad.left, cw);
      const y1 = yOf(Number(d.p1.price));
      if (x1 != null && Number.isFinite(y1)) {
        clipped += `<circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="3.5" fill="${strokeCol}" stroke="${panelBg}" stroke-width="1.2" />`;
      }
      continue;
    }

    const x1 = resolveAnchorX(d.p1.date, fullDates, startIdx, endIdx, pad.left, cw);
    const x2 = resolveAnchorX(d.p2.date, fullDates, startIdx, endIdx, pad.left, cw);
    const y1 = yOf(Number(d.p1.price));
    const y2 = yOf(Number(d.p2.price));
    if (x1 == null || x2 == null || !Number.isFinite(y1) || !Number.isFinite(y2)) continue;

    if (d.type === "trend") {
      const pct = Number(d.p1.price) > 0 ? ((Number(d.p2.price) - Number(d.p1.price)) / Number(d.p1.price)) * 100 : null;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      clipped += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${strokeCol}" stroke-width="1.6" ${d._draft ? 'stroke-dasharray="4,3"' : ""} opacity="${op}" />
        <circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="3.2" fill="${strokeCol}" stroke="${panelBg}" stroke-width="1" />
        <circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="3.2" fill="${strokeCol}" stroke="${panelBg}" stroke-width="1" />`;
      if (pct != null && Math.hypot(x2 - x1, y2 - y1) > 24) {
        clipped += `<text x="${mx.toFixed(1)}" y="${(my - 6).toFixed(1)}" text-anchor="middle" fill="${textPrimary}" font-size="9.5" font-weight="700" paint-order="stroke" stroke="${panelBg}" stroke-width="3">${fmtSigned(pct, 2, "%")}</text>`;
      }
    } else if (d.type === "fib") {
      const pStart = Number(d.p1.price);
      const pEnd = Number(d.p2.price);
      const diff = pStart - pEnd;
      const lx = Math.max(xLeft, Math.min(x1, x2));
      const rx = Math.min(xRight, Math.max(x1, x2));
      const spanW = Math.max(24, rx - lx);
      const drawRx = Math.min(xRight, lx + spanW);

      // Soft translucent band between 38.2% and 61.8%
      const y382 = yOf(pEnd + diff * 0.382);
      const y618 = yOf(pEnd + diff * 0.618);
      if (Number.isFinite(y382) && Number.isFinite(y618)) {
        clipped += `<rect x="${lx.toFixed(1)}" y="${Math.min(y382, y618).toFixed(1)}" width="${(drawRx - lx).toFixed(1)}" height="${Math.abs(y618 - y382).toFixed(1)}" fill="${accentColor}" opacity="0.07" />`;
      }

      FIB_LEVELS.forEach((lv, idx) => {
        const price = pEnd + diff * lv;
        const y = yOf(price);
        if (!Number.isFinite(y)) return;
        const col = FIB_COLORS[idx] || accentColor;
        const dash = lv === 0 || lv === 1 ? "" : 'stroke-dasharray="3,2"';
        clipped += `<line x1="${lx.toFixed(1)}" y1="${y.toFixed(1)}" x2="${drawRx.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${col}" stroke-width="${lv === 0.5 || lv === 0.618 ? 1.25 : 0.95}" ${dash} opacity="${op}" />
          <text x="${(lx + 3).toFixed(1)}" y="${(y - 2.5).toFixed(1)}" fill="${col}" font-size="8.8" font-weight="600" paint-order="stroke" stroke="${panelBg}" stroke-width="2.5">${(lv * 100).toFixed(1)}% (${fmtNum(price, dec)})</text>`;
      });

      // Diagonal guide line
      clipped += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${accentColor}" stroke-width="0.9" stroke-dasharray="2,3" opacity="0.5" />`;
    }
  }

  return `<g clip-path="url(#${clipUid})">${clipped}</g>${axisTags}`;
}
