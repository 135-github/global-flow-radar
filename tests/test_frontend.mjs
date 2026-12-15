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
