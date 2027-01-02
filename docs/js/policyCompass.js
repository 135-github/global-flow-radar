/**
 * Global Flow Radar V19.2 — Authoritative Policy Minutes & 2027 Direction Compass Engine
 * Pure deterministic, zero-CDN, zero-DOM scoring and visualization module.
 *
 * Core Principle ("听其言，观其行"):
 *   Composite Outlook Score = 40% Authoritative Policy Marginal Stance + 60% High-Frequency Objective Realization.
 *   Cross-checks official policy directions against live ETF flows, bond yields, PMI/CPI/M1-M2,
 *   US net liquidity, TIPS real yields, southbound flows, CFTC COT, and QDII NAV premiums.
 *
 * Strictly factual & neutral: never issues investment advice or price targets.
 */

import { escHtml, fmtSigned, getShortName, isValidNum, valClass } from "./format.js";

export const POLICY_USER_STORAGE_KEY = "gfr_v19_policy_notes_v1";

export const SHIFT_META = {
  expand: { id: "expand", label: "积极扩张", score: 86, level: "ok" },
  targeted: { id: "targeted", label: "定向加码", score: 74, level: "ok" },
  neutral: { id: "neutral", label: "审慎观察", score: 50, level: "warn" },
  tighten: { id: "tighten", label: "边际收紧", score: 26, level: "err" },
};

const VALID_SHIFTS = new Set(Object.keys(SHIFT_META));
const VALID_REGIONS = new Set(["CN", "US", "GLOBAL"]);

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function num(v) {
  return isValidNum(v) ? Number(v) : null;
}

/**
 * Only permit safe http/https URLs for official verification links.
 */
export function sanitizeOfficialUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    if (u.protocol === "https:" || u.protocol === "http:") return u.href;
  } catch (_) {}
  return "";
}

export function sanitizeUserPolicyEvent(raw) {
  if (!raw || typeof raw !== "object") return null;
  const meeting = String(raw.meeting || "").trim().slice(0, 120);
  const currStance = String(raw.curr_stance || "").trim().slice(0, 320);
  if (!meeting || !currStance) return null;
  const institution = String(raw.institution || "用户政策备忘").trim().slice(0, 60) || "用户政策备忘";
  const date = String(raw.date || new Date().toISOString().slice(0, 10)).trim().slice(0, 10);
  const region = VALID_REGIONS.has(raw.region) ? raw.region : "CN";
  const shift = VALID_SHIFTS.has(raw.marginal_shift) ? raw.marginal_shift : "targeted";
  const prevStance = String(raw.prev_stance || "此前公开口径对照").trim().slice(0, 240);
  const tracks = Array.isArray(raw.tracks)
    ? raw.tracks.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
    : [];
  const signals = Array.isArray(raw.key_signals)
    ? raw.key_signals.map((x) => String(x).trim().slice(0, 24)).filter(Boolean).slice(0, 5)
    : [];
  return {
    id: String(raw.id || `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    date,
    institution,
    meeting,
    region,
    marginal_shift: shift,
    prev_stance: prevStance,
    curr_stance: currStance,
    key_signals: signals,
    tracks,
    official_url: sanitizeOfficialUrl(raw.official_url),
    source_tier: "user_note",
    isUserNote: true,
  };
}

export function loadUserPolicyEvents() {
  try {
    const parsed = JSON.parse(localStorage.getItem(POLICY_USER_STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeUserPolicyEvent).filter(Boolean);
  } catch (_) {
    return [];
  }
}

export function saveUserPolicyEvents(list) {
  try {
    const clean = (Array.isArray(list) ? list : []).map(sanitizeUserPolicyEvent).filter(Boolean);
    localStorage.setItem(POLICY_USER_STORAGE_KEY, JSON.stringify(clean));
    return clean;
  } catch (_) {
    return [];
  }
}

export function mergePolicyEvents(baseEvents = [], userEvents = []) {
  const seen = new Set();
  const merged = [];
  for (const ev of (userEvents || []).map(sanitizeUserPolicyEvent).filter(Boolean)) {
    if (seen.has(ev.id)) continue;
    seen.add(ev.id);
    merged.push({ ...ev, isUserNote: true });
  }
  for (const ev of baseEvents || []) {
    if (!ev?.id || seen.has(ev.id)) continue;
    seen.add(ev.id);
    merged.push({
      ...ev,
      official_url: sanitizeOfficialUrl(ev.official_url),
      isUserNote: false,
    });
  }
  merged.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  return merged;
}

/**
 * Evaluate a single declarative high-frequency realization check against live market/macro data.
 */
export function evaluateRealizationCheck(spec, ctx = {}) {
  const { latest, macro, positioning } = ctx;
  const label = String(spec?.label || "实证核验");
  const type = spec?.type;

  const mk = (status, score, reading, detail) => ({
    label,
    type,
    status, // "ok" | "warn" | "err" | "na"
    statusText: status === "ok" ? "已实证" : status === "warn" ? "观察中" : status === "err" ? "未兑现/受压" : "数据待补",
    score,
    reading,
    detail,
  });

  if (type === "macro_metric") {
    const val = num(macro?.series?.[spec.series]?.latest?.[spec.field]);
    if (val == null) return mk("na", 50, "—", "宏观序列尚未加载");
    const unit = spec.unit || "";
    const txt = unit === "pp" || unit === "B" ? fmtSigned(val, 1, unit) : `${val.toFixed(2).replace(/\.00$/, ".0")}${unit}`;
    if (spec.invert) {
      if (val <= spec.ok_lte) return mk("ok", 86, txt, `低于宽松观察线 ${spec.ok_lte}${unit}`);
      if (val <= spec.warn_lte) return mk("warn", 56, txt, `位于中性偏紧带 (${spec.ok_lte}–${spec.warn_lte}${unit})`);
      return mk("err", 24, txt, `高于压力线 ${spec.warn_lte}${unit}，估值折现承压`);
    }
    if (val >= spec.ok_gte) return mk("ok", 86, txt, `达到或高于确认门槛 ${spec.ok_gte}${unit}`);
    if (val >= spec.warn_gte) return mk("warn", 56, txt, `处于温和过渡带 (${spec.warn_gte}–${spec.ok_gte}${unit})`);
    return mk("err", 26, txt, `低于门槛 ${spec.warn_gte}${unit}，基本面尚待验证`);
  }

  if (type === "bond_yield") {
    const curve = latest?.bonds?.[spec.curve] || [];
    const row = curve.find((x) => x.tenor === (spec.tenor || "10Y"));
    const yld = num(row?.yield);
    if (yld == null) return mk("na", 50, "—", "收益率曲线暂缺");
    const txt = `${yld.toFixed(2)}%`;
    if (yld <= spec.ok_lte) return mk("ok", 84, txt, "低无风险利率凸显红利股息利差（同时提示长债静态票息变薄）");
    if (yld <= spec.warn_lte) return mk("warn", 58, txt, "利率位于温和区间");
    return mk("err", 30, txt, "利率偏高压缩高股息相对性价比");
  }

  if (type === "etf_flow_sum") {
    const etfs = latest?.cn_etfs || [];
    const win = spec.window || "flow_20d_yi";
    let sum = 0;
    let hits = 0;
    for (const sid of spec.symbols || []) {
      const row = etfs.find((e) => e.id === sid);
      const v = num(row?.[win]);
      if (v != null) {
        sum += v;
        hits += 1;
      }
    }
    if (!hits) return mk("na", 50, "—", "官方份额净申赎暂缺");
    const txt = `${fmtSigned(sum, 1, "亿")}`;
    if (sum >= spec.ok_gte) return mk("ok", 88, txt, `${hits}只样本ETF呈显著真金白银净流入`);
    if (sum >= spec.warn_gte) return mk("warn", 56, txt, `${hits}只样本ETF资金流向偏中性震荡`);
    return mk("err", 25, txt, `${hits}只样本ETF呈净流出，资金尚未形成一致回流`);
  }

  if (type === "basket_return") {
    const retMap = latest?.dashboard?.returns || {};
    const days = String(spec.days || "20");
    const vals = [];
    for (const sid of spec.symbols || []) {
      const pct = num(retMap[sid]?.[days]?.pct);
      if (pct != null) vals.push(pct);
    }
    if (!vals.length) return mk("na", 50, "—", "阶段收益数据暂缺");
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const txt = `${fmtSigned(avg, 2, "%")}`;
    if (avg >= spec.ok_gte) return mk("ok", 85, txt, `${vals.length}只跟踪标的近${days}日均涨幅走强`);
    if (avg >= spec.warn_gte) return mk("warn", 56, txt, `${vals.length}只跟踪标的近${days}日横盘消化`);
    return mk("err", 26, txt, `${vals.length}只跟踪标的近${days}日走弱，与政策预期存在背离`);
  }

  if (type === "southbound_flow") {
    const series = latest?.southbound?.series;
    if (!Array.isArray(series) || !series.length) return mk("na", 50, "—", "港股通南向序列暂缺");
    const slice = series.slice(-(spec.days || 20));
    const sum = slice.reduce((acc, r) => acc + (num(r?.[1]) || 0), 0);
    const txt = `${fmtSigned(sum, 1, "亿港元")}`;
    if (sum >= spec.ok_gte) return mk("ok", 88, txt, `近${slice.length}日南向资金持续净流入提供支撑`);
    if (sum >= spec.warn_gte) return mk("warn", 58, txt, `近${slice.length}日南向小幅净流入，节奏温和`);
    return mk("err", 26, txt, `近${slice.length}日南向净流出，离岸资金承接偏弱`);
  }

  if (type === "cot_percentile") {
    const hit = (positioning?.cot?.contracts || []).find((c) => String(c.id || "").toUpperCase() === String(spec.contract || "").toUpperCase());
    const pct = num(hit?.latest?.percentile_3y);
    if (pct == null) return mk("na", 50, "—", "CFTC 期货持仓尚未加载");
    const txt = `3年分位 ${pct.toFixed(0)}%`;
    if (pct <= spec.ok_lte) return mk("ok", 82, txt, "期货机构筹码结构健康，未出现极端拥挤");
    if (pct <= spec.warn_lte) return mk("warn", 55, txt, "期货持仓偏高，短线波动敏感度上升");
    return mk("err", 28, txt, "期货净多头极度拥挤，谨防获利回吐踩踏");
  }

  if (type === "qdii_premium_guard") {
    const qItems = latest?.qdii_monitor?.items || [];
    const matches = (spec.symbols || [])
      .map((sid) => qItems.find((q) => String(q.id || "").toUpperCase() === sid.toUpperCase()))
      .filter((q) => q && num(q.premium_pct) != null);
    if (!matches.length) return mk("na", 50, "—", "QDII 净值折溢价暂缺");
    const maxItem = matches.reduce((best, cur) => (Number(cur.premium_pct) > Number(best.premium_pct) ? cur : best), matches[0]);
    const prem = Number(maxItem.premium_pct);
    const txt = `${maxItem.id} 溢价 ${fmtSigned(prem, 2, "%")}`;
    if (prem <= spec.ok_lte) return mk("ok", 86, txt, "场内二级市场折溢价处于合理成本带");
    if (prem <= spec.warn_lte) return mk("warn", 52, txt, "场内溢价偏高，需警惕溢价回落侵蚀收益");
    return mk("err", 20, txt, "场内显著高溢价，二级市场价格已明显偏离官方 NAV");
  }

  return mk("na", 50, "—", "未配置核验口径");
}

function classifyAlignment(policyScore, realizationScore) {
  if (policyScore >= 65 && realizationScore >= 65) {
    return {
      id: "resonance",
      label: "政策与实证共振",
      badgeCls: "badge-ok",
      tone: "ok",
      note: "政策定调偏暖且高频资金与宏观数据同步印证，趋势延续基础扎实。",
    };
  }
  if (policyScore >= 65 && realizationScore < 65) {
    return {
      id: "policy_ahead",
      label: "政策先行 · 待数据兑现",
      badgeCls: "badge-warn",
      tone: "warn",
      note: "政策暖风明确但物价、景气或资金流尚未完全跟进，宜以高频数据确认节奏。",
    };
  }
  if (policyScore < 65 && realizationScore >= 65) {
    return {
      id: "data_ahead",
      label: "实证强于政策预期",
      badgeCls: "badge-info",
      tone: "info",
      note: "政策表述偏审慎但资金动能仍强，留意政策边际收紧带来的估值波动。",
    };
  }
  return {
    id: "headwind",
    label: "政策与实证双承压",
    badgeCls: "badge-err",
    tone: "err",
    note: "政策约束与高频数据压力并存，波动偏大、趋势连续性较弱。",
  };
}

/**
 * Main deterministic evaluation pipeline combining policy baseline + user notes + live market/macro/COT data.
 */
export function evaluatePolicyCompass({
  doc = null,
  userEvents = [],
  latest = null,
  macro = null,
  positioning = null,
  catalog = null,
} = {}) {
  const events = mergePolicyEvents(doc?.policy_events || [], userEvents || []);
  const qdiiById = new Map((latest?.qdii_monitor?.items || []).map((q) => [String(q.id || "").toUpperCase(), q]));
  const retMap = latest?.dashboard?.returns || {};
  const etfById = new Map((latest?.cn_etfs || []).map((e) => [String(e.id || "").toUpperCase(), e]));

  const tracks = (doc?.tracks || []).map((tr) => {
    const linkedEvents = events.filter((ev) => Array.isArray(ev.tracks) && ev.tracks.includes(tr.id));
    let policyScore = 52;
    if (linkedEvents.length) {
      let wSum = 0;
      let sSum = 0;
      linkedEvents.forEach((ev, idx) => {
        const meta = SHIFT_META[ev.marginal_shift] || SHIFT_META.neutral;
        const w = ev.isUserNote ? 1.35 : Math.max(0.7, 1.15 - idx * 0.15);
        wSum += w;
        sSum += meta.score * w;
      });
      policyScore = clamp(Math.round(sSum / Math.max(0.01, wSum)), 15, 95);
    }

    const checks = (tr.checks || []).map((c) => evaluateRealizationCheck(c, { latest, macro, positioning }));
    const validChecks = checks.filter((c) => c.status !== "na");
    const realizationScore = validChecks.length
      ? clamp(Math.round(validChecks.reduce((a, c) => a + c.score, 0) / validChecks.length), 15, 95)
      : 50;

    // Objective 60% data realization + 40% authoritative policy stance
    const compositeScore = clamp(Math.round(policyScore * 0.4 + realizationScore * 0.6), 15, 95);
    const alignment = classifyAlignment(policyScore, realizationScore);

    const symbolSnapshots = (tr.symbols || []).map((sid) => {
      const up = String(sid).toUpperCase();
      const cat = catalog?.get?.(sid) || catalog?.get?.(up) || etfById.get(up) || null;
      const qdii = qdiiById.get(up) || null;
      return {
        id: sid,
        name: getShortName(sid, cat?.name || sid),
        price: num(cat?.price),
        ret20: num(retMap[sid]?.["20"]?.pct),
        ret60: num(retMap[sid]?.["60"]?.pct),
        flow20: num(etfById.get(up)?.flow_20d_yi),
        qdiiPremiumPct: num(qdii?.premium_pct),
      };
    });

    return {
      ...tr,
      policyScore,
      realizationScore,
      compositeScore,
      alignment,
      checks,
      linkedEvents,
      symbolSnapshots,
    };
  });

  tracks.sort((a, b) => b.compositeScore - a.compositeScore);

  const countBy = (aid) => tracks.filter((t) => t.alignment.id === aid).length;
  const topTrack = tracks[0] || null;
  const divergenceTrack =
    tracks.find((t) => t.alignment.id === "policy_ahead") ||
    tracks.reduce((best, cur) => (!best || Math.abs(cur.policyScore - cur.realizationScore) > Math.abs(best.policyScore - best.realizationScore) ? cur : best), null);

  return {
    horizon: doc?.horizon || "2027 宏观政策与产业主线展望",
    updatedAt: doc?.updated_at || "—",
    methodologyNote: doc?.methodology_note || "",
    officialPortals: doc?.official_portals || [],
    events,
    tracks,
    summary: {
      totalTracks: tracks.length,
      totalEvents: events.length,
      userEventCount: events.filter((e) => e.isUserNote).length,
      resonanceCount: countBy("resonance"),
      policyAheadCount: countBy("policy_ahead"),
      dataAheadCount: countBy("data_ahead"),
      headwindCount: countBy("headwind"),
      topTrack,
      divergenceTrack,
    },
  };
}

/**
 * Pure zero-CDN SVG 2D quadrant scatter: X = Policy Marginal Score, Y = High-Frequency Realization Score.
 */
export function buildPolicyMatrixSvg(tracks = [], selectedTrackId = null) {
  if (!Array.isArray(tracks) || !tracks.length) {
    return `<div class="chart-empty">暂无 2027 政策主线评估数据</div>`;
  }
  const W = 540;
  const H = 310;
  const pad = { top: 30, right: 24, bottom: 40, left: 52 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const xOf = (v) => pad.left + (clamp(v, 10, 98) - 10) / 88 * cw;
  const yOf = (v) => pad.top + ch - (clamp(v, 10, 98) - 10) / 88 * ch;

  const midX = xOf(65);
  const midY = yOf(65);

  const colorMap = {
    ok: "var(--st-ok)",
    warn: "var(--st-warn)",
    info: "var(--st-info)",
    err: "var(--st-err)",
  };

  // Light label collision nudging for clean typography
  const placed = [];
  const bubbles = tracks
    .map((t) => {
      const cx = xOf(t.policyScore);
      const cy = yOf(t.realizationScore);
      const col = colorMap[t.alignment.tone] || "var(--accent)";
      const isSel = t.id === selectedTrackId;
      let ly = cy - 13;
      for (const p of placed) {
        if (Math.abs(p.x - cx) < 76 && Math.abs(p.y - ly) < 16) {
          ly = cy + 20;
        }
      }
      ly = clamp(ly, pad.top + 12, pad.top + ch - 6);
      const lx = clamp(cx, pad.left + 38, W - pad.right - 38);
      placed.push({ x: lx, y: ly });

      return `<g class="v19-pc-bubble ${isSel ? "is-selected" : ""}" data-pc-track="${escHtml(t.id)}" style="cursor:pointer">
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${isSel ? 11 : 8.5}" fill="${col}" fill-opacity="${isSel ? "0.34" : "0.22"}" stroke="${col}" stroke-width="${isSel ? 2.4 : 1.8}" />
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="${col}" />
        <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="${isSel ? "700" : "600"}">${escHtml(t.short_name || t.name)} (${t.compositeScore})</text>
        <title>${escHtml(t.name)} | 政策定调 ${t.policyScore} · 高频实证 ${t.realizationScore} · 综合 ${t.compositeScore} (${escHtml(t.alignment.label)})</title>
      </g>`;
    })
    .join("");

  return `<svg class="v19-pc-svg simple-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="2027 政策预期与高频数据兑现四象限图">
    <rect x="${midX.toFixed(1)}" y="${pad.top}" width="${(W - pad.right - midX).toFixed(1)}" height="${(midY - pad.top).toFixed(1)}" fill="var(--st-ok)" opacity="0.06" />
    <rect x="${midX.toFixed(1)}" y="${midY.toFixed(1)}" width="${(W - pad.right - midX).toFixed(1)}" height="${(pad.top + ch - midY).toFixed(1)}" fill="var(--st-warn)" opacity="0.06" />
    <rect x="${pad.left}" y="${pad.top}" width="${(midX - pad.left).toFixed(1)}" height="${(midY - pad.top).toFixed(1)}" fill="var(--st-info)" opacity="0.05" />
    <rect x="${pad.left}" y="${midY.toFixed(1)}" width="${(midX - pad.left).toFixed(1)}" height="${(pad.top + ch - midY).toFixed(1)}" fill="var(--st-err)" opacity="0.05" />
    <rect x="${pad.left}" y="${pad.top}" width="${cw}" height="${ch}" fill="none" stroke="var(--border-strong)" />
    <line x1="${midX.toFixed(1)}" y1="${pad.top}" x2="${midX.toFixed(1)}" y2="${pad.top + ch}" stroke="var(--text-sec)" stroke-dasharray="4 3" opacity="0.55" />
    <line x1="${pad.left}" y1="${midY.toFixed(1)}" x2="${W - pad.right}" y2="${midY.toFixed(1)}" stroke="var(--text-sec)" stroke-dasharray="4 3" opacity="0.55" />

    <text x="${(W - pad.right - 6).toFixed(1)}" y="${(pad.top + 14).toFixed(1)}" text-anchor="end" fill="var(--st-ok)" font-size="10" font-weight="600">政策 + 实证共振</text>
    <text x="${(W - pad.right - 6).toFixed(1)}" y="${(pad.top + ch - 7).toFixed(1)}" text-anchor="end" fill="var(--st-warn)" font-size="10" font-weight="600">政策先行 · 待数据兑现</text>
    <text x="${(pad.left + 6).toFixed(1)}" y="${(pad.top + 14).toFixed(1)}" text-anchor="start" fill="var(--st-info)" font-size="10" font-weight="600">实证强于政策</text>
    <text x="${(pad.left + 6).toFixed(1)}" y="${(pad.top + ch - 7).toFixed(1)}" text-anchor="start" fill="var(--st-err)" font-size="10" font-weight="600">双重承压观望</text>

    ${[20, 40, 65, 85].map((v) => `<text x="${xOf(v).toFixed(1)}" y="${(pad.top + ch + 14).toFixed(1)}" text-anchor="middle" fill="var(--text-sec)" font-size="9.5">${v}</text>`).join("")}
    ${[20, 40, 65, 85].map((v) => `<text x="${(pad.left - 7).toFixed(1)}" y="${(yOf(v) + 3).toFixed(1)}" text-anchor="end" fill="var(--text-sec)" font-size="9.5">${v}</text>`).join("")}

    <text x="${(pad.left + cw / 2).toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="var(--text-sec)" font-size="10.5">权威政策边际定调分 (40% 权重) &rarr;</text>
    <text x="14" y="${(pad.top + ch / 2).toFixed(1)}" text-anchor="middle" fill="var(--text-sec)" font-size="10.5" transform="rotate(-90 14 ${(pad.top + ch / 2).toFixed(1)})">高频客观实证兑现分 (60% 权重) &rarr;</text>

    ${bubbles}
  </svg>`;
}

/**
 * Pure HTML renderer for the 6 core 2027 industry/macro direction track cards.
 */
export function buildPolicyTracksHtml(tracks = [], selectedTrackId = null) {
  if (!tracks.length) return `<div class="chart-empty">暂无主线数据</div>`;
  return tracks
    .map((t) => {
      const sel = t.id === selectedTrackId ? "is-selected" : "";
      const checksHtml = (t.checks || [])
        .map((c) => {
          const dot = c.status === "ok" ? "dot-ok" : c.status === "err" ? "dot-err" : "dot-warn";
          return `<div class="v19-pc-check" title="${escHtml(c.detail)}">
            <span class="status-dot ${dot}"></span>
            <span class="v19-pc-ck-lbl">${escHtml(c.label)}</span>
            <strong class="mono">${escHtml(c.reading)}</strong>
            <span class="v19-pc-ck-st muted">(${escHtml(c.statusText)})</span>
          </div>`;
        })
        .join("");

      const symsHtml = (t.symbolSnapshots || [])
        .map((s) => {
          const retStr = s.ret20 != null ? ` <small class="${valClass(s.ret20)}">${fmtSigned(s.ret20, 1, "%")}</small>` : "";
          const premStr = s.qdiiPremiumPct != null && s.qdiiPremiumPct >= 3 ? ` <small class="val-down">溢+${s.qdiiPremiumPct.toFixed(1)}%</small>` : "";
          return `<a class="v19-pc-sym-pill" href="#/tab/radar?sym=${encodeURIComponent(s.id)}" title="前往 V12 条件雷达查看 ${escHtml(s.id)} 价格阶梯与范式体检">
            <span class="mono">${escHtml(s.id)}</span> ${escHtml(s.name)}${retStr}${premStr}
          </a>`;
        })
        .join("");

      return `<article class="v19-pc-track ${sel}" data-pc-track="${escHtml(t.id)}">
        <div class="v19-pc-track-head">
          <div>
            <div class="v19-pc-track-title">
              <strong>${escHtml(t.name)}</strong>
              <span class="freq-pill">${escHtml(t.horizon_tag || "2027")}</span>
            </div>
            <div class="v19-pc-align-row">
              <span class="badge ${t.alignment.badgeCls}">${escHtml(t.alignment.label)}</span>
              <span class="mono muted">综合景气 <strong style="color:var(--text)">${t.compositeScore}</strong>/100</span>
            </div>
          </div>
          <div class="v19-pc-bars">
            <div class="v19-pc-bar-row">
              <span>政策定调</span>
              <span class="v19-pc-track-bar"><i style="width:${t.policyScore}%;background:var(--accent)"></i></span>
              <strong class="mono">${t.policyScore}</strong>
            </div>
            <div class="v19-pc-bar-row">
              <span>高频实证</span>
              <span class="v19-pc-track-bar"><i style="width:${t.realizationScore}%;background:var(--st-${t.alignment.tone === "ok" ? "ok" : t.alignment.tone === "err" ? "err" : "info"})"></i></span>
              <strong class="mono">${t.realizationScore}</strong>
            </div>
          </div>
        </div>
        <p class="v19-pc-logic">${escHtml(t.policy_logic)}</p>
        <div class="v19-pc-checks">${checksHtml}</div>
        <div class="v19-pc-risk"><strong>预期差与风险锚：</strong>${escHtml(t.risk_watch)}</div>
        <div class="v19-pc-syms">
          <span class="muted" style="font-size:11px">关联观察标的（直达条件雷达）：</span>
          ${symsHtml}
        </div>
      </article>`;
    })
    .join("");
}

/**
 * Pure HTML renderer for the Authoritative Policy Diff timeline ("此前表述 -> 最新边际表述").
 */
export function buildPolicyDiffHtml(events = [], { region = "ALL", trackId = null, trackNameMap = {} } = {}) {
  const list = (events || []).filter((ev) => {
    if (region !== "ALL" && ev.region !== region) return false;
    if (trackId && !(Array.isArray(ev.tracks) && ev.tracks.includes(trackId))) return false;
    return true;
  });
  if (!list.length) {
    return `<div class="chart-empty">当前筛选条件下暂无政策纪要记录，可点击上方「记录最新公报」补充或切换全部区域。</div>`;
  }
  return list
    .map((ev) => {
      const sm = SHIFT_META[ev.marginal_shift] || SHIFT_META.neutral;
      const badgeCls = sm.level === "ok" ? "badge-ok" : sm.level === "err" ? "badge-err" : "badge-warn";
      const trackPills = (ev.tracks || [])
        .map((tid) => `<span class="v19-pc-mini-tag">${escHtml(trackNameMap[tid] || tid)}</span>`)
        .join("");
      const sigPills = (ev.key_signals || [])
        .map((s) => `<span class="freq-pill">${escHtml(s)}</span>`)
        .join("");
      return `<article class="v19-pc-diff-item">
        <div class="v19-pc-diff-top">
          <div class="v19-pc-diff-meta">
            <span class="mono muted">${escHtml(ev.date || "—")}</span>
            <strong>${escHtml(ev.institution || "—")}</strong>
            <span class="badge ${badgeCls}">${escHtml(sm.label)}</span>
            ${ev.isUserNote ? `<span class="badge badge-neutral">本地补充记录</span>` : ""}
          </div>
          <div class="v19-pc-diff-actions">
            ${ev.official_url ? `<a class="ext-link-btn ext-link-auth" href="${escHtml(ev.official_url)}" target="_blank" rel="noopener noreferrer">${ev.source_tier==="user_note"?"个人参考链接":"机构网站 · 非逐条原文"} &#8599;</a>` : ""}
            ${ev.isUserNote ? `<button class="ctrl-btn btn-xs" type="button" data-pc-del="${escHtml(ev.id)}">删除</button>` : ""}
          </div>
        </div>
        <div class="v19-pc-diff-title">${escHtml(ev.meeting)}</div>
        <div class="v19-pc-diff-grid">
          <div class="v19-pc-diff-col is-prev">
            <span class="v19-pc-diff-lbl">此前表述对照</span>
            <p>${escHtml(ev.prev_stance || "—")}</p>
          </div>
          <div class="v19-pc-diff-col is-curr">
            <span class="v19-pc-diff-lbl">最新边际定调</span>
            <p>${escHtml(ev.curr_stance || "—")}</p>
          </div>
        </div>
        <div class="v19-pc-diff-foot">
          <div class="v19-pc-sig-wrap">${sigPills}</div>
          <div class="v19-pc-sig-wrap">${trackPills}</div>
        </div>
      </article>`;
    })
    .join("");
}
