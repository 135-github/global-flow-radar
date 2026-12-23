import { observationSvg } from "./chartUtils.js";
/**
 * Global Flow Radar v4 — Interactive Zero-CDN Financial Charting Engine
 *
 * Phase 3 Upgrades (B5 / G4):
 *  - Shared math/axis/tooltip/sparkline utilities extracted to ./chartUtils.js
 *  - Specialized charts (yield curves, ETF flow, temperature, equity/bond) extracted to ./simpleCharts.js
 *  - Persistent DOM shell & persistent SVG <g> layers (layer-grid/plot/panes/crosshair/xlabels)
 *  - One-time interaction listener binding (preserves keyboard focus across pan/zoom)
 *  - Direct `.nav-window` style updates & cached navigator sparkline rebuilds
 *  - Coalesced wheel/drag/pinch rendering via requestAnimationFrame (`scheduleRender`)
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
import {
  attachSimpleHover,
  buildGapPath,
  buildRibbonPath,
  computeNiceTicks,
  fmtCompactVol,
  fmtSignedCompactVol,
  getIndPalette,
  hideTooltip,
  renderSparklineSvg,
  resampleOHLCV,
  selectNaturalDateLabels,
  showTooltip,
} from "./chartUtils.js";
import {
  renderEquityBondChart,
  renderEtfFlowChart,
  renderTemperatureHistoryChart,
  renderYieldCurveChart,
  renderYieldHistoryChart,
} from "./simpleCharts.js";
import { loadDrawings, renderDrawingsSvg, saveDrawings } from "./drawings.js";
import { computeVrvpProfile, filterMacroMilestones, render4DOverlaysSvg } from "./chartOverlays.js";

export {
  attachSimpleHover,
  buildGapPath,
  buildRibbonPath,
  computeNiceTicks,
  fmtCompactVol,
  fmtSignedCompactVol,
  getIndPalette,
  hideTooltip,
  renderEquityBondChart,
  renderEtfFlowChart,
  renderSparklineSvg,
  renderTemperatureHistoryChart,
  renderYieldCurveChart,
  renderYieldHistoryChart,
  resampleOHLCV,
  selectNaturalDateLabels,
  showTooltip,
};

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
    this.gapMode = opts.bridgeGaps === false ? "raw" : "marked";
    this.hiddenKeys = new Set();
    this.onRangeChanged = opts.onRangeChanged || null;
    this.uid = `clip-${Math.random().toString(36).slice(2, 8)}`;

    // Drawing tools state (Phase 4 B6)
    this.drawingScope = opts.drawingScope || null;
    this.drawTool = "none"; // none | hline | trend | fib
    this.drawings = this.drawingScope ? loadDrawings(this.drawingScope) : [];
    this.draftDrawing = null;
    this.onDrawingsChanged = opts.onDrawingsChanged || null;
    this.onDrawToolChanged = opts.onDrawToolChanged || null;

    // V16.0 4D real-world context overlays (FIFO position markers + V12 price ladder)
    this.contextOverlays = {
      positionOverlay: opts.positionOverlay || null,
      ladderLevels: opts.ladderLevels || null,
    };
    this.hybridCanvasActive = false;

    // Persistent shell & incremental render state (Phase 3 B5)
    this.els = null;
    this.frame = null;
    this._rafId = null;
    this._lastW = 0;
    this._lastH = 0;
    this._lastClipKey = "";
    this._legendKey = "";
    this._crossKey = "";
    this._navDataKey = "";
    this._dragging = false;
  }

  scheduleRender() {
    if (typeof requestAnimationFrame !== "function") {
      this.render();
      return;
    }
    if (this._rafId != null) return;
    this._rafId = requestAnimationFrame(() => {
      this._rafId = null;
      this.render();
    });
  }

  resetShell() {
    this.els = null;
    this.frame = null;
    this._lastW = 0;
    this._lastH = 0;
    this._lastClipKey = "";
    this._legendKey = "";
    this._crossKey = "";
    this._navDataKey = "";
  }

  setDrawingScope(scopeKey) {
    this.drawingScope = scopeKey || null;
    this.drawings = this.drawingScope ? loadDrawings(this.drawingScope) : [];
    this.draftDrawing = null;
    this.renderDrawingsLayer();
    this.onDrawingsChanged?.(this.drawings.length);
  }

  setDrawTool(tool) {
    const next = ["none", "hline", "trend", "fib"].includes(tool) ? tool : "none";
    this.drawTool = next;
    this.draftDrawing = null;
    this.els?.wrap?.classList.toggle("drawing-mode", next !== "none");
    this.renderDrawingsLayer();
    this.onDrawToolChanged?.(next);
  }

  undoDrawing() {
    if (this.draftDrawing) {
      this.draftDrawing = null;
    } else if (this.drawings.length) {
      this.drawings = this.drawings.slice(0, -1);
      saveDrawings(this.drawingScope, this.drawings);
    }
    this.renderDrawingsLayer();
    this.onDrawingsChanged?.(this.drawings.length);
  }

  clearDrawings() {
    this.draftDrawing = null;
    this.drawings = [];
    saveDrawings(this.drawingScope, []);
    this.renderDrawingsLayer();
    this.onDrawingsChanged?.(0);
  }

  getDrawingsCount() {
    return this.drawings.length;
  }

  renderDrawingsLayer(previewPt = null) {
    if (!this.els?.layerDrawings) return;
    if (this.mode !== "ohlcv" || !this.frame?.drawCtx) {
      this.els.layerDrawings.innerHTML = "";
      return;
    }
    const draft = this.draftDrawing ? (previewPt ? { ...this.draftDrawing, p2: previewPt } : this.draftDrawing) : null;
    this.els.layerDrawings.innerHTML = renderDrawingsSvg({
      drawings: this.drawings,
      draft,
      ...this.frame.drawCtx,
    });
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

  setContextOverlays({ positionOverlay = undefined, ladderLevels = undefined } = {}) {
    if (positionOverlay !== undefined) this.contextOverlays.positionOverlay = positionOverlay;
    if (ladderLevels !== undefined) this.contextOverlays.ladderLevels = ladderLevels;
    this.render();
  }

  drawHybridCanvasLayer({ W, H, pad, cw, ch, slice, xPositions, yOf, candleW, upColor, downColor, vrvp, showVrvp, volTop, volH, maxVol }) {
    const canvas = this.els?.canvas;
    if (!canvas || typeof canvas.getContext !== "function") {
      this.hybridCanvasActive = false;
      return false;
    }
    let ctx = null;
    try {
      ctx = canvas.getContext("2d");
    } catch (_) {
      this.hybridCanvasActive = false;
      return false;
    }
    if (!ctx) {
      this.hybridCanvasActive = false;
      return false;
    }
    const dpr = Math.min(2.5, Math.max(1, Number(globalThis.window?.devicePixelRatio) || 1));
    const targetW = Math.round(W * dpr);
    const targetH = Math.round(H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 1. VRVP Volume Profile histogram on right edge of plot
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top, cw, ch);
    ctx.clip();

    if (showVrvp && vrvp && vrvp.bins?.length) {
      const maxBarW = cw * 0.24;
      const xRight = pad.left + cw;
      for (const bin of vrvp.bins) {
        if (bin.totalVol <= 0) continue;
        const yHi = yOf(bin.high);
        const yLo = yOf(bin.low);
        const top = Math.min(yHi, yLo);
        const bh = Math.max(1.5, Math.abs(yLo - yHi) - 1);
        const totalW = (bin.totalVol / vrvp.maxBinVol) * maxBarW;
        const upW = (bin.upVol / bin.totalVol) * totalW;
        const dnW = totalW - upW;
        ctx.globalAlpha = bin.idx === vrvp.pocIdx ? 0.42 : 0.22;
        ctx.fillStyle = upColor;
        ctx.fillRect(xRight - totalW, top, upW, bh);
        ctx.fillStyle = downColor;
        ctx.fillRect(xRight - dnW, top, dnW, bh);
      }
      ctx.globalAlpha = 1;
    }

    // 2. High-density OHLCV candlesticks (60fps GPU-accelerated for 3,750+ 15Y bars)
    const halfW = candleW / 2;
    ctx.lineWidth = 1;
    for (let i = 0; i < slice.length; i++) {
      const [, o, h, l, c] = slice[i];
      const x = xPositions[i];
      const col = c >= o ? upColor : downColor;
      const yH = yOf(h);
      const yL = yOf(l);
      const yO = yOf(o);
      const yC = yOf(c);
      const topY = Math.min(yO, yC);
      const bodyH = Math.max(1.4, Math.abs(yC - yO));
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.moveTo(x, yH);
      ctx.lineTo(x, yL);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.fillRect(x - halfW, topY, candleW, bodyH);
    }
    ctx.restore();

    // 3. Sub-Pane Volume Bars on Canvas2D
    if (volH > 0 && maxVol > 0) {
      ctx.save();
      ctx.globalAlpha = 0.78;
      for (let i = 0; i < slice.length; i++) {
        const b = slice[i];
        const x = xPositions[i];
        const col = b[4] >= b[1] ? upColor : downColor;
        const vh = Math.max(1, ((b[5] || 0) / maxVol) * volH);
        ctx.fillStyle = col;
        ctx.fillRect(x - halfW, volTop + volH - vh, candleW, vh);
      }
      ctx.restore();
    }

    this.hybridCanvasActive = true;
    return true;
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
    const defer = Boolean(initialVisibleBars);
    this.applyGranularity(this.granularity, resetRange && !initialVisibleBars ? defaultRange : null, defer);
    if (initialVisibleBars) {
      if (this.displayRows.length > initialVisibleBars) {
        this.endIdx = this.displayRows.length - 1;
        this.startIdx = Math.max(0, this.endIdx - initialVisibleBars + 1);
      } else {
        this.startIdx = 0;
        this.endIdx = Math.max(0, this.displayRows.length - 1);
      }
      this.render();
    }
  }

  applyGranularity(gran, presetRange = null, deferRender = false) {
    this.granularity = gran;
    if (this.mode === "ohlcv") {
      this.displayRows = gran === "4H" || gran.endsWith("m") ? this.rawRows : resampleOHLCV(this.rawRows, gran);
      this.computeIndicatorsCache();
    } else {
      const keys = (this.seriesConfig || []).map((s) => s.key).filter(Boolean);
      this.displayRows = keys.length
        ? (this.rawRows || []).filter((r) => keys.some((k) => isValidNum(r?.[k])))
        : this.rawRows;
      this.indCache = null;
    }
    const n = this.displayRows.length;
    if (n === 0) {
      this.startIdx = 0;
      this.endIdx = 0;
      if (!deferRender) this.render();
      return;
    }
    if (presetRange) {
      this.applyRangePreset(presetRange, deferRender);
    } else {
      this.endIdx = Math.min(n - 1, Math.max(1, this.endIdx || n - 1));
      this.startIdx = Math.max(0, Math.min(this.startIdx, this.endIdx - 1));
      if (!deferRender) this.render();
    }
  }

  applyRangePreset(preset, deferRender = false) {
    const n = this.displayRows.length;
    if (n < 2) {
      this.startIdx = 0;
      this.endIdx = Math.max(0, n - 1);
      if (!deferRender) this.render();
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
    else if (preset === "10Y") cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 10);
    else if (preset === "15Y") cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 15);
    else cutoff = new Date(0); // ALL

    const cutStr = cutoff.toISOString().slice(0, 10);
    let idx = this.displayRows.findIndex((r) => getDate(r) >= cutStr);
    if (idx < 0 || idx >= n - 2) idx = 0;
    this.startIdx = idx;
    this.endIdx = n - 1;
    if (!deferRender) this.render();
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

  cycleGapMode(button) {
    this.gapMode = { marked: "continuous", continuous: "raw", raw: "marked" }[this.gapMode];
    button.classList.toggle("active", this.gapMode !== "raw");
    button.textContent = { marked: "显示缺口", continuous: "连续走势", raw: "原始数据" }[this.gapMode];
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
    const ns = Math.max(0, s);
    const ne = Math.min(n - 1, e);
    if (ns === this.startIdx && ne === this.endIdx) return;
    this.startIdx = ns;
    this.endIdx = ne;
    this.scheduleRender();
  }

  pan(deltaBars) {
    const n = this.displayRows.length;
    if (n < 2) return;
    const span = this.endIdx - this.startIdx;
    let s = this.startIdx + deltaBars;
    let e = s + span;
    if (s < 0) { s = 0; e = span; }
    if (e > n - 1) { e = n - 1; s = Math.max(0, e - span); }
    if (s === this.startIdx && e === this.endIdx) return;
    this.startIdx = s;
    this.endIdx = e;
    this.scheduleRender();
  }

  ensureShell(W, H, pad, cw, ch) {
    if (!this.els || this.els.container !== this.container || !this.container.contains(this.els.svg)) {
      this.resetShell();
      this.container.innerHTML = `
        <div class="chart-legend-host"></div>
        <div class="chart-canvas-wrap" tabindex="0" aria-label="交互式金融图表（支持滚轮/双指缩放、鼠标/触摸拖动平移与左右键移动）">
          <canvas class="chart-hybrid-canvas" aria-hidden="true"></canvas>
          <svg class="interactive-svg" viewBox="0 0 ${W} ${H}">
            <defs><clipPath id="${this.uid}"><rect class="clip-rect" x="${pad.left}" y="${pad.top}" width="${cw}" height="${ch}" /></clipPath></defs>
            <g class="layer-grid"></g>
            <g class="layer-plot"></g>
            <g class="layer-drawings"></g>
            <g class="layer-panes"></g>
            <g class="layer-crosshair"></g>
            <g class="layer-xlabels"></g>
          </svg>
        </div>
        <div class="nav-slider" aria-label="时间轴导航条">
          <div class="nav-spark-host"></div>
          <div class="nav-window">
            <span class="nav-handle nav-handle-l" data-drag="left" title="拖动调整起始时间"></span>
            <span class="nav-handle nav-handle-r" data-drag="right" title="拖动调整结束时间"></span>
          </div>
        </div>`;
      this.els = {
        container: this.container,
        legendHost: this.container.querySelector(".chart-legend-host"),
        wrap: this.container.querySelector(".chart-canvas-wrap"),
        canvas: this.container.querySelector(".chart-hybrid-canvas"),
        svg: this.container.querySelector(".interactive-svg"),
        clipRect: this.container.querySelector(".clip-rect"),
        layerGrid: this.container.querySelector(".layer-grid"),
        layerPlot: this.container.querySelector(".layer-plot"),
        layerDrawings: this.container.querySelector(".layer-drawings"),
        layerPanes: this.container.querySelector(".layer-panes"),
        layerCrosshair: this.container.querySelector(".layer-crosshair"),
        layerXlabels: this.container.querySelector(".layer-xlabels"),
        slider: this.container.querySelector(".nav-slider"),
        navSparkHost: this.container.querySelector(".nav-spark-host"),
        navWin: this.container.querySelector(".nav-window"),
        vline: null,
        hline: null,
        priceTag: null,
        priceTxt: null,
        klineLegend: null,
      };
      this._lastW = W;
      this._lastH = H;
      this._lastClipKey = `${pad.left},${pad.top},${cw},${ch}`;
      this.bindPersistentInteractions();
      return;
    }

    if (W !== this._lastW || H !== this._lastH) {
      this.els.svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      this._lastW = W;
      this._lastH = H;
    }
    const clipKey = `${pad.left},${pad.top},${cw},${ch}`;
    if (clipKey !== this._lastClipKey && this.els.clipRect) {
      this.els.clipRect.setAttribute("x", String(pad.left));
      this.els.clipRect.setAttribute("y", String(pad.top));
      this.els.clipRect.setAttribute("width", String(cw));
      this.els.clipRect.setAttribute("height", String(ch));
      this._lastClipKey = clipKey;
    }
  }

  render() {
    if (this._rafId != null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (!this.container) return;
    const n = this.displayRows.length;
    if (n < 2) {
      this.resetShell();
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
    const upColor = getCssVar("--up") || "#E05A6A";
    const downColor = getCssVar("--down") || "#24B38A";
    const accentColor = getCssVar("--s-1") || "#CFAF70";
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
    let nextLegendKey = "";
    let buildLegendUpdater = null;
    let priceDec = 2;
    let hybridPayload = null;

    // Ensure shell exists before Canvas2D hybrid paint check
    this.ensureShell(W, H, pad, cw, ch);
    const useHybridCanvas = isOhlc && Boolean(this.els?.canvas && typeof this.els.canvas.getContext === "function");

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

      // 1. Candles (GPU Canvas2D in browser; SVG vector fallback in headless/export)
      let hiIdx = 0;
      let loIdx = 0;
      for (let i = 0; i < slice.length; i++) {
        if (slice[i][2] > slice[hiIdx][2]) hiIdx = i;
        if (slice[i][3] < slice[loIdx][3]) loIdx = i;
      }
      const candles = useHybridCanvas
        ? ""
        : slice
            .map((b, i) => {
              const [, o, h, l, c] = b;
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

      // 1B. V16.0 4D Real-World Overlays (VRVP + Personal FIFO Cost + V12 Price Ladder + Macro Milestones)
      const showVrvp = this.overlays.has("VRVP");
      const showPos = this.overlays.has("POS");
      const showLadder = this.overlays.has("LADDER");
      const showEvents = this.overlays.has("EVENTS");
      const vrvp = showVrvp ? computeVrvpProfile(slice, 24) : null;
      const milestones = showEvents && dates.length ? filterMacroMilestones(dates[0], dates[dates.length - 1]) : [];
      const fourDSvg = render4DOverlaysSvg({
        vrvp,
        showVrvp,
        positionOverlay: this.contextOverlays.positionOverlay,
        showPosition: showPos,
        ladderLevels: this.contextOverlays.ladderLevels,
        showLadder,
        milestones,
        showMilestones: showEvents,
        dates,
        xPositions,
        yOf,
        pad,
        W,
        cw,
        ch,
        dec,
        upColor,
        downColor,
        accentColor,
        infoColor: getCssVar("--st-info") || "#5D9CEC",
        okColor: getCssVar("--st-ok") || "#24B38A",
        errColor: getCssVar("--st-err") || "#E05A6A",
        milestoneUsColor: getCssVar("--s-5") || "#9B8AD4",
        panelBg,
        textPrimary,
      });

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

      // 3. Viewport High & Low callout ticks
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

      // 5. Latest Price dashed line + right-axis price pill
      const lastBar = slice[slice.length - 1];
      const lastC = lastBar[4];
      const lastY = Math.max(pad.top + 8, Math.min(pad.top + ch - 8, yOf(lastC)));
      const lastCol = lastC >= lastBar[1] ? upColor : downColor;
      const lastPriceTag = `<line x1="${pad.left}" y1="${lastY.toFixed(1)}" x2="${W - pad.right}" y2="${lastY.toFixed(1)}" stroke="${lastCol}" stroke-dasharray="3,3" opacity="0.7" />
        <rect x="${W - pad.right + 2}" y="${(lastY - 9).toFixed(1)}" width="${pad.right - 4}" height="18" rx="3" fill="${panelBg}" stroke="${lastCol}" stroke-width="1" />
        <text x="${W - pad.right + 7}" y="${(lastY + 3.5).toFixed(1)}" fill="${textPrimary}" font-size="10" font-weight="700">${fmtNum(lastC, dec)}</text>`;

      plotMarkup = `<g clip-path="url(#${this.uid})">${prevLine}${overlaySvg}${candles}${fourDSvg}${calloutsSvg}</g>${lastPriceTag}`;

      // 6. Sub-Pane 1: Volume + MA(5) + MA(10)
      let curTop = pad.top + ch + 8;
      let canvasVolTop = 0;
      let canvasVolH = 0;
      let canvasMaxVol = 0;
      if (volH > 0) {
        const vTop = curTop + 16;
        const vH = volH - 18;
        const sliceVols = slice.map((b) => Number(b[5]) || 0);
        const maxVol = Math.max(1, ...sliceVols, ...slice.map((_, i) => ic.volMa5[s0 + i] || 0), ...slice.map((_, i) => ic.volMa10[s0 + i] || 0));
        canvasVolTop = vTop;
        canvasVolH = vH;
        canvasMaxVol = maxVol;
        const yV = (v) => vTop + vH - ((v || 0) / maxVol) * vH;
        const vBars = useHybridCanvas
          ? ""
          : slice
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

      if (useHybridCanvas) {
        hybridPayload = {
          W,
          H,
          pad,
          cw,
          ch,
          slice,
          xPositions,
          yOf,
          candleW,
          upColor,
          downColor,
          vrvp,
          showVrvp,
          volTop: canvasVolTop,
          volH: canvasVolH,
          maxVol: canvasMaxVol,
        };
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
          const yO = (v) => oTop + oH - ((Math.max(-15, Math.min(115, v)) + 15) / 130) * oH;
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

      // 8. Top Live Indicator Readout Bar (persistent element, updated on hover with cached sub-pane refs)
      nextLegendKey = "ohlcv";
      legendHtml = `<div class="kline-legend-bar" id="${this.uid}-legend"></div>`;
      const fmtInd = (v, d = dec) => (v != null && Number.isFinite(v) ? v.toFixed(d) : "—");
      buildLegendUpdater = (barEl, volTxt, oscTxt) => (localIdx) => {
        const gi = s0 + localIdx;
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

        if (volTxt) {
          volTxt.textContent = `Vol: ${fmtCompactVol(slice[localIdx][5])}   MA(5): ${fmtCompactVol(ic.volMa5[gi])}   MA(10): ${fmtCompactVol(ic.volMa10[gi])}`;
        }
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

      tooltipFn = (idx, legendUpdater) => {
        if (legendUpdater) legendUpdater(idx);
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
      // Normalized multi-series (re-normalized dynamically to 100 at first visible point)
      const activeSeries = this.seriesConfig.filter((s) => !this.hiddenKeys.has(s.key));
      const normalized = activeSeries.map((s) => {
        const firstVal = slice.find((r) => isValidNum(r[s.key]))?.[s.key];
        const base = isValidNum(firstVal) && Number(firstVal) > 0 ? Number(firstVal) : null;
        const vals = slice.map((r) => (base && isValidNum(r[s.key]) ? (Number(r[s.key]) / base) * 100 : null));
        return { ...s, vals };
      });
      const allVals = normalized.flatMap((s) => s.vals).filter(isValidNum);
      if (allVals.length < 2) {
        this.resetShell();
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
        .map((s) => observationSvg(s.vals.map((v, i) => v == null ? null :
          [xPositions[i], yOf(v)]), dates, s.color, this.gapMode))
        .join("");

      plotMarkup = `<g clip-path="url(#${this.uid})">${baseLine}${paths}</g>`;
      nextLegendKey = "norm|" + this.seriesConfig.map((s) => `${s.key}:${s.color}:${this.hiddenKeys.has(s.key) ? 0 : 1}`).join("|");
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
            let txt = "休市或缺数";
            if (v != null) {
              const dec = Number(raw) < 20 ? 3 : 2;
              txt = `${v.toFixed(1)} (${fmtSigned(v - 100, 1, "%")} · ${fmtNum(raw, dec)})`;
            } else {
              for (let k = idx - 1; k >= 0; k--) {
                if (s.vals[k] != null) {
                  const dec = Number(slice[k][s.key]) < 20 ? 3 : 2;
                  txt = `无当日值 · 最近收盘 ${fmtNum(slice[k][s.key], dec)}`;
                  break;
                }
              }
            }
            return `<div class="tt-row"><span class="tt-lbl" style="color:${s.color}">${escHtml(s.label)}</span><span class="tt-val">${txt}</span></div>`;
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

    // Update persistent SVG layers & paint 60fps Canvas2D hybrid layer if active
    if (hybridPayload) {
      this.drawHybridCanvasLayer(hybridPayload);
    } else if (this.els?.canvas) {
      this.hybridCanvasActive = false;
      try {
        const c2d = this.els.canvas.getContext?.("2d");
        if (c2d) c2d.clearRect(0, 0, this.els.canvas.width, this.els.canvas.height);
      } catch (_) {}
    }

    if (nextLegendKey !== this._legendKey) {
      this.els.legendHost.innerHTML = legendHtml;
      this.els.klineLegend = isOhlc ? this.els.legendHost.querySelector(`#${this.uid}-legend`) : null;
      this._legendKey = nextLegendKey;
    }

    this.els.layerGrid.innerHTML = vGrid + yGrid;
    this.els.layerPlot.innerHTML = plotMarkup;
    this.els.layerPanes.innerHTML = extraPanesMarkup;
    this.els.layerXlabels.innerHTML = xLabelNodes;

    // Only rebuild crosshair SVG nodes when geometry, mode, or theme changes
    const crossKey = `${isOhlc}|${W}|${H}|${pad.left}|${pad.right}|${pad.top}|${pad.bottom}|${textColor}|${borderStrong}|${textPrimary}`;
    if (crossKey !== this._crossKey) {
      const hCrossMarkup = isOhlc
        ? `<line class="crosshair-h" x1="${pad.left}" y1="0" x2="${W - pad.right}" y2="0" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
           <g class="crosshair-price-tag" opacity="0">
             <rect x="${W - pad.right + 2}" y="-9" width="${pad.right - 4}" height="18" rx="3" fill="${borderStrong}" />
             <text class="crosshair-price-txt" x="${W - pad.right + 6}" y="3.5" fill="${textPrimary}" font-size="9.5" font-weight="700"></text>
           </g>`
        : "";
      this.els.layerCrosshair.innerHTML = `${hCrossMarkup}<line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />`;
      this.els.vline = this.els.layerCrosshair.querySelector(".crosshair-v");
      this.els.hline = this.els.layerCrosshair.querySelector(".crosshair-h");
      this.els.priceTag = this.els.layerCrosshair.querySelector(".crosshair-price-tag");
      this.els.priceTxt = this.els.layerCrosshair.querySelector(".crosshair-price-txt");
      this._crossKey = crossKey;
    }

    // Bottom Navigator Slider: only rebuild sparkline when underlying data/width/theme changes
    const firstRow = this.displayRows[0];
    const lastRow = this.displayRows[n - 1];
    const navSeriesKey = this.seriesConfig[0]?.key || "";
    const navDataKey = `${this.gapMode}|${n}|${getDate(firstRow)}|${getDate(lastRow)}|${Array.isArray(lastRow) ? lastRow[4] : lastRow?.[navSeriesKey]}|${W}|${accentColor}|${navSeriesKey}`;
    if (navDataKey !== this._navDataKey && this.els.navSparkHost) {
      const navH = 30;
      const navVals = this.displayRows.map((r) => (Array.isArray(r) ? r[4] : r[navSeriesKey])).filter(isValidNum);
      let navSpark = "";
      if (navVals.length >= 2) {
        const nMin = Math.min(...navVals);
        const nMax = Math.max(...navVals);
        const nSpan = nMax - nMin || 1;
        const pts = this.displayRows.map((r, i) => {
          const val = Array.isArray(r) ? r[4] : r[navSeriesKey];
          if (!isValidNum(val)) return null;
          return [(i / (n - 1)) * W, navH - 4 - ((Number(val) - nMin) / nSpan) * (navH - 8)];
        });
        const np = observationSvg(pts, this.displayRows.map(getDate), accentColor, this.gapMode);
        navSpark = `<svg class="nav-spark" viewBox="0 0 ${W} ${navH}" preserveAspectRatio="none"><g opacity="0.6">${np}</g></svg>`;
      }
      this.els.navSparkHost.innerHTML = navSpark;
      this._navDataKey = navDataKey;
    }

    // Direct CSS style update on persistent `.nav-window`
    const leftPct = (this.startIdx / (n - 1)) * 100;
    const widthPct = Math.max(3, ((this.endIdx - this.startIdx) / (n - 1)) * 100);
    if (this.els.navWin) {
      this.els.navWin.style.left = `${leftPct.toFixed(2)}%`;
      this.els.navWin.style.width = `${widthPct.toFixed(2)}%`;
    }

    const updateLegendFn = buildLegendUpdater
      ? buildLegendUpdater(
          this.els.klineLegend,
          this.els.layerPanes.querySelector(".sub-vol-readout"),
          this.els.layerPanes.querySelector(".sub-osc-readout")
        )
      : null;

    if (updateLegendFn) updateLegendFn(slice.length - 1);
    const yMeta = isOhlc ? { top: pad.top, ch, min: yTicksInfo.min, max: yTicksInfo.max, dec: priceDec } : null;
    const drawCtx = isOhlc
      ? {
          fullDates: this.displayRows.map(getDate),
          startIdx: this.startIdx,
          endIdx: this.endIdx,
          pad,
          W,
          cw,
          ch,
          yOf: (v) => pad.top + ch - ((transformVal(v) - yTicksInfo.min) / Math.max(1e-9, yTicksInfo.max - yTicksInfo.min)) * ch,
          dec: priceDec,
          clipUid: this.uid,
          accentColor,
          panelBg,
          textPrimary,
        }
      : null;
    this.frame = {
      count: slice.length,
      dates,
      xPositions,
      tooltipFn: (idx) => tooltipFn(idx, updateLegendFn),
      updateLegendFn,
      yMeta,
      drawCtx,
    };
    this.els.wrap?.classList.toggle("drawing-mode", this.drawTool !== "none");
    this.renderDrawingsLayer();
  }

  hideCrosshair() {
    if (this.els?.vline) this.els.vline.setAttribute("opacity", "0");
    if (this.els?.hline) this.els.hline.setAttribute("opacity", "0");
    if (this.els?.priceTag) this.els.priceTag.setAttribute("opacity", "0");
    hideTooltip();
  }

  bindPersistentInteractions() {
    const { legendHost, wrap, svg, slider, navWin } = this.els;

    // Delegated series visibility toggles (normalized mode)
    legendHost?.addEventListener("click", (e) => {
      const btn = e.target.closest(".series-pill");
      if (btn) this.toggleSeries(btn.dataset.skey);
    });

    const updateHoverAt = (clientX, clientY, rawEvt) => {
      const f = this.frame;
      const vline = this.els?.vline;
      if (this._dragging || !f || f.count < 1 || !svg || !vline) return;
      const rect = svg.getBoundingClientRect();
      if (clientX == null || rect.width <= 0 || rect.height <= 0) return;
      const vb = svg.viewBox.baseVal;
      const svgX = ((clientX - rect.left) / rect.width) * vb.width;
      const xPositions = f.xPositions;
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

      const { hline, priceTag, priceTxt } = this.els;
      if (hline && priceTag && priceTxt && f.yMeta && clientY != null) {
        const svgY = ((clientY - rect.top) / rect.height) * vb.height;
        if (svgY >= f.yMeta.top && svgY <= f.yMeta.top + f.yMeta.ch) {
          const frac = 1 - (svgY - f.yMeta.top) / f.yMeta.ch;
          const rawVal = f.yMeta.min + frac * (f.yMeta.max - f.yMeta.min);
          const dispVal = this.logScale ? Math.pow(10, rawVal) : rawVal;
          hline.setAttribute("y1", svgY.toFixed(1));
          hline.setAttribute("y2", svgY.toFixed(1));
          hline.setAttribute("opacity", "0.75");
          priceTag.setAttribute("transform", `translate(0, ${svgY.toFixed(1)})`);
          priceTag.setAttribute("opacity", "1");
          priceTxt.textContent = fmtNum(dispVal, f.yMeta.dec);
        } else {
          hline.setAttribute("opacity", "0");
          priceTag.setAttribute("opacity", "0");
        }
      }
      showTooltip(rawEvt, f.tooltipFn(best));
    };

    const clientToDataPoint = (clientX, clientY) => {
      const f = this.frame;
      if (!f?.yMeta || !f?.dates?.length || !svg || clientX == null || clientY == null) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const vb = svg.viewBox.baseVal;
      const svgX = ((clientX - rect.left) / rect.width) * vb.width;
      const svgY = Math.max(f.yMeta.top, Math.min(f.yMeta.top + f.yMeta.ch, ((clientY - rect.top) / rect.height) * vb.height));
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < f.xPositions.length; i++) {
        const d = Math.abs(f.xPositions[i] - svgX);
        if (d < bestDist) { bestDist = d; best = i; }
      }
      const frac = 1 - (svgY - f.yMeta.top) / Math.max(1e-9, f.yMeta.ch);
      const rawVal = f.yMeta.min + frac * (f.yMeta.max - f.yMeta.min);
      const price = this.logScale ? Math.pow(10, rawVal) : rawVal;
      return { date: f.dates[best], price: Number(price.toFixed(Math.max(2, f.yMeta.dec + 1))) };
    };

    if (svg) {
      svg.addEventListener("mousemove", (e) => {
        updateHoverAt(e.clientX, e.clientY, e);
        if (this.mode === "ohlcv" && this.drawTool !== "none" && this.draftDrawing && !this._dragging) {
          const pt = clientToDataPoint(e.clientX, e.clientY);
          if (pt) this.renderDrawingsLayer(pt);
        }
      });
      svg.addEventListener("mouseleave", () => {
        if (!this._dragging) {
          this.hideCrosshair();
          if (this.frame?.updateLegendFn && this.frame.count > 0) {
            this.frame.updateLegendFn(this.frame.count - 1);
          }
        }
      });

      // Mouse wheel zoom (coalesced via scheduleRender)
      svg.addEventListener(
        "wheel",
        (e) => {
          if (!this.frame || this.frame.count < 2) return;
          e.preventDefault();
          const rect = svg.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
          this.zoom(e.deltaY > 0 ? 1.2 : 0.82, ratio);
        },
        { passive: false }
      );

      // Mouse drag to pan (or place drawing anchor when a drawing tool is active)
      svg.addEventListener("mousedown", (e) => {
        if (!this.frame || this.frame.count < 2 || e.button !== 0) return;
        if (this.mode === "ohlcv" && this.drawTool !== "none") {
          e.preventDefault();
          const pt = clientToDataPoint(e.clientX, e.clientY);
          if (!pt) return;
          if (this.drawTool === "hline") {
            this.drawings = [...this.drawings, { id: Date.now().toString(36), type: "hline", p1: pt }];
            saveDrawings(this.drawingScope, this.drawings);
            this.onDrawingsChanged?.(this.drawings.length);
            this.setDrawTool("none");
          } else if (!this.draftDrawing) {
            this.draftDrawing = { id: Date.now().toString(36), type: this.drawTool, p1: pt };
            this.renderDrawingsLayer(pt);
          } else {
            this.drawings = [...this.drawings, { ...this.draftDrawing, p2: pt }];
            this.draftDrawing = null;
            saveDrawings(this.drawingScope, this.drawings);
            this.onDrawingsChanged?.(this.drawings.length);
            this.setDrawTool("none");
          }
          return;
        }
        this._dragging = true;
        const dragStartX = e.clientX;
        const dragOrigStart = this.startIdx;
        const dragOrigEnd = this.endIdx;
        this.hideCrosshair();

        const onMove = (ev) => {
          if (!this._dragging) return;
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
            this.scheduleRender();
          }
        };
        const onUp = () => {
          this._dragging = false;
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      });

      // Touch drag-to-pan, 2-finger pinch-to-zoom, and tap-to-inspect
      svg.addEventListener(
        "touchstart",
        (e) => {
          if (!this.frame || this.frame.count < 2) return;
          const rect = svg.getBoundingClientRect();
          if (e.touches.length === 2) {
            e.preventDefault();
            this._dragging = true;
            this.hideCrosshair();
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
              this._dragging = false;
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
                  this._dragging = true;
                  this.hideCrosshair();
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
                  this.scheduleRender();
                }
              }
            };
            const onTouchEnd = () => {
              this._dragging = false;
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

      // Double-click reset to full range (ignored while drawing)
      svg.addEventListener("dblclick", () => {
        if (this.drawTool === "none") this.applyRangePreset("ALL");
      });
    }

    // Keyboard navigation (left/right step cursor, Shift+left/right pan screen; Escape cancels drawing)
    wrap?.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && (this.drawTool !== "none" || this.draftDrawing)) {
        e.preventDefault();
        this.setDrawTool("none");
        return;
      }
      const f = this.frame;
      if (!f || f.count < 1) return;
      const span = Math.max(4, this.endIdx - this.startIdx);
      const vline = this.els?.vline;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (e.shiftKey) this.pan(-Math.round(span * 0.5));
        else {
          this.cursorIdx = Math.max(0, (this.cursorIdx ?? f.count - 1) - 1);
          if (vline && f.xPositions[this.cursorIdx] != null) {
            vline.setAttribute("x1", f.xPositions[this.cursorIdx].toFixed(1));
            vline.setAttribute("x2", f.xPositions[this.cursorIdx].toFixed(1));
            vline.setAttribute("opacity", "0.85");
          }
          if (f.updateLegendFn) f.updateLegendFn(this.cursorIdx);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (e.shiftKey) this.pan(Math.round(span * 0.5));
        else {
          this.cursorIdx = Math.min(f.count - 1, (this.cursorIdx ?? 0) + 1);
          if (vline && f.xPositions[this.cursorIdx] != null) {
            vline.setAttribute("x1", f.xPositions[this.cursorIdx].toFixed(1));
            vline.setAttribute("x2", f.xPositions[this.cursorIdx].toFixed(1));
            vline.setAttribute("opacity", "0.85");
          }
          if (f.updateLegendFn) f.updateLegendFn(this.cursorIdx);
        }
      }
    });

    // Bottom Navigator Slider drag (Mouse + Touch)
    if (slider && navWin) {
      const startSliderDrag = (startX, mode, isTouch) => {
        const n = this.displayRows.length;
        if (n < 2) return;
        const rect = slider.getBoundingClientRect();
        const origS = this.startIdx;
        const origE = this.endIdx;
        this._dragging = true;
        this.hideCrosshair();
        const onDrag = (ev) => {
          const clientX = isTouch ? ev.touches?.[0]?.clientX : ev.clientX;
          if (clientX == null) return;
          if (isTouch) ev.preventDefault();
          const curN = this.displayRows.length;
          if (curN < 2) return;
          const deltaIdx = Math.round(((clientX - startX) / Math.max(1, rect.width)) * (curN - 1));
          let ns = this.startIdx;
          let ne = this.endIdx;
          if (mode === "left") {
            ns = Math.max(0, Math.min(origE - 4, origS + deltaIdx));
          } else if (mode === "right") {
            ne = Math.min(curN - 1, Math.max(origS + 4, origE + deltaIdx));
          } else {
            const span = origE - origS;
            let s = origS + deltaIdx;
            let en = s + span;
            if (s < 0) { s = 0; en = span; }
            if (en > curN - 1) { en = curN - 1; s = Math.max(0, en - span); }
            ns = s;
            ne = en;
          }
          if (ns !== this.startIdx || ne !== this.endIdx) {
            this.startIdx = ns;
            this.endIdx = ne;
            this.scheduleRender();
          }
        };
        const stopDrag = () => {
          this._dragging = false;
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
