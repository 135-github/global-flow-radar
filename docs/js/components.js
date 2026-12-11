/**
 * UI Component Renderers:
 * - Horizontal ticker strip
 * - Overview KPI cards & 52W drawdown bars
 * - Sortable & filterable ETF / Global tables
 * - Bond spreads, curve pills & neutral regime cards
 * - Local-only mathematical allocation calculator
 * - Methodology source health panel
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

const CALC_STORAGE_KEY = "gfr_calc_v2";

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

export function renderTickerStrip(latest) {
  const track = document.getElementById("ticker-track");
  if (!track) return;

  const gm = Object.fromEntries((latest?.global_markets || []).map((g) => [g.symbol, g]));
  const us10 = (latest?.bonds?.us_curve || []).find((x) => x.tenor === "10Y");
  const cn10 = (latest?.bonds?.cn_curve || []).find((x) => x.tenor === "10Y");

  const entries = [
    { label: "SPY", val: fmtNum(gm["SPY"]?.price, 2), chg: gm["SPY"]?.change_pct, spark: gm["SPY"]?.sparkline },
    { label: "QQQ", val: fmtNum(gm["QQQ"]?.price, 2), chg: gm["QQQ"]?.change_pct, spark: gm["QQQ"]?.sparkline },
    { label: "510300", val: fmtNum(gm["510300.SS"]?.price, 3), chg: gm["510300.SS"]?.change_pct, spark: gm["510300.SS"]?.sparkline },
    { label: "512890", val: fmtNum(gm["512890.SS"]?.price, 3), chg: gm["512890.SS"]?.change_pct, spark: gm["512890.SS"]?.sparkline },
    { label: "GLD", val: fmtNum(gm["GLD"]?.price, 2), chg: gm["GLD"]?.change_pct, spark: gm["GLD"]?.sparkline },
    { label: "US10Y", val: us10 ? `${Number(us10.yield).toFixed(3)}%` : "—", bp: us10?.change_bp },
    { label: "CN10Y", val: cn10 ? `${Number(cn10.yield).toFixed(3)}%` : "—", bp: cn10?.change_bp },
    { label: "DXY", val: fmtNum(gm["DX-Y.NYB"]?.price, 2), chg: gm["DX-Y.NYB"]?.change_pct },
    { label: "USD/CNY", val: fmtNum(gm["CNY=X"]?.price, 3), chg: gm["CNY=X"]?.change_pct },
  ];

  track.innerHTML = entries
    .map((e) => {
      const chgHtml =
        e.bp !== undefined
          ? `<span class="${valClass(e.bp)}">${fmtSigned(e.bp, 1, "bp")}</span>`
          : `<span class="${valClass(e.chg)}">${fmtArrowChange(e.chg, 2, "%")}</span>`;
      const sparkHtml = e.spark ? renderSparklineSvg(e.spark, e.chg) : "";
      return `<div class="ticker-item">
        <span class="ticker-sym">${escHtml(e.label)}</span>
        <span class="ticker-val">${escHtml(e.val)}</span>
        ${chgHtml}
        ${sparkHtml}
      </div>`;
    })
    .join("");
}

export function renderOverviewKpis(latest) {
  const container = document.getElementById("overview-kpis");
  if (!container) return;
  const signals = latest?.overview?.market_signals || [];
  if (!signals.length) {
    container.innerHTML = `<div class="chart-empty" style="grid-column:1/-1">暂无指标数据</div>`;
    return;
  }

  container.innerHTML = signals
    .map(
      (s) => `
      <article class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-title">${escHtml(s.title)}</span>
          ${badgeHtml(s.badge, s.level, s.formula || "")}
        </div>
        <div class="kpi-val">${escHtml(s.metric)}</div>
        <div class="kpi-sub">${escHtml(s.sub)}</div>
        <div class="kpi-detail" title="${escHtml(s.formula || "")}">${escHtml(s.detail)}</div>
      </article>`
    )
    .join("");
}

export function renderDrawdownBars(latest) {
  const container = document.getElementById("overview-dd-bars");
  if (!container) return;
  const items = (latest?.global_markets || []).filter((g) => g.region !== "外汇");
  if (!items.length) {
    container.innerHTML = `<div class="chart-empty">暂无全球回撤数据</div>`;
    return;
  }

  container.innerHTML = items
    .map((g) => {
      const dd = isValidNum(g.drawdown_52w_pct) ? Math.abs(Number(g.drawdown_52w_pct)) : 0;
      const pctW = Math.min(100, dd * 2.5);
      return `
        <div class="dd-item">
          <div class="dd-head">
            <span><strong>${escHtml(g.name)}</strong> <span class="muted">(${escHtml(g.tracked_index)})</span></span>
            <span>${badgeHtml(g.state_label, g.state_level)} <strong>${fmtSigned(g.drawdown_52w_pct, 2, "%")}</strong></span>
          </div>
          <div class="dd-track"><div class="dd-fill" style="width:${pctW.toFixed(1)}%"></div></div>
        </div>`;
    })
    .join("");
}

function sortRows(rows, sortState) {
  if (!sortState?.key) return rows;
  const { key, dir } = sortState;
  const mult = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = a[key];
    const vb = b[key];
    const aNull = va === null || va === undefined;
    const bNull = vb === null || vb === undefined;
    if (aNull && bNull) return 0;
    if (aNull) return 1;
    if (bNull) return -1;
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * mult;
    return String(va).localeCompare(String(vb), "zh-CN") * mult;
  });
}

export function syncSortHeaders(tableId, sortState) {
  const table = document.getElementById(tableId);
  if (!table) return;
  table.querySelectorAll("th.sortable").forEach((th) => {
    th.classList.remove("sort-asc", "sort-desc");
    if (th.dataset.sort === sortState.key) {
      th.classList.add(sortState.dir === "asc" ? "sort-asc" : "sort-desc");
    }
  });
}

export function renderEtfTable(latest, { filter, query, sort, flash = false }) {
  const tbody = document.getElementById("etf-tbody");
  if (!tbody) return;
  syncSortHeaders("etf-table", sort);

  const q = (query || "").trim().toLowerCase();
  const base = (latest?.cn_etfs || []).filter((item) => {
    if (filter === "volume" && !(isValidNum(item.volume_ratio) && Number(item.volume_ratio) >= 1.5)) return false;
    if (filter === "inflow" && !(isValidNum(item.net_flow_yi) && Number(item.net_flow_yi) > 0)) return false;
    if (filter === "broad" && !["大盘宽基", "均衡宽基", "红利因子"].includes(item.category)) return false;
    if (q) {
      const hay = `${item.code} ${item.name} ${item.index_tracked || ""} ${item.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const rows = sortRows(base, sort);
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="empty-cell">当前条件下暂无匹配的 ETF 标的</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((e) => {
      const volStyle = isValidNum(e.volume_ratio) && Number(e.volume_ratio) >= 1.5 ? 'style="color:var(--accent);font-weight:700"' : "";
      const rowCls = flash ? 'class="flash-update"' : "";
      return `
        <tr ${rowCls}>
          <td class="sticky-col">
            <div class="cell-primary">${escHtml(e.name)}</div>
            <div class="cell-code">${escHtml(e.code)} · ${escHtml(e.exchange)} · ${escHtml(e.index_tracked || "")}</div>
          </td>
          <td><span class="muted">${escHtml(e.category)}</span></td>
          <td class="num">${fmtNum(e.price, 3)}</td>
          <td class="num ${valClass(e.change_pct)}">${fmtArrowChange(e.change_pct, 2, "%")}</td>
          <td>${renderSparklineSvg(e.sparkline, e.change_pct)}</td>
          <td class="num">${fmtNum(e.turnover_yi, 2)}</td>
          <td class="num" ${volStyle}>${isValidNum(e.volume_ratio) ? `${Number(e.volume_ratio).toFixed(2)}x` : "—"}</td>
          <td class="num ${valClass(e.net_flow_yi)}">${fmtSigned(e.net_flow_yi, 2)}</td>
          <td class="num">${isValidNum(e.three_factor_score) ? `${e.three_factor_score}` : "—"}</td>
          <td>${badgeHtml(e.signal, e.signal_level, e.anomaly || "量能40%+净申赎40%+背离20%")}</td>
        </tr>`;
    })
    .join("");
}

export function renderGlobalTable(latest, { filter, query, sort, flash = false }) {
  const tbody = document.getElementById("global-tbody");
  if (!tbody) return;
  syncSortHeaders("global-table", sort);

  const q = (query || "").trim().toLowerCase();
  const base = (latest?.global_markets || []).filter((g) => {
    if (filter !== "all") {
      if (filter === "外汇") {
        if (!["外汇", "美债"].includes(g.region)) return false;
      } else if (g.region !== filter) {
        return false;
      }
    }
    if (q) {
      const hay = `${g.symbol} ${g.name} ${g.tracked_index || ""} ${g.region}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const rows = sortRows(base, sort);
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="empty-cell">当前条件下暂无匹配的全球标的</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((g) => {
      const dec = isValidNum(g.price) && Number(g.price) < 20 ? 3 : 2;
      const rowCls = flash ? 'class="flash-update"' : "";
      return `
        <tr ${rowCls}>
          <td class="sticky-col">
            <div class="cell-primary">${escHtml(g.name)}</div>
            <div class="cell-code">${escHtml(g.symbol)} · ${escHtml(g.region)}</div>
          </td>
          <td><span class="muted">${escHtml(g.tracked_index || "—")}</span></td>
          <td class="num">${fmtNum(g.price, dec)}</td>
          <td class="num ${valClass(g.change_pct)}">${fmtArrowChange(g.change_pct, 2, "%")}</td>
          <td>${renderSparklineSvg(g.sparkline, g.change_pct)}</td>
          <td class="num">${fmtSigned(g.drawdown_52w_pct, 2, "%")}</td>
          <td class="num">${isValidNum(g.percentile_52w) ? `${Number(g.percentile_52w).toFixed(1)}%` : "—"}</td>
          <td class="num">${isValidNum(g.volume_ratio) ? `${Number(g.volume_ratio).toFixed(2)}x` : "—"}</td>
          <td>${badgeHtml(g.state_label, g.state_level, g.state_desc || "")}</td>
        </tr>`;
    })
    .join("");
}

export function renderBondSection(latest) {
  const bonds = latest?.bonds || {};
  const spreads = bonds.spreads || {};

  const strip = document.getElementById("bond-spread-strip");
  if (strip) {
    const items = [
      {
        label: "中美 10Y 利差 (US10Y − CN10Y)",
        val: isValidNum(spreads.us_cn_10y_bp) ? `${fmtSigned(spreads.us_cn_10y_bp, 0, " bp")}` : "—",
        sub: isValidNum(spreads.us_cn_10y_bp) ? "反映两国长端无风险利率分化程度" : "中债或美债 10Y 数据暂缺",
      },
      {
        label: "美债 10Y − 2Y 期限利差",
        val: isValidNum(spreads.us_10y_2y_bp) ? `${fmtSigned(spreads.us_10y_2y_bp, 0, " bp")}` : "—",
        sub: isValidNum(spreads.us_10y_2y_bp)
          ? Number(spreads.us_10y_2y_bp) >= 0
            ? "曲线呈正斜率"
            : "曲线呈倒挂形态"
          : "需同时具备美债 2Y 与 10Y",
      },
      {
        label: "中债 10Y − 2Y 期限利差",
        val: isValidNum(spreads.cn_10y_2y_bp) ? `${fmtSigned(spreads.cn_10y_2y_bp, 0, " bp")}` : "—",
        sub: isValidNum(spreads.cn_10y_2y_bp) ? "反映境内利率曲线陡峭程度" : "中债 2Y 或 10Y 数据暂缺",
      },
    ];
    strip.innerHTML = items
      .map(
        (x) => `
        <div class="spread-box">
          <div class="spread-label">${escHtml(x.label)}</div>
          <div class="spread-val">${escHtml(x.val)}</div>
          <div class="muted">${escHtml(x.sub)}</div>
        </div>`
      )
      .join("");
  }

  const pills = document.getElementById("bond-curve-pills");
  if (pills) {
    const all = [...(bonds.cn_curve || []), ...(bonds.us_curve || [])];
    pills.innerHTML = all.length
      ? all
          .map(
            (x) => `
            <div class="curve-pill" title="数据日期：${escHtml(x.as_of || "—")}">
              <span class="muted">${escHtml(x.label)}</span>
              <strong>${fmtNum(x.yield, 3, "%")}</strong>
              <span class="${valClass(x.change_bp)}">${fmtSigned(x.change_bp, 1, "bp")}</span>
            </div>`
          )
          .join("")
      : `<span class="muted">暂无国债收益率明细</span>`;
  }

  const regime = document.getElementById("bond-regime-grid");
  if (regime) {
    regime.innerHTML = (bonds.regime_notes || [])
      .map(
        (n) => `
        <div class="regime-card">
          <div class="regime-top">
            <strong>${escHtml(n.bucket)}</strong>
            ${badgeHtml(n.status, n.level)}
          </div>
          <div class="regime-metric">${escHtml(n.metric)}</div>
          <p class="muted" style="margin:0">${escHtml(n.note)}</p>
        </div>`
      )
      .join("");
  }
}

export function renderMethodSources(latest) {
  const el = document.getElementById("method-sources");
  if (!el) return;
  const sources = latest?.meta?.sources || {};
  const map = [
    ["cn_etf", "A 股核心宽基 ETF（行情 / 份额）"],
    ["bonds", "中美主权国债收益率曲线"],
    ["global", "全球跨市场资产与外汇"],
  ];

  el.innerHTML = map
    .map(([key, title]) => {
      const s = sources[key] || { name: "未知", status: "missing", as_of: null, fetched_at: null };
      const lvl = s.status === "ok" ? "ok" : s.status === "missing" ? "err" : "warn";
      return `
        <div class="source-item">
          <div>
            <div style="display:flex;align-items:center;gap:6px">
              <span class="status-dot ${sourceDotClass(s.status)}"></span>
              <strong>${escHtml(title)}</strong>
            </div>
            <div class="muted" style="margin-top:2px">${escHtml(s.name)}</div>
            <div class="muted">数据日期：${escHtml(s.as_of || "—")} · 拉取时间：${escHtml(fmtAbsTime(s.fetched_at))}</div>
          </div>
          ${badgeHtml(s.status.toUpperCase(), lvl)}
        </div>`;
    })
    .join("");
}

// ==================== LOCAL ALLOCATION CALCULATOR ====================
export function initCalculator() {
  let rows = loadCalcRows();
  const rowsEl = document.getElementById("calc-rows");
  const inflowInput = document.getElementById("calc-inflow");
  if (!rowsEl) return;

  function loadCalcRows() {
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
    try {
      localStorage.setItem(
        CALC_STORAGE_KEY,
        JSON.stringify(rows.map(({ id, amount, target }) => ({ id, amount, target })))
      );
    } catch (_) {}
  }

  function renderInputs() {
    rowsEl.innerHTML = rows
      .map(
        (r, idx) => `
        <div class="calc-row">
          <div class="calc-name-wrap">
            <span class="calc-swatch" style="background:${r.color}"></span>
            <strong>${escHtml(r.name)}</strong>
          </div>
          <div class="calc-field">
            <label for="c-amt-${r.id}">当前市值 (元)</label>
            <input id="c-amt-${r.id}" class="num-input" data-idx="${idx}" data-field="amount" type="number" min="0" step="100" value="${r.amount}" />
          </div>
          <div class="calc-field">
            <label for="c-tgt-${r.id}">目标 (%)</label>
            <input id="c-tgt-${r.id}" class="num-input" data-idx="${idx}" data-field="target" type="number" min="0" max="100" step="5" value="${r.target}" />
          </div>
        </div>`
      )
      .join("");
  }

  function renderOutput() {
    const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const targetSum = rows.reduce((s, r) => s + (Number(r.target) || 0), 0);
    const inflow = Math.max(0, Number(inflowInput?.value) || 0);

    const chip = document.getElementById("calc-total-chip");
    if (chip) chip.textContent = `合计：¥${fmtNum(total, 2)}`;

    const sumEl = document.getElementById("calc-sum-status");
    if (sumEl) {
      if (Math.abs(targetSum - 100) < 0.01) {
        sumEl.className = "sum-status";
        sumEl.textContent = "目标权重合计：100.0%（数学校验通过，以下仅算术结果，不构成配置建议）";
      } else {
        sumEl.className = "sum-status warn";
        sumEl.textContent = `当前目标权重合计为 ${targetSum.toFixed(1)}%，请调整至 100% 以得到精确比例测算。`;
      }
    }

    const donutEl = document.getElementById("calc-donut");
    if (donutEl) {
      const size = 156;
      const rad = 54;
      const cx = size / 2;
      const cy = size / 2;
      const circ = 2 * Math.PI * rad;
      let offset = 0;

      const slices =
        total > 0
          ? rows
              .map((r) => {
                const frac = r.amount / total;
                if (frac <= 0) return "";
                const dash = frac * circ;
                const s = `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="${r.color}" stroke-width="20" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
                offset += dash;
                return s;
              })
              .join("")
          : `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="var(--border-strong)" stroke-width="20" />`;

      const leg = rows
        .map((r) => {
          const pct = total > 0 ? (r.amount / total) * 100 : 0;
          const diff = total > 0 ? pct - r.target : null;
          return `<div class="donut-leg-row">
            <span style="display:inline-flex;align-items:center;gap:6px"><i class="calc-swatch" style="background:${r.color}"></i>${escHtml(r.name)}</span>
            <span><strong>${pct.toFixed(1)}%</strong> <span class="muted">(${diff != null ? fmtSigned(diff, 1, "%") : "—"})</span></span>
          </div>`;
        })
        .join("");

      donutEl.innerHTML = `
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-label="资产比例环形图">
          ${slices}
          <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--text-sec)" font-size="11">当前市值</text>
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="700">¥${Math.round(total).toLocaleString("en-US")}</text>
        </svg>
        <div class="donut-legend">${leg}</div>`;
    }

    const listEl = document.getElementById("calc-result-list");
    if (!listEl) return;

    const futureTotal = total + inflow;
    const norm = targetSum > 0 ? targetSum : 100;
    const calcs = rows.map((r) => {
      const targetAmt = futureTotal * (r.target / norm);
      const deficit = Math.max(0, targetAmt - r.amount);
      const curPct = total > 0 ? (r.amount / total) * 100 : 0;
      const diffPct = total > 0 ? curPct - r.target : 0;
      return { ...r, targetAmt, deficit, curPct, diffPct, delta: targetAmt - r.amount };
    });
    const totalDef = calcs.reduce((s, c) => s + c.deficit, 0);

    listEl.innerHTML = calcs
      .map((c) => {
        let tag = badgeHtml("在 ±5% 区间内", "neutral");
        if (total === 0) tag = badgeHtml("待输入市值", "missing");
        else if (c.diffPct >= 5) tag = badgeHtml(`高于目标 +${c.diffPct.toFixed(1)}%`, "warn");
        else if (c.diffPct <= -5) tag = badgeHtml(`低于目标 ${c.diffPct.toFixed(1)}%`, "low");

        const addAmt = inflow > 0 && totalDef > 0 ? (c.deficit / totalDef) * inflow : 0;
        const desc =
          inflow > 0
            ? `新增 ¥${fmtNum(inflow, 0)} 按缺口比例试算分摊：<strong>¥${fmtNum(Math.round(addAmt), 0)}</strong>`
            : total > 0
            ? `与目标市值差额：<strong>${fmtSigned(Math.round(c.delta), 0, " 元")}</strong>`
            : "输入当前各资产市值后自动测算偏离度。";

        return `<div class="rebal-row">
          <div class="rebal-top"><strong>${escHtml(c.name)}</strong>${tag}</div>
          <div class="muted">${desc}</div>
        </div>`;
      })
      .join("");
  }

  rowsEl.addEventListener("input", (e) => {
    const inp = e.target.closest("input[data-idx]");
    if (!inp) return;
    const idx = Number(inp.dataset.idx);
    rows[idx][inp.dataset.field] = Math.max(0, Number(inp.value) || 0);
    persist();
    renderOutput();
  });

  inflowInput?.addEventListener("input", renderOutput);

  document.querySelectorAll("[data-inflow]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (inflowInput) {
        inflowInput.value = btn.dataset.inflow || "0";
        renderOutput();
      }
    });
  });

  document.getElementById("btn-preset-equal")?.addEventListener("click", () => {
    rows = EQUAL_PRESET.map((x) => ({ ...x, amount: 2000 }));
    persist();
    renderInputs();
    renderOutput();
  });

  document.getElementById("btn-preset-classic")?.addEventListener("click", () => {
    rows = CLASSIC_60_30_10_PRESET.map((x, i) => ({
      ...x,
      amount: [2500, 3500, 1500, 1500, 1000][i],
    }));
    persist();
    renderInputs();
    renderOutput();
  });

  document.getElementById("btn-clear-local")?.addEventListener("click", () => {
    try {
      localStorage.removeItem(CALC_STORAGE_KEY);
    } catch (_) {}
    rows = EQUAL_PRESET.map((x) => ({ ...x, amount: 0 }));
    if (inflowInput) inflowInput.value = "0";
    renderInputs();
    renderOutput();
  });

  renderInputs();
  renderOutput();
}
