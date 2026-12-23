import { createDesk } from "./desk.js";
import { cacheNotice, disclosureNotice } from "./quality.js";
/**
 * Global Flow Radar v4 — Main Terminal Controller
 * - Hash routing (#/tab/:name?params & #/symbol/:id) with Back/Forward & shareable URLs
 * - Collapsible 2-tier contextual sub-navigation
 * - Transparent 5-Factor Market Temperature Gauge (CN/US/HK) + Dual-Axis 1Y Chart
 * - Multi-Window ETF Flows (1D/5D/10D/20D/60D) + List/Card View Switcher
 * - Equity-vs-Bond Relative Strength Dashboard (3Y Percentile & Comparison Chart)
 * - Live Market Clock + Smart Realtime JSONP Poller (trading hours only)
 * - Ctrl/Cmd+K Global Command Search Palette & Local Stress Test Sandbox
 */

import { clearAnalyticsCache, loadAnalyticsData, loadAuditLog, loadLongHistory, loadMarketData, loadSymbolHistory } from "./data.js";
import { exportContainerSvgToPng, exportCsv } from "./exporter.js";
import { parseAdhocSymbol } from "./symbol.js";
import { extractSymbolPositionOverlay } from "./chartOverlays.js";
import { renderSlaAuditMatrix } from "./quality.js";
import { escHtml, fmtAbsTime, fmtRelTime, fmtSigned, formatChartFooter, getCssVar, getShortName, isValidNum, sourceStatus, sourceDotClass, valClass } from "./format.js";
import { DEFAULT_IND_PARAMS, computePeriodReturns, resampleTo4H } from "./indicators.js";
import { getMarketSessions, getTradingStatus } from "./marketClock.js";
import { RealtimePoller } from "./providers/realtime.js";
import {
  DEFAULT_WORKER_URL,
  checkWorkerHealth,
  fetchWorkerIntraday,
  getWorkerBaseUrl,
  getYahooSymbolForItem,
  setWorkerBaseUrl,
} from "./providers/worker.js";
import {
  InteractiveTimeSeriesChart,
  hideTooltip,
  renderEquityBondChart,
  renderEtfFlowChart,
  renderTemperatureHistoryChart,
  renderYieldCurveChart,
  renderYieldHistoryChart,
} from "./charts.js";
import {
  initCalculator,
  lookupRtQuote,
  renderBondSection,
  renderDetailHeader,
  renderEquityBondCards,
  renderEtfTable,
  renderGlobalTable,
  renderMarketClockBar,
  renderMethodSources,
  renderOverviewBottomCards,
  renderOverviewKpis,
  renderOverviewRadarStrip,
  renderSidePanel,
  renderSubNav,
  renderTemperatureGauge,
  renderTickerStrip,
} from "./components.js";

const KEYS = {
  theme: "gfr_v3_theme",
  scheme: "gfr_v3_scheme",
  density: "gfr_v3_density",
  subnav: "gfr_v4_subnav_collapsed",
  pollMs: "gfr_v4_poll_ms",
  klineInd: "gfr_v4_kline_indicators",
  disclaimer: "gfr_v3_disclaimer_ok",
  watchlist: "gfr_v3_watchlist",
  alerts: "gfr_v3_alerts",
};

const VALID_POLL_OPTIONS = ["0", "5000", "10000", "30000", "60000", "300000"];

function loadKlinePrefs() {
  try {
    const raw = JSON.parse(pref(KEYS.klineInd) || "null");
    if (raw && Array.isArray(raw.overlays)) {
      return {
        overlays: raw.overlays,
        showVol: raw.showVol !== false,
        subOsc: raw.subOsc || "NONE",
        params: { ...DEFAULT_IND_PARAMS, ...(raw.params || {}) },
      };
    }
  } catch (_) {}
  return { overlays: ["MA"], showVol: true, subOsc: "NONE", params: { ...DEFAULT_IND_PARAMS } };
}

function saveKlinePrefs(prefs) {
  try { localStorage.setItem(KEYS.klineInd, JSON.stringify(prefs)); } catch (_) {}
}

const state = {
  latest: null,
  history: null,
  isOfflineBundle: false,
  analyticsLoaded: false,
  catalog: new Map(), // id -> unified instrument item
  rtQuotes: {},       // qtCode -> parsed quote
  prevPrices: new Map(),
  activeTab: "overview",
  activeSymbol: null,
  activeExplorer: null,
  pendingRadarSym: null,
  detailLoadSeq: 0,
  renderedTabs: new Set(),
  overviewDataDirty: false,
  sideTab: "watch",
  tempMarket: "CN",
  watchlist: loadList(KEYS.watchlist, ["510300", "512890", "SPY", "QQQ", "GLD", "2800"]),
  alerts: loadList(KEYS.alerts, []),
  etf: { filter: "all", query: "", sort: { key: "turnover_yi", dir: "desc" }, view: "list", winKey: "flow_5d_yi", winLabel: "5日累计(亿)" },
  global: { filter: "all", query: "", sort: { key: "drawdown_52w_pct", dir: "asc" } },
  eqBond: { pairId: "CN_BROAD", mode: "norm" },
  ranges: { "etf-flow": "3M", "bond-history": "3M", "eq-bond": "1Y" },
  bondSpreadMode: false,
  overviewChart: null,
  detailChart: null,
  detailDailyBars: null,
  detailLongLoaded: false,
  detailDataSource: null,
  detailVolUnit: null,
  detailGran: "1D",
  klinePrefs: loadKlinePrefs(),
  lastLiveSyncIso: null,
  lastIntradaySyncAt: 0,
  poller: null,
  calcCtrl: null,
  portfolioCtrl: null,
  researchCtrl: null,
  macroCtrl: null,
  regimeCotCtrl: null,
  institutionsCtrl: null,
  explorerCtrl: null,
  quadChartCtrl: null,
  quantLabCtrl: null,
  strategyLabCtrl: null,
  wealthOsCtrl: null,
  cashflowCtrl: null,
  warRoomCtrl: null,
  lifePlannerCtrl: null,
  sentinelCtrl: null,
  radarCtrl: null,
  lazyPromises: new Map(),
};

function ensureLazyModule(key, loaderFn) {
  if (!state.lazyPromises.has(key)) {
    state.lazyPromises.set(
      key,
      Promise.resolve()
        .then(loaderFn)
        .catch((err) => {
          state.lazyPromises.delete(key);
          console.error(`[lazy] failed loading ${key}:`, err);
        })
    );
  }
  return state.lazyPromises.get(key);
}

function activateTabLazy(target) {
  if (target === "macro") {
    ensureLazyModule("macro", async () => {
      const [{ initMacroView }, { initRegimeCotView }, { initInstitutionsView }] = await Promise.all([
        import("./views/macroView.js"),
        import("./views/regimeCotView.js"),
        import("./views/institutionsView.js"),
      ]);
      state.macroCtrl = initMacroView();
      state.regimeCotCtrl = initRegimeCotView();
      state.institutionsCtrl = initInstitutionsView({ getLatest: () => state.latest });
    }).then(() => {
      state.macroCtrl?.activate();
      state.regimeCotCtrl?.activate();
      state.institutionsCtrl?.activate();
    });
  } else if (target === "research") {
    ensureLazyModule("research", async () => {
      const [{ initResearchView }, { initQuadChartView }, { initQuantLabView }, { initStrategyLabView }] = await Promise.all([
        import("./research.js"),
        import("./views/quadChartView.js"),
        import("./views/quantLabView.js"),
        import("./views/strategyLabView.js"),
      ]);
      state.researchCtrl = initResearchView({ getCatalog: () => state.catalog });
      state.quadChartCtrl = initQuadChartView();
      state.quantLabCtrl = initQuantLabView({
        getLatest: () => state.latest,
        getBtHoldings: () => state.researchCtrl?.getBtHoldings?.(),
      });
      state.strategyLabCtrl = initStrategyLabView({
        getLatest: () => state.latest,
        getCatalog: () => state.catalog,
      });
    }).then(() => {
      state.researchCtrl?.activate();
      state.quadChartCtrl?.activate();
      state.quantLabCtrl?.activate();
      state.strategyLabCtrl?.activate();
    });
  } else if (target === "calc") {
    ensureLazyModule("calc", async () => {
      const [{ initPortfolioTracker }, { initWealthOsView }, { initCashflowRouterView }, { initMacroWarRoomView }, { initLifePlannerView }] = await Promise.all([
        import("./portfolio.js"),
        import("./views/wealthOsView.js"),
        import("./views/cashflowRouterView.js"),
        import("./views/macroWarRoomView.js"),
        import("./views/lifePlannerView.js"),
      ]);
      state.calcCtrl = initCalculator();
      state.portfolioCtrl = initPortfolioTracker({
        getCatalog: () => state.catalog,
        getRtQuotes: () => state.rtQuotes,
        onSyncToCalculator: (totals) => state.calcCtrl?.syncFromPortfolio(totals),
      });
      state.wealthOsCtrl = initWealthOsView({
        getLatest: () => state.latest,
        getCatalog: () => state.catalog,
        getRtQuotes: () => state.rtQuotes,
        getMacroSnapshot: () => state.macroCtrl?.getSnapshot?.(),
        onSyncToCalculator: (totals) => state.calcCtrl?.syncFromPortfolio(totals),
        onLedgerChanged: () => {
          state.cashflowCtrl?.refresh();
          state.warRoomCtrl?.refresh();
          state.lifePlannerCtrl?.refresh();
        },
        onVaultRestored: () => {
          state.portfolioCtrl?.refresh();
          state.cashflowCtrl?.reload();
          state.warRoomCtrl?.refresh();
          state.lifePlannerCtrl?.reload();
          state.strategyLabCtrl?.reload();
          redrawVisuals();
        },
      });
      state.cashflowCtrl = initCashflowRouterView({
        getLatest: () => state.latest,
        getCatalog: () => state.catalog,
        getRtQuotes: () => state.rtQuotes,
        getMacroSnapshot: () => state.macroCtrl?.getSnapshot?.(),
        onCommitted: () => {
          state.wealthOsCtrl?.reload?.();
          state.portfolioCtrl?.refresh();
          state.warRoomCtrl?.refresh();
          state.lifePlannerCtrl?.refresh();
        },
      });
      state.warRoomCtrl = initMacroWarRoomView({
        getLatest: () => state.latest,
        getCatalog: () => state.catalog,
        getRtQuotes: () => state.rtQuotes,
      });
      state.lifePlannerCtrl = initLifePlannerView({
        onLedgerImported: () => {
          state.wealthOsCtrl?.reload?.();
          state.cashflowCtrl?.refresh();
          state.warRoomCtrl?.refresh();
          state.portfolioCtrl?.refresh();
        },
      });
    }).then(() => {
      state.portfolioCtrl?.refresh();
      state.wealthOsCtrl?.refresh();
      state.cashflowCtrl?.refresh();
      state.warRoomCtrl?.refresh();
      state.lifePlannerCtrl?.refresh();
    });
  } else if (target === "sentinel") {
    ensureLazyModule("sentinel", async () => {
      const { initSentinelCopilotView } = await import("./views/sentinelCopilotView.js");
      state.sentinelCtrl = initSentinelCopilotView({
        getLatest: () => state.latest,
        getCatalog: () => state.catalog,
        getRtQuotes: () => state.rtQuotes,
      });
    }).then(() => {
      state.sentinelCtrl?.activate();
    });
  } else if (target === "radar") {
    ensureLazyModule("radar", async () => {
      const { initSignalRadarView } = await import("./views/signalRadarView.js");
      state.radarCtrl = initSignalRadarView({
        getLatest: () => state.latest,
        getCatalog: () => state.catalog,
        getRtQuotes: () => state.rtQuotes,
        getWatchlist: () => state.watchlist,
        onAddAlert: addAlert,
        onToggleWatch: toggleWatchlist,
      });
    }).then(() => {
      state.radarCtrl?.activate(state.pendingRadarSym || null);
      state.pendingRadarSym = null;
    });
  } else if (target === "method") {
    loadAuditLog().then((doc) => renderSlaAuditMatrix(doc)).catch(() => {});
  }
}

function pref(key) {
  try { return localStorage.getItem(key); } catch (_) { return null; }
}
function loadList(key, fallback) {
  try {
    const v = JSON.parse(pref(key) || "null");
    if (Array.isArray(v)) return v;
  } catch (_) {}
  return [...fallback];
}

function saveList(key, list) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch (_) {}
}

function buildCatalog(latest) {
  const map = new Map();
  for (const g of latest?.global_markets || []) {
    map.set(g.id, { ...g });
  }
  for (const e of latest?.cn_etfs || []) {
    const existing = map.get(e.id) || {};
    map.set(e.id, { ...existing, ...e, region: existing.region || "A股" });
  }
  return map;
}

// ==================== THEME, DENSITY & CLOCK ====================
function initPreferences() {
  applyTheme(pref(KEYS.theme) || "dark");
  applyScheme(pref(KEYS.scheme) || "cn");
  applyDensity(pref(KEYS.density) || "comfortable");
  applySubnavCollapsed(pref(KEYS.subnav) === "1");

  document.getElementById("btn-toggle-subnav")?.addEventListener("click", () => {
    const bar = document.getElementById("subnav-bar");
    const next = !bar?.classList.contains("collapsed");
    applySubnavCollapsed(next);
    try { localStorage.setItem(KEYS.subnav, next ? "1" : "0"); } catch (_) {}
  });

  document.getElementById("btn-theme")?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem(KEYS.theme, next); } catch (_) {}
    redrawVisuals();
  });

  document.getElementById("btn-color-scheme")?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-color-scheme") === "cn" ? "intl" : "cn";
    applyScheme(next);
    try { localStorage.setItem(KEYS.scheme, next); } catch (_) {}
    redrawVisuals();
  });

  document.getElementById("btn-density-etf")?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-density") === "compact" ? "comfortable" : "compact";
    applyDensity(next);
    try { localStorage.setItem(KEYS.density, next); } catch (_) {}
  });
}

function applyTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  const lbl = document.getElementById("theme-label");
  if (lbl) lbl.textContent = t === "dark" ? "浅色" : "深色";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#090C11" : "#F4F2EC");
}

function applyScheme(s) {
  document.documentElement.setAttribute("data-color-scheme", s);
  const lbl = document.getElementById("color-scheme-label");
  if (lbl) lbl.textContent = s === "cn" ? "红涨绿跌" : "绿涨红跌";
}

function applyDensity(d) {
  document.documentElement.setAttribute("data-density", d);
  const btn = document.getElementById("btn-density-etf");
  if (btn) btn.textContent = d === "compact" ? "舒适视图" : "紧凑视图";
}

function applySubnavCollapsed(flag) {
  const bar = document.getElementById("subnav-bar");
  const btn = document.getElementById("btn-toggle-subnav");
  if (bar) bar.classList.toggle("collapsed", flag);
  if (btn) btn.textContent = flag ? "展开子导航" : "收起子导航";
}

function startMarketClocks() {
  const tick = () => renderMarketClockBar(getMarketSessions(new Date()));
  tick();
  setInterval(tick, 1000);
  // Keep top-left relative sync text ("X秒前 / X分钟前") fresh every 15s
  setInterval(() => {
    if (state.latest) updateMetaLine();
  }, 15000);
}

// ==================== ROUTING (#/tab/:name?params & #/symbol/:id) ====================
function handleRoute(event) {
  hideTooltip();
  const hash = window.location.hash || "#/tab/overview";
  const [pathPart, queryPart] = hash.split("?");
  const params = new URLSearchParams(queryPart || "");
  const symMatch = pathPart.match(/^#\/symbol\/([^?]+)/);
  const expMatch = pathPart.match(/^#\/explore\/([^?]+)/);
  const tabMatch = pathPart.match(/^#\/tab\/([a-z]+)/);

  const detailView = document.getElementById("symbol-detail-view");
  const explorerView = document.getElementById("explorer-view");
  const panels = document.querySelectorAll(".tab-panel");

  if (expMatch) {
    const rawCode = decodeURIComponent(expMatch[1]);
    state.detailLoadSeq += 1;
    state.activeSymbol = null;
    state.activeExplorer = rawCode;
    panels.forEach((p) => p.classList.remove("active"));
    detailView?.classList.add("hidden");
    explorerView?.classList.remove("hidden");
    ensureLazyModule("explorer", async () => {
      const { initExplorerView } = await import("./views/explorerView.js");
      state.explorerCtrl = initExplorerView();
    }).then(() => {
      if (state.activeExplorer === rawCode) state.explorerCtrl?.open(rawCode);
    });
    window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }

  if (symMatch) {
    const symId = decodeURIComponent(symMatch[1]);
    state.activeExplorer = null;
    state.activeSymbol = symId;
    panels.forEach((p) => p.classList.remove("active"));
    explorerView?.classList.add("hidden");
    detailView?.classList.remove("hidden");
    openSymbolDetail(symId);
    window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }

  // Deep-link optional params
  const pTemp = params.get("temp");
  if (pTemp && ["CN", "US", "HK"].includes(pTemp.toUpperCase())) {
    state.tempMarket = pTemp.toUpperCase();
    document.querySelectorAll("#temp-market-switch .range-btn").forEach((b) => b.classList.toggle("active", b.dataset.market === state.tempMarket));
  }
  const pPair = params.get("pair");
  if (pPair) state.eqBond.pairId = pPair;
  const pView = params.get("view");
  if (pView === "cards" || pView === "list") {
    state.etf.view = pView;
    document.querySelectorAll("#etf-view-switch .range-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === pView));
  }

  state.detailLoadSeq += 1;
  state.activeSymbol = null;
  state.activeExplorer = null;
  detailView?.classList.add("hidden");
  explorerView?.classList.add("hidden");
  const tab = tabMatch ? tabMatch[1] : "overview";
  if (tab === "radar" && params.has("sym")) {
    state.pendingRadarSym = params.get("sym");
  }
  switchTabUI(tab);
  if (tab === "etf" && params.has("flow")) desk?.setFlow(params.get("flow"),params.get("sector"));
  if (event?.type === "hashchange") window.scrollTo({top:0, behavior:"instant"});
}

function handleSubNavAction(action) {
  if (action === "etf-list" || action === "etf-cards") {
    const view = action === "etf-cards" ? "cards" : "list";
    state.etf.view = view;
    document.querySelectorAll("#etf-view-switch .range-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    redrawTables();
    document.getElementById("sec-etf-table")?.scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (action.startsWith("global-")) {
    const f = action.slice(7);
    state.global.filter = f;
    document.querySelectorAll("#global-filters .chip").forEach((c) => c.classList.toggle("active", c.dataset.filter === f));
    redrawTables();
  }
}

function renderTabStaticContent(target) {
  if (!state.latest || state.renderedTabs.has(target)) return;
  state.renderedTabs.add(target);
  if (target === "overview") {
    renderOverviewKpis(state.latest);
    renderOverviewBottomCards(state.latest);
    renderOverviewRadarStrip(state.latest);
  } else if (target === "bonds") {
    renderBondSection(state.latest);
  } else if (target === "method") {
    renderMethodSources(state.latest);
  }
}

function switchTabUI(tabName) {
  hideTooltip();
  const valid = ["overview", "radar", "macro", "etf", "bonds", "global", "research", "calc", "sentinel", "method"];
  const target = valid.includes(tabName) ? tabName : "overview";
  state.activeTab = target;

  document.querySelectorAll('.tab-btn[role="tab"]').forEach((t) => {
    const act = t.dataset.tab === target;
    t.classList.toggle("active", act);
    t.setAttribute("aria-selected", String(act));
    t.setAttribute("tabindex", act ? "0" : "-1");
  });
  document.querySelectorAll(".mnav-btn[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === target));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `panel-${target}`));
  renderSubNav(target, handleSubNavAction);
  renderTabStaticContent(target);
  redrawTables();
  redrawChartsOnly();
  activateTabLazy(target);
}

function initNavigation() {
  window.addEventListener("scroll", hideTooltip, { passive: true });
  const tabs = Array.from(document.querySelectorAll('.tab-btn[role="tab"]'));
  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => {
      window.location.hash = `#/tab/${tab.dataset.tab}`;
    });
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = tabs[(idx + 1) % tabs.length];
        window.location.hash = `#/tab/${next.dataset.tab}`;
        next.focus();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
        window.location.hash = `#/tab/${prev.dataset.tab}`;
        prev.focus();
      }
    });
  });

  document.querySelectorAll(".mnav-btn[data-tab]").forEach((b) => {
    b.addEventListener("click", () => {
      window.location.hash = `#/tab/${b.dataset.tab}`;
    });
  });

  document.getElementById("btn-detail-back")?.addEventListener("click", () => {
    if (window.history.length > 1) window.history.back();
    else window.location.hash = `#/tab/${state.activeTab || "overview"}`;
  });

  // Ticker strip arrow buttons
  const strip = document.getElementById("ticker-strip");
  document.getElementById("ticker-prev")?.addEventListener("click", () => strip?.scrollBy({ left: -280, behavior: "smooth" }));
  document.getElementById("ticker-next")?.addEventListener("click", () => strip?.scrollBy({ left: 280, behavior: "smooth" }));

  window.addEventListener("hashchange", handleRoute);
}

// ==================== SYMBOL DETAIL VIEW ====================
function toggleDetailRangeControls(isIntraday) {
  document.getElementById("detail-range-group")?.classList.toggle("hidden", isIntraday);
  document.getElementById("detail-date-inputs")?.classList.toggle("hidden", isIntraday);
  document.getElementById("btn-detail-intraday-refresh")?.classList.toggle("hidden", !isIntraday);
}

function renderDetailPeriodReturns(dailyBars, item, rt) {
  const box = document.getElementById("detail-period-returns");
  if (!box) return;
  const rows = computePeriodReturns(dailyBars, rt?.price ?? item?.price, rt?.changePct ?? item?.change_pct);
  if (!rows.length) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = rows
    .map(
      (r) => `<div class="period-cell">
        <div class="period-lbl">${r.label}</div>
        <div class="period-val ${valClass(r.pct)}">${r.pct != null ? fmtSigned(r.pct, 2, "%") : "—"}</div>
      </div>`
    )
    .join("");
}

function syncDrawToolButtons(tool) {
  const bar = document.getElementById("detail-draw-bar");
  bar?.querySelectorAll("[data-tool]").forEach((btn) => btn.classList.toggle("active", btn.dataset.tool === tool));
  const hint = document.getElementById("draw-hint-text");
  if (!hint) return;
  const hints = {
    none: "按日期与价格锚定保存在本地，按 ESC 退出绘制",
    hline: "水平线模式：在主图任意位置点击 1 次放置水平参考线",
    trend: "趋势线模式：在主图依次点击起点和终点绘制（自动标注涨跌幅）",
    fib: "斐波那契模式：在主图依次点击波段起点和终点绘制回撤带",
  };
  hint.textContent = hints[tool] || hints.none;
}

function syncDrawCount(count) {
  const badge = document.getElementById("draw-count-badge");
  if (badge) badge.textContent = count > 0 ? ` (${count})` : "";
}

function getDrawingScope(symbolId, gran) {
  return gran && (gran.endsWith("m") || gran === "4H") ? `${symbolId}:${gran}` : `${symbolId}:daily`;
}

function syncIndicatorButtons() {
  const bar = document.getElementById("detail-indicator-bar");
  if (!bar) return;
  bar.querySelectorAll("[data-overlay]").forEach((btn) => {
    btn.classList.toggle("active", state.klinePrefs.overlays.includes(btn.dataset.overlay));
  });
  bar.querySelector("[data-sub-vol]")?.classList.toggle("active", state.klinePrefs.showVol);
  bar.querySelectorAll("[data-osc]").forEach((btn) => {
    btn.classList.toggle("active", state.klinePrefs.subOsc === btn.dataset.osc);
  });
}

async function loadDetailIntraday(item, gran) {
  const chartBox = document.getElementById("chart-detail-kline");
  const subEl = document.getElementById("detail-chart-sub");
  const foot = document.getElementById("foot-detail-kline");
  const yfSym = getYahooSymbolForItem(item);

  toggleDetailRangeControls(true);
  if (!yfSym || !getWorkerBaseUrl()) {
    chartBox.innerHTML = `<div class="chart-empty">当前标的暂不支持分钟分时或未启用中转节点，请切回日线/周线/月线。</div>`;
    return;
  }

  const seq = ++state.detailLoadSeq;
  chartBox.innerHTML = `<div class="chart-empty">正在通过 Cloudflare Workers 拉取 ${escHtml(yfSym)} (${escHtml(gran)}) 盘中分时 K 线...</div>`;
  try {
    const reqInterval = gran === "4H" ? "60m" : gran;
    const reqRange = gran === "4H" || gran === "60m" ? "6mo" : gran === "1m" ? "5d" : "1mo";
    const data = await fetchWorkerIntraday(yfSym, reqInterval, reqRange);
    if (seq !== state.detailLoadSeq || state.activeSymbol !== item.id || state.detailGran !== gran) return;
    const bars = gran === "4H" ? resampleTo4H(data.bars) : data.bars;
    if (!bars?.length) {
      chartBox.innerHTML = `<div class="chart-empty">当前区间暂无有效 ${escHtml(gran)} 分时 K 线，可尝试切换 5分/15分/1时/4时 或日线。</div>`;
      return;
    }
    state.lastIntradaySyncAt = Date.now();
    if (!state.detailChart) {
      state.detailChart = new InteractiveTimeSeriesChart(chartBox, {
        mode: "ohlcv",
        overlays: state.klinePrefs.overlays,
        showVol: state.klinePrefs.showVol,
        subOsc: state.klinePrefs.subOsc,
        indParams: state.klinePrefs.params,
        onDrawToolChanged: syncDrawToolButtons,
        onDrawingsChanged: syncDrawCount,
      });
    } else {
      state.detailChart.container = chartBox;
      state.detailChart.indParams = state.klinePrefs.params;
    }
    state.detailChart.granularity = gran;
    state.detailChart.setDrawingScope(getDrawingScope(item.id, gran));
    // Compute indicators across ALL fetched bars (e.g. 1000–1950 bars for Vegas), initially frame latest 140 bars cleanly
    state.detailChart.setData(bars, { resetRange: true, defaultRange: "ALL", prevClose: data.prevClose, initialVisibleBars: 140 });
    if (subEl) subEl.textContent = `盘中 ${gran} K 线（已载入 ${bars.length} 根 · 指标按全量计算 · 支持拖动/双指缩放查看更早数据）`;
    if (foot) foot.textContent = `数据来源：${data.source} · 时区 ${data.timezone} · 最新时间 ${data.quoteTime || bars[bars.length - 1][0]}`;
  } catch (err) {
    if (seq !== state.detailLoadSeq || state.activeSymbol !== item.id || state.detailGran !== gran) return;
    chartBox.innerHTML = `<div class="chart-empty">分时拉取失败（${escHtml(err?.message || "网络异常")}），请点击“刷新分时”或切回日线视图。</div>`;
  }
}

async function openSymbolDetail(symId) {
  const item = state.catalog.get(symId);
  if (!item) {
    document.getElementById("detail-name").textContent = `未找到标的：${symId}`;
    return;
  }

  const seq = ++state.detailLoadSeq;
  const rt = lookupRtQuote(item, state.rtQuotes);
  renderDetailHeader(item, rt, state.watchlist.includes(item.id));
  const radarLink = document.getElementById("btn-detail-radar");
  if (radarLink) radarLink.href = `#/tab/radar?sym=${encodeURIComponent(item.id)}`;

  const chartBox = document.getElementById("chart-detail-kline");
  const flowCard = document.getElementById("detail-etf-flow-card");
  const subEl = document.getElementById("detail-chart-sub");
  chartBox.innerHTML = `<div class="chart-empty">正在按需加载 5 年历史 OHLCV 数据...</div>`;
  flowCard?.classList.add("hidden");
  state.detailGran = "1D";
  state.detailDailyBars = null;
  state.detailLongLoaded = false;
  const divBox = document.getElementById("detail-dividends-strip");
  if (divBox) { divBox.innerHTML = ""; divBox.classList.add("hidden"); }
  toggleDetailRangeControls(false);
  if (subEl) subEl.textContent = "5 年历史日线支持前端重采样为周线 / 月线，或切换 1分/5分/15分/60分 盘中分时 K 线";

  const histData = await loadSymbolHistory(item.id);
  if (seq !== state.detailLoadSeq || state.activeSymbol !== item.id) return;
  const foot = document.getElementById("foot-detail-kline");
  state.detailDataSource = histData?.data_source || item.data_source || "Yahoo Finance";
  state.detailVolUnit = histData?.volume_unit || item.volume_unit || null;
  if (foot) {
    const unitNote = state.detailVolUnit === "HKD" ? " · 成交量列为恒指日成交额(港元)" : "";
    foot.textContent = `数据来源：${state.detailDataSource} 5年历史日线 · 截至 ${item.as_of || "—"}${unitNote}`;
  }

  if (!histData || !histData.bars?.length) {
    chartBox.innerHTML = `<div class="chart-empty">本批次日线暂不可用。请联网刷新后重试。</div>`;
    return;
  }

  state.detailDailyBars = histData.bars;
  renderDetailPeriodReturns(histData.bars, item, rt);
  if (!state.detailChart) {
    state.detailChart = new InteractiveTimeSeriesChart(chartBox, {
      mode: "ohlcv",
      overlays: state.klinePrefs.overlays,
      showVol: state.klinePrefs.showVol,
      subOsc: state.klinePrefs.subOsc,
      indParams: state.klinePrefs.params,
      onDrawToolChanged: syncDrawToolButtons,
      onDrawingsChanged: syncDrawCount,
      onRangeChanged: (s, e) => {
        const sIn = document.getElementById("detail-date-start");
        const eIn = document.getElementById("detail-date-end");
        if (sIn && s.length === 10) sIn.value = s;
        if (eIn && e.length === 10) eIn.value = e;
      },
    });
  } else {
    state.detailChart.container = chartBox;
  }

  syncIndicatorButtons();
  state.detailChart.granularity = "1D";
  state.detailChart.setDrawTool("none");
  state.detailChart.setDrawingScope(getDrawingScope(item.id, "1D"));
  document.querySelectorAll("#detail-gran-group .range-btn").forEach((b) => b.classList.toggle("active", b.dataset.gran === "1D"));
  document.querySelectorAll("#detail-range-group .range-btn").forEach((b) => b.classList.toggle("active", b.dataset.range === "1Y"));

  // V16.0: Inject browser-local FIFO cost/trade markers + lazy V12 price ladder overlays
  let posOverlay = null;
  try {
    const localTxs = JSON.parse(localStorage.getItem("gfr_wealth_lots_v1") || "[]");
    posOverlay = extractSymbolPositionOverlay(item.id, localTxs, rt?.price ?? item.price);
  } catch (_) {}
  state.detailChart.contextOverlays = { positionOverlay: posOverlay, ladderLevels: null };
  state.detailChart.setData(histData.bars, { resetRange: true, defaultRange: "1Y", prevClose: null });
  const engBadge = document.getElementById("detail-engine-badge");
  if (engBadge) {
    engBadge.textContent = state.detailChart.hybridCanvasActive ? "60fps Canvas2D 混合内核" : "SVG 矢量内核";
  }
  import("./signalScanner.js")
    .then(({ evaluateInstrumentSetup }) => {
      if (seq !== state.detailLoadSeq || state.activeSymbol !== item.id || !state.detailChart) return;
      const ev = evaluateInstrumentSetup(item, state.detailDailyBars, { latest: state.latest });
      if (ev?.ladder) state.detailChart.setContextOverlays({ ladderLevels: ev.ladder });
    })
    .catch(() => {});

  // Render single-ETF net flow sub-chart if available
  if (Array.isArray(histData.etf_flows) && histData.etf_flows.length > 0 && flowCard) {
    flowCard.classList.remove("hidden");
    const recs = histData.etf_flows.map(([d, _sh, fl]) => ({ date: d, cn_etf_net_flow_yi: fl }));
    renderEtfFlowChart(document.getElementById("chart-detail-etf-flow"), recs, "3M");
  }
}

function initDetailControls() {
  document.getElementById("btn-detail-watch")?.addEventListener("click", () => {
    if (state.activeSymbol) toggleWatchlist(state.activeSymbol);
  });

  document.getElementById("btn-detail-share")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      const btn = document.getElementById("btn-detail-share");
      btn.textContent = "已复制链接";
      setTimeout(() => (btn.textContent = "复制分享链接"), 1500);
    } catch (_) {}
  });

  document.getElementById("btn-detail-alert")?.addEventListener("click", () => {
    if (!state.activeSymbol) return;
    const item = state.catalog.get(state.activeSymbol);
    const cur = item?.price ?? "";
    const valStr = window.prompt(`为 ${state.activeSymbol} 设置本地提醒价格（当前 ${cur}）：`, String(cur));
    const val = Number(valStr);
    if (valStr && Number.isFinite(val)) {
      const op = val >= Number(cur) ? ">=" : "<=";
      addAlert({ symbol: state.activeSymbol, op, value: val, triggered: false });
      window.alert(`已添加本地提醒：${state.activeSymbol} ${op} ${val}`);
    }
  });

  document.getElementById("detail-gran-group")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".range-btn");
    if (!btn || !state.activeSymbol) return;
    const gran = btn.dataset.gran;
    const item = state.catalog.get(state.activeSymbol);
    if (!item) return;

    e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
    state.detailGran = gran;

    if (gran.endsWith("m") || gran === "4H") {
      loadDetailIntraday(item, gran);
    } else {
      state.detailLoadSeq += 1;
      toggleDetailRangeControls(false);
      const subEl = document.getElementById("detail-chart-sub");
      const foot = document.getElementById("foot-detail-kline");
      if (subEl) subEl.textContent = "5 年历史日线支持前端重采样为周线 / 月线，或切换 1分/5分/15分/1时/4时 盘中分时 K 线";
      if (foot) {
        const unitNote = state.detailVolUnit === "HKD" ? " · 成交量列为恒指日成交额(港元)" : "";
        foot.textContent = `数据来源：${state.detailDataSource || item.data_source || "Yahoo Finance"} 5年历史日线 · 截至 ${item.as_of || "—"}${unitNote}`;
      }
      if (state.detailChart && state.detailDailyBars?.length) {
        state.detailChart.granularity = gran;
        state.detailChart.setDrawingScope(getDrawingScope(item.id, gran));
        state.detailChart.setData(state.detailDailyBars, { resetRange: true, defaultRange: "1Y", prevClose: null });
      }
    }
  });

  document.getElementById("btn-detail-intraday-refresh")?.addEventListener("click", () => {
    if (!state.activeSymbol || !(state.detailGran.endsWith("m") || state.detailGran === "4H")) return;
    const item = state.catalog.get(state.activeSymbol);
    if (item) loadDetailIntraday(item, state.detailGran);
  });

  // Pro Indicator Toolbar bindings (MA, EMA, VEGAS, BOLL, SAR, VWAP + VOL, MACD, RSI, KDJ)
  document.getElementById("detail-indicator-bar")?.addEventListener("click", (e) => {
    const ovBtn = e.target.closest("[data-overlay]");
    if (ovBtn) {
      const key = ovBtn.dataset.overlay;
      if (state.klinePrefs.overlays.includes(key)) {
        state.klinePrefs.overlays = state.klinePrefs.overlays.filter((x) => x !== key);
      } else {
        state.klinePrefs.overlays = [...state.klinePrefs.overlays, key];
      }
      saveKlinePrefs(state.klinePrefs);
      syncIndicatorButtons();
      if (state.detailChart) state.detailChart.toggleOverlay(key);
      return;
    }

    const volBtn = e.target.closest("[data-sub-vol]");
    if (volBtn) {
      state.klinePrefs.showVol = !state.klinePrefs.showVol;
      saveKlinePrefs(state.klinePrefs);
      syncIndicatorButtons();
      if (state.detailChart) state.detailChart.setShowVol(state.klinePrefs.showVol);
      return;
    }

    const oscBtn = e.target.closest("[data-osc]");
    if (oscBtn) {
      const name = oscBtn.dataset.osc;
      state.klinePrefs.subOsc = state.klinePrefs.subOsc === name ? "NONE" : name;
      saveKlinePrefs(state.klinePrefs);
      syncIndicatorButtons();
      if (state.detailChart) state.detailChart.setSubOsc(name);
    }
  });

  // Indicator parameter customization panel (B3)
  const syncParamInputs = () => {
    const p = state.klinePrefs.params || DEFAULT_IND_PARAMS;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal("inp-ind-ma", (p.ma || DEFAULT_IND_PARAMS.ma).join(","));
    setVal("inp-ind-ema", (p.ema || DEFAULT_IND_PARAMS.ema).join(","));
    setVal("inp-ind-boll", (p.boll || DEFAULT_IND_PARAMS.boll).join(","));
    setVal("inp-ind-super", (p.super || DEFAULT_IND_PARAMS.super).join(","));
    setVal("inp-ind-macd", (p.macd || DEFAULT_IND_PARAMS.macd).join(","));
    setVal("inp-ind-rsi", (p.rsi || DEFAULT_IND_PARAMS.rsi).join(","));
    setVal("inp-ind-atr", String(p.atr || DEFAULT_IND_PARAMS.atr));
  };
  const parseTuple = (str, fallback, minV = 1, maxV = 900) => {
    const nums = String(str || "").split(/[,，\s]+/).map(Number).filter((n) => Number.isFinite(n) && n >= minV && n <= maxV);
    if (nums.length !== fallback.length) return [...fallback];
    return nums;
  };
  document.getElementById("btn-toggle-ind-params")?.addEventListener("click", (e) => {
    const panel = document.getElementById("ind-params-panel");
    const open = panel?.classList.toggle("hidden") === false;
    e.currentTarget.classList.toggle("active", open);
    if (open) syncParamInputs();
  });
  document.getElementById("btn-ind-params-apply")?.addEventListener("click", () => {
    const next = {
      ma: parseTuple(document.getElementById("inp-ind-ma")?.value, DEFAULT_IND_PARAMS.ma),
      ema: parseTuple(document.getElementById("inp-ind-ema")?.value, DEFAULT_IND_PARAMS.ema),
      boll: parseTuple(document.getElementById("inp-ind-boll")?.value, DEFAULT_IND_PARAMS.boll, 0.5, 500),
      super: parseTuple(document.getElementById("inp-ind-super")?.value, DEFAULT_IND_PARAMS.super, 0.5, 500),
      macd: parseTuple(document.getElementById("inp-ind-macd")?.value, DEFAULT_IND_PARAMS.macd),
      rsi: parseTuple(document.getElementById("inp-ind-rsi")?.value, DEFAULT_IND_PARAMS.rsi),
      atr: Math.max(2, Math.min(200, Number(document.getElementById("inp-ind-atr")?.value) || DEFAULT_IND_PARAMS.atr)),
    };
    state.klinePrefs.params = next;
    saveKlinePrefs(state.klinePrefs);
    syncParamInputs();
    state.detailChart?.setIndParams(next);
  });
  document.getElementById("btn-ind-params-reset")?.addEventListener("click", () => {
    state.klinePrefs.params = { ...DEFAULT_IND_PARAMS };
    saveKlinePrefs(state.klinePrefs);
    syncParamInputs();
    state.detailChart?.setIndParams(state.klinePrefs.params);
  });

  // Debounced resize re-render so narrow portrait <-> landscape viewBox adapts seamlessly
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.detailChart && state.activeSymbol) state.detailChart.render();
    }, 180);
  });

  syncParamInputs();
  syncIndicatorButtons();

  document.getElementById("detail-range-group")?.addEventListener("click", async (e) => {
    const btn = e.target.closest(".range-btn");
    if (!btn || !state.detailChart) return;
    const range = btn.dataset.range;
    e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));

    if (["10Y", "15Y", "ALL"].includes(range) && state.activeSymbol && !state.detailLongLoaded) {
      const symId = state.activeSymbol;
      const seq = state.detailLoadSeq;
      const shard = await loadLongHistory(symId).catch(() => null);
      if (seq !== state.detailLoadSeq || state.activeSymbol !== symId) return;
      state.detailLongLoaded = true;
      if (shard) {
        const { decodeColumnarBars, summarizeDividends } = await import("./columnar.js");
        if (seq !== state.detailLoadSeq || state.activeSymbol !== symId) return;
        const longBars = decodeColumnarBars(shard);
        if (longBars.length > (state.detailDailyBars?.length || 0)) {
          state.detailDailyBars = longBars;
          state.detailChart.setData(longBars, { resetRange: true, defaultRange: range, prevClose: null });
          const foot = document.getElementById("foot-detail-kline");
          if (foot) {
            foot.textContent = `15年列式历史已加载（${longBars[0][0]} 至 ${longBars[longBars.length - 1][0]} · 共 ${longBars.length} 个交易日 · ${shard.source || "Columnar Lake"}）`;
          }
        } else {
          state.detailChart.applyRangePreset(range);
        }
        const divBox = document.getElementById("detail-dividends-strip");
        const item = state.catalog.get(symId);
        const divSum = summarizeDividends(shard.divs, item?.price, item?.as_of);
        if (divBox && divSum.count > 0) {
          divBox.classList.remove("hidden");
          divBox.innerHTML = `<span class="v13-div-lbl">官方历年分红/派息 (${divSum.count} 次${divSum.ttmYieldPct != null ? ` · 近12个月派息 ${divSum.ttmSum} / TTM股息率 ${divSum.ttmYieldPct}%` : ""})：</span>` +
            divSum.recent.map(([d, a]) => `<span class="v13-div-pill">${escHtml(d)} <strong>${a}</strong></span>`).join("");
        }
        return;
      }
    }
    state.detailChart.applyRangePreset(range);
  });

  const applyDetailDates = () => {
    state.detailChart?.applyDateRange(
      document.getElementById("detail-date-start")?.value,
      document.getElementById("detail-date-end")?.value
    );
  };
  document.getElementById("detail-date-start")?.addEventListener("change", applyDetailDates);
  document.getElementById("detail-date-end")?.addEventListener("change", applyDetailDates);

  document.getElementById("btn-detail-log")?.addEventListener("click", (e) => {
    if (!state.detailChart) return;
    const next = !state.detailChart.logScale;
    state.detailChart.toggleLogScale(next);
    e.currentTarget.classList.toggle("active", next);
  });

  // Phase 4 B6: K-line drawing tools
  document.getElementById("detail-draw-bar")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tool]");
    if (!btn || !state.detailChart) return;
    state.detailChart.setDrawTool(btn.dataset.tool);
  });
  document.getElementById("btn-draw-undo")?.addEventListener("click", () => state.detailChart?.undoDrawing());
  document.getElementById("btn-draw-clear")?.addEventListener("click", () => state.detailChart?.clearDrawings());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.activeSymbol && state.detailChart?.drawTool && state.detailChart.drawTool !== "none") {
      state.detailChart.setDrawTool("none");
    }
  });

  // Phase 4 H4: Detail K-line PNG & CSV export
  document.getElementById("btn-detail-png")?.addEventListener("click", () => {
    if (!state.activeSymbol) return;
    const item = state.catalog.get(state.activeSymbol);
    exportContainerSvgToPng(document.getElementById("chart-detail-kline"), `${state.activeSymbol}-${state.detailGran}.png`, {
      title: `${item?.name || state.activeSymbol} (${state.activeSymbol} · ${state.detailGran})`,
    });
  });
  document.getElementById("btn-detail-csv")?.addEventListener("click", () => {
    const rows = state.detailChart?.displayRows;
    if (!state.activeSymbol || !rows?.length) return;
    exportCsv(
      `${state.activeSymbol}-${state.detailGran}.csv`,
      ["时间", "开盘", "最高", "最低", "收盘", "成交量"],
      rows.map((b) => [b[0], b[1], b[2], b[3], b[4], b[5] ?? ""])
    );
  });
}

// ==================== WATCHLIST, ALERTS & CTRL+K ====================
let desk;
function syncWatch(ids) {
  state.watchlist = ids;
  saveList(KEYS.watchlist, ids);
  refreshSidePanel();
  redrawTables();
  const item = state.catalog.get(state.activeSymbol);
  if (item) renderDetailHeader(item, lookupRtQuote(item, state.rtQuotes), ids.includes(item.id));
}

function toggleWatchlist(symId) {
  desk?.toggle(symId);
}

function addAlert(rule) {
  state.alerts.push(rule);
  saveList(KEYS.alerts, state.alerts);
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
  refreshSidePanel();
}

function deleteAlert(idx) {
  state.alerts.splice(idx, 1);
  saveList(KEYS.alerts, state.alerts);
  refreshSidePanel();
}

function evaluateAlerts() {
  let changed = false;
  for (const al of state.alerts) {
    if (al.triggered) continue;
    const item = state.catalog.get(al.symbol);
    if (!item) continue;
    const rt = lookupRtQuote(item, state.rtQuotes);
    const px = rt?.price ?? item.price;
    if (!isValidNum(px)) continue;
    const hit = (al.op === ">=" && Number(px) >= al.value) || (al.op === "<=" && Number(px) <= al.value);
    if (hit) {
      al.triggered = true;
      changed = true;
      const msg = `${al.symbol} 当前数值 ${px} 已触发预设条件 (${al.op} ${al.value})`;
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("全球资金雷达 · 本地提醒", { body: msg });
      }
    }
  }
  if (changed) {
    saveList(KEYS.alerts, state.alerts);
    if (state.sideTab === "alerts") refreshSidePanel();
  }
}

function initCommandPalette() {
  const modal = document.getElementById("cmd-modal");
  const input = document.getElementById("cmd-input");
  const results = document.getElementById("cmd-results");
  let selIdx = 0;
  let currentMatches = [];

  const renderMatches = (q) => {
    const needle = (q || "").trim().toLowerCase();
    const all = Array.from(state.catalog.values());
    currentMatches = all
      .filter((x) => !needle || `${x.id} ${x.name} ${x.index_tracked || ""} ${x.tracked_index || ""} ${x.region || ""}`.toLowerCase().includes(needle))
      .slice(0, 12);
    const adhoc = needle ? parseAdhocSymbol(q) : null;
    const exactInCatalog = adhoc && state.catalog.has(adhoc.id);
    if (adhoc && !exactInCatalog) {
      currentMatches.push({
        id: adhoc.symbol,
        name: `即时探索：${adhoc.symbol}`,
        region: `${adhoc.region} · 实时行情与官方公告`,
        _explore: true,
      });
    }
    selIdx = 0;
    results.innerHTML = currentMatches.length
      ? currentMatches
          .map(
            (m, i) => `
            <div class="cmd-item ${i === 0 ? "selected" : ""} ${m._explore ? "cmd-item-explore" : ""}" data-cid="${escHtml(m.id)}" data-explore="${m._explore ? "1" : ""}">
              <div><strong>${escHtml(m.name)}</strong> <span class="cell-code">${escHtml(m.id)}</span></div>
              <span class="muted">${escHtml(m.region || m.category || "")}</span>
            </div>`
          )
          .join("")
      : `<div class="muted" style="padding:16px;text-align:center">未找到匹配标的，可直接输入 A股/港股/美股代码（如 NVDA / 00700 / 600519）即时探索</div>`;

    results.querySelectorAll(".cmd-item").forEach((row) => {
      row.addEventListener("click", () => {
        close();
        const prefix = row.dataset.explore === "1" ? "#/explore/" : "#/symbol/";
        window.location.hash = `${prefix}${encodeURIComponent(row.dataset.cid)}`;
      });
    });
  };

  const open = () => {
    modal.classList.remove("hidden");
    input.value = "";
    renderMatches("");
    input.focus();
  };
  const close = () => modal.classList.add("hidden");

  document.getElementById("btn-open-cmd")?.addEventListener("click", open);
  modal?.addEventListener("click", (e) => { if (e.target === modal) close(); });
  input?.addEventListener("input", () => renderMatches(input.value));
  input?.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowDown" && currentMatches.length) {
      e.preventDefault();
      selIdx = (selIdx + 1) % currentMatches.length;
      results.querySelectorAll(".cmd-item").forEach((n, i) => n.classList.toggle("selected", i === selIdx));
    } else if (e.key === "ArrowUp" && currentMatches.length) {
      e.preventDefault();
      selIdx = (selIdx - 1 + currentMatches.length) % currentMatches.length;
      results.querySelectorAll(".cmd-item").forEach((n, i) => n.classList.toggle("selected", i === selIdx));
    } else if (e.key === "Enter" && currentMatches[selIdx]) {
      e.preventDefault();
      const target = currentMatches[selIdx];
      close();
      window.location.hash = `${target._explore ? "#/explore/" : "#/symbol/"}${encodeURIComponent(target.id)}`;
    }
  });

  document.addEventListener("keydown", (e) => {
    if (document.getElementById("v5-manager")?.open) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (modal.classList.contains("hidden")) open();
      else close();
    }
  });
}

// ==================== CONTROLS & REALTIME POLLER ====================
function initControls() {
  // Overview interactive chart controls
  document.getElementById("ov-norm-ranges")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".range-btn");
    if (!btn || !state.overviewChart) return;
    e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
    state.overviewChart.applyRangePreset(btn.dataset.range);
  });

  const applyOvDates = () => {
    state.overviewChart?.applyDateRange(
      document.getElementById("ov-date-start")?.value,
      document.getElementById("ov-date-end")?.value
    );
  };
  document.getElementById("ov-date-start")?.addEventListener("change", applyOvDates);
  document.getElementById("ov-date-end")?.addEventListener("change", applyOvDates);

  document.getElementById("btn-ov-log")?.addEventListener("click", (e) => {
    if (!state.overviewChart) return;
    const next = !state.overviewChart.logScale;
    state.overviewChart.toggleLogScale(next);
    e.currentTarget.classList.toggle("active", next);
  });
  document.getElementById("btn-ov-gap")?.addEventListener("click", (e) => {
    if (!state.overviewChart) return;
    state.overviewChart.cycleGapMode(e.currentTarget);
  });
  document.getElementById("btn-ov-png")?.addEventListener("click", () => {
    exportContainerSvgToPng(document.getElementById("chart-overview-norm"), `overview-compare-${new Date().toISOString().slice(0, 10)}.png`, {
      title: "跨市场核心资产归一化对比（视口首日=100）",
    });
  });
  document.getElementById("btn-ov-csv")?.addEventListener("click", () => {
    const recs = state.history?.records;
    if (!recs?.length) return;
    const cols = ["date", "etf_spy_close", "etf_qqq_close", "etf_510300_close", "etf_512890_close", "idx_hsi_close", "etf_gld_close", "etf_tlt_close", "cn_10y_yield", "us_10y_yield", "cn_etf_net_flow_yi"];
    exportCsv(`cross-market-history-${new Date().toISOString().slice(0, 10)}.csv`, cols, recs.map((r) => cols.map((c) => r[c] ?? "")));
  });
  document.getElementById("btn-etf-csv")?.addEventListener("click", () => {
    const list = state.latest?.cn_etfs;
    if (!list?.length) return;
    exportCsv(
      `cn-etf-flows-${list[0]?.flow_as_of || new Date().toISOString().slice(0, 10)}.csv`,
      ["代码", "名称", "交易所", "分类", "跟踪指数", "最新价", "涨跌幅(%)", "成交额(亿)", "20日量比", "总份额(亿份)", "份额日期", "申赎日期", "连续有效交易日", "单日净申赎(亿)", "5日累计(亿)", "10日累计(亿)", "20日累计(亿)", "60日累计(亿)", "连流天数", "三因子分", "状态"],
      list.map((e) => {
        const rt = lookupRtQuote(e, state.rtQuotes);
        return [e.code, e.name, e.exchange, e.category, e.index_tracked, rt?.price ?? e.price ?? "", rt?.changePct ?? e.change_pct ?? "", e.turnover_yi ?? "", e.volume_ratio ?? "", e.shares_yi ?? "", e.shares_as_of ?? "", e.flow_as_of ?? "", e.valid_sessions ?? "", e.net_flow_yi ?? "", e.flow_5d_yi ?? "", e.flow_10d_yi ?? "", e.flow_20d_yi ?? "", e.flow_60d_yi ?? "", e.flow_streak ?? "", e.three_factor_score ?? "", e.signal ?? ""];
      })
    );
  });
  document.getElementById("btn-global-csv")?.addEventListener("click", () => {
    const list = state.latest?.global_markets;
    if (!list?.length) return;
    exportCsv(
      `global-markets-${state.latest?.meta?.trade_date || new Date().toISOString().slice(0, 10)}.csv`,
      ["代码", "名称", "区域", "跟踪基准", "最新价", "日涨跌(%)", "距52周高点(%)", "52周分位(%)", "20日量比", "区间状态", "交易日"],
      list.map((g) => {
        const rt = lookupRtQuote(g, state.rtQuotes);
        return [g.id, g.name, g.region, g.tracked_index, rt?.price ?? g.price ?? "", rt?.changePct ?? g.change_pct ?? "", g.drawdown_52w_pct ?? "", g.percentile_52w ?? "", g.volume_ratio ?? "", g.state_label ?? "", g.as_of ?? ""];
      })
    );
  });

  // Side panel tabs
  document.getElementById("side-tabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".side-tab");
    if (!btn) return;
    state.sideTab = btn.dataset.side;
    e.currentTarget.querySelectorAll(".side-tab").forEach((b) => b.classList.toggle("active", b === btn));
    refreshSidePanel();
  });

  // v4: 5-Factor Temperature Gauge switcher & share button
  document.getElementById("temp-market-switch")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".range-btn");
    if (!btn) return;
    state.tempMarket = btn.dataset.market;
    e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
    redrawTemperature();
  });

  document.getElementById("temp-drawer")?.addEventListener("toggle", (e) => {
    if (e.currentTarget.open) redrawTemperature();
  });

  document.getElementById("btn-share-temp")?.addEventListener("click", async (e) => {
    const url = `${window.location.origin}${window.location.pathname}#/tab/overview?temp=${state.tempMarket}`;
    try {
      await navigator.clipboard.writeText(url);
      const btn = e.currentTarget;
      btn.textContent = "已复制";
      setTimeout(() => (btn.textContent = "分享链接"), 1500);
    } catch (_) {}
  });

  // v4: ETF multi-window selector & List/Card view switcher
  document.getElementById("etf-window-switch")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".range-btn");
    if (!btn) return;
    state.etf.winKey = btn.dataset.win;
    state.etf.winLabel = btn.dataset.label;
    e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
    redrawTables();
  });

  document.getElementById("etf-view-switch")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".range-btn");
    if (!btn) return;
    state.etf.view = btn.dataset.view;
    e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
    redrawTables();
  });

  // v4: Equity vs Bond mode switch & share button
  document.getElementById("eqbond-mode-switch")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".range-btn");
    if (!btn) return;
    state.eqBond.mode = btn.dataset.mode;
    e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
    redrawEquityBond();
  });

  document.getElementById("btn-share-eqbond")?.addEventListener("click", async (e) => {
    const url = `${window.location.origin}${window.location.pathname}#/tab/bonds?pair=${encodeURIComponent(state.eqBond.pairId)}`;
    try {
      await navigator.clipboard.writeText(url);
      const btn = e.currentTarget;
      btn.textContent = "已复制";
      setTimeout(() => (btn.textContent = "分享链接"), 1500);
    } catch (_) {}
  });

  // Other range groups (etf-flow, bond-history, eq-bond)
  document.querySelectorAll(".range-group[data-chart]").forEach((grp) => {
    grp.addEventListener("click", (e) => {
      const btn = e.target.closest(".range-btn");
      if (!btn) return;
      state.ranges[grp.dataset.chart] = btn.dataset.range;
      grp.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
      redrawChartsOnly();
    });
  });

  document.getElementById("btn-bond-spread")?.addEventListener("click", (e) => {
    state.bondSpreadMode = !state.bondSpreadMode;
    e.currentTarget.textContent = state.bondSpreadMode ? "切回同轴收益率" : "切换利差视图";
    redrawChartsOnly();
  });

  // Filters, search & table sort
  document.getElementById("etf-search")?.addEventListener("input", (e) => { state.etf.query = e.target.value; redrawTables(); });
  document.getElementById("etf-filters")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.etf.filter = btn.dataset.filter;
    e.currentTarget.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
    redrawTables();
  });
  bindTableSort("etf-table", state.etf.sort, redrawTables);

  document.getElementById("global-search")?.addEventListener("input", (e) => { state.global.query = e.target.value; redrawTables(); });
  document.getElementById("global-filters")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.global.filter = btn.dataset.filter;
    e.currentTarget.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
    redrawTables();
  });
  bindTableSort("global-table", state.global.sort, redrawTables);

  document.getElementById("btn-refresh")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "同步中...";
    try {
      await refreshSnapshot();
      await state.poller?.triggerNow(true);
      btn.textContent = state.poller?.quoteState === "live" ? "已同步" : "已检查";
      setTimeout(() => { btn.textContent = "刷新"; }, 1200);
    } finally {
      btn.disabled = false;
    }
  });
  document.getElementById("btn-alert-retry")?.addEventListener("click", refreshSnapshot);

  // v4.1+: Poll cadence selector (5s / 10s / 30s / 1m / 5m / manual)
  const pollSel = document.getElementById("poll-interval-select");
  if (pollSel) {
    const saved = pref(KEYS.pollMs);
    if (saved !== null && VALID_POLL_OPTIONS.includes(saved)) {
      pollSel.value = saved;
    }
    pollSel.addEventListener("change", () => {
      const ms = Number(pollSel.value);
      try { localStorage.setItem(KEYS.pollMs, String(ms)); } catch (_) {}
      state.poller?.setIntervalMs(ms);
    });
  }
}

function bindTableSort(tableId, sortObj, cb) {
  document.getElementById(tableId)?.querySelectorAll("th.sortable").forEach((th) => {
    th.addEventListener("click", () => {
      const k = th.dataset.sort;
      if (sortObj.key === k) sortObj.dir = sortObj.dir === "desc" ? "asc" : "desc";
      else { sortObj.key = k; sortObj.dir = "desc"; }
      cb();
    });
  });
}

function initDisclaimerModal() {
  const modal = document.getElementById("disclaimer-modal");
  const open = () => modal?.classList.remove("hidden");
  const close = () => {
    modal?.classList.add("hidden");
    try { localStorage.setItem(KEYS.disclaimer, "1"); } catch (_) {}
  };
  if (!pref(KEYS.disclaimer)) open();
  document.getElementById("btn-accept-disclaimer")?.addEventListener("click", close);
  document.getElementById("btn-show-disclaimer")?.addEventListener("click", open);
}

function fmtCountdown(sec) {
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return s > 0 ? `${m}分${s}秒` : `${m}分钟`;
  }
  return `${sec}s`;
}

function initRealtimePoller() {
  const pill = document.getElementById("rt-status-pill");
  const savedPoll = pref(KEYS.pollMs);
  const initialIntervalMs = savedPoll !== null && VALID_POLL_OPTIONS.includes(savedPoll) ? Number(savedPoll) : 10000;

  state.poller = new RealtimePoller({
    intervalMs: initialIntervalMs,
    getTargets: () => Array.from(state.catalog.values()).map((x) => x.qt).filter(Boolean),
    isTradingNow: () => getTradingStatus(new Date()).any,
    getTradingStatus: () => getTradingStatus(new Date()),
    onQuotes: (quotes) => {
      // Snapshot previous prices for 350ms tick flash
      state.prevPrices.clear();
      for (const [id, item] of state.catalog.entries()) {
        const cur = lookupRtQuote(item, state.rtQuotes)?.price ?? item.price;
        if (isValidNum(cur)) state.prevPrices.set(id, cur);
      }
      state.rtQuotes = quotes;
      state.lastLiveSyncIso = new Date().toISOString();
      updateMetaLine();
      renderTickerStrip(state.catalog, state.latest, state.rtQuotes);
      desk?.quotes();
      refreshSidePanel();
      redrawTables();
      if (state.activeSymbol) {
        const item = state.catalog.get(state.activeSymbol);
        if (item) {
          const rt = lookupRtQuote(item, state.rtQuotes);
          renderDetailHeader(item, rt, state.watchlist.includes(item.id));
          if (state.detailDailyBars) renderDetailPeriodReturns(state.detailDailyBars, item, rt);
          if ((state.detailGran.endsWith("m") || state.detailGran === "4H") && Date.now() - state.lastIntradaySyncAt >= 18000 && getMarketSessions(new Date()).some((s) => s.isTrading)) {
            loadDetailIntraday(item, state.detailGran);
          }
        }
      }
      evaluateAlerts();
      if (state.activeTab === "calc") {
    state.portfolioCtrl?.refresh();
    state.wealthOsCtrl?.redrawTheme();
    state.cashflowCtrl?.refresh();
    state.warRoomCtrl?.refresh();
  }
  if (state.activeTab === "sentinel") state.sentinelCtrl?.redrawTheme();
  if (state.activeTab === "radar") state.radarCtrl?.refresh();
    },
    onStatus: (st) => {
      if (!pill) return;
      if (st.mode === "fallback" && state.lastLiveSyncIso) {
        state.rtQuotes = {};
        state.lastLiveSyncIso = null;
        state.prevPrices.clear();
        updateMetaLine();
        redrawVisuals();
        refreshSidePanel();
        const item = state.catalog.get(state.activeSymbol);
        if (item) {
          renderDetailHeader(item, null, state.watchlist.includes(item.id));
          if (state.detailDailyBars) renderDetailPeriodReturns(state.detailDailyBars, item, null);
        }
      }
      const qtHint = st.quoteTime ? ` · 行情时间 ${st.quoteTime}` : "";
      if (st.mode === "countdown") {
        const tag = st.crossOnly ? "跨资产实时" : "准实时";
        pill.textContent = st.lastTs ? `${tag} ${st.lastTs} · ${fmtCountdown(st.sec)}` : `${tag} · ${fmtCountdown(st.sec)}后`;
        pill.title = st.crossOnly
          ? `股市休市，黄金/外汇/原油/美债 10Y 24小时连续交易轮询中（已同步 ${st.count || 0} 项${qtHint}）`
          : `开盘自动轮询中（已同步 ${st.count || 0} 只标的${qtHint}）`;
        pill.className = "rt-pill live";
      } else if (st.mode === "live") {
        const tag = st.crossOnly ? "跨资产实时" : "准实时";
        pill.textContent = `${tag} ${st.ts}`;
        pill.title = `刚刚同步 ${st.count || 0} 只盘中行情${qtHint}`;
        pill.className = "rt-pill live";
      } else if (st.mode === "checked_closed") {
        pill.textContent = `休市已核对 ${st.ts}`;
        pill.title = `当前全球休市，已核对最新收盘报价（${st.count || 0} 只${qtHint}）；开盘后将自动恢复每 ${fmtCountdown(st.intervalSec || 10)} 轮询`;
        pill.className = "rt-pill";
      } else if (st.mode === "closed") {
        pill.textContent = "休市 · 自动监听开盘";
        pill.title = `三大市场当前休市，已停止网络轮询节省流量；页面每30秒本地检测时钟，开盘瞬间自动启动每 ${fmtCountdown(st.intervalSec || 10)} 准实时同步`;
        pill.className = "rt-pill";
      } else if (st.mode === "manual") {
        pill.textContent = st.lastTs ? `手动模式 · ${st.lastTs}` : "手动模式";
        pill.title = `已设为手动刷新模式，点击右侧“刷新”随时拉取最新行情${qtHint}`;
        pill.className = "rt-pill";
      } else {
        pill.textContent = st.text || "快照模式";
        pill.title = st.text || "盘中准实时轮询状态";
        pill.className = ["fallback", "partial"].includes(st.mode) ? "rt-pill delayed" : "rt-pill";
      }
    },
  });
  state.poller.start();
}

function updateMetaLine() {
  const meta = state.latest?.meta || {};
  const md = meta.market_dates || {};
  const usClose = state.latest?.global_markets?.find(x => x.id === "SPY")?.as_of || md.US;
  const dateLine = [md.CN && `A股 ${md.CN}`, md.HK && `港股 ${md.HK}`, usClose && `美股代表 SPY ${usClose}`].filter(Boolean).join(" · ");
  const metaLine = document.getElementById("meta-line");
  if (!metaLine) return;

  if (state.lastLiveSyncIso) {
    metaLine.textContent = `${dateLine || `快照日 ${meta.trade_date || "—"}`} · 行情核对于 ${fmtRelTime(state.lastLiveSyncIso)}（数据快照 ${fmtRelTime(meta.generated_at)}）`;
    metaLine.title = `盘中/核对行情同步：${fmtAbsTime(state.lastLiveSyncIso)} ｜ 份额及国债快照：${fmtAbsTime(meta.generated_at)}`;
  } else {
    metaLine.textContent = `${dateLine || `快照日 ${meta.trade_date || "—"}`} · 数据快照同步于 ${fmtRelTime(meta.generated_at)}`;
    metaLine.title = `份额及国债快照同步时间：${fmtAbsTime(meta.generated_at)}（盘中行情按右侧频率实时轮询）`;
  }
}

// ==================== RENDER ORCHESTRATION ====================
function renderHeaderStatus(errorMsg = null) {
  const meta = state.latest?.meta || {};
  const sources = meta.sources || {};
  updateMetaLine();

  const ageHours = (Date.now() - Date.parse(meta.generated_at)) / 3600000;
  const overdue = ageHours > 96;
  const cache = cacheNotice(state.latest);
  const backupOnly = Object.values(sources).some(s => s.status === "fallback") &&
    Object.values(sources).every(s => ["ok", "fallback"].includes(s.status) && !s.missing_fields?.length);
  const disclosure = disclosureNotice(state.latest);
  const pending = disclosure.summary;
  const pill = document.getElementById("global-status-pill");
  if (pill) {
    if (!state.latest) { pill.textContent = "加载失败"; pill.className = "status-pill status-missing"; }
    else if (state.isOfflineBundle) { pill.textContent = "离线快照"; pill.className = "status-pill status-degraded"; }
    else if (overdue) { pill.textContent = "快照延迟"; pill.className = "status-pill status-degraded"; }
    else if (pending) { pill.textContent = "份额待披露"; pill.className = "status-pill status-degraded"; }
    else if (cache.summary) { pill.textContent = "同日缓存"; pill.className = "status-pill status-degraded"; }
    else if (backupOnly) { pill.textContent = "使用备用源"; pill.className = "status-pill status-degraded"; }
    else if (meta.global_status === "ok") { pill.textContent = "全部正常"; pill.className = "status-pill status-ok"; }
    else if (meta.global_status === "degraded") { pill.textContent = Object.values(meta.sources || {}).some(s => s.status === "partial") ? "部分缺失" : "部分受限"; pill.className = "status-pill status-degraded"; }
    else { pill.textContent = "数据暂缺"; pill.className = "status-pill status-missing"; }
  }

  const bar = document.getElementById("alert-bar");
  const msg = document.getElementById("alert-msg");
  const dot = document.getElementById("alert-dot");
  if (bar && msg && dot) {
    if (!state.latest) {
      bar.className = "alert-bar error"; dot.className = "status-dot dot-err";
      msg.textContent = `数据加载失败（${errorMsg}），请点击重试。`;
    } else if (state.isOfflineBundle) {
      bar.className = "alert-bar"; dot.className = "status-dot dot-warn";
      msg.textContent = `当前使用离线快照（截至 ${fmtAbsTime(meta.generated_at)}），${errorMsg || "联网更新未完成"}，保留已通过校验的快照。`;
    } else if (overdue) {
      bar.className = "alert-bar"; dot.className = "status-dot dot-warn";
      msg.textContent = `快照已超过 96 小时未更新，最后生成于 ${fmtAbsTime(meta.generated_at)}。请核对采集任务。`;
    } else if (pending) {
      bar.className = "alert-bar";
      dot.className = "status-dot dot-warn";
      msg.textContent = pending;
    } else if (meta.global_status !== "ok") {
      bar.className = meta.global_status === "missing" ? "alert-bar error" : "alert-bar";
      dot.className = `status-dot ${meta.global_status === "missing" ? "dot-err" : "dot-warn"}`;
      msg.textContent = cache.summary || meta.status_summary || "部分字段处于降级状态。";
    } else {
      bar.className = "alert-bar hidden";
    }
  }

  const setDot = (id, key) => {
    const el = document.getElementById(id);
    const s = sources[key];
    if (el && s) {
      el.className = `src-dot ${sourceDotClass(s.status)}`;
      const status = key === "cn_etf" && disclosure.pending ? "份额待披露" :
        key === "global" && cache.detail ? cache.detail : sourceStatus(s.status);
      el.title = `${s.name} · 状态：${status} · 日期：${s.as_of || "—"}`;
    }
  };
  setDot("dot-overview-global", "global");
  setDot("dot-mini-etf", "cn_etf");
  setDot("dot-mini-bond", "bonds");
  setDot("dot-mini-dd", "global");
  setDot("dot-etf-chart", "cn_etf");
  setDot("dot-etf-table", "cn_etf");
  setDot("dot-bond-curve", "bonds");
  setDot("dot-global-table", "global");
  setDot("dot-macro-panel", "macro");

  const setFoot = (id, key) => { const el = document.getElementById(id); if (el) el.innerHTML = formatChartFooter(sources[key]); };
  setFoot("foot-overview-norm", "global");
  setFoot("foot-etf-flow", "cn_etf");
  setFoot("foot-etf-table", "cn_etf");
  setFoot("foot-bond-curve", "bonds");
  setFoot("foot-bond-history", "bonds");
  setFoot("foot-global-table", "global");
}

function getOverviewSeriesConfig() {
  return [
    { key: "etf_spy_close", label: `${getShortName("SPY")} (SPY)`, color: getCssVar("--s-2") || "#5D9CEC" },
    { key: "etf_qqq_close", label: `${getShortName("QQQ")} (QQQ)`, color: getCssVar("--s-3") || "#E05A6A" },
    { key: "etf_510300_close", label: `${getShortName("510300")} (510300)`, color: getCssVar("--s-4") || "#24B38A" },
    { key: "idx_hsi_close", label: `${getShortName("HSI")} (HSI)`, color: getCssVar("--s-5") || "#A78BFA" },
    { key: "etf_gld_close", label: `${getShortName("GLD")} (GLD)`, color: getCssVar("--s-1") || "#CFAF70" },
  ];
}

function mergeAnalyticsIntoLatest(analytics) {
  if (!state.latest || !analytics) return;
  const tHist = analytics.temperature_histories || {};
  for (const [k, hist] of Object.entries(tHist)) {
    if (state.latest.temperatures?.[k]) {
      state.latest.temperatures[k].history = hist;
    }
  }
  const rSeries = analytics.equity_bond_series || {};
  for (const r of state.latest.equity_bond_ratios || []) {
    if (r?.id && rSeries[r.id]) {
      r.series_1y = rSeries[r.id];
    }
  }
}

async function ensureAnalyticsLoaded() {
  if (!state.latest) return false;
  if (state.analyticsLoaded) return true;
  const temps = Object.values(state.latest.temperatures || {});
  const ratios = state.latest.equity_bond_ratios || [];
  const hasInline =
    (temps.length === 0 || temps.every((t) => Array.isArray(t?.history))) &&
    (ratios.length === 0 || ratios.every((r) => Array.isArray(r?.series_1y)));
  if (hasInline) {
    state.analyticsLoaded = true;
    return true;
  }
  const data = await loadAnalyticsData();
  if (data) {
    mergeAnalyticsIntoLatest(data);
    state.analyticsLoaded = true;
    return true;
  }
  return false;
}

function redrawTemperature() {
  if (!state.latest) return;
  const activeTemp = renderTemperatureGauge(state.latest, state.tempMarket);
  if (!activeTemp) return;
  const chartEl = document.getElementById("chart-temp-history");
  const drawerOpen = Boolean(document.getElementById("temp-drawer")?.open);
  if (Array.isArray(activeTemp.history)) {
    renderTemperatureHistoryChart(chartEl, activeTemp);
  } else if (drawerOpen) {
    if (!state.analyticsLoaded) {
      if (chartEl) chartEl.innerHTML = `<div class="chart-empty">正在按需加载 1 年温度历史曲线...</div>`;
      ensureAnalyticsLoaded().then((ok) => {
        if (ok) redrawTemperature();
        else if (chartEl) renderTemperatureHistoryChart(chartEl, activeTemp);
      });
    } else {
      renderTemperatureHistoryChart(chartEl, activeTemp);
    }
  }
}

function redrawEquityBond() {
  if (!state.latest) return;
  const activeRatio = renderEquityBondCards(state.latest, state.eqBond.pairId, (pid) => {
    state.eqBond.pairId = pid;
    redrawEquityBond();
  });
  if (!activeRatio) return;
  const chartEl = document.getElementById("chart-eqbond");
  if (Array.isArray(activeRatio.series_1y)) {
    renderEquityBondChart(chartEl, activeRatio, state.ranges["eq-bond"] || "1Y", state.eqBond.mode);
  } else if (state.activeTab === "bonds") {
    if (!state.analyticsLoaded) {
      if (chartEl) chartEl.innerHTML = `<div class="chart-empty">正在按需加载股债强弱历史曲线...</div>`;
      ensureAnalyticsLoaded().then((ok) => {
        if (ok) redrawEquityBond();
        else if (chartEl) renderEquityBondChart(chartEl, activeRatio, state.ranges["eq-bond"] || "1Y", state.eqBond.mode);
      });
    } else {
      renderEquityBondChart(chartEl, activeRatio, state.ranges["eq-bond"] || "1Y", state.eqBond.mode);
    }
  }
}

function redrawChartsOnly() {
  if (!state.latest || !state.history) return;
  if (state.activeSymbol) {
    if (state.detailChart) state.detailChart.render();
    return;
  }
  if (state.activeExplorer) return;

  const recs = state.history.records || [];
  const tab = state.activeTab;

  if (tab === "overview") {
    const ovEl = document.getElementById("chart-overview-norm");
    if (ovEl && !state.overviewChart) {
      state.overviewChart = new InteractiveTimeSeriesChart(ovEl, {
        mode: "normalized",
        seriesConfig: getOverviewSeriesConfig(),
        onRangeChanged: (s, e) => {
          const sIn = document.getElementById("ov-date-start");
          const eIn = document.getElementById("ov-date-end");
          if (sIn) sIn.value = s;
          if (eIn) eIn.value = e;
        },
      });
      state.overviewChart.setData(recs, { resetRange: true, defaultRange: "3M", seriesConfig: getOverviewSeriesConfig() });
      state.overviewDataDirty = false;
    } else if (state.overviewChart) {
      if (state.overviewDataDirty) {
        state.overviewChart.setData(recs, { resetRange: false, seriesConfig: getOverviewSeriesConfig() });
        state.overviewDataDirty = false;
      } else {
        state.overviewChart.seriesConfig = getOverviewSeriesConfig();
        state.overviewChart.render();
      }
    }
    redrawTemperature();
    renderYieldCurveChart(document.getElementById("chart-mini-curve"), state.latest.bonds);
  } else if (tab === "etf") {
    const cnSessions = recs.filter((r) => isValidNum(r.etf_510300_close) || isValidNum(r.etf_512890_close) || isValidNum(r.cn_etf_net_flow_yi));
    renderEtfFlowChart(document.getElementById("chart-etf-flow"), cnSessions, state.ranges["etf-flow"]);
  } else if (tab === "bonds") {
    redrawEquityBond();
    renderYieldCurveChart(document.getElementById("chart-bond-curve"), state.latest.bonds);
    renderYieldHistoryChart(document.getElementById("chart-bond-history"), recs, state.ranges["bond-history"], state.bondSpreadMode);
  }
}

function refreshSidePanel() {
  renderSidePanel({
    activeTab: state.sideTab,
    catalogMap: state.catalog,
    latest: state.latest,
    rtQuotes: state.rtQuotes,
    watchlist: state.watchlist,
    alerts: state.alerts,
    onToggleWatch: toggleWatchlist,
    onDeleteAlert: deleteAlert,
    onAddAlert: addAlert,
  });
}

function redrawTables() {
  if (!state.latest || state.activeSymbol || state.activeExplorer) return;
  if (state.activeTab === "etf") {
    renderEtfTable(state.latest, { ...state.etf, rtQuotes: state.rtQuotes, prevPrices: state.prevPrices, watchlist: state.watchlist, onToggleWatch: toggleWatchlist });
  } else if (state.activeTab === "global") {
    renderGlobalTable(state.latest, { ...state.global, rtQuotes: state.rtQuotes, prevPrices: state.prevPrices, watchlist: state.watchlist, onToggleWatch: toggleWatchlist });
  }
}

function redrawVisuals() {
  if (!state.latest) return;
  desk?.quotes();
  renderTickerStrip(state.catalog, state.latest, state.rtQuotes);
  redrawTables();
  redrawChartsOnly();
  state.researchCtrl?.redrawTheme();
  state.quadChartCtrl?.redrawTheme();
  state.quantLabCtrl?.redrawTheme();
  state.strategyLabCtrl?.redrawTheme();
  state.macroCtrl?.redrawTheme();
  state.regimeCotCtrl?.redrawTheme();
  state.institutionsCtrl?.redrawTheme();
  state.wealthOsCtrl?.redrawTheme();
  state.cashflowCtrl?.redrawTheme();
  state.warRoomCtrl?.redrawTheme();
  state.lifePlannerCtrl?.redrawTheme();
  state.sentinelCtrl?.redrawTheme();
  state.radarCtrl?.redrawTheme();
  if (state.activeTab === "calc") {
    state.portfolioCtrl?.refresh();
  }
}

let refreshRun = null;
function refreshSnapshot() {
  if (!refreshRun) refreshRun = applySnapshot().finally(() => { refreshRun = null; });
  return refreshRun;
}

async function applySnapshot() {
  state.analyticsLoaded = false;
  clearAnalyticsCache();
  state.macroCtrl?.reset();
  state.regimeCotCtrl?.reset();
  state.institutionsCtrl?.reset();
  state.sentinelCtrl?.reset();
  state.radarCtrl?.reset();
  const res = await loadMarketData();
  state.latest = res.latest;
  state.history = res.history;
  state.isOfflineBundle = res.isOfflineBundle;
  state.catalog = buildCatalog(state.latest);

  renderHeaderStatus(res.error);
  if (!state.latest) return;

  state.renderedTabs.clear();
  state.overviewDataDirty = true;
  renderTickerStrip(state.catalog, state.latest, state.rtQuotes);
  desk?.render();
  refreshSidePanel();
  handleRoute();
  evaluateAlerts();
}

function initWorkerConfigPanel() {
  const inp = document.getElementById("worker-url-input");
  const badge = document.getElementById("worker-health-badge");
  const detail = document.getElementById("worker-health-detail");
  if (!inp) return;

  inp.value = getWorkerBaseUrl();

  const runHealth = async (urlToTest) => {
    if (badge) { badge.className = "badge badge-neutral"; badge.textContent = "检测中..."; }
    const res = await checkWorkerHealth(urlToTest);
    if (res.disabled) {
      if (badge) { badge.className = "badge badge-missing"; badge.textContent = "已关闭"; }
      if (detail) detail.textContent = "已关闭中转节点，跨资产报价与分钟分时将暂停。";
    } else if (res.ok) {
      if (badge) { badge.className = "badge badge-ok"; badge.textContent = `在线 · ${res.latencyMs}ms`; }
      if (detail) detail.textContent = `节点 ${res.base} 连接正常（${res.service} v${res.version}，支持跨资产实时报价与 1m/5m/15m/60m 分时）。`;
    } else {
      if (badge) { badge.className = "badge badge-err"; badge.textContent = "不可达"; }
      if (detail) detail.textContent = `节点 ${res.base} 检测失败：${res.error}。可检查网址或确认 Worker 已部署。`;
    }
  };

  document.getElementById("btn-worker-test")?.addEventListener("click", () => runHealth(inp.value.trim()));
  document.getElementById("btn-worker-save")?.addEventListener("click", async () => {
    setWorkerBaseUrl(inp.value.trim());
    await runHealth(getWorkerBaseUrl());
    state.poller?.triggerNow(true);
  });
  document.getElementById("btn-worker-reset")?.addEventListener("click", async () => {
    inp.value = DEFAULT_WORKER_URL;
    setWorkerBaseUrl(DEFAULT_WORKER_URL);
    await runHealth(DEFAULT_WORKER_URL);
    state.poller?.triggerNow(true);
  });

  runHealth(getWorkerBaseUrl());
}

async function bootApp() {
  desk = createDesk(state, syncWatch, lookupRtQuote);
  initPreferences();
  startMarketClocks();
  initNavigation();
  initDetailControls();
  initCommandPalette();
  initControls();
  initDisclaimerModal();
  initWorkerConfigPanel();
  await refreshSnapshot();
  initRealtimePoller();
  window.addEventListener("online", () => {
    if (state.isOfflineBundle && window.location.protocol !== "file:") refreshSnapshot();
  });
}

if (document.readyState === "interactive" || document.readyState === "complete") {
  bootApp();
} else {
  document.addEventListener("DOMContentLoaded", bootApp, { once: true });
}

if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
  const reloadKey = "gfr_sw_shell_reload";
  const recoverLegacyShell = () => {
    if (!desk?.legacyShell) return;
    try {
      if (sessionStorage.getItem(reloadKey)) return;
      sessionStorage.setItem(reloadKey, "1");
    } catch (_) {
      return;
    }
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener("controllerchange", recoverLegacyShell);
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .then((reg) => {
        if (desk?.legacyShell) reg.update().catch(() => {});
      })
      .catch(() => {});
  });
}
