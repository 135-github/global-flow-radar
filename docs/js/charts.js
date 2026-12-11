/**
 * Zero-CDN Interactive SVG Charting Engine
 * - Full mouse/touch crosshair + floating tooltip
 * - 1M / 3M / 6M / 1Y range slicing
 * - Gap-aware lines & bars (never pads missing points with 0)
 * - Shared Y-axis default for US vs CN 10Y yield + Spread (bp) mode toggle
 * - 20-day mini sparkline renderer for ticker tape and tables
 */

import { escHtml, fmtNum, fmtSigned, getCssVar, isValidNum } from "./format.js";

const RANGE_DAYS = {
  "1M": 22,
  "3M": 66,
  "6M": 130,
  "1Y": 252,
};

function sliceByRange(records, rangeKey) {
  const n = RANGE_DAYS[rangeKey] || 66;
  return (records || []).slice(-n);
}

function getTooltipEl() {
  return document.getElementById("chart-tooltip");
}

function showTooltip(evt, html) {
  const tt = getTooltipEl();
  if (!tt) return;
  tt.innerHTML = html;
  tt.classList.remove("hidden");
  const pad = 14;
  const x = evt.clientX ?? (evt.touches?.[0]?.clientX || 0);
  const y = evt.clientY ?? (evt.touches?.[0]?.clientY || 0);
  const w = tt.offsetWidth || 180;
  const h = tt.offsetHeight || 80;
  const left = x + pad + w > window.innerWidth ? Math.max(8, x - w - pad) : x + pad;
  const top = y + pad + h > window.innerHeight ? Math.max(8, y - h - pad) : y + pad;
  tt.style.left = `${left}px`;
  tt.style.top = `${top}px`;
}

function hideTooltip() {
  getTooltipEl()?.classList.add("hidden");
}

function bindCrosshair(container, svgSelector, count, xPositions, tooltipBuilder) {
  const svg = container.querySelector(svgSelector);
  const vline = container.querySelector(".crosshair-v");
  if (!svg || !vline || count < 1) return;

  const update = (evt) => {
    const rect = svg.getBoundingClientRect();
    const clientX = evt.clientX ?? evt.touches?.[0]?.clientX;
    if (clientX == null || rect.width <= 0) return;
    const vb = svg.viewBox.baseVal;
    const svgX = ((clientX - rect.left) / rect.width) * vb.width;

    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < xPositions.length; i++) {
      const d = Math.abs(xPositions[i] - svgX);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const px = xPositions[bestIdx];
    vline.setAttribute("x1", px.toFixed(1));
    vline.setAttribute("x2", px.toFixed(1));
    vline.setAttribute("opacity", "0.8");
    const html = tooltipBuilder(bestIdx);
    if (html) showTooltip(evt, html);
  };

  const clear = () => {
    vline.setAttribute("opacity", "0");
    hideTooltip();
  };

  svg.addEventListener("mousemove", update);
  svg.addEventListener("touchmove", update, { passive: true });
  svg.addEventListener("mouseleave", clear);
  svg.addEventListener("touchend", clear);
}

function buildGapPath(points) {
  let d = "";
  let penDown = false;
  for (const pt of points) {
    if (!pt) {
      penDown = false;
      continue;
    }
    d += penDown ? ` L ${pt[0].toFixed(1)} ${pt[1].toFixed(1)}` : ` M ${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`;
    penDown = true;
  }
  return d.trim();
}

export function renderSparklineSvg(values, changePct) {
  const clean = (values || []).map(Number).filter(Number.isFinite);
  if (clean.length < 2) {
    return `<span class="muted">—</span>`;
  }
  const w = 68;
  const h = 22;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;
  const pts = clean
    .map((v, i) => {
      const x = (i / (clean.length - 1)) * (w - 4) + 2;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const stroke =
    Number(changePct) > 0
      ? getCssVar("--up") || "#F6465D"
      : Number(changePct) < 0
      ? getCssVar("--down") || "#0ECB81"
      : getCssVar("--text-sec") || "#848E9C";

  return `<svg class="spark-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round" points="${pts}" /></svg>`;
}

export function renderNormalizedChart(container, records, rangeKey = "3M") {
  if (!container) return;
  const rows = sliceByRange(records, rangeKey);
  const seriesDef = [
    { key: "etf_spy_close", label: "SPY", color: getCssVar("--s-2") || "#38BDF8" },
    { key: "etf_qqq_close", label: "QQQ", color: getCssVar("--s-3") || "#F6465D" },
    { key: "etf_510300_close", label: "510300", color: getCssVar("--s-4") || "#0ECB81" },
    { key: "etf_gld_close", label: "GLD", color: getCssVar("--s-1") || "#F0B90B" },
  ];

  // Normalize each series to 100 at its first available point in window
  const normalized = seriesDef.map((s) => {
    const firstVal = rows.find((r) => isValidNum(r[s.key]))?.[s.key];
    const base = isValidNum(firstVal) && Number(firstVal) > 0 ? Number(firstVal) : null;
    const vals = rows.map((r) => (base && isValidNum(r[s.key]) ? (Number(r[s.key]) / base) * 100 : null));
    return { ...s, vals };
  });

  const allVals = normalized.flatMap((s) => s.vals).filter(isValidNum);
  if (rows.length < 2 || allVals.length < 2) {
    container.innerHTML = `<div class="chart-empty">暂无足够真实历史序列（需至少 2 个交易日）</div>`;
    return;
  }

  const W = 580;
  const H = 240;
  const pad = { top: 24, right: 20, bottom: 30, left: 46 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const minY = Math.floor(Math.min(...allVals) - 2);
  const maxY = Math.ceil(Math.max(...allVals) + 2);
  const spanY = Math.max(4, maxY - minY);

  const xPositions = rows.map((_, i) => pad.left + (i / (rows.length - 1)) * cw);
  const yOf = (v) => pad.top + ch - ((v - minY) / spanY) * ch;
  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";

  const yGrid = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => {
      const v = minY + spanY * t;
      const y = yOf(v);
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${v.toFixed(0)}</text>`;
    })
    .join("");

  const base100Y = yOf(100);
  const baseLine =
    100 >= minY && 100 <= maxY
      ? `<line x1="${pad.left}" y1="${base100Y.toFixed(1)}" x2="${W - pad.right}" y2="${base100Y.toFixed(1)}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0.45" />`
      : "";

  const paths = normalized
    .map((s) => {
      const d = buildGapPath(s.vals.map((v, i) => (v != null ? [xPositions[i], yOf(v)] : null)));
      return d ? `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="1.9" />` : "";
    })
    .join("");

  const legend = normalized
    .map(
      (s, i) =>
        `<g transform="translate(${pad.left + i * 78}, 12)">
           <rect width="10" height="3" y="-4" fill="${s.color}" rx="1" />
           <text x="14" y="0" fill="${textColor}" font-size="10.5" font-weight="600">${s.label}</text>
         </g>`
    )
    .join("");

  const step = Math.max(1, Math.ceil(rows.length / 5));
  const xLabels = rows
    .map((r, i) =>
      i % step === 0 || i === rows.length - 1
        ? `<text x="${xPositions[i].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="10">${r.date.slice(5)}</text>`
        : ""
    )
    .join("");

  container.innerHTML = `
    <svg class="interactive-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="跨市场ETF归一化走势">
      ${legend}
      ${yGrid}
      ${baseLine}
      ${paths}
      <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
      ${xLabels}
    </svg>`;

  bindCrosshair(container, ".interactive-svg", rows.length, xPositions, (idx) => {
    const r = rows[idx];
    const lines = normalized
      .map((s) => {
        const v = s.vals[idx];
        const raw = r[s.key];
        const txt = v != null ? `${v.toFixed(1)} (${fmtSigned(v - 100, 1, "%")} · ${fmtNum(raw, 2)})` : "—";
        return `<div class="tt-row"><span style="color:${s.color}">${s.label}</span><span>${txt}</span></div>`;
      })
      .join("");
    return `<div class="tt-date">${escHtml(r.date)}</div>${lines}`;
  });
}

export function renderYieldHistoryChart(container, records, rangeKey = "3M", spreadMode = false) {
  if (!container) return;
  const rows = sliceByRange(records, rangeKey).filter((r) => isValidNum(r.us_10y_yield) || isValidNum(r.cn_10y_yield));

  if (rows.length < 2) {
    container.innerHTML = `<div class="chart-empty">暂无足够国债收益率历史序列</div>`;
    return;
  }

  const W = 580;
  const H = 240;
  const pad = { top: 24, right: 20, bottom: 30, left: 50 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;
  const xPositions = rows.map((_, i) => pad.left + (i / (rows.length - 1)) * cw);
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
      container.innerHTML = `<div class="chart-empty">缺少中债 10Y 真实序列，暂无法绘制中美利差走势（绝不使用硬编码默认值）</div>`;
      return;
    }

    const minY = Math.floor((Math.min(...valid) - 15) / 10) * 10;
    const maxY = Math.ceil((Math.max(...valid) + 15) / 10) * 10;
    const spanY = Math.max(20, maxY - minY);
    const yOf = (v) => pad.top + ch - ((v - minY) / spanY) * ch;

    const yGrid = [0, 0.25, 0.5, 0.75, 1]
      .map((t) => {
        const v = minY + spanY * t;
        const y = yOf(v);
        return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
                <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${v.toFixed(0)}bp</text>`;
      })
      .join("");

    const path = buildGapPath(spreads.map((v, i) => (v != null ? [xPositions[i], yOf(v)] : null)));
    const step = Math.max(1, Math.ceil(rows.length / 5));
    const xLabels = rows
      .map((r, i) =>
        i % step === 0 || i === rows.length - 1
          ? `<text x="${xPositions[i].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="10">${r.date.slice(5)}</text>`
          : ""
      )
      .join("");

    container.innerHTML = `
      <svg class="interactive-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="中美10年期国债利差走势">
        <text x="${pad.left}" y="12" fill="${accentColor}" font-size="10.5" font-weight="600">US10Y − CN10Y 利差 (bp)</text>
        ${yGrid}
        <path d="${path}" fill="none" stroke="${accentColor}" stroke-width="2.1" />
        <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
        ${xLabels}
      </svg>`;

    bindCrosshair(container, ".interactive-svg", rows.length, xPositions, (idx) => {
      const r = rows[idx];
      const sp = spreads[idx];
      return `<div class="tt-date">${escHtml(r.date)}</div>
              <div class="tt-row"><span style="color:${accentColor}">中美 10Y 利差</span><span>${sp != null ? `${sp > 0 ? "+" : ""}${sp} bp` : "—"}</span></div>
              <div class="tt-row"><span style="color:${usColor}">美债 10Y</span><span>${fmtNum(r.us_10y_yield, 3, "%")}</span></div>
              <div class="tt-row"><span style="color:${cnColor}">中债 10Y</span><span>${fmtNum(r.cn_10y_yield, 3, "%")}</span></div>`;
    });
    return;
  }

  // Default: SHARED Y-AXIS (never misleading independent dual-axis scaling)
  const usVals = rows.map((r) => (isValidNum(r.us_10y_yield) ? Number(r.us_10y_yield) : null));
  const cnVals = rows.map((r) => (isValidNum(r.cn_10y_yield) ? Number(r.cn_10y_yield) : null));
  const allVals = [...usVals, ...cnVals].filter(isValidNum);
  const minY = Math.max(0, Math.floor((Math.min(...allVals) - 0.3) * 2) / 2);
  const maxY = Math.ceil((Math.max(...allVals) + 0.3) * 2) / 2;
  const spanY = Math.max(0.5, maxY - minY);
  const yOf = (v) => pad.top + ch - ((v - minY) / spanY) * ch;

  const yGrid = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => {
      const v = minY + spanY * t;
      const y = yOf(v);
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${v.toFixed(2)}%</text>`;
    })
    .join("");

  const usPath = buildGapPath(usVals.map((v, i) => (v != null ? [xPositions[i], yOf(v)] : null)));
  const cnPath = buildGapPath(cnVals.map((v, i) => (v != null ? [xPositions[i], yOf(v)] : null)));
  const hasCn = cnVals.some(isValidNum);

  const step = Math.max(1, Math.ceil(rows.length / 5));
  const xLabels = rows
    .map((r, i) =>
      i % step === 0 || i === rows.length - 1
        ? `<text x="${xPositions[i].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="10">${r.date.slice(5)}</text>`
        : ""
    )
    .join("");

  container.innerHTML = `
    <svg class="interactive-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="中美10年期国债收益率同轴走势">
      <g transform="translate(${pad.left}, 12)">
        <rect width="10" height="3" y="-4" fill="${usColor}" />
        <text x="14" y="0" fill="${textColor}" font-size="10.5">美债 10Y</text>
        <rect x="86" width="10" height="3" y="-4" fill="${cnColor}" />
        <text x="100" y="0" fill="${textColor}" font-size="10.5">中债 10Y${hasCn ? "" : " (暂缺)"}</text>
        <text x="${cw}" y="0" text-anchor="end" fill="${textColor}" font-size="10">统一 Y 轴 (%)</text>
      </g>
      ${yGrid}
      ${usPath ? `<path d="${usPath}" fill="none" stroke="${usColor}" stroke-width="2" />` : ""}
      ${cnPath ? `<path d="${cnPath}" fill="none" stroke="${cnColor}" stroke-width="2" />` : ""}
      <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
      ${xLabels}
    </svg>`;

  bindCrosshair(container, ".interactive-svg", rows.length, xPositions, (idx) => {
    const r = rows[idx];
    const sp =
      isValidNum(r.us_10y_yield) && isValidNum(r.cn_10y_yield)
        ? `${Math.round((Number(r.us_10y_yield) - Number(r.cn_10y_yield)) * 100)} bp`
        : "—";
    return `<div class="tt-date">${escHtml(r.date)}</div>
            <div class="tt-row"><span style="color:${usColor}">美债 10Y</span><span>${fmtNum(r.us_10y_yield, 3, "%")}</span></div>
            <div class="tt-row"><span style="color:${cnColor}">中债 10Y</span><span>${fmtNum(r.cn_10y_yield, 3, "%")}</span></div>
            <div class="tt-row"><span>中美利差</span><span>${sp}</span></div>`;
  });
}

export function renderYieldCurveChart(container, bonds) {
  if (!container) return;
  const cn = (bonds?.cn_curve || []).filter((x) => isValidNum(x.yield));
  const us = (bonds?.us_curve || []).filter((x) => isValidNum(x.yield));
  const tenorOrder = ["3M", "1Y", "2Y", "5Y", "10Y", "30Y"];
  const present = tenorOrder.filter((t) => cn.some((x) => x.tenor === t) || us.some((x) => x.tenor === t));

  if (!present.length) {
    container.innerHTML = `<div class="chart-empty">中美国债收益率曲线数据均暂缺</div>`;
    return;
  }

  const W = 560;
  const H = 225;
  const pad = { top: 24, right: 24, bottom: 30, left: 46 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const allY = [...cn, ...us].map((x) => Number(x.yield));
  const minY = Math.max(0, Math.floor((Math.min(...allY) - 0.3) * 2) / 2);
  const maxY = Math.ceil((Math.max(...allY) + 0.4) * 2) / 2;
  const spanY = Math.max(0.5, maxY - minY);

  const xOf = (i) => pad.left + (present.length === 1 ? cw / 2 : (i / (present.length - 1)) * cw);
  const yOf = (v) => pad.top + ch - ((v - minY) / spanY) * ch;

  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";
  const usColor = getCssVar("--s-2") || "#38BDF8";
  const cnColor = getCssVar("--s-3") || "#F6465D";

  const yGrid = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => {
      const v = minY + spanY * t;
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
      dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.8" fill="${color}" />
               <text x="${x.toFixed(1)}" y="${(y - 8).toFixed(1)}" text-anchor="middle" fill="${color}" font-size="10" font-weight="600">${Number(map[t].yield).toFixed(2)}%</text>`;
    });
    return pts.length ? `<polyline fill="none" stroke="${color}" stroke-width="2" points="${pts.join(" ")}" />${dots}` : "";
  };

  const xLabels = present
    .map((t, idx) => `<text x="${xOf(idx).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="11">${t}</text>`)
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

export function renderEtfFlowChart(container, records, rangeKey = "1M") {
  if (!container) return;
  const rows = sliceByRange(records, rangeKey);
  const validFlows = rows.filter((r) => isValidNum(r.cn_etf_net_flow_yi));

  if (!validFlows.length) {
    container.innerHTML = `<div class="chart-empty">所选区间内暂无交易所官方份额净申赎记录（缺失日期不以 0 填充）。<br/><span class="muted">当交易所份额接口同步成功后，系统将自动按日累积并绘制真实柱状与累计折线图。</span></div>`;
    return;
  }

  const W = 900;
  const H = 240;
  const pad = { top: 24, right: 56, bottom: 30, left: 52 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  let cum = 0;
  const cums = rows.map((r) => {
    if (!isValidNum(r.cn_etf_net_flow_yi)) return null;
    cum += Number(r.cn_etf_net_flow_yi);
    return Math.round(cum * 100) / 100;
  });

  const barVals = validFlows.map((r) => Math.abs(Number(r.cn_etf_net_flow_yi)));
  const maxBar = Math.max(10, ...barVals) * 1.15;
  const validCums = cums.filter(isValidNum);
  const minCum = Math.min(0, ...validCums);
  const maxCum = Math.max(10, ...validCums);
  const spanCum = Math.max(10, maxCum - minCum);

  const stepX = cw / rows.length;
  const xPositions = rows.map((_, i) => pad.left + i * stepX + stepX / 2);
  const barW = Math.min(22, Math.max(4, stepX * 0.58));
  const zeroY = pad.top + ch / 2;
  const yBar = (v) => zeroY - (v / maxBar) * (ch / 2);
  const yCum = (v) => pad.top + ch - ((v - minCum) / spanCum) * ch;

  const upColor = getCssVar("--up") || "#F6465D";
  const downColor = getCssVar("--down") || "#0ECB81";
  const accentColor = getCssVar("--s-1") || "#F0B90B";
  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";

  // Gap-aware bars: skip null days completely
  const bars = rows
    .map((r, i) => {
      if (!isValidNum(r.cn_etf_net_flow_yi)) return "";
      const v = Number(r.cn_etf_net_flow_yi);
      const x = xPositions[i] - barW / 2;
      const y = v >= 0 ? yBar(v) : zeroY;
      const h = Math.max(2, Math.abs(yBar(v) - zeroY));
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${v >= 0 ? upColor : downColor}" opacity="0.88" />`;
    })
    .join("");

  const cumPath = buildGapPath(cums.map((v, i) => (v != null ? [xPositions[i], yCum(v)] : null)));
  const step = Math.max(1, Math.ceil(rows.length / 7));
  const xLabels = rows
    .map((r, i) =>
      i % step === 0 || i === rows.length - 1
        ? `<text x="${xPositions[i].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="10">${r.date.slice(5)}</text>`
        : ""
    )
    .join("");

  container.innerHTML = `
    <svg class="interactive-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="核心宽基ETF净申赎与累计资金流">
      <g transform="translate(${pad.left}, 12)">
        <rect width="10" height="8" y="-7" fill="${upColor}" rx="1" />
        <text x="14" y="0" fill="${textColor}" font-size="10.5">单日净流入(左轴)</text>
        <rect x="120" width="10" height="8" y="-7" fill="${downColor}" rx="1" />
        <text x="134" y="0" fill="${textColor}" font-size="10.5">单日净流出(左轴)</text>
        <rect x="240" width="12" height="3" y="-4" fill="${accentColor}" />
        <text x="256" y="0" fill="${textColor}" font-size="10.5">累计净流(右轴)</text>
      </g>
      <line x1="${pad.left}" y1="${pad.top}" x2="${W - pad.right}" y2="${pad.top}" stroke="${gridColor}" />
      <line x1="${pad.left}" y1="${zeroY}" x2="${W - pad.right}" y2="${zeroY}" stroke="${gridColor}" stroke-width="1.3" />
      <line x1="${pad.left}" y1="${pad.top + ch}" x2="${W - pad.right}" y2="${pad.top + ch}" stroke="${gridColor}" />
      <text x="${pad.left - 8}" y="${pad.top + 4}" text-anchor="end" fill="${textColor}" font-size="10">+${maxBar.toFixed(0)}亿</text>
      <text x="${pad.left - 8}" y="${zeroY + 4}" text-anchor="end" fill="${textColor}" font-size="10">0</text>
      <text x="${pad.left - 8}" y="${pad.top + ch + 4}" text-anchor="end" fill="${textColor}" font-size="10">-${maxBar.toFixed(0)}亿</text>
      <text x="${W - pad.right + 8}" y="${pad.top + 4}" text-anchor="start" fill="${accentColor}" font-size="10">${maxCum.toFixed(0)}亿</text>
      <text x="${W - pad.right + 8}" y="${pad.top + ch + 4}" text-anchor="start" fill="${accentColor}" font-size="10">${minCum.toFixed(0)}亿</text>
      ${bars}
      ${cumPath ? `<path d="${cumPath}" fill="none" stroke="${accentColor}" stroke-width="2" />` : ""}
      <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
      ${xLabels}
    </svg>`;

  bindCrosshair(container, ".interactive-svg", rows.length, xPositions, (idx) => {
    const r = rows[idx];
    const fl = r.cn_etf_net_flow_yi;
    const cm = cums[idx];
    return `<div class="tt-date">${escHtml(r.date)}</div>
            <div class="tt-row"><span>单日净申赎</span><span>${fl != null ? fmtSigned(fl, 2, " 亿") : "数据暂缺"}</span></div>
            <div class="tt-row"><span style="color:${accentColor}">区间累计</span><span>${cm != null ? fmtSigned(cm, 2, " 亿") : "—"}</span></div>`;
  });
}
