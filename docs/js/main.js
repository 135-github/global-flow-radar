import { shareRoute, currentSection, displaySection, spaces, openSection } from "./navigation.js";
import { createDetailNavigation } from "./detailNavigation.js";
import { validatePriceAlert } from "./priceAlerts.js";
import { initWorkspace } from "./workspace.js";
import { startUpdates } from "./autoUpdate.js";
import { takeOpening } from "./opening.js";
import { mountMarkets, updateMarkets } from "./markets.js";
import { createDesk } from "./desk.js";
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

import { loadTrust, loadAuditLog, loadCachedMarketData, loadDailyStock, loadMarketData, loadDecision, loadWealth, loadMacroData } from "./data.js";
import { bindQuoteTables } from "./quoteTables.js";
import { exportContainerSvgToPng, exportCsv } from "./exporter.js";
import { renderSlaAuditMatrix } from "./quality.js";
import { isValidNum, getCssVar, getShortName } from "./format.js";
import { DEFAULT_IND_PARAMS } from "./indicators.js";
import { getMarketSessions, getTradingStatus } from "./marketClock.js";
import { mergeQuotes, RealtimePoller } from "./providers/realtime.js";
import {
  DEFAULT_WORKER_URL,
  checkWorkerHealth,
  getWorkerBaseUrl,
  setWorkerBaseUrl,
} from "./providers/worker.js";
import { initCommandPalette } from "./views/commandPalette.js";
import { hideTooltip } from "./chartUtils.js";
import {
  lookupRtQuote,
  renderBondSection,
  renderHeaderStatus,
  updateMetaLine,
  renderEquityBondCards,
  renderEtfCoverage,
  renderEtfTable,
  renderGlobalTable,
  visibleQuotes,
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
  analytics: null,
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
  etf: { filter: "all", query: "", sort: { key: "turnover_yi", dir: "desc" }, view: null, winKey: "flow_5d_yi", winLabel: "5日累计(亿)" },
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
  policyCompassCtrl: null,
  explorerCtrl: null,
  quadChartCtrl: null,
  quantLabCtrl: null,
  strategyLabCtrl: null,
  wealthOsCtrl: null,
  cashflowCtrl: null,
  rebalanceCtrl: null,
  warRoomCtrl: null,
  lifePlannerCtrl: null,
  sentinelCtrl: null,
  radarCtrl: null,
  symbolDetailCtrl: null,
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
          const host = key==="detail" ? "symbol-detail-view" : key==="explorer" ? "explorer-view" : "panel-"+key;
          const pending = document.querySelector(`#${host}[data-deferred] [role="status"]`);
          if (pending) {
            const retry = document.createElement("button");
            retry.className = "ctrl-btn";
            retry.textContent = "页面组件未加载，请检查网络后重新打开";
            retry.onclick = () => window.location.reload();
            pending.replaceChildren(retry);
          }
          console.error(`[lazy] failed loading ${key}:`, err);
        })
    );
  }
  return state.lazyPromises.get(key);
}

// Keep each chapter's data requests alongside its controller. The main module
// of each panel also supplies the deferred HTML for direct links.
const viewData = {
  getLatest: () => state.latest,
  getCatalog: () => state.catalog,
  getRtQuotes: () => state.rtQuotes,
  getMacroSnapshot: () => state.macroCtrl?.getSnapshot?.(),
  getBtHoldings: () => state.researchCtrl?.getBtHoldings?.()
};
const chapterViews = {
  "macro-intro": ["macro"],
  "decision-center": ["decision"],
  "hypothesis-center": ["hypothesis"],
  "wealth-center": ["wealth"],
  "sec-macro-sources": ["macro"],
  "sec-v19-policy-compass": ["policyCompass"],
  "sec-v7-resonance": ["regimeCot"],
  "sec-v7-cot": ["regimeCot","institutions"],
  "sec-v13-qdii": ["institutions"],
  "sec-v15-strategy-lab": ["strategyLab"],
  "sec-backtest": ["research"],
  "sec-macro": ["research"],
  "sec-compare": ["research","quadChart"],
  "sec-v8-risk": ["research","quantLab"]
};
const loadView = {
  decision: () => import("./views/decisionView.js").then(m=>m.initDecisionView),
  hypothesis: () => import("./views/hypothesisView.js").then(m=>m.initHypothesisView),
  wealth: () => import("./views/wealthView.js").then(m=>m.initWealthView),
  macro: () => import("./views/macroView.js").then(m=>m.initMacroView),
  policyCompass: () => import("./views/policyCompassView.js").then(m=>m.initPolicyCompassView),
  regimeCot: () => import("./views/regimeCotView.js").then(m=>m.initRegimeCotView),
  institutions: () => import("./views/institutionsView.js").then(m=>m.initInstitutionsView),
  strategyLab: () => import("./views/strategyLabView.js").then(m=>m.initStrategyLabView),
  research: () => import("./research.js").then(m=>m.initResearchView),
  quadChart: () => import("./views/quadChartView.js").then(m=>m.initQuadChartView),
  quantLab: () => import("./views/quantLabView.js").then(m=>m.initQuantLabView)
};

async function activateChapter(target, section, seq) {
  const keys = chapterViews[section.first];
  // Share the loader's in-flight request with the controller during a tab change.
  if (state.latest) {
    const preload = {decision:loadDecision, wealth:loadWealth, hypothesis:loadWealth, macro:loadMacroData}[keys[0]];
    preload?.().catch(()=>{});
  }
  const entry = target==="macro" ? "macro" : "strategyLab";
  const mount = new Set([entry, ...keys]);
  const panel = document.getElementById("panel-"+target);
  try {
    const init = await Promise.all([...mount].map(async key=>{
      const controller = state[key+"Ctrl"] || await loadView[key]();
      // The panel template can arrive before the selected research module.
      if (key===entry && seq===routeSequence) displaySection(target,section);
      return controller;
    }));
    if (seq!==routeSequence) return;
    panel.querySelector("[data-retry-view]")?.remove();
    let i=0;
    for (const key of mount) {
      const create = init[i++];
      if (!state[key+"Ctrl"]) state[key+"Ctrl"] = create(viewData);
    }
    if (target==="macro") renderHeaderStatus(state, state.snapshotError);
    for (const key of keys) {
      const view = state[key+"Ctrl"];
      if (key==="research") view.activate(section.first);
      else view.activate();
    }
  } catch (error) {
    if (seq!==routeSequence) return;
    const retry=document.createElement("button");
    retry.className="ctrl-btn";
    retry.dataset.retryView="";
    retry.textContent="加载失败，点击重试";
    retry.onclick=()=>handleRoute();
    panel.querySelector("[data-retry-view]")?.remove();
    panel.prepend(retry);
    console.error(error);
  }
}

function activateTabLazy(target,section,seq) {
  if (target==="funds") {
    const host = document.getElementById(section.first);
    return import("./views/fundDesk.js").then(view=>{
      if (seq===routeSequence) view.showFunds(host, state.latest, state.history);
    }).catch(error=>{
      if (seq!==routeSequence) return;
      console.error(error);
      host.innerHTML='<button type="button" class="ctrl-btn">基金页暂时无法打开，点此重试</button>';
      host.firstElementChild.onclick=handleRoute;
    });
  }
  if (section.first === "daily-stock") {
    const host = document.getElementById("daily-stock");
    return Promise.all([import("./views/dailyStockView.js"), loadDailyStock()]).then(([view, doc]) => {
      if (seq === routeSequence) view.renderDailyStock(host, doc, state.latest);
    }).catch(() => {
      if (seq !== routeSequence) return;
      host.innerHTML = '<p role="status">公司资料暂时无法加载。<button type="button">重新加载</button></p>';
      host.querySelector("button").onclick = () => handleRoute();
    });
  }
  if (chapterViews[section.first]) return activateChapter(target,section,seq);
  if (target === "calc") {
    return ensureLazyModule("calc", async () => {
      const [{ initCalculator }, { initPortfolioTracker }, { initWealthOsView }, { initCashflowRouterView }, { initWeightRebalanceView }, { initMacroWarRoomView }, { initLifePlannerView }] = await Promise.all([
        import("./calculator.js"),
        import("./portfolio.js"),
        import("./views/wealthOsView.js"),
        import("./views/cashflowRouterView.js"),
        import("./views/weightRebalanceView.js"),
        import("./views/macroWarRoomView.js"),
        import("./views/lifePlannerView.js"),
      ]);
      state.calcCtrl = initCalculator();
      const onSyncToCalculator = totals => {
        state.calcCtrl.syncFromPortfolio(totals);
        openSection("sec-calc-main");
      };
      state.portfolioCtrl = initPortfolioTracker({
        ...viewData,
        onSyncToCalculator,
      });
      state.wealthOsCtrl = initWealthOsView({
        ...viewData,
        onSyncToCalculator,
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
        ...viewData,
        onCommitted: () => {
          state.wealthOsCtrl?.reload?.();
          state.portfolioCtrl?.refresh();
          state.warRoomCtrl?.refresh();
          state.lifePlannerCtrl?.refresh();
        },
      });
      state.warRoomCtrl = initMacroWarRoomView(viewData);
      state.rebalanceCtrl = initWeightRebalanceView({ ...viewData, onApplyToPayday: () => state.cashflowCtrl?.reload() });
      state.lifePlannerCtrl = initLifePlannerView({
        ...viewData,
        onLedgerImported: () => {
          state.wealthOsCtrl?.reload?.();
          state.cashflowCtrl?.refresh();
          state.warRoomCtrl?.refresh();
          state.portfolioCtrl?.refresh();
        },
      });
    }).then(() => {
      if (seq !== routeSequence) return;
      state.portfolioCtrl?.refresh();
      state.wealthOsCtrl?.refresh();
      state.cashflowCtrl?.refresh();
      state.rebalanceCtrl?.activate();
      state.warRoomCtrl?.refresh();
      state.lifePlannerCtrl?.refresh();
    });
  } else if (target === "sentinel") {
    return ensureLazyModule("sentinel", async () => {
      const { initSentinelCopilotView } = await import("./views/sentinelCopilotView.js");
      state.sentinelCtrl = initSentinelCopilotView(viewData);
    }).then(() => {
      if (seq === routeSequence) state.sentinelCtrl?.activate();
    });
  } else if (target === "radar") {
    return ensureLazyModule("radar", async () => {
      const { initSignalRadarView } = await import("./views/signalRadarView.js");
      state.radarCtrl = initSignalRadarView({
        ...viewData,
        getWatchlist: () => state.watchlist,
        onAddAlert: addAlert,
        onToggleWatch: toggleWatchlist,
      });
    }).then(() => {
      if (seq !== routeSequence) return;
      state.radarCtrl?.activate(state.pendingRadarSym || null);
      state.pendingRadarSym = null;
    });
  } else if (target === "method") {
    if (section.first==="sec-worker-config") state.runWorkerHealthCheck?.();
    if (section.first!=="trust-center") return;
    loadAuditLog().then((doc) => {
      if (seq === routeSequence) renderSlaAuditMatrix(doc);
    }).catch(() => {});
    const host = document.getElementById("trust-center");
    const batch = state.latest.batch_id;
    const render = () => Promise.all([import("./views/trustView.js"), loadTrust()]).then(([view, doc]) => {
      if (seq !== routeSequence || state.latest.batch_id !== batch) return;
      if (!doc || doc.batch_id !== batch) throw new Error("trust unavailable");
      view.mountTrust(host, doc);
      host.dataset.route=location.hash;
    }).catch(() => {
      if (seq !== routeSequence || state.latest.batch_id !== batch) return;
      delete host.dataset.batch;
      host.innerHTML = '<h2>数据可信度中心</h2><p data-retry-chapter>同批次报告暂未载入，其他数据仍可查看。</p><button class="btn">重新加载</button>';
      host.querySelector("button").onclick = render;
    });
    if (host && (host.dataset.batch !== batch || host.dataset.route !== location.hash)) return render();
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
  try { localStorage.setItem(key, JSON.stringify(list)); return true; } catch (_) { return false; }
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
  const savedTheme = pref(KEYS.theme);
  applyTheme(savedTheme === "dark" || savedTheme === "light" ? savedTheme : "light");
  applyScheme(pref(KEYS.scheme) || "cn");
  applyDensity(pref(KEYS.density) || "comfortable");
  applySubnavCollapsed(matchMedia("(max-width:768px)").matches || pref(KEYS.subnav) !== "0");

  document.getElementById("btn-toggle-subnav")?.addEventListener("click", () => {
    const bar = document.getElementById("subnav-bar");
    const next = !bar?.classList.contains("collapsed");
    applySubnavCollapsed(next);
    if (!matchMedia("(max-width:768px)").matches) try { localStorage.setItem(KEYS.subnav, next ? "1" : "0"); } catch (_) {}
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
  if (btn) btn.setAttribute("aria-expanded",String(!flag));
}

function startMarketClocks() {
  const tick = () => renderMarketClockBar(getMarketSessions(new Date()));
  tick();
  setInterval(tick, 1000);
  // Keep top-left relative sync text ("X秒前 / X分钟前") fresh every 15s
  setInterval(() => {
    if (state.latest) updateMetaLine(state);
  }, 15000);
}

// ==================== ROUTING (#/tab/:name?params & #/symbol/:id) ====================
const detailNavigation = createDetailNavigation();
function handleRoute(event) {
  hideTooltip();
  const progress=document.getElementById("chapter-progress");
  if (progress) progress.hidden=true;
  const hash = window.location.hash || "#/tab/funds";
  const [pathPart, queryPart] = hash.split("?");
  const params = new URLSearchParams(queryPart || "");
  const decodeRoute = value => {
    try { return decodeURIComponent(value); } catch { return value; }
  };
  const symMatch = pathPart.match(/^#\/symbol\/([^?]+)/);
  const expMatch = pathPart.match(/^#\/explore\/([^?]+)/);
  const tabMatch = pathPart.match(/^#\/tab\/([a-z]+)/);

  const detailView = document.getElementById("symbol-detail-view");
  const explorerView = document.getElementById("explorer-view");

  if (expMatch) {
    detailNavigation.enter(hash);
    const rawCode = decodeRoute(expMatch[1]);
    state.detailLoadSeq += 1;
    state.activeSymbol = null;
    state.activeExplorer = rawCode;
    routeSequence++;
    selectWorkspace(null);
    renderSubNav("explorer", handleSubNavAction);
    detailView?.classList.add("hidden");
    explorerView?.classList.remove("hidden");
    ensureLazyModule("explorer", async () => {
      const { initExplorerView } = await import("./views/explorerView.js");
      state.explorerCtrl = initExplorerView();
    }).then(() => {
      if (state.activeExplorer !== rawCode) return;
      detailNavigation.bind();
      state.explorerCtrl?.open(rawCode);
    });
    window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }

  if (symMatch) {
    const symId = decodeRoute(symMatch[1]);
    const list = state.activeTab === "global" || (state.activeTab === "etf" &&
      document.getElementById("panel-etf")?.dataset.section === "sec-etf-table");
    detailNavigation.enter(hash, symId, list ? visibleQuotes(state.activeTab,state.etf.view) : []);
    state.activeExplorer = null;
    state.activeSymbol = symId;
    routeSequence++;
    selectWorkspace(null);
    renderSubNav("detail", handleSubNavAction);
    explorerView?.classList.add("hidden");
    const openDetail = () => {
      if (state.activeSymbol !== symId) return;
      detailView.classList.remove("hidden");
      detailNavigation.bind(symId);
      if (state.symbolDetailCtrl) state.symbolDetailCtrl.open(symId);
      else if (!detailView.hasAttribute("data-deferred")) document.getElementById("detail-name").textContent = "图表模块加载失败，请刷新重试";
    };
    if (state.symbolDetailCtrl) openDetail();
    else {
      detailView?.classList.toggle("hidden",!detailView.hasAttribute("data-deferred"));
      ensureLazyModule("detail", async () => {
        const { initSymbolDetailView } = await import("./views/symbolDetailView.js");
        state.symbolDetailCtrl = initSymbolDetailView({ state, saveKlinePrefs, toggleWatchlist, addAlert });
      }).then(openDetail);
    }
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
  if (pPair) {
    state.eqBond.pairId = pPair;
    const mode = params.get("mode");
    if (mode==="norm" || mode==="ratio") {
      state.eqBond.mode = mode;
      document.querySelectorAll("#eqbond-mode-switch .range-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
    }
  }
  const restore = detailNavigation.leave(hash);
  const pView = (!restore && tabMatch?.[1] === "etf" && params.get("view")) || (!state.etf.view && (innerWidth<=600 ? "cards" : "list"));
  if (pView === "cards" || pView === "list") {
    state.etf.view = pView;
    syncEtfView();
  }

  state.detailLoadSeq += 1;
  state.activeSymbol = null;
  state.activeExplorer = null;
  detailView?.classList.add("hidden");
  explorerView?.classList.add("hidden");
  const tab = tabMatch ? tabMatch[1] : "overview";
  state.pendingRadarSym = tab === "radar" ? params.get("sym") : null;
  switchTabUI(tab,params,!event?.background&&(event?.type==="hashchange" || params.has("section")),restore);
  if (tab === "etf" && params.has("flow")) desk?.setFlow(params.get("flow"),params.get("sector"));
}

function handleSubNavAction() {
  detailNavigation.back();
}

function renderTabStaticContent(target, section) {
  const key = ["overview","etf"].includes(target) ? section.first : target;
  if (!state.latest || state.renderedTabs.has(key)) return;
  state.renderedTabs.add(key);
  if (target === "overview") {
    if (key === "heat-area") return desk.heat();
    if (key === "sec-ov-norm") return renderOverviewBottomCards(state.latest);
    if (key === "quotes-focus") return mountMarkets(state.latest, state.catalog, state.rtQuotes);
    if (key !== "v5-brief") return;
    desk.brief();
    renderOverviewKpis(state.latest);
    renderOverviewRadarStrip(state.latest);
  } else if (target === "etf") {
    if (key === "etf-coverage") desk.showCoverage();
    if (key === "sec-etf-chart") renderEtfCoverage(state.latest);
  } else if (target === "bonds") {
    renderBondSection(state.latest);
  } else if (target === "method") {
    renderMethodSources(state.latest);
  }
}

let routeSequence = 0;
function switchTabUI(tabName,params,scroll,restore) {
  hideTooltip();
  const target = Object.hasOwn(spaces,tabName) && document.getElementById("panel-"+tabName) ? tabName : "overview";
  const section = currentSection(target,params);
  const seq = ++routeSequence;
  const panel = document.getElementById("panel-"+target);
  const within = state.renderedTabs.has(target) && panel.classList.contains("active") && panel.dataset.section && params.has("section");
  state.activeTab = target;

  selectWorkspace(target, section.first);
  renderSubNav(target, handleSubNavAction,section);
  displaySection(target,section);
  if (section.first === "sec-ov-norm") refreshSidePanel();
  renderTabStaticContent(target,section);
  redrawTables();
  redrawChartsOnly(true);
  const settle = () => {
    if (seq!==routeSequence || !panel.classList.contains("active")) return;
    displaySection(target,section,scroll && !restore);
    restore?.();
  };
  const pending = within && target!=="funds" && !chapterViews[section.first] && target!=="method" ? null : activateTabLazy(target,section,seq);
  const note=document.getElementById("chapter-progress");
  if (pending) {
    const timer=setTimeout(()=>{
      if (seq!==routeSequence || !note) return;
      if (panel.hasAttribute("data-deferred") || panel.querySelector(":scope > :not(.off-topic) > .chapter-wait")) return;
      note.textContent="正在打开"+section.group+"…";
      note.hidden=false;
    },320);
    pending.finally(()=>{
      clearTimeout(timer);
      if (seq===routeSequence && note) note.hidden=true;
    }).then(settle);
  }
  else if (scroll) settle();
}

// Only the active desktop tab, mobile tab and matching panel change on a route.
let selectWorkspace;
function initNavigation() {
  const tabs = Array.from(document.querySelectorAll('.tab-btn[role="tab"]'));
  const mobile = Array.from(document.querySelectorAll(".mnav-btn[data-tab]"));
  const panels = Array.from(document.querySelectorAll(".tab-panel"));
  let active;
  const tools = document.getElementById("rail-tools");
  const selectedTab = button => button.dataset.tab==="funds" ? button.dataset.chapter : button.dataset.chapter ? "company" : button.dataset.tab;
  selectWorkspace = (target, chapter) => {
    const current = target==="funds" ? chapter : chapter==="daily-stock" ? "company" : target;
    if (target==="funds") document.getElementById("panel-funds").setAttribute("aria-labelledby","tab-"+current);
    if (current === active) return;
    active = current;
    const extra = tools?.contains(document.getElementById("tab-"+current));
    if (tools && target) tools.open = extra;
    document.getElementById("panel-overview").setAttribute("aria-labelledby",current==="company"?"tab-company":"tab-overview");
    for (const button of tabs) {
      const selected = selectedTab(button) === current;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-selected", String(selected));
      const fallback = button.id==="tab-global" ? !extra : button.id==="tab-fund-book" && (!target || extra);
      button.tabIndex = selected || fallback ? 0 : -1;
    }
    for (const button of mobile) {
      const selected=selectedTab(button)===current;
      button.classList.toggle("active", selected);
      if (selected) button.setAttribute("aria-current","page");
      else button.removeAttribute("aria-current");
    }
    for (const panel of panels) panel.classList.toggle("active", panel.id === "panel-" + target);
  };
  window.addEventListener("scroll", hideTooltip, { passive: true });
  for (const button of [...tabs, ...mobile]) {
    button.addEventListener("click", () => {
      const next = "#/tab/" + button.dataset.tab + (button.dataset.chapter ? "?section="+button.dataset.chapter : "");
      if (tools && !tools.contains(button) && !document.getElementById("tab-"+button.dataset.tab)?.closest("#rail-tools")) tools.open=false;
      if (location.hash === next) window.scrollTo({top:0,behavior:"instant"});
      else location.hash = next;
    });
  }
  tabs.forEach(tab => {
    tab.addEventListener("keydown", event => {
      const step = { ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const siblings = tabs.filter(t=>t.parentElement===tab.parentElement);
      const target = siblings[(siblings.indexOf(tab) + step + siblings.length) % siblings.length];
      target.focus();
      target.click();
    });
  });

  // Ticker strip arrow buttons
  const strip = document.getElementById("ticker-strip");
  document.getElementById("ticker-prev")?.addEventListener("click", () => strip?.scrollBy({ left: -280, behavior: "smooth" }));
  document.getElementById("ticker-next")?.addEventListener("click", () => strip?.scrollBy({ left: 280, behavior: "smooth" }));

  window.addEventListener("hashchange", handleRoute);
}

// ==================== WATCHLIST & ALERTS (DETAIL + CTRL+K MODULARIZED) ====================
let desk;
function syncWatch(ids) {
  state.watchlist = ids;
  saveList(KEYS.watchlist, ids);
  refreshSidePanel();
  redrawTables();
  const item = state.catalog.get(state.activeSymbol);
  if (item) state.symbolDetailCtrl?.renderDetailHeader(item, lookupRtQuote(item, state.rtQuotes), ids.includes(item.id));
}

function toggleWatchlist(symId) {
  desk?.toggle(symId);
}

function addAlert(rule) {
  const result = validatePriceAlert(rule,state.catalog,state.alerts);
  if (result.error) return result;
  state.alerts.push(result.rule);
  result.persisted = saveList(KEYS.alerts, state.alerts);
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
  refreshSidePanel();
  return result;
}

function deleteAlert(idx) {
  state.alerts.splice(idx, 1);
  saveList(KEYS.alerts, state.alerts);
  refreshSidePanel();
}

function evaluateAlerts() {
  let changed = false;
  for (const al of state.alerts) {
    if (!al || al.triggered) continue;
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
        try { new Notification("全球资金雷达 · 本地提醒", { body: msg }); }
        catch { /* Some mobile browsers only permit service worker notifications. */ }
      }
    }
  }
  if (changed) {
    saveList(KEYS.alerts, state.alerts);
    if (state.sideTab === "alerts") refreshSidePanel();
  }
}

// ==================== CONTROLS & REALTIME POLLER ====================
let OverviewChart;
function watchOverviewChart() {
  const target = document.getElementById("chart-overview-norm");
  const controls = document.querySelector("#sec-ov-norm .chart-toolbar");
  if (!target) return;
  const load = async () => {
    if (controls) controls.inert = true;
    target.textContent = "正在载入跨市场对比图…";
    try {
      ({ InteractiveTimeSeriesChart: OverviewChart } = await import("./charts.js"));
      chartInputs.delete("overview");
      if (state.activeTab === "overview" && !state.activeSymbol && !state.activeExplorer) redrawChartsOnly();
      if (controls) controls.inert = false;
    } catch {
      const retry = document.createElement("button");
      retry.className = "ctrl-btn";
      retry.textContent = "图表加载失败，点击重试";
      retry.onclick = load;
      target.replaceChildren(retry);
    }
  };
  if (!("IntersectionObserver" in window)) return load();
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      load();
    }
  }, { rootMargin: "600px" });
  observer.observe(target);
}

function initControls() {
  watchOverviewChart();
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

  for (const [id, route] of [
    ["temp", () => "#/tab/overview?temp=" + state.tempMarket],
    ["eqbond", () => "#/tab/bonds?pair=" + encodeURIComponent(state.eqBond.pairId)+"&mode="+state.eqBond.mode],
  ]) document.getElementById("btn-share-"+id)?.addEventListener("click", e => shareRoute(e.currentTarget, route()));

  // v4: ETF multi-window selector & List/Card view switcher
  document.getElementById("etf-window-switch")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".range-btn");
    if (!btn) return;
    if (state.etf.sort.key === state.etf.winKey) state.etf.sort.key = btn.dataset.win;
    state.etf.winKey = btn.dataset.win;
    state.etf.winLabel = btn.dataset.label;
    e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
    redrawTables();
  });

  document.getElementById("etf-view-switch")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".range-btn");
    if (!btn) return;
    state.etf.view = btn.dataset.view;
    syncEtfView();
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

  bindQuoteTables(state,redrawTables);
  document.getElementById("btn-refresh")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const label = btn.querySelector("span") || btn;
    label.textContent = "同步中...";
    try {
      const ok = await refreshSnapshot({background:true});
      await state.poller?.triggerNow(true);
      label.textContent = ok ? "已同步" : "同步未完成";
      btn.dataset.sync = ok ? "ready" : "retry";
      btn.setAttribute("aria-label",btn.title = ok ? "数据已同步，点击刷新" : "同步未完成，点击重试");
    } finally {
      setTimeout(() => { label.textContent = "刷新"; }, 1200);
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

function syncEtfView() {
  const cards = state.etf.view === "cards";
  document.getElementById("btn-density-etf").hidden = cards;
  document.querySelectorAll("#etf-view-switch .range-btn").forEach(b=>{
    const active = b.dataset.view===state.etf.view;
    b.classList.toggle("active",active);
    b.setAttribute("aria-pressed",String(active));
  });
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
      // Preserve fresh cross-asset/equity quotes from the other channel during partial or cross-only ticks
      state.rtQuotes = mergeQuotes(state.rtQuotes, quotes);
      state.lastLiveSyncIso = new Date().toISOString();
      updateMetaLine(state);
      refreshTicker();
      updateMarkets(state.latest, state.rtQuotes);
      desk?.quotes();
      refreshSidePanel();
      redrawTables();
      if (state.activeSymbol) {
        const item = state.catalog.get(state.activeSymbol);
        if (item) {
          const rt = lookupRtQuote(item, state.rtQuotes);
          state.symbolDetailCtrl?.renderDetailHeader(item, rt, state.watchlist.includes(item.id));
          if (state.detailDailyBars) state.symbolDetailCtrl?.renderPeriodReturns(state.detailDailyBars, item, rt);
          if ((state.detailGran.endsWith("m") || state.detailGran === "4H") && Date.now() - state.lastIntradaySyncAt >= 18000 && getMarketSessions(new Date()).some((s) => s.isTrading)) {
            state.symbolDetailCtrl?.loadIntraday(item, state.detailGran);
          }
        }
      }
      evaluateAlerts();
      if (state.activeSymbol || state.activeExplorer) return;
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
        updateMetaLine(state);
        redrawVisuals();
        refreshSidePanel();
        const item = state.catalog.get(state.activeSymbol);
        if (item) {
          state.symbolDetailCtrl?.renderDetailHeader(item, null, state.watchlist.includes(item.id));
          if (state.detailDailyBars) state.symbolDetailCtrl?.renderPeriodReturns(state.detailDailyBars, item, null);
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

function getOverviewSeriesConfig() {
  return [
    { key: "etf_spy_close", label: `${getShortName("SPY")} (SPY)`, color: getCssVar("--s-2") || "#5D9CEC" },
    { key: "etf_qqq_close", label: `${getShortName("QQQ")} (QQQ)`, color: getCssVar("--s-3") || "#E05A6A" },
    { key: "etf_510300_close", label: `${getShortName("510300")} (510300)`, color: getCssVar("--s-4") || "#24B38A" },
    { key: "idx_hsi_close", label: `${getShortName("HSI")} (HSI)`, color: getCssVar("--s-5") || "#A78BFA" },
    { key: "etf_gld_close", label: `${getShortName("GLD")} (GLD)`, color: getCssVar("--s-1") || "#CFAF70" },
  ];
}

// The loader validates all three files together. Keep chart series separate
// from the original snapshot so a late redraw cannot mutate a new batch.
// Keep secondary charts off the overview download path. Only the newest
// request for a container may draw, even if the module was still in flight.
let chartLibrary;
const pendingCharts = new WeakMap();
async function drawChart(id, method, ...args) {
  const host = document.getElementById(id);
  if (!host) return;
  if (!chartLibrary) {
    pendingCharts.set(host, args);
    host.textContent = "正在加载图表…";
    try {
      chartLibrary = await import("./simpleCharts.js");
    } catch {
      if (pendingCharts.get(host) === args) {
        const retry = document.createElement("button");
        retry.className = "ctrl-btn";
        retry.textContent = "图表加载失败，点击重试";
        retry.onclick = () => drawChart(id, method, ...args);
        host.replaceChildren(retry);
      }
      return;
    }
    if (pendingCharts.get(host) !== args) return;
  }
  pendingCharts.delete(host);
  chartLibrary[method](host, ...args);
}

function redrawTemperature() {
  if (!state.latest || state.activeTab !== "overview") return;
  const temp = renderTemperatureGauge(state.latest, state.tempMarket);
  if (!temp || !document.getElementById("temp-drawer")?.open) return;
  const history = state.analytics?.temperature_histories?.[state.tempMarket] ?? temp.history;
  drawChart("chart-temp-history","renderTemperatureHistoryChart", { ...temp, history });
}

function redrawEquityBond() {
  if (!state.latest || state.activeTab !== "bonds") return;
  const ratio = renderEquityBondCards(state.latest, state.eqBond.pairId, id => {
    state.eqBond.pairId = id;
    redrawEquityBond();
  });
  if (!ratio) return;
  state.eqBond.pairId = ratio.id;
  const series_1y = state.analytics?.equity_bond_series?.[ratio.id] ?? ratio.series_1y;
  drawChart("chart-eqbond","renderEquityBondChart", { ...ratio, series_1y },
    state.ranges["eq-bond"], state.eqBond.mode);
}

const chartInputs = new Map();
function redrawChartsOnly(returning = false) {
  if (!state.latest || !state.history) return;
  if (state.activeSymbol) {
    if (state.detailChart?.displayRows.length) state.detailChart.render();
    return;
  }
  if (state.activeExplorer) return;

  const recs = state.history.records || [];
  const tab = state.activeTab;
  if (tab === "overview" || tab === "etf") {
    const key = [document.getElementById("panel-"+tab)?.dataset.section,innerWidth, innerHeight, state.tempMarket, state.ranges["etf-flow"],
      document.documentElement.dataset.density, document.getElementById("temp-drawer")?.open].join("|");
    if (returning && chartInputs.get(tab) === key && (tab === "etf" || !state.overviewDataDirty)) return;
    chartInputs.set(tab, key);
  }

  if (tab === "overview") {
    const chapter = document.getElementById("panel-overview").dataset.section;
    if (chapter==="sec-temp-gauge") return redrawTemperature();
    if (chapter!=="sec-ov-norm") return;
    const ovEl = document.getElementById("chart-overview-norm");
    if (ovEl && !state.overviewChart && OverviewChart) {
      state.overviewChart = new OverviewChart(ovEl, {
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
    drawChart("chart-mini-curve","renderYieldCurveChart", state.latest.bonds);
  } else if (tab === "etf") {
    if (document.getElementById("panel-etf").dataset.section!=="sec-etf-chart") return;
    const cnSessions = recs.filter((r) => isValidNum(r.etf_510300_close) || isValidNum(r.etf_512890_close) || isValidNum(r.cn_etf_net_flow_yi));
    drawChart("chart-etf-flow","renderEtfFlowChart", cnSessions, state.ranges["etf-flow"]);
  } else if (tab === "bonds") {
    if (document.getElementById("panel-bonds").dataset.section==="sec-eq-bond") return redrawEquityBond();
    drawChart("chart-bond-curve","renderYieldCurveChart", state.latest.bonds);
    drawChart("chart-bond-history","renderYieldHistoryChart", recs, state.ranges["bond-history"], state.bondSpreadMode);
  }
}

function refreshTicker() {
  if (state.latest && !document.getElementById("market-pop")?.hidden)
    renderTickerStrip(state.catalog, state.latest, state.rtQuotes);
}

function refreshSidePanel() {
  // This secondary list belongs only to the cross-market comparison chapter.
  if (!state.latest || !document.querySelector('#panel-overview.active[data-section="sec-ov-norm"]')) return;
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

const tableInputs = new Map();
function redrawTables() {
  const tab = state.activeTab;
  if (!state.latest || state.activeSymbol || state.activeExplorer || !["etf", "global"].includes(tab)) return;
  if (tab === "etf" && document.getElementById("panel-etf").dataset.section !== "sec-etf-table") return;
  const key = JSON.stringify([state[tab], state.watchlist]);
  const prev = tableInputs.get(tab);
  if (prev?.key === key && prev.quotes === state.rtQuotes && prev.latest === state.latest) return;
  const render = tab === "etf" ? renderEtfTable : renderGlobalTable;
  const order=document.getElementById(tab+"-order");
  if(order){
    const {sort,winKey,winLabel}=state[tab];
    const win=order.querySelector("[data-window]");
    if(win && win.value!==winKey){win.value=winKey;win.textContent=winLabel;}
    if(order.value!==sort.key)order.value=sort.key;
    const dir=document.getElementById(tab+"-direction");
    const text=sort.dir==="asc"?"升序 ↑":"降序 ↓";
    if(dir.textContent!==text)dir.textContent=text;
  }
  render(state.latest, { ...state[tab], rtQuotes: state.rtQuotes, prevPrices: state.prevPrices,
    watchlist: state.watchlist, onToggleWatch: toggleWatchlist });
  tableInputs.set(tab, {key, quotes: state.rtQuotes, latest: state.latest});
}

function notifyViews(method) {
  for (const [key, view] of Object.entries(state)) {
    if (key.endsWith("Ctrl")) view?.[method]?.();
  }
}

function invalidateViews() {
  tableInputs.clear();
  chartInputs.clear();
}

function redrawVisuals() {
  invalidateViews();
  if (!state.latest) return;
  updateMarkets(state.latest, state.rtQuotes);
  desk?.quotes();
  refreshTicker();
  redrawTables();
  redrawChartsOnly();
  notifyViews("redrawTheme");
  if (state.activeTab === "calc") {
    state.portfolioCtrl?.refresh();
  }
}

function commitSnapshotToUI(res, { preserveIfSameBatch = false } = {}) {
  const prevBatchId = state.latest?.batch_id || null;
  const nextBatchId = res?.latest?.batch_id || null;
  state.isOfflineBundle = res.isOfflineBundle;
  state.snapshotError = res.error;
  // Keep the enriched snapshot together with its catalog and loaded analytics.
  if (preserveIfSameBatch && prevBatchId && nextBatchId === prevBatchId &&
      res.latest.meta.generated_at === state.latest.meta.generated_at) {
    renderHeaderStatus(state, res.error);
    if (!res.error && document.querySelector(".tab-panel.active [data-retry-chapter]")) handleRoute();
    return;
  }
  state.latest = res.latest;
  state.history = res.history;
  renderHeaderStatus(state, res.error);
  if (!state.latest) return;

  state.analytics = res.analytics;
  notifyViews("reset");
  state.catalog = buildCatalog(state.latest);
  state.renderedTabs.clear();
  invalidateViews();
  state.overviewDataDirty = true;
  refreshTicker();
  desk?.render();
  handleRoute({background:preserveIfSameBatch});
  evaluateAlerts();
}
let refreshRun = null;
function refreshSnapshot(opts = {}) {
  if (!refreshRun) refreshRun = applySnapshot(opts).finally(() => { refreshRun = null; });
  return refreshRun;
}

async function applySnapshot({ background = false, canApply } = {}) {
  const res = await loadMarketData(canApply);
  if(!res)return false;
  commitSnapshotToUI(res, { preserveIfSameBatch: background });
  return !!res.latest&&!res.error;
}

function initWorkerConfigPanel() {
  const inp = document.getElementById("worker-url-input");
  const badge = document.getElementById("worker-health-badge");
  const detail = document.getElementById("worker-health-detail");
  if (!inp) return;

  inp.value = getWorkerBaseUrl();
  let testedOnce = false;

  const runHealth = async (urlToTest) => {
    testedOnce = true;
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

  // Only the quote settings page needs to contact the relay.
  state.runWorkerHealthCheck = () => {
    if (!testedOnce) runHealth(getWorkerBaseUrl());
  };
}

function scheduleIdbColdRecovery() {
  try {
    if (localStorage.getItem("gfr_wealth_lots_v1") || localStorage.getItem(KEYS.watchlist)) return;
  } catch (_) {
    return;
  }
  const run = async () => {
    try {
      const { hydrateLocalFromIdb } = await import("./storage/idb.js");
      const res = await Promise.race([
        hydrateLocalFromIdb(),
        new Promise((r) => setTimeout(() => r(null), 800)),
      ]);
      if (res?.hydratedCount > 0) {
        const savedTheme = pref(KEYS.theme);
        if (savedTheme === "dark" || savedTheme === "light") applyTheme(savedTheme);
        state.watchlist = loadList(KEYS.watchlist, state.watchlist);
        state.alerts = loadList(KEYS.alerts, state.alerts);
        state.klinePrefs = loadKlinePrefs();
        if (state.latest) {
          refreshSidePanel();
          redrawVisuals();
        }
      }
    } catch (_) {}
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(() => run(), { timeout: 1500 });
  else setTimeout(run, 600);
}

async function bootApp() {
  // A legacy service worker can supply old markup with a newer entry script.
  // Let the replacement worker take over before wiring any controls.
  if (!document.getElementById("panel-funds") && location.protocol.startsWith("http")) {
    desk = {legacyShell:true};
    const note = document.createElement("p");
    note.className = "chart-empty";
    note.setAttribute("role","status");
    note.textContent = "正在更新页面。网络恢复后可刷新重试。";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "刷新";
    retry.onclick = () => location.reload();
    note.appendChild(retry);
    document.body.prepend(note);
    return;
  }
  desk = createDesk(state, syncWatch, lookupRtQuote);
  initPreferences();
  initWorkspace(refreshTicker);
  startMarketClocks();
  initNavigation();
  initCommandPalette({ getCatalog: () => state.catalog });
  initControls();
  initWorkerConfigPanel();

  // The user's local ledger does not depend on a remote quote.
  if (!location.hash || location.hash.startsWith("#/tab/funds")) handleRoute();

  // Instant 0ms warm-start from locally validated snapshot when available, then revalidate silently in background
  const opening = takeOpening();
  const warm = opening ? await opening : loadCachedMarketData();
  if (warm) {
    commitSnapshotToUI(warm);
    if (warm.isCachedWarmStart) refreshSnapshot({ background: true });
  } else {
    await refreshSnapshot();
  }

  // Defer live polling and IDB recovery past initial paint so first frame stays fluid
  setTimeout(() => initRealtimePoller(), 350);
  scheduleIdbColdRecovery();

  startUpdates({
    latest:()=>state.snapshotError?null:state.latest?.batch_id,
    refresh:canApply=>refreshSnapshot({background:true,canApply})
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
      .register("./sw.js", {updateViaCache:"none"})
      .then((reg) => {
        if (desk?.legacyShell) reg.update().catch(() => {});
      })
      .catch(() => {});
  });
}
