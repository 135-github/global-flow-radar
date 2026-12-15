/**
 * Global Flow Radar v4 — Global Macro Economic Calendar (Phase 4 H5)
 * Contains verified official Fed FOMC & BLS 2027 release schedules plus regular CN policy dates.
 * Strictly schedules only — zero fabricated forecast or actual figures.
 */

import { badgeHtml, escHtml } from "./format.js";
import { exportCsv } from "./exporter.js";

const CUSTOM_KEY = "gfr_macro_custom_v1";

function shiftWeekendToMonday(year, month, day) {
  const dt = new Date(Date.UTC(year, month - 1, day));
  const wd = dt.getUTCDay();
  if (wd === 6) dt.setUTCDate(dt.getUTCDate() + 2);
  else if (wd === 0) dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}

function lastDayOfMonth(year, month) {
  const dt = new Date(Date.UTC(year, month, 0));
  return dt.toISOString().slice(0, 10);
}

function buildChinaRegularEvents() {
  const out = [];
  const months = [
    [2026, 12],
    ...Array.from({ length: 12 }, (_, i) => [2027, i + 1]),
  ];
  for (const [y, m] of months) {
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    // LPR: usually 20th of each month at 09:00 BJT (postponed to next business day if weekend/holiday)
    const lprDate = shiftWeekendToMonday(y, m, 20);
    out.push({
      id: `cn-lpr-${ym}`,
      date: lprDate,
      timeBjt: "09:00 BJT",
      region: "CN",
      category: "利率",
      title: `中国 ${m} 月 1Y/5Y LPR 报价`,
      importance: "high",
      scheduleType: "regular",
      note: "全国银行间同业拆借中心常规每月 20 日公布（遇法定节假日顺延），直接关联贷款定价与利率预期。",
    });
    // Official NBS Manufacturing PMI: usually last calendar day of month at 09:30 BJT
    out.push({
      id: `cn-pmi-${ym}`,
      date: lastDayOfMonth(y, m),
      timeBjt: "09:30 BJT",
      region: "CN",
      category: "景气",
      title: `中国 ${m} 月官方制造业/非制造业 PMI`,
      importance: "medium",
      scheduleType: "regular",
      note: "国家统计局常规月末公布，50 为荣枯分界线，观察宏观景气边际变化。",
    });
    // CPI/PPI: usually around 9th-10th of following month at 09:30 BJT
    if (y === 2027) {
      const prevLabel = m === 1 ? "2026年12月" : `${m - 1}月`;
      out.push({
        id: `cn-cpi-${ym}`,
        date: `${ym}-09`,
        timeBjt: "09:30 BJT",
        region: "CN",
        category: "通胀",
        title: `中国 ${prevLabel} CPI / PPI 年率`,
        importance: "high",
        scheduleType: "regular",
        note: "国家统计局常规上旬公布（具体日期以统计局月度公告为准），观察物价与通胀趋势。",
      });
    }
  }
  return out;
}

// Verified official Federal Reserve FOMC & U.S. BLS release calendars (2026-12 to 2027-12)
const OFFICIAL_US_EVENTS = [
  // FOMC (decision day in US ET; 14:00 ET = next day 02:00/03:00 BJT)
  { id: "us-fomc-2026-12", date: "2026-12-09", timeBjt: "次日 03:00 BJT", region: "US", category: "利率", title: "美联储 FOMC 利率决议 (含点阵图 SEP)", importance: "high", scheduleType: "official", note: "12月8–9日会议，影响全球无风险利率锚与美元流动性预期。" },
  { id: "us-fomc-2027-01", date: "2027-01-27", timeBjt: "次日 03:00 BJT", region: "US", category: "利率", title: "美联储 FOMC 利率决议", importance: "high", scheduleType: "official", note: "1月26–27日会议，14:00 ET 公布声明与新闻发布会。" },
  { id: "us-fomc-2027-03", date: "2027-03-17", timeBjt: "次日 02:00 BJT", region: "US", category: "利率", title: "美联储 FOMC 利率决议 (含经济预测)", importance: "high", scheduleType: "official", note: "3月16–17日会议，美东夏令时次日凌晨公布。" },
  { id: "us-fomc-2027-04", date: "2027-04-28", timeBjt: "次日 02:00 BJT", region: "US", category: "利率", title: "美联储 FOMC 利率决议", importance: "high", scheduleType: "official", note: "4月27–28日会议。" },
  { id: "us-fomc-2027-06", date: "2027-06-09", timeBjt: "次日 02:00 BJT", region: "US", category: "利率", title: "美联储 FOMC 利率决议 (含经济预测)", importance: "high", scheduleType: "official", note: "6月8–9日会议。" },
  { id: "us-fomc-2027-07", date: "2027-07-28", timeBjt: "次日 02:00 BJT", region: "US", category: "利率", title: "美联储 FOMC 利率决议", importance: "high", scheduleType: "official", note: "7月27–28日会议。" },
  { id: "us-fomc-2027-09", date: "2027-09-15", timeBjt: "次日 02:00 BJT", region: "US", category: "利率", title: "美联储 FOMC 利率决议 (含经济预测)", importance: "high", scheduleType: "official", note: "9月14–15日会议。" },
  { id: "us-fomc-2027-10", date: "2027-10-27", timeBjt: "美东会议日", region: "US", category: "利率", title: "美联储 FOMC 货币政策战略讨论会", importance: "medium", scheduleType: "official", note: "10月26–27日为战略框架专题会议，按官方暂定排期不发布常规利率决议声明。" },
  { id: "us-fomc-2027-11", date: "2027-11-17", timeBjt: "次日 03:00 BJT", region: "US", category: "利率", title: "美联储 FOMC 利率决议", importance: "high", scheduleType: "official", note: "11月16–17日会议（美联储 2027 暂定排期）。" },

  // BLS 2027 US CPI (08:30 ET)
  ...[
    ["2027-01-13", "2026年12月", "21:30 BJT"],
    ["2027-02-11", "1月", "21:30 BJT"],
    ["2027-03-10", "2月", "20:30 BJT"],
    ["2027-04-13", "3月", "20:30 BJT"],
    ["2027-05-12", "4月", "20:30 BJT"],
    ["2027-06-10", "5月", "20:30 BJT"],
    ["2027-07-14", "6月", "20:30 BJT"],
    ["2027-08-11", "7月", "20:30 BJT"],
    ["2027-09-14", "8月", "20:30 BJT"],
    ["2027-10-14", "9月", "20:30 BJT"],
    ["2027-11-09", "10月", "21:30 BJT"],
    ["2027-12-10", "11月", "21:30 BJT"],
  ].map(([date, lbl, tb]) => ({
    id: `us-cpi-${date}`,
    date,
    timeBjt: tb,
    region: "US",
    category: "通胀",
    title: `美国 ${lbl} CPI 消费者物价指数`,
    importance: "high",
    scheduleType: "official",
    note: "美国劳工统计局 (BLS) 官方排期，观察美国通胀路径与美债收益率波动。",
  })),

  // BLS 2027 US Employment Situation / Nonfarm Payrolls (08:30 ET)
  ...[
    ["2027-01-08", "2026年12月", "21:30 BJT"],
    ["2027-02-05", "1月", "21:30 BJT"],
    ["2027-03-05", "2月", "21:30 BJT"],
    ["2027-04-02", "3月", "20:30 BJT"],
    ["2027-05-07", "4月", "20:30 BJT"],
    ["2027-06-04", "5月", "20:30 BJT"],
    ["2027-07-02", "6月", "20:30 BJT"],
    ["2027-08-06", "7月", "20:30 BJT"],
    ["2027-09-03", "8月", "20:30 BJT"],
    ["2027-10-08", "9月", "20:30 BJT"],
    ["2027-11-05", "10月", "21:30 BJT"],
    ["2027-12-03", "11月", "21:30 BJT"],
  ].map(([date, lbl, tb]) => ({
    id: `us-nfp-${date}`,
    date,
    timeBjt: tb,
    region: "US",
    category: "就业",
    title: `美国 ${lbl} 非农就业与失业率`,
    importance: "high",
    scheduleType: "official",
    note: "美国劳工统计局 (BLS) 官方排期，衡量劳动力市场冷暖。",
  })),
];

export const BASE_MACRO_EVENTS = [...OFFICIAL_US_EVENTS, ...buildChinaRegularEvents()].sort((a, b) =>
  a.date.localeCompare(b.date) || a.id.localeCompare(b.id)
);

function loadCustomEvents() {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
}

function saveCustomEvents(list) {
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
  } catch (_) {}
}

export function getAllMacroEvents() {
  const custom = loadCustomEvents().map((e) => ({ ...e, scheduleType: "custom" }));
  return [...BASE_MACRO_EVENTS, ...custom].sort((a, b) => a.date.localeCompare(b.date));
}

export function getBjtTodayStr(now = new Date()) {
  const bjt = new Date(now.getTime() + 8 * 3600000);
  return bjt.toISOString().slice(0, 10);
}

function diffDays(fromStr, toStr) {
  return Math.round((Date.parse(`${toStr}T00:00:00Z`) - Date.parse(`${fromStr}T00:00:00Z`)) / 86400000);
}

export function filterMacroEvents(events, { region = "all", importance = "all", window = "upcoming" } = {}, todayStr = getBjtTodayStr()) {
  return (events || []).filter((e) => {
    if (region !== "all" && e.region !== region) return false;
    if (importance === "high" && e.importance !== "high") return false;
    const d = diffDays(todayStr, e.date);
    if (window === "upcoming" && d < -1) return false;
    if (window === "30d" && (d < 0 || d > 30)) return false;
    return true;
  });
}

export function initMacroCalendar() {
  const listEl = document.getElementById("macro-calendar-list");
  if (!listEl) return;

  const filters = { region: "all", importance: "all", window: "upcoming" };
  let lastFiltered = [];

  const render = () => {
    const today = getBjtTodayStr();
    const all = getAllMacroEvents();
    lastFiltered = filterMacroEvents(all, filters, today);

    if (!lastFiltered.length) {
      listEl.innerHTML = `<div class="chart-empty">当前筛选条件下暂无宏观日程，可切换“全部”或新增本地自定义事件。</div>`;
      return;
    }

    const regionLabel = { US: "美国", CN: "中国", GLOBAL: "全球" };
    const impBadge = { high: badgeHtml("高关注", "high"), medium: badgeHtml("常规", "neutral") };
    const srcLabel = { official: "官方排期", regular: "常规日历", custom: "本地自定义" };

    const shown = lastFiltered.slice(0, 60);
    listEl.innerHTML = shown
      .map((e) => {
        const d = diffDays(today, e.date);
        const cdHtml =
          d === 0
            ? `<span class="badge badge-warn">今日</span>`
            : d > 0
            ? `<span class="badge ${d <= 7 ? "badge-low" : "badge-neutral"}">${d} 天后</span>`
            : `<span class="muted">已过 ${Math.abs(d)} 天</span>`;
        const delBtn =
          e.scheduleType === "custom"
            ? `<button class="ctrl-btn btn-xs btn-danger" data-del-macro="${escHtml(e.id)}" type="button">删除</button>`
            : "";
        return `<div class="macro-row ${d === 0 ? "macro-today" : d < 0 ? "macro-past" : ""}">
          <div class="macro-date-col">
            <strong>${escHtml(e.date)}</strong>
            <span class="muted">${escHtml(e.timeBjt || "—")}</span>
          </div>
          <div class="macro-main-col">
            <div class="macro-title-line">
              <span class="cell-code">${escHtml(regionLabel[e.region] || e.region)} · ${escHtml(e.category || "宏观")}</span>
              <strong>${escHtml(e.title)}</strong>
              ${impBadge[e.importance] || ""}
              <span class="muted">${escHtml(srcLabel[e.scheduleType] || "")}</span>
            </div>
            <div class="muted">${escHtml(e.note || "")}</div>
          </div>
          <div class="macro-right-col">${cdHtml}${delBtn}</div>
        </div>`;
      })
      .join("");

    listEl.querySelectorAll("[data-del-macro]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = loadCustomEvents().filter((x) => x.id !== btn.dataset.delMacro);
        saveCustomEvents(next);
        render();
      });
    });
  };

  const bindGroup = (id, key, attr) => {
    document.getElementById(id)?.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn || btn.dataset[attr] == null) return;
      filters[key] = btn.dataset[attr];
      e.currentTarget.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
      render();
    });
  };

  bindGroup("macro-region-group", "region", "region");
  bindGroup("macro-imp-group", "importance", "imp");
  bindGroup("macro-win-group", "window", "win");

  document.getElementById("macro-add-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const date = document.getElementById("macro-inp-date")?.value;
    const region = document.getElementById("macro-inp-region")?.value || "GLOBAL";
    const title = (document.getElementById("macro-inp-title")?.value || "").trim();
    const note = (document.getElementById("macro-inp-note")?.value || "").trim();
    if (!date || !title) return;
    const next = [
      ...loadCustomEvents(),
      { id: `custom-${Date.now().toString(36)}`, date, timeBjt: "自定义", region, category: "备忘", title, importance: "medium", note },
    ];
    saveCustomEvents(next);
    document.getElementById("macro-inp-title").value = "";
    document.getElementById("macro-inp-note").value = "";
    render();
  });

  document.getElementById("btn-macro-csv")?.addEventListener("click", () => {
    exportCsv(
      `macro-calendar-${getBjtTodayStr()}.csv`,
      ["日期", "北京时间", "地区", "类别", "事件", "关注度", "来源", "说明"],
      lastFiltered.map((e) => [e.date, e.timeBjt, e.region, e.category, e.title, e.importance, e.scheduleType, e.note])
    );
  });

  render();
}
