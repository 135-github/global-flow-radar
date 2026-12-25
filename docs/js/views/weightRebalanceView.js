/**
 * Global Flow Radar V19.4 — Black-Litterman Bounded Weight Rebalance Sandbox View
 * Lazy-loaded inside #/tab/calc (zero first-paint JS bloat).
 * Synthesizes V19.1 Regime Validity + V19.2 2027 Policy Compass + V19.3 Classic Book Lenses
 * into bounded (±5%..±15%) target weight calibrations, compares Prior vs Posterior under V16 stress shocks,
 * and offers 1-click sync into V14 Payday Execution Router targets.
 */

import { loadInstitutionsData, loadMacroData, loadPolicyCompassData, loadPositioningData } from "../data.js";
import { escHtml, fmtSigned } from "../format.js";
import { loadLocalJson, saveLocalJson } from "../wealthOs.js";
import { PAYDAY_STORAGE_KEY, normalizePaydayConfig } from "../cashflowRouter.js";
import { loadUserPolicyEvents } from "../policyCompass.js";
import {
  buildRebalanceCompareSvg,
  buildRebalanceStressHtml,
  evaluateWeightRebalance,
} from "../weightRebalance.js";

export function initWeightRebalanceView(deps = {}) {
  const host = document.getElementById("sec-v19-rebalance");
  if (!host) return { activate() {}, refresh() {}, redrawTheme() {}, reset() {} };

  let macro = null;
  let positioning = null;
  let institutions = null;
  let policyDoc = null;
  let loaded = false;
  let loadSeq = 0;

  let templateId = "payday_current";
  let maxTiltPct = 10;
  let forwardWeightPct = 30;
  let viewOverrides = null;
  let lastReport = null;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  function showToast(msg, isWarn = false) {
    const el = $("v19-rb-toast");
    if (!el) return;
    el.textContent = msg;
    el.className = `v9-alert-banner ${isWarn ? "v9-alert-warn" : "v9-alert-ok"}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 4500);
  }

  function render() {
    const paydayCfg = normalizePaydayConfig(loadLocalJson(PAYDAY_STORAGE_KEY, null));
    const report = evaluateWeightRebalance({
      templateId,
      paydayConfig: paydayCfg,
      maxTiltPct,
      forwardWeightPct,
      viewOverrides,
      baseCapitalCny: 100000,
      latest: deps.getLatest?.() || null,
      macro,
      positioning,
      institutions,
      policyDoc,
      userPolicyEvents: loadUserPolicyEvents(),
    });
    lastReport = report;

    const badge = $("v19-rb-badge");
    if (badge) {
      badge.textContent = `量化 ${report.quantWeightPct}% · 前瞻 ${report.forwardWeightPct}% · 上限 ±${report.maxTiltPct}%`;
      badge.className = "badge badge-ok";
    }

    const fwdLbl = $("v19-rb-fwd-val");
    if (fwdLbl) fwdLbl.textContent = `${report.forwardWeightPct}% (量化 ${report.quantWeightPct}%)`;

    const setTxt = (id, t, cls = null) => {
      const el = $(id);
      if (!el) return;
      el.textContent = t;
      if (cls !== null) el.className = cls;
    };
    setTxt("v19-rb-kpi-split", `${report.quantWeightPct}% / ${report.forwardWeightPct}%`);
    setTxt("v19-rb-kpi-max", `±${report.maxAbsDeltaPct.toFixed(1)}% (限 ±${report.maxTiltPct}%)`);
    setTxt("v19-rb-kpi-turn", `${report.totalTurnoverPct.toFixed(1)}%`);
    const imp = report.worstTailImprovePct;
    setTxt(
      "v19-rb-kpi-tail",
      `${fmtSigned(report.worstTailPosteriorPct, 1, "%")} (${fmtSigned(imp, 1, "%")})`,
      imp > 0.05 ? "val-up" : imp < -0.05 ? "val-down" : ""
    );

    const svgHost = $("v19-rb-svg-host");
    if (svgHost) svgHost.innerHTML = buildRebalanceCompareSvg(report);

    const tbody = $("v19-rb-tbody");
    if (tbody) {
      tbody.innerHTML = report.rows
        .filter((r) => r.category !== "cash" || r.priorPct > 0 || r.posteriorPct > 0)
        .map((r) => {
          const dCls = r.deltaPct > 0.1 ? "val-up" : r.deltaPct < -0.1 ? "val-down" : "muted";
          const reasonTxt = (r.reasons || []).join("；") || "维持基准";
          const viewLbl =
            r.viewScore > 0.15 ? "偏积极" : r.viewScore < -0.15 ? "偏谨慎" : "中性";
          return `<tr>
            <td>
              <strong>${escHtml(r.label)}</strong>
              <span class="cell-code">${escHtml(r.symbol)}</span>
              <div class="muted v19-rb-reason">${escHtml(reasonTxt)}</div>
            </td>
            <td class="num mono">${r.priorPct.toFixed(1)}%</td>
            <td class="v19-rb-slider-cell">
              <div class="v19-rb-mini-slider">
                <input type="range" min="-1" max="1" step="0.05" value="${r.viewScore}" data-v19-rb-view="${escHtml(r.category)}" aria-label="${escHtml(r.label)} 前瞻信号微调" />
                <span class="mono muted">${fmtSigned(r.viewScore, 2)} (${viewLbl})</span>
              </div>
            </td>
            <td class="num mono"><strong>${r.posteriorPct.toFixed(1)}%</strong></td>
            <td class="num mono ${dCls}"><strong>${fmtSigned(r.deltaPct, 1, "%")}</strong></td>
            <td class="num mono muted">${r.loPct.toFixed(0)}%–${r.hiPct.toFixed(0)}%</td>
          </tr>`;
        })
        .join("");
    }

    const stressHost = $("v19-rb-stress-host");
    if (stressHost) stressHost.innerHTML = buildRebalanceStressHtml(report.stress);

    host.querySelectorAll("[data-v19-rb-tpl]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.v19RbTpl === templateId);
    });
    host.querySelectorAll("[data-v19-rb-cap]").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.v19RbCap) === maxTiltPct);
    });
  }

  async function activate() {
    if (loaded) {
      render();
      return;
    }
    const seq = ++loadSeq;
    render(); // Instant first pass from latest.json
    const [mData, pData, insData, polData] = await Promise.all([
      loadMacroData().catch(() => null),
      loadPositioningData().catch(() => null),
      loadInstitutionsData().catch(() => null),
      loadPolicyCompassData().catch(() => null),
    ]);
    if (seq !== loadSeq) return;
    macro = mData;
    positioning = pData;
    institutions = insData;
    policyDoc = polData;
    loaded = true;
    render();
  }

  host.addEventListener("click", (e) => {
    const tplBtn = e.target.closest("[data-v19-rb-tpl]");
    if (tplBtn) {
      templateId = tplBtn.dataset.v19RbTpl;
      render();
      return;
    }
    const capBtn = e.target.closest("[data-v19-rb-cap]");
    if (capBtn) {
      maxTiltPct = Number(capBtn.dataset.v19RbCap) || 10;
      render();
      return;
    }
    if (e.target.closest("#btn-v19-rb-reset-views")) {
      viewOverrides = null;
      forwardWeightPct = 30;
      const sl = $("v19-rb-fwd-slider");
      if (sl) sl.value = "30";
      render();
      showToast("已重置为 V19.1 范式 + V19.2 政策 + V19.3 名著实时模型信号。");
      return;
    }
    if (e.target.closest("#btn-v19-rb-apply-v14")) {
      if (!lastReport?.rows?.length) return;
      const existing = normalizePaydayConfig(loadLocalJson(PAYDAY_STORAGE_KEY, null));
      const postByCat = new Map(lastReport.rows.map((r) => [r.category, r.posteriorPct]));
      const nextCfg = normalizePaydayConfig({
        ...existing,
        sleeves: existing.sleeves.map((s) => ({
          ...s,
          targetPct: postByCat.has(s.category) ? postByCat.get(s.category) : s.targetPct,
        })),
      });
      saveLocalJson(PAYDAY_STORAGE_KEY, nextCfg);
      deps.onApplyToPayday?.();
      showToast("已将 V19.4 有界校准权重同步至上方「V14 发薪日闭环执行台」，免卖单注水分配已即时重算。");
      document.getElementById("sec-v14-payday")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  host.addEventListener("input", (e) => {
    if (e.target.id === "v19-rb-fwd-slider") {
      forwardWeightPct = Number(e.target.value) || 0;
      render();
      return;
    }
    const viewCat = e.target.dataset?.v19RbView;
    if (viewCat) {
      if (!viewOverrides) {
        viewOverrides = {};
        for (const r of lastReport?.rows || []) viewOverrides[r.category] = r.viewScore;
      }
      viewOverrides[viewCat] = Number(e.target.value) || 0;
      render();
    }
  });

  return {
    activate,
    refresh() {
      render();
    },
    redrawTheme() {
      render();
    },
    reset() {
      loadSeq += 1;
      loaded = false;
      macro = null;
      positioning = null;
      institutions = null;
      policyDoc = null;
    },
  };
}
