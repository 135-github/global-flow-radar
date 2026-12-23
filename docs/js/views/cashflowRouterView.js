/**
 * Global Flow Radar V14.0 — Payday Execution & Smart Rebalance Desk View
 * Lazy-loaded inside #/tab/calc (zero first-paint JS bloat).
 * Connects Wealth OS FIFO ledger + IPS targets + V12 Setup Radar + V13 QDII Premium Guard
 * into a 1-click zero-sell allocation & closed-loop ledger/journal execution workflow.
 */

import { escHtml, fmtNum, fmtSigned } from "../format.js";
import { exportCsv } from "../exporter.js";
import {
  DEFAULT_IPS_CONFIG,
  STORAGE_KEYS,
  computeFifoLedger,
  loadLocalJson,
  saveLocalJson,
  todayIsoLocal,
} from "../wealthOs.js";
import {
  PAYDAY_STORAGE_KEY,
  PAYDAY_TEMPLATES,
  buildConfigFromLedger,
  buildPaydayCommitPayload,
  computePaydayExecutionPlan,
  normalizePaydayConfig,
} from "../cashflowRouter.js";

function fmtCny(v, d = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return `¥${n.toLocaleString("zh-CN", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}

/**
 * Pure SVG comparing Before vs After weight drift vs user's Target % across all sleeves.
 */
export function buildDriftCompareSvg(plan) {
  const rows = (plan?.rows || []).filter((r) => r.targetPct > 0 || r.currentWeightPct > 0 || r.afterWeightPct > 0);
  if (!rows.length) return `<div class="chart-empty">请设置目标配置比例</div>`;

  const rowH = 34;
  const W = 680;
  const padL = 122;
  const padR = 76;
  const padT = 22;
  const H = padT + rows.length * rowH + 14;
  const plotW = W - padL - padR;
  const maxPct = Math.max(50, ...rows.flatMap((r) => [r.targetPct, r.currentWeightPct, r.afterWeightPct])) * 1.1;
  const xOf = (pct) => padL + (Math.max(0, pct) / maxPct) * plotW;

  const bars = rows
    .map((r, i) => {
      const y = padT + i * rowH;
      const curW = Math.max(0, xOf(r.currentWeightPct) - padL);
      const aftW = Math.max(0, xOf(r.afterWeightPct) - padL);
      const tgtX = xOf(r.targetPct);
      return `<g>
        <text x="${padL - 8}" y="${y + 15}" text-anchor="end" fill="var(--text)" font-size="11.5" font-weight="600">${escHtml(r.label)}</text>
        <rect x="${padL}" y="${y + 2}" width="${plotW}" height="20" rx="4" fill="var(--border)" opacity="0.28" />
        <rect x="${padL}" y="${y + 3}" width="${curW.toFixed(1)}" height="8" rx="2" fill="var(--text-sec)" opacity="0.55">
          <title>注入前：${r.currentWeightPct.toFixed(1)}%</title>
        </rect>
        <rect x="${padL}" y="${y + 13}" width="${aftW.toFixed(1)}" height="8" rx="2" fill="${escHtml(r.color)}">
          <title>注入后：${r.afterWeightPct.toFixed(1)}% (目标 ${r.targetPct}%)</title>
        </rect>
        <line x1="${tgtX.toFixed(1)}" y1="${y}" x2="${tgtX.toFixed(1)}" y2="${y + 24}" stroke="var(--accent)" stroke-width="2" stroke-dasharray="3,2" />
        <text x="${W - padR + 8}" y="${y + 15}" fill="var(--text-sec)" font-size="11">${r.currentWeightPct.toFixed(1)}% &rarr; <tspan fill="var(--text)" font-weight="700">${r.afterWeightPct.toFixed(1)}%</tspan></text>
      </g>`;
    })
    .join("");

  return `<svg class="v14-drift-svg simple-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="注入前后配置偏离收敛对比图">
    <text x="${padL}" y="13" fill="var(--text-sec)" font-size="10.5">灰条：注入前占比 · 彩条：本次免卖单注入后占比 · 金色虚线：自设目标占比</text>
    ${bars}
  </svg>`;
}

/**
 * Pure HTML builder for the Payday Execution Plan table rows.
 */
export function buildPaydayTableHtml(plan) {
  const rows = plan?.rows || [];
  if (!rows.length) return "";

  return rows
    .map((r) => {
      const guardBadge = r.blocked
        ? `<span class="badge badge-err" title="${escHtml(r.blockedReason)}">已熔断暂存</span>`
        : r.parkedInCny > 0
        ? `<span class="badge badge-warn">含暂存 ${fmtCny(r.parkedInCny)}</span>`
        : r.qdiiPremiumPct != null && r.qdiiPremiumPct >= 2.0
        ? `<span class="badge badge-warn">溢价 +${r.qdiiPremiumPct.toFixed(1)}%</span>`
        : r.setupStatusId && ["resonance_entry", "dip_entry", "trend_entry"].includes(r.setupStatusId)
        ? `<span class="badge badge-ok">${escHtml(r.setupStatusLabel)}</span>`
        : `<span class="badge badge-neutral">${escHtml(r.setupStatusLabel)}</span>`;

      const allocHtml =
        r.allocatedCny > 0
          ? `<strong class="val-up mono">${fmtCny(r.allocatedCny, 0)}</strong>`
          : r.redirectedOutCny > 0
          ? `<span class="muted">¥0 <small>(原 ${fmtCny(r.redirectedOutCny)} 暂存)</small></span>`
          : `<span class="muted">¥0</span>`;

      const pxTxt = r.unitPrice != null ? `${fmtNum(r.unitPrice, r.unitPrice < 20 ? 3 : 2)} ${r.currency}` : "按净值";

      return `<tr class="${r.blocked ? "v13-prem-high" : r.allocatedCny > 0 ? "v14-row-alloc" : ""}">
        <td>
          <strong>${escHtml(r.label)}</strong>
          <div class="muted" style="font-size:11px">现持 ${fmtCny(r.currentValueCny)} (${r.currentWeightPct.toFixed(1)}%)</div>
        </td>
        <td class="num">
          <input class="num-input v14-pct-input" type="number" min="0" max="100" step="1" data-v14-pct="${escHtml(r.category)}" value="${r.targetPct}" aria-label="${escHtml(r.label)} 目标比例" />
        </td>
        <td>
          <input class="num-input v14-sym-input" type="text" maxlength="16" data-v14-sym="${escHtml(r.category)}" value="${escHtml(r.symbol)}" aria-label="${escHtml(r.label)} 执行标的" />
          <div class="muted" style="font-size:11px">${escHtml(r.symbolName)} · ${escHtml(pxTxt)}</div>
        </td>
        <td class="num mono">${fmtSigned(r.driftBeforePct, 1, "%")}</td>
        <td>${guardBadge}${r.blockedReason ? `<div class="muted" style="font-size:10.5px;margin-top:2px">${escHtml(r.blockedReason)}</div>` : ""}</td>
        <td class="num">${allocHtml}</td>
        <td class="num mono">${r.estShares != null ? fmtNum(r.estShares, 2) : "—"}</td>
        <td class="num mono"><strong>${r.afterWeightPct.toFixed(1)}%</strong> <small class="muted">(${fmtSigned(r.driftAfterPct, 1, "%")})</small></td>
      </tr>`;
    })
    .join("");
}

/**
 * Pure HTML builder for FIFO Overweight Rebalance Trim advisories.
 */
export function buildTrimAdvisoryHtml(plan) {
  if (!plan) return "";
  if (plan.zeroSellBalanced) {
    return `<div class="v9-alert-banner v9-alert-ok">免卖单再平衡已达标：所有大类在注入新资金后均位于自设 ±${plan.rebalanceBandPct}% 容忍带内，无需卖出老仓位（卖出摩擦 ¥0.00）。</div>`;
  }
  const items = plan.trimAdvisories
    .map((t) => {
      const feeLine =
        t.feeNowCny != null
          ? `若按 FIFO 今日调出 ${fmtCny(t.excessCny)}，估算赎回费 <strong>${fmtCny(t.feeNowCny, 2)}</strong>${
              t.bestWaitDays != null && t.bestWaitSavingsCny > 0
                ? `；<span class="val-up">若再等 ${t.bestWaitDays} 天调出，可省手续费 ${fmtCny(t.bestWaitSavingsCny, 2)}</span>`
                : t.penaltyExposedCny > 0
                ? `（含短期 1.5% 高费敞口 ${fmtCny(t.penaltyExposedCny)}）`
                : "（已进入低/免赎回费区间）"
            }`
          : `超配金额约 <strong>${fmtCny(t.excessCny)}</strong>（账本暂无该类可核销批次）`;
      return `<div class="v14-trim-row">
        <div>
          <strong>${escHtml(t.label)}</strong>
          <span class="badge badge-warn">注入后 ${t.afterWeightPct.toFixed(1)}% vs 目标 ${t.targetPct}% (+${t.driftAfterPct.toFixed(1)}%)</span>
        </div>
        <div class="muted" style="font-size:12px">${feeLine}</div>
      </div>`;
    })
    .join("");

  return `<div class="v14-trim-box">
    <div class="v14-trim-title">超配复核与 FIFO 低费调出提示（超出自设 +${plan.rebalanceBandPct}% 容忍带）</div>
    ${items}
  </div>`;
}

export function initCashflowRouterView(deps = {}) {
  const host = document.getElementById("sec-v14-payday");
  if (!host) return { refresh() {}, redrawTheme() {} };

  let config = normalizePaydayConfig(loadLocalJson(PAYDAY_STORAGE_KEY, null));
  let lastPlan = null;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  function saveConfig() {
    saveLocalJson(PAYDAY_STORAGE_KEY, config);
  }

  function showToast(msg, isWarn = false) {
    const el = $("v14-payday-toast");
    if (!el) return;
    el.textContent = msg;
    el.className = `v9-alert-banner ${isWarn ? "v9-alert-warn" : "v9-alert-ok"}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 4500);
  }

  function buildCurrentLedger() {
    const latest = deps.getLatest?.();
    const catalog = deps.getCatalog?.();
    const rtQuotes = deps.getRtQuotes?.() || {};
    const txs = loadLocalJson(STORAGE_KEYS.lots, []);
    const fxRates = { CNY: 1, USD: 7.25, HKD: 0.93 };
    const usdRow = catalog?.get?.("USDCNY") || (latest?.global_markets || []).find((g) => g.id === "USDCNY");
    const hkdCnyRow = catalog?.get?.("HKDCNY") || (latest?.global_markets || []).find((g) => g.id === "HKDCNY");
    const usdHkdRow = (latest?.global_markets || []).find((g) => g.id === "USDHKD");
    if (usdRow?.price > 5 && usdRow.price < 10) fxRates.USD = usdRow.price;
    if (hkdCnyRow?.price > 0.5 && hkdCnyRow.price < 1.5) fxRates.HKD = hkdCnyRow.price;
    else if (usdHkdRow?.price > 5 && usdHkdRow.price < 10) fxRates.HKD = Number((fxRates.USD / usdHkdRow.price).toFixed(4));

    const priceMap = {};
    if (catalog) {
      for (const [id, it] of catalog.entries()) {
        const rt = it.qt && rtQuotes[it.qt]?.price ? rtQuotes[it.qt].price : null;
        if (rt || it.price) priceMap[id] = rt || it.price;
      }
    }
    return {
      ledger: computeFifoLedger(Array.isArray(txs) ? txs : [], { priceMap, fxRates, refDateIso: todayIsoLocal() }),
      fxRates,
    };
  }

  function syncControls() {
    const amt = $("v14-payday-amount");
    if (amt && document.activeElement !== amt) amt.value = String(config.amountCny);
    const qChk = $("v14-guard-qdii");
    if (qChk) qChk.checked = Boolean(config.guardQdiiPremium);
    const oChk = $("v14-guard-overheat");
    if (oChk) oChk.checked = Boolean(config.guardOverheat);
    const qMax = $("v14-qdii-max");
    if (qMax && document.activeElement !== qMax) qMax.value = String(config.qdiiMaxPremPct);
    const parkSel = $("v14-park-cat");
    if (parkSel) parkSel.value = config.parkCategory;
    host.querySelectorAll("[data-v14-tpl]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.v14Tpl === config.templateId);
    });
  }

  function renderPlanOnly() {
    const latest = deps.getLatest?.();
    const catalog = deps.getCatalog?.();
    const rtQuotes = deps.getRtQuotes?.() || {};
    const ips = { ...DEFAULT_IPS_CONFIG, ...(loadLocalJson(STORAGE_KEYS.ips, {}) || {}) };
    const { ledger, fxRates } = buildCurrentLedger();

    lastPlan = computePaydayExecutionPlan({
      ledger,
      config,
      ipsConfig: ips,
      latest,
      catalogMap: catalog,
      rtQuotes,
      fxRates,
      refDateIso: todayIsoLocal(),
    });

    const setTxt = (id, t) => {
      const el = $(id);
      if (el) el.textContent = t;
    };
    setTxt("v14-kpi-after-total", fmtCny(lastPlan.afterTotalCny));
    setTxt("v14-kpi-drift", `${lastPlan.maxDriftBeforePct.toFixed(1)}% -> ${lastPlan.maxDriftAfterPct.toFixed(1)}%`);
    setTxt("v14-kpi-guarded", lastPlan.guardedCount > 0 ? `${lastPlan.guardedCount} 项 (暂存 ${fmtCny(lastPlan.parkedTotalCny)})` : "0 项 (全部放行)");
    setTxt("v14-kpi-status", lastPlan.zeroSellBalanced ? "免卖单已达标 (¥0摩擦)" : `${lastPlan.trimAdvisories.length} 类超容忍带`);

    const sumPct = config.sleeves.reduce((s, x) => s + Number(x.targetPct || 0), 0);
    const sumBadge = $("v14-target-sum-badge");
    if (sumBadge) {
      sumBadge.textContent = `目标合计 ${sumPct.toFixed(1)}%`;
      sumBadge.className = `badge ${Math.abs(sumPct - 100) <= 0.2 ? "badge-ok" : "badge-warn"}`;
    }

    const tbody = $("v14-payday-tbody");
    if (tbody) tbody.innerHTML = buildPaydayTableHtml(lastPlan);

    const svgHost = $("v14-drift-svg-host");
    if (svgHost) svgHost.innerHTML = buildDriftCompareSvg(lastPlan);

    const trimHost = $("v14-trim-host");
    if (trimHost) trimHost.innerHTML = buildTrimAdvisoryHtml(lastPlan);
  }

  function refresh() {
    syncControls();
    renderPlanOnly();
  }

  host.addEventListener("click", (e) => {
    const amtChip = e.target.closest("[data-v14-amt]");
    if (amtChip) {
      config.amountCny = Number(amtChip.dataset.v14Amt) || 5000;
      saveConfig();
      refresh();
      return;
    }

    const tplBtn = e.target.closest("[data-v14-tpl]");
    if (tplBtn) {
      const id = tplBtn.dataset.v14Tpl;
      if (id === "from_ledger") {
        const { ledger } = buildCurrentLedger();
        if (!ledger.summary.totalMarketValueCny) {
          showToast("当前 FIFO 账本为空，请先录入或载入示例批次再导入比例。", true);
          return;
        }
        config = buildConfigFromLedger(ledger, config);
        saveConfig();
        refresh();
        showToast("已按您当前 FIFO 账本实时权重与代表标的生成目标配置。");
      } else if (PAYDAY_TEMPLATES[id]) {
        config = normalizePaydayConfig({
          ...config,
          templateId: id,
          sleeves: PAYDAY_TEMPLATES[id].sleeves,
        });
        saveConfig();
        refresh();
      }
      return;
    }

    if (e.target.closest("#btn-v14-normalize")) {
      config = normalizePaydayConfig(config);
      saveConfig();
      refresh();
      showToast("目标比例已归一化至 100.0%。");
      return;
    }

    if (e.target.closest("#btn-v14-commit")) {
      if (!lastPlan) return;
      const { transactions, journalEntry } = buildPaydayCommitPayload(lastPlan, {
        latest: deps.getLatest?.(),
        macro: deps.getMacroSnapshot?.(),
        dateIso: todayIsoLocal(),
      });
      if (!transactions.length) {
        showToast("本次无大于 ¥0 的分配项可写入。", true);
        return;
      }
      const existingLots = loadLocalJson(STORAGE_KEYS.lots, []);
      const nextLots = [...(Array.isArray(existingLots) ? existingLots : []), ...transactions];
      saveLocalJson(STORAGE_KEYS.lots, nextLots);

      if (journalEntry) {
        const existingJrn = loadLocalJson(STORAGE_KEYS.journal, []);
        const nextJrn = [journalEntry, ...(Array.isArray(existingJrn) ? existingJrn : [])];
        saveLocalJson(STORAGE_KEYS.journal, nextJrn);
      }

      deps.onCommitted?.();
      refresh();
      showToast(`已完成闭环执行：写入 ${transactions.length} 笔 FIFO 批次，并自动封印 1 条决策复盘日记（总计 ${fmtCny(lastPlan.amountCny)}）。`);
      return;
    }

    if (e.target.closest("#btn-v14-export-csv")) {
      if (!lastPlan?.rows?.length) return;
      exportCsv(
        `payday-execution-plan-${todayIsoLocal()}.csv`,
        ["资产大类", "目标占比(%)", "执行标的", "名称", "当前市值(CNY)", "当前占比(%)", "本次分配(CNY)", "估算份数", "注入后占比(%)", "保护状态"],
        lastPlan.rows.map((r) => [
          r.label,
          r.targetPct,
          r.symbol,
          r.symbolName,
          r.currentValueCny,
          r.currentWeightPct,
          r.allocatedCny,
          r.estShares ?? "",
          r.afterWeightPct,
          r.blockedReason || r.setupStatusLabel,
        ])
      );
      showToast("已导出本月发薪日执行核对单 CSV。");
    }
  });

  host.addEventListener("input", (e) => {
    if (e.target.id === "v14-payday-amount") {
      const v = Number(e.target.value);
      if (Number.isFinite(v) && v >= 100) {
        config.amountCny = v;
        saveConfig();
        renderPlanOnly();
      }
    } else if (e.target.id === "v14-qdii-max") {
      const v = Number(e.target.value);
      if (Number.isFinite(v) && v >= 0.5 && v <= 20) {
        config.qdiiMaxPremPct = v;
        saveConfig();
        renderPlanOnly();
      }
    } else if (e.target.dataset?.v14Pct) {
      const cat = e.target.dataset.v14Pct;
      const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
      const hit = config.sleeves.find((s) => s.category === cat);
      if (hit) {
        hit.targetPct = v;
        saveConfig();
        // Keep focus intact while updating sum badge only; full re-render on change/blur
        const sumPct = config.sleeves.reduce((s, x) => s + Number(x.targetPct || 0), 0);
        const sumBadge = $("v14-target-sum-badge");
        if (sumBadge) {
          sumBadge.textContent = `目标合计 ${sumPct.toFixed(1)}%`;
          sumBadge.className = `badge ${Math.abs(sumPct - 100) <= 0.2 ? "badge-ok" : "badge-warn"}`;
        }
      }
    }
  });

  host.addEventListener("change", (e) => {
    if (e.target.id === "v14-guard-qdii") {
      config.guardQdiiPremium = e.target.checked;
      saveConfig();
      renderPlanOnly();
    } else if (e.target.id === "v14-guard-overheat") {
      config.guardOverheat = e.target.checked;
      saveConfig();
      renderPlanOnly();
    } else if (e.target.id === "v14-park-cat") {
      config.parkCategory = e.target.value === "cash" ? "cash" : "bond_short";
      saveConfig();
      renderPlanOnly();
    } else if (e.target.dataset?.v14Pct) {
      renderPlanOnly();
    } else if (e.target.dataset?.v14Sym) {
      const cat = e.target.dataset.v14Sym;
      const hit = config.sleeves.find((s) => s.category === cat);
      if (hit) {
        hit.symbol = String(e.target.value || "").trim().toUpperCase() || hit.symbol;
        saveConfig();
        renderPlanOnly();
      }
    }
  });

  refresh();

  return {
    refresh,
    reload() {
      config = normalizePaydayConfig(loadLocalJson(PAYDAY_STORAGE_KEY, null));
      refresh();
    },
    redrawTheme() {
      renderPlanOnly();
    },
  };
}
