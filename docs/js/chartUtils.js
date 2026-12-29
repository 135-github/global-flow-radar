/**
 * Global Flow Radar v4 — Shared Chart Math, Axis, Path, Palette & Tooltip Utilities
 */

import { getCssVar } from "./format.js";

export function fmtCompactVol(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1e8) return `${(n / 1e8).toFixed(2)}亿`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(2)}万`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

export function fmtSignedCompactVol(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "0";
  const sign = n < 0 ? "-" : "";
  return sign + fmtCompactVol(Math.abs(n));
}

export function getIndPalette() {
  const c = (name, fb) => getCssVar(name) || fb;
  return {
    ma1: c("--ind-ma1", "#CFAF70"),
    ma2: c("--ind-ma2", "#D4749C"),
    ma3: c("--ind-ma3", "#9B8AD4"),
    ema1: c("--ind-ema1", "#5D9CEC"),
    ema2: c("--ind-ema2", "#DC8E55"),
    ema3: c("--ind-ema3", "#3EB4A6"),
    v12: c("--ind-v12", "#CFAF70"),
    v144: c("--ind-v144", "#56B4D3"),
    v169: c("--ind-v169", "#3A7BD5"),
    v576: c("--ind-v576", "#A98EDA"),
    v676: c("--ind-v676", "#7B62B8"),
    bollU: c("--ind-boll-u", "#D4A959"),
    bollM: c("--ind-boll-m", "#8C9BB0"),
    bollL: c("--ind-boll-l", "#5D9CEC"),
    vwap: c("--ind-vwap", "#D4749C"),
    avl: c("--ind-avl", "#24B38A"),
    atr: c("--ind-atr", "#DC8E55"),
    obv: c("--ind-obv", "#5D9CEC"),
  };
}

export function buildRibbonPath(upperPts, lowerPts) {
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

export function buildGapPath(points, maxGap = 0) {
  let d = "";
  let down = false;
  let gapCount = 0;
  for (const pt of points) {
    if (!pt) {
      if (down) {
        gapCount += 1;
        if (gapCount > maxGap) down = false;
      }
      continue;
    }
    gapCount = 0;
    d += down ? ` L ${pt[0].toFixed(1)} ${pt[1].toFixed(1)}` : ` M ${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`;
    down = true;
  }
  return d.trim();
}

export function showTooltip(evt, html, plot = null) {
  const tt = document.getElementById("chart-tooltip");
  if (!tt) return;
  if (html != null) tt.innerHTML = html;
  tt.classList.remove("hidden");
  const pad = 14;
  const x = evt.clientX ?? evt.touches?.[0]?.clientX ?? 0;
  const y = evt.clientY ?? evt.touches?.[0]?.clientY ?? 0;
  const w = tt.offsetWidth || 200;
  const h = tt.offsetHeight || 90;
  let left = x + pad + w > window.innerWidth - 8 ? x - w - pad : x + pad;
  let top = y + pad + h > window.innerHeight - 8 ? y - h - pad : y + pad;
  // On phones, keep values outside the plot whenever either edge has room.
  if (plot && plot.width < 560) {
    left = plot.left + (plot.width - w) / 2;
    if (plot.top >= h + 70) top = plot.top - h - 6;
    else if (plot.bottom + h + 76 < window.innerHeight) top = plot.bottom + 6;
    else top = y > window.innerHeight / 2 ? y - h - 28 : y + 28;
  }
  tt.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, left)) + "px";
  tt.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, top)) + "px";
}

export function hideTooltip() {
  document.getElementById("chart-tooltip")?.classList.add("hidden");
}

export function attachSimpleHover(container, xPos, htmlBuilder) {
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
  // Let SVG resolve colors when painted, including on a theme change.
  const stroke = Number(changePct) > 0 ? "var(--up, #E05A6A)"
    : Number(changePct) < 0 ? "var(--down, #24B38A)" : "var(--text-sec, #848E9C)";
  return `<svg class="spark-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round" points="${pts}" /></svg>`;
}

// Missing observations are never assigned an interpolated value.
// Adjacent observations (including ordinary weekends) share one solid path.
export function observationPaths(points, dates, mode = "marked") {
  const solid = [], bridges = [];
  let previous = -1;
  points.forEach((pt, i) => {
    if (!pt) return;
    if (previous >= 0) {
      const days = (Date.parse(dates[i]) - Date.parse(dates[previous])) / 86400000;
      const gap = i - previous - 1;
      if (days > 10 || gap > 5) solid.push(null);
      else if (gap || days > 3) {
        if (mode !== "continuous") solid.push(null);
        if (mode === "marked") bridges.push(points[previous], pt, null);
      }
    }
    solid.push(pt);
    previous = i;
  });
  return { line: buildGapPath(solid), bridge: buildGapPath(bridges) };
}

export function observationSvg(points, dates, color, mode = "marked") {
  const { line, bridge } = observationPaths(points, dates, mode);
  const path = (d, extra) => d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.9" ${extra} />` : "";
  return path(line, "") + path(bridge, 'stroke-dasharray="4 4" opacity=".8"');
}
