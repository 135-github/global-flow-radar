/**
 * Global Flow Radar V19.3 — Classic Investment Book-to-Rule Quantitative Lenses
 * Pure deterministic, zero-CDN, zero-DOM engine compiling 4 institutional book frameworks
 * into falsifiable, live-data gauges (never subjective quotes or market forecasts):
 *   1. Ray Dalio (Principles for Navigating Big Debt Crises) — Debt Cycle & Real-Rate Liquidity Lens
 *   2. Howard Marks (Mastering the Market Cycle) — Cross-Market Pendulum & Crowd Sentiment Lens
 *   3. Richard Koo (The Holy Grail of Macroeconomics) — Balance-Sheet Repair & Credit Activation Lens
 *   4. Benjamin Graham / Warren Buffett (The Intelligent Investor) — Margin of Safety & Cash Cushion Lens
 *
 * Strictly factual & neutral: never issues investment advice or price targets.
 */

import { escHtml, fmtSigned, isValidNum } from "./format.js";

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function num(v) {
  return isValidNum(v) ? Number(v) : null;
}

function findGlobal(latest, id) {
  return (latest?.global_markets || []).find((g) => String(g.id || "").toUpperCase() === String(id).toUpperCase()) || null;
}

function findCurve10Y(latest, key) {
  const row = (latest?.bonds?.[key] || []).find((x) => x.tenor === "10Y");
  return num(row?.yield);
}

/**
 * Evaluate all 4 classic book-to-rule lenses deterministically against real live snapshots.
 */
export function evaluateBookLenses({ latest = null, macro = null, positioning = null, institutions = null } = {}) {
  const tCn = num(latest?.temperatures?.CN?.score);
  const tUs = num(latest?.temperatures?.US?.score);
  const tHk = num(latest?.temperatures?.HK?.score);
  const cn10 = findCurve10Y(latest, "cn_curve");
  const us10 = findCurve10Y(latest, "us_curve");
  const usReal = macro?.series?.us_real_yields?.latest || null;
  const usReal10 = num(usReal?.real_10y);
  const usBe10 = num(usReal?.breakeven_10y);
  const usRealPct = num(usReal?.real_10y_pct_3y);
  const usLiq = macro?.series?.us_net_liquidity?.latest || null;
  const liq13w = num(usLiq?.delta_13w_b);
  const liq4w = num(usLiq?.delta_4w_b);
  const cnMoney = macro?.series?.cn_money_supply?.latest || null;
  const m1m2 = num(cnMoney?.m1_m2_scissors ?? cnMoney?.m1_m2_gap);
  const cnInf = macro?.series?.cn_inflation_pmi?.latest || null;
  const pmi = num(cnInf?.pmi_mfg);
  const cpi = num(cnInf?.cpi_yoy);
  const cnRes = macro?.series?.cn_reserves?.latest || null;
  const goldShare = num(cnRes?.gold_share_pct);
  const cnMargin = macro?.series?.cn_margin?.latest || null;
  const marginPct = num(cnMargin?.percentile_2y);
  const vixRow = findGlobal(latest, "VIX");
  const vixVal = num(vixRow?.price);
  const vixPct = num(vixRow?.percentile_52w);

  const qdiiItems = latest?.qdii_monitor?.items || [];
  const topQdii = [...qdiiItems]
    .filter((q) => num(q.premium_pct) != null)
    .sort((a, b) => Number(b.premium_pct) - Number(a.premium_pct))[0] || null;
  const maxQdiiPrem = num(topQdii?.premium_pct);

  const goldCot = (positioning?.cot?.contracts || []).find((c) => c.id === "GOLD");
  const spxCot = (positioning?.cot?.contracts || []).find((c) => c.id === "SPX");
  const goldCotPct = num(goldCot?.latest?.percentile_3y);
  const spxCotPct = num(spxCot?.latest?.percentile_3y);

  const eqBonds = latest?.equity_bond_ratios || [];
  const cnBroadEb = eqBonds.find((r) => r.id === "CN_BROAD") || null;
  const usBroadEb = eqBonds.find((r) => r.id === "US_BROAD") || null;
  const cnDivEb = eqBonds.find((r) => r.id === "CN_DIV") || null;

  const brkSeries = Array.isArray(institutions?.berkshire_cash_series) ? institutions.berkshire_cash_series : [];
  const brkLatest = brkSeries.length ? brkSeries[brkSeries.length - 1] : null;
  const brkEqPct = num(brkLatest?.equity_assets_pct);
  const brkEqB = num(brkLatest?.equity_b);
  const brkAssetsB = num(brkLatest?.assets_b);

  // ==================== LENS 1: RAY DALIO — DEBT CYCLE & ALL-WEATHER ====================
  let dalioScore = 62;
  const dalioMetrics = [];
  if (usReal10 != null) {
    if (usReal10 >= 2.2) dalioScore -= 20;
    else if (usReal10 >= 1.6) dalioScore -= 9;
    else dalioScore += 10;
    dalioMetrics.push({
      label: "美10Y TIPS实际利率",
      value: `${usReal10.toFixed(2)}%${usRealPct != null ? ` (3Y ${usRealPct.toFixed(0)}%)` : ""}`,
      tone: usReal10 >= 2.2 ? "err" : usReal10 >= 1.6 ? "warn" : "ok",
    });
  }
  if (liq13w != null) {
    if (liq13w >= 50) dalioScore += 10;
    else if (liq13w <= -120) dalioScore -= 14;
    dalioMetrics.push({
      label: "美元净流动性13周",
      value: `${fmtSigned(liq13w, 1, "B")}${liq4w != null ? ` (4周 ${fmtSigned(liq4w, 0, "B")})` : ""}`,
      tone: liq13w >= 20 ? "ok" : liq13w <= -100 ? "err" : "warn",
    });
  }
  if (us10 != null && cn10 != null) {
    const spBp = Math.round((us10 - cn10) * 100);
    if (Math.abs(spBp) >= 280) dalioScore -= 8;
    dalioMetrics.push({
      label: "中美10Y债务利差",
      value: `${fmtSigned(spBp, 0, "bp")} (中${cn10.toFixed(2)}% / 美${us10.toFixed(2)}%)`,
      tone: Math.abs(spBp) >= 280 ? "warn" : "ok",
    });
  }
  if (goldShare != null) {
    dalioMetrics.push({
      label: "主权黄金储备占比",
      value: `${goldShare.toFixed(2)}%${usBe10 != null ? ` · 美通胀预期 ${usBe10.toFixed(2)}%` : ""}`,
      tone: goldShare >= 6.0 ? "ok" : "warn",
    });
  }
  dalioScore = clamp(Math.round(dalioScore), 20, 92);
  const dalioLevel = dalioScore >= 68 ? "ok" : dalioScore >= 46 ? "warn" : "err";
  const dalioStage =
    dalioLevel === "err"
      ? "高实际利率紧缩与债务分化期"
      : dalioLevel === "warn"
      ? "债务再平衡与跨区周期错位"
      : "流动性温和宽松再平衡";

  const dalioLens = {
    id: "dalio_debt",
    book: "《债务危机 / 原则》",
    author: "瑞·达利欧 (Ray Dalio)",
    title: "债务大周期与全天候均衡透镜",
    score: dalioScore,
    level: dalioLevel,
    stage: dalioStage,
    rule: "资产长期定价由「实际利率 × 债务周期 × 货币/财政对冲」共同决定；高实际利率叠加主权高赤字期，单一押注股或债的风险预算极易失衡。",
    backtestLesson: "2010–2021 年低实际利率周期形成的股债负相关回测，在高实际利率与大财政周期下容易阶段性失灵，需用风险平价与硬资产（黄金/短债）对冲尾部。",
    metrics: dalioMetrics,
    debatePrompt: "请结合达利欧债务大周期框架与当前美 10Y TIPS 实际利率、中美利差及美元净流动性，客观审视当前股债金全天候风险均衡边界。",
    linkHref: "#/tab/macro",
    linkLabel: "宏观水龙头",
  };

  // ==================== LENS 2: HOWARD MARKS — MARKET PENDULUM ====================
  const validTemps = [tCn, tUs, tHk].filter((v) => v != null);
  const avgTemp = validTemps.length ? validTemps.reduce((a, b) => a + b, 0) / validTemps.length : 50;
  const spreadTemp = tUs != null && tCn != null ? Math.abs(tUs - tCn) : 0;
  const marksMetrics = [];
  if (tCn != null || tUs != null || tHk != null) {
    marksMetrics.push({
      label: "中美港温度分化",
      value: `A股 ${tCn != null ? tCn.toFixed(1) : "—"} · 港股 ${tHk != null ? tHk.toFixed(1) : "—"} · 美股 ${tUs != null ? tUs.toFixed(1) : "—"}`,
      tone: spreadTemp >= 30 ? "warn" : "ok",
    });
  }
  if (vixVal != null) {
    marksMetrics.push({
      label: "VIX 波动率自满度",
      value: `${vixVal.toFixed(2)}${vixPct != null ? ` (52周分位 ${vixPct.toFixed(0)}%)` : ""}`,
      tone: vixVal <= 15.5 ? "warn" : vixVal >= 25 ? "ok" : "ok",
    });
  }
  if (maxQdiiPrem != null) {
    marksMetrics.push({
      label: "情绪溢价极值(QDII)",
      value: `${topQdii.id} ${fmtSigned(maxQdiiPrem, 2, "%")}`,
      tone: maxQdiiPrem >= 5 ? "err" : maxQdiiPrem >= 2.5 ? "warn" : "ok",
    });
  }
  if (spxCotPct != null || goldCotPct != null) {
    marksMetrics.push({
      label: "CFTC 筹码拥挤度",
      value: `SPX ${spxCotPct != null ? spxCotPct.toFixed(0) + "%" : "—"} · GOLD ${goldCotPct != null ? goldCotPct.toFixed(0) + "%" : "—"}`,
      tone: (spxCotPct != null && spxCotPct >= 85) || (goldCotPct != null && goldCotPct >= 85) ? "warn" : "ok",
    });
  }
  // Pendulum score represents crowd heat (0 = extreme fear / left edge, 50 = balanced, 100 = extreme euphoria / right edge)
  let marksHeat = avgTemp;
  if (maxQdiiPrem != null && maxQdiiPrem >= 8) marksHeat += 10;
  if (vixVal != null && vixVal <= 15) marksHeat += 6;
  marksHeat = clamp(Math.round(marksHeat), 10, 95);
  const marksLevel =
    (maxQdiiPrem != null && maxQdiiPrem >= 8) || marksHeat >= 75
      ? "err"
      : spreadTemp >= 30 || marksHeat <= 35 || marksHeat >= 62
      ? "warn"
      : "ok";
  const marksStage =
    spreadTemp >= 30
      ? "钟摆跨区极端撕裂（东低西高）"
      : marksHeat >= 72
      ? "钟摆偏向乐观与低波自满区"
      : marksHeat <= 35
      ? "钟摆偏向悲观折价区"
      : "钟摆处于中性均衡带";

  const marksLens = {
    id: "marks_pendulum",
    book: "《周期 / 投资最重要的事》",
    author: "霍华德·马克斯 (Howard Marks)",
    title: "市场钟摆与群体情绪定位透镜",
    score: marksHeat,
    scoreSuffix: "情绪摆位",
    level: marksLevel,
    stage: marksStage,
    rule: "我们无法精准预测下月涨跌，但必须量清钟摆正摆向哪一端：低 VIX + 高 QDII 溢价代表局部情绪透支，低温度区代表赔率改善但仍需耐心。",
    backtestLesson: "机械照搬单一历史阈值容易忽略情绪钟摆的极端惯性（便宜可更便宜、溢价可更狂热），须用分批阶梯与溢价熔断替代一次性押注。",
    metrics: marksMetrics,
    pendulumPins: [
      tCn != null ? { id: "CN", label: "A股", val: tCn, color: "var(--st-ok)" } : null,
      tHk != null ? { id: "HK", label: "港股", val: tHk, color: "var(--st-info)" } : null,
      tUs != null ? { id: "US", label: "美股", val: tUs, color: "var(--accent)" } : null,
    ].filter(Boolean),
    debatePrompt: "请以霍华德·马克斯市场钟摆框架，对比当前 A 股/港股低温区与美股温度/低 VIX/QDII 高溢价的撕裂位置，列出客观反方风险。",
    linkHref: "#/tab/radar",
    linkLabel: "条件雷达",
  };

  // ==================== LENS 3: RICHARD KOO — BALANCE-SHEET RECESSION ====================
  let kooScore = 60;
  const kooMetrics = [];
  if (m1m2 != null) {
    if (m1m2 >= 0) kooScore += 18;
    else if (m1m2 >= -2.0) kooScore += 4;
    else if (m1m2 >= -4.0) kooScore -= 12;
    else kooScore -= 22;
    kooMetrics.push({
      label: "M1−M2 货币活化度",
      value: fmtSigned(m1m2, 2, "pp"),
      tone: m1m2 >= 0 ? "ok" : m1m2 >= -2.5 ? "warn" : "err",
    });
  }
  if (pmi != null) {
    if (pmi >= 50.5) kooScore += 12;
    else if (pmi >= 50.0) kooScore += 4;
    else kooScore -= 14;
    kooMetrics.push({
      label: "制造业 PMI 景气度",
      value: `${pmi.toFixed(1)}${pmi < 50 ? " (<50收缩)" : " (扩张)"}`,
      tone: pmi >= 50.0 ? "ok" : pmi >= 49.0 ? "warn" : "err",
    });
  }
  if (cpi != null) {
    if (cpi >= 1.2) kooScore += 8;
    else if (cpi < 0.8) kooScore -= 10;
    kooMetrics.push({
      label: "CPI 同比物价中枢",
      value: `${cpi.toFixed(1)}%`,
      tone: cpi >= 1.0 ? "ok" : cpi >= 0.4 ? "warn" : "err",
    });
  }
  if (cn10 != null || marginPct != null) {
    kooMetrics.push({
      label: "低利率与场内杠杆",
      value: `${cn10 != null ? `中债10Y ${cn10.toFixed(2)}%` : ""}${marginPct != null ? ` · 两融2Y分位 ${marginPct.toFixed(0)}%` : ""}`,
      tone: cn10 != null && cn10 < 1.9 ? "warn" : "ok",
    });
  }
  kooScore = clamp(Math.round(kooScore), 18, 92);
  const kooLevel = kooScore >= 68 ? "ok" : kooScore >= 44 ? "warn" : "err";
  const kooStage =
    kooLevel === "err"
      ? "资产负债表修复期 · 财政承接主导"
      : kooLevel === "warn"
      ? "信用缓修复 · 观察 M1 与物价拐点"
      : "私人部门信用正常扩张";

  const kooLens = {
    id: "koo_balance_sheet",
    book: "《大衰退 / 资产负债表衰退》",
    author: "辜朝明 (Richard Koo)",
    title: "资产负债表修复与信用活化透镜",
    score: kooScore,
    level: kooLevel,
    stage: kooStage,
    rule: "当私人部门优先去杠杆还债时，单纯降息容易出现“货币推绳子”效应（利率创新低但 CPI/M1 滞后），财政支出强度与 M1-M2 拐点才是顺周期盈利的真正验证锚。",
    backtestLesson: "在信用缓修复阶段，基于高增长旧周期构建的“低估即快速反转”回测往往低估底部横盘时长，更需关注红利现金流与政策财政落地实证。",
    metrics: kooMetrics,
    debatePrompt: "请用辜朝明资产负债表框架解读当前中国 M1-M2 剪刀差、PMI、CPI 与低利率环境，客观对照顺周期资产与红利/债券的逻辑边界。",
    linkHref: "#/tab/macro",
    linkLabel: "2027政策罗盘",
  };

  // ==================== LENS 4: GRAHAM / BUFFETT — MARGIN OF SAFETY ====================
  let buffettScore = 62;
  const buffettMetrics = [];
  const cnEbPct = num(cnBroadEb?.percentile_3y);
  const usEbPct = num(usBroadEb?.percentile_3y);
  const cnDivPct = num(cnDivEb?.percentile_3y);
  if (cnEbPct != null) {
    if (cnEbPct <= 35) buffettScore += 14;
    else if (cnEbPct <= 55) buffettScore += 5;
    else if (cnEbPct >= 80) buffettScore -= 12;
    buffettMetrics.push({
      label: "沪深300/国债 3Y分位",
      value: `${cnEbPct.toFixed(1)}%${cnDivPct != null ? ` (红利/债 ${cnDivPct.toFixed(0)}%)` : ""}`,
      tone: cnEbPct <= 45 ? "ok" : cnEbPct >= 75 ? "warn" : "ok",
    });
  }
  if (usEbPct != null) {
    if (usEbPct >= 80) buffettScore -= 14;
    else if (usEbPct <= 35) buffettScore += 10;
    buffettMetrics.push({
      label: "标普500/美债 3Y分位",
      value: `${usEbPct.toFixed(1)}%`,
      tone: usEbPct >= 78 ? "warn" : "ok",
    });
  }
  if (brkEqPct != null) {
    buffettMetrics.push({
      label: "伯克希尔公开权益占比",
      value: `${brkEqPct.toFixed(1)}%${brkEqB != null ? ` ($${brkEqB.toFixed(0)}B / $${brkAssetsB?.toFixed(0) ?? "—"}B)` : ""}`,
      tone: brkEqPct <= 28 ? "warn" : "ok",
    });
  }
  if (maxQdiiPrem != null) {
    if (maxQdiiPrem >= 8) buffettScore -= 16;
    else if (maxQdiiPrem >= 3.5) buffettScore -= 8;
    buffettMetrics.push({
      label: "场内溢价安全垫核验",
      value: `${topQdii.id} ${fmtSigned(maxQdiiPrem, 2, "%")}`,
      tone: maxQdiiPrem >= 5 ? "err" : maxQdiiPrem >= 2.5 ? "warn" : "ok",
    });
  }
  buffettScore = clamp(Math.round(buffettScore), 22, 92);
  const buffettLevel = buffettScore >= 68 ? "ok" : buffettScore >= 46 ? "warn" : "err";
  const buffettStage =
    buffettLevel === "ok"
      ? "估值安全垫相对充足"
      : buffettLevel === "warn"
      ? "安全边际结构分化 · 精选赔率"
      : "局部溢价与估值安全垫偏薄";

  const buffettLens = {
    id: "buffett_margin",
    book: "《聪明的投资者 / 致股东信》",
    author: "格雷厄姆 & 巴菲特",
    title: "安全边际、股债比与机构耐心透镜",
    score: buffettScore,
    level: buffettLevel,
    stage: buffettStage,
    rule: "「价格是你付出的，价值是你得到的」：高股债比与高场内 QDII 溢价都在直接吞噬安全边际；找不到高赔率时，持有短债/现金垫等待是最具纪律的选项。",
    backtestLesson: "历史年化收益率曲线掩盖了“买在高溢价或极高股债分位”带来的前 3 年漫长回本煎熬，安全边际检验是防止追高的第一道防线。",
    metrics: buffettMetrics,
    debatePrompt: "请用巴菲特安全边际框架结合沪深300/标普股债比、伯克希尔 XBRL 公开权益占比与当前 QDII 折溢价，核验安全垫与现金耐心边界。",
    linkHref: "#/tab/bonds",
    linkLabel: "股债相对强弱",
  };

  const lenses = [dalioLens, marksLens, kooLens, buffettLens];
  const avgHealthy = Math.round((dalioScore + (100 - Math.abs(marksHeat - 50) * 1.4) + kooScore + buffettScore) / 4);
  const warnCount = lenses.filter((l) => l.level !== "ok").length;

  return {
    lenses,
    summary: {
      quantWeightPct: warnCount >= 3 ? 65 : 70,
      frameworkWeightPct: warnCount >= 3 ? 35 : 30,
      narrativeWeightPct: 0,
      warnCount,
      compositeHealth: clamp(avgHealthy, 20, 92),
      compactLine: `达利欧债务周期 ${dalioScore}/100(${dalioStage}) · 马克斯钟摆 ${marksHeat}/100(${marksStage}) · 辜朝明信用活化 ${kooScore}/100 · 巴菲特安全边际 ${buffettScore}/100`,
    },
  };
}

/**
 * Pure zero-CDN SVG Howard Marks Market Pendulum Gauge plotting CN / HK / US temperature pins simultaneously.
 */
export function buildMarksPendulumSvg(marksLens) {
  const pins = marksLens?.pendulumPins || [];
  const W = 460;
  const H = 190;
  const cx = W / 2;
  const cy = 152;
  const R = 112;

  const angleOf = (val) => Math.PI * (1 - clamp(val, 0, 100) / 100); // 0 -> PI (left), 100 -> 0 (right)
  const pt = (val, r = R) => {
    const a = angleOf(val);
    return [cx + Math.cos(a) * r, cy - Math.sin(a) * r];
  };

  const arcPath = (v1, v2) => {
    const [x1, y1] = pt(v1);
    const [x2, y2] = pt(v2);
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${R} ${R} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };

  const pinMarkup = pins
    .map((p, idx) => {
      const [px, py] = pt(p.val, R - 2);
      const [lx, ly] = pt(p.val, R + 22 + (idx % 2) * 12);
      const clampedLx = clamp(lx, 44, W - 44);
      const clampedLy = clamp(ly, 16, cy - 8);
      return `<g>
        <line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${p.color}" stroke-width="2" stroke-dasharray="3 2" opacity="0.75" />
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5.5" fill="${p.color}" stroke="var(--panel)" stroke-width="1.8" />
        <text x="${clampedLx.toFixed(1)}" y="${clampedLy.toFixed(1)}" text-anchor="middle" fill="${p.color}" font-size="10.5" font-weight="700">${escHtml(p.label)} ${p.val.toFixed(0)}</text>
      </g>`;
    })
    .join("");

  return `<svg class="v19-bl-pendulum simple-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="霍华德·马克斯跨市场情绪钟摆刻度仪">
    <path d="${arcPath(0, 35)}" fill="none" stroke="var(--st-ok)" stroke-width="11" opacity="0.28" stroke-linecap="round" />
    <path d="${arcPath(35, 68)}" fill="none" stroke="var(--st-info)" stroke-width="11" opacity="0.24" />
    <path d="${arcPath(68, 100)}" fill="none" stroke="var(--st-err)" stroke-width="11" opacity="0.28" stroke-linecap="round" />
    <text x="${cx - R - 8}" y="${cy + 16}" text-anchor="start" fill="var(--st-ok)" font-size="10" font-weight="600">0 · 极度悲观折价</text>
    <text x="${cx}" y="${cy - R + 22}" text-anchor="middle" fill="var(--text-sec)" font-size="9.5">50 · 钟摆中性均衡</text>
    <text x="${cx + R + 8}" y="${cy + 16}" text-anchor="end" fill="var(--st-err)" font-size="10" font-weight="600">100 · 极度狂热自满</text>
    ${pinMarkup}
    <circle cx="${cx}" cy="${cy}" r="5" fill="var(--accent)" />
    <text x="${cx}" y="${cy + 26}" text-anchor="middle" fill="var(--text-sec)" font-size="10">${escHtml(marksLens?.stage || "跨市场钟摆定位")}</text>
  </svg>`;
}

/**
 * Pure HTML builder for the 4 Classic Book-to-Rule Lenses dashboard section.
 */
export function buildBookLensesHtml(report) {
  if (!report?.lenses?.length) {
    return `<div class="chart-empty">正在载入宏观、估值与机构 13F 数据以校准四大名著透镜...</div>`;
  }
  const { lenses, summary } = report;
  const marksLens = lenses.find((l) => l.id === "marks_pendulum");

  const cardsHtml = lenses
    .map((l) => {
      const badgeCls = l.level === "ok" ? "badge-ok" : l.level === "err" ? "badge-err" : "badge-warn";
      const metricsHtml = (l.metrics || [])
        .map((m) => {
          const dot = m.tone === "ok" ? "dot-ok" : m.tone === "err" ? "dot-err" : "dot-warn";
          return `<div class="v19-bl-metric">
            <span class="status-dot ${dot}"></span>
            <span class="muted">${escHtml(m.label)}</span>
            <strong class="mono">${escHtml(m.value)}</strong>
          </div>`;
        })
        .join("");
      return `<article class="v19-bl-card is-${escHtml(l.level)}" data-bl-id="${escHtml(l.id)}">
        <div class="v19-bl-head">
          <div>
            <div class="v19-bl-book">${escHtml(l.book)} · <span class="muted">${escHtml(l.author)}</span></div>
            <h4 class="v19-bl-title">${escHtml(l.title)}</h4>
          </div>
          <div class="v19-bl-score-wrap">
            <span class="badge ${badgeCls}">${escHtml(l.stage)}</span>
            <span class="mono v19-bl-num"><strong>${l.score}</strong>/100${l.scoreSuffix ? ` <small class="muted">${escHtml(l.scoreSuffix)}</small>` : ""}</span>
          </div>
        </div>
        <div class="v19-bl-metrics">${metricsHtml}</div>
        <p class="v19-bl-rule"><strong>核心法则：</strong>${escHtml(l.rule)}</p>
        <p class="v19-bl-lesson"><strong>对往年回测纠偏：</strong>${escHtml(l.backtestLesson)}</p>
        <div class="v19-bl-foot">
          <a class="ctrl-btn btn-xs" href="${escHtml(l.linkHref)}">查看关联面板 (${escHtml(l.linkLabel)}) &rarr;</a>
          <button class="ctrl-btn btn-xs active" type="button" data-bl-debate="${escHtml(l.id)}">带入投委会三席辩论</button>
        </div>
      </article>`;
    })
    .join("");

  return `
    <div class="v19-bl-top-grid">
      <div class="v19-bl-doctrine">
        <div class="v19-rv-eyebrow">名著框架 vs 量化数据 · 决策权重宪章</div>
        <div class="v19-bl-weight-bar" aria-label="量化数据与经典框架建议权重分布">
          <span class="v19-bl-w-quant" style="width:${summary.quantWeightPct}%">客观量化与高频数据 ${summary.quantWeightPct}%</span>
          <span class="v19-bl-w-book" style="width:${summary.frameworkWeightPct}%">经典名著周期/风控框架 ${summary.frameworkWeightPct}%</span>
        </div>
        <ul class="v19-bl-bullets">
          <li><strong>量化数据占主导（${summary.quantWeightPct}%）</strong>：负责精确价格阶梯、5Y/15Y 回撤赔率、费率损耗与 QDII 溢价熔断，确保执行可重复、无情绪化。</li>
          <li><strong>名著框架管边界（${summary.frameworkWeightPct}%）</strong>：当四项透镜中出现 <strong>${summary.warnCount}/4 项</strong> 结构警示时，提醒防范“刻舟求剑式回测外推”，用周期定位与安全边际守住底线。</li>
          <li><strong>未经核验的叙事观点（0%）</strong>：所有名著思想必须编译为上方可证伪的实时硬指标，严禁将鸡汤语录替代数据核验。</li>
        </ul>
      </div>
      <div class="v19-bl-pendulum-box">
        <div class="v19-pc-subhead">霍华德·马克斯跨市场情绪钟摆实时刻度（同图对照 A股 / 港股 / 美股）</div>
        ${buildMarksPendulumSvg(marksLens)}
      </div>
    </div>
    <div class="v19-bl-grid">${cardsHtml}</div>`;
}
