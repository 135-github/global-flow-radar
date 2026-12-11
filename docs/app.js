(() => {
  "use strict";

  const STORAGE_KEYS = {
    theme: "gfr_theme",
    colorScheme: "gfr_color_scheme",
    portfolio: "gfr_portfolio_v1",
    checklist: "gfr_checklist_v1",
  };

  const DEFAULT_PORTFOLIO = [
    { id: "bond_short", name: "1–3 年短中债", hint: "006484 / 007165 应急缓冲", color: "#38bdf8", amount: 150, target: 20 },
    { id: "bond_mid", name: "3–5 年 & 主动纯债", hint: "007171 / 270048 稳健主力", color: "#60a5fa", amount: 100, target: 30 },
    { id: "bond_long", name: "7–10 年长债", hint: "003376 弹性仓（建议 ≤20%）", color: "#818cf8", amount: 275, target: 15 },
    { id: "us_eq", name: "美股宽基", hint: "标普500 + 纳指100 A类", color: "#f43f5e", amount: 200, target: 15 },
    { id: "cn_eq", name: "A 股核心 & 红利", hint: "中证A500/沪深300 + 红利低波", color: "#10b981", amount: 200, target: 15 },
    { id: "gold", name: "黄金避险对冲", hint: "008701 / 009504 低费A类", color: "#f59e0b", amount: 0, target: 5 },
  ];

  const CHECKLIST_ITEMS = [
    { id: "c1", title: "所有持仓基金均已改为「红利再投资」", sub: "含纯债基金、红利低波、A股宽基及支持修改的QDII（修改后 T+1 复核）" },
    { id: "c2", title: "长期持仓（3年以上）均优先选用低费 A 类", sub: "避免 C 类每年 0.2%–0.4% 销售服务费磨损长期复利" },
    { id: "c3", title: "已精简国内重复的同指数基金", sub: "A股大盘(300/A500)选1只主力+红利低波；美股仅在限购必要时多开拼额度" },
    { id: "c4", title: "7–10 年长债占比控制在总资产 15%–20% 内", sub: "低利率位置防反弹回撤，大头放 1–3 年、3–5 年与主动纯债" },
    { id: "c5", title: "单独留有 3–6 个月生活费应急活钱", sub: "放在余额宝或银行活期，避免急用钱时被迫低点卖股票或交 1.5% 短期赎回费" },
    { id: "c6", title: "每半年核对一次再平衡与止盈线", sub: "单一板块超配 +5% 优先用新资金稀释，A股疯牛/黄金暴涨按纪律分批削峰" },
  ];

  let appState = {
    latest: null,
    history: null,
    etfFilter: "all",
    portfolio: loadPortfolio(),
    checklist: loadChecklist(),
  };

  function loadPortfolio() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.portfolio) || "null");
      if (Array.isArray(saved) && saved.length === DEFAULT_PORTFOLIO.length) {
        return DEFAULT_PORTFOLIO.map((def, idx) => ({
          ...def,
          amount: Number.isFinite(Number(saved[idx]?.amount)) ? Number(saved[idx].amount) : def.amount,
          target: Number.isFinite(Number(saved[idx]?.target)) ? Number(saved[idx].target) : def.target,
        }));
      }
    } catch (_) {}
    return DEFAULT_PORTFOLIO.map((x) => ({ ...x }));
  }

  function savePortfolio() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.portfolio,
        JSON.stringify(appState.portfolio.map(({ id, amount, target }) => ({ id, amount, target })))
      );
    } catch (_) {}
  }

  function loadChecklist() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.checklist) || "{}");
      if (saved && typeof saved === "object") return saved;
    } catch (_) {}
    return {};
  }

  function saveChecklist() {
    try {
      localStorage.setItem(STORAGE_KEYS.checklist, JSON.stringify(appState.checklist));
    } catch (_) {}
  }

  function escHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtSigned(val, decimals = 2, suffix = "") {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return "--";
    const num = Number(val);
    const sign = num > 0 ? "+" : "";
    return `${sign}${num.toFixed(decimals)}${suffix}`;
  }

  function valClass(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n === 0) return "val-flat";
    return n > 0 ? "val-up" : "val-down";
  }

  function badgeHtml(text, level) {
    const safeLevel = ["bullish", "caution", "alert", "neutral"].includes(level) ? level : "neutral";
    return `<span class="badge badge-${safeLevel}">${escHtml(text)}</span>`;
  }

  // ==================== THEME & PREFERENCES ====================
  function initPreferences() {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.theme) || "dark";
    const savedScheme = localStorage.getItem(STORAGE_KEYS.colorScheme) || "cn";
    applyTheme(savedTheme);
    applyColorScheme(savedScheme);

    document.getElementById("btn-theme")?.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      localStorage.setItem(STORAGE_KEYS.theme, next);
      renderAllCharts();
    });

    document.getElementById("btn-color-scheme")?.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-color-scheme") === "cn" ? "intl" : "cn";
      applyColorScheme(next);
      localStorage.setItem(STORAGE_KEYS.colorScheme, next);
      renderAllCharts();
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const lbl = document.getElementById("theme-label");
    if (lbl) lbl.textContent = theme === "dark" ? "浅色" : "深色";
  }

  function applyColorScheme(scheme) {
    document.documentElement.setAttribute("data-color-scheme", scheme);
    const lbl = document.getElementById("color-scheme-label");
    if (lbl) lbl.textContent = scheme === "cn" ? "红涨绿跌" : "绿涨红跌";
  }

  function getCssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  // ==================== TABS ====================
  function initTabs() {
    const btns = document.querySelectorAll(".tab-btn");
    const panels = document.querySelectorAll(".tab-panel");
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        btns.forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.setAttribute("aria-selected", String(b === btn));
        });
        panels.forEach((p) => p.classList.toggle("active", p.id === `panel-${target}`));
        renderAllCharts();
      });
    });
  }

  // ==================== DATA LOADING ====================
  async function loadData() {
    try {
      const [latestRes, histRes] = await Promise.all([
        fetch(`./data/latest.json?t=${Date.now()}`, { cache: "no-store" }),
        fetch(`./data/history.json?t=${Date.now()}`, { cache: "no-store" }),
      ]);
      if (latestRes.ok && histRes.ok) {
        appState.latest = await latestRes.json();
        appState.history = await histRes.json();
        return;
      }
    } catch (_) {
      // Fall back to window.__GLOBAL_FLOW_DATA__ when opened directly via file://
    }

    if (window.__GLOBAL_FLOW_DATA__) {
      appState.latest = window.__GLOBAL_FLOW_DATA__.latest;
      appState.history = window.__GLOBAL_FLOW_DATA__.history;
      return;
    }

    throw new Error("无法加载市场数据文件（docs/data/latest.json 或 bundle.js）。");
  }

  // ==================== RENDER HEADER & SIGNALS ====================
  function renderHeader() {
    const meta = appState.latest?.meta || {};
    const metaLine = document.getElementById("meta-line");
    const pill = document.getElementById("data-mode-pill");
    const banner = document.getElementById("notice-banner");
    const noticeText = document.getElementById("notice-text");

    const updated = (meta.generated_at || "").replace("T", " ").replace("+08:00", " (北京时间)");
    if (metaLine) {
      metaLine.textContent = `交易日 ${meta.trade_date || "--"} · 最近同步 ${updated || "--"}`;
    }

    if (pill) {
      if (meta.is_demo_seed) {
        pill.textContent = "初始基准模式";
        pill.className = "status-pill demo";
      } else {
        pill.textContent = "GitHub 实时同步";
        pill.className = "status-pill live";
      }
    }

    if (banner && noticeText) {
      if (meta.is_demo_seed) {
        noticeText.textContent = meta.status_summary || "当前为初始基准数据，推送到 GitHub 开启 Actions 后将每个交易日自动同步最新交易所行情。";
        banner.classList.remove("hidden");
      } else {
        banner.classList.add("hidden");
      }
    }
  }

  function renderSignalCards() {
    const container = document.getElementById("signal-cards");
    if (!container) return;
    const signals = appState.latest?.overview?.market_signals || [];
    container.innerHTML = signals
      .map(
        (s) => `
        <article class="signal-card">
          <div class="signal-top">
            <span class="signal-title">${escHtml(s.title)}</span>
            ${badgeHtml(s.badge, s.level)}
          </div>
          <div class="signal-metric">${escHtml(s.metric)}</div>
          <div class="signal-sub">${escHtml(s.sub)}</div>
          <div class="signal-advice">${escHtml(s.advice)}</div>
        </article>`
      )
      .join("");
  }

  // ==================== RENDER ETF TABLE ====================
  function initEtfFilters() {
    const group = document.getElementById("etf-filters");
    if (!group) return;
    group.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      appState.etfFilter = btn.dataset.filter || "all";
      group.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
      renderEtfTable();
    });
  }

  function renderEtfTable() {
    const tbody = document.getElementById("etf-tbody");
    if (!tbody) return;
    const list = appState.latest?.cn_etfs || [];
    const filtered = list.filter((item) => {
      if (appState.etfFilter === "inflow") return Number(item.net_flow_yi) > 0;
      if (appState.etfFilter === "anomaly") return Number(item.volume_ratio) >= 1.5 || Math.abs(Number(item.net_flow_yi)) >= 3;
      if (appState.etfFilter === "core") return ["大盘核心", "均衡宽基", "高息红利"].includes(item.category);
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:24px;">当前筛选条件下暂无标的</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((e) => {
        const vrHot = Number(e.volume_ratio) >= 1.5 ? 'style="color:var(--gold);font-weight:700;"' : "";
        return `
        <tr>
          <td>
            <div class="ticker-name">${escHtml(e.name)}</div>
            <div class="ticker-code">${escHtml(e.code)} · ${escHtml(e.exchange)}</div>
          </td>
          <td><span class="muted">${escHtml(e.category)}</span></td>
          <td class="num">${Number(e.price).toFixed(3)}</td>
          <td class="num ${valClass(e.change_pct)}">${fmtSigned(e.change_pct, 2, "%")}</td>
          <td class="num">${Number(e.turnover_yi).toFixed(2)}</td>
          <td class="num" ${vrHot}>${Number(e.volume_ratio).toFixed(2)}x</td>
          <td class="num ${valClass(e.net_flow_yi)}">${fmtSigned(e.net_flow_yi, 2, "")}</td>
          <td class="num">
            <div class="score-bar-wrap">
              <div class="score-track"><div class="score-fill" style="width:${Math.min(100, Math.max(0, Number(e.three_factor_score) || 0))}%"></div></div>
              <span>${escHtml(e.three_factor_score)}</span>
            </div>
          </td>
          <td>${badgeHtml(e.signal, e.signal_level)}</td>
        </tr>`;
      })
      .join("");
  }

  // ==================== RENDER BONDS & GLOBAL ====================
  function renderBondsAndGlobal() {
    const bonds = appState.latest?.bonds || {};
    const pills = document.getElementById("curve-pills");
    if (pills) {
      const cnItems = (bonds.cn_curve || []).map(
        (x) => `
        <div class="curve-pill">
          <span class="muted">中债${escHtml(x.label)}</span>
          <strong>${Number(x.yield).toFixed(2)}%</strong>
          <span class="${valClass(x.change_bp)}">${fmtSigned(x.change_bp, 1, "bp")}</span>
        </div>`
      );
      const us10 = (bonds.us_curve || []).find((x) => x.tenor === "10Y");
      const us2 = (bonds.us_curve || []).find((x) => x.tenor === "2Y");
      const usItems = [us2, us10]
        .filter(Boolean)
        .map(
          (x) => `
          <div class="curve-pill">
            <span class="muted">${escHtml(x.label)}</span>
            <strong>${Number(x.yield).toFixed(2)}%</strong>
            <span class="${valClass(x.change_bp)}">${fmtSigned(x.change_bp, 1, "bp")}</span>
          </div>`
        );
      pills.innerHTML = [...cnItems, ...usItems].join("");
    }

    const guidanceGrid = document.getElementById("bond-guidance-grid");
    if (guidanceGrid) {
      guidanceGrid.innerHTML = (bonds.duration_guidance || [])
        .map(
          (g) => `
          <div class="guidance-card">
            <div class="guidance-top">
              <strong>${escHtml(g.bucket)}</strong>
              ${badgeHtml(g.status, g.level)}
            </div>
            <div class="guidance-funds">参考代码：${escHtml(g.funds)}</div>
            <p class="guidance-note">${escHtml(g.note)}</p>
          </div>`
        )
        .join("");
    }

    const globalTbody = document.getElementById("global-tbody");
    if (globalTbody) {
      const items = appState.latest?.global_markets || [];
      globalTbody.innerHTML = items
        .map(
          (g) => `
          <tr>
            <td>
              <div class="ticker-name">${escHtml(g.name)}</div>
              <div class="ticker-code">${escHtml(g.symbol)} · ${escHtml(g.region)}</div>
            </td>
            <td><span class="muted">${escHtml(g.mapped_fund)}</span></td>
            <td class="num">${Number(g.price).toFixed(g.price < 20 ? 3 : 2)}</td>
            <td class="num ${valClass(g.change_pct)}">${fmtSigned(g.change_pct, 2, "%")}</td>
            <td class="num ${Number(g.drawdown_from_52w_high_pct) <= -8 ? "val-down" : "muted"}">${fmtSigned(g.drawdown_from_52w_high_pct, 1, "%")}</td>
            <td class="num">${Number(g.volume_ratio || 1).toFixed(2)}x</td>
            <td>${badgeHtml(g.dca_tip, g.tip_level)}</td>
          </tr>`
        )
        .join("");
    }
  }

  // ==================== ZERO-DEPENDENCY SVG CHARTS ====================
  function renderEtfFlowChart() {
    const el = document.getElementById("chart-etf-flow");
    if (!el) return;
    const records = (appState.history?.records || []).slice(-20);
    if (!records.length) {
      el.innerHTML = `<p class="muted">暂无历史资金流记录</p>`;
      return;
    }

    const W = 760;
    const H = 235;
    const pad = { top: 20, right: 54, bottom: 32, left: 48 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;

    const flows = records.map((r) => Number(r.cn_etf_net_flow_yi) || 0);
    let cum = 0;
    const cums = flows.map((f) => {
      cum += f;
      return Math.round(cum * 100) / 100;
    });

    const maxBar = Math.max(10, ...flows.map((v) => Math.abs(v))) * 1.15;
    const minCum = Math.min(0, ...cums);
    const maxCum = Math.max(10, ...cums);
    const cumSpan = Math.max(10, maxCum - minCum);

    const yBar = (v) => pad.top + ch / 2 - (v / maxBar) * (ch / 2);
    const zeroY = pad.top + ch / 2;
    const yCum = (v) => pad.top + ch - ((v - minCum) / cumSpan) * ch;

    const stepX = cw / records.length;
    const barW = Math.min(26, Math.max(8, stepX * 0.56));
    const upColor = getCssVar("--up") || "#f43f5e";
    const downColor = getCssVar("--down") || "#10b981";
    const lineColor = getCssVar("--accent") || "#38bdf8";
    const gridColor = getCssVar("--border") || "rgba(148,163,184,0.18)";
    const textColor = getCssVar("--text-muted") || "#94a3b8";

    const bars = records
      .map((r, i) => {
        const v = flows[i];
        const x = pad.left + i * stepX + (stepX - barW) / 2;
        const y = v >= 0 ? yBar(v) : zeroY;
        const h = Math.max(2, Math.abs(yBar(v) - zeroY));
        const fill = v >= 0 ? upColor : downColor;
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${fill}" opacity="0.86"><title>${r.date}: 单日 ${fmtSigned(v, 1, "亿")} | 累计 ${fmtSigned(cums[i], 1, "亿")}</title></rect>`;
      })
      .join("");

    const pts = cums
      .map((v, i) => {
        const x = pad.left + i * stepX + stepX / 2;
        return `${x.toFixed(1)},${yCum(v).toFixed(1)}`;
      })
      .join(" ");

    const dots = cums
      .map((v, i) => {
        const x = pad.left + i * stepX + stepX / 2;
        return `<circle cx="${x.toFixed(1)}" cy="${yCum(v).toFixed(1)}" r="3.2" fill="${lineColor}"><title>${records[i].date} 累计净流: ${fmtSigned(v, 1, "亿")}</title></circle>`;
      })
      .join("");

    const labelStep = Math.max(1, Math.ceil(records.length / 7));
    const xLabels = records
      .map((r, i) => {
        if (i % labelStep !== 0 && i !== records.length - 1) return "";
        const x = pad.left + i * stepX + stepX / 2;
        return `<text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="${textColor}" font-size="11">${r.date.slice(5)}</text>`;
      })
      .join("");

    el.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="核心宽基ETF每日与累计资金流向图">
        <line x1="${pad.left}" y1="${pad.top}" x2="${W - pad.right}" y2="${pad.top}" stroke="${gridColor}" stroke-dasharray="3,3" />
        <line x1="${pad.left}" y1="${zeroY}" x2="${W - pad.right}" y2="${zeroY}" stroke="${gridColor}" stroke-width="1.3" />
        <line x1="${pad.left}" y1="${pad.top + ch}" x2="${W - pad.right}" y2="${pad.top + ch}" stroke="${gridColor}" stroke-dasharray="3,3" />

        <text x="${pad.left - 8}" y="${pad.top + 4}" text-anchor="end" fill="${textColor}" font-size="10">+${maxBar.toFixed(0)}亿</text>
        <text x="${pad.left - 8}" y="${zeroY + 4}" text-anchor="end" fill="${textColor}" font-size="10">0</text>
        <text x="${pad.left - 8}" y="${pad.top + ch + 4}" text-anchor="end" fill="${textColor}" font-size="10">-${maxBar.toFixed(0)}亿</text>

        <text x="${W - pad.right + 8}" y="${pad.top + 4}" text-anchor="start" fill="${lineColor}" font-size="10">累${maxCum.toFixed(0)}亿</text>
        <text x="${W - pad.right + 8}" y="${pad.top + ch + 4}" text-anchor="start" fill="${lineColor}" font-size="10">累${minCum.toFixed(0)}亿</text>

        ${bars}
        <polyline fill="none" stroke="${lineColor}" stroke-width="2.2" stroke-linejoin="round" points="${pts}" />
        ${dots}
        ${xLabels}
      </svg>`;
  }

  function renderYieldCurveChart() {
    const el = document.getElementById("chart-yield-curve");
    if (!el) return;
    const cn = appState.latest?.bonds?.cn_curve || [];
    const us = appState.latest?.bonds?.us_curve || [];
    const tenors = Array.from(new Set([...cn.map((x) => x.tenor), ...us.map((x) => x.tenor)]));
    if (!tenors.length) {
      el.innerHTML = `<p class="muted">暂无收益率曲线数据</p>`;
      return;
    }

    const W = 520;
    const H = 225;
    const pad = { top: 22, right: 24, bottom: 32, left: 44 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;

    const allVals = [...cn.map((x) => x.yield), ...us.map((x) => x.yield)].map(Number).filter(Number.isFinite);
    const minY = Math.max(0, Math.floor((Math.min(...allVals) - 0.3) * 2) / 2);
    const maxY = Math.ceil((Math.max(...allVals) + 0.4) * 2) / 2;
    const spanY = Math.max(1, maxY - minY);

    const xOf = (idx) => pad.left + (tenors.length === 1 ? cw / 2 : (idx / (tenors.length - 1)) * cw);
    const yOf = (v) => pad.top + ch - ((v - minY) / spanY) * ch;

    const cnColor = getCssVar("--cn-line") || "#f43f5e";
    const usColor = getCssVar("--us-line") || "#38bdf8";
    const gridColor = getCssVar("--border") || "rgba(148,163,184,0.18)";
    const textColor = getCssVar("--text-muted") || "#94a3b8";

    const buildSeries = (arr, color) => {
      const map = Object.fromEntries(arr.map((x) => [x.tenor, x]));
      const pts = [];
      let dots = "";
      tenors.forEach((t, idx) => {
        if (!map[t]) return;
        const x = xOf(idx);
        const y = yOf(Number(map[t].yield));
        pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${color}"><title>${t}: ${Number(map[t].yield).toFixed(2)}%</title></circle>
                 <text x="${x.toFixed(1)}" y="${(y - 9).toFixed(1)}" text-anchor="middle" fill="${color}" font-size="10.5" font-weight="600">${Number(map[t].yield).toFixed(2)}%</text>`;
      });
      return `<polyline fill="none" stroke="${color}" stroke-width="2.4" points="${pts.join(" ")}" />${dots}`;
    };

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const val = minY + spanY * t;
      const y = yOf(val);
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-dasharray="3,3" />
              <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${val.toFixed(1)}%</text>`;
    });

    const xTicks = tenors.map(
      (t, idx) => `<text x="${xOf(idx).toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="${textColor}" font-size="11">${escHtml(t)}</text>`
    );

    el.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="中美国债收益率曲线对比">
        ${yTicks.join("")}
        ${buildSeries(cn, cnColor)}
        ${buildSeries(us, usColor)}
        ${xTicks.join("")}
      </svg>`;
  }

  function renderYieldHistoryChart() {
    const el = document.getElementById("chart-yield-history");
    if (!el) return;
    const records = (appState.history?.records || []).slice(-20).filter((r) => r.cn_10y_yield != null || r.us_10y_yield != null);
    if (records.length < 2) {
      el.innerHTML = `<p class="muted">暂无足够历史利率数据</p>`;
      return;
    }

    const W = 520;
    const H = 225;
    const pad = { top: 20, right: 44, bottom: 32, left: 44 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;

    const cnVals = records.map((r) => Number(r.cn_10y_yield)).filter(Number.isFinite);
    const usVals = records.map((r) => Number(r.us_10y_yield)).filter(Number.isFinite);

    const cnMin = Math.min(...cnVals) - 0.08;
    const cnMax = Math.max(...cnVals) + 0.08;
    const usMin = Math.min(...usVals) - 0.1;
    const usMax = Math.max(...usVals) + 0.1;

    const xOf = (i) => pad.left + (i / (records.length - 1)) * cw;
    const yCn = (v) => pad.top + ch - ((v - cnMin) / Math.max(0.05, cnMax - cnMin)) * ch;
    const yUs = (v) => pad.top + ch - ((v - usMin) / Math.max(0.05, usMax - usMin)) * ch;

    const cnColor = getCssVar("--cn-line") || "#f43f5e";
    const usColor = getCssVar("--us-line") || "#38bdf8";
    const gridColor = getCssVar("--border") || "rgba(148,163,184,0.18)";
    const textColor = getCssVar("--text-muted") || "#94a3b8";

    const cnPts = records
      .map((r, i) => (r.cn_10y_yield != null ? `${xOf(i).toFixed(1)},${yCn(Number(r.cn_10y_yield)).toFixed(1)}` : null))
      .filter(Boolean)
      .join(" ");
    const usPts = records
      .map((r, i) => (r.us_10y_yield != null ? `${xOf(i).toFixed(1)},${yUs(Number(r.us_10y_yield)).toFixed(1)}` : null))
      .filter(Boolean)
      .join(" ");

    const step = Math.max(1, Math.ceil(records.length / 5));
    const xTicks = records
      .map((r, i) =>
        i % step === 0 || i === records.length - 1
          ? `<text x="${xOf(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="${textColor}" font-size="10.5">${r.date.slice(5)}</text>`
          : ""
      )
      .join("");

    el.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="中美10年期国债历史走势">
        <line x1="${pad.left}" y1="${pad.top}" x2="${W - pad.right}" y2="${pad.top}" stroke="${gridColor}" stroke-dasharray="3,3" />
        <line x1="${pad.left}" y1="${pad.top + ch / 2}" x2="${W - pad.right}" y2="${pad.top + ch / 2}" stroke="${gridColor}" stroke-dasharray="3,3" />
        <line x1="${pad.left}" y1="${pad.top + ch}" x2="${W - pad.right}" y2="${pad.top + ch}" stroke="${gridColor}" stroke-dasharray="3,3" />

        <text x="${pad.left - 6}" y="${pad.top + 4}" text-anchor="end" fill="${cnColor}" font-size="10">中${cnMax.toFixed(2)}%</text>
        <text x="${pad.left - 6}" y="${pad.top + ch + 4}" text-anchor="end" fill="${cnColor}" font-size="10">中${cnMin.toFixed(2)}%</text>
        <text x="${W - pad.right + 6}" y="${pad.top + 4}" text-anchor="start" fill="${usColor}" font-size="10">美${usMax.toFixed(2)}%</text>
        <text x="${W - pad.right + 6}" y="${pad.top + ch + 4}" text-anchor="start" fill="${usColor}" font-size="10">美${usMin.toFixed(2)}%</text>

        <polyline fill="none" stroke="${cnColor}" stroke-width="2.3" points="${cnPts}" />
        <polyline fill="none" stroke="${usColor}" stroke-width="2.3" stroke-dasharray="5,3" points="${usPts}" />
        ${xTicks}
      </svg>`;
  }

  // ==================== PORTFOLIO REBALANCER ====================
  function initPortfolioSection() {
    const container = document.getElementById("portfolio-inputs");
    if (!container) return;

    const renderInputs = () => {
      container.innerHTML = appState.portfolio
        .map(
          (row, idx) => `
          <div class="p-row">
            <div class="p-label">
              <span class="p-dot" style="background:${row.color}"></span>
              <div>
                <div class="p-name">${escHtml(row.name)}</div>
                <div class="p-hint">${escHtml(row.hint)}</div>
              </div>
            </div>
            <div class="p-input-wrap">
              <label for="amt-${row.id}">当前金额 (元)</label>
              <input id="amt-${row.id}" data-idx="${idx}" data-field="amount" type="number" min="0" step="50" value="${row.amount}" />
            </div>
            <div class="p-input-wrap">
              <label for="tgt-${row.id}">目标 (%)</label>
              <input id="tgt-${row.id}" data-idx="${idx}" data-field="target" type="number" min="0" max="100" step="5" value="${row.target}" />
            </div>
          </div>`
        )
        .join("");
    };

    renderInputs();

    container.addEventListener("input", (e) => {
      const inp = e.target.closest("input[data-idx]");
      if (!inp) return;
      const idx = Number(inp.dataset.idx);
      const field = inp.dataset.field;
      const val = Math.max(0, Number(inp.value) || 0);
      appState.portfolio[idx][field] = val;
      savePortfolio();
      renderPortfolioAnalysis();
    });

    const inflowInput = document.getElementById("new-inflow-input");
    inflowInput?.addEventListener("input", renderPortfolioAnalysis);

    document.querySelectorAll(".quick-amounts .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (inflowInput) {
          inflowInput.value = btn.dataset.add || "1000";
          renderPortfolioAnalysis();
        }
      });
    });

    document.getElementById("btn-reset-portfolio")?.addEventListener("click", () => {
      appState.portfolio = DEFAULT_PORTFOLIO.map((x) => ({ ...x }));
      savePortfolio();
      renderInputs();
      renderPortfolioAnalysis();
    });

    renderPortfolioAnalysis();
    renderChecklist();
  }

  function renderPortfolioAnalysis() {
    const total = appState.portfolio.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
    const targetSum = appState.portfolio.reduce((acc, r) => acc + (Number(r.target) || 0), 0);
    const inflow = Math.max(0, Number(document.getElementById("new-inflow-input")?.value) || 0);

    const totalBadge = document.getElementById("portfolio-total-badge");
    if (totalBadge) totalBadge.textContent = `总资产：¥${total.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const sumBar = document.getElementById("target-sum-bar");
    if (sumBar) {
      if (Math.abs(targetSum - 100) < 0.01) {
        sumBar.className = "target-sum-bar";
        sumBar.textContent = `目标比例合计：100%（其中债券合计 ${
          (appState.portfolio[0].target + appState.portfolio[1].target + appState.portfolio[2].target).toFixed(0)
        }%，股票合计 ${(appState.portfolio[3].target + appState.portfolio[4].target).toFixed(0)}%，黄金 ${appState.portfolio[5].target.toFixed(0)}%）`;
      } else {
        sumBar.className = "target-sum-bar warn";
        sumBar.textContent = `提示：当前目标比例合计为 ${targetSum.toFixed(1)}%，请调整至刚好等于 100% 以获得准确测算。`;
      }
    }

    // Donut Chart
    const donutEl = document.getElementById("chart-portfolio-donut");
    if (donutEl) {
      const size = 166;
      const r = 58;
      const cx = size / 2;
      const cy = size / 2;
      const circ = 2 * Math.PI * r;
      let offset = 0;

      const slices =
        total > 0
          ? appState.portfolio
              .map((row) => {
                const frac = row.amount / total;
                if (frac <= 0) return "";
                const dash = frac * circ;
                const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${row.color}" stroke-width="22" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${row.name}: ${(frac * 100).toFixed(1)}%</title></circle>`;
                offset += dash;
                return seg;
              })
              .join("")
          : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border-strong)" stroke-width="22" />`;

      const legend = appState.portfolio
        .map((row) => {
          const curPct = total > 0 ? (row.amount / total) * 100 : 0;
          const diff = curPct - row.target;
          const diffStr = fmtSigned(diff, 1, "%");
          return `
          <div class="donut-legend-row">
            <span style="display:inline-flex;align-items:center;gap:6px;"><i class="p-dot" style="background:${row.color}"></i>${escHtml(row.name)}</span>
            <span class="num"><strong>${curPct.toFixed(1)}%</strong> <span class="muted">(${diffStr})</span></span>
          </div>`;
        })
        .join("");

      donutEl.innerHTML = `
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-label="资产占比环形图">
          ${slices}
          <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--text-muted)" font-size="11">当前总计</text>
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="var(--text)" font-size="13.5" font-weight="700">¥${Math.round(total).toLocaleString("zh-CN")}</text>
        </svg>
        <div class="donut-legend">${legend}</div>`;
    }

    // Rebalance Suggestions (prioritizing "new cash dilution" without selling!)
    const planEl = document.getElementById("rebalance-plan");
    if (!planEl) return;

    const futureTotal = total + inflow;
    const norm = targetSum > 0 ? targetSum : 100;
    const gaps = appState.portfolio.map((row) => {
      const targetAmt = futureTotal * (row.target / norm);
      const deficit = Math.max(0, targetAmt - row.amount);
      const curPct = total > 0 ? (row.amount / total) * 100 : 0;
      const diffPct = curPct - row.target;
      return { ...row, curPct, diffPct, deficit, exactDelta: targetAmt - row.amount };
    });

    const totalDeficit = gaps.reduce((s, g) => s + g.deficit, 0);
    const allocs = gaps.map((g) => {
      const addMoney = inflow > 0 && totalDeficit > 0 ? (g.deficit / totalDeficit) * inflow : 0;
      return { ...g, addMoney };
    });

    const alerts = allocs.filter((g) => Math.abs(g.diffPct) >= 5);
    const headerHtml =
      alerts.length > 0
        ? `<div class="rebal-item" style="border-color:rgba(245,158,11,0.4);background:var(--gold-soft);">
            <strong>触发再平衡提示：</strong>${alerts
              .map((a) => `${escHtml(a.name)}(${a.diffPct > 0 ? "超配" : "低配"} ${Math.abs(a.diffPct).toFixed(1)}%)`)
              .join("、")}。建议优先用新资金补低配，免交赎回费。
           </div>`
        : `<div class="rebal-item" style="border-color:rgba(16,185,129,0.35);background:var(--status-bull-bg);">
            <strong>仓位结构健康：</strong>所有板块偏离均在 ±5% 以内，按常规计划平稳定投即可。
           </div>`;

    const rowsHtml = allocs
      .map((g) => {
        let tag = badgeHtml("比例贴合", "neutral");
        if (g.diffPct >= 5) tag = badgeHtml(`超配 +${g.diffPct.toFixed(1)}% · 暂停加仓`, "caution");
        else if (g.diffPct <= -5) tag = badgeHtml(`低配 ${g.diffPct.toFixed(1)}% · 优先补仓`, "bullish");

        const actionText =
          inflow > 0
            ? g.addMoney >= 1
              ? `本次新增 ¥${inflow.toLocaleString("zh-CN")} 建议分配 <strong>¥${Math.round(g.addMoney).toLocaleString("zh-CN")}</strong>`
              : `本次新增资金暂不分配，自然等待稀释回目标比例`
            : g.exactDelta > 50
            ? `距目标约差 +¥${Math.round(g.exactDelta).toLocaleString("zh-CN")}`
            : g.exactDelta < -50
            ? `超出目标约 ¥${Math.round(Math.abs(g.exactDelta)).toLocaleString("zh-CN")}`
            : `已接近目标金额`;

        return `
          <div class="rebal-item">
            <div class="rebal-item-head">
              <strong>${escHtml(g.name)}</strong>
              ${tag}
            </div>
            <div class="muted">${actionText}</div>
          </div>`;
      })
      .join("");

    planEl.innerHTML = headerHtml + rowsHtml;
  }

  function renderChecklist() {
    const el = document.getElementById("discipline-checklist");
    if (!el) return;
    el.innerHTML = CHECKLIST_ITEMS.map((item) => {
      const checked = Boolean(appState.checklist[item.id]);
      return `
        <label class="check-card ${checked ? "done" : ""}">
          <input type="checkbox" data-cid="${item.id}" ${checked ? "checked" : ""} />
          <span>
            <span class="check-title">${escHtml(item.title)}</span>
            <span class="check-sub">${escHtml(item.sub)}</span>
          </span>
        </label>`;
    }).join("");

    el.addEventListener("change", (e) => {
      const cb = e.target.closest("input[data-cid]");
      if (!cb) return;
      appState.checklist[cb.dataset.cid] = cb.checked;
      saveChecklist();
      cb.closest(".check-card")?.classList.toggle("done", cb.checked);
    });
  }

  function renderSourceStatus() {
    const el = document.getElementById("source-status-list");
    if (!el) return;
    const sources = appState.latest?.meta?.sources || {};
    const labels = {
      cn_etf: "A股核心 ETF 份额与量能",
      bonds: "中美主权国债收益率",
      global: "全球股票 / 黄金 / 汇率",
    };
    el.innerHTML = Object.entries(labels)
      .map(([key, title]) => {
        const s = sources[key] || { name: "未知", status: "neutral", updated_at: "--" };
        const lvl = s.status === "ok" ? "bullish" : s.status === "demo" ? "caution" : "neutral";
        const stLabel = s.status === "ok" ? "同步正常" : s.status === "demo" ? "初始基准" : "已回退保护";
        return `
          <div class="source-row">
            <div>
              <strong>${escHtml(title)}</strong>
              <div class="muted">${escHtml(s.name)}</div>
            </div>
            ${badgeHtml(stLabel, lvl)}
          </div>`;
      })
      .join("");
  }

  function renderAllCharts() {
    if (!appState.latest) return;
    renderEtfFlowChart();
    renderYieldCurveChart();
    renderYieldHistoryChart();
  }

  async function bootstrap() {
    initPreferences();
    initTabs();
    initEtfFilters();
    initPortfolioSection();

    try {
      await loadData();
      renderHeader();
      renderSignalCards();
      renderEtfTable();
      renderBondsAndGlobal();
      renderSourceStatus();
      renderAllCharts();
    } catch (err) {
      const metaLine = document.getElementById("meta-line");
      if (metaLine) metaLine.textContent = err.message;
    }
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
