/**
 * V33 — 「选好股 · 做好人 · 得好报」 Corporate Quality & Stewardship (Three Seals) Engine
 * Evaluates each company honestly on three orthogonal dimensions:
 *   1. 好生意 (Business): 5Y profitability, ROE consistency, cash-to-profit quality & FCF
 *   2. 厚道治理 (Stewardship): 5Y dividend track, FCF dividend coverage, balance-sheet cleanliness
 *      (goodwill/equity, pledge ratio, dividend-to-equity-financing when available — never invented)
 *   3. 合理价格 (Valuation): Peer-discounted PE & disciplined PB
 */
import { escHtml as h } from "./format.js";

const finite = Number.isFinite;

export function assessStewardship(card, current = null) {
  const rows = Array.isArray(card?.annual) ? card.annual : [];
  const complete5Y =
    rows.length === 5 &&
    rows.every(
      (r) =>
        finite(r.profit) &&
        finite(r.core) &&
        finite(r.roe) &&
        finite(r.cash) &&
        finite(r.ratio)
    );

  // 1. 好生意 (Business Quality)
  let businessState = "pending";
  const businessNotes = [];
  if (complete5Y) {
    const profitableYrs = rows.filter((r) => r.profit > 0 && r.core > 0).length;
    const sumCore = rows.reduce((s, r) => s + r.core, 0);
    const sumCash = rows.reduce((s, r) => s + r.cash, 0);
    const cashConversion = sumCore > 0 ? sumCash / sumCore : null;
    const roeMedian = rows.map((r) => r.roe).sort((a, b) => a - b)[2];
    const hasCapex = rows.every((r) => finite(r.capex) && r.capex >= 0);
    const fcfPos = hasCapex ? rows.filter((r) => r.cash - r.capex > 0).length : null;
    const lastFcfPos = hasCapex ? rows.at(-1).cash - rows.at(-1).capex > 0 : null;

    if (profitableYrs === 5) businessNotes.push("连续 5 年扣非盈利");
    else businessNotes.push(`近 5 年扣非盈利 ${profitableYrs}/5 年`);
    if (finite(roeMedian)) businessNotes.push(`5 年 ROE 中位 ${roeMedian.toFixed(1)}%`);
    if (finite(cashConversion)) businessNotes.push(`5 年现金净利比 ${cashConversion.toFixed(2)} 倍`);

    const pass =
      profitableYrs === 5 &&
      roeMedian >= 10 &&
      finite(cashConversion) &&
      cashConversion >= 0.9 &&
      (fcfPos == null || (fcfPos >= 4 && lastFcfPos));
    businessState = pass ? "pass" : "warn";
  } else {
    businessNotes.push("五年年报数据尚未齐备");
  }

  // 2. 厚道治理 (Stewardship — Shareholder Honesty & Balance-Sheet Hygiene)
  let stewardshipState = "pending";
  const stewardshipNotes = [];
  const pendingFields = [];
  const hasSpending =
    complete5Y &&
    rows.every((r) => finite(r.capex) && r.capex >= 0 && finite(r.distributions) && r.distributions >= 0);
  const divEvents = (card?.dividends?.events || []).filter((e) => finite(e.cash) && e.cash > 0);
  const divYears = new Set(divEvents.map((e) => String(e.day || "").slice(0, 4)).filter(Boolean)).size;
  const yieldPct = card?.dividends?.comparable && finite(card?.dividends?.yield_pct) ? card.dividends.yield_pct : null;
  const payout = finite(yieldPct) && finite(card?.pe) && card.pe > 0 ? yieldPct * card.pe : null;

  const gov = card?.stewardship || {};
  const goodwillPct = finite(gov.goodwill_pct) ? gov.goodwill_pct : null;
  const financingRatio = finite(gov.dist_to_financing) ? gov.dist_to_financing : null;
  const pledgePct = finite(gov.pledge_pct) ? gov.pledge_pct : null;

  if (goodwillPct != null) stewardshipNotes.push(`商誉/净资产 ${goodwillPct.toFixed(1)}%`);
  else pendingFields.push("商誉占比");
  if (financingRatio != null) stewardshipNotes.push(`5年回报/股权融资 ${financingRatio.toFixed(1)} 倍`);
  if (pledgePct != null) stewardshipNotes.push(`质押比例 ${pledgePct.toFixed(1)}%`);

  if (hasSpending && card?.dividends) {
    const fcfSum = rows.reduce((s, r) => s + (r.cash - r.capex), 0);
    const distSum = rows.reduce((s, r) => s + r.distributions, 0);
    const cov = distSum > 0 ? fcfSum / distSum : null;
    if (cov != null) stewardshipNotes.unshift(`5年自由现金覆盖派息 ${cov.toFixed(2)} 倍`);
    stewardshipNotes.unshift(`近 5 年有 ${Math.min(5, divYears)} 年真现金分红`);

    const goodwillBad = goodwillPct != null && goodwillPct > 25;
    const pledgeBad = pledgePct != null && pledgePct > 30;
    const financingBad = financingRatio != null && financingRatio < 1.0;
    const debtBad = finite(current?.debt) && current.debt > 65;

    const pass =
      divYears >= 5 &&
      cov != null &&
      cov >= 1.0 &&
      (payout == null || (payout >= 15 && payout <= 85)) &&
      !goodwillBad &&
      !pledgeBad &&
      !financingBad &&
      !debtBad;
    stewardshipState = pass ? "pass" : "warn";
  } else {
    stewardshipNotes.push("分红或现金流明细待补齐");
  }

  // 3. 合理价格 (Fair Valuation vs Industry Peers)
  let priceState = "pending";
  const priceNotes = [];
  const pePeer = card?.multiples?.pe;
  const pbPeer = card?.multiples?.pb;
  const comparable =
    pePeer?.n >= 5 &&
    pbPeer?.n >= 5 &&
    finite(pePeer.median) &&
    pePeer.median > 0 &&
    finite(pbPeer.median) &&
    pbPeer.median > 0 &&
    finite(card?.pe) &&
    card.pe > 0 &&
    finite(card?.pb) &&
    card.pb > 0;
  if (comparable) {
    const peGap = (card.pe / pePeer.median - 1) * 100;
    priceNotes.push(`PE ${card.pe.toFixed(1)} 倍（同行中位 ${pePeer.median.toFixed(1)}）`);
    priceNotes.push(`PB ${card.pb.toFixed(2)} 倍（同行中位 ${pbPeer.median.toFixed(2)}）`);
    const pass = card.pe <= pePeer.median * 0.85 && card.pb <= pbPeer.median;
    priceState = pass ? "pass" : peGap > 20 ? "warn" : "neutral";
  } else {
    priceNotes.push("同行估值样本不足 5 家或盈利非正");
  }

  return {
    seals: [
      { id: "business", label: "好生意", state: businessState, detail: businessNotes.join(" · ") },
      {
        id: "stewardship",
        label: "厚道治理",
        state: stewardshipState,
        detail:
          stewardshipNotes.join(" · ") +
          (pendingFields.length ? `（待核实：${pendingFields.join("、")}）` : ""),
      },
      { id: "price", label: "合理价格", state: priceState, detail: priceNotes.join(" · ") },
    ],
    allPass: businessState === "pass" && stewardshipState === "pass" && priceState === "pass",
  };
}

export function renderThreeSeals(card, current = null) {
  const res = assessStewardship(card, current);
  const tagMap = { pass: "达标", warn: "需留意", neutral: "居中", pending: "待补齐" };
  return `<section class="cr-pane cs-seals-box" aria-label="选好股三枚品格印章">
    <div class="cs-seals-head"><h3>好生意 · 厚道治理 · 合理价格</h3><small>${res.allPass ? "三项初核达标 · 仍须查阅年报原文" : "逐项透视 · 不以总分掩盖短板"}</small></div>
    <div class="cs-seals-grid">${res.seals
      .map(
        (s) => `<div class="cs-seal is-${s.state}"><div><b>${h(s.label)}</b><span>${tagMap[s.state]}</span></div><small>${h(s.detail)}</small></div>`
      )
      .join("")}</div>
  </section>`;
}

export function assessGlobalCard(g) {
  if (!g || typeof g !== "object") return null;
  const fcfPos = Number.isInteger(g.fcf_positive_years) ? g.fcf_positive_years : null;
  const yrs = Number.isInteger(g.years_checked) ? g.years_checked : 0;
  const roe = finite(g.roe_pct) ? g.roe_pct : null;
  const fcfMargin = finite(g.fcf_margin_pct) ? g.fcf_margin_pct : null;
  const returnB = finite(g.shareholder_return_b) ? g.shareholder_return_b : null;
  const qualityPass = yrs >= 4 && fcfPos != null && fcfPos >= yrs - 1 && (fcfMargin == null || fcfMargin >= 8);
  const parts = [];
  if (fcfPos != null && yrs) parts.push(`近${yrs}年FCF正 ${fcfPos}/${yrs}`);
  if (fcfMargin != null) parts.push(`FCF率 ${fcfMargin.toFixed(1)}%`);
  if (roe != null) parts.push(`ROE ${roe.toFixed(1)}%`);
  if (returnB != null && returnB > 0) parts.push(`年回馈(回购+分红) $${returnB.toFixed(1)}B`);
  return {
    qualityPass,
    badge: qualityPass ? "SEC 现金流达标" : "SEC 年报观察",
    summary: parts.join(" · ") || "SEC 年报已建档",
    fy: g.as_of_fy || "",
    url: g.sec_url || "",
  };
}
