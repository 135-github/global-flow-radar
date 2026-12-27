/**
 * Global Flow Radar — Zero-CDN Financial Technical Indicators Engine (v2)
 * All indicators compute over the full OHLCV history (before viewport slicing)
 * so long-period moving averages such as Vegas EMA(144/169/576/676) stay accurate.
 *
 * Bar format: [dateOrTimestamp, open, high, low, close, volume]
 */

export const DEFAULT_IND_PARAMS = {
  ma: [7, 25, 99],
  ema: [12, 26, 50],
  boll: [20, 2],
  super: [10, 3],
  macd: [12, 26, 9],
  rsi: [6, 12, 24],
  atr: 14,
};

export function calcSMA(values, period) {
  const n = values.length;
  const out = new Array(n).fill(null);
  if (period <= 0 || n < period) return out;
  let sum = 0;
  let valid = 0;
  for (let i = 0; i < n; i++) {
    const v = Number(values[i]);
    if (Number.isFinite(v)) {
      sum += v;
      valid++;
    }
    if (i >= period) {
      const old = Number(values[i - period]);
      if (Number.isFinite(old)) {
        sum -= old;
        valid--;
      }
    }
    if (i >= period - 1 && valid === period) {
      out[i] = sum / period;
    }
  }
  return out;
}

export function calcEMA(values, period) {
  const n = values.length;
  const out = new Array(n).fill(null);
  if (period <= 0 || n < period) return out;
  const k = 2 / (period + 1);

  // Seed with first SMA over `period` bars for textbook stability
  let sum = 0;
  for (let i = 0; i < period; i++) {
    const v = Number(values[i]);
    if (!Number.isFinite(v)) return out;
    sum += v;
  }
  let prev = sum / period;
  out[period - 1] = prev;
  for (let i = period; i < n; i++) {
    const v = Number(values[i]);
    if (!Number.isFinite(v)) {
      out[i] = prev;
      continue;
    }
    prev = v * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function calcBOLL(closes, period = 20, mult = 2) {
  const n = closes.length;
  const mid = calcSMA(closes, period);
  const upper = new Array(n).fill(null);
  const lower = new Array(n).fill(null);

  for (let i = period - 1; i < n; i++) {
    if (mid[i] == null) continue;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = closes[j] - mid[i];
      sq += diff * diff;
    }
    const std = Math.sqrt(sq / period);
    upper[i] = mid[i] + mult * std;
    lower[i] = mid[i] - mult * std;
  }
  return { mid, upper, lower };
}

/**
 * Classic Vegas Tunnel (维加斯通道):
 *  - Filter line: EMA(12)
 *  - Tunnel 1 (Primary): EMA(144) & EMA(169)
 *  - Tunnel 2 (Long-term 4x): EMA(576) & EMA(676)
 */
export function calcVegas(closes) {
  return {
    ema12: calcEMA(closes, 12),
    ema144: calcEMA(closes, 144),
    ema169: calcEMA(closes, 169),
    ema576: calcEMA(closes, 576),
    ema676: calcEMA(closes, 676),
  };
}

/**
 * Parabolic SAR (Wilder 1978, step=0.02, max=0.20)
 * Returns [{ val, bull }] per bar.
 */
export function calcSAR(bars, step = 0.02, maxStep = 0.2) {
  const n = bars.length;
  const out = new Array(n).fill(null);
  if (n < 3) return out;

  let bull = bars[1][4] >= bars[0][4];
  let af = step;
  let ep = bull ? Math.max(bars[0][2], bars[1][2]) : Math.min(bars[0][3], bars[1][3]);
  let sar = bull ? Math.min(bars[0][3], bars[1][3]) : Math.max(bars[0][2], bars[1][2]);
  out[1] = { val: sar, bull };

  for (let i = 2; i < n; i++) {
    const high = bars[i][2];
    const low = bars[i][3];
    const prevHigh = bars[i - 1][2];
    const prevLow = bars[i - 1][3];
    const prev2High = bars[i - 2][2];
    const prev2Low = bars[i - 2][3];

    let nextSar = sar + af * (ep - sar);
    if (bull) {
      nextSar = Math.min(nextSar, prevLow, prev2Low);
      if (low < nextSar) {
        bull = false;
        nextSar = ep;
        ep = low;
        af = step;
      } else if (high > ep) {
        ep = high;
        af = Math.min(maxStep, af + step);
      }
    } else {
      nextSar = Math.max(nextSar, prevHigh, prev2High);
      if (high > nextSar) {
        bull = true;
        nextSar = ep;
        ep = high;
        af = step;
      } else if (low < ep) {
        ep = low;
        af = Math.min(maxStep, af + step);
      }
    }
    sar = nextSar;
    out[i] = { val: sar, bull };
  }
  return out;
}

/**
 * Volume-Weighted Average Price (VWAP)
 * Resets at each calendar day boundary for intraday bars, or uses rolling 20-bar VWAP for daily/weekly/monthly bars.
 */
export function calcVWAP(bars, isIntraday = false) {
  const n = bars.length;
  const out = new Array(n).fill(null);
  if (!n) return out;

  if (isIntraday) {
    let curDay = "";
    let cumPV = 0;
    let cumV = 0;
    for (let i = 0; i < n; i++) {
      const [d, , h, l, c, v] = bars[i];
      const day = String(d).slice(0, 10);
      if (day !== curDay) {
        curDay = day;
        cumPV = 0;
        cumV = 0;
      }
      const vol = Number(v) || 0;
      const tp = (h + l + c) / 3;
      if (vol > 0) {
        cumPV += tp * vol;
        cumV += vol;
        out[i] = cumPV / cumV;
      } else if (cumV > 0) {
        out[i] = cumPV / cumV;
      }
    }
    return out;
  }

  // Rolling 20-bar VWAP for daily/weekly/monthly charts
  const win = 20;
  for (let i = 0; i < n; i++) {
    const start = Math.max(0, i - win + 1);
    let pv = 0;
    let vSum = 0;
    for (let j = start; j <= i; j++) {
      const vol = Number(bars[j][5]) || 0;
      if (vol > 0) {
        const tp = (bars[j][2] + bars[j][3] + bars[j][4]) / 3;
        pv += tp * vol;
        vSum += vol;
      }
    }
    if (vSum > 0) out[i] = pv / vSum;
  }
  return out;
}

export function calcMACD(closes, fast = 12, slow = 26, signal = 9) {
  const n = closes.length;
  const emaFast = calcEMA(closes, fast);
  const emaSlow = calcEMA(closes, slow);
  const dif = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (emaFast[i] != null && emaSlow[i] != null) {
      dif[i] = emaFast[i] - emaSlow[i];
    }
  }
  // Compute EMA of non-null DIF segment
  const firstIdx = dif.findIndex((v) => v != null);
  const dea = new Array(n).fill(null);
  const hist = new Array(n).fill(null);
  if (firstIdx >= 0 && n - firstIdx >= signal) {
    const sub = dif.slice(firstIdx);
    const subDea = calcEMA(sub, signal);
    for (let i = 0; i < subDea.length; i++) {
      if (subDea[i] != null) {
        const idx = firstIdx + i;
        dea[idx] = subDea[i];
        hist[idx] = (dif[idx] - subDea[i]) * 2; // Standard CN/Binance 2*(DIF-DEA)
      }
    }
  }
  return { dif, dea, hist };
}

export function calcRSI(closes, period = 14) {
  const n = closes.length;
  const out = new Array(n).fill(null);
  if (n <= period) return out;

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) avgGain += diff;
    else avgLoss += -diff;
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < n; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function calcKDJ(bars, period = 9) {
  const n = bars.length;
  const K = new Array(n).fill(null);
  const D = new Array(n).fill(null);
  const J = new Array(n).fill(null);
  if (n < period) return { K, D, J };

  let prevK = 50;
  let prevD = 50;
  for (let i = period - 1; i < n; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (bars[j][2] > hi) hi = bars[j][2];
      if (bars[j][3] < lo) lo = bars[j][3];
    }
    const rsv = hi > lo ? ((bars[i][4] - lo) / (hi - lo)) * 100 : 50;
    const curK = (2 / 3) * prevK + (1 / 3) * rsv;
    const curD = (2 / 3) * prevD + (1 / 3) * curK;
    const curJ = 3 * curK - 2 * curD;
    K[i] = curK;
    D[i] = curD;
    J[i] = curJ;
    prevK = curK;
    prevD = curD;
  }
  return { K, D, J };
}

/**
 * Wilder's Average True Range (ATR)
 */
export function calcATR(bars, period = 14) {
  const n = bars.length;
  const out = new Array(n).fill(null);
  if (n < period + 1 || period <= 0) return out;

  const tr = new Array(n).fill(0);
  tr[0] = bars[0][2] - bars[0][3];
  for (let i = 1; i < n; i++) {
    const h = bars[i][2];
    const l = bars[i][3];
    const pc = bars[i - 1][4];
    tr[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  }

  let sum = 0;
  for (let i = 1; i <= period; i++) sum += tr[i];
  let atr = sum / period;
  out[period] = atr;
  for (let i = period + 1; i < n; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i] = atr;
  }
  return out;
}

/**
 * Supertrend (SUPER, period=10, mult=3)
 * Returns [{ val, bull }] per bar.
 */
export function calcSupertrend(bars, period = 10, mult = 3) {
  const n = bars.length;
  const out = new Array(n).fill(null);
  const atr = calcATR(bars, period);
  if (n < period + 1) return out;

  const finalUp = new Array(n).fill(null);
  const finalDn = new Array(n).fill(null);
  let bull = true;

  for (let i = period; i < n; i++) {
    if (atr[i] == null) continue;
    const hl2 = (bars[i][2] + bars[i][3]) / 2;
    const basicUp = hl2 + mult * atr[i];
    const basicDn = hl2 - mult * atr[i];

    if (i === period || finalUp[i - 1] == null) {
      finalUp[i] = basicUp;
      finalDn[i] = basicDn;
      bull = bars[i][4] >= hl2;
    } else {
      const prevC = bars[i - 1][4];
      finalUp[i] = basicUp < finalUp[i - 1] || prevC > finalUp[i - 1] ? basicUp : finalUp[i - 1];
      finalDn[i] = basicDn > finalDn[i - 1] || prevC < finalDn[i - 1] ? basicDn : finalDn[i - 1];
      if (bull && bars[i][4] < finalDn[i]) bull = false;
      else if (!bull && bars[i][4] > finalUp[i]) bull = true;
    }
    out[i] = { val: bull ? finalDn[i] : finalUp[i], bull };
  }
  return out;
}

/**
 * Average Line (AVL): cumulative intraday session average of typical price (H+L+C)/3
 * (resets each trading day for intraday charts; rolling 20-bar mean for daily+ charts).
 */
export function calcAVL(bars, isIntraday = false) {
  const n = bars.length;
  const out = new Array(n).fill(null);
  if (!n) return out;
  if (isIntraday) {
    let curDay = "";
    let sum = 0;
    let cnt = 0;
    for (let i = 0; i < n; i++) {
      const day = String(bars[i][0]).slice(0, 10);
      if (day !== curDay) {
        curDay = day;
        sum = 0;
        cnt = 0;
      }
      sum += (bars[i][2] + bars[i][3] + bars[i][4]) / 3;
      cnt++;
      out[i] = sum / cnt;
    }
    return out;
  }
  const win = 20;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += (bars[i][2] + bars[i][3] + bars[i][4]) / 3;
    if (i >= win) sum -= (bars[i - win][2] + bars[i - win][3] + bars[i - win][4]) / 3;
    if (i >= win - 1) out[i] = sum / win;
  }
  return out;
}

/**
 * On-Balance Volume (OBV) + MA(10) signal line.
 */
export function calcOBV(bars, maPeriod = 10) {
  const n = bars.length;
  const obv = new Array(n).fill(null);
  if (!n) return { obv, ma: new Array(n).fill(null) };
  let acc = 0;
  obv[0] = 0;
  for (let i = 1; i < n; i++) {
    const v = Number(bars[i][5]) || 0;
    if (bars[i][4] > bars[i - 1][4]) acc += v;
    else if (bars[i][4] < bars[i - 1][4]) acc -= v;
    obv[i] = acc;
  }
  return { obv, ma: calcSMA(obv, maPeriod) };
}

/**
 * Resample 60m intraday bars into session-aligned 4-hour (4H) OHLCV bars.
 * Groups strictly within each calendar trading day first so candles NEVER stitch
 * across overnight gaps (e.g., US 7-bar day splits into [4 bars, 3 bars];
 * CN 4-bar day stays [4 bars] or [AM 2, PM 2] if split by lunch break).
 */
export function resampleTo4H(bars) {
  if (!Array.isArray(bars) || !bars.length) return [];
  const byDay = new Map();
  for (const b of bars) {
    const day = String(b[0]).slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(b);
  }

  const out = [];
  for (const dayBars of byDay.values()) {
    for (let i = 0; i < dayBars.length; i += 4) {
      const chunk = dayBars.slice(i, i + 4);
      if (!chunk.length) continue;
      const d = chunk[chunk.length - 1][0];
      const o = chunk[0][1];
      let h = -Infinity;
      let l = Infinity;
      let v = 0;
      for (const b of chunk) {
        if (b[2] > h) h = b[2];
        if (b[3] < l) l = b[3];
        v += Number(b[5]) || 0;
      }
      const c = chunk[chunk.length - 1][4];
      out.push([d, o, h, l, c, v]);
    }
  }
  return out;
}

/**
 * Compute multi-horizon return strip from daily OHLCV bars:
 * Today (1D), 7D (~5 trading days), 30D (~21d), 90D (~63d), 180D (~126d), 1Y (~252d).
 */
export function computePeriodReturns(dailyBars, livePrice = null, liveChangePct = null, priceDay = "") {
  if (!Array.isArray(dailyBars) || dailyBars.length < 2) return [];
  const barDay = String(dailyBars.at(-1)[0]).slice(0,10);
  const day = /^\d{4}-\d\d-\d\d$/.test(priceDay) && priceDay > barDay && Number(livePrice) > 0 ? priceDay : barDay;
  const lastClose = Number.isFinite(Number(livePrice)) && Number(livePrice) > 0
    ? Number(livePrice)
    : Number(dailyBars[dailyBars.length - 1][4]);

  const byCalendarDays = (days) => {
    const lastDt = new Date(`${day}T00:00:00Z`);
    const targetDt = new Date(lastDt);
    targetDt.setUTCDate(targetDt.getUTCDate() - days);
    const targetStr = targetDt.toISOString().slice(0, 10);
    // Find closest bar on or before targetStr
    let ref = null;
    for (let i = dailyBars.length - 1; i >= 0; i--) {
      if (String(dailyBars[i][0]).slice(0, 10) <= targetStr) {
        ref = Number(dailyBars[i][4]);
        break;
      }
    }
    if (!ref || ref <= 0) return null;
    return Number((((lastClose - ref) / ref) * 100).toFixed(2));
  };

  const prevClose = Number(dailyBars.at(day > barDay ? -1 : -2)[4]);
  const todayPct = liveChangePct != null && liveChangePct !== "" && Number.isFinite(Number(liveChangePct))
    ? Number(liveChangePct)
    : prevClose > 0
    ? Number((((lastClose - prevClose) / prevClose) * 100).toFixed(2))
    : null;

  return [
    { label: "今日", pct: todayPct },
    { label: "7 天", pct: byCalendarDays(7) },
    { label: "30 天", pct: byCalendarDays(30) },
    { label: "90 天", pct: byCalendarDays(90) },
    { label: "180 天", pct: byCalendarDays(180) },
    { label: "1 年", pct: byCalendarDays(365) },
  ];
}
