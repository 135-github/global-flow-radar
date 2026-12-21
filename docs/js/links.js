/**
 * Centralized authoritative official reference links & institutional directory.
 * Automatically resolves exchange, regulator, central-bank, and reference URLs for both
 * built-in ETFs/indices/macro assets and future custom A-share / HK / US stocks.
 * All links open in a new tab with rel="noopener noreferrer".
 */

const KNOWN_HK_ETPS = new Set(["2800", "2828", "3033", "3067", "3110", "3032", "2840"]);
const KNOWN_US_ETFS = new Set(["SPY", "QQQ", "GLD", "TLT", "IVV", "VOO", "VTI", "IEF", "SHY", "SLV", "USO", "IWM", "DIA", "SCHD"]);
const KNOWN_NYSE_ARCA = new Set(["SPY", "GLD", "IVV", "VOO", "VTI", "SLV", "USO", "IWM", "DIA", "SCHD"]);

export const AUTHORITATIVE_INSTITUTIONS = [
  {
    group: "证券交易所与法定信息披露",
    items: [
      { name: "上海证券交易所 (SSE)", role: "沪市 ETF 份额规模与上市公司公告", url: "https://www.sse.com.cn/market/funddata/volumn/etfvolumn/" },
      { name: "深圳证券交易所 (SZSE)", role: "深市 ETF 每日基金规模统计与列表", url: "https://fund.szse.cn/market/fundscale/index.html" },
      { name: "北京证券交易所 (BSE)", role: "北交所上市公司信息披露", url: "https://www.bse.cn/nq/listedcompany.html" },
      { name: "巨潮资讯网 (CNINFO)", role: "中国证监会指定法定信息披露平台", url: "https://www.cninfo.com.cn/new/index" },
      { name: "香港交易所 (HKEX)", role: "港股及 ETP 实时报价与港股通数据", url: "https://www.hkex.com.hk/?sc_lang=zh-HK" },
      { name: "港交所披露易 (HKEXnews)", role: "港股及 ETF 法定公告与财报检索", url: "https://www1.hkexnews.hk/search/titlesearch.xhtml?lang=zh" },
      { name: "纽约证券交易所 (NYSE)", role: "上市证券目录", url: "https://www.nyse.com/listings_directory/stock" },
      { name: "美国 SEC EDGAR", role: "美股 10-K/10-Q/13F 与 ETF N-PORT 法定申报", url: "https://www.sec.gov/edgar/search/" },
      { name: "Nasdaq 官网", role: "美国主要交易所官方行情与挂牌名录", url: "https://www.nasdaq.com/market-activity" },
    ],
  },
  {
    group: "央行、主权利率与外汇",
    items: [
      { name: "中债信息网 (ChinaBond)", role: "中国国债收益率曲线官方估值", url: "https://yield.chinabond.com.cn/" },
      { name: "中国外汇交易中心 (CFETS)", role: "人民币汇率中间价与 LPR 官方发布", url: "https://www.chinamoney.com.cn/chinese/bkccpr/" },
      { name: "中国人民银行 (PBOC)", role: "货币政策、降准降息与社融统计", url: "https://www.pbc.gov.cn/" },
      { name: "香港金融管理局 (HKMA)", role: "联系汇率制度与港元基准利率", url: "https://www.hkma.gov.hk/gb_chi/" },
      { name: "美国财政部 (U.S. Treasury)", role: "每日名义与 TIPS 实际收益率曲线官方 CSV", url: "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve" },
      { name: "美国财政部 Fiscal Data (DTS)", role: "财政部一般账户 TGA 每日现金余额官方 API", url: "https://fiscaldata.treasury.gov/datasets/daily-treasury-statement/operating-cash-balance" },
      { name: "纽约联储 (NY Fed Markets)", role: "SOMA 证券持仓、ON RRP 逆回购与 SOFR / EFFR 基准利率", url: "https://markets.newyorkfed.org/" },
      { name: "美联储 (Federal Reserve)", role: "FOMC 议息日程与利率决议声明", url: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm" },
      { name: "圣路易斯联储 (FRED)", role: "官方宏观经济、汇率与利率时间序列", url: "https://fred.stlouisfed.org/" },
      { name: "全国银行间同业拆借中心 (SHIBOR)", role: "SHIBOR 同业拆放利率与 LPR 报价基准", url: "https://www.shibor.org/" },
    ],
  },
  {
    group: "官方统计、指数编制与大宗商品",
    items: [
      { name: "美国经济分析局 (BEA)", role: "GDP 与个人消费支出", url: "https://www.bea.gov/" },
      { name: "国家外汇管理局", role: "跨境收支与外汇储备", url: "https://www.safe.gov.cn/" },
      { name: "国家统计局 (NBS)", role: "中国 CPI / PPI / PMI / GDP 官方发布", url: "https://www.stats.gov.cn/" },
      { name: "美国劳工统计局 (BLS)", role: "美国 CPI 通胀与非农就业官方排期", url: "https://www.bls.gov/schedule/news_release/cpi.htm" },
      { name: "中证指数有限公司 (CSI)", role: "沪深300 / 中证A500 / 红利低波编制规则", url: "https://www.csindex.com.cn/" },
      { name: "恒生指数有限公司 (HSI)", role: "恒生指数 / 恒生科技指数官方资料", url: "https://www.hsi.com.hk/schi" },
      { name: "上海黄金交易所 (SGE)", role: "Au99.99 现货黄金官方基准价", url: "https://www.sge.com.cn/" },
      { name: "美国能源信息署 (EIA)", role: "布伦特/WTI 现货原油与库存统计", url: "https://www.eia.gov/dnav/pet/pet_pri_spt_s1_d.htm" },
      { name: "美国商品期货交易委员会 (CFTC COT)", role: "每周官方期货机构持仓报告 (TFF 与 Disaggregated)", url: "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm" },
      { name: "芝加哥期权交易所 (CBOE)", role: "VIX 波动率指数官方页面", url: "https://www.cboe.com/tradable_products/vix/" },
    ],
  },
];

export const BOND_OFFICIAL_LINKS = [
  { label: "中债信息网收益率曲线", url: "https://yield.chinabond.com.cn/", tier: "authority" },
  { label: "美国财政部每日曲线", url: "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve", tier: "authority" },
  { label: "美联储 FRED (DGS10)", url: "https://fred.stlouisfed.org/series/DGS10", tier: "authority" },
  { label: "中国外汇交易中心 (CFETS)", url: "https://www.chinamoney.com.cn/chinese/bklpr/", tier: "authority" },
  { label: "中国人民银行", url: "https://www.pbc.gov.cn/", tier: "authority" },
];

export function getOfficialLinks(item) {
  if (!item) return [];
  const links = [];
  const code = String(item.code || item.id || "").trim();
  const upper = code.toUpperCase();
  const sym = String(item.symbol || "");
  const isSixDigit = /^\d{6}$/.test(code);
  const exchange = item.exchange || (sym.endsWith(".SS") ? "SSE" : sym.endsWith(".SZ") ? "SZSE" : sym.endsWith(".BJ") ? "BSE" : "");
  const isCnEtf = isSixDigit && /^(51|56|58|15|16)\d{4}$/.test(code);
  const isCnIndex = isSixDigit && (code === "000001" && exchange === "SSE" || code === "399001" && exchange === "SZSE" || item.region === "A股" && (code.startsWith("000") && exchange === "SSE" || code.startsWith("399")));
  const isCnStock = isSixDigit && !isCnEtf && !isCnIndex;
  const yf = sym || (exchange === "SSE" ? `${code}.SS` : exchange === "SZSE" ? `${code}.SZ` : exchange === "BSE" ? `${code}.BJ` : code);

  if (exchange === "SSE" && isCnEtf) {
    links.push({ label: "上交所官网产品页", url: `https://www.sse.com.cn/assortment/fund/list/etfinfo/basic/index.shtml?FUNDID=${encodeURIComponent(code)}`, tier: "authority" });
    links.push({ label: "上交所 ETF 份额规模", url: "https://www.sse.com.cn/market/funddata/volumn/etfvolumn/", tier: "authority" });
    links.push({ label: "巨潮资讯法定公告", url: `https://www.cninfo.com.cn/new/fulltextSearch?notautosubmit=&keyWord=${encodeURIComponent(code)}`, tier: "authority" });
    if (code === "518880") {
      links.push({ label: "上海黄金交易所", url: "https://www.sge.com.cn/", tier: "authority" });
    } else if (/中证|沪深|上证|科创|红利/.test(String(item.index_tracked || ""))) {
      links.push({ label: "中证指数官网", url: "https://www.csindex.com.cn/", tier: "authority" });
    }
    links.push({ label: "天天基金净值参考", url: `https://fundf10.eastmoney.com/jjjz_${encodeURIComponent(code)}.html`, tier: "reference" });
    links.push({ label: "东方财富行情", url: `https://quote.eastmoney.com/sh${encodeURIComponent(code)}.html`, tier: "reference" });
  } else if (exchange === "SZSE" && isCnEtf) {
    links.push({ label: "深交所 ETF 公告详情", url: `https://www.szse.cn/disclosure/fund/etf/index.html?stock=${encodeURIComponent(code)}`, tier: "authority" });
    links.push({ label: "深交所每日基金规模", url: "https://fund.szse.cn/market/fundscale/index.html", tier: "authority" });
    links.push({ label: "巨潮资讯法定公告", url: `https://www.cninfo.com.cn/new/fulltextSearch?notautosubmit=&keyWord=${encodeURIComponent(code)}`, tier: "authority" });
    links.push({ label: "天天基金净值参考", url: `https://fundf10.eastmoney.com/jjjz_${encodeURIComponent(code)}.html`, tier: "reference" });
    links.push({ label: "东方财富行情", url: `https://quote.eastmoney.com/sz${encodeURIComponent(code)}.html`, tier: "reference" });
  } else if (isCnStock) {
    if (exchange === "SSE" || code.startsWith("6")) {
      links.push({ label: "上交所公司信息页", url: `https://www.sse.com.cn/assortment/stock/list/info/company/index.shtml?COMPANY_CODE=${encodeURIComponent(code)}`, tier: "authority" });
    } else if (exchange === "BSE" || /^(43|83|87|92)/.test(code)) {
      links.push({ label: "北交所上市公司页", url: "https://www.bse.cn/nq/listedcompany.html", tier: "authority" });
    } else {
      links.push({ label: "深交所公司信息页", url: `https://www.szse.cn/certificate/individual/index.html?code=${encodeURIComponent(code)}`, tier: "authority" });
    }
    links.push({ label: "巨潮资讯法定公告", url: `https://www.cninfo.com.cn/new/fulltextSearch?notautosubmit=&keyWord=${encodeURIComponent(code)}`, tier: "authority" });
    const pfx = code.startsWith("6") ? "sh" : /^(43|83|87|92)/.test(code) ? "bj" : "sz";
    links.push({ label: "东方财富个股行情", url: `https://quote.eastmoney.com/${pfx}${encodeURIComponent(code)}.html`, tier: "reference" });
  } else if (isCnIndex) {
    if (code.startsWith("399")) {
      links.push({ label: "深交所指数行情", url: "https://www.szse.cn/market/index.html", tier: "authority" });
    } else {
      links.push({ label: "上交所 / 中证指数", url: "https://www.csindex.com.cn/", tier: "authority" });
    }
    const pfx = code.startsWith("399") ? "sz" : "sh";
    links.push({ label: "东方财富指数页", url: `https://quote.eastmoney.com/${pfx}${encodeURIComponent(code)}.html`, tier: "reference" });
  } else if (upper === "HSI") {
    links.push({ label: "恒生指数公司官网", url: "https://www.hsi.com.hk/schi", tier: "authority" });
    links.push({ label: "港交所市场数据", url: "https://www.hkex.com.hk/?sc_lang=zh-HK", tier: "authority" });
  } else if ((item.market === "HK" || sym.endsWith(".HK")) && /^\d{4,5}$/.test(code)) {
    const trimmed = code.replace(/^0+/, "");
    const isEtp = KNOWN_HK_ETPS.has(trimmed);
    links.push({
      label: isEtp ? "港交所 ETP 官方页" : "港交所证券官方页",
      url: isEtp
        ? `https://www.hkex.com.hk/Market-Data/Securities-Prices/Exchange-Traded-Products/Exchange-Traded-Products-Quote?sym=${encodeURIComponent(trimmed)}&sc_lang=zh-HK`
        : `https://www.hkex.com.hk/Market-Data/Securities-Prices/Equities/Equities-Quote?sym=${encodeURIComponent(trimmed)}&sc_lang=zh-HK`,
      tier: "authority",
    });
    links.push({ label: "港交所披露易公告", url: "https://www1.hkexnews.hk/search/titlesearch.xhtml?lang=zh", tier: "authority" });
    links.push({ label: "东方财富港股", url: `https://quote.eastmoney.com/hk/${encodeURIComponent(code.padStart(5, "0"))}.html`, tier: "reference" });
  } else if (upper === "USDCNY") {
    links.push({ label: "中国外汇交易中心中间价", url: "https://www.chinamoney.com.cn/chinese/bkccpr/", tier: "authority" });
    links.push({ label: "美联储 FRED (DEXCHUS)", url: "https://fred.stlouisfed.org/series/DEXCHUS", tier: "authority" });
  } else if (upper === "USDHKD") {
    links.push({ label: "香港金管局 (HKMA)", url: "https://www.hkma.gov.hk/gb_chi/", tier: "authority" });
    links.push({ label: "美联储 FRED (DEXHKUS)", url: "https://fred.stlouisfed.org/series/DEXHKUS", tier: "authority" });
  } else if (upper === "DXY") {
    links.push({ label: "ICE 美元指数官网", url: "https://www.ice.com/products/194/US-Dollar-Index-Futures", tier: "authority" });
    links.push({ label: "美联储 FRED (贸易加权)", url: "https://fred.stlouisfed.org/series/DTWEXBGS", tier: "authority" });
  } else if (upper === "VIX") {
    links.push({ label: "CBOE VIX 官方页", url: "https://www.cboe.com/tradable_products/vix/", tier: "authority" });
    links.push({ label: "美联储 FRED (VIXCLS)", url: "https://fred.stlouisfed.org/series/VIXCLS", tier: "authority" });
  } else if (upper === "BRENT") {
    links.push({ label: "美国能源信息署 (EIA)", url: "https://www.eia.gov/dnav/pet/pet_pri_spt_s1_d.htm", tier: "authority" });
    links.push({ label: "美联储 FRED (DCOILBRENTEU)", url: "https://fred.stlouisfed.org/series/DCOILBRENTEU", tier: "authority" });
  } else if (upper === "DJI") {
    links.push({ label: "标普道琼斯指数官网", url: "https://www.spglobal.com/spdji/en/indices/equity/dow-jones-industrial-average/", tier: "authority" });
  } else if (item.market === "US" && /^[A-Z][A-Z0-9.-]{0,5}$/.test(upper)) {
    const lc = upper.toLowerCase();
    const isUsEtf = KNOWN_US_ETFS.has(upper) || /ETF/i.test(String(item.name || ""));
    links.push({ label: "SEC EDGAR 法定申报", url: `https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(upper)}`, tier: "authority" });
    if (KNOWN_NYSE_ARCA.has(upper)) {
      links.push({ label: "NYSE Arca 官方行情", url: `https://www.nyse.com/quote/ARCX:${encodeURIComponent(upper)}`, tier: "authority" });
    }
    links.push({
      label: isUsEtf ? "Nasdaq ETF 官方页" : "Nasdaq 股票官方页",
      url: `https://www.nasdaq.com/market-activity/${isUsEtf ? "etf" : "stocks"}/${encodeURIComponent(lc)}`,
      tier: "authority",
    });
    if (upper === "TLT") {
      links.push({ label: "美国财政部收益率曲线", url: "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve", tier: "authority" });
    }
    if (upper === "GLD") {
      links.push({ label: "世界黄金协会 (SPDR GLD)", url: "https://www.spdrgoldshares.com/", tier: "authority" });
    }
    links.push({ label: "StockAnalysis 概览", url: `https://stockanalysis.com/${isUsEtf ? "etf" : "stocks"}/${encodeURIComponent(lc)}/`, tier: "reference" });
  }

  if (yf) {
    links.push({ label: "Yahoo Finance", url: `https://finance.yahoo.com/quote/${encodeURIComponent(yf)}/`, tier: "reference" });
  }

  return links;
}
