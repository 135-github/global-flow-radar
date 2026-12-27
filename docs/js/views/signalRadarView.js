/**
 * Global Flow Radar V12.0 — Rule-Based Opportunity, Price-Level & 5Y Evidence Radar View
 * Lazy-loaded via ES dynamic import() when opening #/tab/radar.
 * Zero CDN, pure SVG price-zone ladder, 1-click local price alerts, staggered tranche planner,
 * and forward-only 5-year historical event-study evidence.
 */

import { loadMacroData, loadPositioningData, loadSymbolHistory } from "../data.js";
import { escHtml, fmtNum, fmtSigned, getShortName, valClass } from "../format.js";
import { lookupRtQuote } from "../components.js";
import {
  RADAR_PRESETS,
  RADAR_STORAGE_KEY,
  TRANCHE_STYLES,
  buildTranchePlan,
  resolveRules,
  runSetupEventStudy,
  scanAllInstruments,
} from "../signalScanner.js";
import { buildRegimeValidityHtml, evaluateBacktestRegimeValidity } from "../regimeValidity.js";

function loadRadarPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(RADAR_STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") return {
      ...raw,
      budget: Number.isFinite(raw.budget) && raw.budget >= 100 ? raw.budget : 10000,
      trancheStyle: Object.hasOwn(TRANCHE_STYLES, raw.trancheStyle) ? raw.trancheStyle : "pyramid",
    };
  } catch (_) {}
  return { presetId: "balanced", budget: 10000, trancheStyle: "pyramid" };
}

function saveRadarPrefs(prefs) {
  try {
    localStorage.setItem(RADAR_STORAGE_KEY, JSON.stringify(prefs));
  } catch (_) {}
}

function loadHeldSymbolSet() {
  const held = new Set();
  try {
    const lots = JSON.parse(localStorage.getItem("gfr_wealth_lots_v1") || "[]");
    if (Array.isArray(lots)) {
      // Only treat symbols with positive net open shares (buy/reinvest - sell > 0) as currently held
      const netShares = new Map();
      for (const tx of lots) {
        const key = String(tx?.symbol || tx?.assetKey || "").trim().toUpperCase();
        if (!key) continue;
        const sh = Number(tx?.shares) || 0;
        if (tx?.type === "buy" || tx?.type === "reinvest") {
          netShares.set(key, (netShares.get(key) || 0) + sh);
        } else if (tx?.type === "sell") {
          netShares.set(key, (netShares.get(key) || 0) - sh);
        }
      }
      for (const [k, qty] of netShares.entries()) {
        if (qty > 1e-6) held.add(k);
      }
    }
    const pf = JSON.parse(localStorage.getItem("gfr_portfolio_v1") || "[]");
    if (Array.isArray(pf)) {
      for (const h of pf) {
        const sym = String(h?.symbolId || h?.id || "").trim().toUpperCase();
        if (sym && Number(h?.shares || h?.amount || 0) > 0) held.add(sym);
      }
    }
  } catch (_) {}
  return held;
}

function statusPillHtml(row) {
  const clsMap = {
    strong: "v12-pill-strong",
    entry: "v12-pill-entry",
    trend: "v12-pill-trend",
    overheat: "v12-pill-overheat",
    neutral: "v12-pill-neutral",
  };
  const cls = clsMap[row.statusTone] || "v12-pill-neutral";
  return `<span class="v12-status-pill ${cls}">${escHtml(row.statusLabel)}</span>`;
}

/**
 * Pure SVG horizontal price-zone ladder showing Tier 3 -> Tier 2 -> Tier 1 -> Current -> Overheat.
 */
export function buildPriceLadderSvg(ladder) {
  if (!ladder?.tier3 || !ladder?.overheat || !ladder.currentPrice) {
    return `<div class="chart-empty">暂无可用价格阶梯数据</div>`;
  }
  const d = ladder.digits ?? 2;
  const pts = [
    { key: "t3", label: "三档深度位", price: ladder.tier3.price, color: "var(--st-ok)" },
    { key: "t2", label: "二档中度位", price: ladder.tier2.price, color: "var(--st-ok)" },
    { key: "t1", label: "一档轻度位", price: ladder.tier1.price, color: "var(--st-info)" },
    { key: "oh", label: "过热警戒位", price: ladder.overheat.price, color: "var(--st-err)" },
  ];
  const allPrices = [...pts.map((p) => p.price), ladder.currentPrice];
  const rawMin = Math.min(...allPrices);
  const rawMax = Math.max(...allPrices);
  const span = Math.max(rawMax - rawMin, ladder.currentPrice * 0.04, 0.001);
  const minP = rawMin - span * 0.1;
  const maxP = rawMax + span * 0.1;

  const W = 720;
  const H = 110;
  const padL = 54;
  const padR = 54;
  const xOf = (p) => padL + ((p - minP) / (maxP - minP)) * (W - padL - padR);

  const trackY = 52;
  const curX = xOf(ladder.currentPrice);
  const t3X = xOf(ladder.tier3.price);
  const t1X = xOf(ladder.tier1.price);
  const ohX = xOf(ladder.overheat.price);

  const markers = pts
    .map((p, idx) => {
      const x = xOf(p.price);
      const tx = Math.max(58, Math.min(W - 58, x));
      const labelY = idx % 2 === 0 ? 84 : 100;
      return `<g>
        <line x1="${x.toFixed(1)}" y1="${trackY - 8}" x2="${x.toFixed(1)}" y2="${trackY + 12}" stroke="${p.color}" stroke-width="2" />
        <circle cx="${x.toFixed(1)}" cy="${trackY}" r="4.2" fill="${p.color}" />
        <text x="${tx.toFixed(1)}" y="${labelY}" text-anchor="middle" fill="var(--text-sec)" font-size="10.5">${escHtml(p.label)} ${p.price.toFixed(d)}</text>
      </g>`;
    })
    .join("");

  return `<svg class="v12-ladder-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="客观价格触发阶梯标尺">
    <rect x="${padL}" y="${trackY - 4}" width="${W - padL - padR}" height="8" rx="4" fill="var(--border)" opacity="0.6" />
    <rect x="${Math.min(t3X, t1X).toFixed(1)}" y="${trackY - 4}" width="${Math.max(4, Math.abs(t1X - t3X)).toFixed(1)}" height="8" rx="4" fill="var(--st-ok)" opacity="0.28" />
    <rect x="${ohX.toFixed(1)}" y="${trackY - 4}" width="${Math.max(4, W - padR - ohX).toFixed(1)}" height="8" rx="4" fill="var(--st-err)" opacity="0.24" />
    ${markers}
    <g>
      <polygon points="${curX.toFixed(1)},${trackY - 10} ${(curX - 6).toFixed(1)},${trackY - 20} ${(curX + 6).toFixed(1)},${trackY - 20}" fill="var(--accent)" />
      <rect x="${Math.max(8, Math.min(W - 124, curX - 58)).toFixed(1)}" y="4" width="116" height="22" rx="5" fill="var(--btn-primary-bg)" />
      <text x="${Math.max(66, Math.min(W - 66, curX)).toFixed(1)}" y="19" text-anchor="middle" fill="var(--btn-primary-ink)" font-size="11.5" font-weight="700">当前 ${ladder.currentPrice.toFixed(d)}</text>
    </g>
  </svg>`;
}

/**
 * Pure HTML renderer for the 5-year historical event-study backtest section.
 */
export function buildEventStudyHtml(study) {
  if (!study) {
    return `<div class="chart-empty">正在加载 5 年历史日线并计算历史同类条件胜率...</div>`;
  }
  if (!study.triggerCount) {
    return `<div class="v12-study-empty">近 5 年历史日线中，未出现同时满足「${escHtml(study.modeLabel)}」的触发样本（说明当前阈值对该标的较严格，可适当放宽上方门槛查看历史统计）。</div>`;
  }

  const card = (title, h) => {
    if (!h) {
      return `<div class="v12-horizon-card"><div class="v12-h-lbl">${escHtml(title)}</div><div class="v12-h-val muted">—</div><div class="v12-h-sub">样本不足</div></div>`;
    }
    return `<div class="v12-horizon-card">
      <div class="v12-h-lbl">${escHtml(title)}（样本 ${h.n} 次）</div>
      <div class="v12-h-val ${h.winRatePct >= 60 ? "val-up" : h.winRatePct <= 40 ? "val-down" : ""}">正收益占比 ${h.winRatePct.toFixed(1)}%</div>
      <div class="v12-h-sub">中位数 <strong class="${valClass(h.medianPct)}">${fmtSigned(h.medianPct, 2, "%")}</strong> · 均值 ${fmtSigned(h.avgPct, 2, "%")}</div>
    </div>`;
  };

  const rowsHtml = (study.recentEvents || [])
    .map(
      (ev) => `<tr>
      <td class="mono">${escHtml(ev.date)}</td>
      <td class="num">${ev.close ?? "—"}</td>
      <td class="num">${ev.rsi != null ? ev.rsi.toFixed(1) : "—"}</td>
      <td class="num val-down">${ev.ddPct != null ? ev.ddPct.toFixed(1) + "%" : "—"}</td>
      <td class="num ${valClass(ev.ret20)}">${ev.ret20 != null ? fmtSigned(ev.ret20, 2, "%") : "—"}</td>
      <td class="num ${valClass(ev.ret60)}">${ev.ret60 != null ? fmtSigned(ev.ret60, 2, "%") : "—"}</td>
      <td class="num ${valClass(ev.ret120)}">${ev.ret120 != null ? fmtSigned(ev.ret120, 2, "%") : "—"}</td>
      <td class="num val-down">${ev.maxDd60 != null ? ev.maxDd60.toFixed(2) + "%" : "—"}</td>
    </tr>`
    )
    .join("");

  return `
    <div class="v12-study-meta">
      <span>检验条件：<strong>${escHtml(study.modeLabel)}</strong>（20 个交易日冷却去重，零未来函数）</span>
      <span>近 5 年共触发 <strong>${study.triggerCount}</strong> 次${study.lowSample ? ' <em class="v12-warn-txt">（样本少于 3 次，仅供参考）</em>' : ""}</span>
      <span>60 日最大继续回撤中位数（有效样本 ${study.ddSampleCount ?? 0} 次）<strong class="val-down">${study.medianMaxDd60Pct != null ? study.medianMaxDd60Pct.toFixed(2) + "%" : "—"}</strong></span>
    </div>
    <div class="v12-horizon-grid">
      ${card("触发后 20 个交易日（约1月）", study.horizons.d20)}
      ${card("触发后 60 个交易日（约3月）", study.horizons.d60)}
      ${card("触发后 120 个交易日（约6月）", study.horizons.d120)}
    </div>
    <div class="table-wrap" style="margin-top:10px">
      <table class="data-table compact-table">
        <thead>
          <tr>
            <th>历史触发日</th>
            <th class="num">当日收盘</th>
            <th class="num">RSI(14)</th>
            <th class="num">当时52周回撤</th>
            <th class="num">20日后</th>
            <th class="num">60日后</th>
            <th class="num">120日后</th>
            <th class="num">60日内最深回撤</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>`;
}

/**
 * Pure HTML renderer for the scan matrix table body.
 */
export function buildRadarTableHtml(rows, selectedId) {
  if (!rows?.length) {
    return `<tr><td colspan="10" class="muted" style="text-align:center;padding:20px">当前筛选条件下暂无匹配标的，可切换筛选标签或放宽条件阈值。</td></tr>`;
  }
  return rows
    .map((r) => {
      const sel = r.id === selectedId ? "v12-row-selected" : "";
      const tags = [
        r.isHeld ? `<span class="v12-tag v12-tag-held">已持有</span>` : "",
        r.isWatched ? `<span class="v12-tag v12-tag-watch">自选</span>` : "",
        r.qdiiHighPremium ? `<span class="v12-tag v13-tag-prem">溢价 +${r.qdiiPremiumPct.toFixed(1)}%</span>` : "",
      ].join("");
      const t1 = r.ladder?.tier1;
      const t1Html = t1
        ? `<span class="mono">${t1.price.toFixed(r.ladder.digits)}</span> <small class="${t1.reached ? "val-up" : "muted"}">(${t1.reached ? "已触及" : fmtSigned(t1.gapPct, 1, "%")})</small>`
        : "—";
      const d = r.price != null && r.price < 20 ? 3 : 2;
      return `<tr class="v12-scan-row ${sel}" data-radar-sym="${escHtml(r.id)}">
        <td>
          <div class="v12-sym-cell">
            <strong>${escHtml(getShortName(r.id, r.name))}</strong>
            <span class="cell-code">${escHtml(r.id)}</span>
            ${tags}
          </div>
          <div class="muted" style="font-size:11px">${escHtml(r.bucketLabel)}</div>
        </td>
        <td>${statusPillHtml(r)}</td>
        <td class="num">
          <div>${r.price != null ? fmtNum(r.price, d) : "—"}</div>
          <small class="${valClass(r.changePct)}">${r.changePct != null ? fmtSigned(r.changePct, 2, "%") : "—"}</small>
        </td>
        <td class="num ${r.dd52wPct != null && r.dd52wPct <= -8 ? "val-up" : ""}">${r.dd52wPct != null ? r.dd52wPct.toFixed(1) + "%" : "—"}</td>
        <td class="num">${r.rsi14 != null ? r.rsi14.toFixed(1) : "—"}</td>
        <td class="num">${r.pct3y != null ? r.pct3y.toFixed(0) + "%" : "—"}</td>
        <td class="num">${t1Html}</td>
        <td class="num"><strong>${r.entryMetCount}</strong>/4</td>
        <td class="num">
          <div class="v12-score-bar" title="低位/支撑分 ${r.opportunityScore} · 过热分 ${r.overheatScore}">
            <span class="v12-score-num">${r.opportunityScore}</span>
            <span class="v12-score-track"><i style="width:${r.opportunityScore}%"></i></span>
          </div>
        </td>
        <td class="num">
          <button class="ctrl-btn btn-xs" type="button" data-radar-inspect="${escHtml(r.id)}">诊断</button>
        </td>
      </tr>`;
    })
    .join("");
}

export function initSignalRadarView(deps = {}) {
  const root = document.getElementById("panel-radar");
  if (!root) return { activate() {}, reset() {}, refresh() {}, selectSymbol() {} };

  let prefs = loadRadarPrefs();
  let filterBucket = "investable";
  let searchQuery = "";
  let selectedId = null;
  let studyModeOverride = null;
  let loadedBatchId = null;
  let seriesCache = {};
  let macroCache = null;
  let positioningCache = null;
  let scanSeq = 0;
  let lastScan = null;
  let hydrated = false;
  const techCache = new WeakMap();
  const studyCache = new WeakMap();
  let renderedScan = null;
  let scanRows = new Map();
  let visibleIds = "";

  function studyFor(bars, mode, rules, row) {
    if (!bars) return null;
    const key = JSON.stringify([row.id, mode, rules]);
    const cached = studyCache.get(bars);
    if (cached?.key === key) return cached.study;
    const study = runSetupEventStudy(bars, mode, rules, row);
    studyCache.set(bars, {key, study});
    return study;
  }
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  function showToast(msg, isWarn = false) {
    const el = $("v12-radar-toast");
    if (!el) return;
    el.textContent = msg;
    el.className = `v9-alert-banner ${isWarn ? "v9-alert-warn" : "v9-alert-ok"}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 4000);
  }

  function syncRuleInputs() {
    const r = resolveRules(prefs);
    const setVal = (id, v) => {
      const el = $(id);
      if (el) el.value = String(v);
    };
    setVal("v12-rule-dd", r.ddMin);
    setVal("v12-rule-rsi", r.rsiMax);
    setVal("v12-rule-vegas", r.vegasBandPct);
    setVal("v12-rule-temp", r.tempMax);
    setVal("v12-rule-oh-rsi", r.overheatRsi);
    setVal("v12-rule-oh-ma250", r.overheatMa250Pct);
    setVal("v12-tranche-budget", prefs.budget || 10000);
    setVal("v12-tranche-style", prefs.trancheStyle || "pyramid");

    root.querySelectorAll("[data-v12-preset]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.v12Preset === r.presetId);
    });
  }

  function getFilteredRows(allRows) {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter((r) => {
      if (filterBucket === "investable" && r.isMacroRef) return false;
      if (filterBucket === "watch" && !r.isWatched) return false;
      if (filterBucket === "held" && !r.isHeld) return false;
      if (filterBucket === "triggered" && !["resonance_entry", "dip_entry", "trend_entry"].includes(r.statusId)) return false;
      if (filterBucket === "overheat" && r.statusId !== "overheat_alert") return false;
      if (["cn_eq", "sector", "us_eq", "hk_eq", "qdii", "gold_cmd", "bond"].includes(filterBucket) && r.bucket !== filterBucket) return false;
      if (q) {
        const hay = `${r.id} ${r.name} ${r.bucketLabel} ${r.statusLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderSpotlight(row) {
    const box = $("v12-spotlight");
    if (!box) return;
    if (!row) {
      box.innerHTML = `<div class="chart-empty">没有符合当前条件的标的，请调整分组或搜索词。</div>`;
      return;
    }

    const editing = document.activeElement?.id === "v12-tranche-budget" ? document.activeElement : null;
    const rules = resolveRules(prefs);
    const activeStudyMode = studyModeOverride || rules.eventMode;
    const bars = seriesCache[row.id] || null;
    const unavailable = hydrated && !row.hasDeepBars;
    const study = studyFor(bars, activeStudyMode, rules, row);
    const validity = evaluateBacktestRegimeValidity({
      item: row,
      bars,
      latest: deps.getLatest?.(),
      macro: macroCache,
      positioning: positioningCache,
      backtestYears: 5,
    });
    const ladder = row.ladder;
    const d = ladder?.digits ?? 2;

    const checksHtml = row.checks
      .map(
        (c) => `<div class="v12-check-item ${c.met ? (c.direction === "overheat" ? "is-warn" : "is-hit") : ""}">
          <div class="v12-check-top">
            <strong>${escHtml(c.label)}</strong>
            <span class="v12-check-badge">${c.met ? (c.direction === "overheat" ? "已触发警示" : "已满足") : "未触发"}</span>
          </div>
          <div class="v12-check-actual">${escHtml(c.actualText)}</div>
          <div class="v12-check-rule muted">规则：${escHtml(c.ruleText)}</div>
        </div>`
      )
      .join("");

    const levelRows = ladder
      ? [ladder.tier1, ladder.tier2, ladder.tier3, ladder.overheat]
          .map((lv) => {
            const op = lv.isOverheat ? ">=" : "<=";
            return `<tr class="${lv.reached ? "v12-lvl-reached" : ""}">
              <td><strong>${escHtml(lv.label)}</strong></td>
              <td class="num mono"><strong>${lv.price.toFixed(d)}</strong></td>
              <td>${escHtml(lv.basis)}</td>
              <td class="num ${lv.isOverheat ? "val-down" : lv.reached ? "val-up" : ""}">${lv.reached ? "已进入区间" : fmtSigned(lv.gapPct, 2, "%")}</td>
              <td class="num">
                <button class="ctrl-btn btn-xs" type="button" data-v12-alert-sym="${escHtml(row.id)}" data-v12-alert-op="${op}" data-v12-alert-val="${lv.price}">设为到价提醒</button>
              </td>
            </tr>`;
          })
          .join("")
      : "";

    const studyLine = study?.horizons?.d60
      ? `历史共触发 ${study.triggerCount} 次。满 60 个交易日且数据有效的 ${study.horizons.d60.n} 次中，正收益占比 ${study.horizons.d60.winRatePct.toFixed(1)}%，收益中位数 ${fmtSigned(study.horizons.d60.medianPct, 2, "%")}。` +
        (study.ddSampleCount ? `同期最大继续回撤中位数为 ${study.medianMaxDd60Pct.toFixed(2)}%（${study.ddSampleCount} 次）。` : "")
      : unavailable ? "日线数据暂缺，无法进行历史检验。"
      : bars ? `共触发 ${study?.triggerCount || 0} 次，尚无可用的完整 60 个交易日样本。`
      : "正在载入历史日线…";

    const modeBtns = [
      ["balanced", "综合回调/回踩"],
      ["dip", "深跌左侧"],
      ["trend", "趋势回踩"],
      ["overheat", "高位过热"],
    ]
      .map(
        ([m, lbl]) =>
          `<button class="range-btn ${activeStudyMode === m ? "active" : ""}" type="button" data-v12-study-mode="${m}">${lbl}</button>`
      )
      .join("");

    box.innerHTML = `
      <div class="v12-spot-head">
        <div>
          <div class="v12-spot-title-row">
            <h3>${escHtml(row.name)} <span class="cell-code">${escHtml(row.id)}</span></h3>
            ${statusPillHtml(row)}
            ${row.isHeld ? `<span class="v12-tag v12-tag-held">财富OS已持有</span>` : ""}
          </div>
          <p class="card-sub">${escHtml(row.bucketLabel)} · 客观支撑/低位分 <strong>${row.opportunityScore}/100</strong> · 过热分 <strong>${row.overheatScore}/100</strong>${row.tech?.asOf ? ` · 日线截至 ${escHtml(row.tech.asOf)}` : ""}</p>
        </div>
        <div class="v12-spot-actions">
          <a class="ctrl-btn btn-xs" href="#/symbol/${encodeURIComponent(row.id)}">查看交互式 K 线 &rarr;</a>
          <button class="ctrl-btn btn-xs" type="button" data-v12-watch="${escHtml(row.id)}">${row.isWatched ? "移出自选" : "加入自选"}</button>
          <button class="ctrl-btn btn-xs" type="button" data-v12-share="${escHtml(row.id)}">复制链接</button>
        </div>
      </div>

      <div class="v12-plain-box">
        <div class="v12-plain-lbl">三句话看懂当前位置</div>
        <ol class="v12-plain-list">
          <li>${escHtml(row.summaryLines[0])}</li>
          <li>${escHtml(row.summaryLines[1])}</li>
          <li>${escHtml(studyLine)}</li>
        </ol>
      </div>

      <div class="v12-sec-title">1. 六项客观条件核对</div>
      <div class="v12-checks-grid">${checksHtml}</div>

      <div class="v12-sec-title">2. 精确价格触发阶梯（支持一键设本机提醒）</div>
      <div class="v12-ladder-wrap">${buildPriceLadderSvg(ladder)}</div>
      <div class="table-wrap">
        <table class="data-table compact-table">
          <thead>
            <tr>
              <th>客观观察阶梯</th>
              <th class="num">精确参考价</th>
              <th>客观计算依据</th>
              <th class="num">距当前价</th>
              <th class="num">本地提醒</th>
            </tr>
          </thead>
          <tbody>${levelRows}</tbody>
        </table>
      </div>

      <div class="v12-sec-title">3. 分批预算试算</div>
      <div class="v12-tranche-bar">
        <label class="ind-param-field">
          <span>拟分批预算（按标的计价币种）</span>
          <input class="num-input" id="v12-tranche-budget" type="number" min="100" required step="0.01" value="${prefs.budget || 10000}" />
        </label>
        <label class="ind-param-field">
          <span>分批节奏模板</span>
          <select class="ctrl-select" id="v12-tranche-style">
            ${Object.values(TRANCHE_STYLES)
              .map((s) => `<option value="${s.id}" ${s.id === (prefs.trancheStyle || "pyramid") ? "selected" : ""}>${escHtml(s.label)}</option>`)
              .join("")}
          </select>
        </label>
        <div class="v12-tranche-summary">
          <div id="v12-tranche-avg" aria-live="polite"></div>
          <button class="ctrl-btn btn-xs active" type="button" id="btn-v12-alert-all" data-v12-alert-all="${escHtml(row.id)}">一键将一/二/三档全设为到价提醒</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table compact-table">
          <thead>
            <tr><th>阶梯与技术依据</th><th class="num">触发价格</th><th class="num">比例</th><th class="num">对应预算</th><th class="num">估算份数</th></tr>
          </thead>
          <tbody id="v12-tranche-tbody"></tbody>
        </table>
      </div>

      <div class="v12-study-head">
        <div class="v12-sec-title" style="margin:0">4. 近 5 年历史同类条件胜率</div>
        <div class="range-group">${modeBtns}</div>
      </div>
      ${buildRegimeValidityHtml(validity, { compact: true })}
      <div id="v12-study-body">${unavailable ? "历史数据暂缺，可在顶部重试。" : buildEventStudyHtml(study)}</div>
    `;
    if (editing) {
      const input = $("v12-tranche-budget");
      input.value = editing.value;
      input.focus({ preventScroll: true });
    }
    updateTrancheOnly();
  }

  function renderAll() {
    const latest = deps.getLatest?.();
    const catalogMap = deps.getCatalog?.();
    if (!latest || !catalogMap?.size) return;

    const rtQuotes = deps.getRtQuotes?.() || {};
    const watchIds = new Set(deps.getWatchlist?.() || []);
    const heldIds = loadHeldSymbolSet();
    const items = Array.from(catalogMap.values(), (it) => {
      const rt = lookupRtQuote(it, rtQuotes);
      return rt?.price > 0 ? { ...it, _livePrice: rt.price, price: rt.price, change_pct: rt.changePct ?? it.change_pct } : it;
    });
    lastScan = scanAllInstruments(items, seriesCache, {
      latest, macro: macroCache, positioning: positioningCache, heldIds, watchIds, techCache,
    }, prefs);
    const { summary } = lastScan;

    // Update top KPIs
    const setTxt = (id, t) => {
      const el = $(id);
      if (el) el.textContent = t;
    };
    setTxt("v12-kpi-entry", `${summary.entryCount} 只`);
    setTxt("v12-kpi-resonance", `${summary.resonanceCount} 只`);
    setTxt("v12-kpi-overheat", `${summary.overheatCount} 只`);
    setTxt("v12-kpi-neutral", `${summary.neutralCount} 只`);

    const total = lastScan.results.length;
    const count = `${summary.deepCount}/${total}`;
    const missing = summary.deepCount < total;
    setTxt("v12-scan-progress", !missing ? `日线扫描完成 · ${count} 只`
      : hydrated ? `已扫描 ${count} 只 · 其余日线缺失或不足，暂用快照`
      : `正在补全历史日线 · ${count} 只`);
    $("v12-retry").hidden = !hydrated || !missing;
    renderResults(true);
  }

  function renderResults(force = false) {
    if (!lastScan) return;
    const filtered = getFilteredRows(lastScan.results);
    const row = filtered.find(r => r.id === selectedId) ?? filtered[0];
    const nextId = row?.id ?? null;
    if (nextId !== selectedId) {
      studyModeOverride = null;
      selectedId = nextId;
      force = true;
    }
    const body = $("v12-radar-tbody");
    if (renderedScan !== lastScan) {
      const template = document.createElement("tbody");
      template.innerHTML = buildRadarTableHtml(lastScan.results, selectedId);
      scanRows = new Map(Array.from(template.rows, tr => [tr.dataset.radarSym, tr]));
      renderedScan = lastScan;
      visibleIds = null;
    }
    const ids = filtered.map(r => r.id).join(",");
    if (ids !== visibleIds) {
      if (filtered.length) body.replaceChildren(...filtered.map(r => scanRows.get(r.id)));
      else body.innerHTML = buildRadarTableHtml([], null);
      visibleIds = ids;
    }
    for (const [id,tr] of scanRows) tr.classList.toggle("v12-row-selected", id === selectedId);
    if (force) renderSpotlight(row);
  }

  function focusSymbol(sym) {
    if (!sym) return;
    searchQuery = $("v12-radar-search").value = "";
    filterBucket = "all";
    root.querySelectorAll("[data-v12-bucket]").forEach(c => c.classList.toggle("active", c.dataset.v12Bucket === "all"));
    selectedId = sym;
    studyModeOverride = null;
  }

  async function runDeepHydration() {
    const latest = deps.getLatest?.();
    const catalogMap = deps.getCatalog?.();
    if (!latest || !catalogMap?.size) return;

    const batchId = latest.batch_id || "default";
    if (loadedBatchId !== batchId) {
      loadedBatchId = batchId;
      seriesCache = {};
      macroCache = null;
      positioningCache = null;
    }

    const seq = ++scanSeq;
    const missing = Array.from(catalogMap.keys()).filter(id => !seriesCache[id]);
    hydrated = !missing.length;
    renderAll();
    Promise.all([loadMacroData(), loadPositioningData()]).then(([m, p]) => {
      if (seq !== scanSeq || (m === macroCache && p === positioningCache)) return;
      macroCache = m;
      positioningCache = p;
      renderAll();
    }).catch(() => {});

    // Start the selected history with the first batch, never wait for it before starting the others.
    if (missing.includes(selectedId)) missing.unshift(...missing.splice(missing.indexOf(selectedId), 1));
    for (let i = 0; i < missing.length; i += 8) {
      const chunk = missing.slice(i, i + 8);
      const data = await Promise.all(chunk.map(id => loadSymbolHistory(id).catch(() => null)));
      if (seq !== scanSeq) return;
      data.forEach((hist, j) => {
        if (hist?.bars?.length >= 25) seriesCache[chunk[j]] = hist.bars;
      });
      hydrated = i + 8 >= missing.length;
      renderAll();
    }
  }

  // Bind UI interactions once
  root.addEventListener("click", (e) => {
    if (e.target.id === "v12-retry") return runDeepHydration();
    const presetBtn = e.target.closest("[data-v12-preset]");
    if (presetBtn) {
      const pid = presetBtn.dataset.v12Preset;
      const p = RADAR_PRESETS[pid];
      if (p) {
        prefs = {
          ...prefs,
          presetId: pid,
          ddMin: p.ddMin,
          rsiMax: p.rsiMax,
          vegasBandPct: p.vegasBandPct,
          tempMax: p.tempMax,
          overheatRsi: p.overheatRsi,
          overheatMa250Pct: p.overheatMa250Pct,
        };
        studyModeOverride = null;
        saveRadarPrefs(prefs);
        syncRuleInputs();
        renderAll();
      }
      return;
    }

    const filterChip = e.target.closest("[data-v12-bucket]");
    if (filterChip) {
      filterBucket = filterChip.dataset.v12Bucket;
      root.querySelectorAll("[data-v12-bucket]").forEach((c) => c.classList.toggle("active", c === filterChip));
      renderResults();
      return;
    }

    const inspectBtn = e.target.closest("[data-radar-inspect]");
    const scanRow = e.target.closest("[data-radar-sym]");
    if (inspectBtn || scanRow) {
      const sym = inspectBtn?.dataset.radarInspect || scanRow?.dataset.radarSym;
      if (sym && sym !== selectedId) {
        selectedId = sym;
        studyModeOverride = null;
        renderResults(true);
        if (!seriesCache[sym]) {
          const seq = scanSeq;
          loadSymbolHistory(sym)
            .then((d) => {
              if (seq === scanSeq && d?.bars?.length >= 25) {
                seriesCache[sym] = d.bars;
                renderAll();
              }
            })
            .catch(() => {});
        }
        if (inspectBtn) {
          $("v12-spotlight")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }
      return;
    }

    const studyBtn = e.target.closest("[data-v12-study-mode]");
    if (studyBtn) {
      studyModeOverride = studyBtn.dataset.v12StudyMode;
      renderResults(true);
      return;
    }

    const alertBtn = e.target.closest("[data-v12-alert-sym]");
    if (alertBtn) {
      const sym = alertBtn.dataset.v12AlertSym;
      const op = alertBtn.dataset.v12AlertOp;
      const val = Number(alertBtn.dataset.v12AlertVal);
      if (sym && Number.isFinite(val)) {
        deps.onAddAlert?.({ symbol: sym, op, value: val, triggered: false });
        showToast(`已添加本地到价提醒：${sym} ${op} ${val}（盘中实时触及自动提醒，可在右侧提醒栏管理）`);
      }
      return;
    }

    const alertAllBtn = e.target.closest("[data-v12-alert-all]");
    if (alertAllBtn && lastScan) {
      const sym = alertAllBtn.dataset.v12AlertAll;
      const row = lastScan.results.find((r) => r.id === sym);
      if (row?.ladder) {
        const results = [row.ladder.tier1, row.ladder.tier2, row.ladder.tier3].map(lv =>
          deps.onAddAlert?.({ symbol:sym, op:"<=", value:lv.price, triggered:false }));
        const added = results.filter(r=>r?.rule);
        const warnings = new Set(results.map(r=>r?.error).filter(Boolean));
        if (added.some(r=>!r.persisted)) warnings.add("部分提醒仅本次打开有效。");
        showToast(`${sym} 新增 ${added.length} 条本地提醒。${[...warnings].join("")}`);
      }
      return;
    }

    const watchBtn = e.target.closest("[data-v12-watch]");
    if (watchBtn) {
      deps.onToggleWatch?.(watchBtn.dataset.v12Watch);
      renderAll();
      return;
    }

    const shareBtn = e.target.closest("[data-v12-share]");
    if (shareBtn) {
      const sym = shareBtn.dataset.v12Share;
      const url = `${window.location.origin}${window.location.pathname}#/tab/radar?sym=${encodeURIComponent(sym)}`;
      navigator.clipboard?.writeText(url).then(() => showToast(`已复制 ${sym} 条件诊断直达链接`)).catch(() => {});
    }
  });

  function updateTrancheOnly() {
    if (!lastScan || !selectedId) return;
    const row = lastScan.results.find((r) => r.id === selectedId);
    if (!row?.ladder) return;
    if (!$("v12-tranche-budget").validity.valid) {
      $("v12-tranche-avg").textContent = "请输入至少 100 的金额，最多保留两位小数。";
      $("v12-tranche-tbody").replaceChildren();
      return;
    }
    const tranche = buildTranchePlan(row.ladder, prefs.budget || 10000, prefs.trancheStyle || "pyramid");
    const d = row.ladder.digits ?? 2;
    const avgEl = $("v12-tranche-avg");
    if (avgEl && tranche) {
      avgEl.innerHTML = `模拟综合均价 <strong class="mono">${tranche.avgCost != null ? tranche.avgCost.toFixed(d) : "—"}</strong> · 相对现价 ${tranche.avgDiscountPct != null ? fmtSigned(tranche.avgDiscountPct, 2, "%") : "—"}`;
    }
    const tb = $("v12-tranche-tbody");
    if (tb && tranche) {
      tb.innerHTML = tranche.rows
        .map(
          (tr) => `<tr>
          <td><strong>${escHtml(tr.label)}</strong> <span class="muted">(${escHtml(tr.basis)})</span></td>
          <td class="num mono">${tr.price.toFixed(d)}</td>
          <td class="num">${tr.weightPct}%</td>
          <td class="num mono">${fmtNum(tr.amount, 2)}</td>
          <td class="num mono">${fmtNum(tr.estShares, 2)}</td>
        </tr>`
        )
        .join("");
    }
  }

  root.addEventListener("input", (e) => {
    if (e.target.id === "v12-radar-search") {
      searchQuery = e.target.value;
      renderResults();
    } else if (e.target.id === "v12-tranche-budget") {
      const v = Number(e.target.value);
      if (e.target.validity.valid) {
        prefs.budget = v;
        saveRadarPrefs(prefs);
      }
      updateTrancheOnly();
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.id === "v12-tranche-style") {
      prefs.trancheStyle = e.target.value;
      saveRadarPrefs(prefs);
      updateTrancheOnly();
    }
  });

  $("btn-v12-apply-rules")?.addEventListener("click", () => {
    for (const el of root.querySelectorAll('input[id^="v12-rule-"]')) {
      el.required = true;
      if (!el.reportValidity()) return;
    }
    prefs = {
      ...prefs,
      ddMin: Number($("v12-rule-dd")?.value),
      rsiMax: Number($("v12-rule-rsi")?.value),
      vegasBandPct: Number($("v12-rule-vegas")?.value),
      tempMax: Number($("v12-rule-temp")?.value),
      overheatRsi: Number($("v12-rule-oh-rsi")?.value),
      overheatMa250Pct: Number($("v12-rule-oh-ma250")?.value),
    };
    saveRadarPrefs(prefs);
    syncRuleInputs();
    renderAll();
    showToast("已应用自定义条件门槛并重新扫描全部标的（保存在本机浏览器）");
  });

  $("btn-v12-reset-rules")?.addEventListener("click", () => {
    const p = RADAR_PRESETS.balanced;
    prefs = { ...p, presetId: "balanced", budget: 10000, trancheStyle: "pyramid" };
    studyModeOverride = null;
    saveRadarPrefs(prefs);
    syncRuleInputs();
    renderAll();
    showToast("已恢复默认稳健回调条件配置");
  });

  syncRuleInputs();

  return {
    activate(symParam = null) {
      focusSymbol(symParam);
      runDeepHydration();
    },
    selectSymbol(sym) {
      if (sym) {
        focusSymbol(sym);
        renderResults(true);
      }
    },
    refresh() {
      renderAll();
    },
    reset() {
      scanSeq++;
      lastScan = null;
      renderedScan = null;
      scanRows.clear();
      loadedBatchId = null;
      seriesCache = {};
      macroCache = null;
      positioningCache = null;
    },
    redrawTheme() {
      renderAll();
    },
  };
}
