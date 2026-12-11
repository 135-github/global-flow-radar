/**
 * Centralized official external reference links for each instrument.
 * All links open in a new tab with rel="noopener noreferrer".
 */

export function getOfficialLinks(item) {
  if (!item) return [];
  const links = [];
  const code = String(item.code || item.id || "");
  const yf = item.symbol || (item.exchange === "SSE" ? `${code}.SS` : item.exchange === "SZSE" ? `${code}.SZ` : code);

  if (item.exchange === "SSE") {
    links.push({
      label: "上交所官方产品页",
      url: `https://www.sse.com.cn/assortment/fund/list/etfinfo/basic/index.shtml?FUNDID=${encodeURIComponent(code)}`,
    });
    links.push({
      label: "东方财富行情",
      url: `https://quote.eastmoney.com/sh${encodeURIComponent(code)}.html`,
    });
  } else if (item.exchange === "SZSE") {
    links.push({
      label: "深交所 ETF 产品列表",
      url: "https://www.szse.cn/market/products/fund/etf/",
    });
    links.push({
      label: "东方财富行情",
      url: `https://quote.eastmoney.com/sz${encodeURIComponent(code)}.html`,
    });
  } else if (item.market === "HK" && /^\d{4,5}$/.test(code)) {
    const padded = code.replace(/^0+/, "");
    links.push({
      label: "港交所 ETP 官方页",
      url: `https://www.hkex.com.hk/Market-Data/Securities-Prices/Exchange-Traded-Products/Exchange-Traded-Products-Quote?sym=${encodeURIComponent(padded)}&sc_lang=zh-HK`,
    });
    links.push({
      label: "东方财富港股",
      url: `https://quote.eastmoney.com/hk/${encodeURIComponent(code.padStart(5, "0"))}.html`,
    });
  } else if (item.market === "CN" && /^\d{6}$/.test(code)) {
    const prefix = code.startsWith("3") || code.startsWith("0") ? "sz" : "sh";
    links.push({
      label: "东方财富指数页",
      url: `https://quote.eastmoney.com/${prefix}${encodeURIComponent(code)}.html`,
    });
  }

  if (yf) {
    links.push({
      label: "Yahoo Finance",
      url: `https://finance.yahoo.com/quote/${encodeURIComponent(yf)}/`,
    });
  }

  if (item.market === "US" && /^[A-Z]{2,5}$/.test(code)) {
    links.push({
      label: "ETFdb / 美股详情",
      url: `https://stockanalysis.com/etf/${encodeURIComponent(code.toLowerCase())}/`,
    });
  }

  return links;
}
