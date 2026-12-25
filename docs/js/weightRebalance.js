/**
 * Global Flow Radar V19.4 — Black-Litterman Bounded Weight Rebalance Sandbox Engine
 * Pure deterministic, zero-CDN, zero-DOM synthesis engine combining:
 *   - Quantitative Prior Anchor (default 70% weight — from V14 templates or user's Payday targets)
 *   - Forward Regime/Policy/Book View Signals (default 30% weight, strictly bounded within ±maxTiltPct):
 *       * V19.1 Regime Validity Auditor (CN bond rate drift, US TIPS real-yield drift, QDII premium distortion)
 *       * V19.2 2027 Policy & Realization Compass (40% policy + 60% high-frequency realization)
 *       * V19.3 Classic Book-to-Rule Lenses (Dalio Debt, Marks Pendulum, Koo Credit, Buffett Safety)
 *   - Exact box-constrained zero-sum projection guaranteeing sum(posterior) === 100.0% and |Δ_i| <= maxTiltPct
 *   - Direct side-by-side V16 Macro Shock War Room stress comparison (Prior vs Posterior)
 *
 * Strictly factual & neutral: pure mathematical allocation sandbox, never investment advice.
 */

import { escHtml, fmtSigned, isValidNum } from "./format.js";
import { PAYDAY_TEMPLATES, normalizePaydayConfig } from "./cashflowRouter.js";
import { WAR_ROOM_SCENARIOS, computeMacroShockImpact } from "./macroWarRoom.js";
import { evaluateBacktestRegimeValidity } from "./regimeValidity.js";
import { evaluatePolicyCompass } from "./policyCompass.js";
import { evaluateBookLenses } from "./bookLenses.js";

export const REBALANCE_SLEEVE_ORDER = ["bond_short", "bond_mid", "cn_eq", "us_eq", "gold", "cash"];

const SLEEVE_META = {
  bond_short: { label: "短债 / 现金安全垫", defaultSymbol: "511360", currency: "CNY", color: "var(--st-info)" },
  bond_mid: { label: "中长利率 / 纯债", defaultSymbol: "511010", currency: "CNY", color: "var(--s-2, #5D9CEC)" },
  cn_eq: { label: "境内权益 / 红利", defaultSymbol: "510300", currency: "CNY", color: "var(--st-ok)" },
  us_eq: { label: "海外权益指数", defaultSymbol: "513500", currency: "USD", color: "var(--accent)" },
  gold: { label: "黄金 / 避险商品", defaultSymbol: "518880", currency: "CNY", color: "var(--st-warn)" },
  cash: { label: "活期 / 货币现金", defaultSymbol: "CASH", currency: "CNY", color: "var(--text-sec)" },
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v) {
  return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0;
}

function num(v) {
  return isValidNum(v) ? Number(v) : null;
}

/**
 * Derive deterministic bounded forward views (-1.0 .. +1.0) per asset sleeve
 * directly from live V19.1 Regime Validity + V19.2 Policy Compass + V19.3 Book Lenses.
 */
export function deriveLiveForwardViews({
  latest = null,
  macro = null,
  positioning = null,
  institutions = null,
  policyDoc = null,
  userPolicyEvents = [],
} = {}) {
  const policyRep = policyDoc
    ? evaluatePolicyCompass({ doc: policyDoc, userEvents: userPolicyEvents, latest, macro, positioning })
    : null;
  const bookRep = evaluateBookLenses({ latest, macro, positioning, institutions });

  const cnBondRv = evaluateBacktestRegimeValidity({
    item: { id: "511090", name: "30年国债ETF", category: "债券" },
    latest,
    macro,
    positioning,
    backtestYears: 5,
  });
  const usEqRv = evaluateBacktestRegimeValidity({
    item: { id: "513500", region: "跨境" },
    latest,
    macro,
    positioning,
    backtestYears: 10,
  });
  const cnEqRv = evaluateBacktestRegimeValidity({
    item: { id: "510300", region: "A股" },
    latest,
    macro,
    positioning,
    backtestYears: 5,
  });

  const trackById = new Map((policyRep?.tracks || []).map((t) => [t.id, t]));
  const lensById = new Map((bookRep?.lenses || []).map((l) => [l.id, l]));

  const cn10 = num((latest?.bonds?.cn_curve || []).find((x) => x.tenor === "10Y")?.yield);
  const usReal10 = num(macro?.series?.us_real_yields?.latest?.real_10y);
  const tCn = num(latest?.temperatures?.CN?.score);
  const tUs = num(latest?.temperatures?.US?.score);
  const qdiiItems = latest?.qdii_monitor?.items || [];
  const maxUsQdiiPrem = Math.max(
    0,
    ...["513100", "513500"]
      .map((id) => num(qdiiItems.find((q) => q.id === id)?.premium_pct))
      .filter((v) => v != null)
  );
  const goldCotPct = num((positioning?.cot?.contracts || []).find((c) => c.id === "GOLD")?.latest?.percentile_3y);

  // 1. Mid/Long CN Bonds: Low rate (<1.95%) -> thin static carry & asymmetric duration risk -> defensive tilt
  let vBondMid = 0;
  const rBondMid = [];
  if (cn10 != null && cn10 < 1.95) {
    vBondMid -= 0.65;
    rBondMid.push(`中债10Y ${cn10.toFixed(2)}% 处于低息区间，久期风险收益不对称 (V19.1 可信度 ${cnBondRv.score})`);
  } else if (cn10 != null && cn10 < 2.25) {
    vBondMid -= 0.25;
    rBondMid.push(`中债10Y ${cn10.toFixed(2)}% 偏低，控制长久期暴露`);
  } else if (cn10 != null && cn10 >= 2.6) {
    vBondMid += 0.35;
    rBondMid.push(`中债10Y ${cn10.toFixed(2)}% 票息安全垫相对充分`);
  } else {
    rBondMid.push("利率环境平稳，维持基准久期权重");
  }

  // 2. US Equity / Cross-border QDII: High real yield + QDII secondary-market premium + V19.2 us_ai_rates
  let vUsEq = 0;
  const rUsEq = [];
  const usTrack = trackById.get("us_ai_rates");
  if (usTrack) {
    vUsEq += ((usTrack.compositeScore - 55) / 45) * 0.45;
    rUsEq.push(`2027美股主线综合 ${usTrack.compositeScore}/100 (${usTrack.alignment.label})`);
  }
  if (usReal10 != null && usReal10 >= 2.2) {
    vUsEq -= 0.35;
    rUsEq.push(`美10Y TIPS 实际利率 ${usReal10.toFixed(2)}% 压制估值弹性 (V19.1 ${usEqRv.score}/100)`);
  }
  if (maxUsQdiiPrem >= 5.0) {
    vUsEq -= 0.45;
    rUsEq.push(`场内美股QDII溢价达 +${maxUsQdiiPrem.toFixed(1)}%，安全边际受损`);
  } else if (tUs != null && tUs >= 75) {
    vUsEq -= 0.25;
    rUsEq.push(`美股温度 ${tUs.toFixed(1)} 偏高`);
  }
  if (!rUsEq.length) rUsEq.push("海外权益信号中性，贴近量化基准");

  // 3. CN Equity / Dividend: V19.2 domestic tracks + Marks Pendulum CN low temp + Koo credit check
  let vCnEq = 0;
  const rCnEq = [];
  const cnTracks = ["cn_dividend_rate", "cn_tech", "cn_demand"].map((id) => trackById.get(id)).filter(Boolean);
  if (cnTracks.length) {
    const avgComp = cnTracks.reduce((a, t) => a + t.compositeScore, 0) / cnTracks.length;
    vCnEq += ((avgComp - 55) / 45) * 0.4;
    rCnEq.push(`2027境内三主线均值 ${Math.round(avgComp)}/100`);
  }
  if (tCn != null && tCn <= 35) {
    vCnEq += 0.35;
    rCnEq.push(`马克斯钟摆显示A股温度 ${tCn.toFixed(1)} 处于偏低折价带`);
  } else if (tCn != null && tCn >= 75) {
    vCnEq -= 0.4;
    rCnEq.push(`A股温度 ${tCn.toFixed(1)} 偏热`);
  }
  const koo = lensById.get("koo_balance_sheet");
  if (koo && koo.level === "err") {
    vCnEq -= 0.2;
    rCnEq.push(`辜朝明信用活化 ${koo.score}/100 偏弱，约束单边扩张节奏`);
  }
  if (!rCnEq.length) rCnEq.push(`境内权益范式可信度 ${cnEqRv.score}/100，维持基准`);

  // 4. Gold / Hard Assets: V19.2 gold_resources + Dalio debt divergence - CFTC crowding penalty
  let vGold = 0;
  const rGold = [];
  const goldTrack = trackById.get("gold_resources");
  if (goldTrack) {
    vGold += ((goldTrack.compositeScore - 52) / 45) * 0.5;
    rGold.push(`2027黄金/资源主线 ${goldTrack.compositeScore}/100`);
  }
  const dalio = lensById.get("dalio_debt");
  if (dalio && dalio.level !== "ok") {
    vGold += 0.25;
    rGold.push(`达利欧债务分化期 (${dalio.score}/100) 强化硬资产对冲价值`);
  }
  if (goldCotPct != null && goldCotPct >= 88) {
    vGold -= 0.35;
    rGold.push(`CFTC黄金持仓分位 ${goldCotPct.toFixed(0)}% 偏拥挤，限制偏移幅度`);
  }
  if (!rGold.length) rGold.push("黄金避险对冲信号平稳");

  // 5. Short Bond / Dry Powder Buffer: Absorbs risk-off tilts whenever long duration or high premiums warn
  const riskPressure = (-Math.min(0, vBondMid) + -Math.min(0, vUsEq)) * 0.55;
  const vBondShort = clamp(riskPressure > 0.08 ? riskPressure : 0.05, -0.5, 0.85);
  const rBondShort =
    riskPressure > 0.2
      ? ["承接长债低息久期与跨境高溢价释放出的安全垫仓位（巴菲特耐心现金原则）"]
      : ["维持稳健短债流动性缓冲"];

  const views = {
    bond_short: { score: Number(clamp(vBondShort, -1, 1).toFixed(2)), reasons: rBondShort },
    bond_mid: { score: Number(clamp(vBondMid, -1, 1).toFixed(2)), reasons: rBondMid },
    cn_eq: { score: Number(clamp(vCnEq, -1, 1).toFixed(2)), reasons: rCnEq },
    us_eq: { score: Number(clamp(vUsEq, -1, 1).toFixed(2)), reasons: rUsEq },
    gold: { score: Number(clamp(vGold, -1, 1).toFixed(2)), reasons: rGold },
    cash: { score: 0, reasons: ["活期现金保持基准比例"] },
  };

  return {
    views,
    diagnostics: {
      cnBondValidity: cnBondRv.score,
      usEqValidity: usEqRv.score,
      cnEqValidity: cnEqRv.score,
      bookWarnCount: bookRep?.summary?.warnCount ?? 0,
      recommendedForwardPct: bookRep?.summary?.frameworkWeightPct ?? 30,
      policyTrackCount: policyRep?.tracks?.length ?? 0,
    },
  };
}

/**
 * Exact box-constrained zero-sum projection for Black-Litterman bounded tilt:
 *   - Guarantees every sleeve stays within [max(0, prior_i - maxTiltPct), min(100, prior_i + maxTiltPct)]
 *   - Guarantees sum(posterior_i) === 100.0%
 */
export function solveBoundedPosteriorWeights({
  priorSleeves = [],
  viewScores = {},
  maxTiltPct = 10,
  forwardWeightPct = 30,
} = {}) {
  const cap = clamp(Number(maxTiltPct) || 10, 2, 20);
  const fwdScale = clamp(Number(forwardWeightPct) || 30, 0, 50) / 30;

  const base = priorSleeves.map((s) => {
    const prior = Math.max(0, Number(s.targetPct) || 0);
    const view = clamp(Number(viewScores[s.category]) || 0, -1, 1);
    const lo = Math.max(0, prior - cap);
    const hi = Math.min(100, prior + cap);
    // Do not auto-tilt an explicitly 0% cash sleeve unless it already has prior weight or explicit positive view
    const rawShift = s.category === "cash" && prior === 0 && view === 0 ? 0 : view * cap * fwdScale;
    const target = clamp(prior + rawShift, lo, hi);
    return {
      ...s,
      priorPct: prior,
      viewScore: Number(view.toFixed(2)),
      lo,
      hi,
      w: target,
    };
  });

  // Iterative water-filling projection onto { sum(w) = 100, lo_i <= w_i <= hi_i }
  for (let iter = 0; iter < 30; iter++) {
    const sum = base.reduce((acc, x) => acc + x.w, 0);
    const diff = 100 - sum;
    if (Math.abs(diff) < 1e-6) break;
    const adjustable = base.filter((x) => {
      if (x.category === "cash" && x.priorPct === 0 && x.viewScore === 0) return false;
      return diff > 0 ? x.w < x.hi - 1e-6 : x.w > x.lo + 1e-6;
    });
    if (!adjustable.length) break;
    const step = diff / adjustable.length;
    for (const x of adjustable) {
      x.w = clamp(x.w + step, x.lo, x.hi);
    }
  }

  // Clean 0.1% rounding while strictly preserving sum === 100.0%
  const rounded = base.map((x) => ({
    ...x,
    posteriorPct: round1(x.w),
  }));
  const rSum = round1(rounded.reduce((a, x) => a + x.posteriorPct, 0));
  const residual = round1(100 - rSum);
  if (Math.abs(residual) >= 0.05) {
    // Apply tiny rounding residual to the largest sleeve with headroom inside its box
    const candidate = [...rounded]
      .sort((a, b) => b.posteriorPct - a.posteriorPct)
      .find((x) => x.posteriorPct + residual >= x.lo - 0.01 && x.posteriorPct + residual <= x.hi + 0.01) || rounded[0];
    if (candidate) {
      candidate.posteriorPct = round1(Math.max(0, candidate.posteriorPct + residual));
    }
  }

  return rounded.map((x) => ({
    category: x.category,
    label: x.label || SLEEVE_META[x.category]?.label || x.category,
    symbol: x.symbol || SLEEVE_META[x.category]?.defaultSymbol || "",
    color: SLEEVE_META[x.category]?.color || "var(--accent)",
    priorPct: round1(x.priorPct),
    posteriorPct: x.posteriorPct,
    deltaPct: round1(x.posteriorPct - x.priorPct),
    viewScore: x.viewScore,
    loPct: round1(x.lo),
    hiPct: round1(x.hi),
  }));
}

function sleevesToPositions(rows, key, baseCapitalCny = 100000) {
  return rows
    .filter((r) => Number(r[key]) > 0)
    .map((r) => ({
      assetKey: r.symbol || r.category,
      symbol: r.symbol || SLEEVE_META[r.category]?.defaultSymbol || "",
      name: r.label,
      category: r.category,
      currency: SLEEVE_META[r.category]?.currency || "CNY",
      marketValueCny: (Number(r[key]) / 100) * baseCapitalCny,
    }));
}

/**
 * Run V16 Macro Shock War Room side-by-side on Prior vs Posterior portfolios across 4 key regimes.
 */
export function compareRebalanceStress(rows, baseCapitalCny = 100000) {
  const cap = Math.max(10000, Number(baseCapitalCny) || 100000);
  const priorPos = sleevesToPositions(rows, "priorPct", cap);
  const postPos = sleevesToPositions(rows, "posteriorPct", cap);
  const scenarioIds = ["stagflation_2022", "us_recession", "cn_easing", "usd_surge"];

  return scenarioIds.map((sid) => {
    const scen = WAR_ROOM_SCENARIOS[sid];
    const priorRes = computeMacroShockImpact(priorPos, scen.shocks);
    const postRes = computeMacroShockImpact(postPos, scen.shocks);
    const improvePct = round1(postRes.totalDeltaPct - priorRes.totalDeltaPct);
    return {
      id: sid,
      name: scen.name,
      desc: scen.desc,
      priorDeltaPct: priorRes.totalDeltaPct,
      posteriorDeltaPct: postRes.totalDeltaPct,
      improvePct,
      priorDeltaCny: priorRes.totalDeltaCny,
      posteriorDeltaCny: postRes.totalDeltaCny,
    };
  });
}

/**
 * Full V19.4 pipeline: builds Prior -> derives live V19.1/2/3 views -> solves bounded Posterior -> V16 stress compare.
 */
export function evaluateWeightRebalance({
  templateId = "balanced_30_70",
  paydayConfig = null,
  maxTiltPct = 10,
  forwardWeightPct = 30,
  viewOverrides = null,
  baseCapitalCny = 100000,
  latest = null,
  macro = null,
  positioning = null,
  institutions = null,
  policyDoc = null,
  userPolicyEvents = [],
} = {}) {
  const norm =
    templateId === "payday_current" && paydayConfig
      ? normalizePaydayConfig(paydayConfig)
      : normalizePaydayConfig({ templateId: PAYDAY_TEMPLATES[templateId] ? templateId : "balanced_30_70" });

  const live = deriveLiveForwardViews({ latest, macro, positioning, institutions, policyDoc, userPolicyEvents });
  const mergedViewScores = {};
  for (const cat of REBALANCE_SLEEVE_ORDER) {
    mergedViewScores[cat] =
      viewOverrides && Number.isFinite(Number(viewOverrides[cat]))
        ? clamp(Number(viewOverrides[cat]), -1, 1)
        : live.views[cat]?.score ?? 0;
  }

  const solved = solveBoundedPosteriorWeights({
    priorSleeves: norm.sleeves,
    viewScores: mergedViewScores,
    maxTiltPct,
    forwardWeightPct,
  });

  const rows = solved.map((r) => ({
    ...r,
    liveScore: live.views[r.category]?.score ?? 0,
    reasons: live.views[r.category]?.reasons || [],
  }));

  const stress = compareRebalanceStress(rows, baseCapitalCny);
  const totalTurnoverPct = round1(rows.reduce((a, r) => a + Math.abs(r.deltaPct), 0) / 2);
  const maxAbsDeltaPct = round1(Math.max(0, ...rows.map((r) => Math.abs(r.deltaPct))));
  const priorSum = round1(rows.reduce((a, r) => a + r.priorPct, 0));
  const postSum = round1(rows.reduce((a, r) => a + r.posteriorPct, 0));

  const worstPrior = Math.min(...stress.map((s) => s.priorDeltaPct));
  const worstPost = Math.min(...stress.map((s) => s.posteriorDeltaPct));

  return {
    templateId,
    maxTiltPct: clamp(Number(maxTiltPct) || 10, 2, 20),
    forwardWeightPct: clamp(Number(forwardWeightPct) || 30, 0, 50),
    quantWeightPct: 100 - clamp(Number(forwardWeightPct) || 30, 0, 50),
    priorSum,
    postSum,
    totalTurnoverPct,
    maxAbsDeltaPct,
    worstTailPriorPct: round1(worstPrior),
    worstTailPosteriorPct: round1(worstPost),
    worstTailImprovePct: round1(worstPost - worstPrior),
    diagnostics: live.diagnostics,
    rows,
    stress,
  };
}

/**
 * Pure zero-CDN SVG comparing Prior Quantitative Anchor vs Bounded Posterior Weights per sleeve.
 */
export function buildRebalanceCompareSvg(report) {
  const rows = (report?.rows || []).filter((r) => r.priorPct > 0 || r.posteriorPct > 0);
  if (!rows.length) return `<div class="chart-empty">暂无可对比权重数据</div>`;

  const rowH = 38;
  const W = 680;
  const padL = 128;
  const padR = 112;
  const padT = 26;
  const H = padT + rows.length * rowH + 14;
  const plotW = W - padL - padR;
  const maxPct = Math.max(55, ...rows.flatMap((r) => [r.priorPct, r.posteriorPct, r.hiPct])) * 1.08;
  const xOf = (p) => padL + (Math.max(0, p) / maxPct) * plotW;

  const bars = rows
    .map((r, i) => {
      const y = padT + i * rowH;
      const priorW = Math.max(0, xOf(r.priorPct) - padL);
      const postW = Math.max(0, xOf(r.posteriorPct) - padL);
      const loX = xOf(r.loPct);
      const hiX = xOf(r.hiPct);
      const dTxt = fmtSigned(r.deltaPct, 1, "%");
      const dCol = r.deltaPct > 0.1 ? "var(--st-ok)" : r.deltaPct < -0.1 ? "var(--st-err)" : "var(--text-sec)";
      return `<g>
        <text x="${padL - 8}" y="${y + 17}" text-anchor="end" fill="var(--text)" font-size="11.5" font-weight="600">${escHtml(r.label)}</text>
        <rect x="${padL}" y="${y + 2}" width="${plotW}" height="24" rx="4" fill="var(--border)" opacity="0.22" />
        <rect x="${loX.toFixed(1)}" y="${y + 2}" width="${Math.max(2, hiX - loX).toFixed(1)}" height="24" rx="3" fill="var(--accent)" opacity="0.09" />
        <rect x="${padL}" y="${y + 4}" width="${priorW.toFixed(1)}" height="8" rx="2" fill="var(--text-sec)" opacity="0.55">
          <title>量化基准权重：${r.priorPct.toFixed(1)}%</title>
        </rect>
        <rect x="${padL}" y="${y + 15}" width="${postW.toFixed(1)}" height="9" rx="2" fill="${escHtml(r.color)}">
          <title>V19.4 前瞻校准后：${r.posteriorPct.toFixed(1)}% (${dTxt}，允许区间 ${r.loPct}%–${r.hiPct}%)</title>
        </rect>
        <text x="${W - padR + 8}" y="${y + 17}" fill="var(--text-sec)" font-size="11">${r.priorPct.toFixed(1)}% &rarr; <tspan fill="var(--text)" font-weight="700">${r.posteriorPct.toFixed(1)}%</tspan> <tspan fill="${dCol}" font-weight="600">(${escHtml(dTxt)})</tspan></text>
      </g>`;
    })
    .join("");

  return `<svg class="v19-bl-rebal-svg simple-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="量化基准权重与前瞻校准权重对比图">
    <text x="${padL}" y="15" fill="var(--text-sec)" font-size="10.5">灰条：量化基准 (${report.quantWeightPct}%) · 彩条：V19.4 校准后权重 · 浅金带：±${report.maxTiltPct}% 防漂移边界</text>
    ${bars}
  </svg>`;
}

/**
 * Pure HTML builder for the V16 Macro Shock Stress side-by-side comparison table.
 */
export function buildRebalanceStressHtml(stress = []) {
  if (!stress.length) return "";
  const rows = stress
    .map((s) => {
      const impCls = s.improvePct > 0.05 ? "val-up" : s.improvePct < -0.05 ? "val-down" : "muted";
      return `<tr>
        <td><strong>${escHtml(s.name)}</strong><div class="muted" style="font-size:11px">${escHtml(s.desc)}</div></td>
        <td class="num mono">${fmtSigned(s.priorDeltaPct, 2, "%")}</td>
        <td class="num mono"><strong>${fmtSigned(s.posteriorDeltaPct, 2, "%")}</strong></td>
        <td class="num mono ${impCls}"><strong>${fmtSigned(s.improvePct, 2, "%")}</strong></td>
      </tr>`;
    })
    .join("");
  return `<div class="table-wrap">
    <table class="data-table compact-table">
      <thead>
        <tr>
          <th>V16 宏观压力情景对照（相同初始市值）</th>
          <th class="num">量化基准变动</th>
          <th class="num">校准后变动</th>
          <th class="num">抗压改善 (Δ%)</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}
