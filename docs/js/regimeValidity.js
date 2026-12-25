/**
 * Global Flow Radar V19.1 — Backtest Regime Validity & Structural Drift Auditor
 * Pure deterministic, zero-CDN, zero-DOM engine evaluating whether historical 5Y/15Y backtest
 * statistics remain structurally applicable under the current interest-rate, monetary,
 * volatility, and crowding/premium regime.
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

/**
 * Map a catalog instrument into its macro-sensitivity family so rate/monetary checks
 * match the asset's real economic drivers (never applying US rate rules blindly to CN bonds).
 */
export function classifyRegimeFamily(item) {
  const id = String(item?.id || "").trim().toUpperCase();
  const region = String(item?.region || "");
  const cat = String(item?.category || "");
  const name = String(item?.name || "");

  if (["511010", "511090", "511260", "511360", "511520", "511380"].includes(id) || (cat.includes("债") && /^\d{6}$/.test(id))) {
    return { family: "cn_bond", label: "中国利率/债券" };
  }
  if (["TLT", "IEF", "SHY", "TIP"].includes(id) || region === "美债") {
    return { family: "us_bond", label: "美国国债/TIPS" };
  }
  if (["GLD", "518880", "SLV", "COPX", "BRENT"].includes(id) || region === "商品" || name.includes("黄金")) {
    return { family: "commodity", label: "黄金与大宗商品" };
  }
  if (["513100", "513500", "513520", "513030", "513050", "513130", "513630"].includes(id) || region === "跨境") {
    return { family: "qdii", label: "跨境 QDII ETF" };
  }
  if (["SPY", "QQQ", "DJI"].includes(id) || region === "美股" || item?.market === "US") {
    return { family: "us_equity", label: "美股宽基/权益" };
  }
  if (["HSI", "2800", "2828", "3033"].includes(id) || region === "港股" || item?.market === "HK") {
    return { family: "hk_equity", label: "港股权益" };
  }
  if (/^\d{6}$/.test(id) || region === "A股" || region === "行业" || item?.market === "CN") {
    return { family: "cn_equity", label: "A股宽基/行业" };
  }
  return { family: "global_other", label: "跨市场资产" };
}

function computeBarVolAndTrend(bars) {
  if (!Array.isArray(bars) || bars.length < 90) return null;
  const closes = [];
  for (const b of bars) {
    const c = num(b?.[4]);
    if (c != null && c > 0) closes.push(c);
  }
  if (closes.length < 90) return null;

  const rets = [];
  for (let i = 1; i < closes.length; i++) {
    const r = Math.log(closes[i] / closes[i - 1]);
    if (Number.isFinite(r) && Math.abs(r) < 0.35) rets.push(r);
  }
  if (rets.length < 70) return null;

  const calcAnnVol = (arr) => {
    if (arr.length < 20) return null;
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (arr.length - 1);
    return Math.sqrt(Math.max(0, variance) * 252) * 100;
  };

  const recentVol = calcAnnVol(rets.slice(-60));
  const fullVol = calcAnnVol(rets);
  const volRatio = recentVol != null && fullVol != null && fullVol > 0.2 ? recentVol / fullVol : null;

  const last = closes[closes.length - 1];
  const fullMax = closes.reduce((m, v) => (v > m ? v : m), closes[0]);
  const fullDdPct = fullMax > 0 ? ((last - fullMax) / fullMax) * 100 : null;

  // Compare recent 250D MA slope vs older 250D MA to identify persistent structural downtrends
  let ma250SlopePct = null;
  if (closes.length >= 310) {
    const avg = (s, e) => closes.slice(s, e).reduce((a, b) => a + b, 0) / (e - s);
    const maNow = avg(closes.length - 250, closes.length);
    const maPrev = avg(closes.length - 310, closes.length - 60);
    if (maPrev > 0) ma250SlopePct = ((maNow - maPrev) / maPrev) * 100;
  }

  return {
    sampleDays: closes.length,
    recentVolPct: recentVol != null ? Number(recentVol.toFixed(2)) : null,
    fullVolPct: fullVol != null ? Number(fullVol.toFixed(2)) : null,
    volRatio: volRatio != null ? Number(volRatio.toFixed(2)) : null,
    fullDdPct: fullDdPct != null ? Number(fullDdPct.toFixed(1)) : null,
    ma250SlopePct: ma250SlopePct != null ? Number(ma250SlopePct.toFixed(1)) : null,
  };
}

/**
 * Evaluate how trustworthy historical 5Y/15Y backtest statistics are for `item` right now.
 */
export function evaluateBacktestRegimeValidity({
  item = null,
  bars = null,
  latest = null,
  macro = null,
  positioning = null,
  backtestYears = 5,
} = {}) {
  const { family, label: familyLabel } = classifyRegimeFamily(item);
  const id = String(item?.id || "").trim().toUpperCase();
  let penalty = 0;
  const factors = [];

  const cn10 = num((latest?.bonds?.cn_curve || []).find((x) => x.tenor === "10Y")?.yield);
  const us10 = num((latest?.bonds?.us_curve || []).find((x) => x.tenor === "10Y")?.yield);
  const usReal = macro?.series?.us_real_yields?.latest || null;
  const usReal10 = num(usReal?.real_10y);
  const usRealPct3y = num(usReal?.real_10y_pct_3y);
  const usLiq = macro?.series?.us_net_liquidity?.latest || null;
  const cnMoney = macro?.series?.cn_money_supply?.latest || null;
  const cnInf = macro?.series?.cn_inflation_pmi?.latest || null;
  const jpCarry = macro?.series?.jp_carry?.latest || null;

  // 1. Interest-Rate Regime Drift
  if (family === "cn_bond" || family === "cn_equity" || family === "hk_equity") {
    if (cn10 != null) {
      // Historical 5Y-10Y CN 10Y anchor sits around ~2.65%; <1.95% marks a structural low-rate regime
      const anchor = 2.65;
      const diffBp = Math.round((cn10 - anchor) * 100);
      if (cn10 < 1.95) {
        const pts = family === "cn_bond" ? 26 : 16;
        penalty += pts;
        factors.push({
          id: "rate_cn",
          name: "中债利率中枢下移",
          severity: family === "cn_bond" ? "err" : "warn",
          metric: `中债10Y ${cn10.toFixed(2)}% (${diffBp}bp vs 历史均值)`,
          note:
            family === "cn_bond"
              ? "中债 10Y 已显著低于过去 5–10 年利率中枢，纯债静态票息变薄且久期资本利得空间收窄，历史牛市年化收益不可直接线性外推。"
              : "国内进入低利率化债新范式，高股息红利与成长资产估值锚均较过去 5 年发生迁移，旧估值区间需结合新利率中枢校准。",
        });
      } else if (cn10 < 2.25) {
        penalty += 8;
        factors.push({
          id: "rate_cn",
          name: "国内利率中枢温和下移",
          severity: "warn",
          metric: `中债10Y ${cn10.toFixed(2)}%`,
          note: "国内无风险利率较历史均值有所下移，往年回测中的绝对收益率基准需适度下修。",
        });
      } else {
        factors.push({
          id: "rate_cn",
          name: "国内利率中枢稳定",
          severity: "ok",
          metric: `中债10Y ${cn10.toFixed(2)}%`,
          note: "中债 10Y 位于历史常态波动带内，利率定价环境未出现剧烈结构迁移。",
        });
      }
    }
  } else {
    // US / QDII / Commodity / Global
    if (usReal10 != null) {
      if (usReal10 >= 2.2 || (usRealPct3y != null && usRealPct3y >= 85)) {
        const pts = family === "us_bond" ? 26 : 20;
        penalty += pts;
        factors.push({
          id: "rate_us",
          name: "高实际利率范式偏移",
          severity: "err",
          metric: `美10Y TIPS ${usReal10.toFixed(2)}%${usRealPct3y != null ? ` (3年分位 ${usRealPct3y.toFixed(0)}%)` : ""}`,
          note:
            backtestYears >= 10
              ? "2010–2021 年长期处于低/负实际利率 QE 周期，与当前高实际利率财政周期差异显著，10–15 年长周期回测收益与股债相关性需大幅打折。"
              : "当前美国 TIPS 实际利率位于近 3 年极高分位，高估值资产与长久期美债对利率波动的敏感度高于低利率时期。",
        });
      } else if (usReal10 >= 1.6) {
        penalty += 9;
        factors.push({
          id: "rate_us",
          name: "实际利率高于旧周期均值",
          severity: "warn",
          metric: `美10Y TIPS ${usReal10.toFixed(2)}%`,
          note: "实际利率偏高压缩估值扩张弹性，历史回测中的回调修复速度可能慢于宽松周期。",
        });
      } else {
        factors.push({
          id: "rate_us",
          name: "实际利率处于温和带",
          severity: "ok",
          metric: `美10Y TIPS ${usReal10.toFixed(2)}%`,
          note: "美国实际利率未出现极端偏离，估值贴现环境与近 5 年均值较接近。",
        });
      }
    } else if (us10 != null && us10 >= 4.5) {
      penalty += 15;
      factors.push({
        id: "rate_us_nom",
        name: "美债名义利率高位运行",
        severity: "warn",
        metric: `美债10Y ${us10.toFixed(2)}%`,
        note: "美债 10Y 处于 4.5% 以上高位区间，与过去十年低息回测环境存在结构差异。",
      });
    }
  }

  // 2. Monetary & Macro Cycle Regime
  if (family === "cn_equity" || family === "cn_bond" || family === "hk_equity") {
    const sc = num(cnMoney?.m1_m2_scissors ?? cnMoney?.m1_m2_gap);
    const pmi = num(cnInf?.pmi_mfg);
    const cpi = num(cnInf?.cpi_yoy);
    if ((pmi != null && pmi < 50) || (cpi != null && cpi < 0.8 && sc != null && sc < -2.0)) {
      penalty += 14;
      factors.push({
        id: "cycle_cn",
        name: "信用活化与物价周期偏弱",
        severity: "warn",
        metric: `${pmi != null ? `PMI ${pmi.toFixed(1)}` : ""}${sc != null ? `${pmi != null ? " · " : ""}M1-M2 ${fmtSigned(sc, 1, "pp")}` : ""}${cpi != null ? ` · CPI ${cpi.toFixed(1)}%` : ""}`,
        note: "当前处于低通胀/信用缓修复周期，顺周期资产盈利弹性弱于历史强复苏年份，左侧统计胜率需要更长持有耐心。",
      });
    } else if (sc != null || pmi != null) {
      factors.push({
        id: "cycle_cn",
        name: "国内货币与景气处于常态",
        severity: "ok",
        metric: `${pmi != null ? `PMI ${pmi.toFixed(1)}` : ""}${sc != null ? `${pmi != null ? " · " : ""}M1-M2 ${fmtSigned(sc, 1, "pp")}` : ""}`,
        note: "货币活化与景气度未出现极端背离，国内宏观传导相对平稳。",
      });
    }
  } else {
    const liq4w = num(usLiq?.delta_4w_b);
    const jpyPct = num(jpCarry?.percentile_3y);
    if ((liq4w != null && liq4w <= -100) || (jpyPct != null && jpyPct >= 92)) {
      penalty += 12;
      factors.push({
        id: "cycle_us",
        name: "跨境流动性与套息拥挤提醒",
        severity: "warn",
        metric: `${liq4w != null ? `净流动性4周 ${fmtSigned(liq4w, 0, "B")}` : ""}${jpyPct != null ? `${liq4w != null ? " · " : ""}USD/JPY 3年分位 ${jpyPct.toFixed(0)}%` : ""}`,
        note: "美元流动性边际变化或日元套息位置处于近 3 年极值区，短期尾部波动风险高于历史平稳样本。",
      });
    } else if (liq4w != null) {
      factors.push({
        id: "cycle_us",
        name: "全球美元流动性相对平稳",
        severity: "ok",
        metric: `净流动性4周 ${fmtSigned(liq4w, 0, "B")}`,
        note: "美元净流动性未发生剧烈抽水，短期宏观流动性环境正常。",
      });
    }
  }

  // 3. Asset-Specific Volatility & Structural Trend Shift (from actual 5Y/15Y bars)
  const stat = computeBarVolAndTrend(bars);
  if (stat) {
    if (stat.volRatio != null && (stat.volRatio >= 1.55 || stat.volRatio <= 0.55)) {
      const highVol = stat.volRatio >= 1.55;
      penalty += 16;
      factors.push({
        id: "vol_shift",
        name: highVol ? "近期波动率体制显著放大" : "近期波动率体制显著收敛",
        severity: "warn",
        metric: `近60日σ ${stat.recentVolPct}% vs 历史 ${stat.fullVolPct}% (${stat.volRatio}x)`,
        note: highVol
          ? "近 60 日波动显著高于历史常态，往年固定的回撤百分比门槛更容易被短期噪音击穿。"
          : "近期波动远低于历史均值，旧周期设定的深跌触发线可能在很长时间内难以触及。",
      });
    } else if (stat.fullDdPct != null && stat.fullDdPct <= -35 && stat.ma250SlopePct != null && stat.ma250SlopePct <= -4) {
      penalty += 18;
      factors.push({
        id: "trend_shift",
        name: "长期下行结构迁移警惕",
        severity: "err",
        metric: `距样本高点 ${stat.fullDdPct}% · 年线斜率 ${fmtSigned(stat.ma250SlopePct, 1, "%")}`,
        note: "该标的仍处于长期深度回撤且年线斜率向下，需核查是否涉及行业基本面/政策周期切换，切忌单凭“跌得多”直接套用历史均值回归胜率。",
      });
    } else {
      factors.push({
        id: "vol_shift",
        name: "波动与趋势结构接近历史常态",
        severity: "ok",
        metric: stat.recentVolPct != null ? `近60日σ ${stat.recentVolPct}% vs 历史 ${stat.fullVolPct}%` : `样本 ${stat.sampleDays} 日`,
        note: "近期波动率与历史均值比例平稳，基于历史波动分布构建的价格阶梯具备良好结构一致性。",
      });
    }
  }

  // 4. Crowding, QDII Premium & Extreme Positioning Distortion
  const qdiiRow = (latest?.qdii_monitor?.items || []).find((q) => String(q.id || "").toUpperCase() === id);
  const qdiiPrem = num(qdiiRow?.premium_pct);
  if (qdiiPrem != null && qdiiPrem >= 2.5) {
    const severe = qdiiPrem >= 5.0;
    penalty += severe ? 24 : 14;
    factors.push({
      id: "qdii_prem",
      name: severe ? "QDII 高溢价严重扭曲点位" : "QDII 溢价偏高干扰点位",
      severity: severe ? "err" : "warn",
      metric: `场内溢价 ${fmtSigned(qdiiPrem, 2, "%")}`,
      note: "场内价格已明显高于官方净值，二级市场价格阶梯与历史 K 线回测均受限购情绪溢价干扰，须优先对照官方 NAV 折溢价。",
    });
  } else {
    // Check CFTC COT crowding for directly linked futures contracts
    const cotMap = { GLD: "GOLD", "518880": "GOLD", SLV: "SILVER", SPY: "SPX", QQQ: "NDX", "513100": "NDX", "513500": "SPX", TLT: "UST10Y", IEF: "UST10Y", BRENT: "CRUDE" };
    const cotId = cotMap[id];
    const cotHit = cotId ? (positioning?.cot?.contracts || []).find((c) => String(c.id || "").toUpperCase() === cotId) : null;
    const cotPct = num(cotHit?.latest?.percentile_3y);
    if (cotPct != null && (cotPct >= 88 || cotPct <= 12)) {
      penalty += 10;
      factors.push({
        id: "cot_crowd",
        name: cotPct >= 88 ? "CFTC 机构持仓高度拥挤" : "CFTC 机构持仓极度冷清",
        severity: "warn",
        metric: `${cotId} 3年分位 ${cotPct.toFixed(0)}%`,
        note:
          cotPct >= 88
            ? "海外期货机构净多头处于近 3 年拥挤极值，筹码结构偏脆弱，短期波动易放大。"
            : "海外期货机构持仓处于近 3 年低位极值，反向出清或政策催化下弹性可能偏离历史均值。",
      });
    }
  }

  // Long-horizon extra structural caution when backtesting >= 10 years across multiple rate cycles
  if (backtestYears >= 10) {
    penalty += 6;
  }

  const score = clamp(Math.round(100 - penalty), 20, 96);
  let level = "ok";
  let statusLabel = "结构稳定 · 回测参考度高";
  let suggestedBacktestWeightPct = 75;
  let headline = `当前所处利率与波动范式与历史样本整体一致（有效度 ${score}/100），往年回测点位具备较高客观参考价值。`;

  if (score < 55) {
    level = "err";
    statusLabel = "显著范式切换 · 谨防刻舟求剑";
    suggestedBacktestWeightPct = 35;
    headline = `当前宏观利率、波动或溢价结构与历史样本偏离显著（有效度 ${score}/100），切勿单凭往年回测胜率线性外推，建议将历史点位参考权重下调至约 35% 并重点核验当前政策与宏观实证。`;
  } else if (score < 76) {
    level = "warn";
    statusLabel = "温和范式偏移 · 建议打折参考";
    suggestedBacktestWeightPct = 55;
    headline = `宏观或波动结构较往年出现温和偏移（有效度 ${score}/100），往年回测仍可做底线对照，但建议将历史点位权重适度下调至约 55%，结合当前宏观与政策走向综合判断。`;
  }

  return {
    id,
    family,
    familyLabel,
    score,
    level,
    statusLabel,
    suggestedBacktestWeightPct,
    suggestedForwardWeightPct: 100 - suggestedBacktestWeightPct,
    headline,
    factors,
  };
}

/**
 * Pure HTML renderer for the Regime Validity Gauge strip (shared by V12 Radar & V15 Strategy Lab).
 */
export function buildRegimeValidityHtml(report, { compact = false } = {}) {
  if (!report) return "";
  const badgeCls = report.level === "ok" ? "badge-ok" : report.level === "err" ? "badge-err" : "badge-warn";
  const boxCls = report.level === "ok" ? "is-ok" : report.level === "err" ? "is-err" : "is-warn";

  const itemsHtml = (report.factors || [])
    .map((f) => {
      const dotCls = f.severity === "ok" ? "dot-ok" : f.severity === "err" ? "dot-err" : "dot-warn";
      return `<div class="v19-rv-factor">
        <div class="v19-rv-ftop">
          <span class="status-dot ${dotCls}"></span>
          <strong>${escHtml(f.name)}</strong>
          <span class="mono muted">${escHtml(f.metric || "")}</span>
        </div>
        <div class="v19-rv-fnote">${escHtml(f.note)}</div>
      </div>`;
    })
    .join("");

  return `<div class="v19-rv-card ${boxCls} ${compact ? "is-compact" : ""}" role="region" aria-label="往年回测范式有效度体检">
    <div class="v19-rv-head">
      <div class="v19-rv-title-wrap">
        <span class="v19-rv-eyebrow">V19.1 范式失真度审计</span>
        <span class="badge ${badgeCls}">${escHtml(report.statusLabel)}</span>
        <span class="v19-rv-score mono">历史可信度 <strong>${report.score}</strong>/100</span>
      </div>
      <div class="v19-rv-weights">
        <span>客观建议权重配比：历史量化 <strong>${report.suggestedBacktestWeightPct}%</strong> · 宏观/政策校准 <strong>${report.suggestedForwardWeightPct}%</strong></span>
      </div>
    </div>
    <p class="v19-rv-headline">${escHtml(report.headline)}</p>
    ${itemsHtml ? `<div class="v19-rv-grid">${itemsHtml}</div>` : ""}
  </div>`;
}
