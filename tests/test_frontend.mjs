/**
 * Zero-dependency frontend & Cloudflare Worker unit tests (run via: node --test tests/test_frontend.mjs)
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { escHtml } from "../docs/js/format.js";
import {
  InteractiveTimeSeriesChart,
  computeNiceTicks,
  renderEquityBondChart,
  renderEtfFlowChart,
  renderSparklineSvg,
  renderTemperatureHistoryChart,
  renderYieldCurveChart,
  renderYieldHistoryChart,
  selectNaturalDateLabels,
} from "../docs/js/charts.js";
import * as chartUtils from "../docs/js/chartUtils.js";
import * as simpleCharts from "../docs/js/simpleCharts.js";
import { initCalculator } from "../docs/js/components.js";
import { initCalculator as initCalcDirect } from "../docs/js/calculator.js";
import { rowsToCsv } from "../docs/js/exporter.js";
import { renderDrawingsSvg, resolveAnchorX } from "../docs/js/drawings.js";
import { alignCompareSeries, computeCompareStats, computeCorrelationMatrix, runPortfolioBacktest } from "../docs/js/quant.js";
import { BASE_MACRO_EVENTS, filterMacroEvents } from "../docs/js/macroCalendar.js";
import { computePortfolioSnapshot } from "../docs/js/portfolio.js";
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
  calcVegas,
  calcVWAP,
  computePeriodReturns,
  resampleTo4H,
} from "../docs/js/indicators.js";
import { getMarketSessions, getTradingStatus } from "../docs/js/marketClock.js";
import { parseTencentQuoteString } from "../docs/js/providers/realtime.js";
import { getYahooSymbolForItem } from "../docs/js/providers/worker.js";
import workerHandler from "../worker/index.js";

test("escHtml neutralizes script tags and quotes", () => {
  const out = escHtml(`<img src=x onerror="alert('xss')">`);
  assert.ok(!out.includes("<") && !out.includes(">") && !out.includes('"'));
});

test("technical indicators produce valid Vegas/BOLL/SAR/MACD/RSI/KDJ/VWAP", () => {
  const bars = Array.from({ length: 700 }, (_, i) => {
    const c = 100 + Math.sin(i / 15) * 10 + i * 0.05;
    return [`2024-01-${String((i % 28) + 1).padStart(2, "0")}`, c - 0.5, c + 1.5, c - 1.5, c, 10000 + i * 10];
  });
  const closes = bars.map((b) => b[4]);
  assert.ok(calcSMA(closes, 7)[699] > 100);
  assert.ok(calcEMA(closes, 12)[699] > 100);

  const v = calcVegas(closes);
  assert.ok(v.ema12[699] && v.ema144[699] && v.ema169[699] && v.ema576[699] && v.ema676[699]);

  const b = calcBOLL(closes, 20, 2);
  assert.ok(b.upper[699] > b.mid[699] && b.mid[699] > b.lower[699]);

  const sar = calcSAR(bars);
  assert.equal(typeof sar[699].bull, "boolean");

  const vwap = calcVWAP(bars, false);
  assert.ok(vwap[699] > 0);

  const m = calcMACD(closes);
  assert.ok(Number.isFinite(m.dif[699]) && Number.isFinite(m.dea[699]) && Number.isFinite(m.hist[699]));

  const r = calcRSI(closes, 14);
  assert.ok(r[699] >= 0 && r[699] <= 100);

  const k = calcKDJ(bars);
  assert.ok(Number.isFinite(k.K[699]) && Number.isFinite(k.D[699]) && Number.isFinite(k.J[699]));

  const atr = calcATR(bars, 14);
  assert.ok(atr[699] > 0);

  const st = calcSupertrend(bars, 10, 3);
  assert.ok(st[699] && typeof st[699].bull === "boolean" && st[699].val > 0);

  const avl = calcAVL(bars, false);
  assert.ok(avl[699] > 0);

  const obv = calcOBV(bars, 10);
  assert.ok(Number.isFinite(obv.obv[699]) && Number.isFinite(obv.ma[699]));

  assert.equal(DEFAULT_IND_PARAMS.ma.length, 3);
  assert.equal(computePeriodReturns(bars).length, 6);
});

test("resampleTo4H stays strictly within each trading day (never merges overnight)", () => {
  const usHours = ["09:30", "10:30", "11:30", "12:30", "13:30", "14:30", "15:30"];
  const twoDays = [
    ...usHours.map((t, i) => [`2026-12-14 ${t}`, 100 + i, 102 + i, 99 + i, 101 + i, 1000]),
    ...usHours.map((t, i) => [`2026-12-15 ${t}`, 200 + i, 202 + i, 199 + i, 201 + i, 1000]),
  ];
  const out = resampleTo4H(twoDays);
  // 7 bars/day -> [4, 3] per day -> 4 bars total; never stitches 12-14 into 12-15
  assert.equal(out.length, 4);
  assert.equal(out[0][0], "2026-12-14 12:30");
  assert.equal(out[1][0], "2026-12-14 15:30");
  assert.equal(out[2][0], "2026-12-15 12:30");
  assert.equal(out[2][1], 200);
  assert.equal(out[3][0], "2026-12-15 15:30");
});

test("marketClock respects holidays, US half-days and 24h global market", () => {
  // CN National Day 2026-10-01 10:00 BJT
  const cnHol = new Date("2026-10-01T02:00:00Z");
  const cnSess = getMarketSessions(cnHol).find((s) => s.market === "CN");
  assert.equal(cnSess.isTrading, false);
  assert.match(cnSess.label, /国庆/);

  // US Christmas 2026-12-25 11:00 ET (16:00 UTC)
  const xmas = new Date("2026-12-25T16:00:00Z");
  const usXmas = getMarketSessions(xmas).find((s) => s.market === "US");
  assert.equal(usXmas.isTrading, false);
  assert.equal(getTradingStatus(xmas).crossAsset, false);

  // US Black Friday half-day 2026-11-27 14:00 ET (19:00 UTC) -> after-hours, not regular trading
  const bf = new Date("2026-11-27T19:00:00Z");
  const usBf = getMarketSessions(bf).find((s) => s.market === "US");
  assert.equal(usBf.isTrading, false);

  // Tuesday 18:00 BJT (10:00 UTC): CN/HK/US equities closed, GLOBAL 24h FX/Gold open!
  const tueEve = new Date("2026-12-15T10:00:00Z");
  const st = getTradingStatus(tueEve);
  assert.equal(st.equity, false);
  assert.equal(st.crossAsset, true);
  assert.equal(st.any, true);

  // Saturday 15:00 BJT (07:00 UTC): everything closed
  const sat = new Date("2026-12-12T07:00:00Z");
  assert.equal(getTradingStatus(sat).any, false);
});

test("realtime parser & chart helpers & Yahoo symbol mapping", () => {
  const q = parseTencentQuoteString(
    "sh510300",
    "1~沪深300~510300~4.067~4.093~4.08~0~0~0~0~0~0~0~0~0~0~0~0~0~0~0~0~0~0~0~0~0~0~0~0~20261211161456~-0.026~-0.64~4.09~4.05~0~100~50"
  );
  assert.equal(q.price, 4.067);
  assert.equal(q.quoteTime, "2026-12-11 16:14:56");

  assert.equal(getYahooSymbolForItem({ code: "510300", exchange: "SSE" }), "510300.SS");
  assert.equal(getYahooSymbolForItem({ code: "159919", exchange: "SZSE" }), "159919.SZ");
  assert.equal(getYahooSymbolForItem({ symbol: "DX-Y.NYB" }), "DX-Y.NYB");

  const ticks = computeNiceTicks(101.2, 108.7, 5);
  assert.ok(ticks.ticks.length >= 5 && ticks.min <= 101.2 && ticks.max >= 108.7);

  const labels = selectNaturalDateLabels(["2026-12-11 09:30", "2026-12-11 11:00", "2026-12-11 14:00", "2026-12-11 15:00"], 4);
  assert.deepEqual(labels.map((x) => x.text), ["09:30", "11:00", "14:00", "15:00"]);
});

test("Worker enforces strict Origin on /api/quotes while keeping /api/health open", async () => {
  const ctx = { waitUntil() {} };

  const healthNoOrigin = await workerHandler.fetch(new Request("https://radar.example.workers.dev/api/health"), {}, ctx);
  assert.equal(healthNoOrigin.status, 200);
  const hJson = await healthNoOrigin.json();
  assert.equal(hJson.version, "2.1.0");
  assert.ok(hJson.features.includes("em-a-share-volume"));

  const quotesNoOrigin = await workerHandler.fetch(new Request("https://radar.example.workers.dev/api/quotes?symbols=SPY"), {}, ctx);
  assert.equal(quotesNoOrigin.status, 403);

  const quotesEvilOrigin = await workerHandler.fetch(
    new Request("https://radar.example.workers.dev/api/quotes?symbols=SPY", { headers: { Origin: "https://evil.example.com" } }),
    {},
    ctx
  );
  assert.equal(quotesEvilOrigin.status, 403);

  const intradayNoOrigin = await workerHandler.fetch(
    new Request("https://radar.example.workers.dev/api/intraday?symbol=SPY&interval=1m"),
    {},
    ctx
  );
  assert.equal(intradayNoOrigin.status, 403);

  const optValid = await workerHandler.fetch(
    new Request("https://radar.example.workers.dev/api/quotes", { method: "OPTIONS", headers: { Origin: "https://135-github.github.io" } }),
    {},
    ctx
  );
  assert.equal(optValid.status, 204);
  assert.equal(optValid.headers.get("Access-Control-Allow-Origin"), "https://135-github.github.io");
});

test("Phase 3 modular splits re-export cleanly, rAF shell methods exist, and sw.js is present", () => {
  assert.equal(computeNiceTicks, chartUtils.computeNiceTicks);
  assert.equal(selectNaturalDateLabels, chartUtils.selectNaturalDateLabels);
  assert.equal(renderSparklineSvg, chartUtils.renderSparklineSvg);
  assert.equal(renderYieldCurveChart, simpleCharts.renderYieldCurveChart);
  assert.equal(renderYieldHistoryChart, simpleCharts.renderYieldHistoryChart);
  assert.equal(renderEtfFlowChart, simpleCharts.renderEtfFlowChart);
  assert.equal(renderTemperatureHistoryChart, simpleCharts.renderTemperatureHistoryChart);
  assert.equal(renderEquityBondChart, simpleCharts.renderEquityBondChart);
  assert.equal(initCalculator, initCalcDirect);

  assert.equal(typeof InteractiveTimeSeriesChart.prototype.scheduleRender, "function");
  assert.equal(typeof InteractiveTimeSeriesChart.prototype.ensureShell, "function");
  assert.equal(typeof InteractiveTimeSeriesChart.prototype.bindPersistentInteractions, "function");

  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const swText = fs.readFileSync(path.join(rootDir, "docs", "sw.js"), "utf8");
  assert.match(swText, /gfr-shell-/);
  assert.match(swText, /gfr-data-/);
  assert.match(swText, /cleanKey/);
});

test("Phase 4 H4: rowsToCsv emits UTF-8 BOM, escapes quotes/commas, neutralizes formulas, preserves signed numbers", () => {
  const csv = rowsToCsv(
    ["name", "val", "formula"],
    [['ETF "A", core', -12.34, "=SUM(A1:A2)"], ["plain", "+5.2%", "@evil"]]
  );
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"ETF ""A"", core",-12.34,\'=SUM(A1:A2)'));
  assert.ok(csv.includes("plain,+5.2%,'@evil"));
});

test("Phase 4 B6: drawing anchor resolution and SVG output for hline, trend, and fib", () => {
  const fullDates = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05"];
  const xStart = resolveAnchorX("2026-01-02", fullDates, 1, 4, 10, 300);
  const xEnd = resolveAnchorX("2026-01-05", fullDates, 1, 4, 10, 300);
  assert.equal(xStart, 10);
  assert.equal(xEnd, 310);

  const svg = renderDrawingsSvg({
    drawings: [
      { id: "1", type: "hline", p1: { date: "2026-01-02", price: 100 } },
      { id: "2", type: "trend", p1: { date: "2026-01-02", price: 100 }, p2: { date: "2026-01-05", price: 110 } },
      { id: "3", type: "fib", p1: { date: "2026-01-02", price: 120 }, p2: { date: "2026-01-05", price: 100 } },
    ],
    fullDates,
    startIdx: 1,
    endIdx: 4,
    pad: { top: 20, right: 60, bottom: 20, left: 10 },
    W: 370,
    cw: 300,
    ch: 200,
    yOf: (v) => 220 - v,
    dec: 2,
    clipUid: "clip-test",
  });
  assert.ok(svg.includes("100.00"));
  assert.ok(svg.includes("+10.00%"));
  assert.ok(svg.includes("61.8%"));
  assert.equal(typeof InteractiveTimeSeriesChart.prototype.setDrawTool, "function");
  assert.equal(typeof InteractiveTimeSeriesChart.prototype.undoDrawing, "function");
  assert.equal(typeof InteractiveTimeSeriesChart.prototype.clearDrawings, "function");
});

test("Phase 4 H1/H3/H6: quant engine aligns series, computes Pearson correlation & runs DCA/rebalance backtest", () => {
  // Build 90 trading days across 4 calendar months
  const mkDate = (i) => {
    const dt = new Date(Date.UTC(2026, 0, 2 + i));
    return dt.toISOString().slice(0, 10);
  };
  const barsA = [];
  const barsB = [];
  const barsInv = [];
  for (let i = 0; i < 90; i++) {
    const d = mkDate(i);
    const a = 100 * Math.pow(1.003, i) * (1 + 0.02 * Math.sin(i / 2));
    const b = 100 * Math.pow(1.0005, i);
    const inv = 100 * (1 - 0.02 * Math.sin(i / 2));
    barsA.push([d, a, a, a, a, 1000]);
    if (i !== 10) barsB.push([d, b, b, b, b, 1000]); // simulate single-market holiday gap
    barsInv.push([d, inv, inv, inv, inv, 1000]);
  }
  const smap = { A: barsA, B: barsB, INV: barsInv };

  const aligned = alignCompareSeries(smap, ["A", "B"]);
  assert.equal(aligned.rows.length, 90);
  assert.equal(aligned.rows[10].B, null); // gap preserved truthfully
  const stats = computeCompareStats(aligned.rows, ["A", "B"]);
  assert.ok(stats[0].totalRetPct > 10 && stats[0].maxDdPct <= 0);

  const corr = computeCorrelationMatrix(smap, [{ id: "A", label: "A" }, { id: "INV", label: "INV" }], 252);
  assert.equal(corr.matrix[0][0], 1);
  assert.ok(corr.matrix[0][1] < -0.9, `Expected strong negative correlation, got ${corr.matrix[0][1]}`);

  const bt = runPortfolioBacktest({
    seriesMap: smap,
    holdings: [{ id: "A", weight: 60 }, { id: "B", weight: 40 }],
    initialCapital: 10000,
    monthlyContribution: 1000,
    rebalanceFreq: "monthly",
    benchmarkId: "A",
  });
  assert.equal(bt.error, null);
  assert.equal(bt.dates.length, 90);
  assert.equal(bt.summary.totalInvested, 10000 + 3 * 1000); // Feb, Mar, Apr
  assert.equal(bt.summary.rebalanceCount, 3);
  assert.ok(bt.summary.endValue > bt.summary.totalInvested);
  assert.ok(bt.summary.benchEndValue > 0);
});

test("Phase 4 H2/H5: macro calendar schedules and mixed-currency portfolio PnL snapshot", () => {
  const ids = new Set(BASE_MACRO_EVENTS.map((e) => e.id));
  assert.equal(ids.size, BASE_MACRO_EVENTS.length, "Macro event IDs must be unique");
  assert.ok(BASE_MACRO_EVENTS.some((e) => e.id === "us-fomc-2027-01" && e.date === "2027-01-27"));
  assert.ok(BASE_MACRO_EVENTS.some((e) => e.id === "us-cpi-2027-01-13"));
  assert.ok(BASE_MACRO_EVENTS.some((e) => e.region === "CN" && e.category === "利率"));
  const upcomingUs = filterMacroEvents(BASE_MACRO_EVENTS, { region: "US", importance: "high", window: "upcoming" }, "2026-12-15");
  assert.ok(upcomingUs.length >= 20 && upcomingUs.every((e) => e.region === "US" && e.date >= "2026-12-14"));

  const catalog = new Map([
    ["510300", { id: "510300", name: "沪深300ETF", exchange: "SSE", qt: "sh510300", price: 4.0, prev_close: 3.9 }],
    ["SPY", { id: "SPY", name: "SPY", market: "US", qt: "usSPY", price: 600, prev_close: 590 }],
    ["USDCNY", { id: "USDCNY", symbol: "CNY=X", price: 7.2 }],
    ["USDHKD", { id: "USDHKD", symbol: "HKD=X", price: 7.8 }],
  ]);
  const rtQuotes = { sh510300: { price: 4.1, prevClose: 4.0, delayLabel: "准实时" } };
  const snap = computePortfolioSnapshot(
    [
      { uid: "1", symbolId: "510300", category: "cn_eq", shares: 1000, avgCost: 3.8 },
      { uid: "2", symbolId: "SPY", category: "us_eq", shares: 10, avgCost: 500 },
    ],
    catalog,
    rtQuotes
  );
  // 510300: 1000 * 4.1 = 4100 CNY; SPY: 10 * 600 * 7.2 = 43200 CNY
  assert.equal(Math.round(snap.totalValueCny), 47300);
  assert.equal(Math.round(snap.categoryTotalsCny.cn_eq), 4100);
  assert.equal(Math.round(snap.categoryTotalsCny.us_eq), 43200);
  assert.ok(snap.rows[0].isLive === true);
});
