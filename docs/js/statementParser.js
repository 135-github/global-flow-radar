/**
 * Global Flow Radar V17.0 — Zero-Upload Local Broker & Mutual Fund Statement Parser
 * Pure deterministic, zero-DOM parser running 100% inside the browser:
 *  - Auto-detects Chinese broker trade statements (交割单 CSV/TSV), OTC mutual fund statements (公募对账单),
 *    and Global Flow Radar native CSV exports
 *  - Normalizes dates, Chinese/English column headers, trade types, asset categories & fee schedules
 *  - Fingerprints every row against existing FIFO ledger entries to guarantee zero duplicate imports
 */

import { sanitizeTransaction } from "./wealthOs.js";

export const SAMPLE_BROKER_STATEMENT = [
  "成交日期,证券代码,证券名称,买卖标志,成交数量,成交均价,佣金,印花税,备注",
  "2026-03-18,510300,华泰柏瑞沪深300ETF,证券买入,2000,3.96,2.38,0,一季度定投",
  "2026-06-22,511360,海富通短融ETF,证券买入,200,113.80,0,0,现金安全垫",
  "2026-09-15,518880,华安黄金ETF,证券买入,1000,10.12,3.04,0,黄金避险底仓",
  "2026-11-04,012345,示例纯债债券A,申购确认,10000,1.1520,10.00,0,场外定投",
  "2026-11-28,012345,示例纯债债券A,红利再投资,142.50,1.1560,0,0,季度分红再投",
].join("\n");

function splitDelimitedLine(line, sep) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQ = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === sep) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeDateStr(raw) {
  const s = String(raw || "").trim().replace(/[./年]/g, "-").replace(/月/g, "-").replace(/日/g, "");
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(s.replace(/\D/g, ""));
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

function parseCleanNum(raw) {
  const cleaned = String(raw ?? "").replace(/[,¥￥$%\s]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function inferType(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "buy";
  if (s.includes("再投") || s.includes("红股") || s.includes("reinvest")) return "reinvest";
  if (s.includes("分红") || s.includes("派息") || s.includes("dividend")) return "dividend";
  if (s.includes("卖") || s.includes("赎回") || s.includes("sell")) return "sell";
  return "buy";
}

function inferCategoryAndSchedule(symbol, name, rawCat = "") {
  const sym = String(symbol || "").trim().toUpperCase();
  const n = String(name || "");
  const c = String(rawCat || "");

  let category = "other";
  if (c.includes("短债") || ["511360", "SHY", "511990"].includes(sym) || n.includes("短融") || n.includes("短债")) {
    category = "bond_short";
  } else if (c.includes("中长") || c.includes("纯债") || ["511010", "511090", "511260", "511520", "511380", "IEF", "TLT", "TIP"].includes(sym) || n.includes("国债") || n.includes("纯债") || n.includes("政金债")) {
    category = "bond_mid";
  } else if (c.includes("黄金") || ["518880", "GLD", "IAU", "SLV"].includes(sym) || n.includes("黄金") || n.includes("白银")) {
    category = "gold";
  } else if (c.includes("海外") || ["SPY", "QQQ", "513100", "513500", "513520", "513030", "VOO", "IVV"].includes(sym) || n.includes("标普") || n.includes("纳指") || n.includes("日经") || n.includes("德国")) {
    category = "us_eq";
  } else if (c.includes("境内") || c.includes("权益") || /^(510|512|588|159|515|513050|513130|513630)/.test(sym) || n.includes("300") || n.includes("500") || n.includes("红利") || n.includes("ETF")) {
    category = "cn_eq";
  } else if (c.includes("现金") || c.includes("货币") || n.includes("货币")) {
    category = "cash";
  }

  const isExchangeEtf =
    (/^\d{6}$/.test(sym) && (sym.startsWith("51") || sym.startsWith("15") || sym.startsWith("58"))) ||
    /^[A-Z]{2,5}$/.test(sym);

  const scheduleId =
    category === "cash"
      ? "cash_free"
      : isExchangeEtf
      ? "etf_exchange"
      : n.includes("C") || n.includes("c")
      ? "fund_c"
      : category === "bond_short"
      ? "bond_short"
      : "bond_a";

  const currency = /^[A-Z]{2,5}$/.test(sym) ? "USD" : /^\d{4,5}$/.test(sym) ? "HKD" : "CNY";
  return { category, scheduleId, currency };
}

const COL_ALIASES = {
  date: ["成交日期", "交易日期", "确认日期", "日期", "发生日期", "date"],
  symbol: ["证券代码", "基金代码", "代码", "标的代码", "symbol", "ticker", "code"],
  name: ["证券名称", "基金名称", "名称", "标的名称", "name"],
  type: ["买卖标志", "业务类型", "业务名称", "类型", "操作", "方向", "type", "action"],
  shares: ["成交数量", "确认份额", "发生份额", "份额", "数量", "shares", "qty", "quantity"],
  price: ["成交均价", "成交价格", "确认净值", "单位净值", "单价", "净值", "price", "nav"],
  amount: ["成交金额", "确认金额", "发生金额", "金额", "amount"],
  fee: ["手续费", "佣金", "费用", "总费用", "fee", "commission"],
  tax: ["印花税", "过户费", "其他费", "tax"],
  category: ["分类", "资产分类", "大类", "category"],
  currency: ["币种", "currency"],
  note: ["备注", "摘要", "说明", "note"],
};

function detectColumnMap(headers) {
  const norm = headers.map((h) => String(h || "").replace(/^\uFEFF/, "").trim().toLowerCase());
  const map = {};
  for (const [field, aliases] of Object.entries(COL_ALIASES)) {
    const idx = norm.findIndex((h) => aliases.some((a) => h === a.toLowerCase() || h.includes(a.toLowerCase())));
    if (idx >= 0) map[field] = idx;
  }
  return map;
}

export function txFingerprint(tx) {
  const sym = String(tx?.symbol || tx?.assetKey || "").trim().toUpperCase();
  return `${tx?.date || ""}|${tx?.type || ""}|${sym}|${Number(tx?.shares || 0).toFixed(2)}|${Number(tx?.unitPrice || 0).toFixed(4)}`;
}

/**
 * Parse raw broker/fund CSV or TSV statement text purely locally into validated FIFO transactions.
 */
export function parseBrokerStatement(rawText) {
  const text = String(rawText || "").replace(/^\uFEFF/, "").trim();
  if (!text) {
    return { formatLabel: "空文本", transactions: [], skipped: 0, errors: ["请粘贴或上传 CSV/TSV 对账单内容"] };
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    return { formatLabel: "行数不足", transactions: [], skipped: lines.length, errors: ["至少需要 1 行表头与 1 行交易记录"] };
  }

  // Auto-detect delimiter & real header row (skipping broker title/export preamble lines)
  let headerIdx = -1;
  let sep = ",";
  let colMap = {};

  for (let i = 0; i < Math.min(10, lines.length - 1); i++) {
    const candSep = lines[i].includes("\t") ? "\t" : lines[i].includes(";") && !lines[i].includes(",") ? ";" : ",";
    const cols = splitDelimitedLine(lines[i], candSep);
    const cmap = detectColumnMap(cols);
    if (cmap.date != null && (cmap.symbol != null || cmap.name != null) && (cmap.shares != null || cmap.amount != null)) {
      headerIdx = i;
      sep = candSep;
      colMap = cmap;
      break;
    }
  }

  if (headerIdx < 0) {
    return {
      formatLabel: "未识别表头",
      transactions: [],
      skipped: lines.length,
      errors: ["未识别到标准日期/代码/份额列，请确认包含「日期」「代码/名称」「份额/数量」「单价/净值」列"],
    };
  }

  const rawHeaderLine = lines[headerIdx];
  const formatLabel = rawHeaderLine.includes("证券代码") || rawHeaderLine.includes("买卖标志")
    ? "券商场内交割单"
    : rawHeaderLine.includes("确认日期") || rawHeaderLine.includes("确认份额")
    ? "公募基金对账单"
    : "标准交易流水 CSV";

  const transactions = [];
  const errors = [];
  let skipped = 0;

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = splitDelimitedLine(lines[i], sep);
    const date = normalizeDateStr(cols[colMap.date]);
    if (!date) {
      skipped += 1;
      continue;
    }
    const rawSym = colMap.symbol != null ? cols[colMap.symbol].replace(/^['`]/, "").trim() : "";
    const rawName = colMap.name != null ? cols[colMap.name].trim() : rawSym;
    const type = colMap.type != null ? inferType(cols[colMap.type]) : "buy";
    let shares = colMap.shares != null ? Math.abs(parseCleanNum(cols[colMap.shares])) : NaN;
    let price = colMap.price != null ? Math.abs(parseCleanNum(cols[colMap.price])) : NaN;
    const amount = colMap.amount != null ? Math.abs(parseCleanNum(cols[colMap.amount])) : NaN;

    if ((!Number.isFinite(price) || price <= 0) && Number.isFinite(shares) && shares > 0 && Number.isFinite(amount) && amount > 0) {
      price = amount / shares;
    }
    if ((!Number.isFinite(shares) || shares <= 0) && Number.isFinite(price) && price > 0 && Number.isFinite(amount) && amount > 0) {
      shares = amount / price;
    }
    if (type !== "dividend" && (!Number.isFinite(shares) || shares <= 0 || !Number.isFinite(price) || price <= 0)) {
      skipped += 1;
      errors.push(`第 ${i + 1} 行缺少有效份额或单价，已跳过`);
      continue;
    }
    if (type === "dividend" && (!Number.isFinite(price) || price <= 0)) {
      if (Number.isFinite(amount) && amount > 0) {
        price = amount;
        shares = 0;
      } else {
        skipped += 1;
        continue;
      }
    }

    const fee1 = colMap.fee != null ? Math.max(0, parseCleanNum(cols[colMap.fee]) || 0) : 0;
    const fee2 = colMap.tax != null ? Math.max(0, parseCleanNum(cols[colMap.tax]) || 0) : 0;
    const rawCat = colMap.category != null ? cols[colMap.category] : "";
    const inferred = inferCategoryAndSchedule(rawSym, rawName, rawCat);
    const currency = colMap.currency != null && ["CNY", "USD", "HKD"].includes(cols[colMap.currency].toUpperCase())
      ? cols[colMap.currency].toUpperCase()
      : inferred.currency;
    const note = colMap.note != null ? cols[colMap.note] : `本地账单导入 (${formatLabel})`;

    transactions.push(
      sanitizeTransaction(
        {
          date,
          type,
          symbol: rawSym.toUpperCase(),
          name: rawName || rawSym || "导入标的",
          category: inferred.category,
          currency,
          shares: Math.round((shares || 0) * 10000) / 10000,
          unitPrice: Math.round((price || 0) * 10000) / 10000,
          fee: Math.round((fee1 + fee2) * 100) / 100,
          scheduleId: inferred.scheduleId,
          note,
        },
        transactions.length
      )
    );
  }

  return { formatLabel, transactions, skipped, errors };
}

/**
 * Filter parsed transactions against existing FIFO lots to prevent duplicate imports.
 */
export function dedupeParsedTransactions(parsedList, existingLots = []) {
  const seen = new Set((Array.isArray(existingLots) ? existingLots : []).map(txFingerprint));
  const unique = [];
  let duplicateCount = 0;
  for (const tx of parsedList || []) {
    const fp = txFingerprint(tx);
    if (seen.has(fp)) {
      duplicateCount += 1;
    } else {
      seen.add(fp);
      unique.push(tx);
    }
  }
  return { unique, duplicateCount };
}
