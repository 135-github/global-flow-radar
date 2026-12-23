/**
 * Global Flow Radar V13.0 — 15-Year Columnar History Decoder (`gfr-col-v1`)
 * Zero-dependency browser/Node decoder mirroring `scripts/engines/columnar_history.py`.
 * Decodes 3,750+ daily OHLCV bars in <2ms using UTC day arithmetic (DST-safe).
 */

const DAY_MS = 86400000;

function parseIsoUtcMs(ds) {
  const m = String(ds || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatUtcIso(ms) {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Decode a compact `gfr-col-v1` columnar shard back into `[[date, o, h, l, c, v], ...]` rows.
 */
export function decodeColumnarBars(shard) {
  if (!shard || !shard.d0 || !Array.isArray(shard.c) || !shard.c.length) return [];
  const baseMs = parseIsoUtcMs(shard.d0);
  if (!Number.isFinite(baseMs)) return [];

  const scale = Number(shard.scale) > 0 ? Number(shard.scale) : 100;
  const dec = scale >= 1000 ? 3 : 2;
  const factor = 10 ** dec;
  const roundP = (v) => Math.round((v / scale) * factor) / factor;

  const dt = shard.dt || [];
  const cDelta = shard.c;
  const oOff = shard.o || [];
  const hOff = shard.h || [];
  const lOff = shard.l || [];
  const vol = shard.vol || [];

  const n = cDelta.length;
  const out = new Array(n);
  let curMs = baseMs;
  let curC = 0;

  for (let i = 0; i < n; i++) {
    if (i > 0) curMs += (Number(dt[i]) || 0) * DAY_MS;
    curC = i === 0 ? Number(cDelta[0]) : curC + Number(cDelta[i]);
    const oInt = curC + (Number(oOff[i]) || 0);
    const bodyHi = oInt > curC ? oInt : curC;
    const bodyLo = oInt < curC ? oInt : curC;
    const hInt = bodyHi + (Number(hOff[i]) || 0);
    const lInt = bodyLo - (Number(lOff[i]) || 0);
    const vInt = i < vol.length ? Number(vol[i]) || 0 : 0;
    out[i] = [formatUtcIso(curMs), roundP(oInt), roundP(hInt), roundP(lInt), roundP(curC), vInt];
  }
  return out;
}

/**
 * Summarize official dividend / distribution events from a columnar shard.
 */
export function summarizeDividends(divs, refPrice = null, refDateIso = null) {
  const list = Array.isArray(divs) ? divs.filter((x) => Array.isArray(x) && x.length >= 2 && Number(x[1]) > 0) : [];
  if (!list.length) {
    return { count: 0, ttmSum: 0, ttmYieldPct: null, recent: [] };
  }
  const latestDate = refDateIso || list[list.length - 1][0];
  const cutoffMs = parseIsoUtcMs(latestDate) - 365 * DAY_MS;
  let ttmSum = 0;
  for (const [d, amt] of list) {
    const ms = parseIsoUtcMs(d);
    if (Number.isFinite(ms) && ms >= cutoffMs) ttmSum += Number(amt);
  }
  const px = Number(refPrice);
  const ttmYieldPct = px > 0 && ttmSum > 0 ? Math.round((ttmSum / px) * 10000) / 100 : null;
  return {
    count: list.length,
    ttmSum: Math.round(ttmSum * 10000) / 10000,
    ttmYieldPct,
    recent: list.slice(-6).reverse(),
  };
}
