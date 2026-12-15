/**
 * Multi-market trading clock & session state evaluator (CN / HK / US / GLOBAL 24H).
 * - Uses Intl.DateTimeFormat with IANA timezones so US DST is handled automatically.
 * - Includes 2026–2027 official exchange holidays for CN (SSE/SZSE), HK (HKEX), US (NYSE/NASDAQ).
 * - Handles US pre-market (04:00–09:30 ET), after-hours (16:00–20:00 ET), and 13:00 ET half-day closes.
 * - Exposes getTradingStatus() to separate equity polling (Tencent) from 24h FX/Gold/Oil polling (Worker).
 */

const CN_HOLIDAYS = {
  // 2026
  "2026-01-01": "元旦", "2026-01-02": "元旦",
  "2026-02-16": "春节", "2026-02-17": "春节", "2026-02-18": "春节", "2026-02-19": "春节", "2026-02-20": "春节", "2026-02-23": "春节",
  "2026-04-06": "清明节",
  "2026-05-01": "劳动节", "2026-05-04": "劳动节", "2026-05-05": "劳动节",
  "2026-06-19": "端午节",
  "2026-09-25": "中秋节",
  "2026-10-01": "国庆节", "2026-10-02": "国庆节", "2026-10-05": "国庆节", "2026-10-06": "国庆节", "2026-10-07": "国庆节",
  // 2027
  "2027-01-01": "元旦",
  "2027-02-05": "春节", "2027-02-08": "春节", "2027-02-09": "春节", "2027-02-10": "春节", "2027-02-11": "春节", "2027-02-12": "春节",
  "2027-04-05": "清明节",
  "2027-05-03": "劳动节", "2027-05-04": "劳动节", "2027-05-05": "劳动节",
  "2027-06-09": "端午节",
  "2027-09-15": "中秋节",
  "2027-10-01": "国庆节", "2027-10-04": "国庆节", "2027-10-05": "国庆节", "2027-10-06": "国庆节", "2027-10-07": "国庆节",
};

const HK_HOLIDAYS = {
  // 2026
  "2026-01-01": "元旦",
  "2026-02-17": "农历新年", "2026-02-18": "农历新年", "2026-02-19": "农历新年",
  "2026-04-03": "耶稣受难节", "2026-04-06": "清明节补假", "2026-04-07": "复活节补假",
  "2026-05-01": "劳动节", "2026-05-25": "佛诞补假",
  "2026-06-19": "端午节", "2026-07-01": "回归纪念日",
  "2026-09-28": "中秋节翌日", "2026-10-01": "国庆节", "2026-10-19": "重阳节补假",
  "2026-12-25": "圣诞节",
  // 2027
  "2027-01-01": "元旦",
  "2027-02-08": "农历新年", "2027-02-09": "农历新年",
  "2027-03-26": "耶稣受难节", "2027-03-29": "复活节", "2027-04-05": "清明节",
  "2027-05-03": "劳动节补假", "2027-05-13": "佛诞",
  "2027-06-09": "端午节", "2027-07-01": "回归纪念日",
  "2027-09-16": "中秋节翌日", "2027-10-01": "国庆节", "2027-10-08": "重阳节",
  "2027-12-27": "圣诞节补假",
};

const US_HOLIDAYS = {
  // 2026
  "2026-01-01": "新年", "2026-01-19": "马丁路德金日", "2026-02-16": "总统日",
  "2026-04-03": "耶稣受难日", "2026-05-25": "阵亡将士纪念日", "2026-06-19": "六月节",
  "2026-07-03": "独立日补休", "2026-09-07": "劳工节", "2026-11-26": "感恩节",
  "2026-12-25": "圣诞节",
  // 2027
  "2027-01-01": "新年", "2027-01-18": "马丁路德金日", "2027-02-15": "总统日",
  "2027-03-26": "耶稣受难日", "2027-05-31": "阵亡将士纪念日", "2027-06-18": "六月节补休",
  "2027-07-05": "独立日补休", "2027-09-06": "劳工节", "2027-11-25": "感恩节",
  "2027-12-24": "圣诞节补休",
};

const US_EARLY_CLOSE = new Set([
  "2026-11-27", "2026-12-24",
  "2027-07-02", "2027-11-26",
]);

const GLOBAL_CLOSED_DATES = new Set([
  "2026-01-01", "2026-12-25",
  "2027-01-01", "2027-12-25",
]);

function getPartsInTz(date, timeZone) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const second = Number(parts.second);
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    weekday: parts.weekday,
    dow: dayMap[parts.weekday] ?? 0,
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
    timeStr: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`,
    mins: hour * 60 + minute,
    isWeekend: parts.weekday === "Sat" || parts.weekday === "Sun",
  };
}

function fmtMinutes(m) {
  if (m <= 0) return "<1分";
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return h > 0 ? `${h}小时${rm}分` : `${rm}分钟`;
}

export function getMarketSessions(now = new Date()) {
  const cn = getPartsInTz(now, "Asia/Shanghai");
  const hk = getPartsInTz(now, "Asia/Hong_Kong");
  const us = getPartsInTz(now, "America/New_York");

  const evalCn = () => {
    if (cn.isWeekend) return { state: "closed", label: "周末休市", countdown: "周一 09:30 开盘", isTrading: false };
    const hol = CN_HOLIDAYS[cn.dateStr];
    if (hol) return { state: "closed", label: `休市·${hol}`, countdown: "节后首个工作日开盘", isTrading: false };
    if (cn.mins < 9 * 60 + 30) return { state: "pre", label: "盘前", countdown: `距开盘 ${fmtMinutes(9 * 60 + 30 - cn.mins)}`, isTrading: false };
    if (cn.mins < 11 * 60 + 30) return { state: "open", label: "交易中", countdown: `距午休 ${fmtMinutes(11 * 60 + 30 - cn.mins)}`, isTrading: true };
    if (cn.mins < 13 * 60) return { state: "break", label: "午间休市", countdown: `距开盘 ${fmtMinutes(13 * 60 - cn.mins)}`, isTrading: false };
    if (cn.mins < 15 * 60) return { state: "open", label: "交易中", countdown: `距收盘 ${fmtMinutes(15 * 60 - cn.mins)}`, isTrading: true };
    return { state: "closed", label: "已收盘", countdown: "下交易日 09:30", isTrading: false };
  };

  const evalHk = () => {
    if (hk.isWeekend) return { state: "closed", label: "周末休市", countdown: "周一 09:30 开盘", isTrading: false };
    const hol = HK_HOLIDAYS[hk.dateStr];
    if (hol) return { state: "closed", label: `休市·${hol}`, countdown: "节后首个工作日开盘", isTrading: false };
    if (hk.mins < 9 * 60 + 30) return { state: "pre", label: "盘前", countdown: `距开盘 ${fmtMinutes(9 * 60 + 30 - hk.mins)}`, isTrading: false };
    if (hk.mins < 12 * 60) return { state: "open", label: "交易中", countdown: `距午休 ${fmtMinutes(12 * 60 - hk.mins)}`, isTrading: true };
    if (hk.mins < 13 * 60) return { state: "break", label: "午间休市", countdown: `距开盘 ${fmtMinutes(13 * 60 - hk.mins)}`, isTrading: false };
    if (hk.mins < 16 * 60) return { state: "open", label: "交易中", countdown: `距收盘 ${fmtMinutes(16 * 60 - hk.mins)}`, isTrading: true };
    return { state: "closed", label: "已收盘", countdown: "下交易日 09:30", isTrading: false };
  };

  const evalUs = () => {
    if (us.isWeekend) return { state: "closed", label: "周末休市", countdown: "周一 09:30 ET", isTrading: false, isExtended: false };
    const hol = US_HOLIDAYS[us.dateStr];
    if (hol) return { state: "closed", label: `休市·${hol}`, countdown: "节后开盘", isTrading: false, isExtended: false };
    const isHalf = US_EARLY_CLOSE.has(us.dateStr);
    const closeMin = isHalf ? 13 * 60 : 16 * 60;
    const afterEndMin = isHalf ? 17 * 60 : 20 * 60;
    if (us.mins < 4 * 60) return { state: "closed", label: "休市", countdown: `距盘前 ${fmtMinutes(4 * 60 - us.mins)}`, isTrading: false, isExtended: false };
    if (us.mins < 9 * 60 + 30) return { state: "pre", label: "盘前交易", countdown: `距开盘 ${fmtMinutes(9 * 60 + 30 - us.mins)}`, isTrading: false, isExtended: true };
    if (us.mins < closeMin) return { state: "open", label: isHalf ? "半日市交易中" : "交易中", countdown: `距收盘 ${fmtMinutes(closeMin - us.mins)}`, isTrading: true, isExtended: false };
    if (us.mins < afterEndMin) return { state: "break", label: "盘后交易", countdown: `距结束 ${fmtMinutes(afterEndMin - us.mins)}`, isTrading: false, isExtended: true };
    return { state: "closed", label: "已收盘", countdown: "下交易日 09:30 ET", isTrading: false, isExtended: false };
  };

  // Global FX / Gold / Crude futures: Mon 06:00 BJT -> Sat 05:00 BJT continuously (except New Year & Christmas)
  const evalGlobal24h = () => {
    if (GLOBAL_CLOSED_DATES.has(cn.dateStr) || GLOBAL_CLOSED_DATES.has(us.dateStr)) {
      return { state: "closed", label: "全球休市", countdown: "节后恢复连续交易", isTrading: false };
    }
    const open =
      (cn.dow === 1 && cn.mins >= 6 * 60) ||
      (cn.dow >= 2 && cn.dow <= 5) ||
      (cn.dow === 6 && cn.mins < 5 * 60);
    if (open) {
      return { state: "open", label: "连续交易中", countdown: "至周六 05:00", isTrading: true };
    }
    return { state: "closed", label: "周末休市", countdown: "周一 06:00 恢复", isTrading: false };
  };

  return [
    { market: "CN", name: "A股 (SSE/SZSE)", tz: "UTC+8", localTime: cn.timeStr, dateStr: cn.dateStr, ...evalCn() },
    { market: "HK", name: "港股 (HKEX)", tz: "UTC+8", localTime: hk.timeStr, dateStr: hk.dateStr, ...evalHk() },
    { market: "US", name: "美股 (NYSE/NASDAQ)", tz: "ET", localTime: us.timeStr, dateStr: us.dateStr, ...evalUs() },
    { market: "GLOBAL", name: "黄金/外汇/原油", tz: "UTC+8", localTime: cn.timeStr, dateStr: cn.dateStr, ...evalGlobal24h() },
  ];
}

export function getTradingStatus(now = new Date()) {
  const sessions = getMarketSessions(now);
  const equity = sessions.some((s) => s.market !== "GLOBAL" && s.isTrading);
  const crossAsset = sessions.some((s) => s.market === "GLOBAL" && s.isTrading);
  const activeNames = sessions.filter((s) => s.isTrading).map((s) => s.market);
  return { equity, crossAsset, any: equity || crossAsset, activeNames };
}
