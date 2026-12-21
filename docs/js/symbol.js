/**
 * Global Flow Radar V11.0 — Lightweight Ticker Parser & Custom Symbol Snippet Builder
 * Extracted from explorerView.js so first-paint never pulls explorerView.js or macroView.js!
 */

/**
 * Pure ticker normalizer supporting: 600519 / 511360 / 000858.SZ / sh600519 / 00700 / 0700.HK / NVDA / BRK-B / ^GSPC
 */
export function parseAdhocSymbol(rawInput) {
  const s = String(rawInput || "").trim().toUpperCase();
  if (!s || s.length > 16 || /[^A-Z0-9._^=-]/.test(s)) return null;

  const cnMatch = s.match(/^(?:SH|SZ|BJ)?(\d{6})(?:\.(SS|SZ|BJ))?$/);
  if (cnMatch) {
    const code = cnMatch[1];
    let exch = cnMatch[2] || (s.startsWith("SH") ? "SS" : s.startsWith("SZ") ? "SZ" : s.startsWith("BJ") ? "BJ" : "");
    if (!exch) {
      if (/^[56]/.test(code)) exch = "SS";
      else if (/^(43|83|87|92)/.test(code)) exch = "BJ";
      else exch = "SZ";
    }
    const exchangeName = exch === "SS" ? "SSE" : exch === "SZ" ? "SZSE" : "BSE";
    const qtPrefix = exch === "SS" ? "sh" : exch === "SZ" ? "sz" : "bj";
    return {
      id: code,
      code,
      symbol: `${code}.${exch}`,
      qt: `${qtPrefix}${code}`,
      name: `A股标的 ${code}`,
      market: "CN",
      region: "A股",
      exchange: exchangeName,
      currency: "CNY",
    };
  }

  const hkMatch = s.match(/^(?:HK)?(\d{4,5})(?:\.HK)?$/);
  if (hkMatch) {
    const trimmed = hkMatch[1].replace(/^0+/, "") || "0";
    const yfDigits = trimmed.length <= 4 ? trimmed.padStart(4, "0") : trimmed;
    const id5 = trimmed.padStart(5, "0");
    return {
      id: id5,
      code: id5,
      symbol: `${yfDigits}.HK`,
      qt: `hk${id5}`,
      name: `港股标的 ${yfDigits}.HK`,
      market: "HK",
      region: "港股",
      exchange: "HKEX",
      currency: "HKD",
    };
  }

  if (/^[A-Z^][A-Z0-9._=-]{0,11}$/.test(s)) {
    const cleanId = s.replace(/[^A-Z0-9_-]/g, "");
    const isSimple = /^[A-Z][A-Z0-9.-]{0,5}$/.test(s);
    return {
      id: cleanId || s,
      code: s,
      symbol: s,
      qt: isSimple ? `us${s.replace(".", "")}` : "",
      name: `海外标的 ${s}`,
      market: "US",
      region: "美股/全球",
      exchange: "US",
      currency: "USD",
    };
  }
  return null;
}

export function buildCustomSymbolSnippet(parsed, displayName = "") {
  if (!parsed) return "";
  const entry = {
    id: parsed.id,
    symbol: parsed.symbol,
    name: displayName || parsed.name,
    market: parsed.market,
    region: parsed.region,
  };
  if (parsed.qt) entry.qt = parsed.qt;
  return JSON.stringify(entry, null, 2);
}
