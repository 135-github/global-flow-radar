// Run after scripts/build_preview.py with node --experimental-vm-modules tests/check_preview.mjs.
import fs from "node:fs";
import vm from "node:vm";
import zlib from "node:zlib";
import assert from "node:assert/strict";

const RELEASE = "23.0.0";
const html = fs.readFileSync(process.argv[2] || new URL(`../Global-Flow-Radar-${RELEASE}.html`, import.meta.url), "utf8");

let snapshot;
const gzMatch = html.match(/<script>window\.__SNAP_GZ__="([^"]+)";<\/script>/s);
if (gzMatch) {
  const raw = zlib.gunzipSync(Buffer.from(gzMatch[1], "base64")).toString("utf8");
  snapshot = JSON.parse(raw);
} else {
  snapshot = JSON.parse(html.match(/<script>window\.snapshot=(.*?);<\/script>/s)[1]);
}

const moduleMap = JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports;
const window = { snapshot, location: { protocol: "file:" } };
const context = vm.createContext({ window, console, navigator: {}, document: { addEventListener() {} } });
const modules = new Map();
const linkModule = async (mod) => {
  if (mod.status === "unlinked") {
    await mod.link(async (id) => {
      assert.ok(modules.has(id), id);
      return modules.get(id);
    });
  }
  if (mod.status === "linked") {
    await mod.evaluate();
  }
  return mod;
};
for (const [id, uri] of Object.entries(moduleMap)) {
  const js = Buffer.from(uri.split(",")[1], "base64").toString();
  modules.set(
    id,
    new vm.SourceTextModule(js, {
      context,
      identifier: id,
      importModuleDynamically: async (spec) => {
        assert.ok(modules.has(spec), `Dynamic import missing: ${spec}`);
        return linkModule(modules.get(spec));
      },
    })
  );
}
for (const mod of modules.values()) {
  await linkModule(mod);
}

const loader = modules.get("radar/js/data.js").namespace;
const { latest, history } = await loader.loadMarketData();
assert.ok(history.records.length > 0);
assert.ok(latest.batch_id && latest.batch_id === history.batch_id);
assert.equal((await loader.loadAnalyticsData()).batch_id, latest.batch_id);
assert.ok((await loader.loadAnalyticsData()).temperature_histories);
const profile = await loader.loadDailyStock();
assert.equal(profile.batch_id, latest.batch_id);
assert.equal(profile.day, latest.meta.market_dates.CN);
if (profile.status === "ready") assert.equal(profile.issues[0].prices.at(-1)[0], profile.day);
if (profile.library?.cards) {
  assert.equal(profile.library.day,profile.day);
  assert.ok(profile.library.cards.every(c=>c.annual.length===5));
  assert.ok(Array.isArray(profile.tracking));
}
const decision = await loader.loadDecision();
assert.equal(decision.batch_id, latest.batch_id);
assert.equal(decision.alerts.length,10);
const macro = await loader.loadMacroData();
assert.ok(macro && macro.batch_id === latest.batch_id, "macro.json batch_id mismatch");
assert.ok(Array.isArray(macro.kpis) && macro.kpis.length >= 4, "macro KPIs missing");
const macroView = modules.get("radar/js/views/macroView.js").namespace;
assert.ok(macroView.buildMacroKpisHtml(macro).includes("macro-kpi-card"));
assert.ok(macroView.buildMacroSourcesHtml(macro).includes("macro-source-item"));
const pos = await loader.loadPositioningData();
assert.ok(pos && pos.batch_id === latest.batch_id, "positioning.json batch_id mismatch");
assert.ok((pos.cot?.contracts || []).length >= 6, "CFTC COT contracts missing");
const rcView = modules.get("radar/js/views/regimeCotView.js").namespace;
assert.ok(rcView.buildCotCardsHtml(pos.cot, "GOLD").includes("cot-card"));
assert.ok(rcView.buildRegimePhaseSvg(pos.regimes.us).html.includes("regime-svg"));
const symMod = modules.get("radar/js/symbol.js").namespace;
assert.equal(symMod.parseAdhocSymbol("600519").symbol, "600519.SS");
const expView = modules.get("radar/js/views/explorerView.js").namespace;
assert.equal(expView.parseAdhocSymbol("600519").symbol, "600519.SS");
assert.equal(expView.parseAdhocSymbol("00700").symbol, "0700.HK");
assert.equal(expView.parseAdhocSymbol("NVDA").symbol, "NVDA");
const qLab = modules.get("radar/js/quantLab.js").namespace;
const bondSim = qLab.computeBondDurationConvexity({ yieldCurve: latest.bonds?.cn_curve, shockBp: 50, horizonMonths: 12 });
assert.equal(bondSim.buckets.length, 4);
const qView = modules.get("radar/js/views/quantLabView.js").namespace;
assert.ok(qView.buildBondConvexitySvg(bondSim).includes("bond-conv-svg"));
const quadView = modules.get("radar/js/views/quadChartView.js").namespace;
assert.ok(quadView.buildQuadPaneSvg({ id: "SPY", bars: snapshot.series.SPY.bars.slice(-60) }).html.includes("quad-svg"));
const wOs = modules.get("radar/js/wealthOs.js").namespace;
const demoLots = wOs.buildDemoTransactions("2026-12-21");
const demoLedger = wOs.computeFifoLedger(demoLots, { refDateIso: "2026-12-21" });
assert.equal(demoLedger.activeLots.length, 6);
const wdPlan = wOs.planFifoWithdrawal(demoLedger.activeLots, 80000, { assetFilter: "DEMO_BOND_A", refDateIso: "2026-12-21" });
assert.ok(wdPlan.now.penaltyExposedCny > 0 && wdPlan.waitOpportunities.length >= 1, "FIFO penalty wait savings missing");
const wView = modules.get("radar/js/views/wealthOsView.js").namespace;
assert.ok(wView.buildWithdrawalPlanHtml(wdPlan).includes("再等 2 天"));
const vaultMod = modules.get("radar/js/cryptoVault.js").namespace;
assert.equal(vaultMod.VAULT_FORMAT, "gfr-vault-v1");
const sentinel = await loader.loadSentinelData();
assert.ok(sentinel && sentinel.batch_id === latest.batch_id && sentinel.results.length >= 6, "sentinel.json missing");
const briefs = await loader.loadBriefsIndex();
assert.ok(briefs && briefs.items.length >= 1, "briefs index missing");
const copilot = modules.get("radar/js/copilotEngine.js").namespace;
const pkt = copilot.buildGroundedContextPacket({ latest, macro, positioning: pos, sentinel });
assert.ok(pkt.facts.length >= 8, "grounded context facts missing");
const briefTxt = copilot.generateDeterministicBrief("devils_advocate", pkt, "30股70债");
const aud = copilot.auditCopilotResponse(briefTxt, pkt);
assert.ok(aud.verifiedCount >= 3 && aud.compliant, "copilot audit failed");
const scView = modules.get("radar/js/views/sentinelCopilotView.js").namespace;
assert.ok(scView.buildBriefArchiveHtml(briefs).includes("v10-brief-card"));
const auditLog = await loader.loadAuditLog();
assert.ok(auditLog && auditLog.sla && auditLog.runs.length >= 1, "audit_log.json missing");
const qWorker = modules.get("radar/js/workers/quant.worker.js").namespace;
assert.equal(typeof qWorker.executeQuantJob, "function");
const scanner = modules.get("radar/js/signalScanner.js").namespace;
const scanRes = scanner.scanAllInstruments([...latest.cn_etfs, ...latest.global_markets], Object.fromEntries(Object.entries(snapshot.series).map(([k, v]) => [k, v.bars])), { latest, macro, positioning: pos });
assert.ok(scanRes.results.length >= 25 && scanRes.summary.deepCount >= 25, "V12 signal scanner offline scan failed");
const topRow = scanRes.results[0];
assert.ok(topRow.ladder && topRow.ladder.tier3.price < topRow.ladder.tier2.price && topRow.ladder.tier2.price < topRow.ladder.tier1.price);
const spyStudy = scanner.runSetupEventStudy(snapshot.series.SPY.bars, "balanced", {}, latest.global_markets.find((x) => x.id === "SPY"));
assert.equal(typeof spyStudy.triggerCount, "number");
const radarView = modules.get("radar/js/views/signalRadarView.js").namespace;
assert.ok(radarView.buildPriceLadderSvg(topRow.ladder).includes("v12-ladder-svg"));
assert.ok(radarView.buildEventStudyHtml(spyStudy).length > 40);
const colMod = modules.get("radar/js/columnar.js").namespace;
const decodedSample = colMod.decodeColumnarBars({ v: 1, scale: 100, d0: "2026-01-02", dt: [0, 3], c: [10000, 150], o: [-20, 10], h: [40, 20], l: [30, 15], vol: [1000, 1200] });
assert.equal(decodedSample.length, 2);
assert.equal(decodedSample[1][0], "2026-01-05");
assert.equal(decodedSample[1][4], 101.5);
const instView = modules.get("radar/js/views/institutionsView.js").namespace;
assert.equal(typeof instView.buildQdiiPremiumHtml, "function");
assert.equal(typeof instView.buildBerkshireCashSvg, "function");
assert.equal(typeof instView.build13fHoldingsHtml, "function");
const routerMod = modules.get("radar/js/cashflowRouter.js").namespace;
const routerView = modules.get("radar/js/views/cashflowRouterView.js").namespace;
const paydayPlan = routerMod.computePaydayExecutionPlan({
  ledger: demoLedger,
  config: { amountCny: 10000 },
  latest,
  refDateIso: "2026-12-21",
});
assert.equal(paydayPlan.rows.length, 6);
const sumAlloc = paydayPlan.rows.reduce((s, r) => s + r.allocatedCny, 0);
assert.ok(Math.abs(sumAlloc - 10000) < 0.05, `V14 offline KKT sum mismatch: ${sumAlloc}`);
assert.ok(routerView.buildDriftCompareSvg(paydayPlan).includes("v14-drift-svg"));
assert.ok(routerView.buildPaydayTableHtml(paydayPlan).includes("v14-pct-input"));
const commitP = routerMod.buildPaydayCommitPayload(paydayPlan, { latest, dateIso: "2026-12-21" });
assert.ok(commitP.transactions.length >= 1 && commitP.journalEntry?.snapshot?.batch_id === latest.batch_id);
const stratLab = modules.get("radar/js/strategyLab.js").namespace;
const stratView = modules.get("radar/js/views/strategyLabView.js").namespace;
const v15Job = qWorker.executeQuantJob("strategy_lab", {
  bars: snapshot.series.SPY.bars,
  fxBars: snapshot.series.USDCNY?.bars || null,
  currency: "USD",
  config: { symbol: "SPY", horizonYears: 5, mode: "smart_dca" },
});
assert.equal(v15Job.backtest.error, null);
assert.equal(v15Job.plateau.totalCells, 25);
assert.ok(v15Job.walkForward.foldCount >= 1, "V15 offline Walk-Forward fold missing");
assert.ok(stratView.buildEquityCompareSvg(v15Job.backtest).includes("v15-equity-svg"));
assert.ok(stratView.buildPlateauHeatmapSvg(v15Job.plateau).includes("v15-plateau-svg"));
assert.ok(stratView.buildWalkForwardTableHtml(v15Job.walkForward).includes("tbody"));
assert.ok(stratLab.buildSentinelRuleExport({ symbol: "SPY" }, latest).rules.length >= 1);
const overlaysMod = modules.get("radar/js/chartOverlays.js").namespace;
const vrvpTest = overlaysMod.computeVrvpProfile(snapshot.series.SPY.bars.slice(-120), 20);
assert.ok(vrvpTest && vrvpTest.pocPrice >= vrvpTest.lo && vrvpTest.pocPrice <= vrvpTest.hi);
const warMod = modules.get("radar/js/macroWarRoom.js").namespace;
const warView = modules.get("radar/js/views/macroWarRoomView.js").namespace;
const warRes = warMod.computeMacroShockImpact(demoLedger.positions, warMod.WAR_ROOM_SCENARIOS.us_recession.shocks);
assert.ok(warRes.items.length >= 4 && warRes.bestHedge != null);
assert.ok(warView.buildShockWaterfallSvg(warRes).includes("v16-war-svg"));
assert.ok(warView.buildWarRoomTableHtml(warRes).includes("久期"));
const stmtMod = modules.get("radar/js/statementParser.js").namespace;
const parsedSample = stmtMod.parseBrokerStatement(stmtMod.SAMPLE_BROKER_STATEMENT);
assert.equal(parsedSample.transactions.length, 5);
const lifeJob = qWorker.executeQuantJob("life_swr", { currentAge: 30, retireAge: 50, horizonAge: 85, simulations: 300 });
assert.ok(lifeJob.ages.length === 56 && lifeJob.swrMatrix.length === 6);
const lifeView = modules.get("radar/js/views/lifePlannerView.js").namespace;
assert.ok(lifeView.buildLifeFanSvg(lifeJob).includes("v17-life-svg"));
assert.ok(lifeView.buildSwrBarSvg(lifeJob).includes("v17-swr-svg"));
assert.equal(typeof vaultMod.mergePersonalRecordsCrdt, "function");
const icDebate = copilot.generateIcDebate(pkt, "年度组合体检");
assert.equal(icDebate.seats.length, 3);
assert.ok(scView.buildIcDebateHtml(icDebate).includes("v18-ic-seat"));
const reportMod = modules.get("radar/js/annualReport.js").namespace;
const rptHtml = reportMod.generatePrivateAnnualReportHtml({ ledger: demoLedger, latest, todayIso: "2026-12-23" });
assert.ok(rptHtml.includes("@media print") && rptHtml.includes("Global Flow Radar V23.0.0"));
for (const item of [...latest.cn_etfs, ...latest.global_markets]) {
  const series = await loader.loadSymbolHistory(item.id);
  assert.ok(series?.bars.length > 0, item.id);
  assert.equal(series.batch_id, latest.batch_id);
}
const desk = modules.get("radar/js/marketDesk.js").namespace;
assert.ok(desk.briefHTML(latest).includes("每日市场摘要"));
for (const [period] of desk.spans) {
  const heat = desk.heatHTML(latest, "world", period, []);
  assert.equal((heat.match(/data-fav=/g) || []).length, latest.global_markets.length);
}
for (const [period] of desk.flowSpans) {
  assert.ok(desk.rotationHTML(latest, period, "", "in").includes("资金流向与板块轮动"));
}
assert.deepEqual(Object.keys(snapshot.long_series).sort(), Object.keys(snapshot.series).sort());
for (const [id, shard] of Object.entries(snapshot.long_series)) {
  assert.equal(shard.id, id);
  assert.ok(shard.c.length > 0);
}
console.log("Offline gzip snapshot & imports validated", modules.size, Object.keys(snapshot.series).length);
