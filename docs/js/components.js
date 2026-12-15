/**
 * Global Flow Radar v4 — UI Component Renderers
 */

import {
  badgeHtml,
  escHtml,
  fmtAbsTime,
  fmtArrowChange,
  fmtNum,
  fmtSigned,
  isValidNum,
  sourceDotClass,
  valClass,
} from "./format.js";
import { renderSparklineSvg } from "./charts.js";
import { getOfficialLinks } from "./links.js";

const CALC_STORAGE_KEY = "gfr_calc_v3";

const EQUAL_PRESET = [
  { id: "bond_short", name: "短期利率债 / 现金类", color: "#38BDF8", amount: 0, target: 20 },
  { id: "bond_mid", name: "中长期利率 / 纯债类", color: "#60A5FA", amount: 0, target: 20 },
  { id: "us_eq", name: "海外大盘股票指数", color: "#F6465D", amount: 0, target: 20 },
  { id: "cn_eq", name: "境内大盘 / 红利指数", color: "#0ECB81", amount: 0, target: 20 },
  { id: "gold", name: "黄金 / 避险商品", color: "#F0B90B", amount: 0, target: 20 },
];

const CLASSIC_60_30_10_PRESET = [
  { id: "bond_short", name: "短期利率债 / 现金类", color: "#38BDF8", amount: 0, target: 25 },
  { id: "bond_mid", name: "中长期利率 / 纯债类", color: "#60A5FA", amount: 0, target: 35 },
  { id: "us_eq", name: "海外大盘股票指数", color: "#F6465D", amount: 0, target: 15 },
  { id: "cn_eq", name: "境内大盘 / 红利指数", color: "#0ECB81", amount: 0, target: 15 },
  { id: "gold", name: "黄金 / 避险商品", color: "#F0B90B", amount: 0, target: 10 },
];

export function renderSubNav(activeTab, onAction) {
  const inner = document.getElementById("subnav-inner");
  if (!inner) return;
  const map = {
    overview: [
      { label: "核心指标", target: "overview-kpis" },
      { label: "5因子温度计", target: "sec-temp-gauge" },
      { label: "跨市场对比", target: "sec-ov-norm" },
      { label: "排行与回撤", target: "sec-ov-bottom" },
    ],
    etf: [
      { label: "资金流趋势", target: "sec-etf-chart" },
      { label: "多窗口监测", target: "sec-etf-table" },
      { label: "切至列表视图", action: "etf-list" },
      { label: "切至卡片视图", action: "etf-cards" },
    ],
    bonds: [
      { label: "期限利差", target: "bond-spread-strip" },
      { label: "中美利率曲线", target: "sec-bond-curves" },
      { label: "股债相对强弱", target: "sec-eq-bond" },
      { label: "区间说明", target: "sec-bond-regime" },
    ],
    global: [
      { label: "全部标的", action: "global-all" },
      { label: "美股", action: "global-美股" },
      { label: "港股", action: "global-港股" },
      { label: "商品与外汇", action: "global-商品" },
    ],
    calc: [
      { label: "资产比例试算", target: "sec-calc-main" },
      { label: "情景压力测试沙盒", target: "sec-stress-sandbox" },
      { label: "基础知识备忘", target: "sec-calc-memo" },
    ],
    method: [
      { label: "字段健康状态", target: "method-sources" },
      { label: "中转节点配置", target: "sec-worker-config" },
    ],
  };
  const items = map[activeTab] || [];
  inner.innerHTML =
    `<span class="subnav-label">本页快捷跳转：</span>` +
    items
      .map((it) =>
        it.target
          ? `<button class="subnav-pill" type="button" data-scroll="${escHtml(it.target)}">${escHtml(it.label)}</button>`
          : `<button class="subnav-pill" type="button" data-action="${escHtml(it.action)}">${escHtml(it.label)}</button>`
      )
      .join("");

  inner.querySelectorAll("[data-scroll]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById(btn.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
  inner.querySelectorAll("[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => onAction?.(btn.dataset.action));
  });
}

export function renderTemperatureGauge(latest, activeMarket = "CN") {
  const stage = document.getElementById("temp-gauge-stage");
  const grid = document.getElementById("temp-factors-grid");
  if (!stage) return null;

  const temps = latest?.temperatures || {};
  const t = temps[activeMarket] || temps.CN || temps.US || temps.HK || null;
  if (!t || !isValidNum(t.score)) {
    stage.innerHTML = `<div class="chart-empty">暂无 5 因子位置温度数据，等待行情历史同步。</div>`;
    if (grid) grid.innerHTML = "";
    return null;
  }

  const score = Number(t.score);
  const clamped = Math.max(0, Math.min(100, score));
  const dec = isValidNum(t.price) && Number(t.price) < 20 ? 3 : 2;
  const d1 = isValidNum(t.delta_1d) ? fmtSigned(t.delta_1d, 1) : "—";
  const d20 = isValidNum(t.delta_20d) ? fmtSigned(t.delta_20d, 1) : "—";
  const r20 = isValidNum(t.ret_20d_pct) ? fmtSigned(t.ret_20d_pct, 2, "%") : "—";

  stage.innerHTML = `
    <div class="temp-hero">
      <div class="temp-score-wrap">
        <span class="temp-score-num">${score.toFixed(1)}</span>
        <span class="temp-score-denom">/ 100</span>
        ${badgeHtml(t.zone_label, t.zone_level)}
        <a class="cell-code" href="#/symbol/${encodeURIComponent(t.id)}" title="点击查看标的 5 年 K 线">${escHtml(t.label)} · 收盘 ${fmtNum(t.price, dec)} &#8599;</a>
      </div>
      <div class="temp-meta-chips">
        <span class="temp-chip">较前日<strong class="${valClass(t.delta_1d)}">${d1}</strong></span>
        <span class="temp-chip">较20日前<strong class="${valClass(t.delta_20d)}">${d20}</strong></span>
        <span class="temp-chip">近20日涨跌<strong class="${valClass(t.ret_20d_pct)}">${r20}</strong></span>
        <span class="temp-chip">截至<strong>${escHtml(t.as_of || "—")}</strong></span>
      </div>
    </div>
    <div class="spectrum-wrap" aria-label="0到100市场位置温度标尺">
      <div class="spectrum-bar">
        <div class="spectrum-pin" style="left:${clamped.toFixed(1)}%">
          <span class="spectrum-pin-dot"></span>
        </div>
      </div>
      <div class="spectrum-ticks">
        <span>0 极低</span>
        <span>20 偏低</span>
        <span>40 中性</span>
        <span>65 偏高</span>
        <span>80 高温</span>
        <span>100</span>
      </div>
    </div>`;

  if (grid) {
    grid.innerHTML = (t.factors || [])
      .map(
        (f) => `
        <div class="temp-factor-item">
          <div class="factor-head">
            <strong>${escHtml(f.name)}</strong>
            <span class="muted">权重 ${Number(f.weight_pct).toFixed(0)}%</span>
          </div>
          <div class="factor-raw">${escHtml(f.raw_value)}</div>
          <div class="factor-bar-track"><div class="factor-bar-fill" style="width:${Math.max(0, Math.min(100, Number(f.score))).toFixed(1)}%"></div></div>
          <div class="factor-sub"><span>因子分 ${Number(f.score).toFixed(1)}</span><span>贡献 +${Number(f.contribution).toFixed(1)}</span></div>
        </div>`
      )
      .join("");
  }
  return t;
}

export function renderMarketClockBar(sessions) {
  const el = document.getElementById("market-clock-bar");
  if (!el) return;
  el.innerHTML = sessions
    .map(
      (s) => `
      <div class="clock-item">
        <strong>${escHtml(s.name)}</strong>
        <span>${escHtml(s.localTime)} ${escHtml(s.tz)}</span>
        <span class="clock-state clock-${s.state}">${escHtml(s.label)}</span>
        <span class="muted">${escHtml(s.countdown)}</span>
      </div>`
    )
    .join("");
}

export function lookupRtQuote(item, rtQuotes) {
  if (!item || !rtQuotes) return null;
  if (item.qt && rtQuotes[item.qt]) return rtQuotes[item.qt];
  if (item.symbol && rtQuotes[item.symbol]) return rtQuotes[item.symbol];
  return null;
}

export function renderTickerStrip(catalogMap, latest, rtQuotes) {
  const track = document.getElementById("ticker-track");
  if (!track) return;
  const us10 = (latest?.bonds?.us_curve || []).find((x) => x.tenor === "10Y");
  const cn10 = (latest?.bonds?.cn_curve || []).find((x) => x.tenor === "10Y");

  const ids = ["SPY", "QQQ", "510300", "512890", "HSI", "2800", "3033", "511090", "GLD", "TLT", "BRENT", "DXY", "USDCNY", "VIX"];
  const nodes = [];

  for (const id of ids) {
    const item = catalogMap.get(id);
    if (!item) continue;
    const rt = lookupRtQuote(item, rtQuotes);
    const px = rt?.price ?? item.price;
    const chg = rt?.changePct ?? item.change_pct;
    const dec = isValidNum(px) && Number(px) < 20 ? 3 : 2;
    const tip = rt ? `${rt.delayLabel} · ${item.name}${rt.quoteTime ? ` (${rt.quoteTime})` : ""}（点击查看详情）` : `收盘快照 · ${item.name}（点击查看详情）`;
    nodes.push(
      `<a class="ticker-item" href="#/symbol/${encodeURIComponent(id)}" title="${escHtml(tip)}">
        <span class="ticker-sym">${escHtml(id)}</span>
        <span class="ticker-val">${fmtNum(px, dec)}</span>
        <span class="${valClass(chg)}">${fmtArrowChange(chg, 2, "%")}</span>
        ${renderSparklineSvg(item.sparkline, chg)}
      </a>`
    );
  }

  // Live COMEX Gold Futures (GC=F) if Cloudflare Worker returned it
  const xau = rtQuotes?.["GC=F"];
  if (xau && isValidNum(xau.price)) {
    nodes.push(
      `<a class="ticker-item" href="#/symbol/GLD" title="COMEX 黄金期货实时报价 (${escHtml(xau.quoteTime || "")} · CF中转)">
        <span class="ticker-sym">GOLD</span>
        <span class="ticker-val">${fmtNum(xau.price, 1)}</span>
        <span class="${valClass(xau.changePct)}">${fmtArrowChange(xau.changePct, 2, "%")}</span>
      </a>`
    );
  }

  // Live US10Y (^TNX) from Cloudflare Worker if available, else official Treasury close
  const tnx = rtQuotes?.["^TNX"];
  const us10Val = isValidNum(tnx?.price) ? Number(tnx.price) : us10 ? Number(us10.yield) : null;
  const us10Bp = isValidNum(tnx?.price) && isValidNum(tnx?.prevClose)
    ? (Number(tnx.price) - Number(tnx.prevClose)) * 100
    : us10?.change_bp;
  const us10Tip = tnx
    ? `美债10Y 盘中实时 (^TNX · ${tnx.quoteTime || ""} · CF中转)`
    : "美国财政部官方收盘曲线（点击查看国债详情）";

  nodes.push(
    `<a class="ticker-item" href="#/tab/bonds" title="${escHtml(us10Tip)}">
      <span class="ticker-sym">US10Y</span>
      <span class="ticker-val">${isValidNum(us10Val) ? `${us10Val.toFixed(3)}%` : "—"}</span>
      <span class="${valClass(us10Bp)}">${fmtSigned(us10Bp, 1, "bp")}</span>
    </a>`
  );
  nodes.push(
    `<a class="ticker-item" href="#/tab/bonds" title="查看中美主权国债收益率曲线">
      <span class="ticker-sym">CN10Y</span>
      <span class="ticker-val">${cn10 ? `${Number(cn10.yield).toFixed(3)}%` : "—"}</span>
      <span class="${valClass(cn10?.change_bp)}">${fmtSigned(cn10?.change_bp, 1, "bp")}</span>
    </a>`
  );

  track.innerHTML = nodes.join("");
}

export function renderOverviewKpis(latest) {
  const container = document.getElementById("overview-kpis");
  if (!container) return;
  const signals = latest?.overview?.market_signals || [];
  container.innerHTML = signals.length
    ? signals
        .map(
          (s) => `
          <article class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-title">${escHtml(s.title)} <span class="info-icon" title="${escHtml(s.formula || s.detail)}">ⓘ</span></span>
              ${badgeHtml(s.badge, s.level, s.formula || "")}
            </div>
            <div class="kpi-val">${escHtml(s.metric)}</div>
            <div class="kpi-sub">${escHtml(s.sub)}</div>
          </article>`
        )
        .join("")
    : `<div class="chart-empty" style="grid-column:1/-1">暂无指标数据</div>`;

  const factsEl = document.getElementById("daily-facts-bar");
  if (factsEl) {
    const facts = latest?.daily_facts || [];
    factsEl.innerHTML = facts.length
      ? `<div class="facts-title">每日客观数据摘要（仅陈述事实，不构成操作建议）</div>` +
        facts.map((f) => `<div>· ${escHtml(f)}</div>`).join("")
      : `<div class="muted">暂无当日自动摘要</div>`;
  }
}

export function renderSidePanel({ activeTab, catalogMap, latest, rtQuotes, watchlist, alerts, onToggleWatch, onDeleteAlert, onAddAlert }) {
  const body = document.getElementById("side-panel-body");
  if (!body) return;

  const getPxChg = (item) => {
    const rt = lookupRtQuote(item, rtQuotes);
    return {
      price: rt?.price ?? item?.price,
      chg: rt?.changePct ?? item?.change_pct,
      liveTag: rt ? rt.delayLabel : "收盘",
    };
  };

  if (activeTab === "watch") {
    const items = watchlist.map((id) => catalogMap.get(id)).filter(Boolean);
    if (!items.length) {
      body.innerHTML = `<div class="chart-empty">自选列表为空。<br/><span class="muted">在表格或标的详情页点击星标即可加入。</span></div>`;
      return;
    }
    body.innerHTML = items
      .map((item) => {
        const { price, chg } = getPxChg(item);
        const dec = isValidNum(price) && Number(price) < 20 ? 3 : 2;
        return `
          <div class="side-row" data-nav="${escHtml(item.id)}">
            <div style="display:flex;align-items:center;gap:6px;min-width:0">
              <button class="star-btn starred" data-star="${escHtml(item.id)}" type="button" title="移出自选">&#9733;</button>
              <div style="min-width:0">
                <div class="cell-primary" style="overflow:hidden;text-overflow:ellipsis">${escHtml(item.name)}</div>
                <div class="cell-code">${escHtml(item.id)}</div>
              </div>
            </div>
            <div class="num">
              <div><strong>${fmtNum(price, dec)}</strong></div>
              <div class="${valClass(chg)}">${fmtArrowChange(chg, 2, "%")}</div>
            </div>
          </div>`;
      })
      .join("");
  } else if (activeTab === "movers") {
    const all = Array.from(catalogMap.values()).filter((x) => isValidNum(x.change_pct));
    const sorted = [...all].sort((a, b) => Math.abs(Number(b.change_pct)) - Math.abs(Number(a.change_pct))).slice(0, 10);
    body.innerHTML = sorted
      .map((item) => {
        const { price, chg } = getPxChg(item);
        const dec = isValidNum(price) && Number(price) < 20 ? 3 : 2;
        const starred = watchlist.includes(item.id);
        return `
          <div class="side-row" data-nav="${escHtml(item.id)}">
            <div style="display:flex;align-items:center;gap:6px;min-width:0">
              <button class="star-btn ${starred ? "starred" : ""}" data-star="${escHtml(item.id)}" type="button">${starred ? "&#9733;" : "&#9734;"}</button>
              <div>
                <div class="cell-primary">${escHtml(item.name)}</div>
                <div class="cell-code">${escHtml(item.id)} · ${escHtml(item.region || item.category || "")}</div>
              </div>
            </div>
            <div class="num">
              <div><strong>${fmtNum(price, dec)}</strong></div>
              <div class="${valClass(chg)}">${fmtArrowChange(chg, 2, "%")}</div>
            </div>
          </div>`;
      })
      .join("");
  } else if (activeTab === "anomaly") {
    const list = latest?.anomalies || [];
    if (!list.length) {
      body.innerHTML = `<div class="chart-empty">今日无触发量能 ≥2x、波动超 2σ 或份额变动 ≥5% 的标的。</div>`;
      return;
    }
    body.innerHTML = list
      .map(
        (a) => `
        <div class="side-row" data-nav="${escHtml(a.id)}">
          <div>
            <div class="cell-primary">${escHtml(a.name)}</div>
            <div class="muted">${escHtml(a.reasons.join(" · "))}</div>
          </div>
          <div class="num ${valClass(a.change_pct)}">${fmtArrowChange(a.change_pct, 2, "%")}</div>
        </div>`
      )
      .join("");
  } else if (activeTab === "alerts") {
    const formHtml = `
      <form id="alert-add-form" style="display:flex;flex-direction:column;gap:6px;padding-bottom:8px;border-bottom:1px solid var(--border)">
        <div style="display:grid;grid-template-columns:1fr 68px 82px;gap:5px">
          <input class="num-input" id="al-sym" placeholder="代码如 SPY/510300" required />
          <select class="num-input" id="al-op"><option value=">=">&ge;</option><option value="<=">&le;</option></select>
          <input class="num-input" id="al-val" type="number" step="0.01" placeholder="阈值" required />
        </div>
        <button class="ctrl-btn" type="submit">新增本地价格提醒</button>
      </form>`;
    const listHtml = alerts.length
      ? alerts
          .map(
            (al, idx) => `
            <div class="side-row" style="cursor:default">
              <div>
                <strong>${escHtml(al.symbol)} ${escHtml(al.op)} ${escHtml(al.value)}</strong>
                <div class="muted">${al.triggered ? "已触发" : "监控中（本地浏览器）"}</div>
              </div>
              <button class="ctrl-btn btn-xs btn-danger" data-del-alert="${idx}" type="button">删除</button>
            </div>`
          )
          .join("")
      : `<div class="muted" style="padding:10px 4px">暂无自定义本地提醒规则。支持在触发时调用浏览器桌面通知。</div>`;
    body.innerHTML = formHtml + listHtml;

    body.querySelector("#alert-add-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const sym = body.querySelector("#al-sym").value.trim().toUpperCase();
      const op = body.querySelector("#al-op").value;
      const val = Number(body.querySelector("#al-val").value);
      if (sym && Number.isFinite(val)) onAddAlert({ symbol: sym, op, value: val, triggered: false });
    });
    body.querySelectorAll("[data-del-alert]").forEach((btn) => {
      btn.addEventListener("click", () => onDeleteAlert(Number(btn.dataset.delAlert)));
    });
    return;
  }

  // Bind navigation & star clicks
  body.querySelectorAll("[data-star]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onToggleWatch(btn.dataset.star);
    });
  });
  body.querySelectorAll("[data-nav]").forEach((row) => {
    row.addEventListener("click", () => {
      window.location.hash = `#/symbol/${encodeURIComponent(row.dataset.nav)}`;
    });
  });
}

export function renderOverviewBottomCards(latest) {
  // 1. Mini ETF net flow ranking
  const rankEl = document.getElementById("mini-etf-rank");
  if (rankEl) {
    const withFlow = (latest?.cn_etfs || []).filter((e) => isValidNum(e.net_flow_yi));
    if (!withFlow.length) {
      rankEl.innerHTML = `<div class="chart-empty">当日交易所份额净申赎暂缺。<br/><span class="muted">工作日 21:30 交易所更新份额后自动展示。</span></div>`;
    } else {
      const top = [...withFlow].sort((a, b) => Math.abs(b.net_flow_yi) - Math.abs(a.net_flow_yi)).slice(0, 6);
      rankEl.innerHTML = top
        .map(
          (e) => `
          <a class="mini-row" href="#/symbol/${encodeURIComponent(e.id)}">
            <span><strong>${escHtml(e.name)}</strong> <span class="cell-code">${escHtml(e.code)}</span></span>
            <span class="${valClass(e.net_flow_yi)}">${fmtSigned(e.net_flow_yi, 2, " 亿")}</span>
          </a>`
        )
        .join("");
    }
  }

  // 2. Mini 52W drawdown bars
  const ddEl = document.getElementById("mini-dd-list");
  if (ddEl) {
    const pick = ["SPY", "QQQ", "510300", "512890", "HSI", "GLD", "TLT"]
      .map((id) => (latest?.global_markets || []).find((g) => g.id === id))
      .filter((g) => g && isValidNum(g.drawdown_52w_pct));
    ddEl.innerHTML = pick
      .map((g) => {
        const w = Math.min(100, Math.abs(Number(g.drawdown_52w_pct)) * 2.5);
        return `
          <a class="dd-item" href="#/symbol/${encodeURIComponent(g.id)}">
            <div class="dd-head">
              <span><strong>${escHtml(g.id)}</strong> <span class="muted">${escHtml(g.region)}</span></span>
              <span>${fmtSigned(g.drawdown_52w_pct, 2, "%")} <span class="muted">(分位 ${fmtNum(g.percentile_52w, 0, "%")})</span></span>
            </div>
            <div class="dd-track"><div class="dd-fill" style="width:${w.toFixed(1)}%"></div></div>
          </a>`;
      })
      .join("");
  }
}

function sortRows(rows, sortState) {
  if (!sortState?.key) return rows;
  const { key, dir } = sortState;
  const mult = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = a[key];
    const vb = b[key];
    const aN = va === null || va === undefined;
    const bN = vb === null || vb === undefined;
    if (aN && bN) return 0;
    if (aN) return 1;
    if (bN) return -1;
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * mult;
    return String(va).localeCompare(String(vb), "zh-CN") * mult;
  });
}

function syncSortHeaders(tableId, sortState) {
  const table = document.getElementById(tableId);
  if (!table) return;
  table.querySelectorAll("th.sortable").forEach((th) => {
    th.classList.remove("sort-asc", "sort-desc");
    if (th.dataset.sort === sortState.key) {
      th.classList.add(sortState.dir === "asc" ? "sort-asc" : "sort-desc");
    }
  });
}

function fmtStreakOrStatus(e) {
  if (e?.shares_stale) {
    const dt = e.shares_as_of ? e.shares_as_of.slice(5) : "未知";
    return `<span class="badge badge-warn" title="份额滞后 ${e.shares_age_days || ">7"} 天（截至 ${escHtml(e.shares_as_of || "")}），已从当日汇总剔除">过期 ${escHtml(dt)}</span>`;
  }
  const frozen = Number(e?.shares_frozen_days || 0);
  if (frozen >= 5 && Number(e?.net_flow_yi || 0) === 0) {
    return `<span class="streak-pill streak-flat" title="交易所份额连续 ${frozen} 个交易日完全未变（QDII 额度受限或暂停申购期间常见）">冻结 ${frozen}日</span>`;
  }
  const n = Number(e?.flow_streak || 0);
  if (!Number.isFinite(n) || n === 0) return `<span class="streak-pill streak-flat">—</span>`;
  if (n > 0) return `<span class="streak-pill streak-in">连入 ${n}日</span>`;
  return `<span class="streak-pill streak-out">连出 ${Math.abs(n)}日</span>`;
}

export function renderEtfTable(
  latest,
  { filter, query, sort, view = "list", winKey = "flow_5d_yi", winLabel = "5日累计(亿)", rtQuotes, prevPrices, watchlist, onToggleWatch }
) {
  const tbody = document.getElementById("etf-tbody");
  const tableWrap = document.getElementById("etf-table-wrap");
  const cardGrid = document.getElementById("etf-card-grid");
  const thWin = document.getElementById("th-etf-win");
  if (!tbody) return;

  if (thWin) {
    thWin.dataset.sort = winKey;
    thWin.textContent = winLabel;
  }
  syncSortHeaders("etf-table", sort);

  if (tableWrap) tableWrap.classList.toggle("hidden", view === "cards");
  if (cardGrid) cardGrid.classList.toggle("hidden", view !== "cards");

  const q = (query || "").trim().toLowerCase();
  const enriched = (latest?.cn_etfs || []).map((e) => {
    const rt = lookupRtQuote(e, rtQuotes);
    return {
      ...e,
      _livePrice: rt?.price ?? e.price,
      _liveChg: rt?.changePct ?? e.change_pct,
      _isLive: Boolean(rt),
      _delayLabel: rt?.delayLabel || "收盘快照",
    };
  });

  const base = enriched.filter((e) => {
    if (filter === "broad" && !["大盘宽基", "超大盘", "均衡宽基", "中盘宽基", "小盘宽基", "科创成长", "创业成长", "红利因子"].includes(e.category)) return false;
    if (filter === "cross" && !["跨境港股", "跨境美股", "商品黄金", "利率债"].includes(e.category)) return false;
    if (filter === "volume" && !(isValidNum(e.volume_ratio) && Number(e.volume_ratio) >= 1.5)) return false;
    if (filter === "inflow" && !(isValidNum(e.net_flow_yi) && Number(e.net_flow_yi) > 0)) return false;
    if (q && !`${e.code} ${e.name} ${e.index_tracked} ${e.category}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const rows = sortRows(base, sort);
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="13" class="empty-cell">暂无匹配的 A 股 ETF 标的</td></tr>`;
    if (cardGrid) cardGrid.innerHTML = `<div class="chart-empty" style="grid-column:1/-1">暂无匹配的 A 股 ETF 标的</div>`;
    return;
  }

  tbody.innerHTML = rows
    .map((e) => {
      const prevPx = prevPrices.get(e.id);
      const flashCls = prevPx != null && e._livePrice !== prevPx ? (e._livePrice > prevPx ? "flash-up" : "flash-down") : "";
      const starred = watchlist.includes(e.id);
      const volStyle = isValidNum(e.volume_ratio) && Number(e.volume_ratio) >= 1.5 ? 'style="color:var(--accent);font-weight:700"' : "";
      const winVal = e[winKey];
      return `
        <tr class="${flashCls}" data-nav="${escHtml(e.id)}">
          <td class="sticky-col">
            <div style="display:flex;align-items:center;gap:6px">
              <button class="star-btn ${starred ? "starred" : ""}" data-star="${escHtml(e.id)}" type="button">${starred ? "&#9733;" : "&#9734;"}</button>
              <div>
                <div class="cell-primary">${escHtml(e.name)}</div>
                <div class="cell-code">${escHtml(e.code)} · ${escHtml(e.exchange)} · ${escHtml(e.index_tracked)}</div>
              </div>
            </div>
          </td>
          <td><span class="muted">${escHtml(e.category)}</span></td>
          <td class="num" title="${escHtml(e._delayLabel)}">${fmtNum(e._livePrice, 3)}</td>
          <td class="num ${valClass(e._liveChg)}">${fmtArrowChange(e._liveChg, 2, "%")}</td>
          <td>${renderSparklineSvg(e.sparkline, e._liveChg)}</td>
          <td class="num">${fmtNum(e.turnover_yi, 2)}</td>
          <td class="num" ${volStyle}>${isValidNum(e.volume_ratio) ? `${Number(e.volume_ratio).toFixed(2)}x` : "—"}</td>
          <td class="num" title="${e.shares_as_of ? `份额日期：${e.shares_as_of}` : "交易所份额暂缺，预计工作日 21:30 更新"}">${fmtNum(e.shares_yi, 2)}</td>
          <td class="num ${valClass(e.net_flow_yi)}" title="${escHtml(e.net_flow_method || "需连续两日官方份额")}">${fmtSigned(e.net_flow_yi, 2)}</td>
          <td class="num ${valClass(winVal)}" title="历史不足窗口显示 —">${fmtSigned(winVal, 2)}</td>
          <td class="num">${fmtStreakOrStatus(e)}</td>
          <td class="num">${isValidNum(e.three_factor_score) ? e.three_factor_score : "—"}</td>
          <td>${badgeHtml(e.signal, e.signal_level, e.anomaly || "量能40%+净申赎40%+背离20%")}</td>
        </tr>`;
    })
    .join("");

  if (cardGrid && view === "cards") {
    cardGrid.innerHTML = rows
      .map((e) => {
        const starred = watchlist.includes(e.id);
        const fCell = (lbl, v) => `<div class="etf-flow-cell"><span>${lbl}</span><strong class="${valClass(v)}">${isValidNum(v) ? fmtSigned(v, 1) : "—"}</strong></div>`;
        return `
          <article class="etf-card" data-nav="${escHtml(e.id)}">
            <div class="etf-card-top">
              <div>
                <div class="cell-primary">${escHtml(e.name)}</div>
                <div class="cell-code">${escHtml(e.code)} · ${escHtml(e.exchange)} · ${escHtml(e.category)}</div>
              </div>
              <div style="display:flex;align-items:center;gap:4px">
                <button class="ctrl-btn btn-xs" data-share-sym="${escHtml(e.id)}" type="button" title="复制标的详情页链接">分享</button>
                <button class="star-btn ${starred ? "starred" : ""}" data-star="${escHtml(e.id)}" type="button">${starred ? "&#9733;" : "&#9734;"}</button>
              </div>
            </div>
            <div class="etf-card-price">
              <div>
                <strong>${fmtNum(e._livePrice, 3)}</strong>
                <span class="${valClass(e._liveChg)}" style="margin-left:6px">${fmtArrowChange(e._liveChg, 2, "%")}</span>
              </div>
              ${renderSparklineSvg(e.sparkline, e._liveChg)}
            </div>
            <div class="etf-flow-strip" title="各窗口累计净申赎估算（亿元），历史不足窗口显示 —">
              ${fCell("1D", e.net_flow_yi)}
              ${fCell("5D", e.flow_5d_yi)}
              ${fCell("10D", e.flow_10d_yi)}
              ${fCell("20D", e.flow_20d_yi)}
              ${fCell("60D", e.flow_60d_yi)}
            </div>
            <div class="etf-card-foot">
              <span>份额 ${fmtNum(e.shares_yi, 1)}亿 · 量比 ${isValidNum(e.volume_ratio) ? `${Number(e.volume_ratio).toFixed(2)}x` : "—"}</span>
              <span style="display:inline-flex;align-items:center;gap:5px">${fmtStreakOrStatus(e)}${badgeHtml(e.signal, e.signal_level)}</span>
            </div>
          </article>`;
      })
      .join("");
  }

  const bindNavAndStar = (root) => {
    if (!root) return;
    root.querySelectorAll("[data-star]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        onToggleWatch(btn.dataset.star);
      });
    });
    root.querySelectorAll("[data-share-sym]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const url = `${window.location.origin}${window.location.pathname}#/symbol/${encodeURIComponent(btn.dataset.shareSym)}`;
        try {
          await navigator.clipboard.writeText(url);
          btn.textContent = "已复制";
          setTimeout(() => (btn.textContent = "分享"), 1400);
        } catch (_) {}
      });
    });
    root.querySelectorAll("[data-nav]").forEach((node) => {
      node.addEventListener("click", () => {
        window.location.hash = `#/symbol/${encodeURIComponent(node.dataset.nav)}`;
      });
    });
  };
  bindNavAndStar(tbody);
  bindNavAndStar(cardGrid);
}

export function renderGlobalTable(latest, { filter, query, sort, rtQuotes, prevPrices, watchlist, onToggleWatch }) {
  const tbody = document.getElementById("global-tbody");
  if (!tbody) return;
  syncSortHeaders("global-table", sort);

  const q = (query || "").trim().toLowerCase();
  const enriched = (latest?.global_markets || []).map((g) => {
    const rt = lookupRtQuote(g, rtQuotes);
    return {
      ...g,
      _livePrice: rt?.price ?? g.price,
      _liveChg: rt?.changePct ?? g.change_pct,
      _delayLabel: rt ? `${rt.delayLabel}${rt.quoteTime ? ` · ${rt.quoteTime}` : ""}` : "收盘快照",
    };
  });

  const base = enriched.filter((g) => {
    if (filter !== "all") {
      if (filter === "外汇") {
        if (!["外汇", "美债"].includes(g.region)) return false;
      } else if (g.region !== filter) return false;
    }
    if (q && !`${g.id} ${g.symbol} ${g.name} ${g.tracked_index} ${g.region}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const rows = sortRows(base, sort);
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="empty-cell">暂无匹配的全球标的</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((g) => {
      const dec = isValidNum(g._livePrice) && Number(g._livePrice) < 20 ? 3 : 2;
      const prevPx = prevPrices.get(g.id);
      const flashCls = prevPx != null && g._livePrice !== prevPx ? (g._livePrice > prevPx ? "flash-up" : "flash-down") : "";
      const starred = watchlist.includes(g.id);
      return `
        <tr class="${flashCls}" data-nav="${escHtml(g.id)}">
          <td class="sticky-col">
            <div style="display:flex;align-items:center;gap:6px">
              <button class="star-btn ${starred ? "starred" : ""}" data-star="${escHtml(g.id)}" type="button">${starred ? "&#9733;" : "&#9734;"}</button>
              <div>
                <div class="cell-primary">${escHtml(g.name)}</div>
                <div class="cell-code">${escHtml(g.id)} · ${escHtml(g.region)} · ${escHtml(g.as_of || "—")}</div>
              </div>
            </div>
          </td>
          <td><span class="muted">${escHtml(g.tracked_index)}</span></td>
          <td class="num" title="${escHtml(g._delayLabel)}">${fmtNum(g._livePrice, dec)}</td>
          <td class="num ${valClass(g._liveChg)}">${fmtArrowChange(g._liveChg, 2, "%")}</td>
          <td>${renderSparklineSvg(g.sparkline, g._liveChg)}</td>
          <td class="num">${fmtSigned(g.drawdown_52w_pct, 2, "%")}</td>
          <td class="num">${isValidNum(g.percentile_52w) ? `${Number(g.percentile_52w).toFixed(1)}%` : "—"}</td>
          <td class="num" title="${g.volume_ratio == null ? "该类型标的无适用成交量比" : "相对近20日均量"}">${isValidNum(g.volume_ratio) ? `${Number(g.volume_ratio).toFixed(2)}x` : "—"}</td>
          <td>${badgeHtml(g.state_label, g.state_level, g.state_desc)}</td>
        </tr>`;
    })
    .join("");

  tbody.querySelectorAll("[data-star]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onToggleWatch(btn.dataset.star);
    });
  });
  tbody.querySelectorAll("tr[data-nav]").forEach((tr) => {
    tr.addEventListener("click", () => {
      window.location.hash = `#/symbol/${encodeURIComponent(tr.dataset.nav)}`;
    });
  });
}

export function renderBondSection(latest) {
  const bonds = latest?.bonds || {};
  const sp = bonds.spreads || {};

  const strip = document.getElementById("bond-spread-strip");
  if (strip) {
    const cnSlopeLbl = isValidNum(sp.cn_10y_2y_bp) ? "中债 10Y − 2Y 期限利差" : "中债 10Y − 1Y 期限利差 (中债标准节点)";
    const cnSlopeVal = isValidNum(sp.cn_10y_2y_bp) ? sp.cn_10y_2y_bp : sp.cn_10y_1y_bp;
    const items = [
      { label: "中美 10Y 利差 (US10Y − CN10Y)", val: fmtSigned(sp.us_cn_10y_bp, 0, " bp"), sub: "两国长端无风险利率绝对差" },
      { label: "美债 10Y − 2Y 期限利差", val: fmtSigned(sp.us_10y_2y_bp, 0, " bp"), sub: isValidNum(sp.us_10y_2y_bp) ? (sp.us_10y_2y_bp >= 0 ? "正斜率（美国财政部官方曲线）" : "曲线倒挂") : "缺少美债 2Y 数据" },
      { label: cnSlopeLbl, val: fmtSigned(cnSlopeVal, 0, " bp"), sub: isValidNum(sp.cn_10y_3y_bp) ? `中债 10Y − 3Y：${fmtSigned(sp.cn_10y_3y_bp, 0, " bp")}` : "中债估值曲线官方节点" },
    ];
    strip.innerHTML = items
      .map((x) => `<div class="spread-box"><div class="spread-label">${escHtml(x.label)}</div><div class="spread-val">${escHtml(x.val)}</div><div class="muted">${escHtml(x.sub)}</div></div>`)
      .join("");
  }

  const pills = document.getElementById("bond-curve-pills");
  if (pills) {
    const all = [...(bonds.cn_curve || []), ...(bonds.us_curve || [])];
    pills.innerHTML = all.length
      ? all
          .map(
            (x) => `<div class="curve-pill" title="日期：${escHtml(x.as_of || "—")}">
              <span class="muted">${escHtml(x.label)}</span>
              <strong>${fmtNum(x.yield, 3, "%")}</strong>
              <span class="${valClass(x.change_bp)}">${fmtSigned(x.change_bp, 1, "bp")}</span>
            </div>`
          )
          .join("")
      : `<span class="muted">暂无明细</span>`;
  }

  const regime = document.getElementById("bond-regime-grid");
  if (regime) {
    regime.innerHTML = (bonds.regime_notes || [])
      .map(
        (n) => `<div class="regime-card">
          <div class="regime-top"><strong>${escHtml(n.bucket)}</strong>${badgeHtml(n.status, n.level)}</div>
          <div class="regime-metric">${escHtml(n.metric)}</div>
          <p class="muted" style="margin:0">${escHtml(n.note)}</p>
        </div>`
      )
      .join("");
  }
}

export function renderEquityBondCards(latest, activePairId, onSelectPair) {
  const wrap = document.getElementById("eqbond-cards");
  const foot = document.getElementById("foot-eqbond");
  if (!wrap) return null;

  const list = latest?.equity_bond_ratios || [];
  if (!list.length) {
    wrap.innerHTML = `<div class="chart-empty" style="grid-column:1/-1">暂无股债相对强弱比值数据，等待 5 年历史行情同步。</div>`;
    return null;
  }

  const active = list.find((x) => x.id === activePairId) || list[0];
  wrap.innerHTML = list
    .map((r) => {
      const pct = Math.max(0, Math.min(100, Number(r.percentile_3y || 0)));
      const dec = Number(r.current_ratio) < 1 ? 4 : 2;
      return `
        <article class="eqbond-card ${r.id === active.id ? "active" : ""}" data-pair="${escHtml(r.id)}">
          <div class="eqbond-top">
            <strong>${escHtml(r.title)}</strong>
            ${badgeHtml(r.zone_label, r.zone_level)}
          </div>
          <div class="eqbond-stats">
            <div>
              <span class="eqbond-pct">${pct.toFixed(1)}%</span>
              <span class="muted" style="margin-left:4px">3年分位</span>
            </div>
            <span class="cell-code">${escHtml(r.formula)} = ${Number(r.current_ratio).toFixed(dec)}</span>
          </div>
          <div class="mini-spectrum"><span class="mini-spectrum-pin" style="left:${pct.toFixed(1)}%"></span></div>
          <div class="muted" style="display:flex;justify-content:space-between;font-variant-numeric:tabular-nums">
            <span>近1年权益：<strong class="${valClass(r.eq_1y_ret_pct)}">${fmtSigned(r.eq_1y_ret_pct, 2, "%")}</strong></span>
            <span>近1年国债：<strong class="${valClass(r.bd_1y_ret_pct)}">${fmtSigned(r.bd_1y_ret_pct, 2, "%")}</strong></span>
          </div>
        </article>`;
    })
    .join("");

  wrap.querySelectorAll("[data-pair]").forEach((card) => {
    card.addEventListener("click", () => onSelectPair?.(card.dataset.pair));
  });

  if (foot) {
    foot.textContent = `当前选中：${active.title}（${active.formula}） · 截至 ${active.as_of || "—"} · 基于真实 ETF 收盘价 3 年区间分位`;
  }
  return active;
}

export function renderDetailHeader(item, rtQuote, isStarred) {
  const px = rtQuote?.price ?? item.price;
  const chg = rtQuote?.changePct ?? item.change_pct;
  const dec = isValidNum(px) && Number(px) < 20 ? 3 : 2;

  document.getElementById("detail-name").textContent = item.name;
  document.getElementById("detail-sub").textContent = `${item.id} · ${item.exchange || item.region || item.market} · 跟踪基准：${item.index_tracked || item.tracked_index || "—"}`;
  document.getElementById("detail-price").textContent = fmtNum(px, dec);
  const chgEl = document.getElementById("detail-change");
  chgEl.className = `detail-change ${valClass(chg)}`;
  chgEl.textContent = fmtArrowChange(chg, 2, "%");

  document.getElementById("detail-freshness").textContent = rtQuote
    ? `${rtQuote.delayLabel} · 来源：${rtQuote.source} · ${rtQuote.quoteTime || new Date(rtQuote.ts).toLocaleTimeString("zh-CN", { hour12: false })}`
    : `收盘快照 · 交易日 ${item.as_of || "—"}`;

  const watchBtn = document.getElementById("btn-detail-watch");
  if (watchBtn) {
    watchBtn.textContent = isStarred ? "已加入自选" : "加入自选";
    watchBtn.classList.toggle("active", isStarred);
  }

  const metrics = [
    ["昨收", fmtNum(rtQuote?.prevClose ?? item.prev_close, dec)],
    ["今开", fmtNum(rtQuote?.open ?? item.open, dec)],
    ["最高 / 最低", `${fmtNum(rtQuote?.high ?? item.high, dec)} / ${fmtNum(rtQuote?.low ?? item.low, dec)}`],
    ["振幅", fmtNum(item.amplitude_pct, 2, "%")],
    ["52周区间", `${fmtNum(item.low_52w, dec)} ~ ${fmtNum(item.high_52w, dec)}`],
    ["距52周高点", fmtSigned(item.drawdown_52w_pct, 2, "%")],
    ["52周分位", isValidNum(item.percentile_52w) ? `${Number(item.percentile_52w).toFixed(1)}%` : "—"],
    ["20日量能比", isValidNum(item.volume_ratio) ? `${Number(item.volume_ratio).toFixed(2)}x` : "—"],
  ];

  if (item.exchange === "SSE" || item.exchange === "SZSE") {
    metrics.push(["官方总份额", isValidNum(item.shares_yi) ? `${fmtNum(item.shares_yi, 2)} 亿份` : "—"]);
    metrics.push(["份额日变动", isValidNum(item.share_diff_yi) ? `${fmtSigned(item.share_diff_yi, 3)} 亿份` : "—"]);
    metrics.push(["当日 / 5日净申赎", `${isValidNum(item.net_flow_yi) ? fmtSigned(item.net_flow_yi, 2) : "—"} / ${isValidNum(item.flow_5d_yi) ? fmtSigned(item.flow_5d_yi, 2) : "—"} 亿`]);
    metrics.push(["20日累计 / 连流", `${isValidNum(item.flow_20d_yi) ? fmtSigned(item.flow_20d_yi, 2, " 亿") : "—"} · ${item.flow_streak > 0 ? `连入${item.flow_streak}日` : item.flow_streak < 0 ? `连出${Math.abs(item.flow_streak)}日` : "—"}`]);
    metrics.push(["三因子评分", isValidNum(item.three_factor_score) ? `${item.three_factor_score} (${item.signal})` : item.signal || "—"]);
  }

  document.getElementById("detail-metrics-grid").innerHTML = metrics
    .map(([l, v]) => `<div class="dm-cell"><div class="dm-lbl">${escHtml(l)}</div><div class="dm-val">${escHtml(v)}</div></div>`)
    .join("");

  const links = getOfficialLinks(item);
  document.getElementById("detail-official-links").innerHTML =
    `<span class="muted">官方与外部数据源：</span>` +
    links
      .map((lk) => `<a class="ext-link-btn" href="${escHtml(lk.url)}" target="_blank" rel="noopener noreferrer">${escHtml(lk.label)} &#8599;</a>`)
      .join("");
}

export function renderMethodSources(latest) {
  const el = document.getElementById("method-sources");
  if (!el) return;
  const sources = latest?.meta?.sources || {};
  const map = [
    ["cn_etf", "A 股核心 ETF（行情 + 上交所/深交所官方份额）"],
    ["bonds", "中美主权国债收益率曲线（美国财政部 + 中债估值）"],
    ["global", "全球指数、港股 ETF、商品与外汇"],
    ["southbound", "港股通南向资金（官方披露）"],
  ];
  el.innerHTML = map
    .map(([k, title]) => {
      const s = sources[k] || { name: "未知", status: "missing", missing_fields: [], as_of: null, fetched_at: null };
      const lvl = s.status === "ok" ? "ok" : s.status === "missing" ? "err" : "warn";
      const missStr = (s.missing_fields || []).length ? ` · 缺失项：${s.missing_fields.join("、")}` : "";
      return `
        <div class="source-item">
          <div>
            <div style="display:flex;align-items:center;gap:6px">
              <span class="status-dot ${sourceDotClass(s.status)}"></span>
              <strong>${escHtml(title)}</strong>
            </div>
            <div class="muted">${escHtml(s.name)}${escHtml(missStr)}</div>
            <div class="muted">最新交易日：${escHtml(s.as_of || "—")} · 同步时间：${escHtml(fmtAbsTime(s.fetched_at))}</div>
          </div>
          ${badgeHtml(s.status.toUpperCase(), lvl)}
        </div>`;
    })
    .join("");
}

// ==================== LOCAL CALCULATOR ====================
export function initCalculator() {
  const rowsEl = document.getElementById("calc-rows");
  const inflowInput = document.getElementById("calc-inflow");
  if (!rowsEl) return;

  let rows = loadRows();
  function loadRows() {
    try {
      const raw = JSON.parse(localStorage.getItem(CALC_STORAGE_KEY) || "null");
      if (Array.isArray(raw) && raw.length === EQUAL_PRESET.length) {
        return EQUAL_PRESET.map((def, i) => ({
          ...def,
          amount: isValidNum(raw[i]?.amount) ? Math.max(0, Number(raw[i].amount)) : 0,
          target: isValidNum(raw[i]?.target) ? Math.max(0, Number(raw[i].target)) : def.target,
        }));
      }
    } catch (_) {}
    return EQUAL_PRESET.map((x) => ({ ...x }));
  }

  function persist() {
    try { localStorage.setItem(CALC_STORAGE_KEY, JSON.stringify(rows.map(({ id, amount, target }) => ({ id, amount, target })))); } catch (_) {}
  }

  function renderInputs() {
    rowsEl.innerHTML = rows
      .map(
        (r, idx) => `<div class="calc-row">
          <div class="calc-name-wrap"><span class="calc-swatch" style="background:${r.color}"></span><strong>${escHtml(r.name)}</strong></div>
          <div class="calc-field"><label>当前市值 (元)</label><input class="num-input" data-idx="${idx}" data-field="amount" type="number" min="0" step="100" value="${r.amount}" /></div>
          <div class="calc-field"><label>目标 (%)</label><input class="num-input" data-idx="${idx}" data-field="target" type="number" min="0" max="100" step="5" value="${r.target}" /></div>
        </div>`
      )
      .join("");
  }

  function renderOutput() {
    const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const targetSum = rows.reduce((s, r) => s + (Number(r.target) || 0), 0);
    const inflow = Math.max(0, Number(inflowInput?.value) || 0);

    document.getElementById("calc-total-chip").textContent = `合计：¥${fmtNum(total, 2)}`;
    const sumEl = document.getElementById("calc-sum-status");
    sumEl.className = Math.abs(targetSum - 100) < 0.01 ? "sum-status" : "sum-status warn";
    sumEl.textContent =
      Math.abs(targetSum - 100) < 0.01
        ? "目标权重合计：100.0%（纯数学比例测算，不构成配置建议）"
        : `当前目标权重合计为 ${targetSum.toFixed(1)}%，请调整至 100%。`;

    const donutEl = document.getElementById("calc-donut");
    const size = 150, rad = 52, cx = 75, cy = 75, circ = 2 * Math.PI * rad;
    let offset = 0;
    const slices = total > 0
      ? rows.map((r) => {
          const frac = r.amount / total;
          if (frac <= 0) return "";
          const dash = frac * circ;
          const s = `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="${r.color}" stroke-width="18" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
          offset += dash;
          return s;
        }).join("")
      : `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="var(--border-strong)" stroke-width="18" />`;

    const leg = rows.map((r) => {
      const pct = total > 0 ? (r.amount / total) * 100 : 0;
      return `<div class="donut-leg-row"><span><i class="calc-swatch" style="background:${r.color};display:inline-block;margin-right:6px"></i>${escHtml(r.name)}</span><span><strong>${pct.toFixed(1)}%</strong></span></div>`;
    }).join("");

    donutEl.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${slices}<text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--text-sec)" font-size="10.5">当前市值</text><text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="700">¥${Math.round(total).toLocaleString("en-US")}</text></svg><div class="donut-legend">${leg}</div>`;

    const futureTotal = total + inflow;
    const norm = targetSum > 0 ? targetSum : 100;
    const calcs = rows.map((r) => {
      const targetAmt = futureTotal * (r.target / norm);
      const deficit = Math.max(0, targetAmt - r.amount);
      const curPct = total > 0 ? (r.amount / total) * 100 : 0;
      return { ...r, deficit, diffPct: total > 0 ? curPct - r.target : 0, delta: targetAmt - r.amount };
    });
    const totalDef = calcs.reduce((s, c) => s + c.deficit, 0);

    document.getElementById("calc-result-list").innerHTML = calcs
      .map((c) => {
        const tag = total === 0 ? badgeHtml("待输入", "missing") : c.diffPct >= 5 ? badgeHtml(`高于目标 +${c.diffPct.toFixed(1)}%`, "warn") : c.diffPct <= -5 ? badgeHtml(`低于目标 ${c.diffPct.toFixed(1)}%`, "low") : badgeHtml("±5%内", "neutral");
        const addAmt = inflow > 0 && totalDef > 0 ? (c.deficit / totalDef) * inflow : 0;
        const txt = inflow > 0 ? `新增 ¥${fmtNum(inflow, 0)} 按缺口分摊：<strong>¥${fmtNum(Math.round(addAmt), 0)}</strong>` : total > 0 ? `与目标差额：<strong>${fmtSigned(Math.round(c.delta), 0, " 元")}</strong>` : "输入市值后自动测算。";
        return `<div class="rebal-row"><div class="rebal-top"><strong>${escHtml(c.name)}</strong>${tag}</div><div class="muted">${txt}</div></div>`;
      })
      .join("");

    renderStressSandbox();
  }

  // ==================== NEW v4: WHAT-IF STRESS TEST SANDBOX ====================
  const simUs = document.getElementById("sim-us");
  const simCn = document.getElementById("sim-cn");
  const simRate = document.getElementById("sim-rate");
  const simGold = document.getElementById("sim-gold");

  function renderStressSandbox() {
    const out = document.getElementById("sandbox-output");
    const note = document.getElementById("sandbox-basis-note");
    if (!out || !simUs || !simCn || !simRate || !simGold) return;

    const usPct = Number(simUs.value) || 0;
    const cnPct = Number(simCn.value) || 0;
    const rateBp = Number(simRate.value) || 0;
    const goldPct = Number(simGold.value) || 0;

    document.getElementById("val-sim-us").textContent = `${usPct >= 0 ? "+" : ""}${usPct}%`;
    document.getElementById("val-sim-cn").textContent = `${cnPct >= 0 ? "+" : ""}${cnPct}%`;
    document.getElementById("val-sim-rate").textContent = `${rateBp >= 0 ? "+" : ""}${rateBp} bp`;
    document.getElementById("val-sim-gold").textContent = `${goldPct >= 0 ? "+" : ""}${goldPct}%`;

    const realTotal = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const targetSum = rows.reduce((s, r) => s + (Number(r.target) || 0), 0) || 100;
    const useDemoBase = realTotal <= 0;
    const baseTotal = useDemoBase ? 100000 : realTotal;

    if (note) {
      note.textContent = useDemoBase
        ? "当前上方持仓市值为 ¥0，沙盒默认按假设本金 ¥100,000 × 上方目标权重推演（输入实际市值后自动切换）"
        : `当前沙盒基于上方已输入实际总市值 ¥${fmtNum(realTotal, 2)} 进行纯数学情景推演`;
    }

    // Approximate modified duration: short bond ~2.0Y, mid-long bond ~5.5Y; ΔP% ≈ -D * (Δbp / 100)
    const shockMap = {
      bond_short: -2.0 * (rateBp / 100.0),
      bond_mid: -5.5 * (rateBp / 100.0),
      us_eq: usPct,
      cn_eq: cnPct,
      gold: goldPct,
    };

    const impacts = rows.map((r) => {
      const amt = useDemoBase ? baseTotal * ((Number(r.target) || 0) / targetSum) : Number(r.amount) || 0;
      const shockPct = shockMap[r.id] || 0;
      const pnl = amt * (shockPct / 100.0);
      return { ...r, amt, shockPct, pnl };
    });

    const totalPnl = impacts.reduce((s, x) => s + x.pnl, 0);
    const totalPct = baseTotal > 0 ? (totalPnl / baseTotal) * 100.0 : 0;
    const newTotal = baseTotal + totalPnl;
    const maxAbsPnl = Math.max(1, ...impacts.map((x) => Math.abs(x.pnl)));

    out.innerHTML = `
      <div class="sim-summary-grid">
        <div class="sim-kpi">
          <div class="sim-kpi-lbl">组合模拟收益率</div>
          <div class="sim-kpi-val ${valClass(totalPct)}">${fmtSigned(totalPct, 2, "%")}</div>
        </div>
        <div class="sim-kpi">
          <div class="sim-kpi-lbl">模拟盈亏金额</div>
          <div class="sim-kpi-val ${valClass(totalPnl)}">${fmtSigned(Math.round(totalPnl), 0, " 元")}</div>
        </div>
        <div class="sim-kpi">
          <div class="sim-kpi-lbl">情景后模拟市值</div>
          <div class="sim-kpi-val">¥${fmtNum(Math.round(newTotal), 0)}</div>
        </div>
      </div>
      <div class="sim-bars">
        ${impacts
          .map((x) => {
            const w = Math.min(100, (Math.abs(x.pnl) / maxAbsPnl) * 100);
            const barColor = x.pnl > 0 ? "var(--up)" : x.pnl < 0 ? "var(--down)" : "var(--text-dim)";
            return `<div class="sim-bar-row">
              <div class="sim-bar-head">
                <span><i class="calc-swatch" style="background:${x.color};display:inline-block;margin-right:6px"></i>${escHtml(x.name)} <span class="muted">(${fmtSigned(x.shockPct, 2, "%")})</span></span>
                <strong class="${valClass(x.pnl)}">${fmtSigned(Math.round(x.pnl), 0, " 元")}</strong>
              </div>
              <div class="sim-bar-track"><div class="sim-bar-fill" style="width:${w.toFixed(1)}%;background:${barColor}"></div></div>
            </div>`;
          })
          .join("")}
      </div>`;
  }

  [simUs, simCn, simRate, simGold].forEach((el) => el?.addEventListener("input", renderStressSandbox));
  document.querySelectorAll("[data-scenario]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = btn.dataset.scenario;
      if (!simUs || !simCn || !simRate || !simGold) return;
      if (sc === "eq_crash") {
        simUs.value = "-25"; simCn.value = "-25"; simRate.value = "-30"; simGold.value = "8";
      } else if (sc === "rate_up") {
        simUs.value = "-6"; simCn.value = "-4"; simRate.value = "80"; simGold.value = "-4";
      } else if (sc === "rate_down") {
        simUs.value = "5"; simCn.value = "8"; simRate.value = "-50"; simGold.value = "6";
      } else {
        simUs.value = "0"; simCn.value = "0"; simRate.value = "0"; simGold.value = "0";
      }
      renderStressSandbox();
    });
  });

  rowsEl.addEventListener("input", (e) => {
    const inp = e.target.closest("input[data-idx]");
    if (!inp) return;
    rows[Number(inp.dataset.idx)][inp.dataset.field] = Math.max(0, Number(inp.value) || 0);
    persist();
    renderOutput();
  });
  inflowInput?.addEventListener("input", renderOutput);
  document.querySelectorAll("[data-inflow]").forEach((btn) => btn.addEventListener("click", () => { inflowInput.value = btn.dataset.inflow; renderOutput(); }));
  document.getElementById("btn-preset-equal")?.addEventListener("click", () => { rows = EQUAL_PRESET.map((x) => ({ ...x, amount: 2000 })); persist(); renderInputs(); renderOutput(); });
  document.getElementById("btn-preset-classic")?.addEventListener("click", () => { rows = CLASSIC_60_30_10_PRESET.map((x, i) => ({ ...x, amount: [2500, 3500, 1500, 1500, 1000][i] })); persist(); renderInputs(); renderOutput(); });
  document.getElementById("btn-clear-local")?.addEventListener("click", () => { localStorage.removeItem(CALC_STORAGE_KEY); rows = EQUAL_PRESET.map((x) => ({ ...x, amount: 0 })); inflowInput.value = "0"; renderInputs(); renderOutput(); });

  renderInputs();
  renderOutput();
}
