import { workspaceHeading, workspaceClock, workspaceMeta } from "./workspace.js";
import { auditView, cacheNotice, disclosureNotice, renderQuality } from "./quality.js";
/**
 * Global Flow Radar v4 — UI Component Renderers
 */

import {
  badgeHtml,
  escHtml,
  fmtAbsTime,
  fmtRelTime,
  formatChartFooter,
  fmtArrowChange,
  fmtNum,
  fmtSigned,
  getShortName,
  sourceStatus,
  isValidNum,
  sourceDotClass,
  valClass,
} from "./format.js";
import { renderSparklineSvg } from "./chartUtils.js";
import { AUTHORITATIVE_INSTITUTIONS, BOND_OFFICIAL_LINKS, getOfficialLinks } from "./links.js";

export { initCalculator } from "./calculator.js";

export function updateMetaLine(state) {
  const meta = state.latest?.meta || {};
  workspaceMeta(meta, state.lastLiveSyncIso);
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
export function renderHeaderStatus(state, errorMsg = null) {
  const meta = state.latest?.meta || {};
  const sources = meta.sources || {};
  updateMetaLine(state);

  const ageHours = (Date.now() - Date.parse(meta.generated_at)) / 3600000;
  const overdue = ageHours > 96;
  const cache = cacheNotice(state.latest);
  const backupOnly = Object.values(sources).some(s => s.status === "fallback") &&
    Object.values(sources).every(s => ["ok", "fallback"].includes(s.status) && !s.missing_fields?.length);
  const disclosure = disclosureNotice(state.latest);
  const pending = disclosure.summary;
  const missing = !state.latest || meta.global_status === "missing";
  const partial = Object.values(sources).some(s => s.status === "partial");
  const pill = document.getElementById("global-status-pill");
  const bar = document.getElementById("alert-bar");
  const msg = document.getElementById("alert-msg");
  const dot = document.getElementById("alert-dot");
  const show = (label, description, status = "degraded") => {
    if (pill) {
      pill.textContent = label;
      pill.className = "status-pill status-" + status;
    }
    if (!bar || !msg || !dot) return;
    bar.className = !description ? "alert-bar hidden" : status === "missing" ? "alert-bar error" : "alert-bar";
    dot.className = status === "missing" ? "status-dot dot-err" : "status-dot dot-warn";
    msg.textContent = description || "";
    const summary = document.getElementById("alert-summary");
    if (summary) {
      const showCoverage = label === "份额待披露" || (state.isOfflineBundle && disclosure.pending);
      summary.textContent = showCoverage
        ? disclosure.overview.slice(5).replaceAll("　"," · ").replace("可计算申赎","申赎") + " · 申赎截至 " + (state.latest.dashboard?.anchor?.slice(5) || "—")
        : status === "missing" || overdue ? description + "　查看" : "查看说明";
      summary.title = description || "";
      summary.classList.toggle("urgent", status === "missing" || overdue);
      summary.closest(".health-line").classList.toggle("pending", showCoverage);
    }
  };
  if (!state.latest) show("加载失败", `数据加载失败（${errorMsg}），请点击重试。`, "missing");
  else if (state.isOfflineBundle) show("离线快照", `已保留截至 ${fmtAbsTime(meta.generated_at)} 的快照。${errorMsg || "联网更新未完成"}`);
  else if (overdue) show("快照延迟", `已超过 96 小时未更新，最后生成于 ${fmtAbsTime(meta.generated_at)}。请核对采集任务。`);
  else if (pending) show("份额待披露", pending);
  else if (cache.summary) show("同日缓存", cache.summary);
  else if (backupOnly) show("使用备用源", meta.status_summary);
  else if (meta.global_status === "ok") show("全部正常", "", "ok");
  else show(missing ? "数据暂缺" : partial ? "部分缺失" : "部分受限",
    meta.status_summary || "部分字段暂不可用。", missing ? "missing" : "degraded");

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

export function renderSubNav(activeTab, onAction) {
  workspaceHeading(activeTab);
  const inner = document.getElementById("subnav-inner");
  if (!inner) return;
  const map = {
    overview: [
      { label: "市场走势", target: "quotes-focus" },
      { label: "自选", target: "v5-watch" },
      { label: "市场宽度与变化", target: "v5-brief" },
      { label: "核心指标", target: "overview-kpis" },
      { label: "观察位速览", target: "v12-overview-strip" },
      { label: "全球热力图", target: "v5-heat" },
      { label: "资金轮动", target: "v5-flow-preview" },
      { label: "市场温度计", target: "sec-temp-gauge" },
      { label: "跨市场对比", target: "sec-ov-norm" },
      { label: "排行与回撤", target: "sec-ov-bottom" },
    ],
    radar: [
      { label: "一键观察预设", target: "sec-v12-presets" },
      { label: "全市场扫描榜", target: "sec-v12-matrix" },
      { label: "具体价格阶梯与历史胜率", target: "sec-v12-spotlight" },
    ],
    macro: [
      { label: "核心指标", target: "macro-kpi-grid", group: "流动性" },
      { label: "美元流动性", target: "sec-macro-us-liq" },
      { label: "实际利率", target: "sec-macro-rates" },
      { label: "中国货币与储备", target: "sec-macro-cn" },
      { label: "政策纪要", target: "sec-v19-policy-compass", group: "政策与周期" },
      { label: "跨市场资金", target: "sec-v7-resonance" },
      { label: "周期四象限", target: "sec-v7-regime" },
      { label: "CFTC 持仓", target: "sec-v7-cot", group: "机构与跨境" },
      { label: "QDII 溢价", target: "sec-v13-qdii" },
      { label: "13F 持仓", target: "sec-v13-13f" },
      { label: "官方来源", target: "sec-macro-sources", group: "数据" },
    ],
    etf: [
      { label: "披露核对", target: "etf-coverage" },
      { label: "资金与轮动", target: "v5-rotation" },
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
    research: [
      { label: "策略验证", target: "sec-v15-strategy-lab", group: "回测" },
      { label: "定投与再平衡", target: "sec-backtest" },
      { label: "多标的叠加", target: "sec-compare", group: "跨市场对比" },
      { label: "四图联动", target: "sec-v8-quad" },
      { label: "相关性矩阵", target: "sec-corr" },
      { label: "风险平价", target: "sec-v8-risk", group: "风险测算" },
      { label: "债券久期", target: "sec-v8-bond-sim" },
      { label: "危机模拟", target: "sec-v8-mc" },
      { label: "经济日历", target: "sec-macro", group: "事件" },
    ],
    calc: [
      { label: "持仓盈亏", target: "sec-portfolio", group: "持仓与账本" },
      { label: "分批账本", target: "sec-v9-fifo" },
      { label: "账单导入", target: "sec-v17-statement-import" },
      { label: "比例试算", target: "sec-calc-main", group: "配置与再平衡" },
      { label: "新增资金", target: "sec-v14-payday" },
      { label: "权重分析", target: "sec-v19-rebalance" },
      { label: "投资纪律", target: "sec-v9-ips" },
      { label: "宏观冲击", target: "sec-v16-war-room", group: "风险与规划" },
      { label: "压力测试", target: "sec-stress-sandbox" },
      { label: "长期现金流", target: "sec-v17-life-planner" },
      { label: "复盘日记", target: "sec-v9-journal", group: "记录与隐私" },
      { label: "加密备份", target: "sec-v9-vault" },
      { label: "知识备忘", target: "sec-calc-memo" },
    ],
    sentinel: [
      { label: "主动哨兵规则", target: "sec-v10-sentinel" },
      { label: "每周IC周报归档", target: "sec-v10-briefs" },
      { label: "名著规则透镜", target: "sec-v19-book-lenses" },
      { label: "可核验研究副驾驶", target: "sec-v10-copilot" },
    ],
    method: [
      { label: "数据健康中心", target: "quality-center" },
      { label: "30日SLA台账", target: "sec-v105-sla" },
      { label: "字段健康状态", target: "method-sources" },
      { label: "权威机构佐证", target: "sec-authority-sources" },
      { label: "中转节点配置", target: "sec-worker-config" },
    ],
    detail: [
      { label: "← 返回列表", action: "detail-back" },
      { label: "核心报价与指标", target: "sec-detail-hero" },
      { label: "交互K线与叠加", target: "sec-detail-kline" },
      { label: "阶段涨跌收益", target: "detail-period-returns" },
      { label: "净申赎估算", target: "detail-etf-flow-card" },
    ],
    explorer: [
      { label: "← 返回上页", action: "detail-back" },
      { label: "即时行情概览", target: "sec-explorer-hero" },
      { label: "EMA20 走势图", target: "sec-explorer-chart" },
      { label: "纳入永久跟踪", target: "sec-explorer-config" },
    ],
  };
  const items = map[activeTab] || [];
  const shortcuts = document.getElementById("section-shortcuts");
  if (shortcuts) {
    const chapters = items.filter(it=>it.group);
    shortcuts.hidden = !chapters.length;
    shortcuts.innerHTML = chapters.map(it=>`<button type="button" data-scroll="${it.target}">${it.group}</button>`).join("");
  }
  inner.innerHTML =
    items
      .map((it) =>
        it.target
          ? `<button class="subnav-pill" type="button" data-scroll="${escHtml(it.target)}">${escHtml(it.label)}</button>`
          : `<button class="subnav-pill" type="button" data-action="${escHtml(it.action)}">${escHtml(it.label)}</button>`
      )
      .join("");

  document.querySelectorAll("#section-shortcuts [data-scroll], #subnav-inner [data-scroll]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const section = document.getElementById(btn.dataset.scroll);
      if (section?.tagName === "DETAILS") section.open = true;
      section?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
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
  workspaceClock(sessions);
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

  const baseIds = ["SPY", "QQQ", "510300", "512890", "HSI", "2800", "3033", "511090", "GLD", "TLT", "BRENT", "DXY", "USDCNY", "VIX"];
  const customIds = Array.from(catalogMap.values())
    .filter((it) => it?.is_custom && !baseIds.includes(it.id))
    .map((it) => it.id)
    .slice(0, 6);
  const ids = [...baseIds, ...customIds];
  const nodes = [];

  for (const id of ids) {
    const item = catalogMap.get(id);
    if (!item) continue;
    const rt = lookupRtQuote(item, rtQuotes);
    const px = rt?.price ?? item.price;
    const chg = rt?.changePct ?? item.change_pct;
    const dec = isValidNum(px) && Number(px) < 20 ? 3 : 2;
    const zhName = getShortName(id, item.name);
    const tip = rt ? `${rt.delayLabel} · ${item.name}${rt.quoteTime ? ` (${rt.quoteTime})` : ""}（点击查看详情）` : `收盘快照 · ${item.name}（点击查看详情）`;
    nodes.push(
      `<a class="ticker-item" href="#/symbol/${encodeURIComponent(id)}" title="${escHtml(tip)}">
        <span class="ticker-id-col">
          <span class="ticker-name">${escHtml(zhName)}</span>
          <span class="ticker-sym">${escHtml(id)}</span>
        </span>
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
        <span class="ticker-id-col">
          <span class="ticker-name">${escHtml(getShortName("GOLD"))}</span>
          <span class="ticker-sym">GC=F</span>
        </span>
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
      <span class="ticker-id-col">
        <span class="ticker-name">美国10年国债</span>
        <span class="ticker-sym">US10Y</span>
      </span>
      <span class="ticker-val">${isValidNum(us10Val) ? `${us10Val.toFixed(3)}%` : "—"}</span>
      <span class="${valClass(us10Bp)}">${fmtSigned(us10Bp, 1, "bp")}</span>
    </a>`
  );
  nodes.push(
    `<a class="ticker-item" href="#/tab/bonds" title="查看中美主权国债收益率曲线">
      <span class="ticker-id-col">
        <span class="ticker-name">中国10年国债</span>
        <span class="ticker-sym">CN10Y</span>
      </span>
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
      ? `<div class="facts-title">指标与数据日期</div>` +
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
  const funds = latest?.cn_etfs || [];
  const meta = latest?.meta?.sources?.cn_etf || {};
  const rankDate = document.getElementById("rank-date");
  if (rankDate) rankDate.textContent = `${meta.flow_as_of || "日期待核验"} · 按净申赎绝对额排序 · ${meta.flow_count ?? "—"}/${meta.flow_total || funds.length} 只`;
  const coverage = document.getElementById("flow-coverage");
  if (coverage) {
    const groups = [
      ["核心宽基", f => f.is_broad, 8],
      ["成长", f => f.category.endsWith("成长"), 2],
      ["红利", f => f.category === "红利因子", 1],
      ["跨境", f => f.category.startsWith("跨境"), 3],
      ["黄金", f => f.category === "商品黄金", 1],
      ["债券", f => f.category === "利率债", 2],
    ];
    coverage.innerHTML = `<div class="coverage-head"><strong>${escHtml(meta.flow_as_of || "—")} · 净申赎估算</strong>
      <span>单位为亿元 · 行情截至 ${escHtml(meta.as_of || "—")}</span></div>
      <div class="coverage-grid">${groups.map(([name, matches, total]) => {
        const subset = funds.filter(matches);
        const valid = subset.filter(f => isValidNum(f.net_flow_yi) && f.flow_as_of === meta.flow_as_of);
        const sum = valid.length === total ? valid.reduce((a, f) => a + f.net_flow_yi, 0) : null;
        const detail = subset.map(f => `<a href="#/symbol/${encodeURIComponent(f.code)}">${escHtml(f.name)} · ${isValidNum(f.net_flow_yi) ? fmtSigned(f.net_flow_yi, 2) : "缺连续份额或估值"}</a>`).join("");
        return `<details><summary><span>${name} <small>${valid.length}/${total}</small></span>
          <b class="${sum == null ? "muted" : valClass(sum)}">${sum == null ? "暂缺" : fmtSigned(sum, 2)}</b></summary>${detail}</details>`;
      }).join("")}</div>
      <div class="coverage-note">展开分类查看成分与缺失项。三因子评分与申赎日对齐，多日统计仅使用连续交易记录。</div>`;
  }
  // 1. Mini ETF net flow ranking
  const rankEl = document.getElementById("mini-etf-rank");
  if (rankEl) {
    const withFlow = (latest?.cn_etfs || []).filter((e) => isValidNum(e.net_flow_yi) && e.flow_as_of === meta.flow_as_of);
    if (!withFlow.length) {
      rankEl.innerHTML = `<div class="chart-empty">当日净申赎暂缺。<br/><span class="muted">待交易所披露并完成采集后更新。</span></div>`;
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
              <span><strong>${escHtml(getShortName(g.id, g.name))}</strong> <span class="muted">${escHtml(g.id)}</span></span>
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

function shareDateNote(e) {
  return e.shares_as_of && e.shares_as_of !== e.as_of
    ? ` <small class="qa-alert">截至 ${escHtml(e.shares_as_of.slice(5))}</small>` : "";
}

function fmtStreakOrStatus(e) {
  if (e?.shares_stale) {
    const dt = e.shares_as_of ? e.shares_as_of.slice(5) : "未知";
    return `<span class="badge badge-warn" title="份额滞后 ${e.shares_age_days || ">7"} 天（截至 ${escHtml(e.shares_as_of || "")}），已从当日汇总剔除">过期 ${escHtml(dt)}</span>`;
  }
  if (!isValidNum(e?.net_flow_yi)) return badgeHtml("待补齐", "warn");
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
    if (filter === "broad" && !e.is_broad) return false;
    if (filter === "style" && !["科创成长", "创业成长", "红利因子"].includes(e.category)) return false;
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
      const navTip = isValidNum(e.nav)
        ? `${e._delayLabel} · 单位净值 ${Number(e.nav).toFixed(4)} (${e.nav_as_of || "—"}) · 折溢价 ${isValidNum(e.premium_pct) ? fmtSigned(e.premium_pct, 2, "%") : "—"}`
        : e._delayLabel;
      const premSub = isValidNum(e.premium_pct) && Math.abs(Number(e.premium_pct)) >= 3.0
        ? `<div class="cell-code" style="color:var(--st-warn)" title="二级市场价格相对官方单位净值折溢价，净申赎已按净值口径测算">折溢 ${fmtSigned(e.premium_pct, 1, "%")}</div>`
        : "";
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
          <td class="num" title="${escHtml(navTip)}">${fmtNum(e._livePrice, 3)}${premSub}</td>
          <td class="num ${valClass(e._liveChg)}">${fmtArrowChange(e._liveChg, 2, "%")}</td>
          <td>${renderSparklineSvg(e.sparkline, e._liveChg)}</td>
          <td class="num">${fmtNum(e.turnover_yi, 2)}</td>
          <td class="num" ${volStyle}>${isValidNum(e.volume_ratio) ? `${Number(e.volume_ratio).toFixed(2)}x` : "—"}</td>
          <td class="num" title="${e.shares_as_of ? `份额日期：${escHtml(e.shares_as_of)}` : "交易所份额暂缺"}">${fmtNum(e.shares_yi, 2)}${shareDateNote(e)}</td>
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
              <span>份额 ${fmtNum(e.shares_yi, 1)}亿${shareDateNote(e)} · 量比 ${isValidNum(e.volume_ratio) ? `${Number(e.volume_ratio).toFixed(2)}x` : "—"}</span>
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
              <button class="star-btn ${starred ? "starred" : ""}" aria-label="切换自选 ${escHtml(g.id)}" aria-pressed="${starred}" data-star="${escHtml(g.id)}" type="button">${starred ? "&#9733;" : "&#9734;"}</button>
              <div>
                <div class="cell-primary">${escHtml(g.name)}</div>
                <div class="cell-code">${escHtml(g.id)} · ${escHtml(g.region)} · ${escHtml(g.as_of || "—")}</div>
              </div>
            </div>
          </td>
          <td class="num" title="${escHtml(g._delayLabel)}">${fmtNum(g._livePrice, dec)}</td>
          <td class="num ${valClass(g._liveChg)}">${fmtArrowChange(g._liveChg, 2, "%")}</td>
          <td>${renderSparklineSvg(g.sparkline, g._liveChg)}</td>
          <td><span class="muted">${escHtml(g.tracked_index)}</span></td>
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
      { label: "中美 10Y 利差 (US10Y − CN10Y)", val: fmtSigned(sp.us_cn_10y_bp, 0, " bp"), sub: bonds.spread_basis ? `${sp.spread_date} · ${fmtNum(bonds.spread_basis.us, 3)}% − ${fmtNum(bonds.spread_basis.cn, 3)}%` : "近 7 日无共同数据" },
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

  const bondAuthEl = document.getElementById("bond-official-links");
  if (bondAuthEl) {
    bondAuthEl.innerHTML =
      `<span class="muted">权威利率佐证直达：</span>` +
      BOND_OFFICIAL_LINKS.map(
        (lk) => `<a class="ext-link-btn ext-link-auth" href="${escHtml(lk.url)}" target="_blank" rel="noopener noreferrer">${escHtml(lk.label)} &#8599;</a>`
      ).join("");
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
    [item.volume_unit === "HKD" ? "20日成交额比(HKD)" : "20日量能比", isValidNum(item.volume_ratio) ? `${Number(item.volume_ratio).toFixed(2)}x` : "—"],
  ];

  metrics.push(["收盘行情来源", item.data_source || "未记录"], ["行情日期", item.as_of || "—"]);
  if (item.expected_close && item.expected_close !== item.as_of) {
    metrics.push(["待更新至", item.expected_close]);
  }
  if (item.volume_review) metrics.push(["量能核验", item.volume_review.reason + " · 原值 " + item.volume_review.raw]);
  if (item.shares_as_of || item.flow_as_of) {
    metrics.push(["份额日期 / 净值日期", `${item.shares_as_of || "—"} / ${item.nav_as_of || "—"}`]);
    metrics.push(["申赎统计日", item.flow_as_of || "—"], ["连续有效记录", `${item.valid_sessions ?? "—"} 个交易日`]);
    metrics.push(["申赎估值口径", item.net_flow_method || "缺连续份额或估值"]);
    metrics.push(["单位净值 / 同日折溢价", isValidNum(item.nav) ? `${Number(item.nav).toFixed(4)} (${isValidNum(item.premium_pct) ? fmtSigned(item.premium_pct, 2, "%") : "—"})` : "—"]);
    metrics.push(["官方总份额", isValidNum(item.shares_yi) ? `${fmtNum(item.shares_yi, 2)} 亿份` : "—"]);
    metrics.push(["份额日变动", isValidNum(item.share_diff_yi) ? `${fmtSigned(item.share_diff_yi, 3)} 亿份` : "—"]);
    metrics.push(["当日 / 5日净申赎", `${isValidNum(item.net_flow_yi) ? fmtSigned(item.net_flow_yi, 2) : "—"} / ${isValidNum(item.flow_5d_yi) ? fmtSigned(item.flow_5d_yi, 2) : "—"} 亿`]);
    metrics.push(["20日累计 / 连流", `${isValidNum(item.flow_20d_yi) ? fmtSigned(item.flow_20d_yi, 2, " 亿") : "—"} · ${item.flow_streak > 0 ? `连入${item.flow_streak}日` : item.flow_streak < 0 ? `连出${Math.abs(item.flow_streak)}日` : "—"}`]);
    metrics.push(["申赎日三因子评分", isValidNum(item.three_factor_score) ? `${item.three_factor_score} (${item.signal})` : item.signal || "—"]);
  }

  document.getElementById("detail-metrics-grid").innerHTML = metrics
    .map(([l, v]) => `<div class="dm-cell"><div class="dm-lbl">${escHtml(l)}</div><div class="dm-val">${escHtml(v)}</div></div>`)
    .join("");

  const audit = document.getElementById("detail-audit");
  if (audit && audit.dataset.key !== `${item.id}/${item.flow_as_of}/${item.as_of}/${item.net_flow_yi}/${item.price_check?.state}`) {
    audit.innerHTML = item.flow_audit ? `<details class="audit-drawer"><summary>核对净申赎计算与行情来源</summary>${auditView(item)}</details>` : "";
    audit.dataset.key = `${item.id}/${item.flow_as_of}/${item.as_of}/${item.net_flow_yi}/${item.price_check?.state}`;
  }
  const links = getOfficialLinks(item);
  const authLinks = links.filter((l) => l.tier === "authority");
  const refLinks = links.filter((l) => l.tier !== "authority");
  const mkLink = (lk) => `<a class="ext-link-btn ${lk.tier === "authority" ? "ext-link-auth" : ""}" href="${escHtml(lk.url)}" target="_blank" rel="noopener noreferrer">${escHtml(lk.label)} &#8599;</a>`;
  document.getElementById("detail-official-links").innerHTML =
    (authLinks.length ? `<span class="muted">独立核验入口：</span>` + authLinks.map(mkLink).join("") : "") +
    (refLinks.length ? `<span class="muted" style="margin-left:${authLinks.length ? "6px" : "0"}">行情参考：</span>` + refLinks.map(mkLink).join("") : "");
}

export function renderMethodSources(latest) {
  renderQuality(latest);
  const el = document.getElementById("method-sources");
  if (!el) return;
  const sources = latest?.meta?.sources || {};
  const map = [
    ["cn_etf", "A 股核心 ETF（行情 + 上交所/深交所官方份额）"],
    ["bonds", "中美主权国债收益率曲线（美国财政部 + 中债估值）"],
    ["global", "全球指数、港股 ETF、商品与外汇"],
    ["southbound", "港股通南向资金（官方披露）"],
  ];
  if (sources.macro) {
    map.push(["macro", "全球宏观流动性水龙头（纽约联储 + 美国财政部 + 央行/外管局/统计局）"]);
  }
  if (sources.cot) {
    map.push(["cot", "CFTC 官方期货机构持仓报告（TFF + Disaggregated 周频）"]);
  }
  if (sources.institutions) {
    map.push(["institutions", "SEC EDGAR 顶级机构 13F 季度持仓 & 伯克希尔 XBRL 财报"]);
  }
  el.innerHTML = map
    .map(([k, title]) => {
      const s = sources[k] || { name: "未知", status: "missing", missing_fields: [], as_of: null, fetched_at: null };
      const lvl = s.status === "ok" ? "ok" : s.status === "missing" ? "err" : "warn";
      const cache = k === "global" && cacheNotice(latest).detail;
      const notice = k === "cn_etf" && disclosureNotice(latest);
      const missStr = notice?.pending ? ` · ${notice.overview}` : cache ? ` · ${cache}` :
        (s.missing_fields || []).length ? ` · 缺失项：${s.missing_fields.join("、")}` : "";
      return `
        <div class="source-item">
          <div>
            <div style="display:flex;align-items:center;gap:6px">
              <span class="status-dot ${sourceDotClass(s.status)}"></span>
              <strong>${escHtml(title)}</strong>
            </div>
            <div class="muted">${escHtml(s.name)}${escHtml(missStr)}</div>
            <div class="muted">数据日期 ${escHtml(s.as_of || "—")}${s.flow_as_of ? ` · 申赎 ${escHtml(s.flow_as_of)}（${s.flow_count}/${s.flow_total} 只）` : ""} · 同步时间：${escHtml(fmtAbsTime(s.fetched_at))}</div>
          </div>
          ${badgeHtml(notice?.pending ? "份额待披露" : cache ? "同日缓存" : sourceStatus(s.status), lvl)}
        </div>`;
    })
    .join("");
  const reviews = (latest?.global_markets || []).filter(x => x.volume_review);
  if (reviews.length) {
    el.insertAdjacentHTML("beforeend", `<details class="review-list" open><summary>异常量能 · 已隔离</summary>
      ${reviews.map(e => `<a href="#/symbol/${encodeURIComponent(e.id)}">${escHtml(e.name)} · ${escHtml(e.volume_review.date)} 原值 ${fmtNum(e.volume_review.raw, 0)}，历史中位数 ${fmtNum(e.volume_review.median, 0)}，未计入量比</a>`).join("")}
    </details>`);
  }
  renderAuthoritySources();
}

export function renderAuthoritySources() {
  const el = document.getElementById("authority-sources-grid");
  if (!el) return;
  const count = document.getElementById("authority-count");
  if (count) count.textContent = `${AUTHORITATIVE_INSTITUTIONS.reduce((n, g) => n + g.items.length, 0)} 个核验入口`;
  el.innerHTML = AUTHORITATIVE_INSTITUTIONS.map(
    (grp) => `<div class="auth-group">
      <h4>${escHtml(grp.group)}</h4>
      <div class="auth-links-list">
        ${grp.items
          .map(
            (it) => `<a class="auth-item" href="${escHtml(it.url)}" target="_blank" rel="noopener noreferrer">
              <div>
                <strong>${escHtml(it.name)} &#8599;</strong>
                <div class="muted">${escHtml(it.role)}</div>
              </div>
            </a>`
          )
          .join("")}
      </div>
    </div>`
  ).join("");
}

export function renderOverviewRadarStrip(latest) {
  const host = document.getElementById("v12-overview-strip");
  if (!host || !latest) return;
  const macroSkip = new Set(["VIX", "DXY", "USDCNY", "USDHKD"]);
  const pool = new Map();
  for (const g of latest.global_markets || []) {
    if (g?.id && !macroSkip.has(g.id)) pool.set(g.id, g);
  }
  for (const e of latest.cn_etfs || []) {
    if (e?.id) pool.set(e.id, { ...(pool.get(e.id) || {}), ...e });
  }
  const items = Array.from(pool.values());
  const dipHits = items
    .filter((x) => isValidNum(x.drawdown_52w_pct) && x.drawdown_52w_pct <= -8)
    .sort((a, b) => a.drawdown_52w_pct - b.drawdown_52w_pct);
  const lowPctHits = items.filter((x) => isValidNum(x.percentile_52w) && x.percentile_52w <= 30);
  const highHits = items
    .filter((x) => isValidNum(x.percentile_52w) && x.percentile_52w >= 90)
    .sort((a, b) => b.percentile_52w - a.percentile_52w);

  const chips = [
    ...dipHits.slice(0, 3).map(
      (x) =>
        `<a class="v12-ov-chip" href="#/tab/radar?sym=${encodeURIComponent(x.id)}"><strong>${escHtml(getShortName(x.id, x.name))}</strong> <span class="val-up">回撤 ${x.drawdown_52w_pct.toFixed(1)}%</span></a>`
    ),
    ...highHits.slice(0, 2).map(
      (x) =>
        `<a class="v12-ov-chip" href="#/tab/radar?sym=${encodeURIComponent(x.id)}"><strong>${escHtml(getShortName(x.id, x.name))}</strong> <span class="val-down">52周 ${x.percentile_52w.toFixed(0)}%分位</span></a>`
    ),
  ].join("");

  host.innerHTML = `
    <div class="v12-ov-left">
      <div class="v12-ov-title">
        <span>条件雷达速览</span>
        <span class="badge badge-ok">回调 &ge;8%：${dipHits.length} 只</span>
        <span class="badge badge-neutral">低分位 &le;30%：${lowPctHits.length} 只</span>
        <span class="badge badge-warn">高位 &ge;90%：${highHits.length} 只</span>
      </div>
      <div class="v12-ov-chips">
        ${chips || '<span class="muted" style="font-size:12px">当前多数标的处于中间区间，点击右侧进入查看具体三档观察价位与历史胜率</span>'}
      </div>
    </div>
    <a class="ctrl-btn active v12-ov-cta" href="#/tab/radar">打开条件雷达（看价格触发位与 5 年胜率） &rarr;</a>
  `;
}
