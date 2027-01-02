import { today } from "./fundDay.js";

export const DEFAULT_MOTTO = "选好股 · 做好人 · 得好报";

export const CONSTITUTION_RULES = [
  {
    id: "idle_money",
    title: "闲钱铁律",
    desc: "1–3 年内确定要用的资金留在现金或短债，绝不投入权益波动资产。",
  },
  {
    id: "zero_leverage",
    title: "零杠杆铁律",
    desc: "只用自有结余资金投资，绝不借贷、不透支、不加杠杆。",
  },
  {
    id: "satellite_cap",
    title: "卫星仓位边界",
    desc: "单一高波动行业或成长主题方向不超过设定比例上限，防止孤注一掷。",
  },
  {
    id: "no_high_premium",
    title: "拒追场内高溢价",
    desc: "跨境 QDII 场内溢价偏高时，坚持场外按净值分批申购，绝不接盘溢价泡沫。",
  },
  {
    id: "low_turnover",
    title: "低频克制原则",
    desc: "控制年度非计划调仓频次，减少摩擦损耗，把时间还给复利。",
  },
  {
    id: "purpose_anchor",
    title: "善意与安稳初心",
    desc: "把复利回报锚定在家庭保障、长期责任与善意回馈上，远离贪婪。",
  },
];

export const DEFAULT_PURPOSES = [
  { id: "safety", label: "家庭应急安全垫", pct: 50 },
  { id: "family", label: "父母 / 教育长期金", pct: 40 },
  { id: "goodwill", label: "年度超额善意回馈", pct: 10 },
];

export const SATELLITE_GROUPS = new Set(["gem", "medical", "hktech", "growth"]);

const RULE_IDS = new Set(CONSTITUTION_RULES.map((r) => r.id));
const DAY_OK = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;

export function defaultConstitution() {
  return {
    motto: DEFAULT_MOTTO,
    rules: CONSTITUTION_RULES.map((r) => r.id),
    maxSatellitePct: 15,
    maxAnnualSwitches: 4,
    purposes: DEFAULT_PURPOSES.map((p) => ({ ...p })),
  };
}

export function normalizeConstitution(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw Error("个人投资宪法数据格式有误。");
  }
  const motto =
    typeof raw.motto === "string" && raw.motto.trim()
      ? raw.motto.trim().slice(0, 48)
      : DEFAULT_MOTTO;
  if (!Array.isArray(raw.rules)) throw Error("投资宪法条目必须是列表。");
  const rules = [...new Set(raw.rules.filter((id) => typeof id === "string" && RULE_IDS.has(id)))];
  const maxSatellitePct = Number.isInteger(raw.maxSatellitePct)
    ? raw.maxSatellitePct
    : 15;
  const maxAnnualSwitches = Number.isInteger(raw.maxAnnualSwitches)
    ? raw.maxAnnualSwitches
    : 4;
  if (maxSatellitePct < 5 || maxSatellitePct > 50) {
    throw Error("单只卫星方向上限须在 5% 至 50% 之间。");
  }
  if (maxAnnualSwitches < 1 || maxAnnualSwitches > 24) {
    throw Error("年度调仓次数上限须在 1 至 24 次之间。");
  }
  let purposes = DEFAULT_PURPOSES.map((p) => ({ ...p }));
  if (raw.purposes != null) {
    if (!Array.isArray(raw.purposes) || raw.purposes.length < 1 || raw.purposes.length > 6) {
      throw Error("复利用途锚定须为 1 至 6 项。");
    }
    const used = new Set();
    purposes = raw.purposes.map((p, idx) => {
      if (!p || typeof p.label !== "string" || !p.label.trim() || p.label.trim().length > 24) {
        throw Error("请核对复利用途名称（1 至 24 字）。");
      }
      if (!Number.isInteger(p.pct) || p.pct < 0 || p.pct > 100) {
        throw Error("复利用途比例须为 0 至 100 的整数。");
      }
      const id =
        typeof p.id === "string" && /^[a-z0-9_-]{1,24}$/.test(p.id) && !used.has(p.id)
          ? p.id
          : `goal_${idx + 1}`;
      used.add(id);
      return { id, label: p.label.trim(), pct: p.pct };
    });
    const totalPct = purposes.reduce((s, p) => s + p.pct, 0);
    if (totalPct !== 100) throw Error("复利用途比例合计须为 100%。");
  }
  return { motto, rules, maxSatellitePct, maxAnnualSwitches, purposes };
}

export function normalizeRestraints(raw) {
  if (!Array.isArray(raw) || raw.length > 120) {
    throw Error("克制记录本最多保存 120 条记录。");
  }
  const allowedKinds = new Set(["fomo", "panic", "switch"]);
  return raw.map((item, idx) => {
    if (
      !item ||
      !DAY_OK(item.date) ||
      item.date > today() ||
      !allowedKinds.has(item.kind) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      item.name.length > 80
    ) {
      throw Error(`第 ${idx + 1} 条克制记录格式有误。`);
    }
    const code = typeof item.code === "string" && /^(?:\d{6})?$/.test(item.code) ? item.code : "";
    const group = typeof item.group === "string" ? item.group.slice(0, 24) : "";
    const amount = Number.isSafeInteger(item.amount) && item.amount >= 0 && item.amount <= 1e12 ? item.amount : 0;
    const note = typeof item.note === "string" ? item.note.trim().slice(0, 200) : "";
    return { date: item.date, kind: item.kind, group, code, name: item.name.trim(), amount, note };
  });
}

export function effectiveConstitution(book) {
  return book?.constitution ? book.constitution : defaultConstitution();
}

function highestQdiiPremium(latest) {
  const items = latest?.qdii_monitor?.items || latest?.qdii_monitor?.rows || [];
  let peak = null;
  for (const it of items) {
    const p = Number(it.premium_pct);
    if (Number.isFinite(p) && (peak == null || p > peak.premium)) {
      peak = { name: it.name || it.code || "QDII", premium: p };
    }
  }
  return peak;
}

export function auditConstitution(book, { plan = null, latest = null, day = today() } = {}) {
  const c = effectiveConstitution(book);
  const active = new Set(c.rules);
  const rows = book?.rows || [];
  const held = rows.filter((r) => r.amount > 0);
  const total = held.reduce((s, r) => s + r.amount, 0);
  const byGroup = new Map();
  for (const r of held) byGroup.set(r.group, (byGroup.get(r.group) || 0) + r.amount);

  // Project post-plan totals if a deposit plan is active
  const projTotal = plan && !plan.error ? plan.after : total;
  const projByGroup = new Map(byGroup);
  if (plan && !plan.error && Array.isArray(plan.lines)) {
    for (const l of plan.lines) {
      projByGroup.set(l.group, l.after);
    }
  }

  const checks = [];
  for (const rule of CONSTITUTION_RULES) {
    if (!active.has(rule.id)) {
      checks.push({ id: rule.id, title: rule.title, status: "off", detail: "已暂关闭此条核验" });
      continue;
    }
    if (rule.id === "idle_money") {
      const cushion = (byGroup.get("short") || 0) + (byGroup.get("bank") || 0) + (byGroup.get("cash") || 0);
      const cushionPct = total > 0 ? (cushion / total) * 100 : null;
      if (plan && !plan.error && plan.gross > 0 && plan.reserve === 0 && cushionPct != null && cushionPct < 10) {
        checks.push({
          id: rule.id,
          title: rule.title,
          status: "warn",
          detail: `当前短债/现金垫占比 ${cushionPct.toFixed(1)}%，本次投入未设近期预留，请确认全为闲钱。`,
        });
      } else {
        checks.push({
          id: rule.id,
          title: rule.title,
          status: "ok",
          detail: cushionPct != null ? `短债与现金安全垫占 ${cushionPct.toFixed(1)}%，资金期限清晰。` : "已设定近期必用资金独立预留规则。",
        });
      }
    } else if (rule.id === "zero_leverage") {
      checks.push({
        id: rule.id,
        title: rule.title,
        status: "ok",
        detail: "坚守自有闲钱，不借贷、不透支。",
      });
    } else if (rule.id === "satellite_cap") {
      const breaches = [];
      if (projTotal > 0) {
        for (const g of SATELLITE_GROUPS) {
          const amt = projByGroup.get(g) || 0;
          const pct = (amt / projTotal) * 100;
          if (pct > c.maxSatellitePct + 0.05) {
            breaches.push({ group: g, pct });
          }
        }
      }
      if (breaches.length) {
        const worst = breaches.sort((a, b) => b.pct - a.pct)[0];
        checks.push({
          id: rule.id,
          title: rule.title,
          status: "warn",
          detail: `单一高波动卫星方向达 ${worst.pct.toFixed(1)}%，超出自定上限 ${c.maxSatellitePct}%。`,
        });
      } else {
        checks.push({
          id: rule.id,
          title: rule.title,
          status: "ok",
          detail: `高波动卫星方向均控制在 ${c.maxSatellitePct}% 边界以内。`,
        });
      }
    } else if (rule.id === "no_high_premium") {
      const peak = highestQdiiPremium(latest);
      if (peak && peak.premium >= 5) {
        checks.push({
          id: rule.id,
          title: rule.title,
          status: "ok",
          detail: `${peak.name}场内溢价 +${peak.premium.toFixed(2)}%，坚持场外净值申购可避开高溢价。`,
        });
      } else {
        checks.push({
          id: rule.id,
          title: rule.title,
          status: "ok",
          detail: "跨境 QDII 优先核对场内外溢价与单日限购。",
        });
      }
    } else if (rule.id === "low_turnover") {
      const yearPrefix = day.slice(0, 4);
      const switchesThisYear = (book?.positions || []).filter((p) => {
        const d = new Date(p.at + 8 * 3600000).toISOString().slice(0, 4);
        return d === yearPrefix;
      }).length;
      if (switchesThisYear > c.maxAnnualSwitches) {
        checks.push({
          id: rule.id,
          title: rule.title,
          status: "warn",
          detail: `${yearPrefix} 年本机持仓变动已达 ${switchesThisYear} 次，超出自定上限 ${c.maxAnnualSwitches} 次。`,
        });
      } else {
        checks.push({
          id: rule.id,
          title: rule.title,
          status: "ok",
          detail: `${yearPrefix} 年记录变动 ${switchesThisYear} / ${c.maxAnnualSwitches} 次，保持低频定力。`,
        });
      }
    } else if (rule.id === "purpose_anchor") {
      const summaryTxt = c.purposes.map((p) => `${p.label} ${p.pct}%`).join(" · ");
      checks.push({
        id: rule.id,
        title: rule.title,
        status: "ok",
        detail: summaryTxt,
      });
    }
  }

  const activeChecks = checks.filter((x) => x.status !== "off");
  const passedCount = activeChecks.filter((x) => x.status === "ok").length;
  return {
    motto: c.motto,
    checks,
    passedCount,
    totalActive: activeChecks.length,
    hasWarnings: activeChecks.some((x) => x.status === "warn"),
  };
}

export function evaluateDisciplineTrigger({
  actionKind = "deposit",
  group = "",
  name = "",
  market = null,
  projectedPct = null,
  book = null,
  day = today(),
} = {}) {
  const c = effectiveConstitution(book);
  const active = new Set(c.rules);

  if (actionKind === "deposit") {
    const expensive = market && market.peRank >= 80 && market.pbRank >= 80;
    const overSat =
      active.has("satellite_cap") &&
      SATELLITE_GROUPS.has(group) &&
      Number.isFinite(projectedPct) &&
      projectedPct > c.maxSatellitePct + 0.05;
    if (expensive || overSat) {
      return {
        triggered: true,
        kind: "fomo",
        headline: expensive ? "当前方向估值处于历史高位区" : "高波动卫星仓位将超出自定边界",
        reason: expensive
          ? `${name || "该方向"} 市盈率分位 ${market.peRank.toFixed(0)}%、市净率分位 ${market.pbRank.toFixed(0)}%，先冷静确认是否按纪律小额执行。`
          : `投入后 ${name || "该方向"} 占比约 ${projectedPct.toFixed(1)}%，超出宪法上限 ${c.maxSatellitePct}%。`,
        prompts: [
          "这笔投入是原定长期计划，还是被近期上涨行情带动产生的冲动？",
          "如果买入后接下来一年回撤 25%，这笔钱是否完全不影响正常生活？",
          "相比现在追高，先暂留现金等估值回落或按缺口补防守端是否更踏实？",
        ],
      };
    }
  }

  if (actionKind === "reduce") {
    return {
      triggered: true,
      kind: "panic",
      headline: "大额缩减或清仓前 · 冷静三问",
      reason: `你正在大幅下调或移除「${name || "该持仓"}」，请区分「基本面证伪」与「短期波动恐慌」。`,
      prompts: [
        "底层指数或企业的长期盈利逻辑被财报证伪了吗，还是仅仅因为净值下跌感到难受？",
        "这笔资金是到了必须支出的日期，还是临时想躲避短期波动？",
        "如果今天忍住不折腾，三年后再回头看，会感谢今天的克制吗？",
      ],
    };
  }

  if (actionKind === "switch" && active.has("low_turnover")) {
    const yearPrefix = day.slice(0, 4);
    const switchesThisYear = (book?.positions || []).filter((p) => {
      const d = new Date(p.at + 8 * 3600000).toISOString().slice(0, 4);
      return d === yearPrefix;
    }).length;
    if (switchesThisYear >= c.maxAnnualSwitches) {
      return {
        triggered: true,
        kind: "switch",
        headline: "本年度调仓频次已触及自定红线",
        reason: `${yearPrefix} 年已有 ${switchesThisYear} 次持仓变动，频繁换基会消耗长期复利。`,
        prompts: [
          "这次调整能带来确定性的费率下降或风险分散，还是只是看腻了旧持仓？",
          "原定持仓的核心逻辑真的改变了吗？",
          "能否把这次想法先写进观察记录，冷静 30 天后再决定？",
        ],
      };
    }
  }

  return { triggered: false, kind: null, headline: "", reason: "", prompts: [] };
}

export function verifyRestraints(restraints = [], discoveryDaily = null, day = today()) {
  const dailyMap = discoveryDaily?.daily || discoveryDaily?.comparison?.daily || null;
  return restraints.map((item) => {
    const path = item.code && dailyMap ? dailyMap[item.code] : null;
    if (!Array.isArray(path) || !path.length) {
      return { ...item, reviewStatus: "待净值对照", changePct: null, refDays: 0 };
    }
    const startIdx = path.findIndex(([d]) => d > item.date);
    if (startIdx < 0) {
      return { ...item, reviewStatus: "刚记录 · 等待后续净值", changePct: null, refDays: 0 };
    }
    const endIdx = Math.min(path.length - 1, startIdx + 60);
    let mult = 1;
    let validSteps = 0;
    for (let i = startIdx; i <= endIdx; i++) {
      const r = path[i][1];
      if (!Number.isFinite(r) || r <= -0.6) break;
      mult *= 1 + r;
      validSteps++;
    }
    const changePct = validSteps > 0 ? (mult - 1) * 100 : null;
    const elapsedDays = Math.max(0, Math.round((Date.parse(day) - Date.parse(item.date)) / 86400000));
    let reviewStatus = "观察中";
    if (changePct != null && validSteps >= 5) {
      if (item.kind === "fomo") {
        reviewStatus = changePct < 0 ? `忍住未追高 · 避开 ${Math.abs(changePct).toFixed(2)}% 回调` : `后续上涨 +${changePct.toFixed(2)}% · 严守纪律仍属常态`;
      } else if (item.kind === "panic") {
        reviewStatus = changePct > 0 ? `稳住未割离 · 守住 +${changePct.toFixed(2)}% 修复` : `后续仍波动 ${changePct.toFixed(2)}% · 持续按财报跟踪`;
      } else {
        reviewStatus = `后续区间变动 ${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%`;
      }
    }
    return { ...item, reviewStatus, changePct, refDays: elapsedDays };
  });
}
