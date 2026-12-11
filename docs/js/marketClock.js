/**
 * Multi-market trading clock & session state evaluator (CN / HK / US).
 * Uses Intl.DateTimeFormat with IANA timezones so US DST is handled automatically.
 */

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
  return {
    weekday: parts.weekday,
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
    if (cn.mins < 9 * 60 + 30) return { state: "pre", label: "盘前", countdown: `距开盘 ${fmtMinutes(9 * 60 + 30 - cn.mins)}`, isTrading: false };
    if (cn.mins < 11 * 60 + 30) return { state: "open", label: "交易中", countdown: `距午休 ${fmtMinutes(11 * 60 + 30 - cn.mins)}`, isTrading: true };
    if (cn.mins < 13 * 60) return { state: "break", label: "午间休市", countdown: `距开盘 ${fmtMinutes(13 * 60 - cn.mins)}`, isTrading: false };
    if (cn.mins < 15 * 60) return { state: "open", label: "交易中", countdown: `距收盘 ${fmtMinutes(15 * 60 - cn.mins)}`, isTrading: true };
    return { state: "closed", label: "已收盘", countdown: "下交易日 09:30", isTrading: false };
  };

  const evalHk = () => {
    if (hk.isWeekend) return { state: "closed", label: "周末休市", countdown: "周一 09:30 开盘", isTrading: false };
    if (hk.mins < 9 * 60 + 30) return { state: "pre", label: "盘前", countdown: `距开盘 ${fmtMinutes(9 * 60 + 30 - hk.mins)}`, isTrading: false };
    if (hk.mins < 12 * 60) return { state: "open", label: "交易中", countdown: `距午休 ${fmtMinutes(12 * 60 - hk.mins)}`, isTrading: true };
    if (hk.mins < 13 * 60) return { state: "break", label: "午间休市", countdown: `距开盘 ${fmtMinutes(13 * 60 - hk.mins)}`, isTrading: false };
    if (hk.mins < 16 * 60) return { state: "open", label: "交易中", countdown: `距收盘 ${fmtMinutes(16 * 60 - hk.mins)}`, isTrading: true };
    return { state: "closed", label: "已收盘", countdown: "下交易日 09:30", isTrading: false };
  };

  const evalUs = () => {
    if (us.isWeekend) return { state: "closed", label: "周末休市", countdown: "周一 09:30 ET", isTrading: false };
    if (us.mins < 9 * 60 + 30) return { state: "pre", label: "盘前", countdown: `距开盘 ${fmtMinutes(9 * 60 + 30 - us.mins)}`, isTrading: false };
    if (us.mins < 16 * 60) return { state: "open", label: "交易中", countdown: `距收盘 ${fmtMinutes(16 * 60 - us.mins)}`, isTrading: true };
    return { state: "closed", label: "已收盘", countdown: "下交易日 09:30 ET", isTrading: false };
  };

  return [
    { market: "CN", name: "A 股 (SSE/SZSE)", tz: "UTC+8", localTime: cn.timeStr, dateStr: cn.dateStr, ...evalCn() },
    { market: "HK", name: "港股 (HKEX)", tz: "UTC+8", localTime: hk.timeStr, dateStr: hk.dateStr, ...evalHk() },
    { market: "US", name: "美股 (NYSE/NASDAQ)", tz: "ET", localTime: us.timeStr, dateStr: us.dateStr, ...evalUs() },
  ];
}
