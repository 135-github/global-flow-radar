import "./test_fund_catalog.mjs";
import "./test_guide_hk.mjs";
import "./test_fund_returns.mjs";
/**
 * Zero-dependency frontend & Cloudflare Worker unit tests (run via: node --test tests/test_frontend.mjs)
 */

import test from "node:test";
import { sessionRows, timingLabel, sourcePanel } from "../docs/js/views/trustView.js";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

test("trust sessions support multiple codes, exact dates and real zero flows", () => {
  const doc={names:{"513500":"标普500","513100":"纳指"},recent:{"2026-12-25":{
    "513500":{nav:2.35,flow:0,source:"新浪基金"},"513100":{nav:null,flow:0},"510300":{nav:4.2,flow:null}
  }}};
  const rows=sessionRows(doc,"2026-12-25","513500，513100");
  assert.deepEqual(rows.map(r=>r.code),["513100","513500"]);
  assert.equal(rows[0].origin,"");
  assert.equal(rows[0].flow,0);
  assert.equal(rows[1].origin,"新浪基金");
  assert.equal(sessionRows(doc,"2026-12-25","标普")[0].code,"513500");
  assert.equal(sessionRows(doc,"2026-12-25","",true).length,1);
  assert.deepEqual(sessionRows(doc,"2026-12-24"),[]);
  assert.deepEqual(sessionRows(doc,"2026-12-25","3100 3500"),[]);
});

test("cloud timing separates trigger type, real delay and missing evidence", () => {
  assert.equal(timingLabel({trigger:"external"}),"独立云端调度");
  assert.equal(timingLabel({trigger:"schedule", delay:593}),"定时检查晚了 9 小时 53 分钟");
  assert.equal(timingLabel({trigger:"schedule", delay:60}),"定时检查晚了 1 小时");
  assert.equal(timingLabel({trigger:"schedule", delay:0}),"定时检查准时启动");
  assert.equal(timingLabel({trigger:"schedule", delay:-1}),"");
  assert.equal(timingLabel({trigger:"push"}),"代码更新后采集");
  assert.equal(timingLabel({trigger:"workflow_dispatch"}),"手动采集");
  assert.equal(timingLabel(undefined),"");
});

test("source scores separate pending, failures and partial history without injecting provider markup",()=>{
  assert.equal(sourcePanel(undefined),"");
  const markup=sourcePanel([
    {name:"<feed>",score:0,counts:{ok:0,failed:1,pending:0},samples:2,mean:50,issues:{"<code>":"failed"}},
    {name:"净值",score:null,counts:{pending:2,ok:0},samples:0,issues:{}}
  ],true);
  assert.match(markup,/source-health" open/);
  assert.match(markup,/1 个渠道有缺口/);
  assert.match(markup,/0 分/);
  assert.match(markup,/待披露 2/);
  assert.match(markup,/2 批均值 50/);
  assert.doesNotMatch(markup,/<feed>|<code>|null 分/);
});

import { escHtml, getShortName, fmtNum, fmtSigned } from "../docs/js/format.js";
import { AUTHORITATIVE_INSTITUTIONS, getOfficialLinks } from "../docs/js/links.js";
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
import { initCalculator, quoteSearchKey, filterQuotes, quoteStamp } from "../docs/js/components.js";
import { initCalculator as initCalcDirect } from "../docs/js/calculator.js";
import { rowsToCsv } from "../docs/js/exporter.js";
import { shareCoverageHTML, closeDatesHTML, cacheNotice, disclosureNotice } from "../docs/js/quality.js";

test("Target-day totals never count Friday's flows on Monday, even during fallback", () => {
  const day="2026-12-21", prev="2026-12-18";
  const cn={status:"partial",as_of:day,flow_as_of:prev,disclosure_state:"pending",
    missing_fields:["份额披露未齐"],share_coverage:{date:day,SSE:{total:14,covered:0},SZSE:{total:3,covered:0}}};
  const sources={cn_etf:cn,global:{status:"fallback",missing_fields:[]}};
  const latest={meta:{sources},cn_etfs:Array.from({length:17},()=>({flow_as_of:prev,net_flow_yi:0}))};
  assert.match(disclosureNotice(latest).summary,/份额 0\/17.*申赎 0\/17.*2026-12-18.*备用源/);
  cn.share_coverage.SSE.covered = 14;
  cn.flow_as_of=day;
  latest.cn_etfs.forEach((e,i)=>{e.flow_as_of=day;if(i>=14)e.net_flow_yi=null;});
  assert.match(disclosureNotice(latest).summary,/份额 14\/17.*申赎 14\/17/);
  sources.global.missing_fields.push("量能待核验");
  assert.equal(disclosureNotice(latest).summary,"");
  sources.global.missing_fields=[];
  cn.disclosure_state="missing";
  assert.equal(disclosureNotice(latest).pending,false);
  assert.equal(disclosureNotice(latest).summary,"");
});

test("All published shares do not imply all flows are calculable", () => {
  const day="2026-12-21";
  const cn={status:"partial",as_of:day,flow_as_of:day,disclosure_state:"complete",
    share_coverage:{date:day,SSE:{total:14,covered:14},SZSE:{total:3,covered:3}}};
  const latest={meta:{sources:{cn_etf:cn}},cn_etfs:Array.from({length:17},(_,i)=>({flow_as_of:day,net_flow_yi:i?0:null}))};
  assert.match(disclosureNotice(latest).overview,/份额 17\/17.*申赎 16\/17/);
  assert.equal(disclosureNotice(latest).summary,"");
});
import { buildMacroKpisHtml, buildMacroSourcesHtml, buildMacroChartSvg } from "../docs/js/views/macroView.js";
import { buildResonanceHtml, buildCotCardsHtml, buildRegimePhaseSvg, buildRegimeTableHtml } from "../docs/js/views/regimeCotView.js";
import { parseAdhocSymbol, buildCustomSymbolSnippet } from "../docs/js/views/explorerView.js";
import {
  bondPriceChangePct,
  computeBondDurationConvexity,
  computeFxAttribution,
  computeRiskAttribution,
  runBlockBootstrapMC,
  runCrisisReplay,
} from "../docs/js/quantLab.js";
import { buildBondConvexitySvg, buildMcFanSvg, buildRiskParitySvg } from "../docs/js/views/quantLabView.js";
import { buildQuadPaneSvg } from "../docs/js/views/quadChartView.js";

test("Same-day cache is distinct from a missing or stale close", () => {
  const row = {id:"2828",price:77.22,as_of:"2026-12-18",expected_close:"2026-12-18",data_source:"本地历史缓存(降级)"};
  const sources = {global:{status:"partial", missing_fields:["缓存降级(2828)"]},
    bonds:{status:"ok"}, southbound:{status:"ok"}, cn_etf:{status:"fallback"}};
  const pack = {meta:{sources,global_status:"degraded"},global_markets:[row]};
  assert.match(cacheNotice(pack).summary, /备用源.*2828.*2026-12-18.*未重新取得报价/);
  for (const change of [{price:null},{as_of:"2026-12-17"},{expected_close:null},{data_source:"Yahoo"},{id:"0001"}]) {
    assert.deepEqual(cacheNotice({...pack,global_markets:[{...row,...change}]}), {});
  }
  sources.bonds.status = "stale";
  assert.equal(cacheNotice(pack).summary, "");
  assert.match(cacheNotice(pack).detail, /2828/);
  sources.global.missing_fields.push("日线延迟 DXY");
  assert.deepEqual(cacheNotice(pack), {});
});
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
import { parseTencentQuoteString, RealtimePoller } from "../docs/js/providers/realtime.js";
import { CROSS_ASSET_WORKER_SYMBOLS } from "../docs/js/providers/worker.js";
import { getYahooSymbolForItem } from "../docs/js/providers/worker.js";
import workerHandler from "../worker/index.js";

test("Historical SZSE responses never imply full target-day coverage", () => {
  const date = "2026-12-18";
  const source = {as_of: date, share_coverage: {date, SZSE: {
    total: 3, received: 3, covered: 2, missing: ["159915"]
  }, repaired: ["159919"]}};
  const latest = {meta: {sources: {cn_etf: source}}, cn_etfs:
    ["159915", "159919", "159338"].map(code => ({
      code, exchange: "SZSE", shares_as_of: code === "159915" ? "2026-12-17" : date
    }))};
  const html = shareCoverageHTML(latest);
  assert.match(html, /本次取得（含历史） 3\/3/);
  assert.match(html, /当日覆盖（含缓存） <b>2\/3/);
  assert.match(html, /待补齐　159915/);
  assert.match(html, /单日补采　159919/);
  delete source.share_coverage;
  const legacy = shareCoverageHTML(latest);
  assert.match(legacy, /未记录/);
  assert.match(legacy, /当日覆盖（含缓存） <b>2\/3/);
  assert.doesNotMatch(legacy, /单日补采/);
});

test("Failed or empty quotes stay on snapshot until a valid batch arrives", async () => {
  const before = {document:globalThis.document, fetch:globalThis.fetch, setInterval:globalThis.setInterval};
  const states = [];
  let tick, poller;
  try {
    globalThis.document = {hidden:false, addEventListener(){}};
    globalThis.setInterval = fn => { tick = fn; return 1; };
    let quotes = {GLD:{price:null}, TLT:{price:0}, OTHER:{price:123}};
    globalThis.fetch = async () => ({ok:true, json:async()=>({ok:true,quotes})});
    poller = new RealtimePoller({getTargets:()=>["usSPY"],
      getTradingStatus:()=>({any:true,equity:false,crossAsset:true}),
      onStatus:st=>states.push(st)});
    poller.active = true;
    poller.startCountdownTicker();
    await poller.triggerNow();
    tick();
    assert.equal(states.at(-1).mode,"fallback");
    assert.match(states.at(-1).text,/使用快照/);
    quotes = {GLD:{price:123}};
    await poller.triggerNow();
    tick();
    assert.equal(states.at(-1).mode,"partial");
    quotes = Object.fromEntries(CROSS_ASSET_WORKER_SYMBOLS.map(k=>[k,{price:10}]));
    await poller.triggerNow();
    assert.equal(states.at(-1).mode,"live");
    globalThis.fetch = async () => {throw Error("no network")};
    await poller.triggerNow();
    tick();
    assert.equal(states.at(-1).mode,"fallback");
    assert.equal(poller.lastSuccessTs,null);
  } finally {
    poller?.clearTimers();
    Object.assign(globalThis,before);
  }
});

test("Hong Kong closes after the half-day auction",()=>{
  const hk = t => getMarketSessions(new Date("2026-12-24T"+t+"+08:00")).find(x=>x.market==="HK");
  assert.equal(hk("12:05:00").isTrading,true);
  assert.equal(hk("12:11:00").isTrading,false);
  assert.equal(hk("15:00:00").isTrading,false);
});

test("Offline invalidates in-flight quotes even if the old response arrives after recovery", async ()=>{
  const before={document:globalThis.document,fetch:globalThis.fetch};
  let poller, finish;
  const seen=[], statuses=[];
  try {
    globalThis.document={hidden:false,addEventListener(){}};
    poller=new RealtimePoller({getTargets:()=>["usSPY"],
      getTradingStatus:()=>({any:true,equity:false,crossAsset:true}),
      onStatus:s=>statuses.push(s.mode),onQuotes:q=>seen.push(q.GLD.price)});
    const response=price=>({ok:true,json:async()=>({ok:true,quotes:
      Object.fromEntries(CROSS_ASSET_WORKER_SYMBOLS.map(k=>[k,{price}]))})});
    globalThis.fetch=()=>new Promise(resolve=>{finish=resolve});
    const old=poller.triggerNow();
    poller.disconnect();
    assert.equal(statuses.at(-1),"fallback");
    globalThis.fetch=async()=>response(12);
    await poller.triggerNow();
    finish(response(11));
    await old;
    assert.deepEqual(seen,[12]);
    assert.equal(statuses.at(-1),"live");
  } finally {
    poller?.clearTimers();
    Object.assign(globalThis,before);
  }
});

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

test("FX polling window follows New York in winter and summer", () => {
  const active = t => getTradingStatus(new Date(t)).crossAsset;
  assert.equal(active("2026-12-18T21:59:00Z"), true);
  assert.equal(active("2026-12-18T22:00:00Z"), false);
  assert.equal(active("2026-12-20T21:59:00Z"), false);
  assert.equal(active("2026-12-20T22:00:00Z"), true);
  assert.equal(active("2026-07-10T20:59:00Z"), true);
  assert.equal(active("2026-07-10T21:00:00Z"), false);
});

test("Market summary and overnight checks use observation dates, not generation date", () => {
  const latest = {meta:{generated_at:"2026-12-19T09:27:01+08:00"},
    dashboard:{returns:{},anchor:"2026-12-18"},cn_etfs:[],
    global_markets:[{id:"DXY",as_of:"2026-12-17",expected_close:"2026-12-18"},
      {id:"USDHKD",as_of:"2026-12-18",expected_close:"2026-12-18",data_source:"<quote>"}]};
  assert.match(briefHTML(latest), /收盘日 2026-12-17 至 2026-12-18/);
  const dates = closeDatesHTML(latest);
  assert.match(dates, /待更新至 2026-12-18/);
  assert.match(dates, /&lt;quote&gt;/);
  latest.global_markets[0].as_of="2026-12-18";
  assert.doesNotMatch(briefHTML(latest), /2026-12-19|2026-12-17/);
  assert.doesNotMatch(closeDatesHTML(latest), /待更新至/);
});

test("ETF audit renders the two actual fallback channels", () => {
  const day="2026-12-18";
  const html=auditView({id:"510300",flow_audit:{},as_of:day,flow_as_of:day,price_check:{
    state:"matched",primary:"腾讯行情",secondary:"东方财富日线",day,ref_day:day,
    price:4.078,ref_price:4.078,diff_pct:0}});
  assert.match(html,/腾讯行情 2026-12-18 收盘 4.078 ／ 东方财富日线 2026-12-18 收盘 4.078/);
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
  assert.equal(hJson.version, "3.0.0");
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

test("Portfolio costs follow the valued set when a quote, instrument or exchange rate is missing",()=>{
  const positions=[
    {symbolId:"510300",category:"cn_eq",shares:100,avgCost:3},
    {symbolId:"stale",shares:10,avgCost:80},
    {symbolId:"absent",shares:5,avgCost:100},
    {currency:"USD",shares:5,avgCost:200,manualPrice:190},
    {currency:"CNY",shares:1,avgCost:10,manualPrice:0}
  ];
  const catalog=new Map([["510300",{id:"510300",exchange:"SSE",price:4,prev_close:3.9}],["stale",{id:"stale",market:"CN",price:null}]]);
  const snapshot=computePortfolioSnapshot(positions,catalog,{});
  assert.equal(snapshot.priced,2);
  assert.equal(snapshot.daily,1);
  assert.equal(snapshot.totalValueCny,400);
  assert.equal(snapshot.totalCostCny,310);
  assert.equal(snapshot.totalPnlCny,90);
  assert.equal(snapshot.rows[1].weightPct,null);
  assert.equal(snapshot.rows[2].currentPrice,null);
  assert.equal(snapshot.rows[2].delayLabel,"报价暂缺");
  assert.equal(snapshot.rows[4].weightPct,0);
  assert.deepEqual(snapshot.missingFxCurrencies,["USD"]);
  assert.equal(computePortfolioSnapshot(positions.slice(1,4),catalog,{}).priced,0);
});

test("Continuous gap bridging, untruncated Chinese short names & authoritative links for stocks/ETFs", () => {
  const pts = [[0, 10], null, null, [30, 40]];
  assert.equal(chartUtils.buildGapPath(pts, 0), "M 0.0 10.0 M 30.0 40.0");
  assert.equal(chartUtils.buildGapPath(pts, 5), "M 0.0 10.0 L 30.0 40.0");

  assert.equal(getShortName("510300"), "华泰柏瑞沪深300ETF");
  assert.equal(getShortName("SPY"), "标普500ETF");
  assert.equal(getShortName("600519", "贵州茅台"), "贵州茅台");

  const szEtfLinks = getOfficialLinks({ code: "159915", exchange: "SZSE" });
  assert.ok(szEtfLinks.some((l) => l.tier === "authority" && l.url.includes("fund.szse.cn")));
  assert.ok(szEtfLinks.some((l) => l.tier === "authority" && l.url.includes("cninfo.com.cn")));

  const cnStockLinks = getOfficialLinks({ id: "600519", symbol: "600519.SS", market: "CN" });
  assert.ok(cnStockLinks.some((l) => l.tier === "authority" && l.url.includes("sse.com.cn")));

  const hkStockLinks = getOfficialLinks({ id: "00700", symbol: "0700.HK", market: "HK" });
  assert.ok(hkStockLinks.some((l) => l.tier === "authority" && l.url.includes("hkex.com.hk")));
  assert.ok(hkStockLinks.some((l) => l.tier === "authority" && l.url.includes("hkexnews.hk")));

  const usStockLinks = getOfficialLinks({ id: "AAPL", symbol: "AAPL", market: "US" });
  assert.ok(usStockLinks.some((l) => l.tier === "authority" && l.url.includes("sec.gov/edgar")));
  assert.ok(usStockLinks.some((l) => l.tier === "authority" && l.url.includes("nasdaq.com/market-activity/stocks/aapl")));

  const totalInst = AUTHORITATIVE_INSTITUTIONS.reduce((s, g) => s + g.items.length, 0);
  assert.ok(totalInst >= 20);
});

import { observationPaths } from "../docs/js/chartUtils.js";
import { sourceStatus } from "../docs/js/format.js";
import { renderOverviewBottomCards, renderEtfCoverage, renderMethodSources } from "../docs/js/components.js";

test("Gap modes preserve values and break long gaps", () => {
  const pts = [[0, 1], null, [2, 3]];
  const days = ["2026-12-09", "2026-12-10", "2026-12-11"];
  assert.ok(observationPaths(pts, days).bridge.includes("L"));
  assert.equal(observationPaths(pts, days, "raw").bridge, "");
  assert.ok(observationPaths(pts, days, "continuous").line.includes("L"));
  days[2] = "2027-01-12";
  assert.ok(!observationPaths(pts, days, "continuous").line.includes("L"));
  assert.equal(pts[1], null);
  assert.equal(sourceStatus("partial"), "部分缺失");
});

test("Coverage, rankings and source labels render from the dated snapshot", () => {
  const d = JSON.parse(fs.readFileSync(new URL("../docs/data/latest.json", import.meta.url)));
  const original = globalThis.document;
  const boxes = new Map(["flow-coverage","mini-etf-rank","rank-date","method-sources","authority-sources-grid","authority-count"]
    .map(key => [key, {insertAdjacentHTML(_, html) { this.innerHTML += html; }}]));
  try {
    globalThis.document = { getElementById: key => boxes.get(key) };
    renderOverviewBottomCards(d);
    renderEtfCoverage(d);
    renderMethodSources(d);
    const coverage = boxes.get("flow-coverage").innerHTML;
    assert.equal(coverage.split("<details>").length - 1, 6);
    assert.ok(coverage.includes(d.meta.sources.cn_etf.flow_as_of));
    for (const e of d.cn_etfs.filter(e => e.net_flow_yi == null)) {
      assert.ok(!boxes.get("mini-etf-rank").innerHTML.includes(e.code));
    }
    assert.ok(boxes.get("authority-sources-grid").innerHTML.includes("深交") || boxes.get("authority-sources-grid").innerHTML.includes("深圳证券交易所"));
    assert.ok(!boxes.get("method-sources").innerHTML.includes("PARTIAL"));
  } finally { globalThis.document = original; }
});

import { auditView, renderQuality } from "../docs/js/quality.js";
import { validateBatch, loadMarketData, loadSymbolHistory } from "../docs/js/data.js";

function dataPack() {
  return Object.fromEntries(["latest", "history", "analytics"].map(k =>
    [k, JSON.parse(fs.readFileSync(new URL(`../docs/data/${k}.json`, import.meta.url)))]));
}

test("Reject cross-batch files, invalid price and mixed dates", () => {
  const pack = dataPack();
  assert.ok(validateBatch(pack));
  assert.ok(!validateBatch({...pack, history:{...pack.history, batch_id:"old"}}));
  const item = pack.latest.cn_etfs[0];
  item.nav_as_of = "2000-01-01";
  item.premium_pct = 0;
  assert.ok(!validateBatch(pack));
  item.premium_pct = null;
  item.price = 0;
  assert.ok(!validateBatch(pack));
});

test("Failed refresh preserves prior pack and ignores foreign history", async () => {
  const pack = dataPack();
  const oldFetch = globalThis.fetch;
  try {
    globalThis.fetch = async url => ({ ok:true, json: async () => structuredClone(pack[url.split("/").pop().split(".")[0]]) });
    const first = await loadMarketData();
    assert.equal(first.isOfflineBundle, false);
    pack.analytics.batch_id = "wrong";
    const second = await loadMarketData();
    assert.equal(second.isOfflineBundle, true);
    assert.equal(second.latest.batch_id, first.latest.batch_id);
    globalThis.fetch = async () => ({ok:true, json:async () => ({batch_id:"wrong", bars:[[1]]})});
    assert.equal(await loadSymbolHistory("510300"),null);
    globalThis.fetch = async () => { throw Error("offline"); };
    assert.equal((await loadMarketData()).latest.batch_id, first.latest.batch_id);
  } finally { globalThis.fetch = oldFetch; }
});

test("Health center renders, filters and exposes the two observations", () => {
  const {latest} = dataPack();
  const before = globalThis.document;
  const list = {}, download = {};
  const bar = {children:[],appendChild(b){this.children.push(b);}};
  const el = {querySelector: k => ({".qa-list":list,".qa-filters":bar,"#export-audit":download})[k]};
  try {
    globalThis.document = {getElementById:()=>el,createElement:()=>({classList:{toggle(){}},setAttribute(){}})};
    renderQuality(latest);
    assert.equal(bar.children.length,6);
    assert.ok(el.innerHTML.includes(latest.batch_id));
    for(const row of latest.cn_etfs) assert.ok(list.innerHTML.includes(row.code));
    bar.children[1].onclick();
    for(const row of latest.cn_etfs) assert.equal(list.innerHTML.includes("symbol/"+row.code), !row.valid_sessions);
    bar.children[4].onclick();
    for (const row of latest.cn_etfs) {
      const pending = ["single","different_day","unchecked"].includes(row.price_check?.state || "unchecked");
      assert.equal(list.innerHTML.includes("symbol/"+row.code), pending);
    }
    const valid = latest.cn_etfs.find(e=>e.valid_sessions);
    if(valid) {
      const html = auditView(valid);
      assert.ok(html.includes(valid.flow_audit.previous) && html.includes(valid.flow_as_of));
      assert.ok(html.includes(String(valid.flow_audit.valuation)));
    }
  } finally { globalThis.document = before; }
});

import { heatRows, heatHTML, rotationHTML, summarizeFlows, briefing, briefHTML, flowPreview, spans, flowSpans, marketPulse } from "../docs/js/marketDesk.js";

test("Compact market view counts only valid same-day ETF flows, including zero",()=>{
  const latest={meta:{market_dates:{CN:"2026-12-29"}},dashboard:{returns:{}},global_markets:[],cn_etfs:[
    {shares_as_of:"2026-12-29",shares_yi:1,flow_as_of:"2026-12-29",net_flow_yi:0},
    {shares_as_of:"2026-12-28",shares_yi:1,flow_as_of:"2026-12-28",net_flow_yi:2}]};
  assert.match(marketPulse(latest),/1\/2 已更新/);
  latest.cn_etfs[1].flow_as_of="2026-12-29";
  assert.match(marketPulse(latest),/1\/2 已更新/);
  latest.cn_etfs[0].net_flow_yi=null;
  assert.match(marketPulse(latest),/待更新/);
  assert.match(marketPulse(latest),/section=v5-brief/);
});
import { parseGroups, moveId, mergeGroups, createDesk } from "../docs/js/desk.js";

test("Heatmap periods, closing brief and watchlist scope",()=>{
  const {latest}=dataPack();
  const ids=["510300","QQQ"];
  const b=briefing(latest);
  assert.equal(b.stats.up+b.stats.down+b.stats.flat,b.stats.total);
  assert.ok(briefHTML(latest).includes(b.headline));
  for(const [k] of spans) {
    for(const [scope,n] of [["world",latest.global_markets.length],["funds",17],["watch",ids.length]]) {
      assert.equal(heatRows(latest,scope,k,ids).flatMap(x=>x[1]).length,n);
      const html=heatHTML(latest,scope,k,ids);
      assert.equal((html.match(/data-fav=/g)||[]).length,n);
      assert.ok(!/NaN|undefined/.test(html));
    }
  }
  assert.ok(heatHTML(latest,"watch","1",[]).includes("添加自选"));
});

test("Group sums require all members and both periods for change",()=>{
  const {latest}=dataPack();
  for(const [w] of flowSpans) {
    for(const g of summarizeFlows(latest,w)) {
      if(g.count!==g.members.length) assert.equal(g.cur,null);
      if(g.cur===null||g.prev===null) assert.equal(g.delta,null);
      else assert.equal(g.delta,Number((g.cur-g.prev).toFixed(2)));
      for(const rank of ["in","out","delta"]) {
        const html=rotationHTML(latest,w,g.name,rank);
        assert.ok(!/undefined|NaN/.test(html));
      }
    }
  }
  assert.ok(flowPreview(latest).includes("sector="));
});

test("Import validates, merges and reorders without changing the original",()=>{
  const a=[{name:"宽基",ids:["510300","QQQ"]}];
  const b=parseGroups({groups:[{name:"宽基",ids:["QQQ","GLD","missing"]}]},new Set(["QQQ","GLD"]));
  const m=mergeGroups(a,b);
  assert.deepEqual(m[0].ids,["510300","QQQ","GLD"]);
  assert.deepEqual(a[0].ids,["510300","QQQ"]);
  assert.deepEqual(moveId(m[0].ids,"QQQ",-1),["QQQ","510300","GLD"]);
  assert.throws(()=>parseGroups({groups:[{name:"x",ids:["../x"]}]}));
  assert.throws(()=>parseGroups({groups:[...a,...a]}));
});

test("Desk controller: switch period, star, group, reorder, remove and deep link", () => {
  const {latest}=dataPack();
  const catalog=new Map([...latest.global_markets,...latest.cn_etfs].map(x=>[x.id,x]));
  const state={latest,catalog,rtQuotes:{},watchlist:["QQQ"],isOfflineBundle:true};
  const original = {document:globalThis.document, getComputedStyle:globalThis.getComputedStyle, localStorage:globalThis.localStorage};
  const nodes=new Map(), events={}, store=new Map();
  const node=id=>{
    if(!nodes.has(id)) nodes.set(id,{
      id, value:"", innerHTML:"", dataset:{}, scrollTop:0,
      addEventListener(name,fn){events[id+name]=fn;},
      querySelector(k){return k==="#v5-watch-rows" && !this.innerHTML?null:node(k);},
      showModal(){this.open=true;},close(){this.open=false;}, focus(){}
    });
    return nodes.get(id);
  };
  const click=(id,dataset)=>events[id+"click"]({detail:1,target:{closest:()=>({dataset})}});
  try {
    globalThis.document={getElementById:node,querySelectorAll:()=>[node("open")],addEventListener(k,fn){events[k]=fn;}};
    globalThis.getComputedStyle=()=>({getPropertyValue:()=>""});
    globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
    const desk=createDesk(state, ids=>{state.watchlist=ids;},()=>null);
    desk.render();
    assert.ok(!node("v5-brief").innerHTML);
    assert.match(node("market-pulse").innerHTML,/市场涨跌/);
    desk.brief();
    assert.match(node("v5-brief").innerHTML,/每日市场摘要/);
    assert.match(node("v5-watch-rows").innerHTML,/QQQ/);
    click("v5-heat",{span:"year"});
    assert.ok(node("v5-heat").innerHTML.includes('data-span="year" aria-pressed="true"'));
    click("v5-heat",{fav:"SPY"});
    assert.deepEqual(state.watchlist,["SPY","QQQ"]);
    events.openclick();
    node("v5-group-name").value="黄金";
    click("v5-manager",{manage:"new"});
    assert.equal(state.watchlist.length,0);
    click("v5-manager",{op:"toggle",id:"GLD"});
    click("v5-manager",{op:"toggle",id:"518880"});
    click("v5-manager",{op:"before",id:"GLD"});
    assert.deepEqual(state.watchlist,["GLD","518880"]);
    click("v5-manager",{op:"toggle",id:"518880"});
    const saved=JSON.parse(store.get("gfr_watch_groups_v5"));
    assert.deepEqual(saved.groups[0].ids,["SPY","QQQ"]);
    assert.deepEqual(saved.groups[1].ids,["GLD"]);
    desk.setFlow("20","黄金");
    assert.match(node("v5-rotation").innerHTML,/data-sector="黄金" aria-pressed="true"/);
    assert.match(node("v5-rotation").innerHTML,/data-flow="20" aria-pressed="true"/);
  } finally { Object.assign(globalThis,original); }
});

test("Legacy HTML shell without V5 nodes degrades safely without crashing createDesk", () => {
  const { latest } = dataPack();
  const catalog = new Map([...latest.global_markets, ...latest.cn_etfs].map((x) => [x.id, x]));
  const state = { latest, catalog, rtQuotes: {}, watchlist: ["SPY"], isOfflineBundle: false };
  const original = { document: globalThis.document, localStorage: globalThis.localStorage };
  const store = new Map();
  try {
    // Simulate stale v4 index.html where #v5-manager / #v5-done / #v5-heat are absent
    globalThis.document = {
      getElementById: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
    };
    globalThis.localStorage = { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) };
    const desk = createDesk(state, (ids) => { state.watchlist = ids; }, () => null);
    assert.equal(desk.legacyShell, true);
    assert.doesNotThrow(() => {
      desk.render();
      desk.quotes();
      desk.toggle("QQQ");
      desk.setFlow("20", "黄金");
    });
  } finally {
    Object.assign(globalThis, original);
  }
});

test("Service Worker uses Network-First for HTML navigation and JS/CSS with offline cache fallback", async () => {
  const vm = await import("node:vm");
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const swText = fs.readFileSync(path.join(rootDir, "docs", "sw.js"), "utf8");
  const listeners = {};
  const cacheMap = new Map();
  const makeResp = (body, ok = true, type = "basic") => ({
    body, ok, type,
    clone() { return makeResp(body, ok, type); },
  });
  const getCache = (name) => {
    if (!cacheMap.has(name)) cacheMap.set(name, new Map());
    const m = cacheMap.get(name);
    return {
      async match(k) { return m.get(typeof k === "string" ? k : k.url) || null; },
      async put(k, v) { m.set(typeof k === "string" ? k : k.url, v); },
      async addAll() {},
    };
  };
  let onlineMode = true;
  const ctx = {
    URL,
    Request: class FakeReq { constructor(url, opts = {}) { this.url = url; this.method = opts.method || "GET"; this.mode = opts.mode || "cors"; } },
    Response: { error: () => ({ error: true }) },
    caches: {
      open: async (name) => getCache(name),
      keys: async () => [...cacheMap.keys()],
      delete: async (k) => cacheMap.delete(k),
    },
    fetch: async (req) => {
      if (!onlineMode) throw new TypeError("offline");
      return makeResp(`fresh:${req.url}`);
    },
    self: {
      location: { origin: "https://135-github.github.io" },
      addEventListener(name, fn) { listeners[name] = fn; },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
  };
  vm.runInNewContext(swText, ctx);
  assert.equal(typeof listeners.fetch, "function");

  const shellName = swText.match(/SHELL_CACHE\s*=\s*"([^"]+)"/)[1];
  const shell = getCache(shellName);
  const pageUrl = "https://135-github.github.io/global-flow-radar/";
  const jsUrl = "https://135-github.github.io/global-flow-radar/js/desk.js";
  await shell.put(pageUrl, makeResp("stale:v4-html"));
  await shell.put(jsUrl, makeResp("stale:v4-js"));

  const dispatch = async (url, mode = "cors") => {
    let result;
    listeners.fetch({
      request: new ctx.Request(url, { mode }),
      respondWith(p) { result = p; },
      waitUntil() {},
    });
    return result ? await result : null;
  };

  // Online: HTML navigation & JS modules must return fresh network response and update cache
  const network = ctx.fetch;
  const options = [];
  ctx.fetch = (req, init) => { options.push(init); return network(req); };
  const navOnline = await dispatch(pageUrl, "navigate");
  assert.equal(options[0].cache, "no-cache", "Navigation must revalidate even with a fresh HTTP cache entry");
  assert.equal(navOnline.body, `fresh:${pageUrl}`);
  const jsOnline = await dispatch(jsUrl, "cors");
  assert.equal(jsOnline.body, `fresh:${jsUrl}`);
  assert.equal((await shell.match(pageUrl)).body, `fresh:${pageUrl}`);

  // Offline: gracefully serves previously cached shell response
  onlineMode = false;
  const navOffline = await dispatch(pageUrl, "navigate");
  assert.equal(navOffline.body, `fresh:${pageUrl}`);
  const jsOffline = await dispatch(jsUrl, "cors");
  assert.equal(jsOffline.body, `fresh:${jsUrl}`);

  // V6.0/V7.0: macro.json and positioning.json must bypass SW cache just like latest/history/analytics.json
  const macroBypass = await dispatch("https://135-github.github.io/global-flow-radar/data/macro.json?t=123", "cors");
  assert.equal(macroBypass, null);
  const posBypass = await dispatch("https://135-github.github.io/global-flow-radar/data/positioning.json?t=456", "cors");
  assert.equal(posBypass, null);
});

test("V6.0 macroView KPIs and sources escape HTML and render frequency badges", () => {
  const macro = {
    kpis: [
      {
        id: "us_net_liquidity",
        title: "美元净流动性 <script>x</script>",
        value: "$5.435T",
        sub: "TGA $924B",
        badge: "平稳区间",
        level: "neutral",
        frequency_label: "周频",
        as_of: "2026-12-16",
        authority: "纽约联储",
      },
    ],
    sources: [
      {
        id: "us_net_liquidity",
        name: "美元净流动性",
        authority: "NY Fed <img src=x>",
        frequency_label: "周频",
        as_of: "2026-12-16",
        status: "ok",
        url: "https://markets.newyorkfed.org/",
        note: "",
      },
    ],
  };
  const kpiHtml = buildMacroKpisHtml(macro);
  assert.match(kpiHtml, /macro-kpi-card/);
  assert.match(kpiHtml, /周频/);
  assert.doesNotMatch(kpiHtml, /<script>/);
  assert.match(kpiHtml, /&lt;script&gt;/);

  const srcHtml = buildMacroSourcesHtml(macro);
  assert.match(srcHtml, /macro-source-item/);
  assert.doesNotMatch(srcHtml, /<img/);
  assert.match(srcHtml, /官网核验/);

  assert.match(buildMacroKpisHtml({ kpis: [] }), /暂缺/);
});

test("V6.0 buildMacroChartSvg renders dual-axis, bars, and handles short series", () => {
  const empty = buildMacroChartSvg({ dates: ["2026-12-01"], leftSeries: [{ label: "A", values: [1], color: "#fff" }] });
  assert.match(empty.html, /chart-empty/);
  assert.equal(empty.xPos.length, 0);

  const dates = ["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22"];
  const built = buildMacroChartSvg({
    W: 600,
    H: 250,
    dates,
    bars: { label: "M1-M2", values: [-3.5, -3.1, -2.9, 0.4], posColor: "#F6465D", negColor: "#38BDF8", axis: "left" },
    leftSeries: [{ label: "M2", values: [7.0, 7.1, 7.2, 7.1], color: "#F0B90B", area: true }],
    rightSeries: [{ label: "PMI", values: [49.1, 49.4, 50.2, 50.5], color: "#38BDF8", dashed: true }],
    zeroLine: true,
    refLine: { value: 50, label: "PMI 50", axis: "right" },
  });
  assert.match(built.html, /<svg class="simple-svg"/);
  assert.match(built.html, /<rect /);
  assert.match(built.html, /PMI 50/);
  assert.equal(built.xPos.length, 4);
});

test("V7.0 parseAdhocSymbol normalizes A-share, HK, US symbols and rejects invalid input", () => {
  const cnSse = parseAdhocSymbol("600519");
  assert.equal(cnSse.symbol, "600519.SS");
  assert.equal(cnSse.qt, "sh600519");
  assert.equal(cnSse.exchange, "SSE");

  const cnSzse = parseAdhocSymbol("sz000858");
  assert.equal(cnSzse.symbol, "000858.SZ");
  assert.equal(cnSzse.exchange, "SZSE");

  const cnBse = parseAdhocSymbol("430047");
  assert.equal(cnBse.symbol, "430047.BJ");
  assert.equal(cnBse.exchange, "BSE");

  const hk = parseAdhocSymbol("00700");
  assert.equal(hk.symbol, "0700.HK");
  assert.equal(hk.qt, "hk00700");
  assert.equal(hk.market, "HK");

  const us = parseAdhocSymbol("brk-b");
  assert.equal(us.symbol, "BRK-B");
  assert.equal(us.market, "US");

  assert.equal(parseAdhocSymbol("<script>"), null);
  assert.equal(parseAdhocSymbol("   "), null);

  const snippet = JSON.parse(buildCustomSymbolSnippet(us, "Berkshire"));
  assert.equal(snippet.symbol, "BRK-B");
  assert.equal(snippet.name, "Berkshire");
});

test("V7.0 regimeCotView renders COT cards, 2D regime SVG and escapes XSS payloads", () => {
  const resHtml = buildResonanceHtml([
    { dim: "美元水龙头 <script>1</script>", metric: "-37.6B", state: "平稳", level: "neutral", as_of: "2026-12-16", source: "NY Fed" },
  ]);
  assert.match(resHtml, /res-card/);
  assert.doesNotMatch(resHtml, /<script>/);

  const cotHtml = buildCotCardsHtml({
    contracts: [
      {
        id: "GOLD", name: "COMEX 黄金 <img src=x>", exchange: "COMEX", report_type: "Disaggregated",
        primary_label: "管理基金",
        latest: { primary_net: 106910, net_oi_pct: 29.26, chg_1w: -719, percentile_3y: 48.7, zone_label: "3年中性分位 (35–65%)", zone_level: "neutral" },
      },
    ],
  }, "GOLD");
  assert.match(cotHtml, /cot-card active/);
  assert.doesNotMatch(cotHtml, /<img/);
  assert.match(cotHtml, /\+106\.9K/);

  const regime = {
    title: "US Regime",
    x_label: "Breakeven",
    y_label: "Real 10Y",
    x_anchor: 2.25,
    y_anchor: 1.5,
    trajectory: [
      { month: "2024-01", x: 2.3, y: 1.8, q: "Q1" },
      { month: "2025-01", x: 2.1, y: 2.2, q: "Q2" },
      { month: "2026-12", x: 2.14, y: 2.84, q: "Q2" },
    ],
    quadrants: [
      { id: "Q1", name: "紧缩", short: "紧缩", desc: "desc", months: 1, sample_range: "2024-01..2024-01", assets: [{ id: "SPY", label: "SPY", months: 1, ann_ret_pct: null, cum_ret_pct: null, win_rate_pct: null }] },
      { id: "Q2", name: "高利率", short: "高利率", desc: "desc", months: 4, sample_range: "2025-01..2026-12", assets: [{ id: "SPY", label: "SPY", months: 4, ann_ret_pct: 9.4, cum_ret_pct: 3.1, win_rate_pct: 75 }] },
    ],
  };
  const svg = buildRegimePhaseSvg(regime);
  assert.match(svg.html, /<svg class="regime-svg"/);
  assert.equal(svg.points.length, 3);
  const tbl = buildRegimeTableHtml(regime, "Q2");
  assert.match(tbl, /regime-table/);
  assert.match(tbl, /\+9\.4%/);
});

test("V8.0 quantLab Risk Parity X-Ray computes empirical covariance MRC/CRC and filters splits", () => {
  const mkBars = (n, startPx, amp, phase = 0, splitAt = -1) => {
    const out = [];
    let px = startPx;
    const base = Date.parse("2025-01-02T00:00:00Z");
    for (let i = 0; i < n; i++) {
      const d = new Date(base + i * 86400000).toISOString().slice(0, 10);
      if (i === splitAt) px *= 100; // simulated 100:1 unadjusted split
      else px *= 1 + Math.sin(i * 0.4 + phase) * amp + 0.0003;
      out.push([d, px, px, px, Number(px.toFixed(4)), 1000]);
    }
    return out;
  };
  const seriesMap = {
    SPY: mkBars(120, 500, 0.018, 0),
    "511010": mkBars(120, 100, 0.0015, 2.1, 60),
  };
  const res = computeRiskAttribution(seriesMap, [{ id: "SPY", weight: 30 }, { id: "511010", weight: 70 }], 120);
  assert.equal(res.error, null);
  assert.equal(res.items.length, 2);
  const sumRisk = res.items.reduce((s, x) => s + x.riskSharePct, 0);
  assert.ok(Math.abs(sumRisk - 100) <= 0.3, `Risk shares must sum to 100%, got ${sumRisk}`);
  const spy = res.items.find((x) => x.id === "SPY");
  assert.ok(spy.riskSharePct > 75, `30% high-vol equity should dominate risk, got ${spy.riskSharePct}%`);
  assert.ok(res.diversificationRatio >= 0.99);
  assert.match(buildRiskParitySvg(res), /<svg class="risk-svg"/);
});

test("V8.0 quantLab Bond Duration + Convexity, Crisis Replay, Block-Bootstrap MC and FX Attribution", () => {
  // Convexity bonus is strictly positive on both +100bp and -100bp shifts
  const up = bondPriceChangePct(20.5, 520, 100);
  const dn = bondPriceChangePct(20.5, 520, -100);
  assert.ok(up > -20.5, `Convexity cushions yield hike: ${up}`);
  assert.ok(dn > 20.5, `Convexity amplifies yield rally: ${dn}`);

  const sim = computeBondDurationConvexity({
    yieldCurve: [{ tenor: "2Y", yield: 1.3 }, { tenor: "5Y", yield: 1.5 }, { tenor: "10Y", yield: 1.8 }, { tenor: "30Y", yield: 2.1 }],
    shockBp: 50,
    horizonMonths: 12,
  });
  assert.equal(sim.buckets.length, 4);
  const b30 = sim.buckets.find((b) => b.id === "CN30Y");
  const b2 = sim.buckets.find((b) => b.id === "CN2Y");
  assert.ok(b30.priceChgPct < b2.priceChgPct);
  assert.ok(b30.breakevenMonths > b2.breakevenMonths && b2.breakevenMonths > 0);
  assert.match(buildBondConvexitySvg(sim), /<svg class="bond-conv-svg"/);

  // Block-Bootstrap Monte Carlo monotonicity (P10 <= P25 <= P50 <= P75 <= P90) & reproducibility
  const bars = [];
  let px = 100;
  const start = Date.parse("2024-01-02T00:00:00Z");
  for (let i = 0; i < 150; i++) {
    const d = new Date(start + i * 86400000).toISOString().slice(0, 10);
    px *= 1 + (i % 5 === 0 ? -0.012 : 0.004);
    bars.push([d, px, px, px, Number(px.toFixed(3)), 1000]);
  }
  const mc1 = runBlockBootstrapMC({ seriesMap: { SPY: bars }, holdings: [{ id: "SPY", weight: 100 }], horizonYears: 2, initialCapital: 10000, monthlyContribution: 1000, simulations: 200, seed: 42 });
  const mc2 = runBlockBootstrapMC({ seriesMap: { SPY: bars }, holdings: [{ id: "SPY", weight: 100 }], horizonYears: 2, initialCapital: 10000, monthlyContribution: 1000, simulations: 200, seed: 42 });
  assert.equal(mc1.error, null);
  assert.deepEqual(mc1.summary, mc2.summary);
  assert.equal(mc1.totalInvested, 10000 + 24 * 1000);
  for (let i = 0; i < mc1.bands.p50.length; i++) {
    assert.ok(mc1.bands.p10[i] <= mc1.bands.p25[i] && mc1.bands.p25[i] <= mc1.bands.p50[i] && mc1.bands.p50[i] <= mc1.bands.p75[i] && mc1.bands.p75[i] <= mc1.bands.p90[i]);
  }
  assert.match(buildMcFanSvg(mc1).html, /<svg class="simple-svg"/);
  assert.match(buildQuadPaneSvg({ id: "SPY", bars }).html, /<svg class="quad-svg"/);

  const eps = runCrisisReplay({ SPY: bars }, [{ id: "SPY", weight: 100 }], "SPY");
  assert.equal(eps.length, 5);

  const fx = computeFxAttribution(10, 5);
  assert.equal(fx.totalCnyPct, 15.5);
  assert.equal(fx.interactionPct, 0.5);
});

import {
  buildDemoTransactions,
  buildSealedJournalEntry,
  computeFifoLedger,
  computeXirr,
  evaluateIpsGuardrails,
  lookupRedemptionTier,
  planFifoWithdrawal,
} from "../docs/js/wealthOs.js";
import {
  VAULT_FORMAT,
  collectLocalPersonalData,
  decryptVaultPayload,
  encryptVaultPayload,
  restoreLocalPersonalData,
  syncVaultWithGist,
} from "../docs/js/cryptoVault.js";
import {
  buildFifoLotsTableHtml,
  buildIpsChecklistHtml,
  buildJournalListHtml,
  buildWithdrawalPlanHtml,
  buildXrayBarSvg,
} from "../docs/js/views/wealthOsView.js";

test("V9.0 Wealth OS computeXirr accurately solves annualized IRR and rejects short spans", () => {
  // Exact 10% annualized over 365 days
  const r10 = computeXirr([
    { date: "2025-01-01", amount: -10000 },
    { date: "2026-01-01", amount: 11000 },
  ]);
  assert.ok(Math.abs(r10 - 10) < 0.01, `Expected ~10%, got ${r10}`);

  // Two DCA tranches compounding at exact 20% annual rate
  const r20 = computeXirr([
    { date: "2024-01-01", amount: -10000 },
    { date: "2025-01-01", amount: -10000 },
    { date: "2026-01-01", amount: 10000 * 1.2 * 1.2 + 10000 * 1.2 },
  ]);
  assert.ok(Math.abs(r20 - 20) < 0.15, `Expected ~20%, got ${r20}`);

  // Span < 7 days or single-sided cashflow returns null
  assert.equal(computeXirr([{ date: "2026-12-18", amount: -1000 }, { date: "2026-12-21", amount: 1010 }]), null);
  assert.equal(computeXirr([{ date: "2025-01-01", amount: -1000 }, { date: "2026-01-01", amount: -1000 }]), null);
});

test("V9.0 Wealth OS FIFO ledger, 50% 1Y vs 50% 5D bond withdrawal fee radar and waiting savings", () => {
  const ref = "2026-12-21";
  const txs = [
    // Lot 1: 400 days ago -> 50,000 CNY at 1.0 (0.00% fee)
    { id: "old", date: "2025-11-16", type: "buy", assetKey: "BOND_A", name: "纯债A类", category: "bond_mid", currency: "CNY", shares: 50000, unitPrice: 1.0, fee: 0, scheduleId: "bond_a" },
    // Lot 2: 5 days ago -> 50,000 CNY at 1.0 (1.50% short penalty!)
    { id: "new", date: "2026-12-16", type: "buy", assetKey: "BOND_A", name: "纯债A类", category: "bond_mid", currency: "CNY", shares: 50000, unitPrice: 1.0, fee: 0, scheduleId: "bond_a" },
    // Reinvest lot: 10 days ago -> 1,000 shares (0 external cost, 0.50% tier)
    { id: "reinv", date: "2026-12-11", type: "reinvest", assetKey: "BOND_A", name: "纯债A类", category: "bond_mid", currency: "CNY", shares: 1000, unitPrice: 1.0, fee: 0, scheduleId: "bond_a" },
  ];
  const ledger = computeFifoLedger(txs, { refDateIso: ref });
  assert.equal(ledger.activeLots.length, 3);
  assert.equal(ledger.summary.totalMarketValueCny, 101000);
  // Out-of-pocket cost excludes reinvested shares (0 external outlay)
  assert.equal(ledger.summary.totalOpenCostCny, 100000);
  assert.equal(ledger.summary.totalUnrealizedPnlCny, 1000);
  assert.equal(ledger.summary.penaltyLotsCount, 1);
  assert.equal(ledger.summary.penaltyValueCny, 50000);

  // Withdraw 80,000 CNY strictly FIFO:
  // 50,000 from 400d lot (0%) + 1,000 from 10d reinvest lot (0.5% = 5 CNY) + 29,000 from 5d lot (1.5% = 435 CNY) = 440 CNY
  const plan = planFifoWithdrawal(ledger.activeLots, 80000, { assetFilter: "BOND_A", refDateIso: ref });
  assert.equal(plan.now.slices.length, 3);
  assert.ok(Math.abs(plan.now.totalFeeCny - 440) < 0.01, `Expected 440 fee, got ${plan.now.totalFeeCny}`);
  assert.equal(plan.now.penaltyExposedCny, 29000);
  // Waiting 2 days drops 5d lot from 1.50% -> 0.50%, saving 290 CNY and clearing penalty!
  assert.equal(plan.bestShortWait.waitDays, 2);
  assert.ok(Math.abs(plan.bestShortWait.savedCny - 290) < 0.01, `Expected 290 saved, got ${plan.bestShortWait.savedCny}`);
  assert.equal(plan.bestShortWait.penaltyCleared, true);

  // Sell consumes strictly FIFO from oldest lot first
  const soldLedger = computeFifoLedger(
    [...txs, { id: "s1", date: "2026-12-20", type: "sell", assetKey: "BOND_A", name: "纯债A类", category: "bond_mid", currency: "CNY", shares: 30000, unitPrice: 1.05, fee: 0, scheduleId: "bond_a" }],
    { refDateIso: ref }
  );
  assert.ok(Math.abs(soldLedger.summary.realizedPnlCny - 1500) < 0.01);
  assert.equal(soldLedger.activeLots.find((l) => l.lotId === "old").remShares, 20000);
  assert.equal(lookupRedemptionTier("bond_a", 6).ratePct, 1.5);
  assert.equal(lookupRedemptionTier("bond_a", 7).ratePct, 0.5);
  assert.equal(lookupRedemptionTier("bond_a", 365).ratePct, 0);
});

test("V9.0 Wealth OS IPS guardrails, sealed journal, and XSS-safe view builders", () => {
  const demo = buildDemoTransactions("2026-12-21");
  const ledger = computeFifoLedger(demo, { refDateIso: "2026-12-21" });
  const ips = evaluateIpsGuardrails(ledger.summary, {
    equityMaxPct: 35,
    bondMinPct: 50,
    goldMinPct: 5,
    goldMaxPct: 20,
    singleAssetMaxPct: 60,
    emergencyCashMinCny: 20000,
  });
  assert.equal(ips.rules.length, 5);
  assert.ok(buildIpsChecklistHtml(ips).includes("v9-ips-row"));
  assert.match(buildXrayBarSvg(ledger.categoryXray), /<svg class="v9-xray-svg"/);

  const plan = planFifoWithdrawal(ledger.activeLots, 80000, { assetFilter: "DEMO_BOND_A", refDateIso: "2026-12-21" });
  const planHtml = buildWithdrawalPlanHtml(plan);
  assert.ok(planHtml.includes("再等 2 天") && planHtml.includes("解除1.5%惩罚"));

  // XSS escaping test in lots table & sealed journal
  const xssLot = { ...ledger.activeLots[0], name: '<img src=x onerror="alert(1)">' };
  const lotsHtml = buildFifoLotsTableHtml([xssLot]);
  assert.ok(!lotsHtml.includes("<img") && lotsHtml.includes("&lt;img"));

  const jEntry = buildSealedJournalEntry(
    { title: "<script>bad()</script>", tag: "纪律执行", assetRef: "510300", thesis: "客观记录", disciplineNote: "符合护栏" },
    { batch_id: "20261221_test", as_of: "2026-12-21", temperatures: { CN: { score: 42.3 }, US: { score: 61.5 } }, bonds: { cn_curve: [{ tenor: "10Y", yield: 1.75 }], us_curve: [{ tenor: "10Y", yield: 4.25 }] }, cn_etfs: [{ is_broad: true, flow_5d_yi: 88.5 }, { is_broad: true, flow_5d_yi: 11.5 }] },
    { series: { us_net_liquidity: { latest: { net_liq_t: 5.4347 } } } }
  );
  assert.equal(jEntry.snapshot.batch_id, "20261221_test");
  assert.equal(jEntry.snapshot.cn_temp, 42.3);
  assert.equal(jEntry.snapshot.etf_5d_yi, 100);
  assert.equal(jEntry.snapshot.us_net_liq_t, 5.4347);
  // Missing macro or flow fields MUST remain null (never coerced to 0!)
  const jMissing = buildSealedJournalEntry({ title: "空快照校验" }, { batch_id: "b0" }, null);
  assert.equal(jMissing.snapshot.etf_5d_yi, null);
  assert.equal(jMissing.snapshot.us_net_liq_t, null);
  assert.equal(jMissing.snapshot.cn_temp, null);
  const jHtml = buildJournalListHtml([jEntry]);
  assert.ok(!jHtml.includes("<script>") && jHtml.includes("&lt;script&gt;") && jHtml.includes("20261221_test") && jHtml.includes("$5.43T"));
  assert.ok(!buildJournalListHtml([jMissing]).includes("$0.00T"));
});

test("V9.0 Zero-Knowledge Web Crypto AES-256-GCM vault round-trip, tamper rejection and whitelist restore", async () => {
  const secretPayload = {
    schema: "gfr-personal-v1",
    exported_at: "2026-12-21T10:00:00Z",
    key_count: 2,
    keys: {
      gfr_wealth_lots_v1: JSON.stringify([{ id: "lot1", note: "SUPER_SECRET_HOLDING_88888" }]),
      gfr_wealth_ips_v1: JSON.stringify({ equityMaxPct: 35 }),
      evil_unlisted_key: "SHOULD_BE_IGNORED",
    },
  };

  // Real PBKDF2-SHA256 + AES-256-GCM encryption
  const vault = await encryptVaultPayload(secretPayload, "StrongPass#2026", { iterations: 20000 });
  assert.equal(vault.format, VAULT_FORMAT);
  assert.equal(vault.cipher, "AES-256-GCM");
  assert.ok(!JSON.stringify(vault).includes("SUPER_SECRET_HOLDING_88888"), "Plaintext leaked into vault!");

  // Exact round-trip decryption
  const decrypted = await decryptVaultPayload(vault, "StrongPass#2026");
  assert.deepEqual(decrypted, secretPayload);

  // Wrong passphrase MUST fail authenticated decryption
  await assert.rejects(() => decryptVaultPayload(vault, "WrongPass#9999"), /口令错误或密文已被篡改/);

  // Tampered ciphertext MUST fail GCM auth tag check
  const tampered = { ...vault, ct_b64: vault.ct_b64.slice(0, -4) + (vault.ct_b64.endsWith("AAAA") ? "BBBB" : "AAAA") };
  await assert.rejects(() => decryptVaultPayload(tampered, "StrongPass#2026"), /口令错误或密文已被篡改/);

  // Short passphrase rejected
  await assert.rejects(() => encryptVaultPayload(secretPayload, "123"), /至少需要 6 位/);

  // LocalStorage collect & whitelisted restore ignores evil_unlisted_key
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const restored = restoreLocalPersonalData(decrypted, mockStorage, "replace");
  assert.equal(restored.count, 2);
  assert.equal(mockStorage.getItem("evil_unlisted_key"), null);
  const collected = collectLocalPersonalData(mockStorage);
  assert.equal(collected.key_count, 2);

  // Gist sync strictly blocks plaintext push
  await assert.rejects(
    () => syncVaultWithGist({ action: "push", token: "fake_tok", vaultObj: secretPayload, fetchImpl: async () => ({ ok: true }) }),
    /安全拦截/
  );
});

import {
  auditCopilotResponse,
  buildCopilotPrompt,
  buildGroundedContextPacket,
  callByokProvider,
  evaluateLocalSentinelRules,
  generateDeterministicBrief,
} from "../docs/js/copilotEngine.js";
import {
  buildBriefArchiveHtml,
  buildCopilotAuditHtml,
  buildCopilotFactsChipsHtml,
  buildSentinelRulesHtml,
  renderSafeBriefMarkdown,
} from "../docs/js/views/sentinelCopilotView.js";

test("V10.0 Active Sentinel client engine evaluates thresholds cleanly without null-to-zero coercion", () => {
  const latest = {
    batch_id: "b10",
    meta: { trade_date: "2026-12-21", sources: { cn_etf: { flow_as_of: "2026-12-18" } } },
    overview: { cn_etf_total_net_flow_yi: 86.32 },
    temperatures: { CN: { score: 23.3, as_of: "2026-12-21" }, US: { score: 63.7, as_of: "2026-12-18" } },
    bonds: {
      cn_curve: [{ tenor: "10Y", yield: 1.515, change_bp: 1.0, as_of: "2026-12-21" }],
      us_curve: [{ tenor: "10Y", yield: 4.98, change_bp: -1.0, as_of: "2026-12-18" }],
      spreads: { us_cn_10y_bp: 348, spread_date: "2026-12-18" },
    },
    global_markets: [{ id: "QQQ", drawdown_52w_pct: -10.76, as_of: "2026-12-18" }],
  };
  const rules = [
    { id: "r1", name: "A股温度<=25", metric: "temperatures.CN.score", operator: "<=", threshold: 25, unit: "分", enabled: true },
    { id: "r2", name: "QQQ回撤<=-15%", metric: "symbol.QQQ.drawdown_52w_pct", operator: "<=", threshold: -15, unit: "%", enabled: true },
    { id: "r3", name: "缺失宏观", metric: "macro.us_net_liq_delta_4w_b", operator: "<=", threshold: -100, unit: "B", enabled: true },
    { id: "r4", name: "暂停项", metric: "bonds.cn_10y", operator: "<=", threshold: 2, unit: "%", enabled: false },
  ];
  const res = evaluateLocalSentinelRules(rules, latest, null, null);
  assert.equal(res.summary.triggered_count, 1);
  assert.equal(res.summary.normal_count, 1);
  assert.equal(res.summary.nodata_count, 1);
  assert.equal(res.results[2].actual, null);
  assert.equal(res.results[3].status, "disabled");
  assert.ok(buildSentinelRulesHtml(res.results).includes("已触发观察"));
});

test("V10.0 Citation-Grounded Copilot synthesizes 3 deterministic modes and audits citations & neutrality", async () => {
  const latest = {
    batch_id: "b10_real",
    meta: { trade_date: "2026-12-21", sources: { cn_etf: { flow_as_of: "2026-12-18" } } },
    overview: { cn_etf_total_net_flow_yi: 86.32 },
    temperatures: {
      CN: { score: 23.3, zone_label: "偏低温度区", as_of: "2026-12-21" },
      US: { score: 63.7, zone_label: "中性温度区", as_of: "2026-12-18" },
      HK: { score: 25.0, zone_label: "偏低温度区", as_of: "2026-12-21" },
    },
    bonds: {
      cn_curve: [{ tenor: "10Y", yield: 1.515, change_bp: 1.0, as_of: "2026-12-21" }],
      us_curve: [{ tenor: "10Y", yield: 4.98, change_bp: -1.0, as_of: "2026-12-18" }],
      spreads: { us_cn_10y_bp: 348, spread_date: "2026-12-18" },
    },
    southbound: { sum_5d_yi_hkd: 77.21, as_of: "2026-12-21" },
  };
  const macro = {
    series: {
      us_net_liquidity: { latest: { date: "2026-12-16", net_liq_t: 5.435, delta_4w_b: -37.6 } },
      us_real_yields: { latest: { date: "2026-12-18", real_10y: 2.84, breakeven_10y: 2.14 } },
    },
  };
  const positioning = {
    cot: { contracts: [{ id: "GOLD", latest: { date: "2026-12-16", percentile_3y: 78.2, zone_label: "3年偏高分位" } }] },
  };

  const packet = buildGroundedContextPacket({ latest, macro, positioning, wealthSummary: { totalMarketValueCny: 200000, equityPct: 30, bondPct: 60, goldPct: 10, topAssetPct: 40 } });
  assert.ok(packet.facts.length >= 10);
  assert.ok(buildCopilotFactsChipsHtml(packet).includes("[D1]"));

  for (const mode of ["plain_explainer", "devils_advocate", "filing_checklist"]) {
    const txt = generateDeterministicBrief(mode, packet, "30股70债");
    const aud = auditCopilotResponse(txt, packet);
    assert.ok(aud.verifiedCount >= 3, `Mode ${mode} must cite >= 3 real facts`);
    assert.equal(aud.unknownIds.length, 0);
    assert.equal(aud.adviceFlagCount, 0);
    assert.equal(aud.compliant, true);
  }

  // Catch hallucinated [D99] citation & third-party advice drift
  const badAudit = auditCopilotResponse("根据 [D1] 和编造的 [D99]，" + ["建", "议买", "入"].join("") + "！", packet);
  assert.deepEqual(badAudit.unknownIds, ["D99"]);
  assert.equal(badAudit.adviceFlagCount, 1);
  assert.equal(badAudit.compliant, false);
  assert.ok(buildCopilotAuditHtml(badAudit, "MockLLM").includes("D99"));

  // Prompt builder & XSS-safe markdown renderer + archive builder
  const prompt = buildCopilotPrompt("devils_advocate", packet, "测试主题");
  assert.ok(prompt.fullCopyPrompt.includes("b10_real") && prompt.fullCopyPrompt.includes("[D1]"));
  const safeHtml = renderSafeBriefMarkdown("### <script>x</script>\n正文引用 [D1]");
  assert.ok(!safeHtml.includes("<script>") && safeHtml.includes("&lt;script&gt;") && safeHtml.includes("v10-cite-pill"));
  const archiveHtml = buildBriefArchiveHtml({ items: [{ week_id: "2026-W52", title: "<img onerror=1>", path: "./briefs/2026-W52.html", batch_id: "b10", as_of: "2026-12-21", highlights: { cn_temp: 23.3 } }] });
  assert.ok(!archiveHtml.includes("<img") && archiveHtml.includes("2026-W52"));

  // Mock BYOK provider requests (Gemini + Local Ollama)
  let capturedUrl = "";
  const mockGemini = await callByokProvider({
    provider: "gemini",
    apiKey: "fake_key",
    model: "gemini-2.5-flash",
    systemPrompt: "sys",
    userPrompt: "usr",
    fetchImpl: async (url) => {
      capturedUrl = url;
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "回复 [D1]" }] } }] }) };
    },
  });
  assert.ok(capturedUrl.includes("generativelanguage.googleapis.com") && mockGemini.text === "回复 [D1]");

  const mockOllama = await callByokProvider({
    provider: "ollama",
    baseUrl: "http://127.0.0.1:11434",
    model: "qwen2.5:7b",
    systemPrompt: "sys",
    userPrompt: "usr",
    fetchImpl: async () => ({ ok: true, json: async () => ({ message: { content: "本地回复 [D2]" } }) }),
  });
  assert.equal(mockOllama.text, "本地回复 [D2]");
});

import { executeQuantJob } from "../docs/js/workers/quant.worker.js";
import { computeJournalHindsight, estimateAssetDuration, parseTransactionsCsv } from "../docs/js/wealthOs.js";
import { buildSlaMatrixHtml } from "../docs/js/quality.js";

test("V10.5 Web Worker quant job, Portfolio Weighted Duration, CSV batch import, Journal hindsight & SLA Matrix", () => {
  // 1. Web Worker quant job execution
  const bars = [];
  let px = 100;
  const t0 = Date.parse("2025-01-02T00:00:00Z");
  for (let i = 0; i < 160; i++) {
    const d = new Date(t0 + i * 86400000).toISOString().slice(0, 10);
    px *= 1 + (i % 4 === 0 ? -0.008 : 0.005);
    bars.push([d, px, px, px, Number(px.toFixed(3)), 1000]);
  }
  const job = executeQuantJob("risk_crisis_mc", {
    seriesMap: { SPY: bars },
    holdings: [{ id: "SPY", weight: 100 }],
    windowDays: 120,
    horizonYears: 2,
    simulations: 100,
    seed: 7,
  });
  assert.equal(job.engine, "worker");
  assert.equal(job.risk.error, null);
  assert.equal(job.mc.error, null);
  assert.equal(job.episodes.length, 5);

  // 2. Portfolio Weighted Modified Duration & CSV round-trip import
  assert.equal(estimateAssetDuration({ symbol: "511090", category: "bond_mid" }), 20.5);
  assert.equal(estimateAssetDuration({ symbol: "511010", category: "bond_short" }), 4.5);
  assert.equal(estimateAssetDuration({ symbol: "SPY", category: "us_eq" }), 0);

  const csvText = [
    "\uFEFF日期,类型,代码,名称,分类,币种,份额,单价,费用,费率模板,备注",
    "2026-01-10,买入,511090,鹏扬30年国债ETF,中长利率 / 纯债,CNY,100,120.5,5,etf_exchange,导入测试1",
    "2026-06-15,买入,SPY,标普500ETF,海外权益指数,USD,2,600,1,etf_exchange,导入测试2",
    "坏日期行,买入,ERR,跳过,other,CNY,1,1,0,bond_a,bad",
  ].join("\n");
  const parsed = parseTransactionsCsv(csvText);
  assert.equal(parsed.transactions.length, 2);
  assert.equal(parsed.skipped, 1);
  const ledger = computeFifoLedger(parsed.transactions, { refDateIso: "2026-12-21" });
  assert.ok(ledger.summary.portfolioWeightedDuration > 5, "Weighted duration should reflect 30Y bond");
  assert.ok(ledger.summary.rateShock50bpPct < 0 && ledger.summary.rateShock50bpCny < 0);

  // 3. Decision Journal Time-Travel Hindsight Backfill
  const hs = computeJournalHindsight(
    { date: "2025-01-10", assetRef: "SPY", snapshot: { cn_temp: 20.0, cn_10y: 1.8 } },
    { temperatures: { CN: { score: 25.5 } }, bonds: { cn_curve: [{ tenor: "10Y", yield: 1.55 }] } },
    bars,
    "2025-06-01"
  );
  assert.equal(hs.cnTempDelta, 5.5);
  assert.equal(hs.cn10yDeltaBp, -25);
  assert.ok(hs.retToDatePct !== null && hs.ret30dPct !== null && hs.ret90dPct !== null);
  assert.equal(hs.ret180dPct, null); // only ~142 days elapsed, never fabricates 180D!

  // 4. Data Health Center 2.0 SLA Matrix
  const slaHtml = buildSlaMatrixHtml({
    latest_batch_id: "b105",
    updated_at: "2026-12-21T17:35:00+08:00",
    sla: {
      total_runs: 12,
      window_days: 30,
      avg_dual_match_pct: 100.0,
      modules: [{ id: "bonds", label: "中美国债曲线", usable_sla_pct: 100, strict_ok_pct: 100, latest_status: "ok", latest_as_of: "2026-12-21", recent_statuses: ["ok", "ok", "fallback"] }],
    },
  });
  assert.ok(slaHtml.includes("sla-dot-ok") && slaHtml.includes("sla-dot-fb") && slaHtml.includes("100.0%"));
});

test("V10.5 Service Worker activate purges stale legacy v4/v5/v9/v100 caches cleanly", async () => {
  const vm = await import("node:vm");
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const swText = fs.readFileSync(path.join(rootDir, "docs", "sw.js"), "utf8");
  const listeners = {};
  const existingCaches = new Set(["gfr-shell-v40", "gfr-data-v51", "gfr-shell-v90-wealth-1", "gfr-shell-v100-os-1", "unrelated-user-cache"]);
  const shellName = swText.match(/SHELL_CACHE\s*=\s*"([^"]+)"/)[1];
  const dataName = swText.match(/DATA_CACHE\s*=\s*"([^"]+)"/)[1];
  existingCaches.add(shellName);
  existingCaches.add(dataName);

  const ctx = {
    URL,
    Request: class FakeReq { constructor(u) { this.url = u; } },
    Response: { error: () => ({ error: true }) },
    caches: {
      keys: async () => [...existingCaches],
      delete: async (k) => existingCaches.delete(k),
      open: async () => ({ addAll: async () => {}, match: async () => null, put: async () => {} }),
    },
    self: {
      location: { origin: "https://135-github.github.io" },
      addEventListener(name, fn) { listeners[name] = fn; },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
  };
  vm.runInNewContext(swText, ctx);
  let waitPromise = null;
  listeners.activate({ waitUntil(p) { waitPromise = p; } });
  await waitPromise;
  assert.ok(existingCaches.has(shellName) && existingCaches.has(dataName), "Current caches retained");
  assert.ok(existingCaches.has("unrelated-user-cache"), "Non-GFR caches untouched");
  assert.ok(!existingCaches.has("gfr-shell-v40") && !existingCaches.has("gfr-shell-v100-os-1"), "Legacy GFR caches purged");
});

import { parseAdhocSymbol as parseSymbolPure, buildCustomSymbolSnippet as buildSnippetPure } from "../docs/js/symbol.js";
import { clearAnalyticsCache as clearDataCacheV11, loadMacroData as loadMacroV11, loadMarketData as loadMarketV11 } from "../docs/js/data.js";

test("V11.0 symbol.js is decoupled from explorerView/macroView and main.js enforces lean static imports + race guards", () => {
  assert.equal(parseSymbolPure("600519").symbol, "600519.SS");
  assert.equal(parseSymbolPure("00700").symbol, "0700.HK");
  assert.equal(JSON.parse(buildSnippetPure(parseSymbolPure("NVDA"), "NVIDIA")).symbol, "NVDA");

  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.doesNotMatch(mainSrc, /from "\.\/views\/explorerView\.js"/, "main.js must not statically import explorerView.js");
  assert.doesNotMatch(mainSrc, /from "\.\/views\/macroView\.js"/, "main.js must not statically import macroView.js");
  assert.match(mainSrc, /import\("\.\/views\/explorerView\.js"\)/, "explorerView.js must be dynamically lazy-loaded");
  assert.match(mainSrc, /detailLoadSeq/, "main.js must guard symbol detail loads with detailLoadSeq");
});

test("V11.0 data.js deduplicates concurrent in-flight loads and rejects stale cross-batch responses", async () => {
  const prevFetch = globalThis.fetch;
  const prevWin = globalThis.window;
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const baseLatest = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "latest.json"), "utf8"));
  const baseHistory = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "history.json"), "utf8"));
  const baseAnalytics = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "analytics.json"), "utf8"));
  let macroFetchCount = 0;
  let posFetchCount = 0;
  let resolveMacro = null;
  let resolvePos = null;
  let activeBatch = "b-v11-1";
  let activeTs = "2099-01-01T10:00:00+08:00";
  const makeResp = (obj) => ({ ok: true, status: 200, async json() { return obj; } });

  globalThis.window = { location: { protocol: "https:" } };
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("latest.json")) {
      return makeResp({ ...baseLatest, batch_id: activeBatch, meta: { ...baseLatest.meta, generated_at: activeTs } });
    }
    if (u.includes("history.json")) {
      return makeResp({ ...baseHistory, batch_id: activeBatch });
    }
    if (u.includes("analytics.json")) {
      return makeResp({ ...baseAnalytics, batch_id: activeBatch });
    }
    if (u.includes("macro.json")) {
      macroFetchCount += 1;
      const myBatch = activeBatch;
      return await new Promise((resolve) => {
        resolveMacro = () => resolve(makeResp({ batch_id: myBatch, kpis: [{ id: "net_liq" }], series: {}, sources: [] }));
      });
    }
    if (u.includes("positioning.json")) {
      posFetchCount += 1;
      const myBatch = activeBatch;
      return await new Promise((resolve) => {
        resolvePos = () => resolve(makeResp({ batch_id: myBatch, cot: { contracts: [] }, regimes: {} }));
      });
    }
    return { ok: false, status: 404, async json() { return {}; } };
  };

  const { loadPositioningData: loadPosV11 } = await import("../docs/js/data.js");
  try {
    const res1 = await loadMarketV11();
    assert.equal(res1.latest.batch_id, "b-v11-1");

    // 1. Two concurrent loadMacroData() calls share a single in-flight fetch
    const pA = loadMacroV11();
    const pB = loadMacroV11();
    assert.equal(macroFetchCount, 1, "Concurrent loadMacroData calls must be deduplicated");
    resolveMacro();
    const [mA, mB] = await Promise.all([pA, pB]);
    assert.equal(mA.batch_id, "b-v11-1");
    assert.equal(mB.batch_id, "b-v11-1");

    // 2. If batch advances while a slow positioning fetch is in flight, stale response is discarded
    const pStale = loadPosV11();
    assert.equal(posFetchCount, 1);
    activeBatch = "b-v11-2";
    activeTs = "2099-01-02T10:00:00+08:00";
    const res2 = await loadMarketV11();
    assert.equal(res2.latest.batch_id, "b-v11-2");
    resolvePos(); // resolves with b-v11-1 after batch moved to b-v11-2
    const staleVal = await pStale;
    assert.equal(staleVal, null, "Stale cross-batch response must be rejected");
  } finally {
    clearDataCacheV11();
    globalThis.fetch = prevFetch;
    globalThis.window = prevWin;
  }
});

import {
  RADAR_PRESETS,
  buildPriceLadder,
  buildTranchePlan,
  classifyRadarAsset,
  computeTechnicalSnapshot,
  evaluateInstrumentSetup,
  runSetupEventStudy,
  scanAllInstruments,
} from "../docs/js/signalScanner.js";
import { buildEventStudyHtml, buildPriceLadderSvg, buildRadarTableHtml } from "../docs/js/views/signalRadarView.js";
import { dailyChanges, coverageHTML, disclosureRows } from "../docs/js/dailyChanges.js";

function comparisonFixture() {
  const end = "2026-12-25", prior = "2026-12-24";
  const ids = Array.from({length:8},(_,i)=>String(510300+i));
  return {
    meta: {sources:{cn_etf:{as_of:end}}},
    global_markets: [
      {id:"GLD",as_of:prior,expected_close:prior,region:"commodity"},
      {id:"SPY",as_of:end,expected_close:end,region:"equity",data_source:"<bad>"},
      {id:"QQQ",as_of:end,expected_close:end,region:"equity"},
      {id:"DJI",as_of:prior,expected_close:end,region:"equity"},
    ],
    dashboard: {
      anchor:end, periods:{"1":{prior_end:prior}}, groups:{"核心宽基":ids},
      flows:Object.fromEntries(ids.map(id=>[id,{"1":[0,0.5]}])),
      returns:{
        GLD:{1:{start:"2026-12-23",pct:20}}, DJI:{1:{start:"2026-12-23",pct:-22}},
        SPY:{1:{start:prior,pct:-3}}, QQQ:{1:{start:prior,pct:1.5}}
      }
    },
    bonds:{spread_basis:{date:prior, bp:300}},
    cn_etfs:ids.map(id=>({id,code:id,exchange:"SSE",shares_yi:1,shares_as_of:end,flow_as_of:end,
      net_flow_yi:0,flow_audit:{previous:prior,method:"NAV"}}))
  };
}

test("V20 compares only eligible closes on the newest market date", () => {
  const d=comparisonFixture();
  const [row]=dailyChanges(d);
  assert.equal(row.url,"#/symbol/SPY");
  assert.equal(row.value,-3);
  assert.match(row.reason,/1\.50%/);
  assert.doesNotMatch(briefHTML(d),/<bad>|NaN|undefined/);
  d.dashboard.returns.SPY[1].pct=null;
  assert.equal(dailyChanges(d)[0].value,1.5);
  d.dashboard.returns.QQQ[1].pct=null;
  assert.equal(dailyChanges(d)[0].value,undefined);
});

test("V20 distinguishes zero flow from pending shares, stale dates and partial group coverage", () => {
  const d=comparisonFixture();
  assert.equal(disclosureRows(d).flows,8);
  assert.equal(dailyChanges(d)[1].value,-4);
  assert.match(coverageHTML(d),/已齐全/);
  d.cn_etfs[0].shares_as_of="2026-12-24";
  d.cn_etfs[1].flow_as_of="2026-12-24";
  d.cn_etfs[2].net_flow_yi=null;
  assert.equal(disclosureRows(d).shares,7);
  assert.equal(disclosureRows(d).flows,5);
  assert.match(coverageHTML(d),/待补齐 3 只/);
  assert.equal(dailyChanges(d)[1].value,undefined);
  assert.equal(dailyChanges(d)[1].title,"宽基申赎待补齐");
});

test("V20 handles previous disclosure, unmatched prior dates and duplicate members", () => {
  const d=comparisonFixture();
  d.meta.sources.cn_etf.as_of="2026-12-28";
  assert.equal(disclosureRows(d).flows,0);
  assert.equal(dailyChanges(d)[1].day,"2026-12-25");
  assert.match(dailyChanges(d)[1].reason,/12\/28 份额 0\/8/);
  d.cn_etfs[0].flow_audit.previous="2026-12-23";
  assert.equal(dailyChanges(d)[1].title,"宽基申赎 · 前期暂缺");
  d.dashboard.groups["核心宽基"][1]=d.cn_etfs[0].id;
  assert.equal(dailyChanges(d)[1].value,undefined);
});

test("V20 compares interest rate spreads on common observation dates before rounding", () => {
  const data=comparisonFixture();
  const history=[
    {date:"2026-12-22",cn_10y_yield:1.521,us_10y_yield:5.03},
    {date:"2026-12-23",cn_10y_yield:null,us_10y_yield:5.07},
    {date:"2026-12-24",cn_10y_yield:1.537,us_10y_yield:5.04},
    {date:"2026-12-25",cn_10y_yield:1.55,us_10y_yield:null},
  ];
  const spread=dailyChanges(data,history)[2];
  assert.equal(spread.start,"2026-12-22");
  assert.equal(spread.day,"2026-12-24");
  assert.equal(spread.value,-0.6);
  assert.equal(dailyChanges(data,history.slice(1))[2].value,undefined);
});

test("V20 Pages uses a single production entry shared by lazy views", () => {
  const docs=path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../docs");
  const shell=fs.readFileSync(path.join(docs,"index.html"),"utf8");
  assert.equal((shell.match(/data-deferred>/g)||[]).length,7);
  assert.doesNotMatch(shell,/id="(?:sec-detail-kline|sec-explorer-chart)"/);
  const entry = shell.match(/<script type="module" src="\.\/assets\/(main-[\w-]{8}\.js)"/)?.[1];
  assert.ok(entry && fs.existsSync(path.join(docs,"assets",entry)));
  assert.ok(shell.includes('rel="modulepreload" href="./assets/'+entry+'"'));
  assert.ok(!shell.includes('src="./assets/main.js"'));
  const worker = fs.readFileSync(path.join(docs,"sw.js"),"utf8");
  assert.ok(worker.includes("./assets/"+entry));
  assert.ok(worker.includes(shell.match(/href="(\.\/assets\/app\.css\?v=[a-f0-9]+)"/)[1]));
  const chunks=path.join(docs,"assets","chunks");
  const sources=fs.readdirSync(chunks).map(f=>fs.readFileSync(path.join(chunks,f),"utf8"));
  assert.ok(sources.some(s=>s.includes("../"+entry)));
  const chunk = name=>fs.readFileSync(path.join(chunks,fs.readdirSync(chunks).find(f=>f.startsWith(name+"-"))),"utf8");
  for (const [view,marker] of [["dailyStockView",".cp-scan"],["trustView",".trust-head"],["decisionView","#decision-center"],["sectionFinder",".finder-scopes"]]) {
    assert.ok(chunk(view).includes(marker),view+" includes its own styles");
    assert.ok(!chunk("studio-panel-styles").includes(marker));
  }
  assert.ok(chunk("symbolDetailView").includes("sec-detail-kline"));
  assert.ok(chunk("explorerView").includes("sec-explorer-chart"));
  assert.ok(!/studio-panel-styles/.test(chunk("dailyStockView")+chunk("trustView")));
  assert.ok(!sources.some(s=>s.includes("../main.js")));
  assert.match(shell,/V30\.1\.0/);
  assert.ok(fs.existsSync(path.join(docs,"assets","workers","quant.worker.js")));
});

test("Radar keeps exchange dates, distinct 1Y vs 3Y windows and live price bounds", () => {
  const item = { id: "SPY", price: 100, percentile_52w: 6 };
  assert.equal(evaluateInstrumentSetup(item, null).pct3y, null);
  const bars = Array.from({length:756}, (_,i) => [String(i),100,101,99,100]);
  const x = computeTechnicalSnapshot(bars.slice(1), 102);
  assert.equal(x.pct3y, null);
  assert.equal(x.q25_3y, null);
  assert.equal(x.dd52wPct, 0);
  assert.equal(x.pct52w, 100);
  assert.equal(computeTechnicalSnapshot(bars,98).pct3y, 0);
  assert.equal(computeTechnicalSnapshot(bars,98).pct52w, 0);
});

test("COT canonical codes, proxy labels and preset IDs survive resolution", async () => {
  const {resolveRules} = await import("../docs/js/signalScanner.js");
  for (const p of Object.values(RADAR_PRESETS)) assert.equal(resolveRules(p).eventMode, p.eventMode);
  const contracts = ["SPX","NDX","WTI"].map(id=>({id,latest:{percentile_3y:0,date:"2026-12-21"}}));
  for (const [id,code] of Object.entries({SPY:"SPX",513500:"SPX",QQQ:"NDX",513100:"NDX",BRENT:"WTI",DJI:"SPX"})) {
    const {cotInfo} = evaluateInstrumentSetup({id,price:100}, [], {positioning:{cot:{contracts}}});
    assert.equal(cotInfo.id, code);
    assert.equal(cotInfo.date, "2026-12-21");
    assert.equal(cotInfo.proxy, ["BRENT","DJI"].includes(id));
    assert.equal(cotInfo.pct3y, 0);
  }
});

test("Event studies exclude partial and broken drawdowns and count gains before rounding", () => {
  const bars = Array.from({length:190}, (_,i)=>[String(i),100,110,89,100+i*0.00001]);
  const run = () => runSetupEventStudy(bars, "overheat");
  const study = run();
  assert.equal(study.triggerCount, 6);
  assert.equal(study.horizons.d60.n, 4);
  assert.equal(study.horizons.d60.winRatePct, 100);
  assert.equal(study.horizons.d60.medianPct, 0);
  assert.equal(study.ddSampleCount, 4);
  assert.equal(study.recentEvents[0].maxDd60, null);
  bars[61][3] = null;
  assert.equal(run().ddSampleCount, 3);
  assert.equal(run().horizons.d60.n, 4);
  bars[61][4] = null;
  assert.ok((run().horizons.d60?.n ?? 0) < 4);
});

test("Allocation conserves cents for every tranche style", () => {
  const band = {price:10};
  const ladder = {tier1:band,tier2:band,tier3:band,currentPrice:10,digits:2};
  for (const style of ["equal","front","pyramid"]) {
    for (let cents=10000;cents<10100;cents++) {
      const plan = buildTranchePlan(ladder,cents/100,style);
      assert.equal(plan.rows.reduce((s,x)=>s+Math.round(x.amount * 100),0), cents);
    }
  }
});

test("Snapshot cache keeps indicators current across price and history changes", () => {
  const item = {id:"SPY",price:101};
  const bars = Array.from({length:320}, (_,i)=>[String(i),100,110,90,100]);
  const techCache = new WeakMap();
  for (const price of [100,100,103,99]) {
    const context = {rtQuote:{price}};
    assert.deepEqual(evaluateInstrumentSetup(item,bars,{...context,techCache}),evaluateInstrumentSetup(item,bars,context));
  }
  const updated = [...bars,["320",101,105,100,103]];
  assert.deepEqual(evaluateInstrumentSetup(item,updated,{techCache}),evaluateInstrumentSetup(item,updated));
});

test("Benchmark grid keeps true zero, null, per-exchange dates and escaped inputs apart", async () => {
  const {benchmarkGrid} = await import("../docs/js/marketDesk.js");
  const html = benchmarkGrid({global_markets:[{id:"SPY",as_of:"2026-12-24"}],
    dashboard:{returns:{SPY:{1:{pct:0,start:"<bad>"},20:{pct:-2}}}}});
  assert.match(html,/12\/24/);
  assert.match(html,/0\.00%/);
  assert.match(html,/—<\/td>/);
  assert.match(html,/−2\.00%/);
  assert.doesNotMatch(html,/<bad>/);
});

test("Malformed history IDs cannot silently select a different symbol", async () => {
  const {loadLongHistory} = await import("../docs/js/data.js");
  const fetch = globalThis.fetch;
  let requests = 0;
  try {
    globalThis.fetch = async () => { requests++; throw Error("unexpected"); };
    for (const name of ["S/PY","SPY?","../SPY","SP Y"]) {
      assert.equal(await loadSymbolHistory(name),null);
      assert.equal(await loadLongHistory(name),null);
    }
    assert.equal(requests,0);
  } finally { globalThis.fetch = fetch; }
});

test("V12.0 signalScanner computes strict price ladders, bond calibration, 5Y event study & tranche plan", () => {
  // Synthetic 420-bar series with clear pullback cycles + one unadjusted 100:1 split guard test
  const bars = [];
  let px = 100;
  const t0 = Date.parse("2024-01-02T00:00:00Z");
  for (let i = 0; i < 420; i++) {
    const d = new Date(t0 + i * 86400000).toISOString().slice(0, 10);
    // Create realistic oscillations with dips around bars 110, 230, 350 and current dip near end
    const wave = Math.sin(i / 18) * 0.015 + (i > 395 ? -0.014 : 0.0012);
    px = Math.max(40, px * (1 + wave));
    bars.push([d, px * 0.998, px * 1.012, px * 0.988, Number(px.toFixed(3)), 10000]);
  }

  const eqCls = classifyRadarAsset({ id: "SPY", region: "美股" });
  const bondCls = classifyRadarAsset({ id: "511010", category: "利率债" });
  assert.equal(eqCls.bucket, "us_eq");
  assert.equal(bondCls.bucket, "bond");
  assert.ok(bondCls.volScale < eqCls.volScale, "Bonds must use tighter calibrated volatility scale");

  const tech = computeTechnicalSnapshot(bars);
  assert.ok(tech && tech.barsCount === 420 && tech.rsi14 != null && tech.ma250 != null && tech.ema169 != null);

  const item = { id: "510300", name: "华泰柏瑞沪深300ETF", region: "A股", category: "大盘宽基", price: tech.price, flow_5d_yi: 25.4 };
  const ev = evaluateInstrumentSetup(item, bars, { latest: { temperatures: { CN: { score: 28 } } }, watchIds: new Set(["510300"]), heldIds: new Set(["510300"]) }, RADAR_PRESETS.balanced);
  assert.equal(ev.checks.length, 6);
  assert.ok(ev.isWatched && ev.isHeld);
  assert.ok(ev.ladder && ev.ladder.tier3.price < ev.ladder.tier2.price && ev.ladder.tier2.price < ev.ladder.tier1.price);
  assert.ok(ev.ladder.overheat.price > ev.ladder.tier1.price);
  assert.equal(ev.summaryLines.length, 2);

  // Staggered tranche plan: pyramid puts more weight at lower prices => lower blended average cost than equal
  const pyr = buildTranchePlan(ev.ladder, 30000, "pyramid");
  const eq = buildTranchePlan(ev.ladder, 30000, "equal");
  assert.equal(pyr.rows.length, 3);
  assert.ok(pyr.avgCost < eq.avgCost, `Pyramid avg (${pyr.avgCost}) should beat equal avg (${eq.avgCost})`);

  // 5Y Event study: cooldown prevents adjacent-day duplicate triggers
  const study = runSetupEventStudy(bars, "balanced", RADAR_PRESETS.balanced, item);
  assert.ok(study.triggerCount >= 1, "Synthetic cyclical series should trigger balanced study");
  for (let i = 1; i < study.recentEvents.length; i++) {
    const gapDays = (Date.parse(study.recentEvents[i - 1].date) - Date.parse(study.recentEvents[i].date)) / 86400000;
    assert.ok(gapDays >= 20, `Cooldown must enforce >=20 bars between events, got ${gapDays}d`);
  }

  // Scan ranking + pure SVG/HTML XSS safety
  const scan = scanAllInstruments(
    [item, { id: "VIX", name: "VIX <script>bad</script>", region: "美股", price: 16 }],
    { "510300": bars },
    { latest: { temperatures: { CN: { score: 28 } } } },
    RADAR_PRESETS.balanced
  );
  assert.equal(scan.results[0].id, "510300", "Investable target must rank above macro_ref anchor");
  assert.equal(scan.results[1].statusId, "macro_anchor");

  const ladderSvg = buildPriceLadderSvg(ev.ladder);
  assert.match(ladderSvg, /<svg class="v12-ladder-svg"/);
  const studyHtml = buildEventStudyHtml(study);
  assert.match(studyHtml, /v12-horizon-grid/);
  const tblHtml = buildRadarTableHtml(scan.results, "510300");
  assert.match(tblHtml, /v12-row-selected/);
  assert.doesNotMatch(tblHtml, /<script>/);

  // Verify zero first-paint bundle bloat: main.js must NOT statically import signalScanner/signalRadarView
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.doesNotMatch(mainSrc, /from "\.\/signalScanner\.js"/);
  assert.doesNotMatch(mainSrc, /from "\.\/views\/signalRadarView\.js"/);
  assert.match(mainSrc, /import\("\.\/views\/signalRadarView\.js"\)/);
});

import { decodeColumnarBars, summarizeDividends } from "../docs/js/columnar.js";
import { build13fHoldingsHtml, buildBerkshireCashSvg, buildQdiiPremiumHtml } from "../docs/js/views/institutionsView.js";

test("V13.0 columnar 15Y decoder, dividends, QDII premium guard, 13F views & zero first-paint bloat", () => {
  const shard = {
    v: 1,
    id: "510300",
    scale: 1000,
    d0: "2012-01-03",
    dt: [0, 1, 5],
    c: [1245, 20, 7],
    o: [-11, -17, -12],
    h: [11, 5, 8],
    l: [24, 8, 5],
    vol: [123456, 234567, 345678],
    divs: [["2025-12-20", 0.08], ["2026-06-20", 0.06], ["2026-12-18", 0.09]],
  };
  const bars = decodeColumnarBars(shard);
  assert.equal(bars.length, 3);
  assert.deepEqual(bars[0], ["2012-01-03", 1.234, 1.256, 1.21, 1.245, 123456]);
  assert.deepEqual(bars[2], ["2012-01-09", 1.26, 1.28, 1.255, 1.272, 345678]);

  const divSum = summarizeDividends(shard.divs, 4.0, "2026-12-23");
  assert.equal(divSum.count, 3);
  assert.equal(divSum.ttmSum, 0.15);
  assert.equal(divSum.ttmYieldPct, 3.75);

  // Bond maturity scale & QDII premium alert injection inside V12/V13 signalScanner
  assert.equal(classifyRadarAsset({ id: "511360" }).bucket, "bond");
  assert.ok(classifyRadarAsset({ id: "511360" }).volScale < 0.3);
  assert.equal(classifyRadarAsset({ id: "512480" }).bucket, "sector");
  assert.equal(classifyRadarAsset({ id: "513520" }).bucket, "qdii");
  const qdiiEv = evaluateInstrumentSetup(
    { id: "513520", name: "日经 225 ETF", region: "跨境", price: 1.5 },
    null,
    { latest: { qdii_monitor: { items: [{ id: "513520", premium_pct: 6.4, status_label: "高溢价警戒" }] } } }
  );
  assert.equal(qdiiEv.qdiiHighPremium, true);
  assert.match(qdiiEv.summaryLines[1], /高溢价警戒/);

  // Pure HTML/SVG views & XSS escaping
  const qdiiHtml = buildQdiiPremiumHtml({
    items: [{ id: "513100", name: "纳指 <script>x</script>", market_ref: "NDX", price: 1.65, nav: 1.54, nav_as_of: "2026-12-22", nav_lag_days: 1, premium_pct: 7.14, premium_pct_1y: 98, status_label: "高溢价警戒", status_level: "high" }],
  });
  assert.match(qdiiHtml, /v13-prem-high/);
  assert.doesNotMatch(qdiiHtml, /<script>/);

  const cashSvg = buildBerkshireCashSvg([
    { date: "2026-06-30", cash_b: 38.0, total_cash_tbills_b: 55.0, equity_b: 310.0, equity_assets_pct: 24.5 },
    { date: "2026-09-30", cash_b: 41.66, total_cash_tbills_b: 58.74, equity_b: 335.51, equity_assets_pct: 25.73 },
  ]);
  assert.match(cashSvg, /<svg class="v13-cash-svg/);

  const h13f = build13fHoldingsHtml({
    name: "伯克希尔 <img src=x>",
    manager: "巴菲特团队",
    report_date: "2026-09-30",
    filing_date: "2026-11-14",
    total_value_b: 304.2,
    holdings_count: 42,
    top_holdings: [{ cusip: "037833100", issuer: "APPLE INC", title: "COM", value_b: 60.5, weight_pct: 19.89, shares: 300000000, action: "REDUCED", action_cn: "减持", qoq_shares_pct: -10.2 }],
  });
  assert.match(h13f, /APPLE INC/);
  assert.doesNotMatch(h13f, /<img/);

  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  const detailSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "views", "symbolDetailView.js"), "utf8");
  assert.doesNotMatch(mainSrc, /from "\.\/columnar\.js"/);
  assert.doesNotMatch(detailSrc, /from "\.\.\/columnar\.js"/);
  assert.doesNotMatch(mainSrc, /from "\.\/views\/institutionsView\.js"/);
  assert.match(mainSrc, /import\("\.\/views\/institutionsView\.js"\)/);
  assert.match(detailSrc, /import\("\.\.\/columnar\.js"\)/);
});

import {
  PAYDAY_STORAGE_KEY,
  buildConfigFromLedger,
  buildPaydayCommitPayload,
  computePaydayExecutionPlan,
  normalizePaydayConfig,
  solveNonNegativeWaterfill,
} from "../docs/js/cashflowRouter.js";
import {
  buildDriftCompareSvg,
  buildPaydayTableHtml,
  buildTrimAdvisoryHtml,
} from "../docs/js/views/cashflowRouterView.js";
import { PERSONAL_STORAGE_KEYS as VAULT_KEYS_V14 } from "../docs/js/cryptoVault.js";

test("V14.0 Payday Cashflow Router: KKT water-filling, QDII guard, FIFO trim advisory, closed-loop commit & zero first-paint bloat", () => {
  // 1. Exact KKT non-negative water-filling optimality
  const deficits = [12000, -4000, 8000, -1000, 3000];
  const alloc = solveNonNegativeWaterfill(deficits, 10000);
  const sum = alloc.reduce((s, x) => s + x, 0);
  assert.ok(Math.abs(sum - 10000) < 0.02, `KKT allocation sum must equal 10000, got ${sum}`);
  assert.ok(alloc.every((x) => x >= 0), "All allocations must be non-negative");
  assert.equal(alloc[1], 0, "Overweight sleeve with negative deficit must receive 0");
  assert.equal(alloc[3], 0, "Overweight sleeve with negative deficit must receive 0");
  // Active set (indices 0, 2, 4): d = [12000, 8000, 3000]; with budget 10000 -> lambda = 5000 -> [7000, 3000, 0]
  assert.equal(alloc[0], 7000);
  assert.equal(alloc[2], 3000);
  assert.equal(alloc[4], 0);

  // 2. Full integration with real FIFO demo ledger + live QDII high-premium circuit breaker
  const demoTxs = buildDemoTransactions("2026-12-23");
  const ledger = computeFifoLedger(demoTxs, { refDateIso: "2026-12-23" });
  const fakeLatest = {
    batch_id: "b14_test",
    meta: { trade_date: "2026-12-23" },
    cn_etfs: [
      { id: "511360", name: "短融ETF", price: 112.5 },
      { id: "511010", name: "国债ETF", price: 141.2 },
      { id: "510300", name: "沪深300ETF", price: 4.15 },
      { id: "513500", name: "标普500ETF", price: 2.38 },
      { id: "518880", name: "黄金ETF", price: 10.5 },
    ],
    qdii_monitor: {
      items: [{ id: "513500", premium_pct: 10.32, status_label: "高溢价警戒" }],
    },
    temperatures: { CN: { score: 31.2 }, US: { score: 62.5 } },
    bonds: { cn_curve: [{ tenor: "10Y", yield: 1.72 }], us_curve: [{ tenor: "10Y", yield: 4.38 }] },
  };

  // 2A. QDII high-premium circuit breaker on fresh ledger (us_eq target 15% of 20000 = 3000 -> redirected to bond_short)
  const freshPlan = computePaydayExecutionPlan({
    ledger: computeFifoLedger([], { refDateIso: "2026-12-23" }),
    config: { amountCny: 20000, guardQdiiPremium: true, qdiiMaxPremPct: 3.5, parkCategory: "bond_short" },
    latest: fakeLatest,
    refDateIso: "2026-12-23",
  });
  const usRow = freshPlan.rows.find((r) => r.category === "us_eq");
  const parkRow = freshPlan.rows.find((r) => r.category === "bond_short");
  assert.equal(usRow.blocked, true);
  assert.equal(usRow.allocatedCny, 0);
  assert.equal(usRow.redirectedOutCny, 3000, "Blocked us_eq 15% allocation (3000) must be redirected");
  assert.equal(freshPlan.guardedCount, 1);
  assert.equal(parkRow.parkedInCny, 3000);
  assert.equal(parkRow.allocatedCny, 12000); // 45% (9000) + 3000 parked

  // 2B. Real FIFO demo ledger integration + FIFO overweight trim advisory
  const plan = computePaydayExecutionPlan({
    ledger,
    config: { amountCny: 20000, guardQdiiPremium: true, qdiiMaxPremPct: 3.5, parkCategory: "bond_short" },
    latest: fakeLatest,
    refDateIso: "2026-12-23",
  });

  assert.equal(plan.rows.length, 6);
  const totalAlloc = plan.rows.reduce((s, r) => s + r.allocatedCny, 0);
  assert.ok(Math.abs(totalAlloc - 20000) < 0.05, `Total allocated must match 20000, got ${totalAlloc}`);
  assert.equal(plan.afterTotalCny, Math.round((plan.currentTotalCny + 20000) * 100) / 100);
  assert.ok(plan.maxDriftAfterPct < plan.maxDriftBeforePct, "Zero-sell water-filling must reduce max portfolio drift");

  // Verify FIFO overweight trim advisory detects overweight bond_mid (> +5% band) & computes FIFO wait savings
  assert.equal(plan.zeroSellBalanced, false);
  const midTrim = plan.trimAdvisories.find((t) => t.category === "bond_mid");
  assert.ok(midTrim && midTrim.excessCny > 0 && midTrim.feeNowCny != null);

  // 3. Derive target config from FIFO ledger (normalizes to 100.0%)
  const fromLedgerCfg = buildConfigFromLedger(ledger, { amountCny: 8000 });
  const cfgSum = fromLedgerCfg.sleeves.reduce((s, x) => s + x.targetPct, 0);
  assert.ok(Math.abs(cfgSum - 100) <= 0.11, `Normalized sum must be 100%, got ${cfgSum}`);

  // 4. Closed-loop 1-click commit builder -> valid FIFO buy lots + sealed journal entry
  const commit = buildPaydayCommitPayload(plan, { latest: fakeLatest, dateIso: "2026-12-23" });
  assert.ok(commit.transactions.length >= 1);
  assert.ok(commit.transactions.every((t) => t.type === "buy" && t.shares > 0 && t.unitPrice > 0));
  assert.equal(commit.journalEntry.tag, "纪律执行");
  assert.equal(commit.journalEntry.snapshot.batch_id, "b14_test");
  assert.match(commit.journalEntry.thesis, /20000/);

  // 5. Pure SVG & HTML renderers + XSS protection + Vault whitelist + zero first-paint bloat
  const svgHtml = buildDriftCompareSvg(plan);
  assert.match(svgHtml, /<svg class="v14-drift-svg/);
  const tableHtml = buildPaydayTableHtml({
    ...plan,
    rows: plan.rows.map((r, i) => (i === 0 ? { ...r, symbolName: "<script>alert(1)</script>" } : r)),
  });
  assert.doesNotMatch(tableHtml, /<script>/);
  assert.match(tableHtml, /v14-pct-input/);
  const trimHtml = buildTrimAdvisoryHtml(plan);
  assert.match(trimHtml, /v14-trim-box/);

  assert.ok(VAULT_KEYS_V14.includes(PAYDAY_STORAGE_KEY), "Payday config key must be included in AES-256-GCM Vault backup");
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.doesNotMatch(mainSrc, /from "\.\/cashflowRouter\.js"/, "main.js must not statically import cashflowRouter.js");
  assert.doesNotMatch(mainSrc, /from "\.\/views\/cashflowRouterView\.js"/, "main.js must not statically import cashflowRouterView.js");
  assert.match(mainSrc, /import\("\.\/views\/cashflowRouterView\.js"\)/, "cashflowRouterView.js must be dynamically lazy-loaded");
});

import {
  STRATEGY_STORAGE_KEY,
  buildSentinelRuleExport,
  runSensitivityGrid,
  runStrategyBacktest,
  runWalkForwardValidation,
  sanitizeBarsForBacktest,
} from "../docs/js/strategyLab.js";
import {
  buildCompareMetricsHtml,
  buildEquityCompareSvg,
  buildPlateauHeatmapSvg,
  buildWalkForwardTableHtml,
} from "../docs/js/views/strategyLabView.js";

test("V15.0 No-Code 15Y Strategy Studio: zero look-ahead backtest, split guard, FX+div attribution, 2D plateau, Walk-Forward OOS & zero first-paint bloat", () => {
  // Build deterministic 10-year (2500 trading day) cyclical price series + FX series + dividends + 1 unadjusted 2:1 split jump
  const bars = [];
  const fxBars = [];
  const divs = [];
  let px = 100;
  let fx = 6.5;
  const t0 = Date.UTC(2016, 0, 4);
  for (let i = 0; i < 2500; i++) {
    const dt = new Date(t0 + Math.floor((i * 7) / 5) * 86400000);
    const iso = dt.toISOString().slice(0, 10);
    // Cyclical drift + pullbacks
    const cyc = Math.sin(i / 75) * 0.0085 + 0.00028;
    px = Math.max(10, px * (1 + cyc));
    fx = 6.5 + (i / 2500) * 0.7; // 6.5 -> 7.2 (+10.77% USD appreciation)
    const rawPx = i >= 1200 ? px * 0.5 : px; // inject unadjusted 2:1 split at i=1200!
    bars.push([iso, rawPx * 0.998, rawPx * 1.006, rawPx * 0.994, rawPx, 100000]);
    fxBars.push([iso, fx, fx, fx, fx, 0]);
    if (i > 0 && i % 250 === 0) divs.push([iso, rawPx * 0.02]);
  }

  // 1. Split jump sanitizer adjusts history seamlessly
  const clean = sanitizeBarsForBacktest(bars);
  assert.equal(clean._splitAdjustedCount, 1, "Must detect and neutralize the 2:1 unadjusted split jump");
  const jumpRatio = clean[1200][4] / clean[1199][4];
  assert.ok(jumpRatio > 0.9 && jumpRatio < 1.1, `Split jump must be continuous after sanitization, got ratio ${jumpRatio}`);

  // 2. Full backtest with dividends reinvested & USD/CNY FX attribution
  const cfg = {
    symbol: "SPY",
    mode: "smart_dca",
    combinator: "AND",
    horizonYears: 10,
    initialCapital: 100000,
    monthlyCash: 5000,
    useDrawdown: true,
    ddThreshPct: 8,
    useRsi: true,
    rsiThresh: 42,
    reinvestDivs: true,
    useOverheatExit: true,
    overheatRsi: 72,
    overheatMaPct: 12,
  };
  const bt = runStrategyBacktest(bars, cfg, { divs, fxBars, currency: "USD" });
  assert.equal(bt.error, null);
  assert.ok(bt.strategy.buyCount >= 2, "Strategy should trigger multiple value buys across cycles");
  assert.ok(bt.strategy.dividendsReinvested > 0, "Dividends must be reinvested");
  assert.ok(bt.fxAttribution && bt.fxAttribution.fxReturnPct > 5, "USD/CNY FX attribution must capture USD gain");
  assert.ok(bt.series.dates.length > 50 && bt.series.dates.length <= 425);

  // 3. Anti-Overfit #1: 5x5 2D Parameter Sensitivity Plateau Heatmap
  const grid = runSensitivityGrid(bars, cfg, { divs });
  assert.equal(grid.error, null);
  assert.equal(grid.cells.length, 5);
  assert.equal(grid.cells[0].length, 5);
  assert.equal(grid.totalCells, 25);
  assert.ok(grid.stabilityScore >= 0 && grid.stabilityScore <= 100);
  assert.ok(grid.verdict && ["ok", "warn", "err"].includes(grid.verdict.level));

  // 4. Anti-Overfit #2: Rolling Walk-Forward OOS validation (3Y Train -> 1Y Test)
  const wf = runWalkForwardValidation(bars, cfg, { divs });
  assert.equal(wf.error, null);
  assert.ok(wf.foldCount >= 5, `Expected >= 5 rolling OOS folds on 10Y series, got ${wf.foldCount}`);
  assert.ok(wf.oosWinRatePct >= 0 && wf.oosWinRatePct <= 100);
  // Ensure strict chronological separation (train end < test start)
  assert.ok(wf.folds.every((f) => f.trainPeriod.split(" ~ ")[1] <= f.testPeriod.split(" ~ ")[0]));

  // 5. Web Worker job entrypoint executes all 3 engines identically
  const workerJob = executeQuantJob("strategy_lab", { bars, divs, fxBars, currency: "USD", config: cfg });
  assert.equal(workerJob.engine, "worker");
  assert.equal(workerJob.backtest.strategy.finalValue, bt.strategy.finalValue);
  assert.equal(workerJob.plateau.stabilityScore, grid.stabilityScore);
  assert.equal(workerJob.walkForward.foldCount, wf.foldCount);

  // 6. Sentinel JSON export + SVG/HTML view builders + XSS safety + Vault whitelist + zero first-paint bloat
  const exported = buildSentinelRuleExport(cfg, { global_markets: [{ id: "SPY" }] });
  assert.equal(exported.symbol, "SPY");
  assert.ok(exported.rules.length >= 2);
  assert.match(buildEquityCompareSvg(bt), /<svg class="v15-equity-svg/);
  assert.match(buildPlateauHeatmapSvg(grid), /<svg class="v15-plateau-svg/);
  assert.match(buildCompareMetricsHtml(bt), /USD\/CNY 三维归因/);
  const wfHtml = buildWalkForwardTableHtml({
    ...wf,
    folds: wf.folds.map((f, idx) => (idx === 0 ? { ...f, chosenParams: "<script>xss</script>" } : f)),
  });
  assert.doesNotMatch(wfHtml, /<script>/);

  assert.ok(VAULT_KEYS_V14.includes(STRATEGY_STORAGE_KEY), "Strategy Lab config must be in AES-256-GCM Vault whitelist");
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.doesNotMatch(mainSrc, /from "\.\/strategyLab\.js"/, "main.js must not statically import strategyLab.js");
  assert.doesNotMatch(mainSrc, /from "\.\/views\/strategyLabView\.js"/, "main.js must not statically import strategyLabView.js");
  assert.match(mainSrc, /import\("\.\/views\/strategyLabView\.js"\)/, "strategyLabView.js must be dynamically lazy-loaded");
});

import {
  computeVrvpProfile,
  extractSymbolPositionOverlay,
  filterMacroMilestones,
  render4DOverlaysSvg,
} from "../docs/js/chartOverlays.js";
import {
  WAR_ROOM_SCENARIOS,
  computeMacroShockImpact,
} from "../docs/js/macroWarRoom.js";
import {
  buildShockWaterfallSvg,
  buildWarRoomTableHtml,
} from "../docs/js/views/macroWarRoomView.js";

test("V16.0 60fps 4D K-line overlays (VRVP, FIFO cost, V12 ladder, macro pins) & Macro Shock War Room", () => {
  // 1. VRVP profile math
  const sampleBars = [];
  for (let i = 0; i < 60; i++) {
    const px = 100 + Math.sin(i / 6) * 8;
    const vol = i >= 20 && i <= 35 ? 900000 : 200000;
    sampleBars.push([`2024-09-${String((i % 28) + 1).padStart(2, "0")}`, px - 0.5, px + 1.2, px - 1.1, px + 0.4, vol]);
  }
  const vrvp = computeVrvpProfile(sampleBars, 20);
  assert.ok(vrvp && vrvp.bins.length === 20);
  assert.ok(vrvp.vaLow <= vrvp.pocPrice && vrvp.pocPrice <= vrvp.vaHigh);
  const sumBinVol = vrvp.bins.reduce((s, b) => s + b.totalVol, 0);
  assert.ok(Math.abs(sumBinVol - vrvp.totalVol) < 1e-3);

  // 2. FIFO local position overlay with partial sell
  const txs = [
    { date: "2024-09-05", type: "buy", symbol: "510300", shares: 1000, unitPrice: 3.5, fee: 0 },
    { date: "2024-09-18", type: "buy", symbol: "510300", shares: 1000, unitPrice: 4.1, fee: 0 },
    { date: "2024-09-25", type: "sell", symbol: "510300", shares: 500, unitPrice: 4.3, fee: 0 },
  ];
  const posOv = extractSymbolPositionOverlay("510300", txs, 4.2);
  assert.equal(posOv.openShares, 1500);
  // FIFO removes 500 @ 3.5 -> remaining 500 @ 3.5 + 1000 @ 4.1 -> avg = (1750 + 4100)/1500 = 3.9000
  assert.equal(posOv.avgCost, 3.9);
  assert.equal(posOv.markers.length, 3);
  assert.ok(posOv.unrealizedPct > 7);

  // 3. Macro milestones & 4D SVG overlay rendering
  const pins = filterMacroMilestones("2024-01-01", "2024-12-31");
  assert.ok(pins.some((p) => p.date === "2024-09-18") && pins.some((p) => p.date === "2024-09-24"));
  const svg4d = render4DOverlaysSvg({
    vrvp,
    showVrvp: true,
    positionOverlay: posOv,
    showPosition: true,
    ladderLevels: { tier1: { price: 98 }, tier2: { price: 95 }, tier3: { price: 92 }, overheat: { price: 109 } },
    showLadder: true,
    milestones: pins,
    showMilestones: true,
    dates: ["2024-09-01", "2024-09-18", "2024-09-24", "2024-09-30"],
    xPositions: [20, 200, 400, 600],
    yOf: (v) => 200 - v,
    pad: { top: 20, right: 60, bottom: 26, left: 10 },
    W: 820,
    cw: 750,
    ch: 250,
    dec: 2,
  });
  assert.match(svg4d, /筹码峰值 POC/);
  assert.match(svg4d, /一档支撑/);
  assert.match(svg4d, /FOMC/);
  assert.match(svg4d, /PBOC/);

  // 4. Macro Shock War Room pricing: recession bonds/gold hedge vs equity drag, and zero baseline
  const zeroRes = computeMacroShockImpact([], WAR_ROOM_SCENARIOS.reset_zero.shocks);
  assert.equal(zeroRes.usingReference, true);
  assert.equal(zeroRes.totalDeltaCny, 0);

  const recRes = computeMacroShockImpact([], WAR_ROOM_SCENARIOS.us_recession.shocks);
  const bondMid = recRes.items.find((x) => x.category === "bond_mid");
  const goldItem = recRes.items.find((x) => x.category === "gold");
  const eqItem = recRes.items.find((x) => x.category === "us_eq");
  assert.ok(bondMid.deltaCny > 0, "Bonds must rally when rates drop in recession");
  assert.ok(goldItem.deltaCny > 0, "Gold must hedge during real-rate drop + equity crash");
  assert.ok(eqItem.deltaCny < 0, "Equities must decline under -25% ERP shock");
  assert.ok(recRes.bestHedge && recRes.bestHedge.deltaCny > 0);
  assert.ok(recRes.worstDrag && recRes.worstDrag.deltaCny < 0);

  // 5. Pure SVG/HTML builders + XSS protection + zero first-paint bloat
  assert.match(buildShockWaterfallSvg(recRes), /<svg class="v16-war-svg/);
  const xssTable = buildWarRoomTableHtml({
    ...recRes,
    items: recRes.items.map((x, i) => (i === 0 ? { ...x, name: "<img onerror=1>" } : x)),
  });
  assert.doesNotMatch(xssTable, /<img/);
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.doesNotMatch(mainSrc, /from "\.\/macroWarRoom\.js"/, "main.js must not statically import macroWarRoom.js");
  assert.doesNotMatch(mainSrc, /from "\.\/views\/macroWarRoomView\.js"/, "main.js must not statically import macroWarRoomView.js");
  assert.match(mainSrc, /import\("\.\/views\/macroWarRoomView\.js"\)/, "macroWarRoomView.js must be dynamically lazy-loaded");
});

import { mergePersonalRecordsCrdt, restoreLocalPersonalData as restoreVaultV17 } from "../docs/js/cryptoVault.js";
import {
  SAMPLE_BROKER_STATEMENT,
  dedupeParsedTransactions,
  parseBrokerStatement,
} from "../docs/js/statementParser.js";
import {
  LIFE_PLAN_STORAGE_KEY,
  runLifecycleSimulation,
} from "../docs/js/lifePlanner.js";
import {
  buildLifeFanSvg,
  buildStatementPreviewHtml,
  buildSwrBarSvg,
} from "../docs/js/views/lifePlannerView.js";

test("V17.0 Sovereign Ledger: CRDT conflict-free Vault 2.0 merge, local statement parser & dedupe, Lifecycle FIRE/SWR Monte Carlo & zero first-paint bloat", () => {
  // 1. CRDT conflict-free 3-way merge across mobile + desktop edits
  const desktopPayload = {
    schema: "gfr-personal-v1",
    exported_at: "2026-12-23T08:00:00Z",
    keys: {
      gfr_wealth_lots_v1: JSON.stringify([
        { id: "lot_shared", date: "2026-01-10", type: "buy", symbol: "510300", shares: 100, unitPrice: 4.0, updated_at: "2026-12-22T10:00:00Z" },
        { id: "lot_desktop", date: "2026-12-20", type: "buy", symbol: "511360", shares: 50, unitPrice: 114.0 },
      ]),
      gfr_wealth_journal_v1: JSON.stringify([{ id: "j_desk", date: "2026-12-20", title: "电脑复盘" }]),
      gfr_v3_watchlist: JSON.stringify(["510300", "SPY"]),
    },
  };
  const mobilePayload = {
    schema: "gfr-personal-v1",
    exported_at: "2026-12-23T09:00:00Z",
    keys: {
      gfr_wealth_lots_v1: JSON.stringify([
        { id: "lot_shared", date: "2026-01-10", type: "buy", symbol: "510300", shares: 100, unitPrice: 4.0, note: "手机补备注", updated_at: "2026-12-23T08:30:00Z" },
        { id: "lot_mobile", date: "2026-12-23", type: "buy", symbol: "518880", shares: 200, unitPrice: 10.2 },
      ]),
      gfr_wealth_journal_v1: JSON.stringify([{ id: "j_mob", date: "2026-12-23", title: "手机通勤记录" }]),
      gfr_v3_watchlist: JSON.stringify(["SPY", "GLD"]),
    },
  };
  const merged = mergePersonalRecordsCrdt(desktopPayload, mobilePayload);
  const mLots = JSON.parse(merged.payload.keys.gfr_wealth_lots_v1);
  const mJrn = JSON.parse(merged.payload.keys.gfr_wealth_journal_v1);
  const mWatch = JSON.parse(merged.payload.keys.gfr_v3_watchlist);
  assert.equal(mLots.length, 3, "Both desktop and mobile lots must be preserved");
  assert.equal(mLots.find((x) => x.id === "lot_shared").note, "手机补备注", "Newer timestamp edit must win conflict");
  assert.equal(mJrn.length, 2, "Both journals must be preserved");
  assert.deepEqual(mWatch, ["510300", "SPY", "GLD"]);
  assert.equal(merged.stats.addedLots, 1);
  assert.equal(merged.stats.addedJournals, 1);
  assert.equal(merged.stats.conflictsResolved, 1);

  // Test restoreLocalPersonalData(..., "crdt") on in-memory mock Storage
  const mem = new Map(Object.entries(desktopPayload.keys));
  const mockStore = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const restRes = restoreVaultV17(mobilePayload, mockStore, "crdt");
  assert.equal(restRes.mode, "crdt");
  assert.equal(JSON.parse(mockStore.getItem("gfr_wealth_lots_v1")).length, 3);

  // 2. Zero-upload Chinese broker & OTC fund statement parser + deduplication
  const withPreamble = "账户交割单导出 2026-12-23\n\n" + SAMPLE_BROKER_STATEMENT;
  const parsed = parseBrokerStatement(withPreamble);
  assert.equal(parsed.formatLabel, "券商场内交割单");
  assert.equal(parsed.transactions.length, 5);
  assert.equal(parsed.transactions[0].category, "cn_eq");
  assert.equal(parsed.transactions[1].category, "bond_short");
  assert.equal(parsed.transactions[2].category, "gold");
  assert.equal(parsed.transactions[4].type, "reinvest");

  const tsvFund = "确认日期\t基金代码\t基金名称\t业务类型\t确认份额\t确认净值\t手续费\n20260512\t012345\t示例纯债A\t申购\t5000\t1.1200\t5.00";
  const parsedTsv = parseBrokerStatement(tsvFund);
  assert.equal(parsedTsv.formatLabel, "公募基金对账单");
  assert.equal(parsedTsv.transactions[0].date, "2026-05-12");
  assert.equal(parsedTsv.transactions[0].category, "bond_mid");

  const dd1 = dedupeParsedTransactions(parsed.transactions, []);
  assert.equal(dd1.unique.length, 5);
  const dd2 = dedupeParsedTransactions(parsed.transactions, dd1.unique);
  assert.equal(dd2.unique.length, 0);
  assert.equal(dd2.duplicateCount, 5);

  // 3. Lifecycle Cashflow & FIRE / SWR Monte Carlo (via Web Worker entrypoint)
  const lifeRes = executeQuantJob("life_swr", {
    currentAge: 30,
    retireAge: 52,
    horizonAge: 85,
    currentAssetsCny: 300000,
    monthlySaveCny: 8000,
    annualRetireSpendCny: 120000,
    inflationPct: 2.2,
    profileId: "balanced_30_70",
    simulations: 600,
    seed: 20261223,
  });
  assert.equal(lifeRes.ages.length, 56);
  assert.ok(lifeRes.bands.p10.every((v, i) => v <= lifeRes.bands.p50[i] && lifeRes.bands.p50[i] <= lifeRes.bands.p90[i]));
  assert.equal(lifeRes.swrMatrix.length, 6);
  assert.ok(lifeRes.swrMatrix[0].survivalPct >= lifeRes.swrMatrix[5].survivalPct, "Lower SWR must have >= higher SWR survival");
  assert.ok(lifeRes.summary.fireTargetCny > 0);
  // Deterministic reproducibility
  const lifeRes2 = runLifecycleSimulation({ currentAge: 30, retireAge: 52, horizonAge: 85, currentAssetsCny: 300000, monthlySaveCny: 8000, annualRetireSpendCny: 120000, inflationPct: 2.2, profileId: "balanced_30_70", simulations: 600, seed: 20261223 });
  assert.equal(lifeRes2.summary.retireMedianCny, lifeRes.summary.retireMedianCny);

  // 4. Pure SVG/HTML builders + XSS protection + Vault whitelist + zero first-paint bloat
  assert.match(buildLifeFanSvg(lifeRes), /<svg class="v17-life-svg/);
  assert.match(buildSwrBarSvg(lifeRes), /<svg class="v17-swr-svg/);
  const xssPrev = buildStatementPreviewHtml(
    { formatLabel: "<script>x</script>", transactions: [{ date: "2026-01-01", name: "<img src=x>", symbol: "510300", type: "buy", category: "cn_eq", shares: 10, unitPrice: 4, fee: 0, note: "" }], skipped: 0 },
    { unique: [{ date: "2026-01-01", name: "<img src=x>", symbol: "510300", type: "buy", category: "cn_eq", shares: 10, unitPrice: 4, fee: 0, note: "" }], duplicateCount: 0 }
  );
  assert.doesNotMatch(xssPrev, /<script>|<img/);

  assert.ok(VAULT_KEYS_V14.includes(LIFE_PLAN_STORAGE_KEY), "Life plan key must be in AES-256-GCM Vault whitelist");
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.doesNotMatch(mainSrc, /from "\.\/lifePlanner\.js"/);
  assert.doesNotMatch(mainSrc, /from "\.\/statementParser\.js"/);
  assert.doesNotMatch(mainSrc, /from "\.\/views\/lifePlannerView\.js"/);
  assert.match(mainSrc, /import\("\.\/views\/lifePlannerView\.js"\)/);
});

import { generateIcDebate } from "../docs/js/copilotEngine.js";
import { buildIcDebateHtml } from "../docs/js/views/sentinelCopilotView.js";
import { generatePrivateAnnualReportHtml } from "../docs/js/annualReport.js";

test("V18.0 3-Seat Grounded IC Committee, Print-Ready Private Annual Report, Worker v3.0 ETag 304 & zero first-paint bloat", async () => {
  // 1. 3-Seat Virtual IC Committee with live QDII premium fact + strict [D#] audit
  const fakeLatest = {
    batch_id: "b18_ic",
    meta: { trade_date: "2026-12-23" },
    temperatures: { CN: { score: 24.5, zone_label: "偏冷区" }, US: { score: 63.1, zone_label: "中性偏暖" }, HK: { score: 31.0, zone_label: "偏冷区" } },
    bonds: {
      cn_curve: [{ tenor: "10Y", yield: 1.52, change_bp: -1.5, as_of: "2026-12-23" }],
      us_curve: [{ tenor: "10Y", yield: 4.58, change_bp: 2.0, as_of: "2026-12-22" }],
      spreads: { us_cn_10y_bp: 306, spread_date: "2026-12-22" },
    },
    overview: { cn_etf_total_net_flow_yi: 42.5 },
    qdii_monitor: { items: [{ id: "513100", premium_pct: 18.6, status_label: "高溢价警戒", nav_as_of: "2026-12-22" }] },
  };
  const pkt = buildGroundedContextPacket({
    latest: fakeLatest,
    macro: { series: { us_net_liquidity: { latest: { net_liq_t: 6.12, delta_4w_b: -45, date: "2026-12-18" } }, us_real_yields: { latest: { real_10y: 2.15, breakeven_10y: 2.35, date: "2026-12-22" } } } },
    wealthSummary: { totalMarketValueCny: 228000, equityPct: 26.5, bondPct: 63.5, goldPct: 10.0, topAssetPct: 44.0 },
  });
  assert.ok(pkt.facts.some((f) => f.key === "qdii_max_prem"), "QDII max premium must be grounded in fact packet");

  const debate = generateIcDebate(pkt, "2027 跨市场股债金配置体检");
  assert.equal(debate.seats.length, 3);
  assert.deepEqual(debate.seats.map((s) => s.id), ["macro", "risk", "charter"]);
  const aud = auditCopilotResponse(debate.markdown, pkt);
  assert.ok(aud.verifiedCount >= 4 && aud.unknownIds.length === 0 && aud.compliant, "IC debate must pass strict citation & neutrality audit");

  const icHtml = buildIcDebateHtml({ ...debate, topic: "<script>xss</script>" });
  assert.doesNotMatch(icHtml, /<script>/);
  assert.match(icHtml, /v18-seat-macro/);
  assert.match(icHtml, /v18-seat-risk/);
  assert.match(icHtml, /v18-seat-charter/);

  // 2. Print-Ready Private Annual Asset Health Report (zero-CDN, XSS-safe)
  const demoTxs = buildDemoTransactions("2026-12-23");
  const ledger = computeFifoLedger(demoTxs, { refDateIso: "2026-12-23" });
  const ipsRep = evaluateIpsGuardrails(ledger);
  const rptHtml = generatePrivateAnnualReportHtml({
    ledger,
    ipsReport: ipsRep,
    journalEntries: [{ date: "2026-12-23", title: "年终复盘 <img src=x>", tag: "纪律执行", thesis: "严格按IPS执行", snapshot: { batch_id: "b18_ic", cn_temp: 24.5 } }],
    latest: fakeLatest,
    todayIso: "2026-12-23",
  });
  assert.match(rptHtml, /@media print/);
  assert.match(rptHtml, /window\.print\(\)/);
  assert.match(rptHtml, /资产大类穿透 X-Ray/);
  assert.match(rptHtml, /个人投资宪章 \(IPS\) 护栏合规体检/);
  assert.doesNotMatch(rptHtml, /<img/);
  assert.doesNotMatch(rptHtml, /https?:\/\//, "Private report must be 100% zero-CDN offline HTML");

  // 3. Cloudflare Worker v3.0: /api/health v3.0.0 + ETag & 304 Not Modified
  const workerMod = await import("../worker/index.js");
  const healthResp = await workerMod.default.fetch(new Request("https://radar.test/api/health"), {}, { waitUntil() {} });
  const healthJson = await healthResp.json();
  assert.equal(healthJson.version, "3.0.0");
  assert.ok(healthJson.features.includes("etag-304") && healthJson.features.includes("circuit-breaker"));

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        chart: {
          result: [{ meta: { regularMarketPrice: 605.1, chartPreviousClose: 600.0, currency: "USD", regularMarketTime: 1734950000, exchangeTimezoneName: "America/New_York" }, timestamp: [1734950000], indicators: { quote: [{ close: [605.1] }] } }],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  try {
    const q1 = await workerMod.default.fetch(
      new Request("https://radar.test/api/quotes?symbols=SPY", { headers: { Origin: "https://135-github.github.io" } }),
      {},
      { waitUntil() {} }
    );
    assert.equal(q1.status, 200);
    const etag = q1.headers.get("ETag");
    assert.ok(etag && etag.startsWith('W/"'), "Worker v3.0 must emit weak ETag header");

    const q2 = await workerMod.default.fetch(
      new Request("https://radar.test/api/quotes?symbols=SPY", {
        headers: { Origin: "https://135-github.github.io", "If-None-Match": etag },
      }),
      {},
      { waitUntil() {} }
    );
    assert.equal(q2.status, 304, "Worker v3.0 must return 304 Not Modified on matching If-None-Match ETag");
  } finally {
    globalThis.fetch = origFetch;
  }

  // 4. Zero first-paint bloat & jsconfig governance file present
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.doesNotMatch(mainSrc, /from "\.\/annualReport\.js"/, "main.js must not statically import annualReport.js");
  assert.ok(fs.existsSync(path.join(rootDir, "jsconfig.json")), "jsconfig.json must exist");
});

test("Typography assets are local and light/dark panel text stays legible", () => {
  const docs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../docs");
  const css = fs.readFileSync(path.join(docs,"styles.css"), "utf8");
  const colors = selector => Object.fromEntries([...css.split(selector)[1].split("}")[0]
    .matchAll(/--([\w-]+):\s*#([0-9a-f]{6});/gi)].map(m => [m[1],m[2]]));
  function luminance(hex) {
    return hex.match(/../g).reduce((sum,c,i) => {
      const v=parseInt(c,16)/255;
      return sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    },.05);
  }
  for (const theme of [":root {",'html[data-theme="light"] {']) {
    const palette=colors(theme);
    for (const key of ["text","text-sec","text-dim","accent","metal","green","red","btn-primary-ink"]) {
      const a=luminance(palette[key]);
      const b=luminance(palette[key==="btn-primary-ink"?"accent":"panel"]);
      assert.ok(Math.max(a,b)/Math.min(a,b)>=4.5, theme+" "+key);
    }
  }
  for (const file of ["display-core.woff2","display-research.woff2"]) {
    assert.ok(css.includes('./art/'+file));
    const font=fs.readFileSync(path.join(docs,"art",file));
    assert.equal(font.subarray(0,4).toString(),"wOF2");
  }
  assert.match(fs.readFileSync(path.join(docs,"art/OFL.txt"),"utf8"),/SIL OPEN FONT LICENSE/);
});

test("Editorial palette, single-line clock, chart collision guards and report", async () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const css = fs.readFileSync(path.join(rootDir, "docs", "styles.css"), "utf8");
  assert.match(css, /:root\s*\{[^}]*--accent:\s*#e7ca93/, "Gold accent on the dark theme");
  assert.match(css, /html\[data-theme="light"\]\s*\{[^}]*--bg:\s*#f6f4ee/, "Warm neutral canvas on the light theme");
  assert.match(css, /\.clock-inner[\s\S]*flex-wrap:\s*nowrap/, "Market clock bar must stay single-line");
  assert.doesNotMatch(css, /#F0B90B|#F6465D|#0ECB81/i, "styles.css must not contain legacy neon hex colors");

  // Chart 4D overlay collision guards: tightly clustered milestones must suppress overlapping labels
  const { render4DOverlaysSvg } = await import("../docs/js/chartOverlays.js");
  const denseDates = ["2024-09-18", "2024-09-24", "2024-11-07", "2024-12-18"];
  const tightXs = [100, 108, 114, 120];
  const overlaySvg = render4DOverlaysSvg({
    vrvp: { pocPrice: 4.0 },
    showVrvp: true,
    positionOverlay: { avgCost: 4.01, unrealizedPct: 1.5, markers: [] },
    showPosition: true,
    ladderLevels: {
      overheat: { price: 4.2 },
      tier1: { price: 3.9 },
      tier2: { price: 3.89 },
      tier3: { price: 3.88 },
    },
    showLadder: true,
    milestones: [
      { date: "2024-09-18", tag: "FOMC", title: "A", region: "US" },
      { date: "2024-09-24", tag: "PBOC", title: "B", region: "CN" },
      { date: "2024-11-07", tag: "FOMC", title: "C", region: "US" },
      { date: "2024-12-18", tag: "FOMC", title: "D", region: "US" },
    ],
    showMilestones: true,
    dates: denseDates,
    xPositions: tightXs,
    yOf: (p) => 200 - (p - 3.5) * 150,
    pad: { top: 20, right: 60, bottom: 20, left: 40 },
    W: 700,
    cw: 600,
    ch: 240,
    dec: 3,
  });
  const pinMatches = overlaySvg.match(/class="v16-milestone-pin"/g) || [];
  const msTextMatches = overlaySvg.match(/font-size="8\.3"/g) || [];
  assert.equal(pinMatches.length, 4, "All 4 milestone diamonds with hover titles should remain rendered");
  assert.ok(msTextMatches.length <= 2, "Tightly clustered milestones must suppress overlapping text tags");
  // Ladder pill vertical separation check
  const ladderYs = [...overlaySvg.matchAll(/y="([\d.]+)" text-anchor="end"/g)].map((m) => Number(m[1]));
  assert.equal(ladderYs.length, 4);
  for (let i = 1; i < ladderYs.length; i++) {
    assert.ok(ladderYs[i] - ladderYs[i - 1] >= 15.5, `Ladder labels must maintain >=16px vertical clearance (${ladderYs})`);
  }

  // Lifecycle SWR fan chart X-axis anti-collision check (ages 30..85 must not render colliding 84岁 + 85岁)
  const { buildLifeFanSvg } = await import("../docs/js/views/lifePlannerView.js");
  const { runLifecycleSimulation } = await import("../docs/js/lifePlanner.js");
  const mc = runLifecycleSimulation({ currentAge: 30, retireAge: 52, endAge: 85, simulations: 120 });
  const fanSvg = buildLifeFanSvg(mc);
  assert.match(fanSvg, />85岁</, "Final endAge 85岁 tick must be visible");
  assert.doesNotMatch(fanSvg, />84岁</, "Penultimate 84岁 tick must yield to 85岁 to prevent overlap");

  // Private Bank Annual Report masthead check
  const { generatePrivateAnnualReportHtml } = await import("../docs/js/annualReport.js");
  const execHtml = generatePrivateAnnualReportHtml({ ledger: { summary: {}, positions: [] }, todayIso: "2026-12-23" });
  assert.match(execHtml, /PRIVATE WEALTH CHECKUP/);
  assert.match(execHtml, /--bg:#F4F2EC/);
});

test("Deep architecture hardening: shared pooled Worker client, live FX wealthContext & Worker CORS ETag + breaker", async () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

  // 1. Pooled quantWorkerClient executes tasks cleanly and views no longer spawn duplicate Workers
  const { runQuantWorkerJob, getQuantWorkerState } = await import("../docs/js/services/quantWorkerClient.js");
  const lifeRes = await runQuantWorkerJob("life_swr", { currentAge: 35, retireAge: 55, endAge: 85, simulations: 80 });
  assert.ok(lifeRes && Array.isArray(lifeRes.ages) && lifeRes.ages.at(-1) === 85);
  assert.equal(getQuantWorkerState().pendingCount, 0);
  for (const rel of ["quantLabView.js", "strategyLabView.js", "lifePlannerView.js"]) {
    const src = fs.readFileSync(path.join(rootDir, "docs", "js", "views", rel), "utf8");
    assert.doesNotMatch(src, /new Worker\(/, `${rel} must delegate to shared quantWorkerClient`);
  }

  // 2. Shared wealthContext resolves live USDCNY/USDHKD FX & values USD/HKD lots accurately
  const { resolveLiveFxRates, loadLiveFifoLedger, fmtCny, fmtSignedCny, fmtWan } = await import("../docs/js/services/wealthContext.js");
  const fakeCat = new Map([
    ["USDCNY", { id: "USDCNY", price: 7.3 }],
    ["USDHKD", { id: "USDHKD", price: 7.78 }],
    ["SPY", { id: "SPY", price: 600, currency: "USD" }],
  ]);
  const fx = resolveLiveFxRates({ catalog: fakeCat, rtQuotes: { "CNY=X": { price: 7.2 } } });
  assert.equal(fx.USD, 7.2);
  assert.ok(Math.abs(fx.HKD - 7.2 / 7.78) < 0.002);
  const ledger = loadLiveFifoLedger({
    catalog: fakeCat,
    rtQuotes: { "CNY=X": { price: 7.2 } },
    transactions: [{ id: "tx1", date: "2026-01-10", type: "buy", symbol: "SPY", name: "SPY", category: "us_eq", currency: "USD", shares: 10, unitPrice: 500, fee: 0 }],
    refDateIso: "2026-12-23",
  });
  assert.equal(Math.round(ledger.summary.totalMarketValueCny), 43200);
  assert.equal(fmtCny(-1234.5, 1), "-¥1,234.5");
  assert.equal(fmtSignedCny(500), "+¥500");
  assert.equal(fmtWan(250000), "¥25.0万");

  // 3. Worker v3.0 exposes ETag & allows If-None-Match in CORS headers
  const workerMod = await import("../worker/index.js");
  const healthRes = await workerMod.default.fetch(
    new Request("https://radar.test/api/health", { headers: { Origin: "https://135-github.github.io" } }),
    {},
    { waitUntil() {} }
  );
  assert.match(healthRes.headers.get("Access-Control-Allow-Headers") || "", /If-None-Match/);
  assert.match(healthRes.headers.get("Access-Control-Expose-Headers") || "", /ETag/);

  // 4. Client worker.js supports ETag 304 caching and opens circuit breaker after 2 consecutive failures
  const { fetchWorkerQuotes, isWorkerQuotesCoolingDown, resetWorkerCircuitBreaker } = await import("../docs/js/providers/worker.js");
  resetWorkerCircuitBreaker();
  const origFetch = globalThis.fetch;
  let fetchCalls = 0;
  try {
    // 200 with ETag -> 304 Not Modified replays cached quotes
    globalThis.fetch = async (_url, opts) => {
      fetchCalls += 1;
      if (opts?.headers?.["If-None-Match"] === 'W/"abc-1"') {
        return new Response(null, { status: 304 });
      }
      return new Response(JSON.stringify({ ok: true, quotes: { GLD: { price: 330.5, changePct: 0.4 } } }), {
        status: 200,
        headers: { "Content-Type": "application/json", ETag: 'W/"abc-1"' },
      });
    };
    const r1 = await fetchWorkerQuotes(["GLD"], 2000);
    assert.equal(r1.GLD.price, 330.5);
    const r2 = await fetchWorkerQuotes(["GLD"], 2000);
    assert.equal(r2.GLD.price, 330.5);
    assert.equal(fetchCalls, 2);

    // 2 consecutive failures trigger cooldown circuit breaker so 3rd call skips network completely
    globalThis.fetch = async () => {
      fetchCalls += 1;
      throw new TypeError("Failed to fetch (CORS)");
    };
    await assert.rejects(() => fetchWorkerQuotes(["TLT"], 2000));
    assert.equal(isWorkerQuotesCoolingDown(), false);
    await assert.rejects(() => fetchWorkerQuotes(["TLT"], 2000));
    assert.equal(isWorkerQuotesCoolingDown(), true);
    const beforeSkip = fetchCalls;
    const skipped = await fetchWorkerQuotes(["TLT"], 2000);
    assert.deepEqual(skipped, {});
    assert.equal(fetchCalls, beforeSkip, "Cooled-down circuit breaker must not invoke fetch()");
    resetWorkerCircuitBreaker();
    assert.equal(isWorkerQuotesCoolingDown(), false);
  } finally {
    globalThis.fetch = origFetch;
    resetWorkerCircuitBreaker();
  }
});

test("Horizontal & vertical refactor: main.js modularization, detail/explorer subnav, mobile radar nav, helper dedupe & async race guards", () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const viewsDir = path.join(rootDir, "docs", "js", "views");

  // 1. main.js decomposed into dedicated commandPalette.js & symbolDetailView.js
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  const mainLines = mainSrc.split(/\r?\n/).length;
  assert.ok(mainLines < 1450, `main.js should stay lean after decomposition (<1450 lines), got ${mainLines}`);
  assert.match(mainSrc, /initCommandPalette/);
  assert.match(mainSrc, /initSymbolDetailView/);
  assert.match(mainSrc, /renderSubNav\("detail"/);
  assert.match(mainSrc, /renderSubNav\("explorer"/);
  for (const key of ["explorerCtrl","quadChartCtrl","quantLabCtrl","strategyLabCtrl"]) {
    assert.ok(mainSrc.includes(key+": null"), key+" missing");
    if (key !== "explorerCtrl") assert.ok(mainSrc.includes(key.slice(0,-4)+": () => import("), key+" loader missing");
  }
  assert.ok(mainSrc.includes('notifyViews("redrawTheme")') && mainSrc.includes('notifyViews("reset")'));
  assert.ok(mainSrc.includes('key.endsWith("Ctrl")') && mainSrc.includes('view?.[method]?.()'));
  assert.ok(fs.existsSync(path.join(viewsDir, "commandPalette.js")));
  assert.ok(fs.existsSync(path.join(viewsDir, "symbolDetailView.js")));

  // 2. Zero duplicated cssColor / fmtCny / fmtSignedCny definitions across all views
  for (const fname of fs.readdirSync(viewsDir)) {
    if (!fname.endsWith(".js")) continue;
    const src = fs.readFileSync(path.join(viewsDir, fname), "utf8");
    assert.doesNotMatch(src, /function cssColor\s*\(/, `${fname} must import cssColor from services/wealthContext.js`);
    assert.doesNotMatch(src, /function fmtCny\s*\(/, `${fname} must import fmtCny from services/wealthContext.js`);
    assert.doesNotMatch(src, /function fmtSignedCny\s*\(/, `${fname} must import fmtSignedCny from services/wealthContext.js`);
  }

  // 3. Mobile navigation exposes all 10 tabs including Condition Radar, and detail/explorer anchors exist
  const html = fs.readFileSync(path.join(rootDir, "src", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(rootDir, "docs", "styles.css"), "utf8");
  assert.match(html, /class="mnav-btn"[^>]*data-tab="radar"/);
  const phoneNav = html.match(/<nav class="mobile-nav"[\s\S]*?<\/nav>/)[0];
  assert.deepEqual([...phoneNav.matchAll(/data-tab="(\w+)"/g)].map(m=>m[1]), ["funds","funds","funds","funds","overview","etf","overview","funds","calc","global","radar","macro","bonds","research","sentinel"]);
  assert.deepEqual([...phoneNav.matchAll(/data-chapter="fund-(\w+)"/g)].map(m=>m[1]),["book","plan","list","review","impact"]);
  assert.match(phoneNav,/data-tab="overview" data-chapter="daily-stock"/);
  assert.match(phoneNav,/id="more-tabs"/);
  assert.match(phoneNav,/href="#\/tab\/method"/);
  assert.match(phoneNav,/v5-open-watch/);
  assert.match(css,/\.mobile-nav:not\(\.expanded\) \.phone-tabs>[^{}]+\{display:none/);
  for (const id of ["sec-detail-hero", "sec-detail-kline", "sec-explorer-hero", "sec-explorer-chart", "sec-explorer-config"]) {
    assert.match(html, new RegExp(`id="${id}"`), `Missing subnav anchor #${id} in src/index.html`);
  }

  // 4. Contextual subnav definitions cover detail & explorer views
  const directory = fs.readFileSync(path.join(rootDir,"docs","js","navigation.js"),"utf8");
  assert.match(directory, /detail:\s*\[/);
  assert.match(directory, /explorer:\s*\[/);
  assert.match(directory, /onAction\("detail-back"\)/);

  // 5. Async race guards, re-entrancy guards, live FX sync & reset() cache invalidation across views
  const checks = [
    ["explorerView.js", [/redrawTheme/, /reqSeq/]],
    ["quadChartView.js", [/renderSeq/, /reset\(\)/, /barsCache\.clear\(\)/]],
    ["quantLabView.js", [/runSeq/, /reset\(\)/, /barsCache\.clear\(\)/]],
    ["lifePlannerView.js", [/simSeq/, /loadLiveFifoLedger/]],
    ["institutionsView.js", [/let loading = false/, /loadSeq/, /reset\(\)/]],
    ["strategyLabView.js", [/activeRunSeq/, /reset\(\)/]],
    ["macroView.js", [/loadSeq/, /reset\(\)/]],
    ["policyCompassView.js", [/loadSeq/, /reset\(\)/]],
    ["weightRebalanceView.js", [/loadSeq/, /reset\(\)/]],
    ["regimeCotView.js", [/loadSeq/, /reset\(\)/]],
    ["sentinelCopilotView.js", [/loadSeq/, /reset\(\)/]],
  ];
  for (const [fname, patterns] of checks) {
    const src = fs.readFileSync(path.join(viewsDir, fname), "utf8");
    for (const pat of patterns) {
      assert.match(src, pat, `${fname} missing expected resilience contract ${pat}`);
    }
  }

  // 6. Service Worker cache version bumped for clean rollout
  const swSrc = fs.readFileSync(path.join(rootDir, "docs", "sw.js"), "utf8");
  assert.match(swSrc, /gfr-shell-[a-f0-9]{12}/);
  assert.match(swSrc, /gfr-data-v203-professional-3/);
});

test("Round 1 forensic hardening: intraday ETag 304, BYOK timeout, Light-theme strokes, IDB cold recovery & offline preview contract", async () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

  // 1. Worker /api/intraday supports If-None-Match 304 & client fetchWorkerIntraday caches by ETag
  const { fetchWorkerIntraday, setWorkerBaseUrl, DEFAULT_WORKER_URL } = await import("../docs/js/providers/worker.js");
  const origFetch = globalThis.fetch;
  let calls = 0;
  try {
    setWorkerBaseUrl(DEFAULT_WORKER_URL);
    globalThis.fetch = async (_url, opts) => {
      calls += 1;
      if (opts?.headers?.["If-None-Match"] === 'W/"intra-1"') {
        return new Response(null, { status: 304 });
      }
      return new Response(
        JSON.stringify({ ok: true, symbol: "SPY", bars: [["2026-12-23 15:00", 600, 601, 599, 600.5, 1000]] }),
        { status: 200, headers: { "Content-Type": "application/json", ETag: 'W/"intra-1"' } }
      );
    };
    const i1 = await fetchWorkerIntraday("SPY", "5m", "5d", 2000);
    const i2 = await fetchWorkerIntraday("SPY", "5m", "5d", 2000);
    assert.equal(i1.bars.length, 1);
    assert.equal(i2.bars[0][4], 600.5);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = origFetch;
  }

  // 2. callByokProvider aborts cleanly on timeoutMs instead of hanging forever
  const { callByokProvider } = await import("../docs/js/copilotEngine.js");
  await assert.rejects(
    () =>
      callByokProvider({
        provider: "ollama",
        systemPrompt: "sys",
        userPrompt: "usr",
        timeoutMs: 25,
        fetchImpl: (_url, opts) =>
          new Promise((_res, rej) => {
            opts.signal.addEventListener("abort", () => {
              const e = new Error("aborted");
              e.name = "AbortError";
              rej(e);
            });
          }),
      }),
    /超时/
  );

  // 3. No hardcoded dark #0b1018 stroke leaks in Light-theme SVG renderers
  for (const rel of ["views/quantLabView.js", "views/regimeCotView.js"]) {
    const src = fs.readFileSync(path.join(rootDir, "docs", "js", rel), "utf8");
    assert.doesNotMatch(src, /stroke="#0b1018"/i, `${rel} must use theme-aware --panel stroke`);
  }
  const drawSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "drawings.js"), "utf8");
  assert.match(drawSrc, /--btn-primary-ink/);

  // 4. Incremental realtime quote merge, cold-start IDB hydration & V12 held-symbol net-share check
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.ok(mainSrc.includes("state.rtQuotes = mergeQuotes(state.rtQuotes, quotes)"));
  assert.match(mainSrc, /hydrateLocalFromIdb/);
  const radarSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "views", "signalRadarView.js"), "utf8");
  assert.match(radarSrc, /h\?\.symbolId \|\| h\?\.id/);
  assert.match(radarSrc, /netShares/);

  // 5. build_preview.py validateBatch matches data.js pack signature
  const previewSrc = fs.readFileSync(path.join(rootDir, "scripts", "build_preview.py"), "utf8");
  assert.match(previewSrc, /export function validateBatch\(pack\)/);

  // 6. Worker /api/intraday passes If-None-Match into cachedCoalesced
  const workerSrc = fs.readFileSync(path.join(rootDir, "worker", "index.js"), "utf8");
  const intraIdx = workerSrc.indexOf('url.pathname === "/api/intraday"');
  assert.ok(intraIdx > 0);
  assert.match(workerSrc.slice(intraIdx), /If-None-Match/);

  // 7. Alert banner & method-sources flex containers enforce min-width:0 + overflow-wrap:anywhere to prevent 390px overflow on long ticker lists
  const cssSrc = fs.readFileSync(path.join(rootDir, "docs", "styles.css"), "utf8");
  assert.match(cssSrc, /\.alert-msg\s*\{[^}]*min-width:\s*0;[^}]*overflow-wrap:\s*anywhere;/);
  assert.match(cssSrc, /\.source-item\s*>\s*div\s*\{[^}]*min-width:\s*0;[^}]*overflow-wrap:\s*anywhere;/);
});

test("Instant Light-theme first paint: zero-FOUC bootstrap, modulepreload, early JSON prefetch, warm-start cache & SW timeout fallback", async () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const html = fs.readFileSync(path.join(rootDir, "src", "index.html"), "utf8");
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  const css = fs.readFileSync(path.join(rootDir, "docs", "styles.css"), "utf8");

  // 1. Default theme is light, with an ink-green masthead. Set the theme before styles.css.
  assert.match(html, /<html[^>]+data-theme="light"/);
  assert.match(html, /<meta name="theme-color" content="#0c332f"/);
  const bootIdx = html.indexOf('localStorage.getItem("gfr_v3_theme")');
  const cssIdx = html.indexOf('href="./styles.css"');
  assert.ok(bootIdx > 0 && cssIdx > bootIdx, "Zero-FOUC theme bootstrap must execute before styles.css");
  assert.match(html, /window\.__GFR_PREFETCH__/);
  assert.ok((html.match(/rel="modulepreload"/g) || []).length >= 10, "Core ES modules must be modulepreloaded");
  assert.match(css, /html\[data-theme="light"\]\s*\.modal-backdrop/);

  // 2. main.js defaults to light, supports warm-start cache + non-blocking IDB recovery & lazy Worker probe
  assert.match(mainSrc, /loadCachedMarketData/);
  assert.match(mainSrc, /scheduleIdbColdRecovery/);
  assert.match(mainSrc, /savedTheme === "dark" \|\| savedTheme === "light" \? savedTheme : "light"/);
  assert.match(mainSrc, /state\.runWorkerHealthCheck/);

  // 3. data.js loadCachedMarketData returns warm cache immediately & loadMarketData consumes early prefetch
  const { loadCachedMarketData } = await import("../docs/js/data.js");
  const warm = loadCachedMarketData();
  assert.ok(warm && warm.latest?.batch_id && warm.isCachedWarmStart === true);

  // 4. Service Worker falls back to cached shell when network stalls beyond timeout (instead of hanging blank)
  const vm = await import("node:vm");
  const swText = fs.readFileSync(path.join(rootDir, "docs", "sw.js"), "utf8").replace("2500", "25");
  const listeners = {};
  const cacheStore = new Map();
  const makeResp = (body) => ({ body, ok: true, type: "basic", clone() { return makeResp(body); } });
  const pageUrl = "https://135-github.github.io/global-flow-radar/";
  cacheStore.set(pageUrl, makeResp("cached:shell"));
  let bgUpdated = false;
  const ctx = {
    URL,
    setTimeout,
    clearTimeout,
    Request: class FakeReq { constructor(url, opts = {}) { this.url = url; this.method = opts.method || "GET"; this.mode = opts.mode || "cors"; } },
    Response: { error: () => ({ error: true }) },
    caches: {
      open: async () => ({
        async match(k) { return cacheStore.get(typeof k === "string" ? k : k.url) || null; },
        async put(k, v) { cacheStore.set(typeof k === "string" ? k : k.url, v); bgUpdated = true; },
        async addAll() {},
      }),
      keys: async () => [],
      delete: async () => true,
    },
    fetch: () => new Promise((resolve) => setTimeout(() => resolve(makeResp("slow:fresh")), 120)),
    self: {
      location: { origin: "https://135-github.github.io" },
      addEventListener(name, fn) { listeners[name] = fn; },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
  };
  vm.runInNewContext(swText, ctx);
  let waitPromise = null;
  let respPromise = null;
  listeners.fetch({
    request: new ctx.Request(pageUrl, { mode: "navigate" }),
    respondWith(p) { respPromise = p; },
    waitUntil(p) { waitPromise = p; },
  });
  const fastResp = await respPromise;
  assert.equal(fastResp.body, "cached:shell", "Stalled network must fall back to cached shell within timeout");
  await waitPromise;
  assert.equal(bgUpdated, true, "Background network response must still update cache for next load");
});

test("V19.1 Backtest Regime Validity Auditor: CN low-rate bond drift, US high real-yield drift, QDII premium penalty, XSS escape & zero first-paint bloat", async () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const {
    classifyRegimeFamily,
    evaluateBacktestRegimeValidity,
    buildRegimeValidityHtml,
  } = await import("../docs/js/regimeValidity.js");

  // 1. Instrument family classification matches economic rate drivers
  assert.equal(classifyRegimeFamily({ id: "511090", name: "30年国债ETF", category: "债券" }).family, "cn_bond");
  assert.equal(classifyRegimeFamily({ id: "TLT", region: "美债" }).family, "us_bond");
  assert.equal(classifyRegimeFamily({ id: "GLD", region: "商品" }).family, "commodity");
  assert.equal(classifyRegimeFamily({ id: "513100", region: "跨境" }).family, "qdii");
  assert.equal(classifyRegimeFamily({ id: "SPY", market: "US" }).family, "us_equity");
  assert.equal(classifyRegimeFamily({ id: "2800", market: "HK" }).family, "hk_equity");
  assert.equal(classifyRegimeFamily({ id: "510300", region: "A股" }).family, "cn_equity");

  // Synthetic 320-day bars helper
  const mkSmoothBars = (n = 320, start = 100, step = 0.05) =>
    Array.from({ length: n }, (_, i) => {
      const c = Number((start + i * step + Math.sin(i / 6) * 0.4).toFixed(3));
      return [`2025-01-01`, c, c * 1.005, c * 0.995, c, 1000];
    });

  // 2. CN long-duration bond under structural low CN 10Y + weak PMI/CPI flags rate & cycle drift
  const cnBondReport = evaluateBacktestRegimeValidity({
    item: { id: "511090", name: "30年国债ETF", category: "债券" },
    bars: mkSmoothBars(),
    latest: { bonds: { cn_curve: [{ tenor: "10Y", yield: 1.68 }] } },
    macro: {
      series: {
        cn_money_supply: { latest: { m1_m2_scissors: -2.9 } },
        cn_inflation_pmi: { latest: { cpi_yoy: 0.6, pmi_mfg: 49.4 } },
      },
    },
    backtestYears: 5,
  });
  assert.equal(cnBondReport.family, "cn_bond");
  assert.ok(cnBondReport.factors.some((f) => f.id === "rate_cn" && f.severity === "err"));
  assert.ok(cnBondReport.factors.some((f) => f.id === "cycle_cn" && f.severity === "warn"));
  assert.ok(cnBondReport.score <= 65 && cnBondReport.suggestedBacktestWeightPct <= 55);
  assert.equal(cnBondReport.suggestedBacktestWeightPct + cnBondReport.suggestedForwardWeightPct, 100);

  // 3. US equity over 15Y horizon under high real TIPS yield (2.86%, 97th pct) + JPY carry extreme
  const usEqReport = evaluateBacktestRegimeValidity({
    item: { id: "SPY", region: "美股", market: "US" },
    bars: mkSmoothBars(),
    macro: {
      series: {
        us_real_yields: { latest: { real_10y: 2.86, real_10y_pct_3y: 97.0 } },
        us_net_liquidity: { latest: { delta_4w_b: -37.6 } },
        jp_carry: { latest: { usdjpy: 161.97, percentile_3y: 97.4 } },
      },
    },
    backtestYears: 15,
  });
  assert.ok(usEqReport.factors.some((f) => f.id === "rate_us" && f.severity === "err"));
  assert.ok(usEqReport.factors.some((f) => f.id === "cycle_us" && f.severity === "warn"));
  assert.ok(usEqReport.score <= 65 && usEqReport.suggestedBacktestWeightPct <= 55);

  // 4. QDII high secondary-market premium severely distorts price levels -> level="err", weight=35%
  const qdiiReport = evaluateBacktestRegimeValidity({
    item: { id: "513100", region: "跨境" },
    bars: mkSmoothBars(),
    latest: { qdii_monitor: { items: [{ id: "513100", premium_pct: 12.5 }] } },
    macro: {
      series: {
        us_real_yields: { latest: { real_10y: 2.5, real_10y_pct_3y: 92.0 } },
        us_net_liquidity: { latest: { delta_4w_b: -120 } },
      },
    },
    backtestYears: 5,
  });
  assert.equal(qdiiReport.level, "err");
  assert.equal(qdiiReport.suggestedBacktestWeightPct, 35);
  assert.ok(qdiiReport.factors.some((f) => f.id === "qdii_prem" && f.severity === "err"));

  // 5. Stable regime scores high with 75% historical quant weight
  const stableReport = evaluateBacktestRegimeValidity({
    item: { id: "510300", region: "A股" },
    bars: mkSmoothBars(),
    latest: { bonds: { cn_curve: [{ tenor: "10Y", yield: 2.55 }] } },
    macro: {
      series: {
        cn_money_supply: { latest: { m1_m2_scissors: -0.8 } },
        cn_inflation_pmi: { latest: { cpi_yoy: 1.5, pmi_mfg: 50.8 } },
      },
    },
    backtestYears: 5,
  });
  assert.equal(stableReport.level, "ok");
  assert.equal(stableReport.suggestedBacktestWeightPct, 75);
  assert.ok(stableReport.score >= 85);

  // 6. HTML renderer outputs .v19-rv-card and escapes XSS payloads
  const safeHtml = buildRegimeValidityHtml({
    ...qdiiReport,
    statusLabel: '<script>alert("xss")</script>',
    headline: 'Test <img src=x onerror=1>',
  });
  assert.match(safeHtml, /class="v19-rv-card is-err /);
  assert.doesNotMatch(safeHtml, /<script>alert/);
  assert.doesNotMatch(safeHtml, /<img src=x/);
  assert.match(safeHtml, /&lt;script&gt;/);

  // 7. Zero first-paint bloat: main.js must NOT statically import regimeValidity.js
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  const radarSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "views", "signalRadarView.js"), "utf8");
  const labSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "views", "strategyLabView.js"), "utf8");
  const htmlSrc = fs.readFileSync(path.join(rootDir, "src", "index.html"), "utf8");
  assert.doesNotMatch(mainSrc, /regimeValidity\.js/, "regimeValidity.js must stay lazy inside views");
  assert.match(radarSrc, /evaluateBacktestRegimeValidity/);
  assert.match(labSrc, /evaluateBacktestRegimeValidity/);
  assert.match(htmlSrc, /id="v15-regime-host"/);
});

test("V19.2 Authoritative Policy Minutes & 2027 Direction Compass: 40/60 weighting, live realization checks, Policy Diff, URL/XSS sanitization & zero first-paint bloat", async () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const {
    evaluatePolicyCompass,
    evaluateRealizationCheck,
    buildPolicyMatrixSvg,
    buildPolicyTracksHtml,
    buildPolicyDiffHtml,
    sanitizeOfficialUrl,
    sanitizeUserPolicyEvent,
    mergePolicyEvents,
  } = await import("../docs/js/policyCompass.js");

  const doc = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "policy_compass.json"), "utf8"));
  const latest = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "latest.json"), "utf8"));
  const macro = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "macro.json"), "utf8"));
  const positioning = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "positioning.json"), "utf8"));

  // 1. Live snapshot evaluation across all 6 tracks enforces 40% policy + 60% objective realization formula
  const res = evaluatePolicyCompass({ doc, userEvents: [], latest, macro, positioning });
  assert.equal(res.tracks.length, 6);
  assert.ok(res.events.length >= 8);
  for (const t of res.tracks) {
    assert.equal(t.compositeScore, Math.round(t.policyScore * 0.4 + t.realizationScore * 0.6));
    assert.equal(t.checks.length, 3);
    assert.ok(t.symbolSnapshots.length >= 4);
    assert.ok(["resonance", "policy_ahead", "data_ahead", "headwind"].includes(t.alignment.id));
  }

  // 2. High-frequency realization checks accurately catch QDII premium distortion & macro regimes
  const qdiiCheck = evaluateRealizationCheck(
    { type: "qdii_premium_guard", label: "QDII", symbols: ["513100"], ok_lte: 2.5, warn_lte: 6.0 },
    { latest: { qdii_monitor: { items: [{ id: "513100", premium_pct: 14.2 }] } } }
  );
  assert.equal(qdiiCheck.status, "err");
  assert.match(qdiiCheck.reading, /513100/);

  const policyAheadCheck = evaluatePolicyCompass({
    doc: {
      policy_events: [{ id: "e1", date: "2026-12", marginal_shift: "expand", tracks: ["t1"], region: "CN", institution: "国务院", meeting: "扩内需" }],
      tracks: [
        {
          id: "t1",
          name: "测试内需",
          short_name: "内需",
          symbols: ["159928"],
          checks: [{ type: "macro_metric", label: "CPI", series: "cn_inflation_pmi", field: "cpi_yoy", unit: "%", ok_gte: 1.5, warn_gte: 0.8 }],
        },
      ],
    },
    macro: { series: { cn_inflation_pmi: { latest: { cpi_yoy: 0.2 } } } },
  });
  assert.equal(policyAheadCheck.tracks[0].alignment.id, "policy_ahead");
  assert.ok(policyAheadCheck.tracks[0].policyScore >= 80 && policyAheadCheck.tracks[0].realizationScore <= 30);

  // 3. URL protocol guard blocks javascript:/data: and user policy notes merge cleanly
  assert.equal(sanitizeOfficialUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeOfficialUrl("data:text/html,xss"), "");
  assert.equal(sanitizeOfficialUrl("https://www.gov.cn/zhengce/"), "https://www.gov.cn/zhengce/");
  const uEv = sanitizeUserPolicyEvent({
    date: "2027-01-15",
    institution: "国务院常务会议",
    meeting: '<script>alert(1)</script>2027一季度会议',
    region: "CN",
    marginal_shift: "expand",
    prev_stance: "旧表述",
    curr_stance: "新表述 <img src=x onerror=1>",
    tracks: ["cn_tech"],
    official_url: "javascript:evil()",
  });
  assert.ok(uEv && uEv.official_url === "" && uEv.isUserNote === true);
  const merged = mergePolicyEvents(doc.policy_events, [uEv]);
  assert.equal(merged[0].id, uEv.id);

  // 4. Pure SVG & HTML renderers escape XSS cleanly
  const svgHtml = buildPolicyMatrixSvg(res.tracks, res.tracks[0].id);
  assert.match(svgHtml, /class="v19-pc-svg simple-svg"/);
  const tracksHtml = buildPolicyTracksHtml(res.tracks, res.tracks[0].id);
  assert.match(tracksHtml, /v19-pc-track is-selected/);
  const diffHtml = buildPolicyDiffHtml(merged, { region: "ALL" });
  assert.doesNotMatch(diffHtml, /<script>alert/);
  assert.doesNotMatch(diffHtml, /<img src=x/);
  assert.match(diffHtml, /&lt;script&gt;/);

  // 5. Zero first-paint bloat: main.js only lazy-imports policyCompassView.js and stays lean
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.doesNotMatch(mainSrc, /from\s+["']\.\/policyCompass\.js["']/);
  assert.doesNotMatch(mainSrc, /from\s+["']\.\/views\/policyCompassView\.js["']/);
  assert.match(mainSrc, /import\("\.\/views\/policyCompassView\.js"\)/);
  assert.ok(mainSrc.split(/\r?\n/).length < 1450);
});

test("V19.3 Classic Book-to-Rule Lenses: Dalio/Marks/Koo/Buffett live scoring, Pendulum SVG, IC Debate [D#] grounding & zero first-paint bloat", async () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const {
    evaluateBookLenses,
    buildMarksPendulumSvg,
    buildBookLensesHtml,
  } = await import("../docs/js/bookLenses.js");
  const {
    buildGroundedContextPacket,
    generateIcDebate,
    auditCopilotResponse,
  } = await import("../docs/js/copilotEngine.js");

  const latest = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "latest.json"), "utf8"));
  const macro = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "macro.json"), "utf8"));
  const positioning = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "positioning.json"), "utf8"));
  const institutions = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "institutions.json"), "utf8"));

  // 1. All 4 classic lenses evaluate deterministically against live snapshots
  const report = evaluateBookLenses({ latest, macro, positioning, institutions });
  assert.equal(report.lenses.length, 4);
  assert.deepEqual(
    report.lenses.map((l) => l.id),
    ["dalio_debt", "marks_pendulum", "koo_balance_sheet", "buffett_margin"]
  );
  for (const l of report.lenses) {
    assert.ok(l.score >= 10 && l.score <= 95, `Lens ${l.id} score out of range: ${l.score}`);
    assert.ok(l.metrics.length >= 3, `Lens ${l.id} should cite >=3 live metrics`);
    assert.ok(l.debatePrompt.length > 10);
  }
  assert.equal(report.summary.quantWeightPct + report.summary.frameworkWeightPct, 100);
  assert.ok(report.summary.quantWeightPct >= 65 && report.summary.narrativeWeightPct === 0);

  // 2. Marks Pendulum SVG plots CN/HK/US pins and Book Lenses HTML escapes XSS cleanly
  const marks = report.lenses.find((l) => l.id === "marks_pendulum");
  assert.equal(marks.pendulumPins.length, 3);
  const svg = buildMarksPendulumSvg(marks);
  assert.match(svg, /class="v19-bl-pendulum simple-svg"/);
  const html = buildBookLensesHtml({
    ...report,
    lenses: report.lenses.map((l, idx) => (idx === 0 ? { ...l, stage: '<script>alert(1)</script>' } : l)),
  });
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;/);

  // 3. Grounded Context Packet & V18 3-Seat IC Debate cite Book Lenses with 0 hallucinations
  const packet = buildGroundedContextPacket({ latest, macro, positioning, institutions });
  const bookFact = packet.facts.find((f) => f.key === "book_lenses");
  assert.ok(bookFact && /达利欧/.test(bookFact.valueText) && /巴菲特/.test(bookFact.valueText));
  const debate = generateIcDebate(packet, marks.debatePrompt);
  assert.equal(debate.seats.length, 3);
  assert.ok(debate.markdown.includes(`[${bookFact.id}]`));
  const audit = auditCopilotResponse(debate.markdown, packet);
  assert.equal(audit.unknownIds.length, 0);
  assert.equal(audit.compliant, true);

  // 4. Zero first-paint bloat: main.js must never statically import bookLenses.js
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.doesNotMatch(mainSrc, /bookLenses\.js/);
});

test("V19.4 Black-Litterman Bounded Weight Rebalance Sandbox: exact zero-sum box projection, V19.1/2/3 live views, V16 stress compare & zero first-paint bloat", async () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const {
    solveBoundedPosteriorWeights,
    evaluateWeightRebalance,
    buildRebalanceCompareSvg,
    buildRebalanceStressHtml,
  } = await import("../docs/js/weightRebalance.js");

  const latest = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "latest.json"), "utf8"));
  const macro = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "macro.json"), "utf8"));
  const positioning = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "positioning.json"), "utf8"));
  const institutions = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "institutions.json"), "utf8"));
  const policyDoc = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "policy_compass.json"), "utf8"));

  // 1. Box-constrained zero-sum projection holds strictly across caps (5%, 10%, 15%) even under extreme ±1.0 views
  const priorSleeves = [
    { category: "bond_short", targetPct: 45, symbol: "511360" },
    { category: "bond_mid", targetPct: 15, symbol: "511010" },
    { category: "cn_eq", targetPct: 15, symbol: "510300" },
    { category: "us_eq", targetPct: 15, symbol: "513500" },
    { category: "gold", targetPct: 10, symbol: "518880" },
    { category: "cash", targetPct: 0, symbol: "CASH" },
  ];
  for (const cap of [5, 10, 15]) {
    const solved = solveBoundedPosteriorWeights({
      priorSleeves,
      viewScores: { bond_short: 1, bond_mid: -1, cn_eq: 1, us_eq: -1, gold: 1, cash: 0 },
      maxTiltPct: cap,
      forwardWeightPct: 40,
    });
    const sum = Number(solved.reduce((a, r) => a + r.posteriorPct, 0).toFixed(1));
    assert.equal(sum, 100.0, `Posterior sum must equal 100.0% at cap=${cap}, got ${sum}`);
    for (const r of solved) {
      assert.ok(r.posteriorPct >= 0 && r.posteriorPct <= 100);
      assert.ok(
        Math.abs(r.posteriorPct - r.priorPct) <= cap + 0.11,
        `Sleeve ${r.category} exceeded ±${cap}% box: prior=${r.priorPct}, post=${r.posteriorPct}`
      );
    }
  }

  // 2. Live production synthesis fuses V19.1 + V19.2 + V19.3 and compares V16 stress shocks
  const rep = evaluateWeightRebalance({
    templateId: "balanced_30_70",
    maxTiltPct: 10,
    forwardWeightPct: 30,
    latest,
    macro,
    positioning,
    institutions,
    policyDoc,
  });
  assert.equal(rep.priorSum, 100);
  assert.equal(rep.postSum, 100);
  assert.ok(rep.maxAbsDeltaPct <= 10.1);
  assert.equal(rep.stress.length, 4);
  const bondMidRow = rep.rows.find((r) => r.category === "bond_mid");
  const usEqRow = rep.rows.find((r) => r.category === "us_eq");
  const shortRow = rep.rows.find((r) => r.category === "bond_short");
  assert.ok(bondMidRow.viewScore < 0, "Low CN 10Y should produce defensive view on long CN bonds");
  assert.ok(usEqRow.viewScore < 0, "High US TIPS + high QDII premium should produce cautious view on US equity");
  assert.ok(shortRow.deltaPct > 0, "Short bond dry-powder buffer should absorb defensive tilts");

  // 3. SVG & Stress HTML render cleanly and escape XSS
  const svg = buildRebalanceCompareSvg(rep);
  assert.match(svg, /class="v19-bl-rebal-svg simple-svg"/);
  const stressHtml = buildRebalanceStressHtml([
    { ...rep.stress[0], name: '<script>alert(1)</script>Stress' },
  ]);
  assert.doesNotMatch(stressHtml, /<script>alert/);
  assert.match(stressHtml, /&lt;script&gt;/);

  // 4. Zero first-paint bloat: main.js only lazy-imports weightRebalanceView.js and stays < 1450 lines
  const mainSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "main.js"), "utf8");
  assert.doesNotMatch(mainSrc, /from\s+["']\.\/weightRebalance\.js["']/);
  assert.doesNotMatch(mainSrc, /from\s+["']\.\/views\/weightRebalanceView\.js["']/);
  assert.match(mainSrc, /import\("\.\/views\/weightRebalanceView\.js"\)/);
  assert.ok(mainSrc.split(/\r?\n/).length < 1450);

  // 5. Visual polish contract: atmospheric dual-theme canvas background, executive Overview KPI placement, 3-col Policy Compass & side-by-side BL stress split
  const cssSrc = fs.readFileSync(path.join(rootDir, "docs", "styles.css"), "utf8");
  const htmlSrc = fs.readFileSync(path.join(rootDir, "src", "index.html"), "utf8");
  assert.match(cssSrc, /--canvas-bg:/);
  assert.match(cssSrc, /background-image:\s*var\(--canvas-bg\)/);
  assert.doesNotMatch(cssSrc, /--canvas-bg:[^;]*var\(--bg\)/, "--canvas-bg used inside background-image must contain only image layers, never a color");
  assert.match(cssSrc, /\.v19-pc-tracks-grid[\s\S]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(cssSrc, /\.v19-rb-visual-split > \* \{ min-width:0; \}/);
  assert.match(cssSrc, /\.v19-rb-visual-split \{ grid-template-columns:minmax\(0, 1fr\); \}/);
  assert.match(cssSrc, /\.v19-rb-fwd-wrap \{ flex:0 0 auto; min-width:0; width:100%; \}/);
  const briefIdx = htmlSrc.indexOf('id="v5-brief"');
  const kpiIdx = htmlSrc.indexOf('id="overview-kpis"');
  const deskIdx = htmlSrc.indexOf('class="v5-desk"');
  assert.ok(briefIdx > 0 && kpiIdx > briefIdx && deskIdx > kpiIdx, "Overview #overview-kpis must sit directly below #v5-brief and above .v5-desk");
  assert.match(htmlSrc, /class="v19-rb-visual-split"/);
  assert.match(htmlSrc, /<title>全球资金雷达 · 场外基金与长期组合/);
  assert.match(htmlSrc, /GLOBAL FLOW RADAR · 30\.1\.0/);
  assert.match(htmlSrc, /Global Flow Radar OS v30\.1\.0/);
  const annualSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "annualReport.js"), "utf8");
  assert.match(annualSrc, /Global Flow Radar V30\.1\.0/);
  const previewPy = fs.readFileSync(path.join(rootDir, "scripts", "build_preview.py"), "utf8");
  assert.match(previewPy, /RELEASE\s*=\s*"30\.1\.0"/);
  const smokePy = fs.readFileSync(path.join(rootDir, "tests", "browser_smoke.py"), "utf8");
  assert.match(smokePy, /"场外基金与长期组合"\s+in\s+page\.title\(\)/);
});

import { volume, windowBars, marketCards, openingSeries, priceScale } from "../docs/js/markets.js";
test("trend scale keeps half steps distinct and flat markets centered", () => {
  for (const [lo,hi,digits] of [[100,108,1],[1,1.08,3],[3000,3800,0],[1,1,4]]) {
    const {floor,ceil,tick,axisDigits} = priceScale(lo,hi);
    assert.ok(floor < lo && ceil > hi);
    assert.equal(axisDigits,digits);
    assert.ok(Math.abs(Number(tick.toFixed(digits))-tick)<1e-10);
  }
});


test("Studio chart uses source units, including null and zero",()=>{
  assert.equal(volume(38626198600,"shares"), "386.26亿股");
  assert.equal(volume(93402677647,"HKD"), "934.03亿港元");
  assert.equal(volume(53000,"shares"), "5.30万股");
  assert.equal(volume(0,"shares"), "0股");
  assert.equal(volume(null,"shares"), "—");
});

test("Studio calendar windows ignore missing closes and handle short months",()=>{
  const bars=[["2024-02-28",0,0,0,1],["2024-02-29",0,0,0,2],["2024-03-01",0,0,0,null],["2024-03-31",0,0,0,3]];
  assert.deepEqual(windowBars(bars,1),[bars[1],bars[3]]);
  assert.deepEqual(windowBars([],12),[]);
  assert.deepEqual(windowBars(bars,12),[bars[0],bars[1],bars[3]]);
});

test("Studio market switches disclose each close, with no placeholder zero",()=>{
  const html=marketCards({global_markets:[{id:"SPY",as_of:"2026-12-24", price:9.1, prev_close:8.9, change_pct:2.25}]},"SPY");
  assert.equal(html.match(/disabled/g).length,3);
  assert.equal(html.match(/aria-pressed="true"/g).length,1);
  assert.match(html,/12\/24/);
  assert.match(html,/\+0\.20/);
  assert.doesNotMatch(html,/NaN|undefined|0\.00%/);
});

test("Studio accepts only matching speculative bars and shares one request across consumers", async () => {
  const saved = {window:globalThis.window, localStorage:globalThis.localStorage, fetch:globalThis.fetch};
  const pack = dataPack();
  const valid = {batch_id:pack.latest.batch_id, symbol:"000001", bars:[["2026-12-25",1,2,1,2,100]]};
  try {
    globalThis.localStorage = {getItem:()=>JSON.stringify(pack)};
    for (const [i,early] of [valid, {...valid,batch_id:"old"}, {...valid,symbol:"SPY"}, null].entries()) {
      const loader = await import("../docs/js/data.js?trend-test-"+i);
      globalThis.window = {__GFR_TREND__:{stamp:Date.now(), request:Promise.resolve(early)}};
      assert.ok(loader.loadCachedMarketData());
      let calls=0;
      globalThis.fetch = async ()=>{calls++;return {ok:true,json:async()=>valid}};
      const request=loader.loadSymbolHistory("000001");
      assert.equal(request,loader.loadSymbolHistory("000001"));
      assert.deepEqual(await request,valid);
      assert.deepEqual(await loader.loadSymbolHistory("000001"),valid);
      assert.equal(calls,i===0?0:1);
      assert.equal(window.__GFR_TREND__,undefined);
    }
  } finally { Object.assign(globalThis,saved); }
});

import { spaces, currentSection, findTools } from "../docs/js/navigation.js";
import { yieldTable } from "../docs/js/components.js";

test("Workspace routes have unique anchors, including deferred and offline sections", () => {
  const shell = fs.readFileSync(new URL("../src/index.html",import.meta.url),"utf8");
  const seen = new Set();
  for (const [key,[title,groups]] of Object.entries(spaces)) {
    if (!["detail","explorer"].includes(key)) assert.ok(shell.includes('title="'+title+'"'),key);
    for (const [group,...items] of groups) {
      assert.equal(items.length % 2,0);
      for (let i=0;i<items.length;i+=2) {
        const id = items[i];
        assert.equal(shell.split('id="'+id+'"').length,2,id);
        assert.ok(!seen.has(id),id);
        seen.add(id);
        const selected = currentSection(key,new URLSearchParams({section:id}));
        assert.equal(selected.group,group);
        assert.equal(selected.first,items[0]);
      }
    }
  }
});

test("Search routes and legacy links go to visible tools in the right workspace",()=>{
  for (const [name,id] of [["账单","sec-v17-statement-import"],["定投回测","sec-backtest"],["财经日历","sec-macro"],["研究问答","sec-v10-copilot"],["QDII","sec-v13-qdii"]])
    assert.equal(findTools(name)[0].id,id);
  for (const [tab,query,first] of [["etf","view=list","sec-etf-table"],["overview","temp=CN","sec-temp-gauge"],["bonds","pair=CN","sec-eq-bond"],["calc","section=sec-macro","sec-portfolio"],["macro","section=bad","macro-intro"]])
    assert.equal(currentSection(tab,new URLSearchParams(query)).first,first);
});

test("Treasury table aligns disjoint maturities and keeps separate close dates",()=>{
  const table = yieldTable({cn_curve:[{tenor:"10Y",yield:1.2,as_of:"2026-12-25"}],us_curve:[{tenor:"1M",yield:4,as_of:"2026-12-24"}]});
  assert.ok(table.indexOf("1M")<table.indexOf("10Y"));
  assert.ok(table.includes("2026-12-25")&&table.includes("2026-12-24"));
  assert.equal((table.match(/>—<\/td>/g)||[]).length,2);
  assert.ok(table.includes("4.000%")&&table.includes("1.200%"));
});

test("Studio formats keep precision and sign across alternating cards and live ticks", () => {
  assert.equal(fmtNum(1234.125, 3), "1,234.125");
  assert.equal(fmtSigned(-1234, 0, "%"), "−1,234%");
  assert.equal(fmtSigned(1.2), "+1.20");
  assert.equal(fmtSigned(0, 3), "0.000");
  assert.equal(fmtNum(0, 2), "0.00");
  assert.equal(fmtSigned(null), "—");
  assert.match(renderSparklineSvg([3, 4], 1), /var\(--up/);
  assert.match(renderSparklineSvg([4, 3], -1), /var\(--down/);
  assert.match(renderSparklineSvg([3, 3], 0), /var\(--text-sec/);
});

test("Missing quote fields stay missing, genuine zero values survive and late quotes cannot regress a market", async () => {
  const {mergeQuotes} = await import("../docs/js/providers/realtime.js");
  const {lookupRtQuote} = await import("../docs/js/components.js");
  const fields = Array(38).fill("");
  fields[3] = "101"; fields[4] = "100"; fields[30]="20261228100600";
  const first = parseTencentQuoteString("sh000001",fields.join("~"));
  assert.equal(first.changePct,1);
  assert.equal(first.volume,null);
  assert.equal(first.turnover,null);
  fields[32] = fields[36] = fields[37] = "0";
  const second = parseTencentQuoteString("sh000001",fields.join("~"));
  assert.equal(second.changePct,0);
  assert.equal(second.volume,0);
  const old = {sh000001:first,other:{price:123}};
  const late = {...first,quoteTime:"2026-12-28 10:04:00"};
  const next = mergeQuotes(old, {sh000001:late, another:{price:50}});
  assert.equal(next.sh000001,first);
  assert.equal(next.other,old.other);
  assert.equal(old.another,undefined);
  const item = {id:"000001",qt:"sh000001",as_of:"2026-12-25",price:100};
  assert.equal(lookupRtQuote({...item,as_of:"2026-12-29"},next),null);
  const html = marketCards({global_markets:[item]},"000001",next);
  assert.match(html,/10:06/);
  assert.match(html,/101\.00/);
  assert.match(html,/\+1\.00%/);
  assert.doesNotMatch(html,/NaN|undefined/);
});

test("ETF coverage separates missing NAVs from zero flows and suppresses incomplete totals", () => {
  const d=comparisonFixture();
  for (const f of d.cn_etfs) { f.nav_as_of=f.shares_as_of; f.nav=1; }
  d.cn_etfs[1].nav_as_of="2000-01-01";
  d.cn_etfs[0].net_flow_yi=2.3;
  const html=coverageHTML(d);
  assert.match(html,/当日净值 <b>7\/8/);
  assert.match(html,/1\.0000 · 01\/01/);
  assert.match(html,/\+2\.30 亿元/);
  assert.match(html,/流入 1 只　流出 0 只　持平 7 只/);
  d.cn_etfs[3].net_flow_yi=null;
  assert.doesNotMatch(coverageHTML(d),/\+2\.30 亿元/);
  assert.match(coverageHTML(d),/待补齐 1 只/);
});

test("ETF brief keeps long NAV gaps in the disclosure table and distinguishes missing flows from zero", () => {
  const d=comparisonFixture();
  for (const f of d.cn_etfs) { f.nav=null; f.net_flow_yi=null; }
  const [brief,details]=coverageHTML(d).split("</summary>");
  assert.match(brief,/申赎待核验，暂不统计流向/);
  assert.doesNotMatch(brief,/流入 0 只|暂缺当日净值的 ETF/);
  assert.ok(details.includes(d.cn_etfs.map(x=>x.code).join("、")));
  for (const f of d.cn_etfs) f.shares_yi=null;
  assert.match(coverageHTML(d),/等待份额披露，暂不统计流向/);
});

test("One ETF disclosure summary keeps all rows and shows a genuine zero only on completion",()=>{
  const data=comparisonFixture();
  const html=coverageHTML(data);
  assert.equal((html.match(/<summary>/g)||[]).length,1);
  const summary=html.split("</summary>")[0];
  assert.match(summary,/0\.00 亿元/);
  assert.match(summary,/可计算申赎 <b>8\/8/);
  assert.equal((html.match(/data-fund=/g)||[]).length,8);
  data.cn_etfs[3].shares_yi=null;
  assert.doesNotMatch(coverageHTML(data),/0\.00 亿元/);
});

test("Company screen shows risk before the optional stress test and suppresses stale picks",()=>{
  const card={name:"示例公司",code:"000999",industry:"测试",risk:"客户集中"};
  const sample={day:"2026-12-29",pool:1,eligible:1,library:{cards:[card]},
    screen:{day:"2026-12-29",complete:true,qualified:[card.code],new:[],dropped:[],items:{
      "000999":{state:"pass",missing:[],reasons:[],free:1e8,coverage:2,pe:10,price:12,yield_pct:4}}}};
  const html=screeningHTML(sample);
  assert.match(html,/1 家待尽调/);
  assert.match(html,/客户集中[\s\S]*<details[^>]*>[\s\S]*2\.80%/);
  sample.screen.complete=false;
  const paused=screeningHTML(sample);
  assert.match(paused,/暂停新增/);
  assert.doesNotMatch(paused,/cp-idea|2\.80%/);
});

test("Share feedback survives dispatch and offline links point to the published dashboard", async () => {
  const {shareRoute}=await import("../docs/js/navigation.js");
  const saved = new Map(["navigator","location","setTimeout"].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  let result, restore;
  try {
    Object.defineProperty(globalThis,"location",{value:{protocol:"file:"},configurable:true});
    Object.defineProperty(globalThis,"navigator",{value:{clipboard:{writeText:async value=>{result=value;}}},configurable:true});
    globalThis.setTimeout = callback=>{restore=callback;};
    const button = {textContent:"分享链接"};
    await shareRoute(button,"#/tab/overview?temp=US");
    assert.equal(result,"https://135-github.github.io/global-flow-radar/#/tab/overview?temp=US");
    assert.equal(button.textContent,"已复制");
    restore();
    assert.equal(button.textContent,"分享链接");
    assert.equal(button.disabled,false);
  } finally {
    for (const [key,desc] of saved) {
      if (desc) Object.defineProperty(globalThis,key,desc);
      else delete globalThis[key];
    }
  }
});

test("Macro cards distinguish a saved quote from a fresh reading or a missing series", () => {
  const quote = {id: "jp_carry", status: "stale", note: "日期回退，保留上次核验记录"};
  const credit = {id: "us_credit_ratio", status: "ok"};
  const render = () => buildMacroKpisHtml({
    kpis: [{id: "jp_carry", title: "USD/JPY", value: "161.80", badge: "波动平稳", level: "ok"}],
    sources: [credit, quote],
  });
  assert.match(render(), /161\.80[\s\S]+沿用上次/);
  quote.status = "ok";
  assert.doesNotMatch(render(), /沿用上次|数据滞后|待更新/);
  credit.status = "stale";
  assert.match(render(), /附加指标待更新/);
  quote.status = "missing";
  assert.match(render(), /数据暂缺/);
  assert.doesNotMatch(render(), /161\.80|波动平稳/);
});

import { priceChart, profileHTML, renderDailyStock } from "../docs/js/views/dailyStockView.js";
import { project, mixes, screeningHTML, planHTML } from "../docs/js/views/compoundResearch.js";

test("Real returns, end-month contributions and withdrawals do not add dividends twice",()=>{
  const args={start:100,monthly:0,years:1,rate:10,inflation:10,take:0};
  const w=mixes.total[1];
  const base=project(args,w);
  assert.ok(Math.abs(base.net-110)<1e-8 && Math.abs(base.real-100)<1e-8);
  const draw=project({...args,take:5},w);
  assert.ok(Math.abs(draw.paid-5.5)<1e-8 && Math.abs(draw.kept-draw.paid-draw.net)<1e-8);
  const flat=project({...args,rate:0,monthly:10},w);
  assert.equal(flat.net,220);
  assert.equal(flat.invested,220);
  assert.equal(project(args,[100,0,0,0,0,0]).stress[0].pct,-30);
  assert.ok(project(args,mixes.balanced[1]).stress[0].pct>base.stress[0].pct);
  assert.equal(project(args,[20,0,0,0,10,0]),null);
  for(const years of [Infinity,0,2.5,51]) assert.equal(project({...args,years},w),null);
});
test("Long-term screen labels unavailable evidence and never presents a stale fund premium",()=>{
  const page=planHTML({meta:{market_dates:{CN:"2026-12-29"}},cn_etfs:[
    {code:"513500",as_of:"2026-12-29",nav_as_of:"2026-12-25",premium_pct:99.72}]});
  assert.doesNotMatch(page,/99.72|undefined|NaN/);
  assert.match(page,/折溢价待核实/);
  assert.match(screeningHTML({}),/暂缺/);
  const screen={day:"2026-12-29",items:{},new:[],dropped:[],qualified:[],complete:false};
  assert.match(screeningHTML({day:screen.day,screen}),/暂停新增/);
});

const stockSample = {
  code:"000001", name:"示例<公司>", industry:"行业", risk:"留意现金回款", pool:36, coverage:34, eligible:21,
  day:"2026-12-25", period:"2026-09-30", notice:"2026-10-28", financials_as_of:"2026-12-24",
  profit:1e8, revenue:4e8, core:9e7, growth:-2, sales_growth:3, cash:1.5e8, cash_ratio:1.25,
  roe:18, debt:30, medians:{roe:9,growth:3,debt:36,cash_ratio:1.1},
  prices:Array.from({length:61}, (_,i)=>[new Date(Date.UTC(2026,11,25+i-60)).toISOString().slice(0,10),100+i])
};
test("Company profile shows both sides, dated sources, and only safe links", () => {
  const html = profileHTML({...stockSample, note:{text:"<script>", url:"javascript:alert(1)"}});
  for (const text of ["为什么入选","需要留意","同比下降 2.00%","1.25 倍","示例&lt;公司&gt;","留意现金回款","沿用 2026-12-24","&lt;script&gt;"]) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /javascript:|NaN|undefined/);
  assert.throws(()=>profileHTML({...stockSample,cash:null}));
  assert.throws(()=>profileHTML({...stockSample,prices:stockSample.prices.slice(0,-1)}));
  assert.equal(findTools("每日一股")[0].id,"daily-stock");
});
test("Daily chart counts intervals and handles constant closing prices", () => {
  assert.match(priceChart(stockSample.prices,20), /近 20 日 \+14.29%/);
  const flat = priceChart(stockSample.prices.map(([d])=>[d,12]),60);
  assert.match(flat,/近 60 日 0.00%/);
  assert.doesNotMatch(flat,/NaN|Infinity/);
});
test("Daily issue rejects mismatched batches and never presents old picks as current", () => {
  const host = {querySelector:()=>null};
  const latest = {batch_id:"A",meta:{market_dates:{CN:"2026-12-28"}}};
  const doc = {batch_id:"A",day:"2026-12-28",issues:[stockSample],status:"price_pending"};
  assert.throws(()=>renderDailyStock(host,{...doc,batch_id:"B"},latest));
  assert.throws(()=>renderDailyStock(host,{...doc,day:"2026-12-25"},latest));
  assert.throws(()=>renderDailyStock(host,{...doc,status:"ready"},latest));
  renderDailyStock(host,doc,latest);
  assert.match(host.innerHTML,/等待下一次采集/);
  assert.match(host.innerHTML,/查看往期/);
  assert.doesNotMatch(host.innerHTML,/ds-sheet/);
});

import { earnings, band, matching, companyHTML, historyHTML } from "../docs/js/views/companyLibrary.js";

test("Company annual analysis requires five consecutive comparable years", () => {
  const rows = Array.from({length:5},(_,i)=>({year:2021+i,profit:10,core:100*1.1**i,cash:8,ratio:i/2}));
  const stats = earnings(rows);
  assert.equal(stats.profitable,5);
  assert.equal(stats.cashYears,3);
  assert.ok(Math.abs(stats.growth-10)<1e-6);
  assert.equal(earnings(rows.slice(1)).growth,null);
  rows[2].core=-1;
  assert.equal(earnings(rows).growth,null);
  assert.equal(earnings(rows).profitable,4);
  rows[2].year=2019;
  assert.equal(earnings(rows).full,false);
});
test("Valuation requires positive multiples and at least five peers",()=>{
  const g = {n:5, low:4, median:6, high:10};
  assert.equal(band(0,g,true),"不适用");
  assert.equal(band(-3,g,false),"低于区间");
  assert.equal(band(10,g,true),"区间内");
  assert.equal(band(20,g,true),"高于区间");
  assert.equal(band(20,{...g,n:4},true),"样本不足");
  assert.equal(band(null,g,true),"数据暂缺");
});
test("Library searches names, codes and sectors and escapes disclosures",()=>{
  const c = {code:"600519",name:"<公司>",org:"org",industry:"食品",board:"测试Ⅱ",risk:"<script>",
    annual:[],multiples:{},quality:{},dividends:{events:[{day:"2026-03-03",cash:12,url:"javascript:alert(1)"}]}};
  for(const name of ["600519","  公司 ","食品","测试"]) assert.deepEqual(matching([c],name),[c]);
  assert.equal(matching([c],"absent").length,0);
  const html=companyHTML(c,{day:"2026-12-25"});
  assert.doesNotMatch(html,/NaN|Infinity|javascript:|undefined|<script>/);
  assert.match(html,/&lt;公司&gt;/);
  assert.match(html,/五份年报尚未齐全/);
  assert.equal(findTools("好公司研究库")[0].id,"daily-stock");
});
test("Performance shows prices and benchmark differences only where measured",()=>{
  const html=historyHTML([{name:"演示",code:"000001",day:"2026-12-17",close:9,
    windows:{1:{day:"2026-12-18",stock:0,benchmark:-1},5:{day:"2026-12-24",benchmark:1}}}],"2026-12-25");
  assert.match(html,/差值 \+1.00 个百分点/);
  assert.match(html,/待补行情/);
  assert.equal((html.match(/未到期/g)||[]).length,2);
  assert.doesNotMatch(html,/NaN|Infinity|undefined/);
});

import * as research from "../docs/js/wealthModel.js";

test("US debt compounds effective interest and real growth plus inflation", () => {
  const p={...research.baseCase,rate:5,growth:2,inflation:3,years:20};
  const a=research.simulate(p);
  assert.equal(a.path.length,21);
  assert.ok(Math.abs(a.path[1]-(105/(1.02*1.03)+3))<1e-9);
  assert.ok(Math.abs(a.gap-(a.path[1]-p.debt))<1e-9);
  assert.ok(Math.abs(a.costs[1]-a.path[1]*.05/1.0506)<1e-9);
  assert.throws(()=>research.simulate({...p,years:6}),RangeError);
  assert.equal(research.simulate({...p,debt:0,spend:10}).path.at(-1),0);
});

test("TIC sums trades, retains end positions and rejects incomplete windows", () => {
  const r=[["2024-12",-1,9,60,2,1,4,1,50],["2025-01",4,1,66,null,2,3,5,52]];
  assert.deepEqual(research.windowFlow(r,"2025-01",2),["2025-01",3,10,66,null,3,7,6,52]);
  assert.deepEqual(research.windowFlow(r,"2025-02",2),[]);
  assert.deepEqual(research.windowFlow([["2024-11",1],r[1]],"2025-01",2),[]);
  assert.equal(research.growth([["2024-01",1],["2025-02",2]]),null);
});

test("Regime averages and medians exclude missing observations, retain zero", () => {
  const rows=[-5,0,2,19,null].map(SPY=>({regime:"a",outcomes:{SPY}}));
  rows.push({regime:"b",outcomes:{SPY:99}});
  const a=research.performance(rows,"a");
  assert.deepEqual(a[0],{key:"SPY",n:4,median:1,average:4,positive:50,low:-5});
  assert.equal(a[1].n,0);
  assert.equal(a[1].average,null);
});

import {personalRule, results, totalScore, shiftMonth} from "../docs/js/hypothesisModel.js";

test("Tracking has no apparent win rate or forward hits at registration",()=>{
  const scores=totalScore([{score:{passed:0,rounds:[],total:0}}]);
  assert.deepEqual(scores,{passed:0,rounds:0,observations:0});
  assert.deepEqual(totalScore([{score:{passed:1,rounds:[4,2],total:13}}]),{passed:1,rounds:2,observations:13});
});

test("Local forecasts start after submission, require the exact target month and preserve intermediate prices",()=>{
  const r=personalRule({asset:"TLT",side:"up",target:"5",title:"  idea ",months:"3"},"2026-12-26");
  assert.deepEqual([r.title,r.start,r.end],["idea","2027-01","2027-04"]);
  const prices={TLT:{"2026-12":{close:20},"2027-03":{close:110},"2027-05":{close:50}}};
  assert.equal(results(r,{prices}).state,"等待起点");
  prices.TLT["2027-01"]={close:100};
  assert.equal(results(r,{prices}).state,"观察中");
  prices.TLT["2027-04"]={close:105};
  const done=results(r,{prices});
  assert.equal(done.state,"通过");
  assert.deepEqual(done.series.map(row=>row.month),["2027-03","2027-04"]);
  assert.equal(results({...r,side:"down"},{prices}).state,"失效");
  prices.TLT["2027-04"]={close:95};
  assert.equal(results({...r,side:"down"},{prices}).state,"通过");
  assert.equal(shiftMonth("2027-12",12),"2028-12");
});

test("Local forecasts reject invalid direction, horizon, ticker and threshold",()=>{
  const base={asset:"SPY",side:"up",target:10,title:"test",months:6};
  for(const patch of [{asset:"constructor"},{months:5},{title:" "},{target:""},{target:"NaN"},{side:"maybe"},{target:-1}])
    assert.throws(()=>personalRule({...base,...patch},"2027-01-01"));
});

import {mergeBackup} from "../docs/js/hypothesisModel.js";
test("Forecast import is a union, ignores supplied scores and keeps the original",()=>{
  const r=personalRule({asset:"GLD",side:"down",months:3,target:5,title:"test"},"2026-12-26");
  const other={...r,title:"other",results:{hit:true},note:"never copied"};
  const data={mode:"mine",payload:[r,other,other]};
  const restored=mergeBackup([r],data,"2027-01-01");
  assert.equal(restored.added,1);
  assert.equal(restored.duplicates,2);
  assert.deepEqual(restored.rows,[r,{...r,title:"other"}]);
  assert.equal(mergeBackup(restored.rows,data,"2027-01-01").added,0);
});
test("Reject entire backup on invalid dates, shape, forged periods or public register",()=>{
  const r=personalRule({asset:"GLD",side:"down",months:3,target:5,title:"ok"},"2026-12-26");
  const old=[r];
  for(const patch of [{created:"2027-02-30"},{start:"2026-03"},{created:"2031-01-01"},{end:"2029-09"},{asset:"bad"},{target:"5"},{title:42}])
    assert.throws(()=>mergeBackup(old,{mode:"mine",payload:[{...r,title:"extra"},{...r,...patch}]},"2027-03-01"));
  assert.throws(()=>mergeBackup(old,{mode:"public",payload:[]},"2027-03-01"));
  assert.deepEqual(old,[r]);
});

import * as decisionModel from "../docs/js/decisionModel.js";
test("Decision replay sums signed contributions in CNY and preserves uninvested cash",()=>{
  const r=decisionModel.evaluate({A:50,B:25},{A:-20,B:4},100000,9);
  assert.equal(r.money,-9000);
  assert.equal(r.change,-9);
  assert.equal(r.breached,true);
  assert.equal(r.cash,25);
  assert.equal(r.rows[0].money,-10000);
});
test("Decision stress rejects unsupported weights, missing quotes and leverage",()=>{
  for(const w of [{A:101},{A:-2},{A:NaN},{A:70,B:31},{A:0},{}])
    assert.ok(decisionModel.evaluate(w,{A:2,B:1},500,10).error);
  assert.ok(decisionModel.evaluate({A:1},{A:null},500,10).error);
  assert.ok(decisionModel.evaluate({A:1},{A:-101},500,10).error);
  assert.ok(decisionModel.evaluate({A:1},{A:1},500,0).error);
});
test("Stress import groups duplicates without silently dropping unsupported holdings",()=>{
  const rows=[{symbolId:"A",shares:1,mvCny:10},{symbolId:"B",shares:1,mvCny:20},{symbolId:"A",shares:1,mvCny:10}];
  assert.ok(decisionModel.mapPositions(rows,{A:{}}).error);
  assert.deepEqual(decisionModel.mapPositions(rows,{A:{},B:{}}),{amount:40,weights:{A:50,B:50}});
});
test("Rolling samples include prior endpoints only and reject incomplete prices",()=>{
  const d={prices:{A:{"2025-01":100,"2025-02":110,"2025-03":99,"2025-04":500}},anchor:"2025-03",
           features:{"2025-01":[],"2025-02":[],"2025-03":[]},matches:{1:[{month:"2024-12",end:"2025-01"}]}};
  const r=decisionModel.benchmark(d,1,{A:100},1000,10);
  assert.equal(r.n,2);assert.ok(Math.abs(r.median)<1e-7);
  assert.equal(decisionModel.summarize(decisionModel.samples(d,1,{A:100},1000,10)).n,0);
});
test("Personal threshold only runs with current, complete observations",()=>{
  const d={ready:true,anchor:"2026-12",prices:{GLD:{"2026-09":100,"2026-12":92}}};
  const rule={asset:"GLD",months:3,limit:10};
  assert.equal(decisionModel.priceAlert(d,rule).state,"watch");
  assert.equal(decisionModel.priceAlert(d,{...rule,limit:8}).state,"failed");
  assert.equal(decisionModel.priceAlert(d,{...rule,months:6}).state,"missing");
  assert.equal(decisionModel.priceAlert({...d,ready:false},rule).state,"missing");
});

test("All scenario previews use the editable calculator and cash weight",()=>{
  const w=decisionModel.presets.balanced;
  const scenarios=decisionModel.scenarioResults(w,100000,9);
  assert.deepEqual(scenarios.map(x=>Number(x.change.toFixed(2))),[-9.1,-7.8,-6.1]);
  for(const {key,...r} of scenarios)
    assert.deepEqual(r,decisionModel.evaluate(w,decisionModel.shocksFor(w,key),100000,9));
  assert.equal(decisionModel.scenarioResults({SPY:40},100000,8)[0].cash,60);
  assert.ok(decisionModel.scenarioResults({SPY:101},100000,8).every(x=>x.error));
});

test("Personal alerts accept older settings, keep separate horizons and prefer the most recent limit",()=>{
  const old={asset:"SPY",months:3,limit:5};
  const names={SPY:"SPY",GLD:"GLD"};
  assert.deepEqual(decisionModel.savedLimits(old,names),[old]);
  const next={...old,limit:7};
  const one={...old,months:1},gold={...old,asset:"GLD"};
  assert.deepEqual(decisionModel.savedLimits([next,old,one,gold,null,{}, {...old,asset:"__proto__"},
    {...old,months:0},{...old,months:6,limit:-1},{...old,months:6,limit:"5"}],names),[next,one,gold]);
});

test("Loss allowances distinguish excess loss, equality, gains and invalid input",()=>{
  const evaluate=(shock)=>decisionModel.evaluate({SPY:100},{SPY:shock},100000,10);
  assert.equal(decisionModel.availableLoss(evaluate(-12),100000,10).remaining,-2000);
  assert.equal(decisionModel.availableLoss(evaluate(-10),100000,10).used,100);
  assert.equal(decisionModel.availableLoss(evaluate(15),100000,10).remaining,10000);
  assert.equal(decisionModel.availableLoss(evaluate(NaN),100000,10),null);
  assert.ok(evaluate(Number.MAX_VALUE).error);
});

test("Valuation disclosures identify only the funds estimated on a different date",()=>{
  const f={id:"A",flow_as_of:"2026-12-25",net_flow_yi:0,flow_audit:{valuation_date:"2026-12-24"}};
  const rows=[f,{...f,id:"B"},{...f,id:"C",flow_as_of:"2026-12-24"},
    {...f,id:"D",net_flow_yi:null},{...f,id:"E",flow_audit:null},
    {...f,id:"F",flow_audit:{valuation_date:"2026-12-25"}}];
  assert.equal(decisionModel.estimateDates({meta:{market_dates:{CN:f.flow_as_of}},cn_etfs:rows}),
    "A、B 采用 2026-12-24 净值。E 净值日期待核对");
  assert.equal(decisionModel.estimateDates(null),"");
  const close={...f,flow_audit:{valuation_date:f.flow_as_of,method:"按收盘价估算（净值暂未披露）"}};
  assert.equal(decisionModel.estimateDates({meta:{market_dates:{CN:f.flow_as_of}},cn_etfs:[close]}),"A 采用收盘价估算");
  assert.ok(!auditView(close).includes("东方财富"));
});

async function isolatedSnapshot(t) {
  const storage=new Map(),requests=[];
  const files={};
  for (const name of ["latest","history","analytics","decision","trust","wealth","daily_stock","macro","institutions","positioning","sentinel"])
    files[name]=JSON.parse(fs.readFileSync(new URL("../docs/data/"+name+".json",import.meta.url),"utf8"));
  for(const [name,value] of Object.entries({
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},window:{},
    fetch:async url=>{
      const key=String(url).split("/").pop().split(".")[0];
      requests.push(key);
      return {ok:true,json:async()=>files[key]};
    }
  })){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name];});
  }
  let n=0;
  const fresh=()=>import("../docs/js/data.js?cache-test="+encodeURIComponent(t.name)+"-"+n++);
  const loader=await fresh();
  await loader.loadMarketData();
  requests.length=0;
  return {loader,fresh,files,storage,requests};
}

test("Warm verification skips history only when the same sealed batch is valid",async t=>{
  const {fresh,files,requests}=await isolatedSnapshot(t);
  const check=async()=>{
    const next=await fresh();
    assert.ok(next.loadCachedMarketData());
    window.__GFR_PREFETCH__={promises:[Promise.resolve(files.latest)],stamp:Date.now()};
    return next.loadMarketData();
  };
  assert.equal((await check()).latest.batch_id,files.latest.batch_id);
  assert.deepEqual(requests,[]);
  for(const k of ["latest","history","analytics"])files[k]={...files[k],batch_id:"new"};
  assert.equal((await check()).latest.batch_id,"new");
  assert.deepEqual(requests,["history","analytics"]);
});

test("Reopening verified chapters works without network or mixed snapshots",async t=>{
  const {loader,fresh,files,requests}=await isolatedSnapshot(t);
  const keys=["loadDecision","loadTrust","loadWealth","loadDailyStock","loadMacroData","loadPositioningData","loadInstitutionsData","loadSentinelData"];
  for(const k of keys)assert.equal((await loader[k]()).batch_id,files.latest.batch_id);
  assert.equal(requests.length,keys.length);
  const second=await fresh();
  second.loadCachedMarketData();
  for(const k of keys)assert.equal((await second[k]()).batch_id,files.latest.batch_id);
  assert.equal(requests.length,keys.length);
  for(const k of ["latest","history","analytics"])files[k]={...files[k],batch_id:"new"};
  await second.loadMarketData();
  assert.equal(await second.loadDecision(),null);
  files.decision={...files.decision,batch_id:"new",generated_at:"wrong"};
  assert.equal(await second.loadDecision(),null);
  files.decision.generated_at=files.latest.meta.generated_at;
  assert.equal((await second.loadDecision()).batch_id,"new");
});

test("A valid preloaded chapter is consumed once and a broken disk cache is ignored",async t=>{
  const {loader,files,requests,fresh,storage}=await isolatedSnapshot(t);
  window.__GFR_CHAPTER__={stamp:Date.now(),key:"decision",request:Promise.resolve(files.decision)};
  assert.equal((await loader.loadDecision()).batch_id,files.latest.batch_id);
  assert.equal(window.__GFR_CHAPTER__,undefined);
  assert.equal(requests.length,0);
  const key=[...storage.keys()].find(k=>k.endsWith(":decision"));
  assert.ok(key);
  storage.set(key,"{");
  const second=await fresh();
  second.loadCachedMarketData();
  localStorage.setItem=()=>{throw Error("Quota exceeded")};
  assert.equal((await second.loadDecision()).batch_id,files.latest.batch_id);
  assert.deepEqual(requests,["decision"]);
});

test("An unexpected batch cannot update the active snapshot or cache",async t=>{
  const {loader,files}=await isolatedSnapshot(t);
  const before=(await loader.loadMarketData()).latest.batch_id;
  for(const k of ["latest","history","analytics"])files[k]={...files[k],batch_id:"intermediate"};
  assert.equal(await loader.loadMarketData(id=>id==="expected"),null);
  assert.equal(loader.loadCachedMarketData().latest.batch_id,before);
  assert.equal((await loader.loadMarketData(id=>id==="intermediate")).latest.batch_id,"intermediate");
});

test("A late old refresh cannot roll a newer snapshot backwards",async t=>{
  const {loader,files}=await isolatedSnapshot(t);
  let release;
  window.__GFR_PREFETCH__={stamp:Date.now(),promises:[new Promise(resolve=>{release=resolve}),Promise.resolve(files.history),Promise.resolve(files.analytics)]};
  const slow=loader.loadMarketData();
  const previous=files.latest;
  for(const k of ["latest","history","analytics"])files[k]={...files[k],batch_id:"next"};
  files.latest.meta={...previous.meta,generated_at:"2099-12-25T12:34:00+08:00"};
  assert.equal((await loader.loadMarketData()).latest.batch_id,"next");
  release(previous);
  assert.equal((await slow).latest.batch_id,"next");
  assert.equal(loader.loadCachedMarketData().latest.batch_id,"next");
});

test("Quote search accepts multiple tickers, full-width punctuation and market-specific codes",()=>{
  const rows=[
    {id:"SPY",name:"标普 500 ETF",starred:true},
    {id:"2800",symbol:"2800.HK",qt:"hk02800"},
    {id:"510500",name:"中证 500 ETF",exchange:"SSE",starred:true},
    {id:"000001",symbol:"000001.SZ"}
  ].map(x=>({...x,search:quoteSearchKey(x)}));
  const ids=(query,watch)=>filterQuotes(rows,query,watch).map(x=>x.id);
  assert.deepEqual(ids("spy，０２８００.HK SH510500"),["SPY","2800","510500"]);
  assert.deepEqual(ids("hk2800、SPY",true),["SPY"]);
  assert.deepEqual(ids("标普 500"),["SPY"]);
  assert.deepEqual(ids("510500.SZ sh000001"),[]);
  assert.deepEqual(ids("　",true),["SPY","510500"]);
});

test("Quote dates distinguish cached prices from intraday timestamps and missing time",()=>{
  const row={as_of:"2026-06-01",data_source:"本地历史缓存(降级)"};
  assert.equal(quoteStamp(row),"缓存 · 2026-06-01");
  assert.equal(quoteStamp(row,{quoteTime:"2026-06-02 09:41:02",delayLabel:"延迟15分钟"}),"延迟15分钟 · 2026-06-02 09:41:02");
  assert.equal(quoteStamp(row,{}),"盘中 · 时间待核对");
  assert.equal(quoteStamp({}),"收盘 · 日期待核对");
});

test("A complete Hong Kong ticker does not select an unrelated longer mainland ticker",()=>{
  const rows = ["2800","512800","2828","SPY"].map(id=>({id,search:quoteSearchKey({id})}));
  assert.deepEqual(filterQuotes(rows,"SPY 2800 2828").map(x=>x.id),["2800","2828","SPY"]);
  assert.deepEqual(filterQuotes(rows.slice(1),"2800",false,rows),[]);
  assert.deepEqual(filterQuotes(rows,"5128").map(x=>x.id),["512800"]);
});

test("A missing daily move uses the correct previous session and preserves a real zero",()=>{
  const bars=[["2026-01-02",0,0,0,100],["2026-01-05",0,0,0,110]];
  assert.equal(computePeriodReturns(bars)[0].pct,10);
  assert.equal(computePeriodReturns(bars,121,null,"2026-01-06")[0].pct,10);
  assert.equal(computePeriodReturns(bars,121,0,"2026-01-06")[0].pct,0);
  assert.equal(computePeriodReturns(bars,121,null,"2026-01-09")[1].pct,21);
});

test("Detail prices never borrow OHLC from a previous day for an incomplete intraday quote",async()=>{
  const {detailSession}=await import("../docs/js/views/detailHeader.js");
  const item={as_of:"2026-01-02",open:11,prev_close:10,high:12,low:9,amplitude_pct:30};
  assert.equal(detailSession(item,null).range,30);
  assert.equal(detailSession(item,{quoteTime:"2026-01-02 13:00:00"}).open,11);
  const live=detailSession(item,{quoteTime:"2026-01-05 09:42:00",prevClose:11});
  assert.deepEqual(live,{prev:11,open:null,high:null,low:null,range:null});
});

test("Price alerts support three decimals and either direction without duplicate active rules",async()=>{
  const {validatePriceAlert}=await import("../docs/js/priceAlerts.js");
  const catalog=new Map([["SPY",{}]]);
  const base={symbol:" spy ",op:"<=",value:1.125};
  const {rule}=validatePriceAlert(base,catalog,[]);
  assert.deepEqual(rule,{symbol:"SPY",op:"<=",value:1.125,triggered:false});
  assert.ok(validatePriceAlert(base,catalog,[rule]).error);
  assert.ok(validatePriceAlert(base,catalog,[{...rule,triggered:true}]).rule);
  assert.ok(validatePriceAlert({...base,op:">="},catalog,[rule]).rule);
  for(const patch of [{op:"="},{symbol:"XYZ"},{value:0},{value:NaN},{value:-1}])
    assert.ok(validatePriceAlert({...base,...patch},catalog,[]).error);
});

test("The compact trend preserves units, zero volume and closing dates, rejecting a mismatched quote",()=>{
  const id="000001", rows=[["2026-12-23",10,11,0],["2026-12-25",11,12,null]];
  const latest={global_markets:[{id,as_of:"2026-12-25",price:12}],dashboard:{trend:{id,unit:"shares",rows}}};
  const series=openingSeries(latest);
  assert.equal(series.volume_unit,"shares");
  assert.deepEqual(series.bars,[["2026-12-23",10,null,null,11,0],["2026-12-25",11,null,null,12,null]]);
  for (const patch of [{id:"other"},{rows:[rows[1],rows[1]]},{rows:[rows[0],["2026-12-25",10,11,50]]},
    {rows:[rows[0],["2026-12-26",11,12,50]]},{rows:[["bad"],rows[1]]}]) {
    assert.equal(openingSeries({...latest,dashboard:{trend:{...latest.dashboard.trend,...patch}}}),null);
  }
  assert.equal(openingSeries({}),null);
});

test("Chapter shortcuts accept known sections, disregard duplicates and corrupted settings",async()=>{
  const {favoriteSections}=await import("../docs/js/views/sectionFinder.js");
  assert.deepEqual(favoriteSections('["decision-center","decision-center","no-such","sec-detail-hero","trust-center"]'),["decision-center","trust-center"]);
  assert.deepEqual(favoriteSections("bad"),[]);
  assert.deepEqual(favoriteSections("{}"),[]);
  assert.deepEqual(favoriteSections('["study-cards","study-plan","study-bad","study-track","study-daily"]'),["study-cards","study-plan","study-track","study-daily"]);
});

test("Tool search normalizes multi-word queries and opens the right company study",async()=>{
  const {findTools,openSection}=await import("../docs/js/navigation.js");
  const before=globalThis.location;
  try {
    globalThis.location={hash:""};
    for(const [query,mode] of [["每日一股","daily"],["公司档案","cards"],["入选表现","track"],["资产配比","plan"]]){
      const [hit]=findTools(query);
      assert.equal(hit.id,"daily-stock");
      assert.equal(hit.study,mode);
      openSection(hit.id,hit.study);
      assert.equal(globalThis.location.hash,"#/tab/overview?section=daily-stock&study="+mode);
    }
    openSection("daily-stock","constructor");
    assert.equal(globalThis.location.hash,"#/tab/overview?section=daily-stock");
    assert.equal(findTools("  ＥＴＦ   净值 ")[0].id,"etf-coverage");
    assert.equal(findTools("  ")[0],undefined);
    assert.equal(findTools("好公司研究库")[0].region,"好公司研究库");
    assert.equal(findTools("资产配置")[0].id,"sec-calc-main");
  } finally {
    if(before===undefined) delete globalThis.location;
    else globalThis.location=before;
  }
});

import {readBook, availability, splitBudget, simulate, summary as fundSummary, reference as marketReference} from "../docs/js/fundBook.js";

const trialFund = (patch={})=>({
  name:"模拟基金",code:"",group:"large",amount:500,gain:0,yesterday:null,
  weight:5000,status:"open",checked:"2024-02-29",...patch
});
test("Fund book combines matching benchmarks but keeps candidates and pending purchases out",()=>{
  const rows=[trialFund(),trialFund({gain:-20}),trialFund({amount:0}),trialFund({group:"other",gain:null})];
  const s=fundSummary(rows);
  assert.equal(s.total,1500);
  assert.equal(s.held.length,3);
  assert.equal(s.gain,null);
  assert.equal(s.yesterday,null);
  assert.equal(s.overlap.length,1);
  assert.equal(s.overlap[0].amount,1000);
  assert.equal(fundSummary([trialFund({group:"pure"}),trialFund({group:"pure"})]).overlap.length,0);
});
test("Channel checks expire on Beijing calendar days and caps never shift to other funds",()=>{
  const one=trialFund({code:"000123"}),two=trialFund({code:"000124",status:"capped",limit:20});
  assert.equal(availability(one,"2024-03-01"),"unknown");
  assert.equal(availability(two,"2024-02-29"),"capped");
  const plan=splitBudget([one,two],101,"2024-02-29");
  assert.deepEqual(plan.lines.map(x=>[x.target,x.available]),[[51,51],[50,20]]);
  assert.equal(plan.heldBack,30);
  assert.equal(splitBudget([one,two],101,"2024-03-01").heldBack,101);
  assert.equal(splitBudget([one],1000),null);
  assert.equal(splitBudget([trialFund({status:"closed",weight:10000})],1000,"2024-02-29").heldBack,1000);
});
test("Fund backup rejects malformed data and duplicate share codes",()=>{
  const parse=(...rows)=>readBook(JSON.stringify({version:1,rows,budget:0}));
  const r=trialFund({code:"000123"});
  assert.equal(parse(r).rows[0].code,"000123");
  assert.throws(()=>parse(r,r));
  for(const patch of [{amount:-1},{gain:1.1},{code:"x"},{checked:"2024-02-30"},{status:"capped"},{group:"constructor"},{status:"open",checked:""}])
    assert.throws(()=>parse(trialFund(patch)));
});
test("Monthly contributions use month-end cash flows, including negative scenarios",()=>{
  assert.deepEqual(simulate(10000,1000,1,0),{principal:22000,balance:22000});
  assert.equal(simulate(10000,0,1,-10).balance,9000);
  assert.equal(simulate(0,1000,1,12).balance,Math.round(1000*.12/(1.12**(1/12)-1)));
  assert.equal(simulate(0,1000,0,12),null);
});
test("Reference quotes suppress stale dates, mismatches, demo and anomalous prices",()=>{
  const check=patch=>marketReference({global_markets:[{id:"SPY",price:101,prev_close:100,change_pct:1,as_of:"2026-01-06",...patch}]},"SPY","2026-01-07");
  assert.equal(check({}).move,1);
  for(const patch of [{price:103},{prev_close:0},{anomaly:"conflict"},{expected_close:"2026-01-07"},{as_of:"2026-01-08"},{as_of:"2026-01-02"}])
    assert.equal(check(patch),null);
  assert.equal(marketReference({meta:{is_demo_seed:true},bonds:{cn_curve:[{tenor:"2Y",change_bp:0,yield:2,as_of:"2026-01-06"}]}},"2Y","2026-01-07"),null);
});

import {compareFunds,currentTargets,progress,rebalance,stress} from "../docs/js/fundResearch.js";
const bookRead=(data)=>readBook(JSON.stringify({version:1,rows:[],budget:0,...data}));
const event=(date,kind,amount)=>({date,kind,amount});
test("Only comparable, verified shares with matching fee periods compete on cost",()=>{
  const row=trialFund({code:"123456",profile:{annual:.5,buy:0,sell:0,term:36}});
  const costlier={...row,profile:{...row.profile,buy:1}};
  const list=compareFunds([costlier,row,{...row,profile:{}},{...row,group:"sp"},
    {...row,partial:true},{...row,limit:9999,status:"capped"}],"large",10000,36,row.checked);
  assert.equal(list.length,5);
  assert.deepEqual(list.filter(x=>x.eligible).map(x=>x.cost),[150,248]);
  assert.equal(list[2].cost,null);
  for(const [term,day] of [[12,row.checked],[36,"2024-03-01"]])
    assert.equal(compareFunds([row],"large",500,term,day)[0].eligible,false);
  const [bond]=compareFunds([{...row,group:"pure"}],"pure",10000,36,row.checked);
  assert.equal(bond.eligible,false);
  assert.equal(bond.cost,150);
});
test("Book round-trips typed research data and rejects duplicated focus and invalid goals",()=>{
  const row=trialFund({focus:true,route:true,profile:{buy:0,term:12,annual:.25}});
  const restored=bookRead({rows:[row],targets:{cn:10000},topup:20,events:[event("2024-01-01","value",20)]});
  assert.deepEqual(bookRead(restored),restored);
  assert.deepEqual(bookRead({rows:[trialFund()]}).events,[]);
  for(const entry of [{rows:[row,row]},{rows:[row,{...row,group:"broad"}]},
    {rows:[{...row,profile:{annual:-2}}]},{targets:{cn:9999},topup:100},{targets:{us:10000},topup:-1}])
    assert.throws(()=>bookRead(entry));
});
test("New deposits fill positive deficits without moving or double counting blocked orders",()=>{
  const rows=[trialFund({amount:1000,route:true}),trialFund({amount:500}),
    trialFund({code:"000125",group:"pure",amount:0,status:"capped",limit:50,route:true})];
  const r=rebalance(rows,{cn:5000,bond:3000,gold:2000},501,rows[0].checked);
  assert.deepEqual(r.lines.map(x=>x.target),[0,0,301,200,0,0,0]);
  assert.equal(r.after,1550);
  assert.equal(r.heldBack,451);
  assert.equal(rebalance(rows,{cn:10000},1,"2030-01-01").heldBack,1);
  assert.equal(rebalance(rows,{cn:9999},100),null);
  assert.equal(rebalance(rows,{cn:10000},-1),null);
});
test("Rounded targets and deposit allocations conserve cents across portfolios",()=>{
  for(let n=1;n<=100;n++){
    const rows=["sp","bank","large","cash","other","gold"].map((group,i)=>trialFund({group,code:String(100000+i),amount:((n+17)*i+1)**2,route:true}));
    const targets=currentTargets(rows);
    assert.equal(Object.values(targets).reduce((a,b)=>a+b),10000);
    const plan=rebalance(rows,targets,n*23,rows[0].checked);
    assert.equal(plan.placed,n*23);
    assert.equal(plan.lines.reduce((a,b)=>a+b.after,0),plan.total+n*23);
    assert.equal(plan.heldBack,0);
  }
});
test("Simultaneous shocks compound USD and equity moves and require a bond duration",()=>{
  const rows=["sp","gold","long","large","cash"].map(group=>trialFund({group,amount:10000}));
  const r=stress(rows,{us:-10,fx:10,bp:50,duration:4,gold:3,cn:-1});
  assert.equal(r.lines.find(l=>l.key==="us").diff,-100);
  assert.equal(r.lines.find(l=>l.key==="bond").diff,-200);
  assert.equal(r.after,49900);
  assert.equal(stress(rows,{bp:20}),null);
  assert.equal(stress(rows,{bp:20,duration:0}),null);
  assert.equal(stress(rows,{us:-101}),null);
  assert.equal(stress(rows,{}).after,50000);
});
test("External contributions do not inflate profit, valuations do not double as flows",()=>{
  const events=[event("2022-01-01","value",10000),event("2022-03-01","in",5000),
    event("2022-03-01","value",16000),event("2022-04-01","out",2000),event("2022-05-05","dividend",250),
    event("2022-12-01","value",14000),event("2022-12-03","in",500)];
  const r=progress(bookRead({events:events.reverse()}).events);
  assert.equal(r.end.profit,1250);
  assert.equal(r.end.paid,5000);
  assert.equal(r.pending,1);
  assert.equal(r.rate,null);
});
test("Annualized performance follows dated external flows and suppresses ambiguous roots",()=>{
  const start=event("2022-01-01","value",10000),end=event("2023-01-01","value",11000);
  assert.ok(Math.abs(progress([start,end]).rate-10)<1e-6);
  assert.ok(Math.abs(progress([start,{...end,amount:8000}]).rate+20)<1e-6);
  assert.ok(Math.abs(progress([start,event(end.date,"dividend",1000),{...end,amount:10000}]).rate-10)<1e-6);
  assert.equal(progress([start,event("2022-03-01","out",1000),event("2022-04-01","in",100),end]).rate,null);
  assert.equal(progress([start,{...end,amount:0}]).rate,null);
  assert.equal(progress([start]).rate,null);
  assert.equal(progress([]).pending,0);
});
test("Dated ledger enforces chronological opening, valid dates and one value per day",()=>{
  const opening=event("2023-01-01","value",1000);
  for(const bad of [opening,event("2023-01-01","in",500),event("2022-01-01","in",100),
    event("2023-02-29","value",100),event("2099-01-01","value",10),event("2024-01-01","out",0),
    event("2024-01-01","sell",200),event("2024-01-01","dividend",7.5)])
    assert.throws(()=>bookRead({events:[opening,bad]}));
});

import {contribution,strategies} from "../docs/js/fundGuide.js";
test("Every scenario allocates only new cash by positive gap and conserves whole yuan",()=>{
  for(const [i,profile] of strategies.entries()){
    assert.deepEqual(contribution([],i,100).lines.map(l=>l.add),profile.weights);
    for(const n of [1,37,201,99999]){
      const r=contribution([trialFund({amount:90000000,group:"nas"}),trialFund({group:"sp"})],i,n);
      assert.equal(r.lines.reduce((s,l)=>s+l.add,0),n);
      assert.equal(r.lines[3].add,0);
      assert.equal(r.held,n*100);
    }
  }
  assert.equal(contribution([],1,0),null);
  assert.equal(contribution([],3,100),null);
  assert.equal(contribution([],0,1.2),null);
});
test("Other assets suspend five-way allocation and expired purchase checks cannot be used",()=>{
  const pick=trialFund({code:"161125",group:"sp",amount:0,guidePick:true,status:"capped",limit:150});
  assert.equal(contribution([pick],1,100,pick.checked).lines[2].today,150);
  assert.equal(contribution([pick],1,100,"2024-03-01").lines[2].today,0);
  for(const group of ["other","overseas","cash"]){
    const plan=contribution([pick,trialFund({group})],1,100,pick.checked);
    assert.equal(plan.current,null);
    assert.equal(plan.held,10000);
    assert.equal(plan.lines.reduce((s,l)=>s+l.add,0),0);
  }
});
test("Independent fund choices persist across backups without affecting the manual plan",()=>{
  const sp=trialFund({group:"sp",guidePick:true}),nas=trialFund({group:"nas",guidePick:true});
  const r=bookRead({rows:[sp,nas],guide:{choice:2,budget:700}});
  assert.equal(r.guide.choice,2);
  assert.equal(r.rows[0].weight,5000);
  assert.equal(r.rows[1].guidePick,true);
  assert.throws(()=>bookRead({rows:[sp,sp]}));
  assert.throws(()=>bookRead({guide:{choice:1,budget:0}}));
});

import {evaluate as inspectCompany,assess as inspectFund,nextDeposit,lanes,low as doubleLow,usable as usableInput} from "../docs/js/discovery.js";
import {directoryStatus,participation,valuationReadout,universe as researchUniverse} from "../docs/js/discovery.js";
test("Distributor listing is dated, share-specific and independent of personal purchase status",()=>{
  const day="2026-12-30", stamp="2026-09-30";
  const links=[{code:"110020",weight:1.4,day:stamp}];
  const funds=["110020","007339"].map(code=>({code,group:"large"}));
  const data={day,positions:{"110020":{day:stamp,etf:"510310"}},channels:{"110020":{day,state:"listed"}}};
  const project=rows=>participation({links},funds,rows,data,day);
  assert.deepEqual(project([]).map(p=>[p.fund.code,p.allowed,!!p.directory]),
    [["110020",false,true],["007339",false,false]]);
  const c={code:"007339",group:"large",checked:day,status:"capped",limit:120};
  assert.deepEqual(project([c]).map(p=>[p.fund.code,p.allowed]),[["007339",true],["110020",false]]);
  for(const change of [{partial:true},{limit:0},{checked:"2026-12-29"},{group:"broad"},{status:"closed"}])
    assert.ok(!project([{...c,...change}]).some(p=>p.allowed));
  assert.equal(directoryStatus(data,"110020","2027-01-01"),null);
  assert.equal(directoryStatus({...data,errors:["channels/110020/unavailable"]},"110020",day),null);
  assert.equal(participation({links},funds,[c],data,"2027-01-15").length,0);
});

test("Peer gaps and fixed-price earnings scenario never invent an absolute fair price",()=>{
  const c={priceReady:true,cheap:true,card:{pe:16,pb:3,close:60,multiples:{pe:{median:20},pb:{median:4}}}};
  const out=valuationReadout(c);
  assert.equal(out.stress,20);
  assert.ok(Math.abs(out.peGap+20)<1e-8);
  assert.equal(out.pbGap,-25);
  assert.equal(valuationReadout({...c,priceReady:false}),null);
});

test("A fund report from a different batch cannot create a company match",()=>{
  const day="2026-12-30",period="2026-09-30",code="300001";
  const stock={day,reports:[],batch_id:"current",library:{day,period,cards:[{code}]}};
  const positions={"110020":{day:period,top:[{code,weight:1}]}};
  const match=batch_id=>researchUniverse(stock,{day,batch_id,period,positions},day)[0].links;
  assert.equal(match("current").length,1);
  assert.equal(match("older").length,0);
});

import {lookThrough,overlap as observedOverlap,exposure as observedEquities,depositOptions,
  ledger as personalLedger,benchmark as sameFlows,historical as navHistory} from "../docs/js/compound.js";

function compoundSource(){
  const day="2026-12-30",period="2026-09-30";
  return {day,errors:[],feeders:{"110020":{day:period,etf:"510310",weight:92,direct:[
    {code:"000001",name:"One",weight:1},{code:"000003",name:"Three",weight:2}]}},
    positions:{"110020":{day:period,etf:"510310",top:[
    {code:"000001",name:"One",weight:10},{code:"000002",name:"Two",weight:5}]}}};
}
test("Reported indirect and direct equity weights add once, with explicit unobserved balance",()=>{
  const d=compoundSource();
  const a=lookThrough(d,"110020",d.day);
  assert.equal(a.stocks.length,3);
  assert.ok(Math.abs(a.stocks[0].weight-10.2)<1e-8);
  assert.ok(Math.abs(a.cover-16.8)<1e-8);
  assert.equal(observedOverlap(a,lookThrough(d,"007339",d.day)).same,true);
  const book=observedEquities([{code:"110020",amount:10000,group:"large"},{code:"007339",amount:5000,group:"large"},
    {amount:15000,group:"large",code:""},{amount:400,group:"large",code:"110020",partial:true}],d,d.day);
  assert.equal(book.used.length,2);
  assert.equal(book.unmatched.length,2);
  assert.equal(book.stocks[0].legs.length,2);
  assert.equal(Math.round(book.known),2520);
  assert.equal(book.total,30400);
  assert.equal(book.known+book.unknown,book.total);
});
test("Reports with different dates, stale feeds and duplicates cannot produce weights",()=>{
  const d=compoundSource(),a=lookThrough(d,"110020",d.day);
  assert.equal(observedOverlap(a,{...a,day:"2026-06-30"}),null);
  assert.equal(observedOverlap(a,{...a,base:"110026",stocks:[{code:"000001",weight:4}]}).weight,4);
  assert.equal(lookThrough(d,"110020","2027-01-30"),null);
  d.errors=["feeders/110020/Timeout"];
  assert.equal(lookThrough(d,"110020",d.day),null);
  d.errors=[];d.feeders["110020"].day="2026-09-29";
  assert.equal(lookThrough(d,"110020",d.day),null);
  d.feeders["110020"].day="2026-09-30";
  d.positions["110020"].top.push(d.positions["110020"].top[0]);
  assert.equal(lookThrough(d,"110020",d.day),null);
});
test("Three contribution scenarios preserve cents, stop on ambiguous routes and respect caps",()=>{
  const d=compoundSource(),day=d.day;
  d.markets={hs300:{day,samples:100,pe:15,pb:2,peRank:10,pbRank:8}};
  const rows=[{group:"large",code:"110020",amount:10000,checked:day,status:"capped",limit:200},
    {group:"gem",code:"110026",amount:10000,checked:day,status:"closed"}];
  const targets=[{group:"large",pct:50},{group:"gem",pct:50}];
  const s=depositOptions(rows,targets,10000,d,day);
  assert.deepEqual(s.reserved,[9800,9800,9800]);
  assert.equal(s.lines[0].factor,11);
  assert.ok(s.lines[0].plans[2].plan<=s.lines[0].gap);
  assert.equal(depositOptions(rows,targets.slice(1),10000,d,day),null);
  assert.ok(depositOptions(rows,targets,10000,d,"2026-12-31").spent.every(n=>n===0));
  assert.ok(depositOptions([...rows,{...rows[0],code:"007339"}],targets,10000,d,day).spent.every(n=>n===0));
});
test("Time weighting strips closing deposits and dividends, withholds incomplete intervals",()=>{
  const e=(date,kind,amount)=>({date,kind,amount});
  const events=[e("2025-01-31","value",10000),e("2025-02-01","in",5000),e("2025-02-01","value",16000),
    e("2025-02-02","dividend",400),e("2025-02-02","value",14000),e("2025-02-03","in",3000)];
  const l=personalLedger(events);
  assert.ok(Math.abs(l.twr+1)<1e-8);
  assert.ok(Math.abs(l.drawdown+10)<1e-8);
  assert.equal(l.pending,1);assert.equal(l.months[0].profit,-600);
  assert.equal(personalLedger(events.filter((_,i)=>i!==2)).twr,null);
  const series=[["2025-01-31",.8],["2025-02-01",.1],["2025-02-02",-.1]];
  assert.equal(sameFlows(events,series).diff,0);
  assert.match(sameFlows(events,series.slice(1)).reason,/无同日/);
  assert.equal(personalLedger([]).months.length,0);
});
test("Common-date plot compounds non-shared sessions and rejects gapped history",()=>{
  const path=Array.from({length:366},(_,i)=>[new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),i===1?.1:0]);
  const series={"110020":path,"161125":path.filter((_,i)=>i!==1),"007364":path};
  const graph=navHistory(series,1);
  assert.equal(graph.dates.length,365);
  assert.equal(Math.round(graph.tracks[0].values[1]),110);
  assert.equal(graph.tracks[1].values[1],100);
  assert.equal(navHistory(series,3),null);
  assert.equal(navHistory({...series,"007364":path.filter((_,i)=>i<30||i>60)},1),null);
});

test("Company filters separate quality, income and peer valuation",()=>{
  const day="2026-12-30",period="2026-09-30";
  const annual=[2021,2022,2023,2024,2025].map(year=>({year,notice:year+"-12-31",cash_notice:year+"-12-31",
    profit:2,core:1,roe:12,cash:4,ratio:2,capex:1,distributions:1}));
  const events=annual.map(a=>({day:a.year+"-04-30",cash:1}));
  const card={annual,code:"000001",name:"Test",board:"制造",pe:12,pb:1,multiples:{pe:{n:6,median:16},pb:{n:6,median:1.2}},
    quality:{roe:{n:8,median:7,value:9}},dividends:{events,comparable:true,yield_pct:3}};
  const current={period,notice:"2026-10-30",core:1,cash:2,debt:20,growth:3};
  const check=(changes={},clear=true)=>inspectCompany({...card,...changes},current,day,period,clear);
  assert.ok(check().combined);
  assert.ok(!check({annual:annual.slice(1)}).quality);
  assert.ok(!check({pe:-1}).cheap);
  assert.ok(!check({board:"银行Ⅱ"}).combined);
  assert.ok(!check({dividends:{...card.dividends,events:events.slice(1)}}).dividend);
  assert.ok(!check({},false).combined);
});
test("Discovery: absent, stale and failed evidence cannot qualify a fund",()=>{
  const day="2026-12-30",m={day,pe:12,pb:2,peRank:7,pbRank:13,samples:500};
  const data={day,markets:{cyb:m},errors:[],funds:{},positions:{}};
  assert.ok(doubleLow(m));
  assert.ok(!doubleLow({...m,pbRank:21}));
  assert.equal(usableInput(data,"markets","cyb","2027-01-08"),null);
  const f=inspectFund({code:"110026",group:"gem"},data,[],[],day);
  assert.equal(f.total,null);
  assert.equal(f.ready,false);
  data.errors.push("markets/cyb/timeout");
  assert.equal(usableInput(data,"markets","cyb",day),null);
});
test("Discovery budget respects same-day limits, missing class and duplicate routes",()=>{
  const day="2026-12-30",targets=lanes.map(l=>l[2]);
  const r={code:"110026",group:"gem",status:"capped",limit:50,checked:day,amount:0};
  const plan=rows=>nextDeposit(rows,10000,targets,day);
  assert.equal(plan([r]).held,9950);
  assert.equal(plan([r,{...r,code:"110027"}]).held,10000);
  assert.equal(plan([{...r,partial:true}]).held,10000);
  assert.equal(plan([{...r,checked:"2026-12-29"}]).held,10000);
  assert.equal(plan([{...r,group:"other",amount:55}]).outside,55);
  assert.equal(nextDeposit([r],10000,[1],day),null);
  assert.equal(plan([]).lines.reduce((a,b)=>a+b.share,0),10000);
});

import * as vLab from "../docs/js/valueLab.js";
import * as vFunds from "../docs/js/compound.js";

function valueSample(){
  const dates=Array.from({length:60},(_,i)=>new Date(Date.UTC(2021,i,25)).toISOString().slice(0,10));
  const annual=Array.from({length:5},(_,i)=>({year:2020+i,core:5+i,cash:8,capex:1}));
  const c={priceReady:true,qualityReady:true,quality:true,cheap:true,dividend:true,coverage:2,payout:50,cash:5,
    card:{code:"600000",annual,pe:10,pb:1,close:20,multiples:{pe:{median:18},pb:{median:1.7}}},
    current:{period:"2025-09-30",cash:1,core:1,growth:10,debt:40},links:[{code:"110020",day:"2025-09-30",weight:4}]};
  const series=dates.map(()=>[20,2]);
  const d={day:"2026-01-02",multiples:{dates,series:{"600000":series}}};
  return {c,d,series};
}
test("Value windows require adequate positive coverage and a recent observation",()=>{
  const {c,d,series}=valueSample();
  const read=()=>vLab.historyWindow(c,d,5,d.day);
  assert.equal(read().pe.rank,0);
  assert.equal(read().pe.n,60);
  series.fill([-1,2],0,13);
  assert.equal(read(),null);
  assert.equal(vLab.historyWindow(c,d,3,d.day).pe.n,36);
  series.fill([20,2]);
  series.fill(null,58);
  assert.equal(read(),null);
  series.fill([20,2]);
  assert.equal(vLab.historyWindow(c,d,5,"2026-01-15"),null);
  d.multiples.dates[59]="2026-01-01";
  assert.equal(read(),null);
});
test("Margin scenario respects peer ceilings and cuts only earnings before applying discount",()=>{
  const {c,d}=valueSample(),review=vLab.review(c,d,d.day);
  assert.equal(review.candidate,true);
  const s=vLab.stress(c,review.history,25,20);
  assert.equal(s.earnings,27);
  assert.equal(s.book,34);
  assert.equal(s.line,21.6);
  assert.equal(vLab.stress(c,review.history,0,51),null);
  c.quality=false;
  assert.equal(vLab.stress(c,review.history,0,0),null);
});
test("Discount plus uncovered payout requires review and cannot be a candidate",()=>{
  const {c,d}=valueSample();
  c.coverage=.5;
  Object.assign(c,vLab.review(c,d,d.day));
  assert.equal(c.trap,true);
  assert.equal(c.candidate,false);
  assert.equal(vLab.stress(c,c.history,0,0),null);
  c.qualityReady=false;c.quality=false;
  assert.equal(vLab.review(c,d,d.day).trap,false);
});
test("Industry evidence is a fixed sample with minimum count and disclosed weight",()=>{
  const basket=Array.from({length:3},()=>valueSample().c);
  const evidence=()=>vLab.trendEvidence(basket,"110020");
  assert.equal(evidence().valid,true);
  assert.deepEqual(evidence().yearly.map(r=>r.count),[3,3,3,3]);
  basket[0].current.cash=-5;
  assert.equal(evidence().count,2);
  basket[1].links[0].weight=1;
  assert.equal(evidence().valid,false);
  basket[1].links[0].weight=15;
  basket[2].qualityReady=false;
  assert.equal(evidence().valid,false);
});
test("US example scales ETF stake, shares a portfolio across classes and rejects stale mismatches",()=>{
  const day="2026-12-29",stocks=Array.from({length:10},(_,i)=>({code:"A"+String.fromCharCode(65+i),weight:5}));
  const row={day:"2026-09-30",checked:day,stocks};
  const d={day,overseas:{"161125":{...row,etf:null,portion:100},"161130":{...row,etf:"159696",portion:90}}};
  const read=code=>vFunds.lookThrough(d,code,day);
  const a=read("161125"),b=read("161130");
  assert.equal(a.stocks[0].direct,5);
  assert.equal(b.stocks[0].via,4.5);
  assert.equal(vFunds.overlap(a,b).weight,45);
  assert.equal(vFunds.overlap(a,read("012860")).same,true);
  assert.equal(vFunds.overlap(a,{...b,day:"2026-06-30"}),null);
  assert.equal(vFunds.lookThrough(d,"161130","2027-01-15"),null);
  d.overseas["161130"].etf="159697";
  assert.equal(read("161130"),null);
  d.errors=["overseas/161125/ValueError"];
  assert.equal(read("161125"),null);
});

import {paths as pathSpecs} from "../docs/js/fundPaths.js";
function disclosureFixture(){
  const day="2026-12-30",period="2026-09-30";
  const row=(kind,etf,portion,codes)=>({kind,etf,portion,day:period,checked:day,direct:[],
    top:codes.map(code=>({code,name:code,weight:2}))});
  const domestic=row("cn","510330",90,Array.from({length:10},(_,i)=>String(i+600000)));
  domestic.direct=[{code:"600000",name:"other",weight:1}];
  return {day,errors:[],paths:{"000051":domestic,
    "017641":row("us","",100,"NVDA AAPL MSFT AMZN GOOGL AVGO GOOG META AMD TSLA".split(" ")),
    "008701":row("gold","518850",91,[])}};
}
test("Additional share classes have an exact underlying and separate non-equity amounts",()=>{
  const d=disclosureFixture(), a=lookThrough(d,"000051",d.day), c=lookThrough(d,"005658",d.day);
  assert.equal(observedOverlap(a,c).same,true);
  assert.equal(a.stocks[0].weight,2.8);
  const us=lookThrough(d,"019305",d.day);
  assert.equal(us.stocks.length,9);
  assert.equal(us.stocks[0].code,"GOOGL");
  assert.equal(us.stocks[0].direct,4);
  const book=observedEquities([{code:"000051",group:"large",amount:10000},
    {code:"005658",group:"large",amount:10000,partial:true},
    {code:"008701",group:"gold",amount:10000}],d,d.day);
  assert.equal(book.used.length,1);
  assert.equal(book.separate.length,1);
  assert.equal(book.unmatched.length,1);
  assert.equal(book.known+book.unknown,30000);
});
test("Extra links only use matching current disclosures, and do not grant purchase access",()=>{
  const d=disclosureFixture(), base=d.paths["000051"];
  const funds=[pathSpecs["000051"],pathSpecs["005658"]];
  const positions=new Map(funds.map(f=>[f.code,lookThrough(d,f.code,d.day)]));
  const routes=participation({links:[],card:{code:"600000"}},funds,[],d,d.day,positions);
  assert.equal(routes.length,2);
  assert.equal(routes[0].exposure,2.8);
  assert.ok(routes.every(r=>!r.allowed));
  for(const patch of [{etf:"510300"},{checked:"2026-12-29"},{day:"2026-12-31"},
    {top:base.top.slice(1)},{top:base.top.map(r=>({...r,weight:11}))}]){
    d.paths["000051"]={...base,...patch};
    assert.equal(lookThrough(d,"005658",d.day),null);
  }
  d.paths["000051"]=base;
  d.errors=["paths/000051/ValueError"];
  assert.equal(lookThrough(d,"000051",d.day),null);
});

import {evidence as comparisonEvidence} from "../docs/js/views/shareCompare.js";
function sameIndex(){
  const day="2026-12-30";
  const row=(code,rate)=>({code,name:code,group:"large",status:"open",checked:day,
    profile:{buy:0,sell:0,annual:rate,term:36}});
  const rows=[row("110020",.2),row("000051",.25),row("005658",.4)];
  const stats=(total,drawdown)=>({total,annual:total,drawdown,curve:[100,100+total]});
  const data={day,errors:[],comparison:{info:Object.fromEntries(rows.map(r=>[r.code,{day,te:1}])),
    groups:{large:{1:{dates:["2025-12-30",day],rows:{"110020":stats(9,-10),"000051":stats(8,-12),"005658":stats(10,-15)}}}}}};
  const render=()=>comparisonEvidence(data,"large",compareFunds(rows,"large",10000,36,day),rows,1,day);
  return {rows,data,render};
}
test("Same-index screen retains trade-offs and excludes a dominated share",()=>{
  const {render}=sameIndex();
  const result=render();
  assert.equal(result.verified.length,3);
  assert.deepEqual(result.shortlist.map(e=>e.row.code),["110020","005658"]);
  assert.equal(result.entries[1].better,"110020");
});
test("Only complete, same-day, affordable shares can influence the screen",()=>{
  const {rows,render,data}=sameIndex();
  Object.assign(rows[0],{status:"capped",limit:9999});
  rows[1].checked="2026-12-29";
  rows[2].status="closed";
  assert.equal(render().verified.length,0);
  rows[0].limit=10000;
  assert.equal(render().verified.length,1);
  data.comparison.info["110020"].te=null;
  assert.equal(render().verified.length,0);
  assert.ok(render().entries[0].stats);
  data.errors.push("comparison/110020/ValueError");
  assert.equal(render().entries[0].stats,null);
});
test("Wrong windows, future dates and incomplete curves never count as measured history",()=>{
  const {data,render}=sameIndex();
  const year=data.comparison.groups.large[1];
  year.rows["110020"].curve=[100];
  assert.equal(render().entries[0].stats,null);
  year.dates[0]="2026-01-27";
  assert.equal(render().verified.length,0);
  year.dates=["2026-01-01","2027-01-01"];
  assert.equal(render().verified.length,0);
});

import * as ic from "../docs/js/fundCheck.js";
const checkDay="2026-12-30";
const checkGuide={choice:1,budget:100};
const firstFund={group:"large",name:"指数联接A",code:"110020"};
const checkedFund={day:checkDay,status:"capped",limit:150,pick:true};
test("A saved check is never an order, and the whole budget reconciles without rerouting",()=>{
  const old=bookRead({rows:[]});
  const saved=bookRead(ic.recordCheck(old,checkGuide,firstFund,checkedFund,checkDay));
  assert.equal(old.rows.length,0);
  assert.equal(saved.rows[0].amount,0);
  assert.deepEqual(saved.events,[]);
  const result=ic.checkPlan(saved,checkGuide,checkDay);
  assert.equal(result.placed,150);
  assert.equal(result.held,9850);
  assert.equal(result.lines[1].left,2350);
  assert.equal(result.lines[1].reason,"超出限额");
  assert.equal(result.lines[2].add,15);
  assert.equal(ic.checkPlan(saved,checkGuide,"2026-12-31").placed,0);
  assert.equal(ic.checkPlan(saved,{choice:2,budget:0},checkDay),null);
});
test("Only one sleeve is replaced, retaining past holdings, focus, transactions and budget weights",()=>{
  const saved=bookRead({rows:[trialFund({...firstFund,guidePick:true,focus:true}),trialFund({code:"161125",group:"sp",guidePick:true})],events:[event("2024-01-01","value",20)]});
  const updated=bookRead(ic.recordCheck(saved,checkGuide,{...firstFund,code:"000051"},checkedFund,checkDay));
  assert.deepEqual(updated.rows.map(r=>r.guidePick),[false,true,true]);
  assert.deepEqual(updated.rows[0],{...saved.rows[0],guidePick:false});
  assert.deepEqual(updated.events,saved.events);
  assert.equal(saved.rows[0].guidePick,true);
  for(const patch of [{day:"2026-12-29"},{limit:0},{limit:2.5},{status:"unexpected"}])
    assert.throws(()=>ic.recordCheck(saved,checkGuide,firstFund,{...checkedFund,...patch},checkDay));
  assert.throws(()=>ic.recordCheck(saved,checkGuide,{...firstFund,group:"nas"},checkedFund,checkDay));
  assert.throws(()=>ic.recordCheck(saved,checkGuide,{...firstFund,partial:true},checkedFund,checkDay));
});
test("Imported unidentified or partial shares cannot consume a budget in any allocation mode",()=>{
  for(const props of [{code:""},{code:"110020",partial:true}]){
    const row=trialFund({...props,amount:0,weight:10000,route:true,guidePick:true});
    assert.equal(availability(row,row.checked),"unknown");
    assert.equal(contribution([row],1,100,row.checked).held,10000);
    assert.equal(rebalance([row],{cn:10000},10000,row.checked).heldBack,10000);
    assert.equal(splitBudget([row],10000,row.checked).heldBack,10000);
  }
});
test("Check requires matching data batches and an exact, timely index to discuss price",()=>{
  const m={code:"000300",day:checkDay,start:"2019-12-01",end:checkDay,pe:11,pb:1,peRank:10,pbRank:11,samples:60};
  const data={day:checkDay,batch_id:"r1",markets:{hs300:m},errors:[]};
  assert.equal(ic.indexPosition(data,"large",checkDay).level,"两项偏低");
  for(const key of ["broad","sp","nas","gold","short"])assert.equal(ic.indexPosition(data,key,checkDay),null);
  const wrong=ic.researchContext({batch_id:"r2"},data,null,checkDay);
  assert.equal(ic.reviewFund(firstFund,[],wrong).market,null);
  for(const p of [{code:"000905"},{end:"2025-10-01"},{end:"2026-12-31"},{peRank:110},{pb:-1}])
    assert.equal(ic.indexPosition({...data,markets:{hs300:{...m,...p}}},"large",checkDay),null);
  data.errors.push("markets/hs300/Unavailable");
  assert.equal(ic.indexPosition(data,"large",checkDay),null);
});
test("Fund alternatives match the same company and quarter and never infer subscription access",()=>{
  const data={day:checkDay,batch_id:"r",errors:[],feeders:{},positions:{}};
  for(const code of ["110020","022459"]){
    const day="2026-09-30",etf="510310";
    data.feeders[code]={day,etf,weight:90,direct:[]};
    data.positions[code]={day,etf,top:[{code:"600000",weight:5,name:"样本企业"}]};
  }
  const ctx=ic.researchContext(data,data,null,checkDay);
  const {pos}=ic.reviewFund(firstFund,[],ctx);
  const funds=[firstFund,{code:"007339",group:"large"},{code:"022459",group:"broad"}];
  const rows=[trialFund({...funds[2],checked:checkDay})];
  const links=()=>ic.alternatives(funds,rows,ctx,pos,"600000");
  assert.deepEqual(links().map(x=>[x.fund.code,x.weight,x.open]),[["022459",4.5,true],["007339",4.5,false]]);
  assert.deepEqual(ic.alternatives(funds,rows,ctx,pos,"000001"),[]);
  data.feeders["022459"].day=data.positions["022459"].day="2026-09-29";
  assert.equal(links().length,1);
  assert.equal(links()[0].flag,"unknown");
});

test("Fund search accepts aliases, multiple terms and leading zeroes",async()=>{
  const {fundFilter}=await import("../docs/js/views/fundShelf.js");
  const matchesFund=(row,text)=>fundFilter(text)(row);
  const f={name:"示例纳斯达克100（QDII）C",group:"nas",code:"000123"};
  assert.ok(matchesFund(f,"纳指 １００"));
  assert.ok(matchesFund(f,"０００１２３"));
  assert.ok(matchesFund(f,"qdii 纳指"));
  assert.ok(!matchesFund(f,"标普"));
  assert.ok(!matchesFund(f,"纳指 000124"));
  assert.ok(matchesFund({...f,group:"sp"},"S&P500"));
  assert.ok(!matchesFund(f,"纳指 A"));
  assert.ok(matchesFund(f,"纳指C类"));
  assert.ok(!matchesFund({name:"中证A500联接C",group:"broad"},"A类"));
  assert.ok(matchesFund({name:"中证A500联接A（人民币）",group:"broad"},"a500 Ａ"));
  assert.ok(!matchesFund(f,"123示例"));
  assert.ok(!matchesFund(f,"C A"));
});

test("Fund store rejects stale windows, preserves broken data and isolates private seeds",async()=>{
  const {fundStore}=await import("../docs/js/storage/fundStore.js");
  const entries=new Map(), storage=()=>({
    getItem:k=>entries.get(k)??null, setItem:(k,v)=>entries.set(k,v)
  });
  const a=fundStore(null,storage), b=fundStore(null,storage);
  const original=a.read().book, old=b.read().book;
  a.write({...original,budget:123});
  assert.ok(b.changed(entries.get(a.key)));
  assert.throws(()=>b.write(old),e=>e.conflict===true);
  assert.equal(b.read().book.budget,123);
  const local=fundStore(JSON.stringify(original),storage);
  assert.notEqual(local.key,a.key);
  assert.equal(local.read().book.budget,0);
  entries.set(a.key,"broken");
  assert.ok(a.read().warning);
  assert.throws(()=>a.write(original));
  a.write(original,{importing:true});
  assert.ok([...entries].some(([key,value])=>key.startsWith(a.key+"_recovery_")&&value==="broken"));
  entries.delete(a.key);
  assert.throws(()=>a.write(original),e=>e.conflict===true);
});

test("Fund store never overwrites a list it could not read",async()=>{
  const {fundStore}=await import("../docs/js/storage/fundStore.js");
  let blocked=true, writes=0;
  const store=fundStore(null,()=>{if(blocked)throw Error("denied");
    return {getItem:()=>null,setItem:()=>{writes++;throw Error("quota");}};});
  const {book,warning}=store.read();
  assert.ok(warning);
  blocked=false;
  assert.throws(()=>store.write(book));
  assert.equal(writes,0);
  store.read();
  assert.throws(()=>store.write(book));
  assert.equal(writes,1);
  assert.equal(store.changed(null),false);
});

import {tableDrafts,splitList,decodeList,prepareDraft,inspectDrafts,mergeDrafts,pictureDrafts} from "../docs/js/fundImport.js";
const importCatalog=[{code:"007339",name:"示例沪深300C",group:"large"},{code:"110020",name:"示例沪深300A",group:"large"}];
const chosenRows=drafts=>drafts.map((r,index)=>({draft:prepareDraft(r,importCatalog),index}));

test("Import accepts Chinese CSV, spreadsheet leading zeroes, TSV and yuan without guessing decimals",()=>{
  const input='\ufeff基金代码,基金名称,持有金额（元）,持有收益,昨日收益\r\n7339,示例沪深300C,"1,203.45",−6.14,+0.04';
  const csv=tableDrafts(splitList(decodeList(new TextEncoder().encode(input))));
  const saved=mergeDrafts({version:1,rows:[],budget:0},chosenRows(csv),importCatalog);
  const [row]=saved.next.rows;
  assert.deepEqual([row.code,row.amount,row.gain,row.yesterday,row.status],["007339",120345,-614,4,"unknown"]);
  assert.equal(prepareDraft({name:"示例沪深300C"},importCatalog).code,"007339");
  assert.equal(prepareDraft({name:"示例沪深300…"},importCatalog).code,"");
  assert.equal(tableDrafts(splitList("代码\t持有金额\n007339\t18.80"))[0].amount,"18.80");
  assert.equal(tableDrafts(splitList("007339 18.80"))[0].amount,"18.80");
  assert.throws(()=>tableDrafts(splitList("基金名称,金额,金额\n甲,3,4")));
  assert.throws(()=>tableDrafts(splitList("基金代码,金额\n007339,1,234.56")));
  assert.throws(()=>splitList('基金名称,金额\n"未闭合,20'));
});

test("A partial merge is atomic and keeps fee research, configuration, verification and cash flows",()=>{
  const book={version:1,rows:[{...importCatalog[0],weight:2000,amount:4200,gain:71,guidePick:true,
    profile:{annual:.21},checked:"2024-04-02",status:"capped",limit:300}],budget:123,
    guide:{choice:1,budget:180},events:[{date:"2024-01-01",kind:"value",amount:2222}]};
  const update=chosenRows([{code:"007339",amount:"56.24"},{code:"110020",amount:"0.01"}]);
  const {next,total,added,updated}=mergeDrafts(book,update,importCatalog);
  assert.deepEqual([total,added,updated],[5625,1,1]);
  assert.deepEqual(next.guide,book.guide);
  assert.deepEqual(next.events,book.events);
  assert.equal(next.budget,123);
  assert.equal(next.rows[0].gain,null);
  assert.equal(next.rows[0].limit,300);
  assert.equal(next.rows[0].profile.annual,.21);
  assert.ok(next.rows[0].guidePick);
  assert.equal(next.rows[0].weight,2000);
  for(const bad of [{code:"110020",amount:"1.203"},{code:"007339",amount:""},{code:"110020",amount:"-1"},
    {code:"110020",amount:"7%"},{code:"110020",name:"示例沪深300C",amount:"8"},{code:"120023",name:"示例沪深300A",amount:"8"}]){
    assert.throws(()=>mergeDrafts(book,chosenRows([bad]),importCatalog));
  }
  assert.throws(()=>mergeDrafts(book,[...update,...update],importCatalog));
  assert.equal(book.rows.length,1);
  assert.equal(book.rows[0].amount,4200);
});

test("Screenshot parsing pairs wrapped rows, separates returns, ignores totals and isolates invalid money",()=>{
  const word=(text,x,y)=>({text,rect:{left:x,top:y,right:x+60,bottom:y+30}});
  const list=[word("总金额",400,50),word("235.00",520,115),word("示例沪深",45,230),
    word("300C",45,285),word("123.45",500,230),word("+5.62",824,230),word("-0.45",548,285),
    word("4.77%",840,285),word("示例纳斯达克…",45,420),word("123.425",500,420)];
  const rows=pictureDrafts({words:list,width:1000});
  assert.equal(rows.length,2);
  assert.deepEqual(rows[0],{name:"示例沪深300C",code:"",amount:"123.45",gain:"+5.62",yesterday:"-0.45"});
  assert.equal(rows[1].amount,"");
  const detail=[word("示例沪深300C",30,55),word("007339",40,110),word("金额(元)",440,240),word("123.45",470,325)];
  assert.deepEqual(pictureDrafts({words:detail,width:1000})[0],{name:"示例沪深300C",code:"007339",amount:"123.45",gain:""});
});

test("Conflicts point to original positions and only confirmed distinct unknown shares can both be kept",()=>{
  const book={version:1,rows:[],budget:0};
  const pair=chosenRows([{name:"示例沪深300…",amount:"12.34"},{name:"示例沪深300...",amount:"23.45"}]);
  pair.forEach((item,i)=>item.index=i+3);
  const inspect=()=>inspectDrafts(book,pair,importCatalog,{image:true});
  assert.deepEqual(inspect().issues[0].indices,[3,4]);
  assert.equal(inspect().issues[0].kind,"unnamed");
  assert.throws(()=>mergeDrafts(book,pair,importCatalog),/第 4、5 条/);
  pair[0].separate=true;
  assert.throws(()=>mergeDrafts(book,pair,importCatalog));
  pair[1].separate=true;
  const {next,total}=mergeDrafts(book,pair,importCatalog,{image:true});
  assert.equal(total,3579);
  assert.ok(next.rows.every(r=>r.partial&&!r.code&&r.status==="unknown"));
  assert.throws(()=>mergeDrafts(next,pair,importCatalog));
  pair[0].draft.code="123456";
  assert.equal(inspect().issues[0].kind,"mixed");
  pair[1].draft.code="123456";
  assert.equal(inspect().issues[0].kind,"code");
  assert.throws(()=>mergeDrafts(book,pair,importCatalog));
  pair[1].draft.code="123457";
  assert.equal(inspect().issues.length,0);
  pair[1].draft.amount="";
  assert.equal(inspect().issues[0].field,"amount");
  assert.deepEqual([...inspect().blocked],[4]);
  assert.equal(book.rows.length,0);
});

import {importSession} from "../docs/js/storage/importSession.js";
import {reconcileBalance,pictureTotal} from "../docs/js/fundImport.js";

test("Review totals compare integer cents and never silently accept missing or invalid numbers",()=>{
  assert.equal(reconcileBalance("",0),null);
  assert.deepEqual(reconcileBalance("1,000.01",100000),{expected:100001,difference:-1});
  assert.equal(reconcileBalance("０.００",100).difference,100);
  for(const value of ["-12.23","3.001","--","12%"])assert.throws(()=>reconcileBalance(value,1));
  const header={text:"总金额",rect:{top:32,bottom:62,left:420,right:580}};
  const total={text:"1,234.56",rect:{top:92,bottom:132,left:400,right:600}};
  assert.equal(pictureTotal({words:[total],width:1000}),"");
  assert.equal(pictureTotal({words:[header,total],width:1000}),"1234.56");
  const labels=[{rect:{...header.rect,left:510},text:"金额"},{rect:{...header.rect,left:430},text:"总"}];
  assert.equal(pictureTotal({words:[total,...labels],width:1000}),"1234.56");
  assert.equal(pictureTotal({words:[header,{...total,text:"123456"}],width:1000}),"");
});

test("A review can resume in this tab without retaining files, confirmations or another book's draft",()=>{
  let clock=1;
  const data=new Map(),storage=()=>({setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k)});
  const draft=importSession(false,storage,()=>clock);
  const other=importSession(true,storage,()=>clock);
  const [item]=chosenRows([{name:"沪深300…",amount:"30.53"}]);
  Object.assign(item,{use:true,separate:true,verified:true,image:"raw pixels"});
  assert.ok(draft.write([item],true,"30.53",0));
  assert.equal(other.read(),null);
  const row=draft.read().rows[0];
  assert.equal(row.amount,"30.53");
  assert.ok(row.use&&!row.verified&&!row.separate&&!row.image);
  clock+=6*60*60*1000;
  assert.equal(draft.read(),null);
  assert.equal(data.size,0);
  const blocked=importSession(false,()=>{throw Error("storage disabled");});
  assert.equal(blocked.read(),null);
  assert.equal(blocked.write([item],false,"",0),false);
});

import * as journey from "../docs/js/journey.js";
import * as journeyBooks from "../docs/js/fundBook.js";
import {checkPlan as journeyPlan} from "../docs/js/fundCheck.js";

test("Long screenshots pair unsigned zero returns with the previous wrapped name",()=>{
  const w=(text,left,top)=>({text,rect:{top,bottom:top+25,left,right:left+50}});
  const words=[w("易方达中债3-5",60,200),w("33.45",520,200),w("+0.08",820,200),
    w("年国开行债券.",55,250),w("0.00",520,250),w("沪深300",50,400),w("29.88",515,400)];
  const rows=pictureDrafts({words,width:1000},true);
  assert.equal(rows.length,2);
  assert.equal(rows[0].yesterday,"0.00");
  assert.equal(rows[0].name,"易方达中债3-5年国开行债券…");
  assert.ok(rows[0].y>0);
  assert.equal(pictureTotal({width:1000,words:[w("总金额(元)@",440,20),w("2.345.67",410,100)]}),"2345.67");
});

test("Explicit one-to-one matches update clipped names without creating duplicate funds",()=>{
  const book={version:1,rows:[0,1].map(()=>({name:"示例债券…",code:"",group:"bonds",
    amount:45,weight:0,status:"unknown",partial:true})),budget:0};
  const edits=chosenRows([{name:"示例债券...",amount:"9.90"},{name:"示例债券...",amount:"8.10"}]);
  assert.throws(()=>mergeDrafts(book,edits,importCatalog));
  edits.forEach((e,i)=>e.matchIndex=i);
  const result=mergeDrafts(book,edits,importCatalog);
  assert.equal(result.updated,2);
  assert.deepEqual(result.next.rows.map(r=>r.amount),[990,810]);
  assert.equal(book.rows[0].amount,45);
  edits[1].matchIndex=0;
  assert.throws(()=>mergeDrafts(book,edits,importCatalog));
  edits[1].matchIndex=3;
  assert.throws(()=>mergeDrafts(book,edits,importCatalog));
});

test("Equal monthly simulations skip duplicate months, malformed values and gaps",()=>{
  const dates=["2023-01-30","2023-01-31","2023-02-28","2023-03-20"];
  assert.deepEqual(journey.replay(dates,[80,100,120,150],100),{count:2,paid:20000,end:27500,profit:7500});
  assert.equal(journey.replay(dates,[80,100,0,150],100),null);
  assert.equal(journey.replay(["2023-01-30","2023-04-28"],[100,150],100),null);
  assert.equal(journey.replay(dates,[1,2],100),null);
});

test("Observation does not trade or assume availability. Backup and duplicate rules are enforced",()=>{
  const day="2024-01-31",guide={choice:1,budget:100},ctx={day,data:{batch_id:"sample"}};
  const book=journeyBooks.emptyBook();
  const next=journey.observe(book,importCatalog[0],guide,ctx,null,"profit","debt",day);
  assert.equal(next.journal[0].placed,0);
  assert.equal(next.rows.length,0);
  assert.equal(next.events,undefined);
  const restored=journeyBooks.readBook(JSON.stringify(next));
  assert.deepEqual(restored.journal,next.journal);
  assert.throws(()=>journey.observe(restored,importCatalog[0],guide,ctx,null,"profit","debt",day));
  assert.throws(()=>journey.observe(book,importCatalog[0],guide,ctx,null,"profit","",day));
  next.journal[0].placed=100000000;
  assert.throws(()=>journeyBooks.readBook(JSON.stringify(next)));
});

test("Review starts after the note, respects month ends, and never crosses a stale path",()=>{
  const day="2024-03-01",note={code:"110020",date:"2024-01-31"};
  const path=[["2024-01-31",0],["2024-02-01",.5],["2024-02-12",.1],["2024-02-23",-.2],["2024-03-01",.1]];
  const data={day,comparison:{info:{110020:{day}},daily:{110020:path}}};
  const read=()=>journey.checkpoints(note,data,day);
  assert.equal(read()[0].date,"2024-02-29");
  assert.equal(read()[1].state,"未到期");
  assert.ok(Math.abs(read()[0].change+3.2)<.00001);
  assert.equal(journey.checkpoints(note,data,"2024-04-15")[0].change,undefined);
  path.splice(2,1);
  assert.equal(read()[0].state,"数据断档");
});

test("Stress shocks cannot spend cash beyond the user-confirmed cap",()=>{
  const d="2024-01-31",guide={choice:1,budget:100};
  const row={...importCatalog[0],amount:100,guidePick:true,status:"capped",limit:100,checked:d};
  const plan=journeyPlan({rows:[row]},guide,d);
  assert.deepEqual(journey.stressPlan(plan,[0,-50,0,0,0]),{now:-50,after:-100,total:10100});
  assert.equal(journey.stressPlan(plan,[0,-101,0,0,0]),null);
  assert.equal(journey.stressPlan({...plan,outside:50},[0,-50,0,0,0]),null);
});

import {inspectPath,rollingYear,commonDays} from "../docs/js/fundPair.js";

test("Pair recovery uses the deepest episode, not an earlier dip or pre-window return",()=>{
  const days=[1,2,3,4,5,8].map(n=>"2024-01-0"+n);
  const path=[.4,-.04,.25,-.2,0,.25].map((x,i)=>[days[i],x]);
  const stats={curve:[100,120],total:20,drawdown:-20};
  const dates=[days[0],days.at(-1)];
  const history=inspectPath(path,dates,stats);
  assert.equal(history.deepest.peak,days[2]);
  assert.equal(history.deepest.low,days[3]);
  assert.equal(history.deepest.days,4);
  assert.equal(history.deepest.recovered,days[5]);
  assert.deepEqual(inspectPath(path.slice(1),dates,stats),history);
  assert.equal(inspectPath(path.slice(2),dates,stats),null);
  const pending=inspectPath(path.slice(0,-1),[days[0],days[4]],{curve:[100,96],total:-4,drawdown:-20});
  assert.equal(pending.deepest.days,null);
  assert.equal(commonDays([history,pending]).length,5);
  assert.equal(commonDays([null,history])[0][0].growth,0);
  assert.deepEqual(commonDays([null,null]),[]);
});

test("Pair history rejects gaps, unexpected changes, unordered paths and incompatible checkpoints",()=>{
  const dates=["2025-01-01","2025-01-02","2025-01-03"];
  const path=dates.map(d=>[d,0]);
  const stats={curve:[100,100,100],total:0,drawdown:0};
  assert.equal(inspectPath(path,dates,stats).deepest,null);
  for(const broken of [[...path,path[1]],[path[0],path[2]],[...path].reverse(),
    [[dates[0],null],...path.slice(1)],[[dates[0],.8],...path.slice(1)]]){
    assert.equal(inspectPath(broken,dates,stats),null);
  }
  for(const unexpected of [{total:1},{drawdown:-2},{curve:[100,109,100]}])
    assert.equal(inspectPath(path,dates,{...stats,...unexpected}),null);
  const gap=[...dates,"2025-02-03"];
  assert.equal(inspectPath(gap.map(d=>[d,0]),gap,{...stats,curve:[100,100,100,100]}),null);
});

test("Rolling returns match month ends, skip short windows, and never count missing observations",()=>{
  const dates=["2024-01-02","2024-01-31","2024-02-29","2025-01-31","2025-02-28"];
  const result=rollingYear(dates,[10,80,100,100,75]);
  assert.deepEqual(result,{low:-25,high:25,positive:1,count:2});
  assert.equal(rollingYear([dates[0],dates[3]],[10,100]),null);
  assert.equal(rollingYear([dates[1],dates[3]],[10,0]),null);
  assert.equal(rollingYear([dates[1],dates[3]],[10]),null);
});

test("I01 separates a current valuation from trade, mixed, and ambiguous files",async()=>{
  const {readHoldings}=await import("../docs/js/fundImport.js");
  const read=s=>readHoldings(splitList(s));
  for(const s of ["交易日期,基金代码,金额\n2025-02-05,007339,20","代码,持有金额,动作\n007339,20,卖出",
    "code,amount,transaction_type\n007339,20,buy","代码,持有金额\n007339,50\n代码,交易金额\n007339,10",
    "基金代码,交易类型,金额\n007339,买入,20","代码,备注,金额\n007339,申购成功,8.01","基金代码,金额,交易类型\n999999,20,卖出"]){
    assert.throws(()=>read(s),/流水/);
  }
  for(const s of ["代码,金额（元）\n007339,20","007339 20","code,amount\n007339,20"])assert.ok(read(s).ambiguous);
  assert.equal(read("基金代码,持仓市值（元）\n007339,10.05").ambiguous,false);
});

test("I02 resolves one overlapping screenshot row among 20, including A/C. Replaying is idempotent",()=>{
  const entries=Array.from({length:20},(_,i)=>({...(importCatalog[i]||{code:String(800000+i),name:"样本"+i,group:"large"}),amount:"1.23"}));
  const input=chosenRows([...entries,entries[0]]);
  const book=journeyBooks.emptyBook();
  const review=inspectDrafts(book,input,importCatalog,{image:true});
  assert.deepEqual(review.issues[0].indices,[0,20]);
  const rows=input.slice(0,20);
  const once=mergeDrafts(book,rows,importCatalog,{image:true}).next;
  const twice=mergeDrafts(once,rows,importCatalog,{image:true}).next;
  assert.deepEqual(twice,once);
  assert.equal(twice.rows.length,20);
  assert.equal(twice.rows.reduce((n,r)=>n+r.amount,0),2460);
  assert.deepEqual(twice.rows.slice(0,2).map(r=>r.code),["007339","110020"]);
});

test("I03 single checkpoint is persistent, atomic and omitted from normal exports",async()=>{
  const {fundStore}=await import("../docs/js/storage/fundStore.js");
  let raw=null,blocked=false;
  const io=()=>({getItem:()=>raw,setItem:(_,v)=>{if(blocked)throw Error("quota");raw=v;}});
  const a=fundStore(null,io),empty=a.read().book;
  const old=a.write({...empty,budget:5000});
  const prior=raw;
  blocked=true;
  assert.throws(()=>a.write({...old,budget:2000},{checkpoint:true}),/保存未完成/);
  assert.equal(raw,prior);
  blocked=false;
  a.write({...old,budget:3000},{checkpoint:true});
  const b=fundStore(null,io);
  const current=b.read().book;
  assert.equal(current.budget,3000);
  assert.equal("importUndo" in current,false);
  assert.deepEqual(b.previous(),old);
  b.write({...old,budget:2000},{checkpoint:true});
  assert.equal("importUndo" in JSON.parse(raw).importUndo,false);
  assert.deepEqual(b.write(b.previous()),current);
  assert.equal(b.previous(),null);
});

test("I03 and R01 distinguish order IDs and contribute at the start or end, without changing profit",async()=>{
  const {ledger}=await import("../docs/js/compound.js");
  const inFlow=orderId=>({date:"2024-02-02",kind:"in",amount:50000,orderId});
  const book={...journeyBooks.emptyBook(),events:[{date:"2024-02-01",kind:"value",amount:100000},
    inFlow("n-1"),inFlow("n-2"),{date:"2024-02-02",kind:"value",amount:210000}]};
  const saved=readBook(JSON.stringify(book));
  assert.deepEqual(saved.events,book.events);
  const r=ledger(saved.events);
  assert.deepEqual([r.end.profit,Math.round(r.twr),Math.round(r.openingTwr)],[10000,10,5]);
  assert.equal(ledger([book.events[0],inFlow("n-1"),{...book.events[3],date:"2024-02-03"}]).openingTwr,null);
  assert.throws(()=>readBook(JSON.stringify({...book,events:[...book.events,inFlow("n-2")]})),/流水标识/);
});

test("A01/A02/A03 preserve cash below the minimum, round to fen, and display post-plan drift",()=>{
  const funds=["short","large","sp","nas","gold"].map((group,i)=>({
    name:"样本"+i,code:String(i+900000),group,amount:0,weight:0,guidePick:true,status:"open",checked:checkDay
  }));
  const calc=()=>ic.checkPlan({rows:funds},checkGuide,checkDay);
  const before=JSON.stringify(funds);
  assert.equal(calc().placed,10000);
  assert.equal(before,JSON.stringify(funds));
  funds[0].amount=80000;funds[1].amount=10000;
  assert.equal(calc().lines[0].drift,35000);
  assert.equal(calc().placed,10000);
  funds[0].amount=funds[1].amount=0;
  Object.assign(funds[2],{status:"capped",limit:100});
  funds[3].status="closed";funds[4].status="unknown";
  assert.deepEqual([calc().placed,calc().held],[7100,2900]);
  funds[2].minimum=101;
  assert.equal(calc().lines[2].reason,"未达起购额");
  assert.equal(calc().placed,7000);
  funds[2].limit=101;
  assert.deepEqual([calc().placed,calc().held],[7101,2899]);
  assert.equal(ic.checkPlan({rows:funds},checkGuide,"2026-12-31").held,10000);
  assert.throws(()=>ic.recordCheck(bookRead({rows:[]}),checkGuide,firstFund,{...checkedFund,minimum:-1},checkDay));
});

test("R03 compare only the original reference fund on identical start/end dates",()=>{
  const date="2024-01-31",day="2024-03-01";
  const book=journey.observe(journeyBooks.emptyBook(),importCatalog[0],checkGuide,{day:date},null,"盈利","风险",date,importCatalog[1]);
  const note=readBook(JSON.stringify(book)).journal[0];
  assert.equal(note.benchmark,"110020");
  const close=closed=>readBook(JSON.stringify({...book,journal:[{...note,closed,outcome:"exit"}]}));
  assert.equal(close(day).journal[0].benchmark,"110020");
  assert.equal(close(day).journal[0].date,date);
  assert.throws(()=>close("2023-01-01"));
  assert.throws(()=>journey.observe(journeyBooks.emptyBook(),firstFund,checkGuide,{day:date},null,"x","y",date,firstFund));
  const path=[[date,0],["2024-02-01",.1],["2024-02-12",.1],["2024-02-23",0],[day,0]];
  const peer=path.map(([d])=>[d,0]);
  const data={day,comparison:{info:{"007339":{day},110020:{day}},daily:{"007339":path,110020:peer}}};
  const review=()=>journey.reviewPeriods(note,data,day);
  assert.deepEqual(review().map(x=>x.months),[1,3,6,12]);
  assert.equal(Math.round(review()[0].spread),10);
  peer[1][0]="2024-02-02";
  assert.equal(review()[0].spread,undefined);
  assert.match(review()[0].comparison,/起止日/);
  delete data.comparison.daily[110020];
  assert.equal(review()[0].comparison,"缺起点");
});

test("A03 paid instalments consume the same-day cap and are neither lost nor spent twice",()=>{
  const book=bookRead(ic.recordCheck(bookRead({rows:[]}),checkGuide,firstFund,checkedFund,checkDay));
  const original=JSON.stringify(book);
  const trial=n=>ic.checkPlan(book,checkGuide,checkDay,[0,n,0,0,0]);
  assert.deepEqual([trial(122).spent,trial(122).placed,trial(122).held],[122,28,9850]);
  assert.equal(trial(150).lines[1].reason,"额度已用完");
  assert.equal(trial(10000).held,0);
  assert.equal(trial(10001),null);
  assert.equal(trial(-1),null);
  for(let n=1;n<=10000;n+=137){
    const p=trial(n);
    assert.equal(p.placed+p.held+p.spent,10000);
    assert.equal(p.total,n);
    assert.equal(p.lines.reduce((v,l)=>v+l.target,0),10000-n);
  }
  assert.equal(JSON.stringify(book),original);
});

import {publicTerms,illustration,withTerms,annualRate} from "../docs/js/fundTerms.js";
test("Public reference covers named shares, ignores partial or wrong-group rows",()=>{
  const rows=withTerms([]);
  assert.ok(rows.length>=35);
  assert.equal(new Set(rows.map(r=>r.code)).size,rows.length);
  for(const row of rows){
    const t=publicTerms(row);
    assert.ok(t.nav>0&&t.scaleDay<=t.day);
    assert.equal(illustration(row,10000,36).sell,0);
    assert.equal(publicTerms({...row,partial:true}),null);
    assert.equal(publicTerms({...row,group:"other"}),null);
    assert.ok(!t.cap||!illustration(row,t.cap*1e6,36));
  }
});
test("Published front-end charge cannot fill a channel quote or qualify a purchase",()=>{
  const r=trialFund({code:"110020",profile:{annual:.2,sell:0,term:36}});
  const [item]=compareFunds([r],"large",10000,36,r.checked);
  assert.equal(item.eligible,false);
  assert.equal(item.cost,null);
  assert.ok(item.reference.cost>60);
  assert.equal(illustration(r,0,36),null);
  assert.equal(illustration(r,10000,0),null);
});
test("First-year service is charged once per lot, including local comparison",()=>{
  const row={code:"007339",group:"large",profile:{annual:.4,buy:0,sell:0,term:36}};
  assert.equal(annualRate(publicTerms(row)),.4);
  assert.equal(illustration(row,10000,12).cost,40);
  assert.equal(illustration(row,10000,36).cost,80);
  assert.equal(compareFunds([row],"large",10000,36)[0].cost,80);
  assert.equal(illustration({...row,code:"not-a-code"},10000,36),null);
});

import {longBudget} from "../docs/js/journey.js";
import {trustExplanation} from "../docs/js/views/trustView.js";
import {historyReason,marketExplanation} from "../docs/js/fundTerms.js";
test("Reserved cash never participates in long-term contributions",()=>{
  assert.equal(longBudget(320,0),320);
  assert.equal(longBudget(320,320),0);
  assert.equal(longBudget(320,170),150);
  for(const r of [NaN,-1,null,321,2.35])assert.equal(longBudget(320,r),null);
  for(const n of [0,Infinity,1.3,1e9])assert.equal(longBudget(n,0),null);
});
test("Disclosure periods are distinct from flow estimates, errors and cached NAVs",()=>{
  const nav={key:"123456/nav",state:"pending",note:"raw"};
  assert.equal(trustExplanation(nav).status,"还未披露");
  assert.equal(trustExplanation({...nav,key:"123456/flow"}).status,"估算口径");
  assert.equal(trustExplanation({...nav,state:"error"}).status,"数据异常");
  assert.equal(trustExplanation({...nav,state:"cached"}).status,"沿用缓存");
});
test("Non-equity metrics and incomplete fund series are explained without invented zeros",()=>{
  assert.match(marketExplanation("gold")[1],/净资产/);
  assert.match(marketExplanation("short")[1],/久期/);
  assert.match(historyReason({code:"027858",group:"growth"},5),/5 年/);
  assert.match(historyReason({code:"999999",group:"growth"},5),/无匹配/);
});

import {dividendYear,dividendBalance,investmentView,newMoney,businessCall} from "../docs/js/investment.js";
import {indexPosition as adviceMarket} from "../docs/js/fundCheck.js";

test("quarterly payouts and reinvested total return use separate bases",()=>{
  const s={mode:"model",rate:6,growth:6,frequency:4},r=dividendYear(s);
  assert.equal(r.annual.toFixed(2),"12.50");
  assert.equal((r.value*4).toFixed(2),"450.02");
  assert.equal(dividendYear({...s,mode:"total"}).annual.toFixed(2),"6.00");
  assert.equal(dividendYear({...s,mode:"actual",events:Array(4).fill([.15,1])}).value.toFixed(6),r.value.toFixed(6));
  assert.equal(dividendYear({mode:"actual",growth:-10,events:[[1,.9]]}).value.toFixed(2),"100.00");
  for(const attrs of [{rate:-1},{frequency:0},{growth:NaN},{mode:"actual",events:[[.15,0]]},{mode:"actual",events:[]}])
    assert.equal(dividendYear({...s,...attrs}),null);
});
test("new money reconciles and separates horizon from index rank",()=>{
  for(const mode of ["fixed","flex","long"])for(const n of [1,4,99,100,400,100000000])
    assert.equal(newMoney(mode,n,null).reduce((t,r)=>t+r.amount,0),n);
  assert.deepEqual(newMoney("flex",400).map(s=>s.amount),[200,200]);
  assert.equal(newMoney("long",400).at(-1).group,"reserve");
  assert.equal(newMoney("long",400,{code:"000922",peRank:10,pbRank:10}).at(-1).group,"reserve");
  assert.equal(newMoney("long",400,{code:"930955",peRank:50,pbRank:49}).at(-1).group,"incomeReview");
  assert.equal(newMoney("flex",NaN),null);
  const high={peRank:96,pbRank:84};
  assert.match(investmentView("lowvol","long",high).action,/暂停追加/);
  assert.match(investmentView("lowvol","flex",high).action,/跳过/);
  assert.match(investmentView("medical","long",{peRank:4,pbRank:7}).action,/盈利修复/);
  assert.match(businessCall({qualityReady:true,quality:true,dividend:true,candidate:true},1.23),/1.23 元/);
});
test("low volatility never borrows another dividend index or a stale quote",()=>{
  const day="2026-12-31",ctx={day,batch_id:"later",markets:{},errors:[]};
  const m={day,start:"2020-02-04",end:day,samples:300,code:"930955",pe:11,pb:1,method:"equal",
    peMedian:10,pbMedian:.95,source:"ETF.run",peRank:90,pbRank:70};
  ctx.markets.zzhl={...m,code:"000922"};
  assert.equal(adviceMarket(ctx,"lowvol",day),null);
  ctx.markets.hl100=m;
  assert.equal(adviceMarket(ctx,"lowvol",day).pe,11);
  for(const change of [{code:"000922"},{method:"other"},{source:"bad"},{peMedian:null},{samples:1}]){
    ctx.markets.hl100={...m,...change};
    assert.equal(adviceMarket(ctx,"lowvol",day),null);
  }
  ctx.markets.hl100=m;
  assert.equal(adviceMarket(ctx,"lowvol","2027-01-20"),null);
  ctx.errors=["markets/hl100/timeout"];
  assert.equal(adviceMarket(ctx,"lowvol",day),null);
});

test("retail short bond fee example follows the manager on the dated reference",async()=>{
  const {publicTerms}=await import("../docs/js/fundTerms.js");
  const t=publicTerms({code:"007364",group:"short"});
  if(t.checked==="2027-01-01")assert.equal(t.standard,.3);
});

test("dividend balances reconcile to cents without double-counting total return",()=>{
  const total=dividendYear({mode:"total",growth:6,rate:6,frequency:4});
  assert.deepEqual(dividendBalance(400,total),{end:424,profit:24});
  assert.deepEqual(dividendBalance(0.05,{value:110}),{end:.06,profit:.01});
  assert.deepEqual(dividendBalance(101.33,{value:0}),{end:0,profit:-101.33});
  assert.deepEqual(dividendBalance(400,dividendYear({mode:"model",growth:6,rate:6,frequency:4})),
    {end:450.02,profit:50.02});
  for(const n of [NaN,Infinity,-1,.001,0,1e18,1.255])assert.equal(dividendBalance(n,total),null);
  assert.equal(dividendBalance(100,null),null);
});

import {historyLimit,positionChanges,trackPositions} from "../docs/js/fundBook.js";
import {repeatedDrafts,settleReview} from "../docs/js/fundImport.js";

test("older books keep working, history tracks amounts only and survives a JSON round trip",()=>{
  const mk=(amount)=>bookRead({rows:[{code:"000001",name:"研究甲",group:"large",amount,status:"unknown",weight:0}]});
  assert.equal(mk(100).positions,undefined);
  const first=mk(100);
  let b=trackPositions(first,{...first,budget:40});
  assert.equal(b.positions,undefined);
  for(let i=1;i<=historyLimit+2;i++)b=trackPositions(b,mk(100+i),i);
  assert.equal(b.positions.length,historyLimit);
  assert.equal(b.positions[0].rows[0].amount,113);
  assert.equal(b.positions.at(-1).rows[0].amount,102);
  assert.deepEqual(readBook(JSON.stringify(b)),b);
  const withBad=rows=>bookRead({positions:[{at:42,rows}]});
  const [r]=b.positions[0].rows;
  for(const rows of [[],[r,r],[{...r,amount:-1}],[{...r,group:"toString"}],[{...r,name:4}],[{...r,code:"bad"}]])
    assert.throws(()=>withBad(rows));
  assert.throws(()=>bookRead({positions:Array(13).fill(b.positions[0])}));
});

test("position review matches share codes and reconciles amounts including exits and new holdings",()=>{
  const a={code:"000001",name:"指数甲A",group:"large",amount:3856};
  const c={...a,code:"000002",name:"指数甲C",amount:5201};
  const d={...a,code:"000003",name:"指数乙",group:"gold",amount:187};
  const diff=positionChanges([a,c],[d,{...a,amount:4000}]);
  assert.equal(diff.a.overlap.length,1);
  assert.equal(diff.b.overlap.length,0);
  assert.equal(diff.changes.reduce((n,x)=>n+x.delta,0),diff.delta);
  assert.deepEqual(diff.changes.map(x=>x.delta),[-5201,187,144]);
  assert.equal(diff.weights.find(x=>x.key==="gold").end,187);
  const unknown={...a,code:"",partial:true};
  assert.equal(positionChanges([unknown],[unknown]).changes.length,2);
  assert.equal(positionChanges([a],[]).weights[0].right,0);
  assert.equal(positionChanges([c],[c]).changes.length,0);
});

test("overlapping screenshots only flag exact copies of coded lines",()=>{
  const d={code:"000001",name:"指数甲",amount:"30",group:"large",gain:"2",yesterday:"1"};
  const input=[d,d,{...d,gain:"3"},{...d,code:"000002"},{...d,amount:"32"},{...d,code:""},{...d,code:""}];
  assert.deepEqual(repeatedDrafts(input.map((draft,index)=>({index,draft}))),[1]);
});

test("reconciliation keeps untouched funds unless checked and never retires an updated row",()=>{
  const a={code:"000001",name:"研究甲",group:"large",amount:200,status:"unknown",weight:1000};
  const b={...a,name:"研究乙",code:"000002",amount:800,route:true,guidePick:true,focus:true,regular:true};
  const base=bookRead({rows:[a,b]});
  const result=inspectDrafts(base,[{index:0,draft:{...a,amount:"4"}}],[]);
  const kept=settleReview(base,result);
  assert.equal(kept.retained,800);
  assert.equal(kept.next.rows[1].amount,800);
  const review=settleReview(base,result,[1]);
  assert.equal(review.next.rows[0].amount,400);
  assert.equal(review.released,800);
  assert.equal(review.retained,0);
  assert.equal(base.rows[1].amount,800);
  assert.deepEqual(readBook(JSON.stringify(review.next)),review.next);
  for(const k of ["route","regular","weight","amount","guidePick","focus"])assert.ok(!review.next.rows[1][k]);
  for(const ids of [[0],[1,1],[3],[-1]])assert.throws(()=>settleReview(base,result,ids));
});

import {depositGroups,depositPlan} from "../docs/js/fundResearch.js";
const depDay="2026-05-01";
const depFund=(group,code,amount,extra={})=>({code,name:"测试"+code,group,amount,weight:0,method:"buy",checked:depDay,
  status:"open",minimum:100,...extra});
test("personal directions: Hang Seng Index, technology and medical are distinct",()=>{
  assert.equal(prepareDraft({name:"测试恒生指数联接A"},[]).group,"hsi");
  assert.equal(prepareDraft({name:"测试恒生科技ETF联接A"},[]).group,"hktech");
  assert.equal(prepareDraft({name:"测试中证医疗ETF联接C"},[]).group,"medical");
  assert.equal(prepareDraft({name:"测试恒生中国企业指数A"},[]).group,"other");
  const rows=[depFund("hsi","000101",2000),depFund("hktech","000102",5000),depFund("medical","000103",3000)];
  const groups=depositGroups(rows);
  assert.equal(groups.length,3);
  assert.equal(depositPlan(groups,10000,2000,depDay).held,8000);
  const items=groups.map(g=>({...g,code:g.funds[0].code}));
  const p=depositPlan(items,10000,2000,depDay);
  assert.equal(p.placed,8000);
  assert.deepEqual(p.lines.map(l=>l.amount),[4000,2400,1600]);
  assert.equal(depositPlan(items,10000,2000,"2026-05-02").placed,0);
});
test("an already reduced cap is used once and an unfilled order stays in cash",()=>{
  const row=depFund("sp","000104",15000,{status:"capped",limit:353});
  const [item]=depositGroups([row]);
  const a={...item,code:row.code,paid:500};
  const p=depositPlan([a],10000,2000,depDay);
  assert.equal(p.placed,353);
  assert.equal(p.held,7147);
  assert.equal(p.after,15853);
  for(const changes of [{minimum:400},{minimum:null},{status:"closed"},{limit:null},{method:""},{partial:true}]){
    assert.equal(depositPlan([{...a,funds:[{...row,...changes}]}],10000,0,depDay).placed,0);
  }
  assert.equal(depositPlan([a],500,0,depDay).left,0);
  assert.ok(depositPlan([a],500,1,depDay).error);
  assert.ok(depositPlan([{...a,weight:9999}],10000,0,depDay).error);
  assert.ok(depositPlan([a],2000,-1,depDay).error);
});
test("per-direction goals survive backup, never silently switch share classes",()=>{
  const rows=[depFund("hsi","000100",2500),depFund("hsi","000101",5000)];
  const directionPlan=[{group:"hsi",code:"000100",weight:10000}];
  const good=bookRead({rows,directionPlan});
  assert.deepEqual(good.directionPlan,directionPlan);
  const restored=bookRead({rows:rows.slice(1),directionPlan});
  assert.equal(restored.directionPlan[0].code,"");
  assert.equal(depositGroups(restored.rows,restored.directionPlan)[0].code,"");
  assert.throws(()=>bookRead({directionPlan:[{...directionPlan[0],weight:9999}]}));
  assert.throws(()=>bookRead({directionPlan:[...directionPlan,...directionPlan]}));
  const update=inspectDrafts(good,[{index:0,draft:{...rows[1],amount:"60"}}],[]);
  assert.equal(settleReview(good,update,[0]).next.directionPlan[0].code,"");
});
test("direction gaps conserve every cent and do not finance overweight groups",()=>{
  const rows=[depFund("large","000001",7777),depFund("sp","000002",1200),depFund("cash","000003",25)];
  const items=depositGroups(rows).map((g,i)=>({...g,code:g.funds[0].code,weight:[1000,4000,5000][i]}));
  for(const n of [1,70,101,999,5034,10001,32237]){
    const p=depositPlan(items,n+50,50,depDay);
    assert.equal(p.paid+p.reserve+p.held+p.placed,p.gross);
    assert.equal(p.lines.reduce((n,l)=>n+l.target,0),n);
    assert.equal(p.lines[0].target,0);
  }
});

import {apportion as splitUnits,positiveGap,gapShares,inputFen,formatFen} from "../docs/js/fundMath.js";
import {createClock,untilFundMidnight} from "../docs/js/fundDay.js";
import {draftInspector} from "../docs/js/fundImport.js";
import {fundStore as createBookStore} from "../docs/js/storage/fundStore.js";

test("integer allocations preserve large intermediates, stable ties and whole yuan",()=>{
  assert.deepEqual(splitUnits(2,[1,1,1]),[1,1,0]);
  assert.deepEqual(splitUnits(100,[0n,0n]),[0,0]);
  assert.deepEqual(splitUnits(1,[2n**64n,2n**64n+1n]),[0,1]);
  assert.equal(positiveGap(199999999999999,99,197999999999999),1n);
  assert.deepEqual(gapShares(0,10100,[50,50],[0,0],100,100),[5100,5000]);
  assert.deepEqual(gapShares(1,10099,[5000,5000],[1,0]),[5049,5050]);
  for(const bad of [-1,1.01,NaN,2**53]){
    assert.throws(()=>splitUnits(bad,[1,2]));
    assert.throws(()=>splitUnits(3,[1,bad]));
  }
  assert.throws(()=>gapShares(0,1,[100],[0],100,100));
  assert.throws(()=>gapShares(0,2,[100],[],100));
});

test("1000 reproducible deposits conserve each cent and exclude all overweight positions",()=>{
  let state=89073;
  const rnd=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%n;};
  for(let i=0;i<1000;i++){
    const x=rnd(10001),y=rnd(10001-x),weights=[x,y,10000-x-y];
    const balances=weights.map(()=>rnd(1e8)*1000000+rnd(10000));
    const total=balances.reduce((a,b)=>a+b),budget=1+rnd(1000000);
    const allocated=gapShares(total,budget,weights,balances);
    assert.equal(allocated.reduce((a,b)=>a+b),budget);
    const gaps=weights.map((w,j)=>BigInt(total+budget)*BigInt(w)-BigInt(balances[j])*10000n);
    const denominator=gaps.reduce((s,v)=>v>0n?s+v:s,0n);
    allocated.forEach((n,j)=>{
      if(gaps[j]<=0n)assert.equal(n,0);
      else{
        const error=BigInt(n)*denominator-gaps[j]*BigInt(budget);
        assert.ok(error<denominator&&error>-denominator);
      }
    });
  }
});

test("amount inputs distinguish blank, zero, invalid and valid decimals",()=>{
  const field=(value,valid=true)=>({value,validity:{valid},valueAsNumber:Number(value)});
  assert.equal(inputFen(field("")),0);
  assert.equal(inputFen(field(""),null),null);
  assert.equal(inputFen(field("0"),null),0);
  assert.ok(Number.isNaN(inputFen(field("",false))));
  assert.ok(Number.isNaN(inputFen(field("1.234",false))));
  assert.equal(inputFen(field("1.15")),115);
  assert.equal(formatFen(-101),"-1.01");
});

test("Beijing date rolls at midnight, regardless of device time zone",()=>{
  assert.equal(untilFundMidnight(Date.parse("2026-12-31T15:59:59.999Z")),1);
  assert.equal(untilFundMidnight(Date.parse("2026-12-31T16:00:00Z")),86400000);
  assert.equal(untilFundMidnight(Date.parse("2027-01-01T00:00:00Z")),57600000);
});
test("fund tools share one timer, wake after sleep and release closed panels",()=>{
  let time=Date.parse("2026-12-31T15:59:59.999Z"),a=0,b=0,id=0;
  const pending=new Map(),win=new EventTarget(),doc=new EventTarget(),panel=new EventTarget();
  win.setTimeout=(fn,ms)=>{pending.set(++id,{fn,ms});return id;};
  win.clearTimeout=key=>pending.delete(key);
  panel.open=true;
  const clock=createClock(win,doc,()=>time);
  const stop=clock.subscribe(()=>a++);
  clock.subscribe(()=>b++,panel);
  assert.equal(pending.size,1);
  const task=[...pending.values()][0];
  assert.ok(task.ms>=1&&task.ms<=100);
  time+=task.ms;
  task.fn();
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("focus"));
  assert.deepEqual([a,b,pending.size],[1,1,1]);
  time+=3*86400000;
  win.dispatchEvent(new Event("pageshow"));
  assert.deepEqual([a,b,pending.size],[2,2,1]);
  panel.dispatchEvent(new Event("close"));
  time+=86400000;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.deepEqual([a,b,pending.size],[3,2,1]);
  stop();stop();
  win.dispatchEvent(new Event("focus"));
  assert.equal(pending.size,0);
});

test("import validation reuses only indexes, never a previous selection or its errors",()=>{
  const base=bookRead({}),inspect=draftInspector(base,importCatalog);
  const draft={...importCatalog[0],amount:"2.01"};
  const rows=[{index:0,draft},{index:1,draft:{...draft}}];
  assert.equal(inspect(rows).blocked.size,2);
  rows[1].draft={...importCatalog[1],amount:"2.22"};
  assert.equal(inspect(rows).blocked.size,0);
  rows[1].draft.amount="";
  assert.equal(inspect(rows,{image:true}).blocked.size,1);
  assert.equal(inspect(rows.slice(0,1),{image:true}).entries[0].next.amount,201);
  assert.deepEqual(base.rows,[]);
});

test("exports reject unreadable, corrupt or newer storage and exclude recovery copies",()=>{
  let raw=null,blocked=false;
  const io=()=>({getItem(){if(blocked)throw Error("denied");return raw;},setItem(k,v){raw=v;}});
  const store=createBookStore(null,io);
  assert.throws(()=>store.exportJSON());
  const empty=store.read().book;
  assert.deepEqual(JSON.parse(store.exportJSON()),empty);
  store.write({...empty,budget:333},{checkpoint:true});
  assert.ok(JSON.parse(raw).importUndo);
  assert.ok(!Object.hasOwn(JSON.parse(store.exportJSON()),"importUndo"));
  blocked=true;
  assert.throws(()=>store.exportJSON());
  blocked=false;
  raw=JSON.stringify({...empty,budget:999});
  assert.throws(()=>store.exportJSON(),e=>e.conflict);
  store.read();
  assert.equal(JSON.parse(store.exportJSON()).budget,999);
  raw="broken";
  assert.ok(store.read().warning);
  assert.throws(()=>store.exportJSON());
  assert.equal(raw,"broken");
});

test("reordering, editing a fee or changing the display leaves history unchanged",()=>{
  const rows=[depFund("large","900001",111),depFund("large","900002",222)];
  const first=bookRead({rows});
  const next=bookRead({rows:[{...rows[1],profile:{annual:1}},rows[0]]});
  assert.equal(trackPositions(first,next),next);
  const changed=bookRead({rows:[rows[1],{...rows[0],amount:112}]});
  assert.deepEqual(trackPositions(first,changed,123).positions[0].rows.map(r=>r.amount),[111,222]);
});

test("paste preserves blank spreadsheet columns, quotes and separators in headings",()=>{
  const tsv="\ufeff\r\n\t基金代码\t持有金额\t持有收益\r\n1\t007339\t8.02\t-2.00";
  assert.deepEqual(tableDrafts(splitList(tsv)),[{code:"007339",amount:"8.02",gain:"-2.00"}]);
  const csv='基金名称,持有金额,"来源;附注"\n"测试,基金","1,002.30","A;B"';
  assert.deepEqual(tableDrafts(splitList(csv)),[{name:"测试,基金",amount:"1,002.30"}]);
  const multiline='基金名称,持有金额,"来源\n;附注"\n"测试""A",2,xyz';
  assert.equal(tableDrafts(splitList(multiline))[0].name,'测试"A');
  assert.throws(()=>splitList("a ".repeat(81)),/过大/);
  assert.throws(()=>splitList("a\n".repeat(501)),/过大/);
});

test("shared names require a code and accept either matching share without relying on catalog order",async()=>{
  const {draftReader}=await import("../docs/js/fundImport.js");
  const catalog=["880001","880002"].map(code=>({name:"同名样本",code,group:"large"}));
  const held=[{code:"880003",name:"本地样本A",group:"gold"}];
  for(const ordered of [catalog,catalog.slice().reverse()]){
    const prepare=draftReader(ordered,held);
    assert.equal(prepare({name:"同名样本"}).code,"");
    assert.equal(prepare({name:held[0].name}).code,"");
    assert.equal(prepare({code:held[0].code}).name,held[0].name);
    const inspect=draftInspector(bookRead({}),ordered);
    assert.equal(inspect(catalog.map((fund,index)=>({index,draft:prepare(fund)}))).issues.length,0);
    assert.equal(inspect([{index:0,draft:prepare({...catalog[0],code:"880004"})}]).issues.length,1);
  }
});

test("P0/P1: QDII multi-day cap split schedule, local backup freshness, V19 macro cues, lazy discovery_daily & Worker observability", async () => {
  const { buildCapSchedule, depositPlan, settlementProfile } = await import("../docs/js/fundResearch.js");
  const { fundStore } = await import("../docs/js/storage/fundStore.js");
  const { fundMacroCue, renderMacroCue, renderMacroBadge, qdiiHighPremiumBadge } = await import("../docs/js/fundMacroBrief.js");

  // 1. Multi-day cap split schedule skips weekends & holidays, respects minimum tail, and tags T+2 for QDII vs T+1 for CN
  assert.equal(settlementProfile("nas").confirmDays, 2);
  assert.equal(settlementProfile("short").confirmDays, 1);
  const items = [
    {
      group: "nas",
      current: 0,
      weight: 10000,
      paid: 0,
      code: "019172",
      funds: [{
        name: "摩根纳斯达克100指数A",
        code: "019172",
        group: "nas",
        amount: 0,
        status: "capped",
        checked: "2027-01-04",
        limit: 5000, // ¥50/day
        minimum: 2000, // ¥20 min
        method: "buy",
      }],
    },
  ];
  const plan = depositPlan(items, 11000, 0, "2027-01-04"); // ¥110 -> Day1 ¥50, Day2 ¥50, ¥10 tail < ¥20 min
  assert.equal(plan.placed, 5000);
  assert.equal(plan.held, 6000);
  const sched = buildCapSchedule(plan);
  assert.equal(sched.hasCappedSplit, true);
  assert.equal(sched.totalDays, 2);
  assert.equal(sched.items[0].batches.length, 2);
  assert.equal(sched.items[0].batches[0].date, "2027-01-04");
  assert.equal(sched.items[0].batches[0].confirmDate, "2027-01-06");
  assert.equal(sched.items[0].batches[1].date, "2027-01-05");
  assert.equal(sched.items[0].unbuyableTail, 1000);
  // Weekend submissions roll Day 1 forward to the next open trading day (Sat 2027-01-02 -> Mon 2027-01-04)
  const satPlan = depositPlan(items.map((it) => ({ ...it, funds: it.funds.map((f) => ({ ...f, checked: "2027-01-02" })) })), 10000, 0, "2027-01-02");
  const satSched = buildCapSchedule(satPlan);
  assert.equal(satSched.items[0].batches[0].date, "2027-01-04");
  assert.equal(satSched.items[0].batches[0].rolled, true);
  assert.equal(satSched.items[0].batches[0].confirmDate, "2027-01-06");
  assert.equal(satSched.items[0].batches[1].date, "2027-01-05");

  // 2. fundStore backup freshness metadata stays isolated from exported book JSON
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };
  const st = fundStore("", () => fakeStorage);
  const { book } = st.read();
  assert.equal(st.backupStatus().lastBackupAt, null);
  st.write({ ...book, budget: 50000 });
  assert.equal(st.backupStatus().dirty, true);
  const exported = JSON.parse(st.exportJSON());
  assert.equal(exported.budget, 50000);
  assert.equal("lastBackupAt" in exported, false);
  const markTs = Date.now() + 1000;
  st.markBackedUp(markTs, "2027-01-02");
  const clean = st.backupStatus(markTs + 2 * 86400000);
  assert.equal(clean.dirty, false);
  assert.equal(clean.daysSince, 2);
  assert.equal(clean.lastBackupDay, "2027-01-02");

  // 3. V19 macro/policy cue bridge drives live QDII & CN low-rate cues cleanly & escapes XSS
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const latest = JSON.parse(fs.readFileSync(path.join(rootDir, "docs", "data", "latest.json"), "utf8"));
  const nasCue = fundMacroCue("nas", latest);
  assert.ok(nasCue && nasCue.tone === "warn" && nasCue.badge.includes("溢价"), "Live Nasdaq QDII premium should trigger warn cue");
  const shortCue = fundMacroCue("short", latest);
  assert.ok(shortCue && shortCue.text.includes("安全垫"), "Low CN 10Y should cue short bond safety pad");
  const xssHtml = renderMacroCue("nas", { qdii_monitor: { items: [{ name: "纳指", premium_pct: 12.5 }] } });
  assert.match(xssHtml, /fd-macro-cue is-warn/);
  assert.doesNotMatch(xssHtml, /<script>/);
  const pillHtml = renderMacroBadge("lowvol", latest);
  assert.match(pillHtml, /fd-macro-pill is-ok/);
  assert.match(qdiiHighPremiumBadge(latest), /场内溢价 \+/);

  // 4. Lazy discovery_daily.json shard, Worker observability, R2 deposit copy & verify_repo proxy bypass
  const discBytes = fs.statSync(path.join(rootDir, "docs", "data", "discovery.json")).size;
  const dailyBytes = fs.statSync(path.join(rootDir, "docs", "data", "discovery_daily.json")).size;
  assert.ok(discBytes < 450 * 1024, `discovery.json must stay lean (<450KB), got ${discBytes}`);
  assert.ok(dailyBytes > 100 * 1024, `discovery_daily.json shard must hold extracted daily series`);
  const wranglerToml = fs.readFileSync(path.join(rootDir, "worker", "wrangler.toml"), "utf8");
  assert.match(wranglerToml, /\[observability\]/);
  assert.match(wranglerToml, /\[observability\.traces\]/);
  const depSrc = fs.readFileSync(path.join(rootDir, "docs", "js", "views", "depositView.js"), "utf8");
  assert.match(depSrc, /data-copy/);
  const cssSrc = fs.readFileSync(path.join(rootDir, "docs", "styles.css"), "utf8");
  assert.match(cssSrc, /\.dp-panel \.dp-schedule\s*\{/);
  const verifySrc = fs.readFileSync(path.join(rootDir, "scripts", "verify_repo.py"), "utf8");
  assert.match(verifySrc, /ProxyHandler\(\{\}\)/);
});

test("V31-V34: Constitution, Cooling Gate, Behavior Alpha, Fee Drag, Three Seals & Unified Vault", async () => {
  const {
    DEFAULT_MOTTO,
    defaultConstitution,
    auditConstitution,
    evaluateDisciplineTrigger,
    verifyRestraints,
  } = await import("../docs/js/constitution.js");
  const { normalizeBook } = await import("../docs/js/fundBook.js");
  const { ledger, portfolioFeeDrag, localNavEstimate, compoundingCurveSvg } = await import("../docs/js/compound.js");
  const { assessStewardship, renderThreeSeals, assessGlobalCard } = await import("../docs/js/stewardship.js");
  const { PERSONAL_STORAGE_KEYS, encryptVaultPayload, decryptVaultPayload } = await import("../docs/js/cryptoVault.js");

  // 1. V31 Constitution schema, motto, satellite breach & cooling trigger
  assert.equal(DEFAULT_MOTTO, "选好股 · 做好人 · 得好报");
  const book = normalizeBook({
    version: 1,
    budget: 0,
    rows: [
      { name: "易方达恒生科技ETF联接A", code: "013308", group: "hktech", amount: 30000, weight: 0, status: "open", checked: "2026-12-30", limit: null, regular: false, partial: false },
      { name: "易方达中债1-3年政金债指数A", code: "007364", group: "short", amount: 70000, weight: 0, status: "open", checked: "2026-12-30", limit: null, regular: false, partial: false },
    ],
    constitution: defaultConstitution(),
    restraints: [{ date: "2026-12-01", kind: "fomo", group: "nas", code: "019172", name: "摩根纳指100A", amount: 5000, note: "忍住不追高" }],
  });
  assert.equal(book.constitution.motto, DEFAULT_MOTTO);
  assert.equal(book.restraints.length, 1);
  const audit = auditConstitution(book, { day: "2026-12-31" });
  assert.equal(audit.hasWarnings, true, "30% hktech must trigger >15% satellite cap warning");
  const trig = evaluateDisciplineTrigger({ actionKind: "deposit", group: "hktech", name: "恒生科技", projectedPct: 30, book });
  assert.equal(trig.triggered, true);
  assert.equal(trig.kind, "fomo");
  assert.equal(trig.prompts.length, 3);
  const verifiedR = verifyRestraints(book.restraints, { daily: { "019172": [["2026-12-02", -0.02], ["2026-12-03", -0.01], ["2026-12-04", -0.01], ["2026-12-05", -0.005], ["2026-12-06", -0.01]] } }, "2026-12-31");
  assert.match(verifiedR[0].reviewStatus, /避开/);

  // 2. V32 XIRR vs TWR Behavior Alpha, Fee Drag, Local NAV Estimate & Dual-Tone Curve SVG
  const events = [
    { date: "2025-01-02", kind: "value", amount: 100000 },
    { date: "2025-07-01", kind: "in", amount: 100000 },
    { date: "2025-07-01", kind: "value", amount: 190000 }, // down 10% before adding 100k
    { date: "2026-01-05", kind: "value", amount: 247000 }, // then up 30% -> bought low, positive behavior alpha!
  ];
  const r = ledger(events);
  assert.ok(Number.isFinite(r.twrAnnual), "Annualized TWR should compute for >=365d");
  assert.ok(Number.isFinite(r.behaviorAlpha) && r.behaviorAlpha > 0, `Buying low must yield positive behavior alpha, got ${r.behaviorAlpha}`);
  const svg = compoundingCurveSvg(r.points);
  assert.match(svg, /cp-curve-svg/);
  const fee = portfolioFeeDrag(book.rows, [
    { code: "013308", management: 0.2, custody: 0.05, service: 0 },
    { code: "007364", management: 0.15, custody: 0.05, service: 0 },
  ]);
  assert.ok(fee && fee.weightedFeePct < 0.3 && fee.savedIn10Y > 0);
  const navEst = localNavEstimate(book.rows, { daily: { "007364": [["2026-12-30", 0.001], ["2026-12-31", 0.002]] } });
  assert.ok(navEst && navEst.coveredCount === 1 && navEst.estimatedDelta > 0);

  // 3. V33 Three Seals (Stewardship) & SEC Global Card Assessment
  const sampleCard = {
    code: "600519",
    pe: 18,
    pb: 6.5,
    multiples: { pe: { n: 10, median: 24 }, pb: { n: 10, median: 7.0 } },
    annual: [2021, 2022, 2023, 2024, 2025].map((y) => ({
      year: y, profit: 5e10, core: 5e10, roe: 25, cash: 5.5e10, ratio: 1.1, capex: 5e9, distributions: 3e10,
    })),
    dividends: { comparable: true, yield_pct: 3.5, events: [2021, 2022, 2023, 2024, 2025].map((y) => ({ day: `${y}-06-20`, cash: 25 })) },
    stewardship: { goodwill_pct: 0.2, dist_to_financing: 25.0 },
  };
  const sRes = assessStewardship(sampleCard);
  assert.equal(sRes.allPass, true);
  assert.match(renderThreeSeals(sampleCard), /厚道治理/);
  const gRes = assessGlobalCard({ fcf_positive_years: 5, years_checked: 5, roe_pct: 120, fcf_margin_pct: 26.5, shareholder_return_b: 98.4, as_of_fy: "2026", sec_url: "https://www.sec.gov/edgar/browse/?CIK=0000320193" });
  assert.equal(gRes.qualityPass, true);
  assert.match(gRes.summary, /回购\+分红/);

  // 4. V34 Unified Encrypted Vault includes gfr_fund_book_v1 & Zen Mode defaults to manual polling
  assert.ok(PERSONAL_STORAGE_KEYS.includes("gfr_fund_book_v1"));
  const env = await encryptVaultPayload({ kind: "gfr-fund-book-vault", book }, "good-person-2027", { iterations: 10000 });
  const dec = await decryptVaultPayload(env, "good-person-2027");
  assert.equal(dec.book.constitution.motto, DEFAULT_MOTTO);
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const srcHtml = fs.readFileSync(path.join(rootDir, "src", "index.html"), "utf8");
  assert.match(srcHtml, /value="0" selected>手动（静心模式）/);
});
