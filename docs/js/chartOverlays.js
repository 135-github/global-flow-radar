/**
 * Global Flow Radar V16.0 — 4-Dimensional K-Line Real-World Overlay Engine
 * Pure deterministic, zero-DOM computation for:
 *  1. VRVP (Visible Range Volume Profile): Price-bucketed volume histogram, POC & 70% Value Area
 *  2. Local FIFO Cost & Trade Markers: User's browser-local buy/reinvest/sell points + weighted open cost line
 *  3. V12.0 Price Ladder Levels: 3-tier support & overheat reference lines projected directly on K-line
 *  4. Verifiable Historical Macro Milestones (2015-2026 FOMC / PBOC / macro regime inflections)
 */

import { escHtml, fmtNum, fmtSigned, isValidNum } from "./format.js";

/**
 * Verifiable historical macro policy & market regime milestones (2015-2026).
 */
export const MACRO_MILESTONES = [
  { date: "2015-12-16", tag: "FOMC", title: "美联储 9 年来首次加息 (+25bp)", region: "US" },
  { date: "2018-03-22", tag: "TRADE", title: "中美贸易摩擦升级", region: "GLOBAL" },
  { date: "2019-07-31", tag: "FOMC", title: "美联储预防式降息 (-25bp)", region: "US" },
  { date: "2020-03-15", tag: "QE", title: "美联储紧急降至零利率并启动 QE", region: "US" },
  { date: "2021-11-03", tag: "FOMC", title: "美联储宣布 Taper 缩减购债", region: "US" },
  { date: "2022-03-16", tag: "FOMC", title: "美联储开启本轮激进加息周期", region: "US" },
  { date: "2022-11-02", tag: "FOMC", title: "美联储连续第 4 次加息 75bp", region: "US" },
  { date: "2023-07-26", tag: "FOMC", title: "美联储加息至 5.25%-5.50% 峰值", region: "US" },
  { date: "2023-08-15", tag: "PBOC", title: "中国央行下调 MLF 利率 15bp", region: "CN" },
  { date: "2024-02-20", tag: "PBOC", title: "5 年期 LPR 单次下调 25bp", region: "CN" },
  { date: "2024-09-18", tag: "FOMC", title: "美联储重启降息周期 (-50bp)", region: "US" },
  { date: "2024-09-24", tag: "PBOC", title: "中国央行/金融部门一揽子降准降息政策", region: "CN" },
  { date: "2024-11-07", tag: "FOMC", title: "美联储降息 25bp", region: "US" },
  { date: "2024-12-18", tag: "FOMC", title: "美联储降息 25bp 并上调点阵图预期", region: "US" },
  { date: "2025-05-07", tag: "PBOC", title: "中国央行降准降息组合落地", region: "CN" },
  { date: "2025-09-17", tag: "FOMC", title: "美联储恢复降息窗口", region: "US" },
  { date: "2026-06-17", tag: "FOMC", title: "美联储年中利率决议窗口", region: "US" },
];

/**
 * Compute Visible Range Volume Profile (VRVP) across the visible OHLCV slice.
 * Distributes each bar's volume across price buckets spanning [low, high].
 */
export function computeVrvpProfile(slice, binCount = 24) {
  if (!Array.isArray(slice) || slice.length < 3) return null;
  let lo = Infinity;
  let hi = -Infinity;
  let totalVol = 0;

  for (const b of slice) {
    const bl = Number(b[3]);
    const bh = Number(b[2]);
    const bv = Math.max(0, Number(b[5]) || 0);
    if (Number.isFinite(bl) && bl < lo) lo = bl;
    if (Number.isFinite(bh) && bh > hi) hi = bh;
    totalVol += bv;
  }

  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo || totalVol <= 0) {
    return null;
  }

  const nBins = Math.max(8, Math.min(48, Math.round(binCount)));
  const step = (hi - lo) / nBins;
  const bins = Array.from({ length: nBins }, (_, idx) => ({
    idx,
    low: lo + idx * step,
    high: lo + (idx + 1) * step,
    mid: lo + (idx + 0.5) * step,
    upVol: 0,
    downVol: 0,
    totalVol: 0,
  }));

  for (const b of slice) {
    const o = Number(b[1]);
    const h = Number(b[2]);
    const l = Number(b[3]);
    const c = Number(b[4]);
    const v = Math.max(0, Number(b[5]) || 0);
    if (v <= 0 || !Number.isFinite(l) || !Number.isFinite(h)) continue;
    const isUp = c >= o;
    const b0 = Math.max(0, Math.min(nBins - 1, Math.floor((l - lo) / step)));
    const b1 = Math.max(b0, Math.min(nBins - 1, Math.floor((h - lo) / step)));
    const span = b1 - b0 + 1;
    const share = v / span;
    for (let k = b0; k <= b1; k++) {
      if (isUp) bins[k].upVol += share;
      else bins[k].downVol += share;
      bins[k].totalVol += share;
    }
  }

  let pocIdx = 0;
  for (let i = 1; i < nBins; i++) {
    if (bins[i].totalVol > bins[pocIdx].totalVol) pocIdx = i;
  }
  const maxBinVol = bins[pocIdx].totalVol;
  if (maxBinVol <= 0) return null;

  // Value Area (70% of total visible volume expanding outward from POC)
  const targetVaVol = totalVol * 0.7;
  let vaVol = bins[pocIdx].totalVol;
  let vaLoIdx = pocIdx;
  let vaHiIdx = pocIdx;
  while (vaVol < targetVaVol && (vaLoIdx > 0 || vaHiIdx < nBins - 1)) {
    const lowerCand = vaLoIdx > 0 ? bins[vaLoIdx - 1].totalVol : -1;
    const upperCand = vaHiIdx < nBins - 1 ? bins[vaHiIdx + 1].totalVol : -1;
    if (upperCand >= lowerCand && vaHiIdx < nBins - 1) {
      vaHiIdx += 1;
      vaVol += bins[vaHiIdx].totalVol;
    } else if (vaLoIdx > 0) {
      vaLoIdx -= 1;
      vaVol += bins[vaLoIdx].totalVol;
    } else {
      break;
    }
  }

  return {
    bins,
    lo,
    hi,
    totalVol,
    maxBinVol,
    pocIdx,
    pocPrice: bins[pocIdx].mid,
    vaLow: bins[vaLoIdx].low,
    vaHigh: bins[vaHiIdx].high,
  };
}

/**
 * Extract browser-local FIFO transactions & weighted average open cost for a specific symbolId.
 */
export function extractSymbolPositionOverlay(symbolId, transactions = [], latestPrice = null) {
  const sym = String(symbolId || "").trim().toUpperCase();
  if (!sym || !Array.isArray(transactions) || !transactions.length) return null;

  const matched = transactions
    .filter((tx) => {
      const k1 = String(tx?.symbol || "").trim().toUpperCase();
      const k2 = String(tx?.assetKey || "").trim().toUpperCase();
      return (k1 === sym || k2 === sym) && ["buy", "reinvest", "sell"].includes(tx?.type);
    })
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

  if (!matched.length) return null;

  const queue = [];
  const markers = [];

  for (const tx of matched) {
    const shares = Math.max(0, Number(tx.shares) || 0);
    const price = Math.max(0, Number(tx.unitPrice) || 0);
    const fee = Math.max(0, Number(tx.fee) || 0);
    if (shares <= 0 || price <= 0) continue;

    markers.push({
      date: String(tx.date || "").slice(0, 10),
      type: tx.type,
      shares,
      price,
      note: tx.note || "",
    });

    if (tx.type === "buy" || tx.type === "reinvest") {
      const unitCost = tx.type === "reinvest" ? 0 : (shares * price + fee) / shares;
      queue.push({ remShares: shares, unitCost });
    } else if (tx.type === "sell") {
      let rem = shares;
      while (rem > 1e-9 && queue.length) {
        const head = queue[0];
        const take = Math.min(head.remShares, rem);
        head.remShares -= take;
        rem -= take;
        if (head.remShares <= 1e-9) queue.shift();
      }
    }
  }

  let openShares = 0;
  let openCost = 0;
  for (const q of queue) {
    openShares += q.remShares;
    openCost += q.remShares * q.unitCost;
  }

  const avgCost = openShares > 1e-6 ? openCost / openShares : null;
  const px = Number(latestPrice);
  const unrealizedPct = avgCost && Number.isFinite(px) && px > 0 ? ((px - avgCost) / avgCost) * 100 : null;

  return {
    symbol: sym,
    openShares: Math.round(openShares * 100) / 100,
    avgCost: avgCost != null ? Math.round(avgCost * 10000) / 10000 : null,
    unrealizedPct: unrealizedPct != null ? Math.round(unrealizedPct * 100) / 100 : null,
    markers,
  };
}

/**
 * Filter verifiable historical macro milestones falling within [startDate, endDate].
 */
export function filterMacroMilestones(startDate, endDate) {
  const s = String(startDate || "").slice(0, 10);
  const e = String(endDate || "").slice(0, 10);
  if (!s || !e) return [];
  return MACRO_MILESTONES.filter((m) => m.date >= s && m.date <= e);
}

/**
 * Build pure SVG overlay markup for the 4-Dimensional K-Line overlays
 * (VRVP POC line, Personal FIFO cost & B/S markers, V12 Price Ladder levels, Macro Milestones).
 */
export function render4DOverlaysSvg({
  vrvp = null,
  showVrvp = false,
  positionOverlay = null,
  showPosition = false,
  ladderLevels = null,
  showLadder = false,
  milestones = [],
  showMilestones = false,
  dates = [],
  xPositions = [],
  yOf,
  pad,
  W,
  cw,
  ch,
  dec = 2,
  upColor = "#F6465D",
  downColor = "#0ECB81",
  accentColor = "#F0B90B",
  panelBg = "#161A1E",
  textPrimary = "#EAECEF",
}) {
  const parts = [];
  const xEnd = W - pad.right;

  // 1. VRVP POC & Value Area reference lines (bars themselves are rendered on Canvas2D or SVG fallback)
  if (showVrvp && vrvp) {
    const yPoc = yOf(vrvp.pocPrice);
    if (yPoc >= pad.top && yPoc <= pad.top + ch) {
      parts.push(
        `<line x1="${pad.left}" y1="${yPoc.toFixed(1)}" x2="${xEnd}" y2="${yPoc.toFixed(1)}" stroke="${accentColor}" stroke-width="1.2" stroke-dasharray="5,3" opacity="0.85" />`,
        `<rect x="${pad.left + 4}" y="${(yPoc - 9).toFixed(1)}" width="114" height="15" rx="3" fill="${panelBg}" opacity="0.88" />`,
        `<text x="${pad.left + 8}" y="${(yPoc + 2).toFixed(1)}" fill="${accentColor}" font-size="9.5" font-weight="700">筹码峰值 POC ${fmtNum(vrvp.pocPrice, dec)}</text>`
      );
    }
  }

  // 2. V12.0 Price Ladder Levels (T1 / T2 / T3 / Overheat)
  if (showLadder && ladderLevels) {
    const items = [
      { key: "overheat", label: "过热警戒", color: "#F6465D", data: ladderLevels.overheat },
      { key: "tier1", label: "一档支撑", color: "#38BDF8", data: ladderLevels.tier1 },
      { key: "tier2", label: "二档支撑", color: "#22C55E", data: ladderLevels.tier2 },
      { key: "tier3", label: "三档深跌", color: "#0ECB81", data: ladderLevels.tier3 },
    ];
    for (const lv of items) {
      const px = Number(lv.data?.price);
      if (!Number.isFinite(px)) continue;
      const y = yOf(px);
      if (y < pad.top + 4 || y > pad.top + ch - 4) continue;
      parts.push(
        `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${xEnd}" y2="${y.toFixed(1)}" stroke="${lv.color}" stroke-width="1" stroke-dasharray="4,4" opacity="0.72" />`,
        `<text x="${(xEnd - 4).toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="end" fill="${lv.color}" font-size="9.2" font-weight="600">${escHtml(lv.label)} ${fmtNum(px, dec)}</text>`
      );
    }
  }

  // 3. Personal Local FIFO Weighted Cost Line & Buy/Sell Markers
  if (showPosition && positionOverlay) {
    if (isValidNum(positionOverlay.avgCost)) {
      const yC = yOf(positionOverlay.avgCost);
      if (yC >= pad.top && yC <= pad.top + ch) {
        const pnlTxt = positionOverlay.unrealizedPct != null ? ` (${fmtSigned(positionOverlay.unrealizedPct, 1, "%")})` : "";
        parts.push(
          `<line x1="${pad.left}" y1="${yC.toFixed(1)}" x2="${xEnd}" y2="${yC.toFixed(1)}" stroke="#38BDF8" stroke-width="1.4" stroke-dasharray="6,3" />`,
          `<rect x="${pad.left + 4}" y="${(yC - 9).toFixed(1)}" width="152" height="16" rx="3" fill="#0B1929" stroke="#38BDF8" stroke-width="0.9" />`,
          `<text x="${pad.left + 8}" y="${(yC + 2.5).toFixed(1)}" fill="#38BDF8" font-size="9.5" font-weight="700">FIFO成本 ${fmtNum(positionOverlay.avgCost, dec)}${escHtml(pnlTxt)}</text>`
        );
      }
    }

    if (dates.length && positionOverlay.markers?.length) {
      const d0 = dates[0].slice(0, 10);
      const d1 = dates[dates.length - 1].slice(0, 10);
      for (const mk of positionOverlay.markers) {
        if (mk.date < d0 || mk.date > d1) continue;
        let idx = dates.findIndex((d) => d.slice(0, 10) >= mk.date);
        if (idx < 0) continue;
        const x = xPositions[idx];
        const y = yOf(mk.price);
        if (y < pad.top || y > pad.top + ch) continue;
        const isBuy = mk.type !== "sell";
        const col = isBuy ? upColor : downColor;
        const lbl = isBuy ? "B" : "S";
        const tri = isBuy
          ? `${x.toFixed(1)},${(y + 3).toFixed(1)} ${(x - 5).toFixed(1)},${(y + 12).toFixed(1)} ${(x + 5).toFixed(1)},${(y + 12).toFixed(1)}`
          : `${x.toFixed(1)},${(y - 3).toFixed(1)} ${(x - 5).toFixed(1)},${(y - 12).toFixed(1)} ${(x + 5).toFixed(1)},${(y - 12).toFixed(1)}`;
        parts.push(
          `<g class="v16-pos-marker"><title>${escHtml(mk.date)} ${isBuy ? "买入/再投" : "卖出"} ${mk.shares}份 @ ${fmtNum(mk.price, dec)}</title>` +
            `<polygon points="${tri}" fill="${col}" stroke="${panelBg}" stroke-width="1" />` +
            `<text x="${x.toFixed(1)}" y="${(isBuy ? y + 21 : y - 15).toFixed(1)}" text-anchor="middle" fill="${col}" font-size="8.8" font-weight="700">${lbl}</text></g>`
        );
      }
    }
  }

  // 4. Historical Macro Milestones on bottom plot edge
  if (showMilestones && milestones.length && dates.length) {
    const yBase = pad.top + ch - 8;
    for (const ms of milestones) {
      const idx = dates.findIndex((d) => d.slice(0, 10) >= ms.date);
      if (idx < 0) continue;
      const x = xPositions[idx];
      const col = ms.region === "CN" ? "#F0B90B" : "#A78BFA";
      parts.push(
        `<g class="v16-milestone-pin"><title>${escHtml(ms.date)} [${escHtml(ms.tag)}] ${escHtml(ms.title)}</title>` +
          `<line x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${(pad.top + ch).toFixed(1)}" stroke="${col}" stroke-width="0.8" stroke-dasharray="2,3" opacity="0.35" />` +
          `<polygon points="${x.toFixed(1)},${(yBase - 5).toFixed(1)} ${(x + 4.5).toFixed(1)},${yBase.toFixed(1)} ${x.toFixed(1)},${(yBase + 5).toFixed(1)} ${(x - 4.5).toFixed(1)},${yBase.toFixed(1)}" fill="${col}" stroke="${panelBg}" stroke-width="1" />` +
          `<text x="${x.toFixed(1)}" y="${(yBase - 7).toFixed(1)}" text-anchor="middle" fill="${col}" font-size="8.5" font-weight="700">${escHtml(ms.tag)}</text></g>`
      );
    }
  }

  return parts.join("");
}
