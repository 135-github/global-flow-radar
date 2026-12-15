/**
 * Global Flow Radar v4 — Interactive Zero-CDN Financial Charting Engine
 *
 * Features:
 *  - Nice rounded Y-axis ticks (always >= 5 ticks) + 8% padding + SVG clipPath (lines never clip out!)
 *  - Natural calendar boundary X-axis labels (month/year evenly spaced)
 *  - Interactive mouse wheel zoom, drag-to-pan, touch pinch/pan, double-click reset
 *  - Draggable bottom Navigator Slider (left handle, right handle, middle viewport drag)
 *  - Keyboard navigation (Left/Right cursor step, Shift+Left/Right pan)
 *  - OHLCV resampling: Daily (1D) -> Weekly (1W) -> Monthly (1M)
 *  - Dynamic viewport re-normalization to 100 + Log scale toggle + Series visibility toggles
 *  - Dual-axis 5-Factor Temperature History Chart & Equity-vs-Bond Relative Strength Chart (v4)
 *  - Gap-aware line & bar rendering (nulls stay blank, never padded with 0)
 */

import { escHtml, fmtNum, fmtSigned, getCssVar, isValidNum } from "./format.js";
import {
  DEFAULT_IND_PARAMS,
  calcATR,
  calcAVL,
  calcBOLL,
  calcEMA,
  calcKDJ,
  calcMACD,
  calcOBV,
  calcRSI,
  calcSAR,
  calcSMA,
  calcSupertrend,
  calcVWAP,
  calcVegas,
} from "./indicators.js";

function fmtSignedCompactVol(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "0";
  const sign = n < 0 ? "-" : "";
  return sign + fmtCompactVol(Math.abs(n));
}

function getIndPalette() {
  const c = (name, fb) => getCssVar(name) || fb;
  return {
    ma1: c("--ind-ma1", "#F0B90B"),
    ma2: c("--ind-ma2", "#EC4899"),
    ma3: c("--ind-ma3", "#A78BFA"),
    ema1: c("--ind-ema1", "#38BDF8"),
    ema2: c("--ind-ema2", "#FB923C"),
    ema3: c("--ind-ema3", "#2DD4BF"),
    v12: c("--ind-v12", "#F0B90B"),
    v144: c("--ind-v144", "#22D3EE"),
    v169: c("--ind-v169", "#0284C7"),
    v576: c("--ind-v576", "#C084FC"),
    v676: c("--ind-v676", "#7C3AED"),
    bollU: c("--ind-boll-u", "#F59E0B"),
    bollM: c("--ind-boll-m", "#94A3B8"),
    bollL: c("--ind-boll-l", "#38BDF8"),
    vwap: c("--ind-vwap", "#F472B6"),
    avl: c("--ind-avl", "#34D399"),
    atr: c("--ind-atr", "#FB923C"),
    obv: c("--ind-obv", "#38BDF8"),
  };
}

function fmtCompactVol(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1e8) return `${(n / 1e8).toFixed(2)}亿`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(2)}万`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

function buildRibbonPath(upperPts, lowerPts) {
  // Build closed polygons across contiguous non-null segments
  let d = "";
  let segUp = [];
  let segDn = [];
  const flush = () => {
    if (segUp.length >= 2) {
      d += `M ${segUp[0][0].toFixed(1)} ${segUp[0][1].toFixed(1)}`;
      for (let k = 1; k < segUp.length; k++) d += ` L ${segUp[k][0].toFixed(1)} ${segUp[k][1].toFixed(1)}`;
      for (let k = segDn.length - 1; k >= 0; k--) d += ` L ${segDn[k][0].toFixed(1)} ${segDn[k][1].toFixed(1)}`;
      d += " Z ";
    }
    segUp = [];
    segDn = [];
  };
  for (let i = 0; i < upperPts.length; i++) {
    if (upperPts[i] && lowerPts[i]) {
      segUp.push(upperPts[i]);
      segDn.push(lowerPts[i]);
    } else {
      flush();
    }
  }
  flush();
  return d.trim();
}

// ==================== MATH & AXIS HELPERS ====================

export function computeNiceTicks(dataMin, dataMax, targetCount = 5) {
  let min = Number(dataMin);
  let max = Number(dataMax);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 100, ticks: [0, 25, 50, 75, 100] };
  if (min === max) {
    const pad = Math.abs(min) * 0.05 || 1;
    min -= pad;
    max += pad;
  }
  const rawRange = max - min;
  // Add 8% top & bottom breathing room so series never touches borders
  const paddedMin = min - rawRange * 0.08;
  const paddedMax = max + rawRange * 0.08;
  const paddedRange = paddedMax - paddedMin;

  const roughStep = paddedRange / Math.max(4, targetCount - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  let niceNorm = 1;
  if (norm <= 1.2) niceNorm = 1;
  else if (norm <= 2.2) niceNorm = 2;
  else if (norm <= 3.5) niceNorm = 2.5;
  else if (norm <= 5.5) niceNorm = 5;
  else niceNorm = 10;

  const step = niceNorm * mag;
  const niceMin = Math.floor(paddedMin / step) * step;
  const niceMax = Math.ceil(paddedMax / step) * step;

  const ticks = [];
  for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
    ticks.push(Number(v.toFixed(6)));
  }
  return { min: niceMin, max: niceMax, ticks };
}

export function selectNaturalDateLabels(dates, maxLabels = 6) {
  const n = dates.length;
  if (n <= 1) return dates.map((d, i) => ({ idx: i, text: d.length > 10 ? d.slice(11, 16) : d.slice(5) }));

  // Intraday timestamps ("YYYY-MM-DD HH:MM")
  const isIntraday = typeof dates[0] === "string" && dates[0].length > 10;
  if (isIntraday) {
    const sameDay = dates[0].slice(0, 10) === dates[n - 1].slice(0, 10);
    const picked = [];
    if (!sameDay) {
      const minGap = Math.max(1, Math.floor(n / maxLabels));
      let lastIdx = -minGap;
      for (let i = 0; i < n; i++) {
        const isDayStart = i === 0 || dates[i].slice(0, 10) !== dates[i - 1].slice(0, 10);
        if (isDayStart && i - lastIdx >= minGap) {
          picked.push({ idx: i, text: dates[i].slice(5, 16) });
          lastIdx = i;
        }
      }
      if (picked.length >= 2) return picked;
    }
    const count = Math.min(maxLabels, n);
    for (let k = 0; k < count; k++) {
      const idx = Math.round((k / (count - 1)) * (n - 1));
      picked.push({ idx, text: sameDay ? dates[idx].slice(11, 16) : dates[idx].slice(5, 16) });
    }
    return picked;
  }

  const picked = [];
  const minGap = Math.max(1, Math.floor(n / maxLabels));
  let lastIdx = -minGap;

  // Prefer month boundaries (first bar of each new YYYY-MM)
  for (let i = 0; i < n; i++) {
    const isMonthStart = i === 0 || dates[i].slice(0, 7) !== dates[i - 1].slice(0, 7);
    if (isMonthStart && i - lastIdx >= minGap) {
      picked.push({ idx: i, text: n > 180 ? dates[i].slice(0, 7) : dates[i].slice(5) });
      lastIdx = i;
    }
  }

  // Fallback to even indices if too few month boundaries (e.g., 1M window)
  if (picked.length < 3) {
    picked.length = 0;
    const count = Math.min(maxLabels, n);
    for (let k = 0; k < count; k++) {
      const idx = Math.round((k / (count - 1)) * (n - 1));
      picked.push({ idx, text: dates[idx].slice(5) });
    }
  }
  return picked;
}

export function resampleOHLCV(bars, granularity = "1D") {
  if (!Array.isArray(bars) || !bars.length || granularity === "1D" || granularity.endsWith("m")) return bars || [];
  const buckets = new Map();

  for (const b of bars) {
    const [d, o, h, l, c, v] = b;
    let key = d;
    if (granularity === "1M") {
      key = d.slice(0, 7);
    } else if (granularity === "1W") {
      const dt = new Date(`${d}T00:00:00Z`);
      const day = dt.getUTCDay() || 7;
      dt.setUTCDate(dt.getUTCDate() - day + 1); // Monday of that ISO week
      key = dt.toISOString().slice(0, 10);
    }
    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, [d, o, h, l, c, v || 0]);
    } else {
      existing[0] = d; // latest date in bucket
      existing[2] = Math.max(existing[2], h);
      existing[3] = Math.min(existing[3], l);
      existing[4] = c;
      existing[5] += v || 0;
    }
  }
  return Array.from(buckets.values());
}

function buildGapPath(points) {
  let d = "";
  let down = false;
  for (const pt of points) {
    if (!pt) {
      down = false;
      continue;
    }
    d += down ? ` L ${pt[0].toFixed(1)} ${pt[1].toFixed(1)}` : ` M ${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`;
    down = true;
  }
  return d.trim();
}

function showTooltip(evt, html) {
  const tt = document.getElementById("chart-tooltip");
  if (!tt) return;
  tt.innerHTML = html;
  tt.classList.remove("hidden");
  const pad = 14;
  const x = evt.clientX ?? evt.touches?.[0]?.clientX ?? 0;
  const y = evt.clientY ?? evt.touches?.[0]?.clientY ?? 0;
  const w = tt.offsetWidth || 200;
  const h = tt.offsetHeight || 90;
  tt.style.left = `${x + pad + w > window.innerWidth ? Math.max(8, x - w - pad) : x + pad}px`;
  tt.style.top = `${y + pad + h > window.innerHeight ? Math.max(8, y - h - pad) : y + pad}px`;
}

function hideTooltip() {
  document.getElementById("chart-tooltip")?.classList.add("hidden");
}

export function renderSparklineSvg(values, changePct) {
  const clean = (values || []).map(Number).filter(Number.isFinite);
  if (clean.length < 2) return `<span class="muted">—</span>`;
  const w = 66;
  const h = 20;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;
  const pts = clean
    .map((v, i) => `${((i / (clean.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`)
    .join(" ");
  const stroke =
    Number(changePct) > 0
      ? getCssVar("--up") || "#F6465D"
      : Number(changePct) < 0
      ? getCssVar("--down") || "#0ECB81"
      : getCssVar("--text-sec") || "#848E9C";
  return `<svg class="spark-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round" points="${pts}" /></svg>`;
}

// ==================== INTERACTIVE ZOOM / PAN / SLIDER CONTROLLER ====================

export class InteractiveTimeSeriesChart {
  /**
   * @param {HTMLElement} container
   * @param {Object} opts
   *   mode: "normalized" | "ohlcv"
   */
  constructor(container, opts = {}) {
    this.container = container;
    this.mode = opts.mode || "normalized";
    this.rawRows = [];
    this.displayRows = [];
    this.granularity = "1D";
    this.logScale = false;
    this.prevClose = opts.prevClose || null;
    this.overlays = new Set(opts.overlays || ["MA"]); // MA, EMA, VEGAS, BOLL, SUPER, SAR, VWAP, AVL
    this.showVol = opts.showVol !== false;
    this.subOsc = opts.subOsc || "NONE"; // NONE | MACD | RSI | KDJ | ATR | OBV
    this.indParams = { ...DEFAULT_IND_PARAMS, ...(opts.indParams || {}) };
    this.indCache = null;
    this.startIdx = 0;
    this.endIdx = 0;
    this.cursorIdx = null;
    this.seriesConfig = opts.seriesConfig || [];
    this.hiddenKeys = new Set();
    this.onRangeChanged = opts.onRangeChanged || null;
    this.uid = `clip-${Math.random().toString(36).slice(2, 8)}`;
  }

  toggleOverlay(key) {
    if (this.overlays.has(key)) this.overlays.delete(key);
    else this.overlays.add(key);
    this.render();
  }

  setShowVol(flag) {
    this.showVol = Boolean(flag);
    this.render();
  }

  setSubOsc(name) {
    this.subOsc = this.subOsc === name ? "NONE" : name;
    this.render();
  }

  setIndParams(params) {
    this.indParams = { ...DEFAULT_IND_PARAMS, ...(params || {}) };
    this.computeIndicatorsCache();
    this.render();
  }

  computeIndicatorsCache() {
    if (this.mode !== "ohlcv" || !this.displayRows.length) {
      this.indCache = null;
      return;
    }
    const bars = this.displayRows;
    const closes = bars.map((b) => Number(b[4]));
    const vols = bars.map((b) => Number(b[5]) || 0);
    const isIntraday = this.granularity.endsWith("m") || this.granularity === "4H";
    const p = this.indParams;
    const [ma1, ma2, ma3] = p.ma || DEFAULT_IND_PARAMS.ma;
    const [em1, em2, em3] = p.ema || DEFAULT_IND_PARAMS.ema;
    const [bp, bm] = p.boll || DEFAULT_IND_PARAMS.boll;
    const [sp, sm] = p.super || DEFAULT_IND_PARAMS.super;
    const [mf, ms, msig] = p.macd || DEFAULT_IND_PARAMS.macd;
    const [r1, r2, r3] = p.rsi || DEFAULT_IND_PARAMS.rsi;
    const atrP = Number(p.atr) || DEFAULT_IND_PARAMS.atr;

    this.indCache = {
      ma1: calcSMA(closes, ma1),
      ma2: calcSMA(closes, ma2),
      ma3: calcSMA(closes, ma3),
      ema1: calcEMA(closes, em1),
      ema2: calcEMA(closes, em2),
      ema3: calcEMA(closes, em3),
      vegas: calcVegas(closes),
      boll: calcBOLL(closes, bp, bm),
      supertrend: calcSupertrend(bars, sp, sm),
      sar: calcSAR(bars, 0.02, 0.2),
      vwap: calcVWAP(bars, isIntraday),
      avl: calcAVL(bars, isIntraday),
      volMa5: calcSMA(vols, 5),
      volMa10: calcSMA(vols, 10),
      macd: calcMACD(closes, mf, ms, msig),
      rsi1: calcRSI(closes, r1),
      rsi2: calcRSI(closes, r2),
      rsi3: calcRSI(closes, r3),
      kdj: calcKDJ(bars, 9),
      atr: calcATR(bars, atrP),
      obv: calcOBV(bars, 10),
    };
  }

  setData(rows, { resetRange = true, defaultRange = "3M", seriesConfig = null, prevClose = undefined, initialVisibleBars = null } = {}) {
    if (seriesConfig) this.seriesConfig = seriesConfig;
    if (prevClose !== undefined) this.prevClose = prevClose;
    this.rawRows = rows || [];
    this.applyGranularity(this.granularity, resetRange && !initialVisibleBars ? defaultRange : null);
    if (initialVisibleBars && this.displayRows.length > initialVisibleBars) {
      this.endIdx = this.displayRows.length - 1;
      this.startIdx = Math.max(0, this.endIdx - initialVisibleBars + 1);
      this.render();
    } else if (initialVisibleBars) {
      this.startIdx = 0;
      this.endIdx = Math.max(0, this.displayRows.length - 1);
      this.render();
    }
  }

  applyGranularity(gran, presetRange = null) {
    this.granularity = gran;
    if (this.mode === "ohlcv") {
      this.displayRows = gran === "4H" || gran.endsWith("m") ? this.rawRows : resampleOHLCV(this.rawRows, gran);
      this.computeIndicatorsCache();
    } else {
      this.displayRows = this.rawRows;
      this.indCache = null;
    }
    const n = this.displayRows.length;
    if (n === 0) {
      this.startIdx = 0;
      this.endIdx = 0;
      this.render();
      return;
    }
    if (presetRange) {
      this.applyRangePreset(presetRange);
    } else {
      this.endIdx = Math.min(n - 1, Math.max(1, this.endIdx || n - 1));
      this.startIdx = Math.max(0, Math.min(this.startIdx, this.endIdx - 1));
      this.render();
    }
  }

  applyRangePreset(preset) {
    const n = this.displayRows.length;
    if (n < 2) {
      this.startIdx = 0;
      this.endIdx = Math.max(0, n - 1);
      this.render();
      return;
    }
    const getDate = (r) => (Array.isArray(r) ? r[0] : r.date);
    const lastDateStr = String(getDate(this.displayRows[n - 1])).slice(0, 10);
    const lastDt = new Date(`${lastDateStr}T00:00:00Z`);
    let cutoff = new Date(lastDt);

    if (preset === "1M") cutoff.setUTCMonth(cutoff.getUTCMonth() - 1);
    else if (preset === "3M") cutoff.setUTCMonth(cutoff.getUTCMonth() - 3);
    else if (preset === "6M") cutoff.setUTCMonth(cutoff.getUTCMonth() - 6);
    else if (preset === "YTD") cutoff = new Date(Date.UTC(lastDt.getUTCFullYear(), 0, 1));
    else if (preset === "1Y") cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
    else if (preset === "3Y") cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 3);
    else if (preset === "5Y") cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 5);
    else cutoff = new Date(0); // ALL

    const cutStr = cutoff.toISOString().slice(0, 10);
    let idx = this.displayRows.findIndex((r) => getDate(r) >= cutStr);
    if (idx < 0 || idx >= n - 2) idx = 0;
    this.startIdx = idx;
    this.endIdx = n - 1;
    this.render();
  }

  applyDateRange(startDate, endDate) {
    const n = this.displayRows.length;
    if (n < 2) return;
    const getDate = (r) => (Array.isArray(r) ? r[0] : r.date);
    let s = startDate ? this.displayRows.findIndex((r) => getDate(r) >= startDate) : 0;
    if (s < 0) s = 0;
    let e = n - 1;
    if (endDate) {
      for (let i = n - 1; i >= 0; i--) {
        if (getDate(this.displayRows[i]) <= endDate) {
          e = i;
          break;
        }
      }
    }
    if (e - s < 2) return;
    this.startIdx = s;
    this.endIdx = e;
    this.render();
  }

  toggleLogScale(flag) {
    this.logScale = Boolean(flag);
    this.render();
  }

  toggleSeries(key) {
    if (this.hiddenKeys.has(key)) this.hiddenKeys.delete(key);
    else this.hiddenKeys.add(key);
    this.render();
  }

  zoom(factor, centerRatio = 0.5) {
    const n = this.displayRows.length;
    if (n < 5) return;
    const span = this.endIdx - this.startIdx;
    const nextSpan = Math.min(n - 1, Math.max(5, Math.round(span * factor)));
    const center = this.startIdx + span * centerRatio;
    let s = Math.round(center - nextSpan * centerRatio);
    let e = s + nextSpan;
    if (s < 0) { e -= s; s = 0; }
    if (e > n - 1) { s -= e - (n - 1); e = n - 1; }
    this.startIdx = Math.max(0, s);
    this.endIdx = Math.min(n - 1, e);
    this.render();
  }

  pan(deltaBars) {
    const n = this.displayRows.length;
    const span = this.endIdx - this.startIdx;
    let s = this.startIdx + deltaBars;
    let e = s + span;
    if (s < 0) { s = 0; e = span; }
    if (e > n - 1) { e = n - 1; s = Math.max(0, e - span); }
    this.startIdx = s;
    this.endIdx = e;
    this.render();
  }

  render() {
    if (!this.container) return;
    const n = this.displayRows.length;
    if (n < 2) {
      this.container.innerHTML = `<div class="chart-empty">暂无足够历史交易日数据（需 ≥ 2 根 K 线）</div>`;
      return;
    }

    const slice = this.displayRows.slice(this.startIdx, this.endIdx + 1);
    const getDate = (r) => (Array.isArray(r) ? r[0] : r.date);
    const dates = slice.map(getDate);
    if (this.onRangeChanged && dates.length) {
      this.onRangeChanged(dates[0], dates[dates.length - 1]);
    }

    const isOhlc = this.mode === "ohlcv";
    const clientW = typeof this.container.clientWidth === "number" && this.container.clientWidth > 0 ? this.container.clientWidth : 820;
    const isNarrow = isOhlc && clientW < 560;
    const W = isNarrow ? 430 : 820;
    const volH = isOhlc && this.showVol ? 78 : 0;
    const oscH = isOhlc && this.subOsc !== "NONE" ? 96 : 0;
    const mainH = isOhlc ? (isNarrow ? 255 : 272) : 215;
    const pad = isOhlc
      ? { top: 20, right: isNarrow ? 58 : 68, bottom: 26, left: isNarrow ? 6 : 10 }
      : { top: 20, right: 20, bottom: 30, left: 54 };
    const H = pad.top + mainH + (volH ? volH + 8 : 0) + (oscH ? oscH + 8 : 0) + pad.bottom;
    const cw = W - pad.left - pad.right;
    const ch = mainH;
    const pal = getIndPalette();
    const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
    const textColor = getCssVar("--text-sec") || "#848E9C";
    const upColor = getCssVar("--up") || "#F6465D";
    const downColor = getCssVar("--down") || "#0ECB81";
    const accentColor = getCssVar("--s-1") || "#F0B90B";
    const panelBg = getCssVar("--panel") || "#161A1E";
    const textPrimary = getCssVar("--text") || "#EAECEF";
    const borderStrong = getCssVar("--border-strong") || "#3B424D";

    const xPositions = slice.map((_, i) => pad.left + (slice.length === 1 ? cw / 2 : (i / (slice.length - 1)) * cw));
    const transformVal = (v) => (this.logScale && v > 0 ? Math.log10(v) : v);

    let plotMarkup = "";
    let extraPanesMarkup = "";
    let yTicksInfo = null;
    let tooltipFn = null;
    let legendHtml = "";
    let updateLegendFn = null;
    let priceDec = 2;

    if (isOhlc) {
      if (!this.indCache) this.computeIndicatorsCache();
      const ic = this.indCache;
      const s0 = this.startIdx;
      const s1 = this.endIdx + 1;

      const lows = slice.map((b) => b[3]).filter(isValidNum);
      const highs = slice.map((b) => b[2]).filter(isValidNum);
      const cMin = Math.min(...lows);
      const cMax = Math.max(...highs);
      const dec = slice[slice.length - 1][4] < 20 ? 3 : 2;
      priceDec = dec;
      const ip = this.indParams;

      // Include active overlay points within a sensible band around candles so candles never flatten
      const boundLo = cMin * 0.72;
      const boundHi = cMax * 1.38;
      const extraVals = [];
      const collectSeries = (arr) => {
        if (!arr) return;
        for (let i = s0; i < s1; i++) {
          const v = arr[i];
          if (v != null && Number.isFinite(v) && v >= boundLo && v <= boundHi) extraVals.push(v);
        }
      };
      if (this.overlays.has("MA")) { collectSeries(ic.ma1); collectSeries(ic.ma2); collectSeries(ic.ma3); }
      if (this.overlays.has("EMA")) { collectSeries(ic.ema1); collectSeries(ic.ema2); collectSeries(ic.ema3); }
      if (this.overlays.has("VEGAS")) {
        collectSeries(ic.vegas.ema12);
        collectSeries(ic.vegas.ema144);
        collectSeries(ic.vegas.ema169);
        collectSeries(ic.vegas.ema576);
        collectSeries(ic.vegas.ema676);
      }
      if (this.overlays.has("BOLL")) { collectSeries(ic.boll.upper); collectSeries(ic.boll.lower); }
      if (this.overlays.has("VWAP")) { collectSeries(ic.vwap); }
      if (this.overlays.has("AVL")) { collectSeries(ic.avl); }
      if (this.overlays.has("SUPER")) {
        for (let i = s0; i < s1; i++) {
          const sv = ic.supertrend[i]?.val;
          if (sv != null && sv >= boundLo && sv <= boundHi) extraVals.push(sv);
        }
      }
      if (this.overlays.has("SAR")) {
        for (let i = s0; i < s1; i++) {
          const sv = ic.sar[i]?.val;
          if (sv != null && sv >= boundLo && sv <= boundHi) extraVals.push(sv);
        }
      }

      const rawMin = Math.min(cMin, ...extraVals);
      const rawMax = Math.max(cMax, ...extraVals);
      yTicksInfo = computeNiceTicks(transformVal(rawMin), transformVal(rawMax), 6);
      const yOf = (v) => pad.top + ch - ((transformVal(v) - yTicksInfo.min) / Math.max(1e-9, yTicksInfo.max - yTicksInfo.min)) * ch;

      const candleW = Math.min(11, Math.max(2, (cw / slice.length) * 0.64));

      // Helper to render an indicator line over visible slice
      const lineSvg = (arr, color, width = 1.25, dash = "") => {
        const pts = slice.map((_, i) => {
          const v = arr?.[s0 + i];
          return v != null && Number.isFinite(v) ? [xPositions[i], yOf(v)] : null;
        });
        const d = buildGapPath(pts);
        return d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ""} />` : "";
      };

      const ribbonSvg = (arrA, arrB, fill, opacity = 0.13) => {
        const ptsA = slice.map((_, i) => (arrA?.[s0 + i] != null ? [xPositions[i], yOf(arrA[s0 + i])] : null));
        const ptsB = slice.map((_, i) => (arrB?.[s0 + i] != null ? [xPositions[i], yOf(arrB[s0 + i])] : null));
        const d = buildRibbonPath(ptsA, ptsB);
        return d ? `<path d="${d}" fill="${fill}" opacity="${opacity}" />` : "";
      };

      // 1. Candles
      let hiIdx = 0;
      let loIdx = 0;
      const candles = slice
        .map((b, i) => {
          const [, o, h, l, c] = b;
          if (h > slice[hiIdx][2]) hiIdx = i;
          if (l < slice[loIdx][3]) loIdx = i;
          const x = xPositions[i];
          const isUp = c >= o;
          const col = isUp ? upColor : downColor;
          const yH = yOf(h);
          const yL = yOf(l);
          const yO = yOf(o);
          const yC = yOf(c);
          const topY = Math.min(yO, yC);
          const bodyH = Math.max(1.4, Math.abs(yC - yO));
          return `<line x1="${x.toFixed(1)}" y1="${yH.toFixed(1)}" x2="${x.toFixed(1)}" y2="${yL.toFixed(1)}" stroke="${col}" stroke-width="1" />
                  <rect x="${(x - candleW / 2).toFixed(1)}" y="${topY.toFixed(1)}" width="${candleW.toFixed(1)}" height="${bodyH.toFixed(1)}" fill="${col}" />`;
        })
        .join("");

      // 2. Active Overlays (theme-aware CSS token palette)
      let overlaySvg = "";
      if (this.overlays.has("VEGAS")) {
        overlaySvg += ribbonSvg(ic.vegas.ema576, ic.vegas.ema676, pal.v576, 0.14);
        overlaySvg += ribbonSvg(ic.vegas.ema144, ic.vegas.ema169, pal.v144, 0.16);
        overlaySvg += lineSvg(ic.vegas.ema676, pal.v676, 1.25);
        overlaySvg += lineSvg(ic.vegas.ema576, pal.v576, 1.25);
        overlaySvg += lineSvg(ic.vegas.ema169, pal.v169, 1.35);
        overlaySvg += lineSvg(ic.vegas.ema144, pal.v144, 1.35);
        overlaySvg += lineSvg(ic.vegas.ema12, pal.v12, 1.2, "3,2");
      }
      if (this.overlays.has("BOLL")) {
        overlaySvg += ribbonSvg(ic.boll.upper, ic.boll.lower, pal.bollL, 0.08);
        overlaySvg += lineSvg(ic.boll.upper, pal.bollU, 1.2);
        overlaySvg += lineSvg(ic.boll.mid, pal.bollM, 1.15);
        overlaySvg += lineSvg(ic.boll.lower, pal.bollL, 1.2);
      }
      if (this.overlays.has("MA")) {
        overlaySvg += lineSvg(ic.ma3, pal.ma3, 1.25);
        overlaySvg += lineSvg(ic.ma2, pal.ma2, 1.25);
        overlaySvg += lineSvg(ic.ma1, pal.ma1, 1.25);
      }
      if (this.overlays.has("EMA")) {
        overlaySvg += lineSvg(ic.ema3, pal.ema3, 1.2);
        overlaySvg += lineSvg(ic.ema2, pal.ema2, 1.2);
        overlaySvg += lineSvg(ic.ema1, pal.ema1, 1.2);
      }
      if (this.overlays.has("SUPER")) {
        // Color-segmented Supertrend line (bull=upColor, bear=downColor)
        const bullPts = slice.map((_, i) => (ic.supertrend[s0 + i]?.bull ? [xPositions[i], yOf(ic.supertrend[s0 + i].val)] : null));
        const bearPts = slice.map((_, i) => (ic.supertrend[s0 + i] && !ic.supertrend[s0 + i].bull ? [xPositions[i], yOf(ic.supertrend[s0 + i].val)] : null));
        const bp = buildGapPath(bullPts);
        const brp = buildGapPath(bearPts);
        if (bp) overlaySvg += `<path d="${bp}" fill="none" stroke="${upColor}" stroke-width="1.5" />`;
        if (brp) overlaySvg += `<path d="${brp}" fill="none" stroke="${downColor}" stroke-width="1.5" />`;
      }
      if (this.overlays.has("VWAP")) {
        overlaySvg += lineSvg(ic.vwap, pal.vwap, 1.45);
      }
      if (this.overlays.has("AVL")) {
        overlaySvg += lineSvg(ic.avl, pal.avl, 1.35, "4,2");
      }
      if (this.overlays.has("SAR")) {
        overlaySvg += slice
          .map((_, i) => {
            const pt = ic.sar[s0 + i];
            if (!pt) return "";
            return `<circle cx="${xPositions[i].toFixed(1)}" cy="${yOf(pt.val).toFixed(1)}" r="2" fill="${pt.bull ? upColor : downColor}" />`;
          })
          .join("");
      }

      // 3. Binance-style Viewport High & Low callout ticks
      const mkCallout = (idx, priceVal, isHigh) => {
        const x = xPositions[idx];
        const y = yOf(priceVal);
        const goLeft = x > pad.left + cw * 0.72;
        const x2 = goLeft ? x - 18 : x + 18;
        const tx = goLeft ? x2 - 3 : x2 + 3;
        const anchor = goLeft ? "end" : "start";
        const ty = isHigh ? Math.max(pad.top + 10, y + 3) : Math.min(pad.top + ch - 4, y + 3);
        return `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${textColor}" stroke-width="0.9" opacity="0.85" />
                <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}" fill="${textPrimary}" font-size="10" font-weight="600">${fmtNum(priceVal, dec)}</text>`;
      };
      const calloutsSvg = mkCallout(hiIdx, slice[hiIdx][2], true) + mkCallout(loIdx, slice[loIdx][3], false);

      // 4. Intraday PrevClose dashed reference line
      const prevLine =
        isValidNum(this.prevClose) && (this.granularity.endsWith("m") || this.granularity === "4H")
          ? (() => {
              const py = yOf(Number(this.prevClose));
              if (py < pad.top || py > pad.top + ch) return "";
              return `<line x1="${pad.left}" y1="${py.toFixed(1)}" x2="${W - pad.right}" y2="${py.toFixed(1)}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0.55" />
                      <text x="${pad.left + 4}" y="${(py - 4).toFixed(1)}" text-anchor="start" fill="${textColor}" font-size="9.5">昨收 ${Number(this.prevClose).toFixed(dec)}</text>`;
            })()
          : "";

      // 5. Latest Price dashed line + Binance right-axis price pill
      const lastBar = slice[slice.length - 1];
      const lastC = lastBar[4];
      const lastY = Math.max(pad.top + 8, Math.min(pad.top + ch - 8, yOf(lastC)));
      const lastCol = lastC >= lastBar[1] ? upColor : downColor;
      const lastPriceTag = `<line x1="${pad.left}" y1="${lastY.toFixed(1)}" x2="${W - pad.right}" y2="${lastY.toFixed(1)}" stroke="${lastCol}" stroke-dasharray="3,3" opacity="0.7" />
        <rect x="${W - pad.right + 2}" y="${(lastY - 9).toFixed(1)}" width="${pad.right - 4}" height="18" rx="3" fill="${panelBg}" stroke="${lastCol}" stroke-width="1" />
        <text x="${W - pad.right + 7}" y="${(lastY + 3.5).toFixed(1)}" fill="${textPrimary}" font-size="10" font-weight="700">${fmtNum(lastC, dec)}</text>`;

      plotMarkup = `<g clip-path="url(#${this.uid})">${prevLine}${overlaySvg}${candles}${calloutsSvg}</g>${lastPriceTag}`;

      // 6. Sub-Pane 1: Volume + MA(5) + MA(10)
      let curTop = pad.top + ch + 8;
      if (volH > 0) {
        const vTop = curTop + 16;
        const vH = volH - 18;
        const sliceVols = slice.map((b) => Number(b[5]) || 0);
        const maxVol = Math.max(1, ...sliceVols, ...slice.map((_, i) => ic.volMa5[s0 + i] || 0), ...slice.map((_, i) => ic.volMa10[s0 + i] || 0));
        const yV = (v) => vTop + vH - ((v || 0) / maxVol) * vH;
        const vBars = slice
          .map((b, i) => {
            const x = xPositions[i];
            const col = b[4] >= b[1] ? upColor : downColor;
            const vh = Math.max(1, ((b[5] || 0) / maxVol) * vH);
            return `<rect x="${(x - candleW / 2).toFixed(1)}" y="${(vTop + vH - vh).toFixed(1)}" width="${candleW.toFixed(1)}" height="${vh.toFixed(1)}" fill="${col}" opacity="0.78" />`;
          })
          .join("");
        const vMa5Path = buildGapPath(slice.map((_, i) => (ic.volMa5[s0 + i] != null ? [xPositions[i], yV(ic.volMa5[s0 + i])] : null)));
        const vMa10Path = buildGapPath(slice.map((_, i) => (ic.volMa10[s0 + i] != null ? [xPositions[i], yV(ic.volMa10[s0 + i])] : null)));
        extraPanesMarkup += `
          <line x1="${pad.left}" y1="${curTop}" x2="${W - pad.right}" y2="${curTop}" stroke="${gridColor}" />
          <text class="sub-vol-readout" x="${pad.left + 2}" y="${curTop + 12}" fill="${textColor}" font-size="10"></text>
          <text x="${W - pad.right + 6}" y="${vTop + 8}" fill="${textColor}" font-size="9.5">${fmtCompactVol(maxVol)}</text>
          <text x="${W - pad.right + 6}" y="${vTop + vH}" fill="${textColor}" font-size="9.5">0</text>
          ${vBars}
          ${vMa5Path ? `<path d="${vMa5Path}" fill="none" stroke="${pal.ma1}" stroke-width="1.1" />` : ""}
          ${vMa10Path ? `<path d="${vMa10Path}" fill="none" stroke="${pal.ma3}" stroke-width="1.1" />` : ""}`;
        curTop += volH + 8;
      }

      // 7. Sub-Pane 2: Oscillator (MACD / RSI / KDJ / ATR / OBV)
      if (oscH > 0) {
        const oTop = curTop + 16;
        const oH = oscH - 20;
        let oscBody = "";
        let oscAxis = "";

        if (this.subOsc === "MACD") {
          const vals = [];
          for (let i = s0; i < s1; i++) {
            if (ic.macd.dif[i] != null) vals.push(ic.macd.dif[i]);
            if (ic.macd.dea[i] != null) vals.push(ic.macd.dea[i]);
            if (ic.macd.hist[i] != null) vals.push(ic.macd.hist[i]);
          }
          const absMax = Math.max(1e-4, ...vals.map(Math.abs)) * 1.15;
          const zeroY = oTop + oH / 2;
          const yO = (v) => zeroY - (v / absMax) * (oH / 2);
          oscBody += `<line x1="${pad.left}" y1="${zeroY.toFixed(1)}" x2="${W - pad.right}" y2="${zeroY.toFixed(1)}" stroke="${gridColor}" stroke-dasharray="2,2" />`;
          oscBody += slice
            .map((_, i) => {
              const hv = ic.macd.hist[s0 + i];
              if (hv == null) return "";
              const y = hv >= 0 ? yO(hv) : zeroY;
              const bh = Math.max(1, Math.abs(yO(hv) - zeroY));
              return `<rect x="${(xPositions[i] - candleW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${candleW.toFixed(1)}" height="${bh.toFixed(1)}" fill="${hv >= 0 ? upColor : downColor}" opacity="0.72" />`;
            })
            .join("");
          const difP = buildGapPath(slice.map((_, i) => (ic.macd.dif[s0 + i] != null ? [xPositions[i], yO(ic.macd.dif[s0 + i])] : null)));
          const deaP = buildGapPath(slice.map((_, i) => (ic.macd.dea[s0 + i] != null ? [xPositions[i], yO(ic.macd.dea[s0 + i])] : null)));
          if (difP) oscBody += `<path d="${difP}" fill="none" stroke="${pal.ma1}" stroke-width="1.25" />`;
          if (deaP) oscBody += `<path d="${deaP}" fill="none" stroke="${pal.ema1}" stroke-width="1.25" />`;
          oscAxis = `<text x="${W - pad.right + 6}" y="${oTop + 8}" fill="${textColor}" font-size="9.5">${absMax.toFixed(dec)}</text>
                     <text x="${W - pad.right + 6}" y="${zeroY + 3}" fill="${textColor}" font-size="9.5">0</text>
                     <text x="${W - pad.right + 6}" y="${oTop + oH}" fill="${textColor}" font-size="9.5">${(-absMax).toFixed(dec)}</text>`;
        } else if (this.subOsc === "RSI") {
          const yO = (v) => oTop + oH - (Math.max(0, Math.min(100, v)) / 100) * oH;
          [30, 50, 70].forEach((lv) => {
            const y = yO(lv);
            oscBody += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-dasharray="3,3" />`;
          });
          const p1 = buildGapPath(slice.map((_, i) => (ic.rsi1[s0 + i] != null ? [xPositions[i], yO(ic.rsi1[s0 + i])] : null)));
          const p2 = buildGapPath(slice.map((_, i) => (ic.rsi2[s0 + i] != null ? [xPositions[i], yO(ic.rsi2[s0 + i])] : null)));
          const p3 = buildGapPath(slice.map((_, i) => (ic.rsi3[s0 + i] != null ? [xPositions[i], yO(ic.rsi3[s0 + i])] : null)));
          if (p1) oscBody += `<path d="${p1}" fill="none" stroke="${pal.ma1}" stroke-width="1.2" />`;
          if (p2) oscBody += `<path d="${p2}" fill="none" stroke="${pal.ma2}" stroke-width="1.2" />`;
          if (p3) oscBody += `<path d="${p3}" fill="none" stroke="${pal.ma3}" stroke-width="1.2" />`;
          oscAxis = `<text x="${W - pad.right + 6}" y="${yO(70) + 3}" fill="${textColor}" font-size="9.5">70</text>
                     <text x="${W - pad.right + 6}" y="${yO(50) + 3}" fill="${textColor}" font-size="9.5">50</text>
                     <text x="${W - pad.right + 6}" y="${yO(30) + 3}" fill="${textColor}" font-size="9.5">30</text>`;
        } else if (this.subOsc === "KDJ") {
          const yO = (v) => oTop + oH - (Math.max(-15, Math.min(115, v)) + 15) / 130 * oH;
          [20, 50, 80].forEach((lv) => {
            const y = yO(lv);
            oscBody += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-dasharray="3,3" />`;
          });
          const pk = buildGapPath(slice.map((_, i) => (ic.kdj.K[s0 + i] != null ? [xPositions[i], yO(ic.kdj.K[s0 + i])] : null)));
          const pd = buildGapPath(slice.map((_, i) => (ic.kdj.D[s0 + i] != null ? [xPositions[i], yO(ic.kdj.D[s0 + i])] : null)));
          const pj = buildGapPath(slice.map((_, i) => (ic.kdj.J[s0 + i] != null ? [xPositions[i], yO(ic.kdj.J[s0 + i])] : null)));
          if (pk) oscBody += `<path d="${pk}" fill="none" stroke="${pal.ma1}" stroke-width="1.2" />`;
          if (pd) oscBody += `<path d="${pd}" fill="none" stroke="${pal.ema1}" stroke-width="1.2" />`;
          if (pj) oscBody += `<path d="${pj}" fill="none" stroke="${pal.ma2}" stroke-width="1.2" />`;
          oscAxis = `<text x="${W - pad.right + 6}" y="${yO(80) + 3}" fill="${textColor}" font-size="9.5">80</text>
                     <text x="${W - pad.right + 6}" y="${yO(50) + 3}" fill="${textColor}" font-size="9.5">50</text>
                     <text x="${W - pad.right + 6}" y="${yO(20) + 3}" fill="${textColor}" font-size="9.5">20</text>`;
        } else if (this.subOsc === "ATR") {
          const vals = slice.map((_, i) => ic.atr[s0 + i]).filter((v) => v != null && Number.isFinite(v));
          if (vals.length >= 2) {
            const lo = Math.min(...vals);
            const hi = Math.max(...vals);
            const span = Math.max(1e-6, hi - lo);
            const yO = (v) => oTop + oH - ((v - lo) / span) * oH;
            const pa = buildGapPath(slice.map((_, i) => (ic.atr[s0 + i] != null ? [xPositions[i], yO(ic.atr[s0 + i])] : null)));
            if (pa) oscBody += `<path d="${pa}" fill="none" stroke="${pal.atr}" stroke-width="1.4" />`;
            oscAxis = `<text x="${W - pad.right + 6}" y="${oTop + 8}" fill="${textColor}" font-size="9.5">${hi.toFixed(dec)}</text>
                       <text x="${W - pad.right + 6}" y="${oTop + oH}" fill="${textColor}" font-size="9.5">${lo.toFixed(dec)}</text>`;
          }
        } else if (this.subOsc === "OBV") {
          const vals = [];
          for (let i = s0; i < s1; i++) {
            if (ic.obv.obv[i] != null) vals.push(ic.obv.obv[i]);
            if (ic.obv.ma[i] != null) vals.push(ic.obv.ma[i]);
          }
          if (vals.length >= 2) {
            const lo = Math.min(...vals);
            const hi = Math.max(...vals);
            const span = Math.max(1, hi - lo);
            const yO = (v) => oTop + oH - ((v - lo) / span) * oH;
            const po = buildGapPath(slice.map((_, i) => (ic.obv.obv[s0 + i] != null ? [xPositions[i], yO(ic.obv.obv[s0 + i])] : null)));
            const pm = buildGapPath(slice.map((_, i) => (ic.obv.ma[s0 + i] != null ? [xPositions[i], yO(ic.obv.ma[s0 + i])] : null)));
            if (po) oscBody += `<path d="${po}" fill="none" stroke="${pal.obv}" stroke-width="1.35" />`;
            if (pm) oscBody += `<path d="${pm}" fill="none" stroke="${pal.ma1}" stroke-width="1.15" />`;
            oscAxis = `<text x="${W - pad.right + 6}" y="${oTop + 8}" fill="${textColor}" font-size="9.5">${fmtSignedCompactVol(hi)}</text>
                       <text x="${W - pad.right + 6}" y="${oTop + oH}" fill="${textColor}" font-size="9.5">${fmtSignedCompactVol(lo)}</text>`;
          }
        }

        extraPanesMarkup += `
          <line x1="${pad.left}" y1="${curTop}" x2="${W - pad.right}" y2="${curTop}" stroke="${gridColor}" />
          <text class="sub-osc-readout" x="${pad.left + 2}" y="${curTop + 12}" fill="${textColor}" font-size="10"></text>
          ${oscAxis}
          ${oscBody}`;
      }

      // 8. Top Live Indicator Readout Bar (updates dynamically on hover!)
      legendHtml = `<div class="kline-legend-bar" id="${this.uid}-legend"></div>`;
      const fmtInd = (v, d = dec) => (v != null && Number.isFinite(v) ? v.toFixed(d) : "—");
      updateLegendFn = (localIdx) => {
        const gi = s0 + localIdx;
        const barEl = this.container.querySelector(`#${this.uid}-legend`);
        if (barEl) {
          const chips = [];
          if (this.overlays.has("MA")) {
            const [m1, m2, m3] = ip.ma || DEFAULT_IND_PARAMS.ma;
            chips.push(`<span style="color:${pal.ma1}">MA(${m1}): ${fmtInd(ic.ma1[gi])}</span>`);
            chips.push(`<span style="color:${pal.ma2}">MA(${m2}): ${fmtInd(ic.ma2[gi])}</span>`);
            chips.push(`<span style="color:${pal.ma3}">MA(${m3}): ${fmtInd(ic.ma3[gi])}</span>`);
          }
          if (this.overlays.has("EMA")) {
            const [e1, e2, e3] = ip.ema || DEFAULT_IND_PARAMS.ema;
            chips.push(`<span style="color:${pal.ema1}">EMA(${e1}): ${fmtInd(ic.ema1[gi])}</span>`);
            chips.push(`<span style="color:${pal.ema2}">EMA(${e2}): ${fmtInd(ic.ema2[gi])}</span>`);
            chips.push(`<span style="color:${pal.ema3}">EMA(${e3}): ${fmtInd(ic.ema3[gi])}</span>`);
          }
          if (this.overlays.has("VEGAS")) {
            chips.push(`<span style="color:${pal.v12}">V-EMA12: ${fmtInd(ic.vegas.ema12[gi])}</span>`);
            chips.push(`<span style="color:${pal.v144}">EMA144: ${fmtInd(ic.vegas.ema144[gi])}</span>`);
            chips.push(`<span style="color:${pal.v169}">EMA169: ${fmtInd(ic.vegas.ema169[gi])}</span>`);
            if (ic.vegas.ema576[gi] != null) {
              chips.push(`<span style="color:${pal.v576}">EMA576: ${fmtInd(ic.vegas.ema576[gi])}</span>`);
              chips.push(`<span style="color:${pal.v676}">EMA676: ${fmtInd(ic.vegas.ema676[gi])}</span>`);
            }
          }
          if (this.overlays.has("BOLL")) {
            chips.push(`<span style="color:${pal.bollU}">UP: ${fmtInd(ic.boll.upper[gi])}</span>`);
            chips.push(`<span style="color:${pal.bollM}">MB: ${fmtInd(ic.boll.mid[gi])}</span>`);
            chips.push(`<span style="color:${pal.bollL}">DN: ${fmtInd(ic.boll.lower[gi])}</span>`);
          }
          if (this.overlays.has("SUPER")) {
            const st = ic.supertrend[gi];
            const [sp, sm] = ip.super || DEFAULT_IND_PARAMS.super;
            chips.push(`<span style="color:${st?.bull ? upColor : downColor}">SUPER(${sp},${sm}): ${fmtInd(st?.val)}</span>`);
          }
          if (this.overlays.has("SAR")) {
            const sv = ic.sar[gi];
            chips.push(`<span style="color:${sv?.bull ? upColor : downColor}">SAR: ${fmtInd(sv?.val)}</span>`);
          }
          if (this.overlays.has("VWAP")) {
            chips.push(`<span style="color:${pal.vwap}">VWAP: ${fmtInd(ic.vwap[gi])}</span>`);
          }
          if (this.overlays.has("AVL")) {
            chips.push(`<span style="color:${pal.avl}">AVL: ${fmtInd(ic.avl[gi])}</span>`);
          }
          barEl.innerHTML = chips.length ? chips.join("") : `<span class="muted">未叠加主图指标（可在下方指标栏点选 MA / 维加斯通道 / BOLL / SUPER / SAR / VWAP / AVL）</span>`;
        }

        const volTxt = this.container.querySelector(".sub-vol-readout");
        if (volTxt) {
          volTxt.textContent = `Vol: ${fmtCompactVol(slice[localIdx][5])}   MA(5): ${fmtCompactVol(ic.volMa5[gi])}   MA(10): ${fmtCompactVol(ic.volMa10[gi])}`;
        }
        const oscTxt = this.container.querySelector(".sub-osc-readout");
        if (oscTxt) {
          if (this.subOsc === "MACD") {
            const [mf, ms, msig] = ip.macd || DEFAULT_IND_PARAMS.macd;
            oscTxt.textContent = `MACD(${mf},${ms},${msig})   DIF: ${fmtInd(ic.macd.dif[gi], dec)}   DEA: ${fmtInd(ic.macd.dea[gi], dec)}   MACD: ${fmtInd(ic.macd.hist[gi], dec)}`;
          } else if (this.subOsc === "RSI") {
            const [r1, r2, r3] = ip.rsi || DEFAULT_IND_PARAMS.rsi;
            oscTxt.textContent = `RSI(${r1}/${r2}/${r3})   RSI${r1}: ${fmtInd(ic.rsi1[gi], 1)}   RSI${r2}: ${fmtInd(ic.rsi2[gi], 1)}   RSI${r3}: ${fmtInd(ic.rsi3[gi], 1)}`;
          } else if (this.subOsc === "KDJ") {
            oscTxt.textContent = `KDJ(9,3,3)   K: ${fmtInd(ic.kdj.K[gi], 1)}   D: ${fmtInd(ic.kdj.D[gi], 1)}   J: ${fmtInd(ic.kdj.J[gi], 1)}`;
          } else if (this.subOsc === "ATR") {
            oscTxt.textContent = `ATR(${ip.atr || DEFAULT_IND_PARAMS.atr})   ${fmtInd(ic.atr[gi], dec)}`;
          } else if (this.subOsc === "OBV") {
            oscTxt.textContent = `OBV   ${fmtSignedCompactVol(ic.obv.obv[gi])}   MA(10): ${fmtSignedCompactVol(ic.obv.ma[gi])}`;
          }
        }
      };

      tooltipFn = (idx) => {
        updateLegendFn(idx);
        const [d, o, h, l, c, v] = slice[idx];
        const prevC = idx > 0 ? slice[idx - 1][4] : (isValidNum(this.prevClose) ? Number(this.prevClose) : o);
        const pct = prevC > 0 ? ((c - prevC) / prevC) * 100 : 0;
        const amp = prevC > 0 ? ((h - l) / prevC) * 100 : 0;
        return `<div class="tt-date">${escHtml(d)}</div>
                <div class="tt-row"><span>开 / 收</span><span>${fmtNum(o, dec)} / <strong>${fmtNum(c, dec)}</strong></span></div>
                <div class="tt-row"><span>高 / 低</span><span>${fmtNum(h, dec)} / ${fmtNum(l, dec)}</span></div>
                <div class="tt-row"><span>涨跌 / 振幅</span><span class="${pct >= 0 ? "val-up" : "val-down"}">${fmtSigned(pct, 2, "%")} (${amp.toFixed(2)}%)</span></div>
                <div class="tt-row"><span>成交量</span><span>${v > 0 ? fmtCompactVol(v) : "—"}</span></div>`;
      };
    } else {
      // Normalized multi-series (re-normalized dynamically to 100 at first visible point!)
      const activeSeries = this.seriesConfig.filter((s) => !this.hiddenKeys.has(s.key));
      const normalized = activeSeries.map((s) => {
        const firstVal = slice.find((r) => isValidNum(r[s.key]))?.[s.key];
        const base = isValidNum(firstVal) && Number(firstVal) > 0 ? Number(firstVal) : null;
        const vals = slice.map((r) => (base && isValidNum(r[s.key]) ? (Number(r[s.key]) / base) * 100 : null));
        return { ...s, vals };
      });
      const allVals = normalized.flatMap((s) => s.vals).filter(isValidNum);
      if (allVals.length < 2) {
        this.container.innerHTML = `<div class="chart-empty">请至少勾选一个有效数据序列</div>`;
        return;
      }

      const tVals = allVals.map(transformVal);
      yTicksInfo = computeNiceTicks(Math.min(...tVals), Math.max(...tVals), 6);
      const yOf = (v) => pad.top + ch - ((transformVal(v) - yTicksInfo.min) / Math.max(1e-9, yTicksInfo.max - yTicksInfo.min)) * ch;

      const base100Y = yOf(100);
      const baseLine =
        base100Y >= pad.top && base100Y <= pad.top + ch
          ? `<line x1="${pad.left}" y1="${base100Y.toFixed(1)}" x2="${W - pad.right}" y2="${base100Y.toFixed(1)}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0.45" />`
          : "";

      const paths = normalized
        .map((s) => {
          const d = buildGapPath(s.vals.map((v, i) => (v != null ? [xPositions[i], yOf(v)] : null)));
          return d ? `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="1.9" />` : "";
        })
        .join("");

      plotMarkup = `<g clip-path="url(#${this.uid})">${baseLine}${paths}</g>`;
      legendHtml = `<div class="series-toggles">${this.seriesConfig
        .map((s) => {
          const off = this.hiddenKeys.has(s.key);
          return `<button type="button" class="series-pill ${off ? "off" : ""}" data-skey="${s.key}">
            <i class="swatch-line" style="background:${s.color}"></i>${escHtml(s.label)}
          </button>`;
        })
        .join("")}</div>`;

      tooltipFn = (idx) => {
        const r = slice[idx];
        const lines = normalized
          .map((s) => {
            const v = s.vals[idx];
            const raw = r[s.key];
            const txt = v != null ? `${v.toFixed(1)} (${fmtSigned(v - 100, 1, "%")} · ${fmtNum(raw, 2)})` : "—";
            return `<div class="tt-row"><span style="color:${s.color}">${escHtml(s.label)}</span><span>${txt}</span></div>`;
          })
          .join("");
        return `<div class="tt-date">${escHtml(r.date)}</div>${lines}`;
      };
    }

    const yGrid = yTicksInfo.ticks
      .map((tv) => {
        const y = pad.top + ch - ((tv - yTicksInfo.min) / Math.max(1e-9, yTicksInfo.max - yTicksInfo.min)) * ch;
        if (y < pad.top - 2 || y > pad.top + ch + 2) return "";
        const disp = this.logScale ? Math.pow(10, tv) : tv;
        const lbl = Math.abs(disp) < 20 ? disp.toFixed(3) : disp.toFixed(2);
        const textNode = isOhlc
          ? `<text x="${W - pad.right + 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="start" fill="${textColor}" font-size="10">${lbl}</text>`
          : `<text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${Math.abs(disp) < 20 ? disp.toFixed(2) : disp.toFixed(1)}</text>`;
        return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />${textNode}`;
      })
      .join("");

    const xTicks = selectNaturalDateLabels(dates, isNarrow ? 4 : 6);
    const vGrid = isOhlc
      ? xTicks
          .map(({ idx }) => `<line x1="${xPositions[idx].toFixed(1)}" y1="${pad.top}" x2="${xPositions[idx].toFixed(1)}" y2="${H - pad.bottom}" stroke="${gridColor}" opacity="0.55" />`)
          .join("")
      : "";

    const xLabelNodes = xTicks
      .map(
        ({ idx, text }) =>
          `<text x="${xPositions[idx].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="10">${escHtml(text)}</text>`
      )
      .join("");

    // Bottom Navigator Slider (miniature overview of ALL history)
    const navH = 30;
    const leftPct = (this.startIdx / (n - 1)) * 100;
    const widthPct = Math.max(3, ((this.endIdx - this.startIdx) / (n - 1)) * 100);
    const navVals = this.displayRows.map((r) => (Array.isArray(r) ? r[4] : r[this.seriesConfig[0]?.key])).filter(isValidNum);
    let navSpark = "";
    if (navVals.length >= 2) {
      const nMin = Math.min(...navVals);
      const nMax = Math.max(...navVals);
      const nSpan = nMax - nMin || 1;
      const pts = this.displayRows
        .map((r, i) => {
          const val = Array.isArray(r) ? r[4] : r[this.seriesConfig[0]?.key];
          if (!isValidNum(val)) return null;
          return [(i / (n - 1)) * W, navH - 4 - ((Number(val) - nMin) / nSpan) * (navH - 8)];
        });
      const np = buildGapPath(pts);
      navSpark = `<svg class="nav-spark" viewBox="0 0 ${W} ${navH}" preserveAspectRatio="none"><path d="${np}" fill="none" stroke="${accentColor}" stroke-width="1.2" opacity="0.6" /></svg>`;
    }

    const hCrossMarkup = isOhlc
      ? `<line class="crosshair-h" x1="${pad.left}" y1="0" x2="${W - pad.right}" y2="0" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
         <g class="crosshair-price-tag" opacity="0">
           <rect x="${W - pad.right + 2}" y="-9" width="${pad.right - 4}" height="18" rx="3" fill="${borderStrong}" />
           <text class="crosshair-price-txt" x="${W - pad.right + 6}" y="3.5" fill="${textPrimary}" font-size="9.5" font-weight="700"></text>
         </g>`
      : "";

    this.container.innerHTML = `
      ${legendHtml}
      <div class="chart-canvas-wrap" tabindex="0" aria-label="交互式金融图表（支持滚轮/双指缩放、鼠标/触摸拖动平移与左右键移动）">
        <svg class="interactive-svg" viewBox="0 0 ${W} ${H}">
          <defs><clipPath id="${this.uid}"><rect x="${pad.left}" y="${pad.top}" width="${cw}" height="${ch}" /></clipPath></defs>
          ${vGrid}
          ${yGrid}
          ${plotMarkup}
          ${extraPanesMarkup}
          ${hCrossMarkup}
          <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
          ${xLabelNodes}
        </svg>
      </div>
      <div class="nav-slider" aria-label="时间轴导航条">
        ${navSpark}
        <div class="nav-window" style="left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%">
          <span class="nav-handle nav-handle-l" data-drag="left" title="拖动调整起始时间"></span>
          <span class="nav-handle nav-handle-r" data-drag="right" title="拖动调整结束时间"></span>
        </div>
      </div>`;

    if (updateLegendFn) updateLegendFn(slice.length - 1);
    const yMeta = isOhlc ? { top: pad.top, ch, min: yTicksInfo.min, max: yTicksInfo.max, dec: priceDec } : null;
    this.bindInteractions(slice.length, xPositions, tooltipFn, updateLegendFn, yMeta);
  }

  bindInteractions(count, xPositions, tooltipFn, updateLegendFn = null, yMeta = null) {
    const wrap = this.container.querySelector(".chart-canvas-wrap");
    const svg = this.container.querySelector(".interactive-svg");
    const vline = this.container.querySelector(".crosshair-v");
    const hline = this.container.querySelector(".crosshair-h");
    const priceTag = this.container.querySelector(".crosshair-price-tag");
    const priceTxt = this.container.querySelector(".crosshair-price-txt");

    // Series visibility toggles
    this.container.querySelectorAll(".series-pill").forEach((btn) => {
      btn.addEventListener("click", () => this.toggleSeries(btn.dataset.skey));
    });

    const hideCrosshair = () => {
      if (vline) vline.setAttribute("opacity", "0");
      if (hline) hline.setAttribute("opacity", "0");
      if (priceTag) priceTag.setAttribute("opacity", "0");
      hideTooltip();
    };

    if (svg && vline && count >= 1) {
      let dragging = false;
      let dragStartX = 0;
      let dragOrigStart = 0;
      let dragOrigEnd = 0;

      const updateHoverAt = (clientX, clientY, rawEvt) => {
        if (dragging) return;
        const rect = svg.getBoundingClientRect();
        if (clientX == null || rect.width <= 0 || rect.height <= 0) return;
        const vb = svg.viewBox.baseVal;
        const svgX = ((clientX - rect.left) / rect.width) * vb.width;
        let best = 0;
        let bestDist = Infinity;
        for (let i = 0; i < xPositions.length; i++) {
          const d = Math.abs(xPositions[i] - svgX);
          if (d < bestDist) { bestDist = d; best = i; }
        }
        this.cursorIdx = best;
        vline.setAttribute("x1", xPositions[best].toFixed(1));
        vline.setAttribute("x2", xPositions[best].toFixed(1));
        vline.setAttribute("opacity", "0.85");

        if (hline && priceTag && priceTxt && yMeta && clientY != null) {
          const svgY = ((clientY - rect.top) / rect.height) * vb.height;
          if (svgY >= yMeta.top && svgY <= yMeta.top + yMeta.ch) {
            const frac = 1 - (svgY - yMeta.top) / yMeta.ch;
            const rawVal = yMeta.min + frac * (yMeta.max - yMeta.min);
            const dispVal = this.logScale ? Math.pow(10, rawVal) : rawVal;
            hline.setAttribute("y1", svgY.toFixed(1));
            hline.setAttribute("y2", svgY.toFixed(1));
            hline.setAttribute("opacity", "0.75");
            priceTag.setAttribute("transform", `translate(0, ${svgY.toFixed(1)})`);
            priceTag.setAttribute("opacity", "1");
            priceTxt.textContent = fmtNum(dispVal, yMeta.dec);
          } else {
            hline.setAttribute("opacity", "0");
            priceTag.setAttribute("opacity", "0");
          }
        }
        showTooltip(rawEvt, tooltipFn(best));
      };

      svg.addEventListener("mousemove", (e) => updateHoverAt(e.clientX, e.clientY, e));
      svg.addEventListener("mouseleave", () => {
        if (!dragging) {
          hideCrosshair();
          if (updateLegendFn) updateLegendFn(count - 1);
        }
      });

      // Mouse wheel zoom
      svg.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          const rect = svg.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
          this.zoom(e.deltaY > 0 ? 1.2 : 0.82, ratio);
        },
        { passive: false }
      );

      // Mouse drag to pan
      svg.addEventListener("mousedown", (e) => {
        dragging = true;
        dragStartX = e.clientX;
        dragOrigStart = this.startIdx;
        dragOrigEnd = this.endIdx;
        hideCrosshair();

        const onMove = (ev) => {
          if (!dragging) return;
          const rect = svg.getBoundingClientRect();
          const span = dragOrigEnd - dragOrigStart;
          const deltaBars = -Math.round(((ev.clientX - dragStartX) / Math.max(1, rect.width)) * span);
          const n = this.displayRows.length;
          let s = dragOrigStart + deltaBars;
          let en = s + span;
          if (s < 0) { s = 0; en = span; }
          if (en > n - 1) { en = n - 1; s = Math.max(0, en - span); }
          if (s !== this.startIdx || en !== this.endIdx) {
            this.startIdx = s;
            this.endIdx = en;
            this.render();
          }
        };
        const onUp = () => {
          dragging = false;
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      });

      // Touch drag-to-pan, 2-finger pinch-to-zoom, and tap-to-inspect (listeners on window survive re-render)
      svg.addEventListener(
        "touchstart",
        (e) => {
          const rect = svg.getBoundingClientRect();
          if (e.touches.length === 2) {
            e.preventDefault();
            hideCrosshair();
            let lastDist = Math.hypot(
              e.touches[0].clientX - e.touches[1].clientX,
              e.touches[0].clientY - e.touches[1].clientY
            );
            const onPinch = (ev) => {
              if (ev.touches.length !== 2) return;
              ev.preventDefault();
              const curDist = Math.hypot(
                ev.touches[0].clientX - ev.touches[1].clientX,
                ev.touches[0].clientY - ev.touches[1].clientY
              );
              if (curDist > 10 && lastDist > 10 && Math.abs(curDist - lastDist) > 4) {
                const midX = (ev.touches[0].clientX + ev.touches[1].clientX) / 2;
                const ratio = Math.min(1, Math.max(0, (midX - rect.left) / Math.max(1, rect.width)));
                this.zoom(lastDist / curDist, ratio);
                lastDist = curDist;
              }
            };
            const endPinch = () => {
              window.removeEventListener("touchmove", onPinch);
              window.removeEventListener("touchend", endPinch);
              window.removeEventListener("touchcancel", endPinch);
            };
            window.addEventListener("touchmove", onPinch, { passive: false });
            window.addEventListener("touchend", endPinch);
            window.addEventListener("touchcancel", endPinch);
            return;
          }

          if (e.touches.length === 1) {
            const t0 = e.touches[0];
            const startX = t0.clientX;
            const startY = t0.clientY;
            const origS = this.startIdx;
            const origE = this.endIdx;
            let mode = "tap"; // tap | pan | scroll

            const onTouchMove = (ev) => {
              if (ev.touches.length !== 1) return;
              const t = ev.touches[0];
              const dx = t.clientX - startX;
              const dy = t.clientY - startY;
              if (mode === "tap") {
                if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
                  mode = "pan";
                  hideCrosshair();
                } else if (Math.abs(dy) > 10) {
                  mode = "scroll";
                }
              }
              if (mode === "pan") {
                ev.preventDefault();
                const span = origE - origS;
                const deltaBars = -Math.round((dx / Math.max(1, rect.width)) * span);
                const n = this.displayRows.length;
                let s = origS + deltaBars;
                let en = s + span;
                if (s < 0) { s = 0; en = span; }
                if (en > n - 1) { en = n - 1; s = Math.max(0, en - span); }
                if (s !== this.startIdx || en !== this.endIdx) {
                  this.startIdx = s;
                  this.endIdx = en;
                  this.render();
                }
              }
            };
            const onTouchEnd = () => {
              if (mode === "tap") updateHoverAt(startX, startY, e);
              window.removeEventListener("touchmove", onTouchMove);
              window.removeEventListener("touchend", onTouchEnd);
              window.removeEventListener("touchcancel", onTouchEnd);
            };
            window.addEventListener("touchmove", onTouchMove, { passive: false });
            window.addEventListener("touchend", onTouchEnd);
            window.addEventListener("touchcancel", onTouchEnd);
          }
        },
        { passive: false }
      );

      // Double-click reset to full range
      svg.addEventListener("dblclick", () => this.applyRangePreset("ALL"));
    }

    // Keyboard navigation (← / → step cursor, Shift+←/→ pan screen)
    wrap?.addEventListener("keydown", (e) => {
      const span = Math.max(4, this.endIdx - this.startIdx);
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (e.shiftKey) this.pan(-Math.round(span * 0.5));
        else {
          this.cursorIdx = Math.max(0, (this.cursorIdx ?? count - 1) - 1);
          if (vline) {
            vline.setAttribute("x1", xPositions[this.cursorIdx].toFixed(1));
            vline.setAttribute("x2", xPositions[this.cursorIdx].toFixed(1));
            vline.setAttribute("opacity", "0.85");
          }
          if (updateLegendFn) updateLegendFn(this.cursorIdx);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (e.shiftKey) this.pan(Math.round(span * 0.5));
        else {
          this.cursorIdx = Math.min(count - 1, (this.cursorIdx ?? 0) + 1);
          if (vline) {
            vline.setAttribute("x1", xPositions[this.cursorIdx].toFixed(1));
            vline.setAttribute("x2", xPositions[this.cursorIdx].toFixed(1));
            vline.setAttribute("opacity", "0.85");
          }
          if (updateLegendFn) updateLegendFn(this.cursorIdx);
        }
      }
    });

    // Bottom Navigator Slider drag (Mouse + Touch)
    const slider = this.container.querySelector(".nav-slider");
    const navWin = this.container.querySelector(".nav-window");
    if (slider && navWin) {
      const n = this.displayRows.length;
      const startSliderDrag = (startX, mode, isTouch) => {
        const rect = slider.getBoundingClientRect();
        const origS = this.startIdx;
        const origE = this.endIdx;
        const onDrag = (ev) => {
          const clientX = isTouch ? ev.touches?.[0]?.clientX : ev.clientX;
          if (clientX == null) return;
          if (isTouch) ev.preventDefault();
          const deltaIdx = Math.round(((clientX - startX) / Math.max(1, rect.width)) * (n - 1));
          if (mode === "left") {
            this.startIdx = Math.max(0, Math.min(origE - 4, origS + deltaIdx));
          } else if (mode === "right") {
            this.endIdx = Math.min(n - 1, Math.max(origS + 4, origE + deltaIdx));
          } else {
            const span = origE - origS;
            let s = origS + deltaIdx;
            let en = s + span;
            if (s < 0) { s = 0; en = span; }
            if (en > n - 1) { en = n - 1; s = Math.max(0, en - span); }
            this.startIdx = s;
            this.endIdx = en;
          }
          this.render();
        };
        const stopDrag = () => {
          window.removeEventListener(isTouch ? "touchmove" : "mousemove", onDrag);
          window.removeEventListener(isTouch ? "touchend" : "mouseup", stopDrag);
          if (isTouch) window.removeEventListener("touchcancel", stopDrag);
        };
        window.addEventListener(isTouch ? "touchmove" : "mousemove", onDrag, isTouch ? { passive: false } : undefined);
        window.addEventListener(isTouch ? "touchend" : "mouseup", stopDrag);
        if (isTouch) window.addEventListener("touchcancel", stopDrag);
      };

      navWin.addEventListener("mousedown", (e) => {
        e.preventDefault();
        startSliderDrag(e.clientX, e.target.dataset.drag || "window", false);
      });
      navWin.addEventListener(
        "touchstart",
        (e) => {
          if (e.touches.length !== 1) return;
          e.preventDefault();
          startSliderDrag(e.touches[0].clientX, e.target.dataset.drag || "window", true);
        },
        { passive: false }
      );
    }
  }
}

// ==================== SPECIALIZED CHARTS (BONDS & ETF FLOW) ====================

export function renderYieldCurveChart(container, bonds) {
  if (!container) return;
  const cn = (bonds?.cn_curve || []).filter((x) => isValidNum(x.yield));
  const us = (bonds?.us_curve || []).filter((x) => isValidNum(x.yield));
  const order = ["1M", "3M", "6M", "1Y", "2Y", "3Y", "5Y", "7Y", "10Y", "30Y"];
  const present = order.filter((t) => cn.some((x) => x.tenor === t) || us.some((x) => x.tenor === t));
  if (!present.length) {
    container.innerHTML = `<div class="chart-empty">中美国债收益率曲线数据暂缺</div>`;
    return;
  }

  const W = 560;
  const H = 230;
  const pad = { top: 24, right: 24, bottom: 30, left: 48 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const allY = [...cn, ...us].map((x) => Number(x.yield));
  const yInfo = computeNiceTicks(Math.min(...allY), Math.max(...allY), 6);
  const xOf = (i) => pad.left + (present.length === 1 ? cw / 2 : (i / (present.length - 1)) * cw);
  const yOf = (v) => pad.top + ch - ((v - yInfo.min) / Math.max(0.05, yInfo.max - yInfo.min)) * ch;

  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";
  const usColor = getCssVar("--s-2") || "#38BDF8";
  const cnColor = getCssVar("--s-3") || "#F6465D";

  const yGrid = yInfo.ticks
    .map((v) => {
      const y = yOf(v);
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${v.toFixed(2)}%</text>`;
    })
    .join("");

  const drawCurve = (arr, color) => {
    const map = Object.fromEntries(arr.map((x) => [x.tenor, x]));
    const pts = [];
    let dots = "";
    present.forEach((t, idx) => {
      if (!map[t]) return;
      const x = xOf(idx);
      const y = yOf(Number(map[t].yield));
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="${color}"><title>${t}: ${Number(map[t].yield).toFixed(3)}%</title></circle>
               <text x="${x.toFixed(1)}" y="${(y - 8).toFixed(1)}" text-anchor="middle" fill="${color}" font-size="9.5" font-weight="600">${Number(map[t].yield).toFixed(2)}</text>`;
    });
    return pts.length ? `<polyline fill="none" stroke="${color}" stroke-width="2" points="${pts.join(" ")}" />${dots}` : "";
  };

  const xLabels = present
    .map((t, i) => `<text x="${xOf(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="10.5">${t}</text>`)
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="中美主权国债收益率曲线">
      <g transform="translate(${pad.left}, 12)">
        <rect width="10" height="3" y="-4" fill="${usColor}" />
        <text x="14" y="0" fill="${textColor}" font-size="10.5">美国国债${us.length ? "" : " (暂缺)"}</text>
        <rect x="92" width="10" height="3" y="-4" fill="${cnColor}" />
        <text x="106" y="0" fill="${textColor}" font-size="10.5">中国国债${cn.length ? "" : " (暂缺)"}</text>
      </g>
      ${yGrid}
      ${drawCurve(us, usColor)}
      ${drawCurve(cn, cnColor)}
      ${xLabels}
    </svg>`;
}

export function renderYieldHistoryChart(container, records, rangeKey = "3M", spreadMode = false) {
  if (!container) return;
  const nDays = { "1M": 22, "3M": 66, "6M": 132, "1Y": 260 }[rangeKey] || 66;
  const rows = (records || []).slice(-nDays).filter((r) => isValidNum(r.us_10y_yield) || isValidNum(r.cn_10y_yield));
  if (rows.length < 2) {
    container.innerHTML = `<div class="chart-empty">暂无足够国债历史序列</div>`;
    return;
  }

  const W = 580;
  const H = 235;
  const pad = { top: 24, right: 20, bottom: 30, left: 52 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;
  const xPos = rows.map((_, i) => pad.left + (i / (rows.length - 1)) * cw);
  const dates = rows.map((r) => r.date);
  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";
  const usColor = getCssVar("--s-2") || "#38BDF8";
  const cnColor = getCssVar("--s-3") || "#F6465D";
  const accentColor = getCssVar("--s-1") || "#F0B90B";

  if (spreadMode) {
    const spreads = rows.map((r) =>
      isValidNum(r.us_10y_yield) && isValidNum(r.cn_10y_yield)
        ? Math.round((Number(r.us_10y_yield) - Number(r.cn_10y_yield)) * 100)
        : null
    );
    const valid = spreads.filter(isValidNum);
    if (valid.length < 2) {
      container.innerHTML = `<div class="chart-empty">缺少中债 10Y 真实连续序列，暂无法绘制中美利差</div>`;
      return;
    }
    const yInfo = computeNiceTicks(Math.min(...valid), Math.max(...valid), 6);
    const yOf = (v) => pad.top + ch - ((v - yInfo.min) / Math.max(1, yInfo.max - yInfo.min)) * ch;
    const yGrid = yInfo.ticks
      .map((v) => `<line x1="${pad.left}" y1="${yOf(v).toFixed(1)}" x2="${W - pad.right}" y2="${yOf(v).toFixed(1)}" stroke="${gridColor}" />
                   <text x="${pad.left - 8}" y="${(yOf(v) + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${v.toFixed(0)}bp</text>`)
      .join("");
    const path = buildGapPath(spreads.map((v, i) => (v != null ? [xPos[i], yOf(v)] : null)));
    const xLbls = selectNaturalDateLabels(dates, 5)
      .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="10">${text}</text>`)
      .join("");

    container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}">
      <text x="${pad.left}" y="12" fill="${accentColor}" font-size="10.5" font-weight="600">US10Y − CN10Y 利差 (bp)</text>
      ${yGrid}<path d="${path}" fill="none" stroke="${accentColor}" stroke-width="2" />
      <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />${xLbls}</svg>`;
    attachSimpleHover(container, xPos, (i) => `<div class="tt-date">${rows[i].date}</div><div class="tt-row"><span style="color:${accentColor}">中美利差</span><span>${spreads[i] != null ? `${spreads[i]} bp` : "—"}</span></div><div class="tt-row"><span style="color:${usColor}">美债10Y</span><span>${fmtNum(rows[i].us_10y_yield, 3, "%")}</span></div><div class="tt-row"><span style="color:${cnColor}">中债10Y</span><span>${fmtNum(rows[i].cn_10y_yield, 3, "%")}</span></div>`);
    return;
  }

  const usVals = rows.map((r) => (isValidNum(r.us_10y_yield) ? Number(r.us_10y_yield) : null));
  const cnVals = rows.map((r) => (isValidNum(r.cn_10y_yield) ? Number(r.cn_10y_yield) : null));
  const all = [...usVals, ...cnVals].filter(isValidNum);
  const yInfo = computeNiceTicks(Math.min(...all), Math.max(...all), 6);
  const yOf = (v) => pad.top + ch - ((v - yInfo.min) / Math.max(0.1, yInfo.max - yInfo.min)) * ch;

  const yGrid = yInfo.ticks
    .map((v) => `<line x1="${pad.left}" y1="${yOf(v).toFixed(1)}" x2="${W - pad.right}" y2="${yOf(v).toFixed(1)}" stroke="${gridColor}" />
                 <text x="${pad.left - 8}" y="${(yOf(v) + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${v.toFixed(2)}%</text>`)
    .join("");
  const usPath = buildGapPath(usVals.map((v, i) => (v != null ? [xPos[i], yOf(v)] : null)));
  const cnPath = buildGapPath(cnVals.map((v, i) => (v != null ? [xPos[i], yOf(v)] : null)));
  const xLbls = selectNaturalDateLabels(dates, 5)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="10">${text}</text>`)
    .join("");

  container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}">
    <g transform="translate(${pad.left}, 12)">
      <rect width="10" height="3" y="-4" fill="${usColor}" /><text x="14" y="0" fill="${textColor}" font-size="10.5">美债 10Y</text>
      <rect x="82" width="10" height="3" y="-4" fill="${cnColor}" /><text x="96" y="0" fill="${textColor}" font-size="10.5">中债 10Y</text>
      <text x="${cw}" y="0" text-anchor="end" fill="${textColor}" font-size="10">同 Y 轴 (%)</text>
    </g>
    ${yGrid}
    ${usPath ? `<path d="${usPath}" fill="none" stroke="${usColor}" stroke-width="2" />` : ""}
    ${cnPath ? `<path d="${cnPath}" fill="none" stroke="${cnColor}" stroke-width="2" />` : ""}
    <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />${xLbls}</svg>`;

  attachSimpleHover(container, xPos, (i) => {
    const r = rows[i];
    const sp = isValidNum(r.us_10y_yield) && isValidNum(r.cn_10y_yield) ? `${Math.round((r.us_10y_yield - r.cn_10y_yield) * 100)} bp` : "—";
    return `<div class="tt-date">${r.date}</div>
            <div class="tt-row"><span style="color:${usColor}">美债 10Y</span><span>${fmtNum(r.us_10y_yield, 3, "%")}</span></div>
            <div class="tt-row"><span style="color:${cnColor}">中债 10Y</span><span>${fmtNum(r.cn_10y_yield, 3, "%")}</span></div>
            <div class="tt-row"><span>中美利差</span><span>${sp}</span></div>`;
  });
}

export function renderEtfFlowChart(container, records, rangeKey = "3M") {
  if (!container) return;
  const nDays = { "1M": 22, "3M": 66, "6M": 132, "1Y": 260 }[rangeKey] || 66;
  const rows = (records || []).slice(-nDays);
  const valid = rows.filter((r) => isValidNum(r.cn_etf_net_flow_yi));
  if (!valid.length) {
    container.innerHTML = `<div class="chart-empty">所选区间暂无交易所官方份额净申赎数据（缺失日不补 0）。<br/><span class="muted">下次交易日 21:30 上交所/深交所披露份额后自动同步更新。</span></div>`;
    return;
  }

  const W = 880;
  const H = 240;
  const pad = { top: 24, right: 56, bottom: 30, left: 54 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  let cum = 0;
  const cums = rows.map((r) => (isValidNum(r.cn_etf_net_flow_yi) ? Number((cum += Number(r.cn_etf_net_flow_yi)).toFixed(2)) : null));
  const maxBar = Math.max(10, ...valid.map((r) => Math.abs(Number(r.cn_etf_net_flow_yi)))) * 1.15;
  const validC = cums.filter(isValidNum);
  const cInfo = computeNiceTicks(Math.min(0, ...validC), Math.max(0, ...validC), 5);

  const stepX = cw / rows.length;
  const xPos = rows.map((_, i) => pad.left + i * stepX + stepX / 2);
  const barW = Math.min(20, Math.max(3, stepX * 0.58));
  const zeroY = pad.top + ch / 2;
  const yBar = (v) => zeroY - (v / maxBar) * (ch / 2);
  const yCum = (v) => pad.top + ch - ((v - cInfo.min) / Math.max(1, cInfo.max - cInfo.min)) * ch;

  const upColor = getCssVar("--up") || "#F6465D";
  const downColor = getCssVar("--down") || "#0ECB81";
  const accentColor = getCssVar("--s-1") || "#F0B90B";
  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";

  const bars = rows
    .map((r, i) => {
      if (!isValidNum(r.cn_etf_net_flow_yi)) return "";
      const v = Number(r.cn_etf_net_flow_yi);
      const y = v >= 0 ? yBar(v) : zeroY;
      const h = Math.max(2, Math.abs(yBar(v) - zeroY));
      return `<rect x="${(xPos[i] - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${v >= 0 ? upColor : downColor}" opacity="0.88" />`;
    })
    .join("");
  const cumPath = buildGapPath(cums.map((v, i) => (v != null ? [xPos[i], yCum(v)] : null)));
  const xLbls = selectNaturalDateLabels(rows.map((r) => r.date), 7)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="10">${text}</text>`)
    .join("");

  container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}">
    <g transform="translate(${pad.left}, 12)">
      <rect width="10" height="8" y="-7" fill="${upColor}" rx="1" /><text x="14" y="0" fill="${textColor}" font-size="10.5">单日净流入(亿)</text>
      <rect x="115" width="10" height="8" y="-7" fill="${downColor}" rx="1" /><text x="129" y="0" fill="${textColor}" font-size="10.5">单日净流出(亿)</text>
      <rect x="232" width="12" height="3" y="-4" fill="${accentColor}" /><text x="248" y="0" fill="${textColor}" font-size="10.5">区间累计(右轴)</text>
    </g>
    <line x1="${pad.left}" y1="${pad.top}" x2="${W - pad.right}" y2="${pad.top}" stroke="${gridColor}" />
    <line x1="${pad.left}" y1="${zeroY}" x2="${W - pad.right}" y2="${zeroY}" stroke="${gridColor}" stroke-width="1.3" />
    <line x1="${pad.left}" y1="${pad.top + ch}" x2="${W - pad.right}" y2="${pad.top + ch}" stroke="${gridColor}" />
    <text x="${pad.left - 8}" y="${pad.top + 4}" text-anchor="end" fill="${textColor}" font-size="10">+${maxBar.toFixed(0)}亿</text>
    <text x="${pad.left - 8}" y="${zeroY + 4}" text-anchor="end" fill="${textColor}" font-size="10">0</text>
    <text x="${pad.left - 8}" y="${pad.top + ch + 4}" text-anchor="end" fill="${textColor}" font-size="10">-${maxBar.toFixed(0)}亿</text>
    <text x="${W - pad.right + 8}" y="${pad.top + 4}" text-anchor="start" fill="${accentColor}" font-size="10">${cInfo.max.toFixed(0)}亿</text>
    <text x="${W - pad.right + 8}" y="${pad.top + ch + 4}" text-anchor="start" fill="${accentColor}" font-size="10">${cInfo.min.toFixed(0)}亿</text>
    ${bars}
    ${cumPath ? `<path d="${cumPath}" fill="none" stroke="${accentColor}" stroke-width="2" />` : ""}
    <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />${xLbls}</svg>`;

  attachSimpleHover(container, xPos, (i) => `<div class="tt-date">${rows[i].date}</div><div class="tt-row"><span>单日净申赎</span><span>${rows[i].cn_etf_net_flow_yi != null ? fmtSigned(rows[i].cn_etf_net_flow_yi, 2, " 亿") : "数据暂缺"}</span></div><div class="tt-row"><span style="color:${accentColor}">区间累计</span><span>${cums[i] != null ? fmtSigned(cums[i], 2, " 亿") : "—"}</span></div>`);
}

// ==================== v4 SPECIALIZED CHARTS (TEMPERATURE & EQUITY-BOND) ====================

export function renderTemperatureHistoryChart(container, tempObj) {
  if (!container) return;
  const rows = tempObj?.history || [];
  if (rows.length < 2) {
    container.innerHTML = `<div class="chart-empty">暂无足够历史温度序列</div>`;
    return;
  }

  const W = 860;
  const H = 230;
  const pad = { top: 24, right: 56, bottom: 28, left: 46 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const dates = rows.map((r) => r[0]);
  const scores = rows.map((r) => Number(r[1]));
  const closes = rows.map((r) => Number(r[2]));

  const xPos = rows.map((_, i) => pad.left + (i / (rows.length - 1)) * cw);
  const yTemp = (v) => pad.top + ch - (Math.max(0, Math.min(100, v)) / 100) * ch;

  const pxInfo = computeNiceTicks(Math.min(...closes), Math.max(...closes), 5);
  const yPx = (v) => pad.top + ch - ((v - pxInfo.min) / Math.max(1e-6, pxInfo.max - pxInfo.min)) * ch;

  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";
  const tempColor = getCssVar("--s-1") || "#F0B90B";
  const pxColor = getCssVar("--s-2") || "#38BDF8";
  const uid = `tg-${Math.random().toString(36).slice(2, 7)}`;

  const tempTicks = [0, 20, 40, 65, 80, 100];
  const leftGrid = tempTicks
    .map((tv) => {
      const y = yTemp(tv);
      const dash = tv === 20 || tv === 80 ? 'stroke-dasharray="4,3"' : "";
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" ${dash} />
              <text x="${pad.left - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${tv}</text>`;
    })
    .join("");

  const dec = closes[closes.length - 1] < 20 ? 3 : closes[closes.length - 1] < 1000 ? 2 : 0;
  const rightLabels = pxInfo.ticks
    .map((pv) => {
      const y = yPx(pv);
      if (y < pad.top - 2 || y > pad.top + ch + 2) return "";
      return `<text x="${W - pad.right + 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="start" fill="${pxColor}" font-size="10">${pv.toFixed(dec)}</text>`;
    })
    .join("");

  const tempPath = buildGapPath(scores.map((v, i) => [xPos[i], yTemp(v)]));
  const areaPath = `${tempPath} L ${xPos[xPos.length - 1].toFixed(1)} ${(pad.top + ch).toFixed(1)} L ${xPos[0].toFixed(1)} ${(pad.top + ch).toFixed(1)} Z`;
  const pxPath = buildGapPath(closes.map((v, i) => [xPos[i], yPx(v)]));

  const xLbls = selectNaturalDateLabels(dates, 7)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${textColor}" font-size="10">${escHtml(text)}</text>`)
    .join("");

  container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="近1年5因子市场温度与标的走势对照">
    <defs>
      <linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${tempColor}" stop-opacity="0.22" />
        <stop offset="100%" stop-color="${tempColor}" stop-opacity="0.01" />
      </linearGradient>
    </defs>
    <g transform="translate(${pad.left}, 12)">
      <rect width="12" height="3" y="-4" fill="${tempColor}" /><text x="16" y="0" fill="${textColor}" font-size="10.5">5因子温度分 (左轴 0–100)</text>
      <rect x="162" width="12" height="3" y="-4" fill="${pxColor}" /><text x="178" y="0" fill="${textColor}" font-size="10.5">${escHtml(tempObj.id)} 收盘价 (右轴)</text>
    </g>
    ${leftGrid}
    ${rightLabels}
    <path d="${areaPath}" fill="url(#${uid})" />
    <path d="${pxPath}" fill="none" stroke="${pxColor}" stroke-width="1.5" opacity="0.82" />
    <path d="${tempPath}" fill="none" stroke="${tempColor}" stroke-width="2.1" />
    <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
    ${xLbls}
  </svg>`;

  attachSimpleHover(container, xPos, (i) => {
    const sc = scores[i];
    const zone = sc < 20 ? "极低温度区" : sc < 40 ? "偏低温度区" : sc < 65 ? "中性温度区" : sc < 80 ? "偏高温度区" : "高温区";
    return `<div class="tt-date">${escHtml(dates[i])}</div>
            <div class="tt-row"><span style="color:${tempColor}">5因子温度</span><span><strong>${sc.toFixed(1)} 分</strong> (${zone})</span></div>
            <div class="tt-row"><span style="color:${pxColor}">${escHtml(tempObj.id)} 收盘</span><span>${fmtNum(closes[i], dec)}</span></div>`;
  });
}

export function renderEquityBondChart(container, ratioObj, rangeKey = "1Y", mode = "norm") {
  if (!container) return;
  const full = ratioObj?.series_1y || [];
  const nDays = { "1M": 22, "3M": 66, "6M": 132, "1Y": 252 }[rangeKey] || 252;
  const rows = full.slice(-nDays);
  if (rows.length < 2) {
    container.innerHTML = `<div class="chart-empty">暂无足够股债历史对照序列</div>`;
    return;
  }

  const W = 860;
  const H = 245;
  const pad = { top: 24, right: 24, bottom: 28, left: 54 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const dates = rows.map((r) => r[0]);
  const xPos = rows.map((_, i) => pad.left + (i / (rows.length - 1)) * cw);
  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";
  const eqColor = getCssVar("--s-3") || "#F6465D";
  const bdColor = getCssVar("--s-2") || "#38BDF8";
  const ratioColor = getCssVar("--s-1") || "#F0B90B";

  if (mode === "ratio") {
    const vals = rows.map((r) => Number(r[3]));
    const yInfo = computeNiceTicks(Math.min(...vals), Math.max(...vals), 6);
    const yOf = (v) => pad.top + ch - ((v - yInfo.min) / Math.max(1e-6, yInfo.max - yInfo.min)) * ch;
    const dec = vals[vals.length - 1] < 1 ? 4 : 2;

    const yGrid = yInfo.ticks
      .map((v) => {
        const y = yOf(v);
        if (y < pad.top - 2 || y > pad.top + ch + 2) return "";
        return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
                <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${v.toFixed(dec)}</text>`;
      })
      .join("");
    const path = buildGapPath(vals.map((v, i) => [xPos[i], yOf(v)]));
    const xLbls = selectNaturalDateLabels(dates, 7)
      .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${textColor}" font-size="10">${escHtml(text)}</text>`)
      .join("");

    container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="股债相对比值走势">
      <g transform="translate(${pad.left}, 12)">
        <rect width="12" height="3" y="-4" fill="${ratioColor}" />
        <text x="16" y="0" fill="${textColor}" font-size="10.5">价格比值 ${escHtml(ratioObj.formula)}（当前 3 年分位 ${fmtNum(ratioObj.percentile_3y, 1, "%")}）</text>
      </g>
      ${yGrid}
      <path d="${path}" fill="none" stroke="${ratioColor}" stroke-width="2.1" />
      <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
      ${xLbls}
    </svg>`;

    attachSimpleHover(container, xPos, (i) => `<div class="tt-date">${escHtml(dates[i])}</div>
      <div class="tt-row"><span style="color:${ratioColor}">${escHtml(ratioObj.formula)}</span><span><strong>${vals[i].toFixed(dec)}</strong></span></div>
      <div class="tt-row"><span>区间起点比值</span><span>${vals[0].toFixed(dec)} (${fmtSigned(((vals[i] - vals[0]) / vals[0]) * 100, 2, "%")})</span></div>`);
    return;
  }

  // Re-normalize both curves to 100 at start of visible window
  const eqBase = Number(rows[0][1]) || 100;
  const bdBase = Number(rows[0][2]) || 100;
  const eqNorm = rows.map((r) => (Number(r[1]) / eqBase) * 100);
  const bdNorm = rows.map((r) => (Number(r[2]) / bdBase) * 100);
  const all = [...eqNorm, ...bdNorm];
  const yInfo = computeNiceTicks(Math.min(...all), Math.max(...all), 6);
  const yOf = (v) => pad.top + ch - ((v - yInfo.min) / Math.max(0.1, yInfo.max - yInfo.min)) * ch;

  const yGrid = yInfo.ticks
    .map((v) => {
      const y = yOf(v);
      if (y < pad.top - 2 || y > pad.top + ch + 2) return "";
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${v.toFixed(1)}</text>`;
    })
    .join("");

  const y100 = yOf(100);
  const baseLine = y100 >= pad.top && y100 <= pad.top + ch
    ? `<line x1="${pad.left}" y1="${y100.toFixed(1)}" x2="${W - pad.right}" y2="${y100.toFixed(1)}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0.45" />`
    : "";

  const eqPath = buildGapPath(eqNorm.map((v, i) => [xPos[i], yOf(v)]));
  const bdPath = buildGapPath(bdNorm.map((v, i) => [xPos[i], yOf(v)]));
  const xLbls = selectNaturalDateLabels(dates, 7)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${textColor}" font-size="10">${escHtml(text)}</text>`)
    .join("");

  container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="股债归一化收益对照">
    <g transform="translate(${pad.left}, 12)">
      <rect width="12" height="3" y="-4" fill="${eqColor}" /><text x="16" y="0" fill="${textColor}" font-size="10.5">权益 ${escHtml(ratioObj.eq_id)}</text>
      <rect x="115" width="12" height="3" y="-4" fill="${bdColor}" /><text x="131" y="0" fill="${textColor}" font-size="10.5">国债 ${escHtml(ratioObj.bd_id)}</text>
      <text x="${cw}" y="0" text-anchor="end" fill="${textColor}" font-size="10">视口首日=100</text>
    </g>
    ${yGrid}
    ${baseLine}
    <path d="${eqPath}" fill="none" stroke="${eqColor}" stroke-width="2" />
    <path d="${bdPath}" fill="none" stroke="${bdColor}" stroke-width="2" />
    <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
    ${xLbls}
  </svg>`;

  attachSimpleHover(container, xPos, (i) => {
    const er = eqNorm[i] - 100;
    const br = bdNorm[i] - 100;
    return `<div class="tt-date">${escHtml(dates[i])}</div>
            <div class="tt-row"><span style="color:${eqColor}">权益 ${escHtml(ratioObj.eq_id)}</span><span>${eqNorm[i].toFixed(1)} (${fmtSigned(er, 2, "%")})</span></div>
            <div class="tt-row"><span style="color:${bdColor}">国债 ${escHtml(ratioObj.bd_id)}</span><span>${bdNorm[i].toFixed(1)} (${fmtSigned(br, 2, "%")})</span></div>
            <div class="tt-row"><span>相对差 (股−债)</span><span>${fmtSigned(er - br, 2, "%")}</span></div>`;
  });
}

function attachSimpleHover(container, xPos, htmlBuilder) {
  const svg = container.querySelector(".simple-svg");
  const vline = container.querySelector(".crosshair-v");
  if (!svg || !vline || !xPos.length) return;
  const move = (evt) => {
    const rect = svg.getBoundingClientRect();
    const cx = evt.clientX ?? evt.touches?.[0]?.clientX;
    if (cx == null || rect.width <= 0) return;
    const svgX = ((cx - rect.left) / rect.width) * svg.viewBox.baseVal.width;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < xPos.length; i++) {
      const d = Math.abs(xPos[i] - svgX);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    vline.setAttribute("x1", xPos[best].toFixed(1));
    vline.setAttribute("x2", xPos[best].toFixed(1));
    vline.setAttribute("opacity", "0.85");
    showTooltip(evt, htmlBuilder(best));
  };
  svg.addEventListener("mousemove", move);
  svg.addEventListener("touchmove", move, { passive: true });
  svg.addEventListener("mouseleave", () => { vline.setAttribute("opacity", "0"); hideTooltip(); });
}
