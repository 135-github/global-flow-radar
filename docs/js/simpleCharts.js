import { observationSvg } from "./chartUtils.js";
/**
 * Global Flow Radar v4 — Specialized Static/Hover SVG Charts
 * (Yield Curves, Yield History, ETF Flows, 5-Factor Temperature History, Equity-vs-Bond)
 */

import { escHtml, fmtNum, fmtSigned, getCssVar, isValidNum } from "./format.js";
import { attachSimpleHover, buildGapPath, computeNiceTicks, selectNaturalDateLabels } from "./chartUtils.js";

// Keep the SVG in CSS-pixel coordinates. When a panel opens, rotates or
// resizes, rebuild its axes and hover positions from the current data only.
const resizeHandlers = new WeakMap();
function responsiveChart(render) {
  return (container, ...args) => {
    if (!container) return;
    resizeHandlers.get(container)?.disconnect();
    let width = container.clientWidth;
    render(container, ...args);
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(() => {
      if (resizeHandlers.get(container) !== observer || !container.clientWidth ||
          width === container.clientWidth) return;
      width = container.clientWidth;
      render(container, ...args);
    });
    resizeHandlers.set(container, observer);
    observer.observe(container);
  };
}

function dateLabels(dates, width) {
  const count = Math.max(2, Math.min(8, Math.floor(width / 64)));
  const labels = selectNaturalDateLabels(dates, count);
  // A narrow plot may have room for just the two endpoints of a year.
  if (dates.length > 180) {
    return labels.map(({ idx }) => ({ idx, text: dates[idx].slice(0, 7) }));
  }
  return labels;
}

function drawYieldCurveChart(container, bonds) {
  const cn = (bonds?.cn_curve || []).filter((x) => isValidNum(x.yield));
  const us = (bonds?.us_curve || []).filter((x) => isValidNum(x.yield));
  const order = ["1M", "3M", "6M", "1Y", "2Y", "3Y", "5Y", "7Y", "10Y", "30Y"];
  const present = order.filter((t) => cn.some((x) => x.tenor === t) || us.some((x) => x.tenor === t));
  if (!present.length) {
    container.innerHTML = `<div class="chart-empty">中美国债收益率曲线数据暂缺</div>`;
    return;
  }

  const W = Math.max(270, container.clientWidth || 560);
  const H = 230;
  const pad = { top: 38, right: 18, bottom: 32, left: 58 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const allY = [...cn, ...us].map((x) => Number(x.yield));
  const yInfo = computeNiceTicks(Math.min(...allY), Math.max(...allY), 6);
  const xOf = (i) => pad.left + (present.length === 1 ? cw / 2 : (i / (present.length - 1)) * cw);
  const yOf = (v) => pad.top + ch - ((v - yInfo.min) / Math.max(0.05, yInfo.max - yInfo.min)) * ch;

  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";
  const usColor = getCssVar("--s-1") || "#2264D9";
  const cnColor = getCssVar("--s-2") || "#00857F";

  const yGrid = yInfo.ticks
    .map((v) => {
      const y = yOf(v);
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 18}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="12">${v.toFixed(2)}%</text>`;
    })
    .join("");

  const drawCurve = (arr, color, other) => {
    const peers = Object.fromEntries(other.map(x => [x.tenor, Number(x.yield)]));
    const map = Object.fromEntries(arr.map((x) => [x.tenor, x]));
    const pts = [];
    let dots = "";
    present.forEach((t, idx) => {
      if (!map[t]) return;
      const x = xOf(idx);
      const value = Number(map[t].yield), y = yOf(value);
      const below = value < peers[t] || (value === peers[t] && color === cnColor);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="${color}"><title>${t}: ${Number(map[t].yield).toFixed(3)}%</title></circle>
               <text x="${x.toFixed(1)}" y="${(y + (below ? 15 : -9)).toFixed(1)}" text-anchor="middle" fill="${color}" font-size="${cw < 300 ? 10 : 12}" font-weight="600">${Number(map[t].yield).toFixed(2)}</text>`;
    });
    return pts.length ? `<polyline fill="none" stroke="${color}" stroke-width="2" points="${pts.join(" ")}" />${dots}` : "";
  };

  const xLabels = present
    .map((t, i) => `<text x="${xOf(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="12">${t}</text>`)
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="中美主权国债收益率曲线">
      <g transform="translate(${W < 420 ? 4 : pad.left}, 14)">
        <rect width="10" height="3" y="-4" fill="${usColor}" />
        <text x="14" y="0" fill="${textColor}" font-size="12">美国国债${us.length ? "" : " (暂缺)"}</text>
        <rect x="110" width="10" height="3" y="-4" fill="${cnColor}" />
        <text x="124" y="0" fill="${textColor}" font-size="12">中国国债${cn.length ? "" : " (暂缺)"}</text>
      </g>
      ${yGrid}
      ${drawCurve(us, usColor, cn)}
      ${drawCurve(cn, cnColor, us)}
      ${xLabels}
    </svg>`;
}

function drawYieldHistoryChart(container, records, rangeKey = "3M", spreadMode = false) {
  const nDays = { "1M": 22, "3M": 66, "6M": 132, "1Y": 260 }[rangeKey] || 66;
  const rows = (records || []).slice(-nDays).filter((r) => isValidNum(r.us_10y_yield) || isValidNum(r.cn_10y_yield));
  if (rows.length < 2) {
    container.innerHTML = `<div class="chart-empty">暂无足够国债历史序列</div>`;
    return;
  }

  const W = Math.max(270, container.clientWidth || 580);
  const H = 235;
  const pad = { top: 32, right: 26, bottom: 30, left: 54 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;
  const xPos = rows.map((_, i) => pad.left + (i / (rows.length - 1)) * cw);
  const dates = rows.map((r) => r.date);
  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";
  const usColor = getCssVar("--s-1") || "#2264D9";
  const cnColor = getCssVar("--s-2") || "#00857F";
  const accentColor = getCssVar("--s-1") || "#CFAF70";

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
                   <text x="${pad.left - 8}" y="${(yOf(v) + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="12">${v.toFixed(0)}bp</text>`)
      .join("");
    const path = observationSvg(spreads.map((v, i) => v == null ? null : [xPos[i], yOf(v)]), dates, accentColor);
    const xLbls = dateLabels(dates, cw)
      .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="12">${text}</text>`)
      .join("");

    container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}">
      <text x="${pad.left}" y="12" fill="${accentColor}" font-size="12" font-weight="600">US10Y − CN10Y 利差 (bp)</text>
      ${yGrid}${path}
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
                 <text x="${pad.left - 8}" y="${(yOf(v) + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="12">${v.toFixed(2)}%</text>`)
    .join("");
  const usPath = observationSvg(usVals.map((v, i) => v == null ? null : [xPos[i], yOf(v)]), dates, usColor);
  const cnPath = observationSvg(cnVals.map((v, i) => v == null ? null : [xPos[i], yOf(v)]), dates, cnColor);
  const xLbls = dateLabels(dates, cw)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="12">${text}</text>`)
    .join("");

  container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}">
    <g transform="translate(${W < 420 ? 4 : pad.left}, 14)">
      <rect width="10" height="3" y="-4" fill="${usColor}" /><text x="14" y="0" fill="${textColor}" font-size="12">美债 10Y</text>
      <rect x="82" width="10" height="3" y="-4" fill="${cnColor}" /><text x="96" y="0" fill="${textColor}" font-size="12">中债 10Y</text>
      <text x="${W < 420 ? W - 8 : cw}" y="0" text-anchor="end" fill="${textColor}" font-size="12">同 Y 轴 (%)</text>
    </g>
    ${yGrid}
    ${usPath}
    ${cnPath}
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

function drawEtfFlowChart(container, records, rangeKey = "3M") {
  const nDays = { "1M": 22, "3M": 66, "6M": 132, "1Y": 260 }[rangeKey] || 66;
  const rows = (records || []).slice(-nDays);
  const valid = rows.filter((r) => isValidNum(r.cn_etf_net_flow_yi));
  if (!valid.length) {
    container.innerHTML = `<div class="chart-empty">所选区间暂无交易所官方份额净申赎数据（缺失日不补 0）。<br/><span class="muted">可切换更长区间，或查看数据源中的缺失原因。</span></div>`;
    return;
  }

  const W = Math.max(270, container.clientWidth || 880);
  const H = 240;
  const pad = { top: W < 420 ? 52 : 32, right: 58, bottom: 30, left: 56 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  let cum = 0;
  const cums = rows.map((r) => (isValidNum(r.cn_etf_net_flow_yi) ? Number((cum += Number(r.cn_etf_net_flow_yi)).toFixed(2)) : null));
  const maxBar = Math.max(10, ...valid.map((r) => Math.abs(Number(r.cn_etf_net_flow_yi)))) * 1.15;
  const validC = cums.filter(isValidNum);
  const cInfo = computeNiceTicks(Math.min(0, ...validC), Math.max(0, ...validC), 5);

  const stepX = cw / rows.length;
  const xPos = rows.map((_, i) => pad.left + i * stepX + stepX / 2);
  const barW = Math.min(20, Math.max(.65, stepX * .68));
  const zeroY = pad.top + ch / 2;
  const yBar = (v) => zeroY - (v / maxBar) * (ch / 2);
  const yCum = (v) => pad.top + ch - ((v - cInfo.min) / Math.max(1, cInfo.max - cInfo.min)) * ch;

  const upColor = getCssVar("--up") || "#E05A6A";
  const downColor = getCssVar("--down") || "#24B38A";
  const accentColor = getCssVar("--s-1") || "#CFAF70";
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
  const xLbls = dateLabels(rows.map((r) => r.date), cw)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${textColor}" font-size="12">${text}</text>`)
    .join("");

  container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}">
    <g transform="translate(${W < 420 ? 4 : pad.left}, 14)">
      <rect width="10" height="8" y="-7" fill="${upColor}" rx="1" /><text x="14" y="0" fill="${textColor}" font-size="12">单日净流入(亿)</text>
      <rect x="115" width="10" height="8" y="-7" fill="${downColor}" rx="1" /><text x="129" y="0" fill="${textColor}" font-size="12">单日净流出(亿)</text>
      <g transform="translate(${W < 420 ? "0 19" : "232 0"})"><rect width="12" height="3" y="-4" fill="${accentColor}" /><text x="16" y="0" fill="${textColor}" font-size="12">有效日累计(右轴)</text></g>
    </g>
    <line x1="${pad.left}" y1="${pad.top}" x2="${W - pad.right}" y2="${pad.top}" stroke="${gridColor}" />
    <line x1="${pad.left}" y1="${zeroY}" x2="${W - pad.right}" y2="${zeroY}" stroke="${gridColor}" stroke-width="1.3" />
    <line x1="${pad.left}" y1="${pad.top + ch}" x2="${W - pad.right}" y2="${pad.top + ch}" stroke="${gridColor}" />
    <text x="${pad.left - 8}" y="${pad.top + 4}" text-anchor="end" fill="${textColor}" font-size="12">+${maxBar.toFixed(0)}亿</text>
    <text x="${pad.left - 8}" y="${zeroY + 4}" text-anchor="end" fill="${textColor}" font-size="12">0</text>
    <text x="${pad.left - 8}" y="${pad.top + ch + 4}" text-anchor="end" fill="${textColor}" font-size="12">-${maxBar.toFixed(0)}亿</text>
    <text x="${W - pad.right + 8}" y="${pad.top + 4}" text-anchor="start" fill="${accentColor}" font-size="12">${cInfo.max.toFixed(0)}亿</text>
    <text x="${W - pad.right + 8}" y="${pad.top + ch + 4}" text-anchor="start" fill="${accentColor}" font-size="12">${cInfo.min.toFixed(0)}亿</text>
    ${bars}
    ${cumPath ? `<path d="${cumPath}" fill="none" stroke="${accentColor}" stroke-width="2" />` : ""}
    <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />${xLbls}</svg>`;

  attachSimpleHover(container, xPos, (i) => `<div class="tt-date">${rows[i].date}</div><div class="tt-row"><span>单日净申赎</span><span>${rows[i].cn_etf_net_flow_yi != null ? fmtSigned(rows[i].cn_etf_net_flow_yi, 2, " 亿") : "数据暂缺"}</span></div><div class="tt-row"><span style="color:${accentColor}">区间累计</span><span>${cums[i] != null ? fmtSigned(cums[i], 2, " 亿") : "—"}</span></div>`);
}

function drawTemperatureHistoryChart(container, tempObj) {
  const rows = tempObj?.history || [];
  if (rows.length < 2) {
    container.innerHTML = `<div class="chart-empty">暂无足够历史温度序列</div>`;
    return;
  }

  const W = Math.max(270, container.clientWidth || 860);
  const H = 230;
  const pad = { top: W < 420 ? 52 : 32, right: 66, bottom: 28, left: 38 };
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
  const tempColor = getCssVar("--s-1") || "#CFAF70";
  const pxColor = getCssVar("--s-2") || "#5D9CEC";
  const uid = `tg-${Math.random().toString(36).slice(2, 7)}`;

  const tempTicks = [0, 20, 40, 65, 80, 100];
  const leftGrid = tempTicks
    .map((tv) => {
      const y = yTemp(tv);
      const dash = tv === 20 || tv === 80 ? 'stroke-dasharray="4,3"' : "";
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" ${dash} />
              <text x="${pad.left - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="12">${tv}</text>`;
    })
    .join("");

  const dec = closes[closes.length - 1] < 20 ? 3 : closes[closes.length - 1] < 1000 ? 2 : 0;
  const rightLabels = pxInfo.ticks
    .map((pv) => {
      const y = yPx(pv);
      if (y < pad.top - 2 || y > pad.top + ch + 2) return "";
      return `<text x="${W - pad.right + 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="start" fill="${pxColor}" font-size="12">${pv.toFixed(dec)}</text>`;
    })
    .join("");

  const tempPath = buildGapPath(scores.map((v, i) => [xPos[i], yTemp(v)]));
  const areaPath = `${tempPath} L ${xPos[xPos.length - 1].toFixed(1)} ${(pad.top + ch).toFixed(1)} L ${xPos[0].toFixed(1)} ${(pad.top + ch).toFixed(1)} Z`;
  const pxPath = buildGapPath(closes.map((v, i) => [xPos[i], yPx(v)]));

  const xLbls = dateLabels(dates, cw)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${textColor}" font-size="12">${escHtml(text)}</text>`)
    .join("");

  container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="近1年5因子市场温度与标的走势对照">
    <defs>
      <linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${tempColor}" stop-opacity="0.22" />
        <stop offset="100%" stop-color="${tempColor}" stop-opacity="0.01" />
      </linearGradient>
    </defs>
    <g transform="translate(${W < 420 ? 4 : pad.left}, 14)">
      <rect width="12" height="3" y="-4" fill="${tempColor}" /><text x="16" y="0" fill="${textColor}" font-size="12">5因子温度分 (左轴 0–100)</text>
      <g transform="translate(${W < 420 ? "0 19" : "174 0"})"><rect width="12" height="3" y="-4" fill="${pxColor}" /><text x="16" y="0" fill="${textColor}" font-size="12">${escHtml(tempObj.id)} 收盘价 (右轴)</text></g>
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

function drawEquityBondChart(container, ratioObj, rangeKey = "1Y", mode = "norm") {
  const full = ratioObj?.series_1y || [];
  const nDays = { "1M": 22, "3M": 66, "6M": 132, "1Y": 252 }[rangeKey] || 252;
  const rows = full.slice(-nDays);
  if (rows.length < 2) {
    container.innerHTML = `<div class="chart-empty">暂无足够股债历史对照序列</div>`;
    return;
  }

  const W = Math.max(270, container.clientWidth || 860);
  const H = 245;
  const pad = { top: W < 420 ? 52 : 32, right: 28, bottom: 28, left: 60 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const dates = rows.map((r) => r[0]);
  const xPos = rows.map((_, i) => pad.left + (i / (rows.length - 1)) * cw);
  const gridColor = getCssVar("--grid") || "rgba(132,142,156,0.14)";
  const textColor = getCssVar("--text-sec") || "#848E9C";
  const eqColor = getCssVar("--s-1") || "#2264D9";
  const bdColor = getCssVar("--s-2") || "#5D9CEC";
  const ratioColor = getCssVar("--s-1") || "#CFAF70";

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
                <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="12">${v.toFixed(dec)}</text>`;
      })
      .join("");
    const path = buildGapPath(vals.map((v, i) => [xPos[i], yOf(v)]));
    const xLbls = dateLabels(dates, cw)
      .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${textColor}" font-size="12">${escHtml(text)}</text>`)
      .join("");

    container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="股债相对比值走势">
      <g transform="translate(${W < 420 ? 4 : pad.left}, 14)">
        <rect width="12" height="3" y="-4" fill="${ratioColor}" />
        <text x="16" y="0" fill="${textColor}" font-size="12">价格比值 ${escHtml(ratioObj.formula)}<tspan${W < 420 ? ' x="16" dy="19"' : ""}>（当前 3 年分位 ${fmtNum(ratioObj.percentile_3y, 1, "%")}）</tspan></text>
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
              <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="12">${v.toFixed(1)}</text>`;
    })
    .join("");

  const y100 = yOf(100);
  const baseLine = y100 >= pad.top && y100 <= pad.top + ch
    ? `<line x1="${pad.left}" y1="${y100.toFixed(1)}" x2="${W - pad.right}" y2="${y100.toFixed(1)}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0.45" />`
    : "";

  const eqPath = buildGapPath(eqNorm.map((v, i) => [xPos[i], yOf(v)]));
  const bdPath = buildGapPath(bdNorm.map((v, i) => [xPos[i], yOf(v)]));
  const xLbls = dateLabels(dates, cw)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${textColor}" font-size="12">${escHtml(text)}</text>`)
    .join("");

  container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="股债归一化收益对照">
    <g transform="translate(${W < 420 ? 4 : pad.left}, 14)">
      <rect width="12" height="3" y="-4" fill="${eqColor}" /><text x="16" y="0" fill="${textColor}" font-size="12">权益 ${escHtml(ratioObj.eq_id)}</text>
      <rect x="115" width="12" height="3" y="-4" fill="${bdColor}" /><text x="131" y="0" fill="${textColor}" font-size="12">国债 ${escHtml(ratioObj.bd_id)}</text>
      <text x="${W < 420 ? 16 : cw}" y="${W < 420 ? 19 : 0}" text-anchor="${W < 420 ? "start" : "end"}" fill="${textColor}" font-size="12">视口首日=100</text>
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

export const renderYieldCurveChart = responsiveChart(drawYieldCurveChart);
export const renderYieldHistoryChart = responsiveChart(drawYieldHistoryChart);
export const renderEtfFlowChart = responsiveChart(drawEtfFlowChart);
export const renderTemperatureHistoryChart = responsiveChart(drawTemperatureHistoryChart);
export const renderEquityBondChart = responsiveChart(drawEquityBondChart);
