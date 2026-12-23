/**
 * Global Flow Radar V16.0 — Macro Shock War Room Interactive View
 * Lazy-loaded inside #/tab/calc (zero first-paint JS bloat).
 * Connects user's real browser-local FIFO ledger (or reference 30/50/20 portfolio) to 4 interactive
 * macro shock sliders (US 10Y, CN 10Y, USD/CNY, Global Equity ERP) for instant drag-and-hedge stress pricing.
 */

import { escHtml, fmtSigned, getCssVar, valClass } from "../format.js";
import { STORAGE_KEYS, computeFifoLedger, loadLocalJson, todayIsoLocal } from "../wealthOs.js";
import { WAR_ROOM_SCENARIOS, computeMacroShockImpact, normalizeShocks } from "../macroWarRoom.js";

function cssColor(name, fb) {
  if (typeof document === "undefined" || typeof getComputedStyle === "undefined") return fb;
  return getCssVar(name) || fb;
}

function fmtCny(v, dec = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n).toLocaleString("zh-CN", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return n < 0 ? `-¥${abs}` : `¥${abs}`;
}

function fmtSignedCny(v, dec = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n).toLocaleString("zh-CN", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  if (n > 0) return `+¥${abs}`;
  if (n < 0) return `-¥${abs}`;
  return `¥0`;
}

/**
 * Pure diverging bar SVG showing drag (negative) vs hedge shield (positive) by asset class + total net impact.
 */
export function buildShockWaterfallSvg(res) {
  if (!res || !res.byCategory?.length) {
    return `<div class="chart-empty">暂无组合敞口数据</div>`;
  }
  const rows = [
    ...res.byCategory.map((c) => ({
      label: c.label,
      deltaCny: c.deltaCny,
      pct: c.pctChange,
      isTotal: false,
    })),
    {
      label: "组合净影响合计",
      deltaCny: res.totalDeltaCny,
      pct: res.totalDeltaPct,
      isTotal: true,
    },
  ];

  const W = 680;
  const rowH = 34;
  const padL = 130;
  const padR = 135;
  const padT = 24;
  const H = padT + rows.length * rowH + 12;
  const plotW = W - padL - padR;
  const maxAbs = Math.max(1000, ...rows.map((r) => Math.abs(r.deltaCny))) * 1.12;
  const zeroX = padL + plotW / 2;
  const scaleX = (plotW / 2) / maxAbs;

  const cDown = cssColor("--st-err", "#F6465D");
  const cUp = cssColor("--st-ok", "#0ECB81");
  const cAccent = cssColor("--accent", "#F0B90B");
  const cTxt = cssColor("--text", "#EAECEF");
  const cMuted = cssColor("--text-sec", "#848E9C");
  const cBorder = cssColor("--border-strong", "#3B424D");

  const bars = rows
    .map((r, i) => {
      const y = padT + i * rowH;
      const barW = Math.abs(r.deltaCny) * scaleX;
      const x = r.deltaCny >= 0 ? zeroX : zeroX - barW;
      const fill = r.isTotal ? cAccent : r.deltaCny >= 0 ? cUp : cDown;
      const sep = r.isTotal
        ? `<line x1="${padL}" y1="${y - 3}" x2="${W - 8}" y2="${y - 3}" stroke="${cBorder}" stroke-dasharray="3,2" />`
        : "";
      return `${sep}<g>
        <text x="${padL - 8}" y="${y + 18}" text-anchor="end" fill="${r.isTotal ? cAccent : cTxt}" font-size="11.5" font-weight="${r.isTotal ? "700" : "600"}">${escHtml(r.label)}</text>
        <rect x="${padL}" y="${y + 4}" width="${plotW}" height="18" rx="3" fill="var(--border)" opacity="0.22" />
        <rect x="${x.toFixed(1)}" y="${y + 5}" width="${Math.max(2, barW).toFixed(1)}" height="16" rx="3" fill="${fill}" opacity="${r.isTotal ? "0.95" : "0.85"}">
          <title>${escHtml(r.label)}: ${fmtSignedCny(r.deltaCny)} (${fmtSigned(r.pct, 2, "%")})</title>
        </rect>
        <text x="${W - padR + 8}" y="${y + 18}" fill="${r.deltaCny >= 0 ? cUp : cDown}" font-size="11" font-weight="700">${escHtml(fmtSignedCny(r.deltaCny))} (${escHtml(fmtSigned(r.pct, 1, "%"))})</text>
      </g>`;
    })
    .join("");

  return `<svg class="v16-war-svg simple-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="宏观冲击分大类拖累与对冲贡献瀑布图">
    <text x="${padL}" y="14" fill="${cMuted}" font-size="10.5">左侧红条：冲击拖累 (亏损) · 右侧绿条：真实对冲护盾 (缓冲收益) · 底部金条：组合总净值变动</text>
    <line x1="${zeroX.toFixed(1)}" y1="${padT}" x2="${zeroX.toFixed(1)}" y2="${H - 8}" stroke="${cBorder}" stroke-width="1.2" />
    ${bars}
  </svg>`;
}

/**
 * Pure HTML builder for the per-position macro shock attribution table.
 */
export function buildWarRoomTableHtml(res) {
  if (!res || !res.items?.length) return "";
  return res.items
    .map(
      (it) => `<tr>
        <td><strong>${escHtml(it.name)}</strong> <span class="cell-code">${escHtml(it.assetKey)}</span><div class="muted" style="font-size:11px">${escHtml(it.categoryLabel)} · ${escHtml(it.currency)} · 久期 ${it.duration.toFixed(1)}Y</div></td>
        <td class="num mono">${fmtCny(it.baseValueCny)}</td>
        <td class="num mono ${valClass(it.ratePct)}">${fmtSigned(it.ratePct, 2, "%")}</td>
        <td class="num mono ${valClass(it.eqPct)}">${fmtSigned(it.eqPct, 2, "%")}</td>
        <td class="num mono ${valClass(it.fxPct)}">${fmtSigned(it.fxPct, 2, "%")}</td>
        <td class="num mono ${valClass(it.totalPct)}"><strong>${fmtSigned(it.totalPct, 2, "%")}</strong></td>
        <td class="num mono ${valClass(it.deltaCny)}"><strong>${fmtSignedCny(it.deltaCny)}</strong></td>
        <td class="num mono">${fmtCny(it.afterValueCny)}</td>
      </tr>`
    )
    .join("");
}

export function initMacroWarRoomView(deps = {}) {
  const host = document.getElementById("sec-v16-war-room");
  if (!host) return { refresh() {}, redrawTheme() {} };

  let shocks = { ...WAR_ROOM_SCENARIOS.stagflation_2022.shocks };
  let activeScenarioId = "stagflation_2022";
  const $ = (id) => document.getElementById(id);

  function loadPositions() {
    const latest = deps.getLatest?.();
    const catalog = deps.getCatalog?.();
    const rtQuotes = deps.getRtQuotes?.() || {};
    const txs = loadLocalJson(STORAGE_KEYS.lots, []);
    if (!Array.isArray(txs) || !txs.length) return [];

    const fxRates = { CNY: 1, USD: 7.25, HKD: 0.93 };
    const usdRow = catalog?.get?.("USDCNY") || (latest?.global_markets || []).find((g) => g.id === "USDCNY");
    const hkdRow = catalog?.get?.("HKDCNY") || (latest?.global_markets || []).find((g) => g.id === "HKDCNY");
    if (usdRow?.price > 5 && usdRow.price < 10) fxRates.USD = usdRow.price;
    if (hkdRow?.price > 0.5 && hkdRow.price < 1.5) fxRates.HKD = hkdRow.price;

    const priceMap = {};
    if (catalog) {
      for (const [id, it] of catalog.entries()) {
        const px = (it.qt && rtQuotes[it.qt]?.price) || it.price;
        if (px > 0) priceMap[id] = px;
      }
    }
    const ledger = computeFifoLedger(txs, { priceMap, fxRates, refDateIso: todayIsoLocal() });
    return ledger.positions || [];
  }

  function syncSliders() {
    const set = (id, v) => { const el = $(id); if (el) el.value = String(v); };
    const txt = (id, t) => { const el = $(id); if (el) el.textContent = t; };
    set("v16-shock-us", shocks.usRateBp);
    set("v16-shock-cn", shocks.cnRateBp);
    set("v16-shock-fx", shocks.usdCnyPct);
    set("v16-shock-eq", shocks.equityErpPct);
    txt("v16-val-us", `${shocks.usRateBp >= 0 ? "+" : ""}${shocks.usRateBp} bp`);
    txt("v16-val-cn", `${shocks.cnRateBp >= 0 ? "+" : ""}${shocks.cnRateBp} bp`);
    txt("v16-val-fx", `${shocks.usdCnyPct >= 0 ? "+" : ""}${shocks.usdCnyPct}%`);
    txt("v16-val-eq", `${shocks.equityErpPct >= 0 ? "+" : ""}${shocks.equityErpPct}%`);
    host.querySelectorAll("[data-v16-scen]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.v16Scen === activeScenarioId);
    });
  }

  function render() {
    const positions = loadPositions();
    const res = computeMacroShockImpact(positions, shocks);
    const setTxt = (id, t) => { const el = $(id); if (el) el.textContent = t; };

    const srcBadge = $("v16-war-source-badge");
    if (srcBadge) {
      srcBadge.textContent = res.usingReference
        ? "参照组合 ¥20万 (录入FIFO账本后自动联动真实持仓)"
        : `已直连真实 FIFO 账本 (${res.items.length} 只标的 · ${fmtCny(res.baseTotalCny)})`;
      srcBadge.className = `badge ${res.usingReference ? "badge-neutral" : "badge-ok"}`;
    }

    setTxt("v16-kpi-after", fmtCny(res.afterTotalCny));
    setTxt("v16-kpi-delta", `${fmtSignedCny(res.totalDeltaCny)} (${fmtSigned(res.totalDeltaPct, 2, "%")})`);
    setTxt("v16-kpi-drag", res.worstDrag ? `${res.worstDrag.name} (${fmtSignedCny(res.worstDrag.deltaCny)})` : "无显著拖累");
    setTxt("v16-kpi-hedge", res.bestHedge ? `${res.bestHedge.name} (${fmtSignedCny(res.bestHedge.deltaCny)})` : "无正对冲项");

    const fStrip = $("v16-factor-strip");
    if (fStrip) {
      const f = res.factors;
      fStrip.innerHTML = `
        <span><strong>四因子拆解：</strong></span>
        <span>利率久期 <strong class="${valClass(f.rateCny)}">${fmtSignedCny(f.rateCny)}</strong></span>
        <span>· 权益风险溢价 <strong class="${valClass(f.equityCny)}">${fmtSignedCny(f.equityCny)}</strong></span>
        <span>· 汇率换算 (USD/CNY) <strong class="${valClass(f.fxCny)}">${fmtSignedCny(f.fxCny)}</strong></span>
        <span>· 债券凸性+黄金避险缓冲 <strong class="${valClass(f.hedgeConvexityCny)}">${fmtSignedCny(f.hedgeConvexityCny)}</strong></span>`;
    }

    const svgHost = $("v16-war-svg-host");
    if (svgHost) svgHost.innerHTML = buildShockWaterfallSvg(res);

    const tbody = $("v16-war-tbody");
    if (tbody) tbody.innerHTML = buildWarRoomTableHtml(res);
  }

  host.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-v16-scen]");
    if (!btn) return;
    const sc = WAR_ROOM_SCENARIOS[btn.dataset.v16Scen];
    if (!sc) return;
    activeScenarioId = sc.id;
    shocks = { ...sc.shocks };
    syncSliders();
    render();
  });

  host.addEventListener("input", (e) => {
    if (!["v16-shock-us", "v16-shock-cn", "v16-shock-fx", "v16-shock-eq"].includes(e.target.id)) return;
    activeScenarioId = "";
    shocks = normalizeShocks({
      usRateBp: $("v16-shock-us")?.value,
      cnRateBp: $("v16-shock-cn")?.value,
      usdCnyPct: $("v16-shock-fx")?.value,
      equityErpPct: $("v16-shock-eq")?.value,
    });
    syncSliders();
    render();
  });

  syncSliders();
  render();

  return {
    refresh: render,
    redrawTheme: render,
  };
}
