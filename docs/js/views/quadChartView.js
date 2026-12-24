/**
 * Global Flow Radar V8.0 — 2x2 Synchronized Multi-Market Chart Workstation (#sec-v8-quad)
 * Displays 4 independent asset panes with a shared crosshair date lock & optional macro event markers.
 * Zero CDN; native interactive SVG with hover synchronization across all 4 panes.
 */

import { loadSymbolHistory } from "../data.js";
import { escHtml, fmtNum, fmtSigned, getShortName, isValidNum, valClass } from "../format.js";
import { buildGapPath, computeNiceTicks, selectNaturalDateLabels } from "../chartUtils.js";
import { BASE_MACRO_EVENTS } from "../macroCalendar.js";
import { cssColor } from "../services/wealthContext.js";

export const QUAD_PRESETS = {
  core: ["510300", "SPY", "511090", "GLD"],
  tech: ["QQQ", "588000", "159915", "3033"],
  safe: ["511010", "TLT", "GLD", "DXY"],
  dividend: ["512890", "510050", "2800", "SPY"],
};

const QUAD_OPTIONS = [
  "510300", "512890", "510050", "510500", "512100", "512050", "588000", "159915",
  "511010", "511090", "518880", "513100", "513500", "513130",
  "SPY", "QQQ", "DJI", "HSI", "2800", "3033", "GLD", "TLT", "BRENT", "DXY", "USDCNY",
];

function calcEma(closes, period = 20) {
  const k = 2 / (period + 1);
  let ema = null;
  return closes.map((v) => {
    if (!isValidNum(v)) return null;
    const n = Number(v);
    ema = ema === null ? n : n * k + ema * (1 - k);
    return Number(ema.toFixed(4));
  });
}

function sliceBarsByRange(bars, rangeKey) {
  if (!Array.isArray(bars) || !bars.length) return [];
  const countMap = { "3M": 66, "6M": 132, "1Y": 252, "3Y": 756 };
  const n = countMap[rangeKey] || 252;
  return bars.slice(-n);
}

/**
 * Pure SVG builder for one synced quad pane (exported for Node unit tests).
 */
export function buildQuadPaneSvg({ id, bars, showEvents = true, color = "#CFAF70", emaColor = "#5D9CEC" }) {
  if (!Array.isArray(bars) || bars.length < 2) {
    return { html: `<div class="chart-empty">暂无 ${escHtml(id)} 历史数据</div>`, dates: [], xPos: [] };
  }
  const W = 440;
  const H = 175;
  const pad = { top: 14, right: 12, bottom: 22, left: 48 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const dates = bars.map((b) => String(b[0]).slice(0, 10));
  const closes = bars.map((b) => Number(b[4]));
  const ema20 = calcEma(closes, 20);
  const validC = closes.filter(Number.isFinite);
  const ticks = computeNiceTicks(Math.min(...validC), Math.max(...validC), 4);
  const xPos = dates.map((_, i) => pad.left + (i / (dates.length - 1)) * cw);
  const yOf = (v) => pad.top + ch - ((v - ticks.min) / Math.max(1e-6, ticks.max - ticks.min)) * ch;

  const dec = validC[validC.length - 1] < 20 ? 3 : 2;
  const gridColor = cssColor("--grid", "rgba(150,164,184,0.12)");
  const textColor = cssColor("--text-sec", "#96A4B8");
  const evColor = cssColor("--s-3", "#E05A6A");
  const dotStroke = cssColor("--panel", "#10151E");

  const yGrid = ticks.ticks
    .map((v) => {
      const y = yOf(v);
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="9.5">${v.toFixed(dec)}</text>`;
    })
    .join("");

  const pts = closes.map((v, i) => (Number.isFinite(v) ? [xPos[i], yOf(v)] : null));
  const emaPts = ema20.map((v, i) => (Number.isFinite(v) ? [xPos[i], yOf(v)] : null));
  const lineD = buildGapPath(pts, 0);
  const emaD = buildGapPath(emaPts, 0);
  const validPts = pts.filter(Boolean);
  const base = (pad.top + ch).toFixed(1);
  const areaD = validPts.length >= 2
    ? `${lineD} L ${validPts[validPts.length - 1][0].toFixed(1)} ${base} L ${validPts[0][0].toFixed(1)} ${base} Z`
    : "";

  let eventMarks = "";
  if (showEvents && Array.isArray(BASE_MACRO_EVENTS)) {
    const firstD = dates[0];
    const lastD = dates[dates.length - 1];
    const dateIndex = new Map(dates.map((d, i) => [d, i]));
    const hits = BASE_MACRO_EVENTS.filter((ev) => ev.importance === "high" && ev.date >= firstD && ev.date <= lastD);
    eventMarks = hits
      .map((ev) => {
        let idx = dateIndex.get(ev.date);
        if (idx === undefined) {
          idx = dates.findIndex((d) => d >= ev.date);
        }
        if (idx < 0) return "";
        const x = xPos[idx].toFixed(1);
        return `<line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + ch}" stroke="${evColor}" stroke-dasharray="2 3" opacity="0.45"><title>${escHtml(ev.date)} ${escHtml(ev.title)}</title></line>
                <circle cx="${x}" cy="${(pad.top + 4).toFixed(1)}" r="2.5" fill="${evColor}" opacity="0.85"><title>${escHtml(ev.date)} ${escHtml(ev.title)}</title></circle>`;
      })
      .join("");
  }

  const xLabels = selectNaturalDateLabels(dates, 4)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="${textColor}" font-size="9.5">${escHtml(text)}</text>`)
    .join("");

  const html = `
    <svg class="quad-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escHtml(id)} 多图联动走势">
      ${yGrid}
      ${eventMarks}
      ${areaD ? `<path d="${areaD}" fill="${color}" opacity="0.10" />` : ""}
      ${emaD ? `<path d="${emaD}" fill="none" stroke="${emaColor}" stroke-width="1.2" stroke-dasharray="4 2" opacity="0.85" />` : ""}
      ${lineD ? `<path d="${lineD}" fill="none" stroke="${color}" stroke-width="1.9" />` : ""}
      <line class="quad-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3 2" opacity="0" />
      <circle class="quad-dot" cx="0" cy="0" r="3.6" fill="${color}" stroke="${dotStroke}" stroke-width="1.2" opacity="0" />
      ${xLabels}
    </svg>`;
  return { html, dates, xPos, closes, yOf };
}

export function initQuadChartView() {
  const ui = {
    symbols: [...QUAD_PRESETS.core],
    range: "1Y",
    showEvents: true,
    barsCache: new Map(),
    paneMeta: [],
    activated: false,
    renderSeq: 0,
  };

  async function ensureBars(ids) {
    await Promise.all(
      ids.map(async (id) => {
        if (ui.barsCache.has(id)) return;
        const data = await loadSymbolHistory(id);
        if (data?.bars?.length) ui.barsCache.set(id, data.bars);
      })
    );
  }

  function syncCrosshairToDate(targetDate) {
    for (const meta of ui.paneMeta) {
      const { paneEl, dates, xPos, closes, yOf, dec, firstClose } = meta;
      if (!dates.length) continue;
      const line = paneEl.querySelector(".quad-crosshair");
      const dot = paneEl.querySelector(".quad-dot");
      const readout = paneEl.querySelector(".quad-readout");
      if (!targetDate) {
        if (line) line.setAttribute("opacity", "0");
        if (dot) dot.setAttribute("opacity", "0");
        if (readout) readout.innerHTML = meta.defaultReadout;
        continue;
      }
      // Binary search latest date <= targetDate
      let lo = 0;
      let hi = dates.length - 1;
      let idx = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (dates[mid] <= targetDate) { idx = mid; lo = mid + 1; }
        else hi = mid - 1;
      }
      const x = xPos[idx];
      const c = closes[idx];
      const y = yOf(c);
      const retPct = firstClose > 0 ? ((c / firstClose) - 1) * 100 : null;
      if (line) {
        line.setAttribute("x1", x.toFixed(1));
        line.setAttribute("x2", x.toFixed(1));
        line.setAttribute("opacity", "0.85");
      }
      if (dot) {
        dot.setAttribute("cx", x.toFixed(1));
        dot.setAttribute("cy", y.toFixed(1));
        dot.setAttribute("opacity", "1");
      }
      if (readout) {
        readout.innerHTML = `<span class="muted">${escHtml(dates[idx])}</span> <strong>${fmtNum(c, dec)}</strong> <span class="${valClass(retPct)}">${fmtSigned(retPct, 2, "%")}</span>`;
      }
    }
  }

  async function renderAll() {
    const grid = document.getElementById("v8-quad-grid");
    if (!grid) return;
    const seq = ++ui.renderSeq;
    await ensureBars(ui.symbols);
    if (seq !== ui.renderSeq) return;

    const palette = [
      cssColor("--s-1", "#CFAF70"),
      cssColor("--s-2", "#5D9CEC"),
      cssColor("--s-4", "#24B38A"),
      cssColor("--s-3", "#E05A6A"),
    ];
    const emaCol = cssColor("--text-sec", "#94A3B8");
    ui.paneMeta = [];

    grid.innerHTML = ui.symbols
      .map((sym, idx) => {
        const opts = QUAD_OPTIONS.map(
          (id) => `<option value="${escHtml(id)}" ${id === sym ? "selected" : ""}>${escHtml(id)} · ${escHtml(getShortName(id))}</option>`
        ).join("");
        return `
          <div class="quad-pane" data-quad-idx="${idx}">
            <div class="quad-pane-head">
              <select class="ctrl-select quad-sym-sel" data-qsel="${idx}" aria-label="切换联动标的 ${idx + 1}">${opts}</select>
              <div class="quad-readout"></div>
            </div>
            <div class="quad-stage"></div>
          </div>`;
      })
      .join("");

    grid.querySelectorAll(".quad-pane").forEach((paneEl, idx) => {
      const sym = ui.symbols[idx];
      const fullBars = ui.barsCache.get(sym) || [];
      const bars = sliceBarsByRange(fullBars, ui.range);
      const stage = paneEl.querySelector(".quad-stage");
      const built = buildQuadPaneSvg({
        id: sym,
        bars,
        showEvents: ui.showEvents,
        color: palette[idx % palette.length],
        emaColor: emaCol,
      });
      stage.innerHTML = built.html;

      const closes = built.closes || [];
      const firstClose = closes[0] || 0;
      const lastClose = closes[closes.length - 1];
      const dec = isValidNum(lastClose) && lastClose < 20 ? 3 : 2;
      const retPct = firstClose > 0 && isValidNum(lastClose) ? ((lastClose / firstClose) - 1) * 100 : null;
      const defaultReadout = built.dates.length
        ? `<span class="muted">${escHtml(built.dates[built.dates.length - 1])}</span> <strong>${fmtNum(lastClose, dec)}</strong> <span class="${valClass(retPct)}">${fmtSigned(retPct, 2, "%")}</span>`
        : `<span class="muted">—</span>`;
      const readoutEl = paneEl.querySelector(".quad-readout");
      if (readoutEl) readoutEl.innerHTML = defaultReadout;

      ui.paneMeta.push({ paneEl, ...built, dec, firstClose, defaultReadout });

      const svg = stage.querySelector(".quad-svg");
      if (svg && built.xPos.length) {
        const handleMove = (evt) => {
          const rect = svg.getBoundingClientRect();
          const cx = evt.clientX ?? evt.touches?.[0]?.clientX;
          if (cx == null || rect.width <= 0) return;
          const svgX = ((cx - rect.left) / rect.width) * svg.viewBox.baseVal.width;
          let best = 0;
          let bestDist = Infinity;
          for (let i = 0; i < built.xPos.length; i++) {
            const dist = Math.abs(built.xPos[i] - svgX);
            if (dist < bestDist) { bestDist = dist; best = i; }
          }
          syncCrosshairToDate(built.dates[best]);
        };
        svg.addEventListener("mousemove", handleMove);
        svg.addEventListener("touchmove", handleMove, { passive: true });
        svg.addEventListener("mouseleave", () => syncCrosshairToDate(null));
      }
    });
  }

  function bindControls() {
    document.getElementById("v8-quad-grid")?.addEventListener("change", (e) => {
      const sel = e.target.closest(".quad-sym-sel");
      if (!sel) return;
      ui.symbols[Number(sel.dataset.qsel)] = sel.value;
      renderAll();
    });
    document.querySelectorAll("[data-quad-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = QUAD_PRESETS[btn.dataset.quadPreset];
        if (preset) {
          ui.symbols = [...preset];
          renderAll();
        }
      });
    });
    document.querySelectorAll("[data-quad-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.range = btn.dataset.quadRange;
        document.querySelectorAll("[data-quad-range]").forEach((b) => b.classList.toggle("active", b === btn));
        renderAll();
      });
    });
    document.getElementById("btn-quad-events")?.addEventListener("click", (e) => {
      ui.showEvents = !ui.showEvents;
      e.currentTarget.classList.toggle("active", ui.showEvents);
      renderAll();
    });
  }

  bindControls();

  return {
    async activate() {
      ui.activated = true;
      await renderAll();
    },
    reset() {
      ui.renderSeq += 1;
      ui.barsCache.clear();
    },
    redrawTheme() {
      if (ui.activated) renderAll();
    },
  };
}
