import { escHtml as h } from "./format.js";

/**
 * Lightweight V19 Policy & Regime Validity bridge for off-exchange core funds.
 * Reads only verified public snapshot fields (latest.bonds, temperatures, qdii_monitor, southbound)
 * with zero extra network calls or first-paint bloat.
 */
function findQdiiPremium(latest, matchers) {
  const items = latest?.qdii_monitor?.items || latest?.qdii_monitor?.rows || [];
  for (const it of items) {
    const label = `${it.code || ""} ${it.symbol || ""} ${it.id || ""} ${it.name || ""}`;
    if (matchers.some((m) => label.includes(m)) && Number.isFinite(Number(it.premium_pct))) {
      return Number(it.premium_pct);
    }
  }
  return null;
}

export function fundMacroCue(group, latest) {
  if (!group || !latest) return null;
  const cn10 = latest?.bonds?.cn_curve?.find((x) => x.tenor === "10Y")?.yield;
  const us10 = latest?.bonds?.us_curve?.find((x) => x.tenor === "10Y")?.yield;
  const tCn = latest?.temperatures?.CN?.score;
  const tUs = latest?.temperatures?.US?.score;
  const tHk = latest?.temperatures?.HK?.score;
  const sb5 = latest?.southbound?.net_5d_hkd_yi;
  const fmtPct = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;

  if (group === "nas") {
    const prem = findQdiiPremium(latest, ["513100", "纳指"]);
    const usTxt = Number.isFinite(us10) ? `美债10Y ${us10.toFixed(2)}% 下旧低息回测宜打折参考` : "高利率周期下旧回测宜打折参考";
    if (prem != null && prem >= 5) {
      return {
        tone: "warn",
        badge: `场内纳指溢价 ${fmtPct(prem)}`,
        text: `场内纳指ETF溢价 ${fmtPct(prem)}，场外按净值申购可避开高溢价；${usTxt}，留意日限购节奏。`,
        route: "macro?section=sec-v19-policy-compass",
        routeLabel: "政策与范式",
      };
    }
    return {
      tone: Number.isFinite(tUs) && tUs >= 75 ? "warn" : "info",
      badge: Number.isFinite(tUs) ? `美股温度 ${tUs.toFixed(0)}` : "海外科技锚",
      text: `${usTxt}，同步核对人民币汇率与单日限购额度。`,
      route: "macro?section=sec-v19-policy-compass",
      routeLabel: "政策与范式",
    };
  }

  if (group === "sp") {
    const prem = findQdiiPremium(latest, ["513500", "标普"]);
    const usTxt = Number.isFinite(us10) ? `美债10Y ${us10.toFixed(2)}%` : "高利率环境";
    if (prem != null && prem >= 3.5) {
      return {
        tone: "warn",
        badge: `场内标普溢价 ${fmtPct(prem)}`,
        text: `场内标普ETF溢价 ${fmtPct(prem)}，场外联接避开二级市场溢价；${usTxt}下结合盈利兑现与限购分批观察。`,
        route: "macro?section=sec-v19-policy-compass",
        routeLabel: "政策与范式",
      };
    }
    return {
      tone: "info",
      badge: Number.isFinite(tUs) ? `美股温度 ${tUs.toFixed(0)}` : "美股宽基",
      text: `${usTxt}约束估值弹性，核心宽基宜以分批纪律替代一次性博弈。`,
      route: "macro?section=sec-v19-policy-compass",
      routeLabel: "政策与范式",
    };
  }

  if (["short", "bank", "medium", "long", "pure", "bonds"].includes(group)) {
    const isShort = group === "short" || group === "bank";
    if (Number.isFinite(cn10) && cn10 < 1.95) {
      return {
        tone: "info",
        badge: `中债10Y ${cn10.toFixed(2)}%`,
        text: isShort
          ? "国内利率处历史低位，短政金债定位流动性安全垫，往年债牛高年化不可线性外推。"
          : "国内长端利率偏低，长久期静态票息安全垫偏薄，须防范利率反弹带来的净值波动。",
        route: "bonds",
        routeLabel: "利率曲线",
      };
    }
    return {
      tone: "ok",
      badge: Number.isFinite(cn10) ? `中债10Y ${cn10.toFixed(2)}%` : "固收底仓",
      text: isShort ? "短久期利率债波动较低，适合承担组合防守与现金缓冲。" : "关注久期敞口与宏观货币政策边际变化。",
      route: "bonds",
      routeLabel: "利率曲线",
    };
  }

  if (group === "lowvol" || group === "dividend") {
    const rateTxt = Number.isFinite(cn10) && cn10 < 2.1 ? `中债10Y ${cn10.toFixed(2)}% 支撑红利利差；` : "";
    return {
      tone: "ok",
      badge: "2027 红利主线",
      text: `${rateTxt}国企分红政策偏暖，但仍须核对等权估值分位与重仓派息稳定性。`,
      route: "macro?section=sec-v19-policy-compass",
      routeLabel: "政策罗盘",
    };
  }

  if (group === "large" || group === "broad" || group === "value") {
    const tempTxt = Number.isFinite(tCn) ? `A股温度 ${tCn.toFixed(0)}` : "境内宽基";
    return {
      tone: Number.isFinite(tCn) && tCn >= 75 ? "warn" : "info",
      badge: tempTxt,
      text: "政策发力内需与科技先导，宜同步跟踪 CPI 与信用活化实证，避免单看政策口号。",
      route: "macro?section=sec-v19-policy-compass",
      routeLabel: "政策罗盘",
    };
  }

  if (group === "medical" || group === "gem" || group === "growth" || group === "domestic") {
    return {
      tone: "info",
      badge: "高弹性卫星",
      text: "行业/成长板块回撤通常大于宽基，宜控制在权益卫星比例内并核对估值分位。",
      route: "macro?section=sec-v19-policy-compass",
      routeLabel: "政策罗盘",
    };
  }

  if (group === "hktech" || group === "hsi") {
    const sbTxt = Number.isFinite(sb5) ? `，南向近5日 ${sb5 >= 0 ? "+" : ""}${sb5.toFixed(1)} 亿港元` : "";
    return {
      tone: "info",
      badge: Number.isFinite(tHk) ? `港股温度 ${tHk.toFixed(0)}` : "港股双重定价",
      text: `受国内盈利与美债折现率双重定价${sbTxt}，反弹波折较大，严守单类仓位边界。`,
      route: "macro?section=sec-v19-policy-compass",
      routeLabel: "政策罗盘",
    };
  }

  if (group === "gold") {
    return {
      tone: "ok",
      badge: "硬资产对冲",
      text: "央行购金与避险需求强化组合对冲价值，但黄金不生息，宜维持 5%–10% 分散比例。",
      route: "macro?section=sec-v19-policy-compass",
      routeLabel: "政策罗盘",
    };
  }

  return null;
}

export function renderMacroCue(group, latest, { showLink = true } = {}) {
  const cue = fundMacroCue(group, latest);
  if (!cue) return "";
  const linkHtml = showLink ? ` <a href="#/tab/${h(cue.route)}">${h(cue.routeLabel)} →</a>` : "";
  return `<div class="fd-macro-cue is-${cue.tone}"><b>${h(cue.badge)}</b><span>${h(cue.text)}${linkHtml}</span></div>`;
}

export function renderMacroBadge(group, latest) {
  const cue = fundMacroCue(group, latest);
  if (!cue) return "";
  return `<span class="fd-macro-pill is-${cue.tone}">${h(cue.badge)}</span>`;
}

export function qdiiHighPremiumBadge(latest) {
  const nas = findQdiiPremium(latest, ["513100", "纳指"]);
  const sp = findQdiiPremium(latest, ["513500", "标普"]);
  const peak = Math.max(nas ?? -Infinity, sp ?? -Infinity);
  if (!Number.isFinite(peak) || peak < 5) return "";
  return `<span class="fd-macro-pill is-warn">场内溢价 +${peak.toFixed(1)}%</span>`;
}
