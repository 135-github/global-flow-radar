/**
 * Global Flow Radar v2 — Main Entry Point (ES Module)
 */

import { loadMarketData } from "./data.js";
import { fmtAbsTime, fmtRelTime, formatChartFooter, sourceDotClass } from "./format.js";
import {
  renderEtfFlowChart,
  renderNormalizedChart,
  renderYieldCurveChart,
  renderYieldHistoryChart,
} from "./charts.js";
import {
  initCalculator,
  renderBondSection,
  renderDrawdownBars,
  renderEtfTable,
  renderGlobalTable,
  renderMethodSources,
  renderOverviewKpis,
  renderTickerStrip,
} from "./components.js";

const PREF_KEYS = {
  theme: "gfr_v2_theme",
  colorScheme: "gfr_v2_scheme",
  disclaimerAccepted: "gfr_v2_disclaimer_ok",
};

const state = {
  latest: null,
  history: null,
  isOfflineBundle: false,
  ranges: {
    "overview-norm": "3M",
    "overview-yield": "3M",
    "etf-flow": "1M",
    "bond-history": "3M",
  },
  spreadMode: {
    overview: false,
    bonds: false,
  },
  etf: { filter: "all", query: "", sort: { key: "turnover_yi", dir: "desc" } },
  global: { filter: "all", query: "", sort: { key: "drawdown_52w_pct", dir: "asc" } },
};

function initPreferences() {
  const theme = localStorage.getItem(PREF_KEYS.theme) || "dark";
  const scheme = localStorage.getItem(PREF_KEYS.colorScheme) || "cn";
  applyTheme(theme);
  applyScheme(scheme);

  document.getElementById("btn-theme")?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem(PREF_KEYS.theme, next);
    redrawAllCharts();
    redrawTables(false);
    renderTickerStrip(state.latest);
  });

  document.getElementById("btn-color-scheme")?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-color-scheme") === "cn" ? "intl" : "cn";
    applyScheme(next);
    localStorage.setItem(PREF_KEYS.colorScheme, next);
    redrawAllCharts();
    redrawTables(false);
    renderTickerStrip(state.latest);
  });
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const lbl = document.getElementById("theme-label");
  if (lbl) lbl.textContent = theme === "dark" ? "浅色" : "深色";
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", theme === "dark" ? "#0B0E11" : "#F5F7FA");
}

function applyScheme(scheme) {
  document.documentElement.setAttribute("data-color-scheme", scheme);
  const lbl = document.getElementById("color-scheme-label");
  if (lbl) lbl.textContent = scheme === "cn" ? "红涨绿跌" : "绿涨红跌";
}

function initTabs() {
  const tabs = Array.from(document.querySelectorAll('.tab-btn[role="tab"]'));
  const panels = Array.from(document.querySelectorAll('.tab-panel[role="tabpanel"]'));

  function activateTab(tab, focusIt = false) {
    const target = tab.dataset.tab;
    tabs.forEach((t) => {
      const active = t === tab;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", String(active));
      t.setAttribute("tabindex", active ? "0" : "-1");
    });
    panels.forEach((p) => p.classList.toggle("active", p.id === `panel-${target}`));
    if (focusIt) tab.focus();
    redrawAllCharts();
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => activateTab(tab));
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        activateTab(tabs[(idx + 1) % tabs.length], true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        activateTab(tabs[(idx - 1 + tabs.length) % tabs.length], true);
      }
    });
  });
}

function initDisclaimerModal() {
  const modal = document.getElementById("disclaimer-modal");
  const acceptBtn = document.getElementById("btn-accept-disclaimer");
  const showBtn = document.getElementById("btn-show-disclaimer");
  if (!modal) return;

  const openModal = () => modal.classList.remove("hidden");
  const closeModal = () => {
    modal.classList.add("hidden");
    try {
      localStorage.setItem(PREF_KEYS.disclaimerAccepted, "1");
    } catch (_) {}
  };

  if (!localStorage.getItem(PREF_KEYS.disclaimerAccepted)) {
    openModal();
  }

  acceptBtn?.addEventListener("click", closeModal);
  showBtn?.addEventListener("click", openModal);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.classList.contains("hidden")) closeModal();
  });
}

function initControls() {
  // Chart range switches
  document.querySelectorAll(".range-group").forEach((grp) => {
    grp.addEventListener("click", (e) => {
      const btn = e.target.closest(".range-btn");
      if (!btn) return;
      const chartKey = grp.dataset.chart;
      state.ranges[chartKey] = btn.dataset.range;
      grp.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
      redrawAllCharts();
    });
  });

  // Spread toggles
  const bindSpreadToggle = (btnId, key) => {
    const btn = document.getElementById(btnId);
    btn?.addEventListener("click", () => {
      state.spreadMode[key] = !state.spreadMode[key];
      btn.textContent = state.spreadMode[key] ? "切回同轴收益率" : "切换利差视图";
      redrawAllCharts();
    });
  };
  bindSpreadToggle("btn-overview-spread", "overview");
  bindSpreadToggle("btn-bond-spread", "bonds");

  // ETF search, filters & sorting
  document.getElementById("etf-search")?.addEventListener("input", (e) => {
    state.etf.query = e.target.value;
    renderEtfTable(state.latest, state.etf);
  });
  document.getElementById("etf-filters")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.etf.filter = btn.dataset.filter || "all";
    e.currentTarget.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
    renderEtfTable(state.latest, state.etf);
  });
  bindTableSort("etf-table", state.etf.sort, () => renderEtfTable(state.latest, state.etf));

  // Global search, filters & sorting
  document.getElementById("global-search")?.addEventListener("input", (e) => {
    state.global.query = e.target.value;
    renderGlobalTable(state.latest, state.global);
  });
  document.getElementById("global-filters")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.global.filter = btn.dataset.filter || "all";
    e.currentTarget.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
    renderGlobalTable(state.latest, state.global);
  });
  bindTableSort("global-table", state.global.sort, () => renderGlobalTable(state.latest, state.global));

  // Refresh & retry buttons
  document.getElementById("btn-refresh")?.addEventListener("click", () => refreshData(true));
  document.getElementById("btn-alert-retry")?.addEventListener("click", () => refreshData(true));
}

function bindTableSort(tableId, sortObj, onSorted) {
  const table = document.getElementById(tableId);
  if (!table) return;
  table.querySelectorAll("th.sortable").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.sort;
      if (sortObj.key === key) {
        sortObj.dir = sortObj.dir === "desc" ? "asc" : "desc";
      } else {
        sortObj.key = key;
        sortObj.dir = "desc";
      }
      onSorted();
    });
  });
}

function renderStatusHeader(errorMsg = null) {
  const meta = state.latest?.meta || {};
  const sources = meta.sources || {};
  const metaLine = document.getElementById("meta-line");
  const pill = document.getElementById("global-status-pill");
  const alertBar = document.getElementById("alert-bar");
  const alertMsg = document.getElementById("alert-msg");
  const alertDot = document.getElementById("alert-dot");

  const absTs = fmtAbsTime(meta.generated_at);
  const relTs = fmtRelTime(meta.generated_at);
  if (metaLine) {
    metaLine.textContent = `最新交易日 ${meta.trade_date || "—"} · 更新于 ${relTs}`;
    metaLine.title = `绝对时间：${absTs}`;
  }

  // Worst-of-all global status pill
  if (pill) {
    if (!state.latest) {
      pill.textContent = "加载失败";
      pill.className = "status-pill status-missing";
    } else if (state.isOfflineBundle) {
      pill.textContent = "离线快照";
      pill.className = "status-pill status-degraded";
    } else if (meta.global_status === "ok" && !meta.is_demo_seed) {
      pill.textContent = "全部正常";
      pill.className = "status-pill status-ok";
    } else if (meta.global_status === "degraded") {
      pill.textContent = "部分降级";
      pill.className = "status-pill status-degraded";
    } else {
      pill.textContent = "数据暂缺";
      pill.className = "status-pill status-missing";
    }
  }

  // Alert banner whenever offline, degraded, demo, or error
  if (alertBar && alertMsg && alertDot) {
    if (!state.latest) {
      alertBar.className = "alert-bar error";
      alertDot.className = "status-dot dot-err";
      alertMsg.textContent = `数据加载失败（${errorMsg || "网络异常"}），请点击右侧重试。`;
    } else if (state.isOfflineBundle) {
      alertBar.className = "alert-bar";
      alertDot.className = "status-dot dot-warn";
      alertMsg.textContent = `当前使用离线快照（截至 ${absTs}），在线 JSON 请求失败：${errorMsg || "离线模式"}。`;
    } else if (meta.is_demo_seed || meta.global_status !== "ok") {
      alertBar.className = meta.global_status === "missing" ? "alert-bar error" : "alert-bar";
      alertDot.className = `status-dot ${meta.global_status === "missing" ? "dot-err" : "dot-warn"}`;
      alertMsg.textContent = meta.status_summary || "部分数据源处于降级状态，缺失字段显示为 —。";
    } else {
      alertBar.className = "alert-bar hidden";
    }
  }

  // Per-module status dots
  const setDot = (id, key) => {
    const el = document.getElementById(id);
    const s = sources[key];
    if (!el || !s) return;
    el.className = `src-dot ${sourceDotClass(s.status)}`;
    el.title = `${s.name} · 状态：${s.status} · 截至：${s.as_of || "—"}`;
  };
  setDot("dot-overview-global", "global");
  setDot("dot-overview-bonds", "bonds");
  setDot("dot-overview-dd", "global");
  setDot("dot-etf-chart", "cn_etf");
  setDot("dot-etf-table", "cn_etf");
  setDot("dot-bond-curve", "bonds");
  setDot("dot-global-table", "global");

  // Chart & table footers with exact source + timestamp
  const setFoot = (id, key) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = formatChartFooter(sources[key]);
  };
  setFoot("foot-overview-norm", "global");
  setFoot("foot-overview-yield", "bonds");
  setFoot("foot-overview-dd", "global");
  setFoot("foot-etf-flow", "cn_etf");
  setFoot("foot-etf-table", "cn_etf");
  setFoot("foot-bond-curve", "bonds");
  setFoot("foot-bond-history", "bonds");
  setFoot("foot-global-table", "global");
}

function redrawAllCharts() {
  if (!state.latest || !state.history) return;
  const recs = state.history.records || [];
  renderNormalizedChart(document.getElementById("chart-overview-norm"), recs, state.ranges["overview-norm"]);
  renderYieldHistoryChart(
    document.getElementById("chart-overview-yield"),
    recs,
    state.ranges["overview-yield"],
    state.spreadMode.overview
  );
  renderEtfFlowChart(document.getElementById("chart-etf-flow"), recs, state.ranges["etf-flow"]);
  renderYieldCurveChart(document.getElementById("chart-bond-curve"), state.latest.bonds);
  renderYieldHistoryChart(
    document.getElementById("chart-bond-history"),
    recs,
    state.ranges["bond-history"],
    state.spreadMode.bonds
  );
}

function redrawTables(flash = false) {
  if (!state.latest) return;
  renderEtfTable(state.latest, { ...state.etf, flash });
  renderGlobalTable(state.latest, { ...state.global, flash });
}

async function refreshData(flash = false) {
  const res = await loadMarketData();
  state.latest = res.latest;
  state.history = res.history;
  state.isOfflineBundle = res.isOfflineBundle;

  renderStatusHeader(res.error);
  if (!state.latest) return;

  renderTickerStrip(state.latest);
  renderOverviewKpis(state.latest);
  renderDrawdownBars(state.latest);
  renderBondSection(state.latest);
  renderMethodSources(state.latest);
  redrawTables(flash);
  redrawAllCharts();
}

document.addEventListener("DOMContentLoaded", () => {
  initPreferences();
  initTabs();
  initDisclaimerModal();
  initControls();
  initCalculator();
  refreshData(false);
});
