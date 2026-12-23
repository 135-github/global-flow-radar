/**
 * Global Flow Radar V9.0 — Private Wealth OS Interactive View
 * Renders 4 zero-server, 100% browser-local privacy-first panels inside #panel-calc:
 *  1. #sec-v9-fifo    : Multi-lot FIFO Transaction Ledger, XIRR & Lowest-Fee Withdrawal Radar
 *  2. #sec-v9-ips     : Asset-Class & Currency X-Ray + User-Defined IPS Guardrail Checklist
 *  3. #sec-v9-journal : Market-Snapshot-Sealed Decision Journal
 *  4. #sec-v9-vault   : Zero-Knowledge Web Crypto AES-256-GCM Encrypted Vault & Optional Gist Sync
 */

import { badgeHtml, escHtml, fmtNum, fmtSigned, isValidNum, valClass } from "../format.js";
import { downloadBlob, exportCsv, exportJson } from "../exporter.js";
import { loadSymbolHistory } from "../data.js";
import {
  ASSET_CATEGORIES,
  CATEGORY_MAP,
  DEFAULT_IPS_CONFIG,
  JOURNAL_TAGS,
  REDEMPTION_SCHEDULES,
  STORAGE_KEYS,
  buildDemoTransactions,
  buildSealedJournalEntry,
  computeFifoLedger,
  computeJournalHindsight,
  evaluateIpsGuardrails,
  loadLocalJson,
  parseTransactionsCsv,
  planFifoWithdrawal,
  sanitizeTransaction,
  saveLocalJson,
  todayIsoLocal,
} from "../wealthOs.js";
import {
  PERSONAL_STORAGE_KEYS,
  collectLocalPersonalData,
  decryptVaultPayload,
  encryptVaultPayload,
  isWebCryptoAvailable,
  restoreLocalPersonalData,
  syncVaultWithGist,
} from "../cryptoVault.js";

function fmtCny(val, dec = 2) {
  if (!isValidNum(val)) return "—";
  const n = Number(val);
  const absStr = Math.abs(n).toLocaleString("zh-CN", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
  return n < 0 ? `-¥${absStr}` : `¥${absStr}`;
}

function fmtSignedCny(val, dec = 2) {
  if (!isValidNum(val)) return "—";
  const n = Number(val);
  const absStr = Math.abs(n).toLocaleString("zh-CN", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
  if (n > 0) return `+¥${absStr}`;
  if (n < 0) return `-¥${absStr}`;
  return `¥${absStr}`;
}

function tierBadgeHtml(tier) {
  if (!tier) return badgeHtml("—", "neutral");
  const rateText = `${Number(tier.ratePct).toFixed(2)}%`;
  if (tier.isShortPenalty) return badgeHtml(`${rateText} 短期惩罚`, "err");
  if (tier.ratePct >= 0.4) return badgeHtml(`${rateText} 中档费率`, "warn");
  if (tier.ratePct > 0.001) return badgeHtml(`${rateText} 低档费率`, "neutral");
  return badgeHtml("0.00% 免赎回费", "ok");
}

function txTypeLabel(type) {
  if (type === "buy") return "买入";
  if (type === "reinvest") return "红利再投";
  if (type === "sell") return "卖出";
  if (type === "dividend") return "现金分红";
  return type || "—";
}

/**
 * Pure SVG horizontal stacked proportion bar for Asset-Class or Currency X-Ray.
 */
export function buildXrayBarSvg(items, emptyText = "暂无持仓数据") {
  const list = Array.isArray(items) ? items.filter((x) => Number(x.valueCny) > 0) : [];
  if (!list.length) {
    return `<div class="chart-empty" style="min-height:84px">${escHtml(emptyText)}</div>`;
  }
  const total = list.reduce((acc, x) => acc + Number(x.valueCny), 0) || 1;
  const W = 520;
  const H = 26;
  let cursor = 0;
  const rects = [];
  for (const it of list) {
    const frac = Math.max(0, Number(it.valueCny) / total);
    const w = frac * W;
    rects.push(
      `<rect x="${cursor.toFixed(2)}" y="2" width="${Math.max(0, w - 1).toFixed(2)}" height="${H - 4}" rx="3" fill="${escHtml(it.color || "#38BDF8")}"><title>${escHtml(it.label)}: ${fmtCny(it.valueCny, 0)} (${(frac * 100).toFixed(1)}%)</title></rect>`
    );
    cursor += w;
  }
  const legend = list
    .map(
      (it) => `<span class="v9-xray-leg-item">
        <i class="v9-xray-dot" style="background:${escHtml(it.color || "#38BDF8")}"></i>
        <span>${escHtml(it.label)}</span>
        <strong>${Number(it.weightPct || 0).toFixed(1)}%</strong>
        <span class="muted">${fmtCny(it.valueCny, 0)}</span>
      </span>`
    )
    .join("");
  return `
    <div class="v9-xray-bar-wrap">
      <svg class="v9-xray-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="资产占比穿透条">
        ${rects.join("")}
      </svg>
      <div class="v9-xray-legend">${legend}</div>
    </div>`;
}

/**
 * Pure HTML builder for active FIFO open lots table.
 */
export function buildFifoLotsTableHtml(activeLots) {
  if (!Array.isArray(activeLots) || !activeLots.length) {
    return `<tr><td colspan="10" class="empty-cell">暂无在途 FIFO 批次。点击上方「载入示例定投批次」立即体验 1年期 0% vs 5天期 1.5% 赎回费差测算，或手动录入您的真实定投记录。</td></tr>`;
  }
  return activeLots
    .map((lot) => {
      const dec = lot.currentPrice < 10 ? 4 : 2;
      const sched = REDEMPTION_SCHEDULES[lot.scheduleId]?.shortLabel || lot.scheduleId;
      const countdown =
        lot.tier.nextDropInDays != null
          ? `<span class="${lot.tier.isShortPenalty ? "val-down" : "muted"}">再持 ${lot.tier.nextDropInDays} 天降至 ${Number(lot.tier.nextRatePct).toFixed(2)}%</span>`
          : `<span class="val-up">已达最低费率</span>`;
      const sourceTag = lot.priceSource === "live" ? "行情联动" : "末次净值";
      const reinvestTag = lot.isReinvest ? ` <span class="badge badge-ok">红利再投</span>` : "";
      return `
        <tr>
          <td class="sticky-col">
            <div class="cell-primary">${escHtml(lot.name)}${reinvestTag}</div>
            <div class="cell-code">${escHtml(lot.assetKey)} · ${escHtml(sched)} · ${escHtml(lot.currency)}</div>
          </td>
          <td>${escHtml(lot.date)}</td>
          <td class="num"><strong>${lot.heldDays}</strong> 天</td>
          <td class="num">${fmtNum(lot.remShares, 2)}</td>
          <td class="num" title="${escHtml(sourceTag)}">${fmtNum(lot.currentPrice, dec)}</td>
          <td class="num">${fmtCny(lot.marketValueCny, 2)}</td>
          <td class="num ${valClass(lot.unrealizedPnlCny)}">${fmtSignedCny(lot.unrealizedPnlCny, 2)}</td>
          <td>${tierBadgeHtml(lot.tier)}</td>
          <td>${countdown}</td>
          <td class="num">${fmtCny(lot.feeNowCny, 2)}</td>
        </tr>`;
    })
    .join("");
}

/**
 * Pure HTML builder for raw transaction history rows.
 */
export function buildTxHistoryTableHtml(transactions) {
  if (!Array.isArray(transactions) || !transactions.length) {
    return `<tr><td colspan="9" class="empty-cell">暂无交易流水记录。</td></tr>`;
  }
  const sorted = [...transactions].sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
  return sorted
    .map((tx) => {
      const dec = tx.unitPrice < 10 ? 4 : 2;
      const catLabel = CATEGORY_MAP[tx.category]?.label || tx.category;
      const typeCls = tx.type === "sell" ? "badge-warn" : tx.type === "reinvest" || tx.type === "dividend" ? "badge-ok" : "badge-neutral";
      return `
        <tr>
          <td class="sticky-col">
            <div class="cell-primary">${escHtml(tx.name)}</div>
            <div class="cell-code">${escHtml(tx.assetKey)} · ${escHtml(catLabel)}</div>
          </td>
          <td>${escHtml(tx.date)}</td>
          <td><span class="badge ${typeCls}">${escHtml(txTypeLabel(tx.type))}</span></td>
          <td class="num">${tx.shares > 0 ? fmtNum(tx.shares, 2) : "—"}</td>
          <td class="num">${fmtNum(tx.unitPrice, dec)} ${escHtml(tx.currency)}</td>
          <td class="num">${fmtNum(tx.fee, 2)}</td>
          <td><span class="muted">${escHtml(REDEMPTION_SCHEDULES[tx.scheduleId]?.shortLabel || tx.scheduleId)}</span></td>
          <td><span class="muted">${escHtml(tx.note || "—")}</span></td>
          <td class="num"><button class="ctrl-btn btn-xs btn-danger" type="button" data-del-tx="${escHtml(tx.id)}">删除</button></td>
        </tr>`;
    })
    .join("");
}

/**
 * Pure HTML builder for FIFO lowest-fee withdrawal & waiting-savings radar.
 */
export function buildWithdrawalPlanHtml(plan) {
  if (!plan || plan.availableTotalCny <= 0) {
    return `<div class="chart-empty" style="min-height:92px">请先录入定投批次或点击「载入示例定投批次」，即可自动按先进先出 (FIFO) 测算最低赎回费路径与等待省费节点。</div>`;
  }
  const now = plan.now;
  if (!now || now.grossRequestedCny <= 0) {
    return `<div class="chart-empty" style="min-height:92px">请在上方输入拟提取金额（人民币），系统将按先进先出顺序计算每笔赎回费率与等待降费节省金额。</div>`;
  }

  const penaltyBadge = now.penaltyExposedCny > 0
    ? badgeHtml(`触及 1.5% 短期惩罚 ¥${Math.round(now.penaltyExposedCny).toLocaleString("zh-CN")}`, "err")
    : badgeHtml("未触及 7 天高费惩罚", "ok");

  const shortfallNote = now.shortfallCny > 1
    ? `<div class="v9-alert-banner v9-alert-warn">当前所选范围内可用市值 ${fmtCny(plan.availableTotalCny, 2)}，不足目标金额，尚缺 ${fmtCny(now.shortfallCny, 2)}。</div>`
    : "";

  let waitBanner = "";
  if (plan.waitOpportunities.length) {
    const items = plan.waitOpportunities
      .slice(0, 4)
      .map(
        (w) => `<div class="v9-wait-chip">
          <strong>再等 ${w.waitDays} 天</strong>
          <span class="muted">(${escHtml(w.targetDateIso)})</span>
          <span>费率降至 <strong>${w.projectedRatePct.toFixed(3)}%</strong></span>
          <span class="val-up">预计省费 <strong>${fmtCny(w.savedCny, 2)}</strong></span>
          ${w.penaltyCleared ? `<span class="badge badge-ok">解除1.5%惩罚</span>` : ""}
        </div>`
      )
      .join("");
    waitBanner = `
      <div class="v9-wait-box">
        <div class="v9-wait-title">等待降费窗口测算（按现有份额 FIFO 持有天数自然推移，纯费率数学推演）</div>
        <div class="v9-wait-list">${items}</div>
      </div>`;
  } else if (now.totalFeeCny <= 0.01) {
    waitBanner = `<div class="v9-alert-banner v9-alert-ok">当前提取方案已全部落入 0.00% 免赎回费区间，无需为降费而等待。</div>`;
  } else {
    waitBanner = `<div class="v9-alert-banner v9-alert-neutral">未来 365 天内所选批次费率阶梯无进一步下调节点（如场内 ETF 固定佣金或已达最低档）。</div>`;
  }

  const sliceRows = now.slices
    .map(
      (s) => `
      <tr>
        <td><strong>${escHtml(s.name)}</strong> <span class="cell-code">${escHtml(s.assetKey)}</span></td>
        <td>${escHtml(s.date)}</td>
        <td class="num">${s.heldDays} 天</td>
        <td class="num">${fmtCny(s.redeemAmountCny, 2)}</td>
        <td>${tierBadgeHtml({ ratePct: s.ratePct, isShortPenalty: s.isShortPenalty })}</td>
        <td class="num ${s.isShortPenalty ? "val-down" : ""}">${fmtCny(s.feeCny, 2)}</td>
        <td class="num">${fmtCny(s.netCny, 2)}</td>
        <td class="muted">${s.nextDropInDays != null ? `再持 ${s.nextDropInDays} 天 -> ${Number(s.nextRatePct).toFixed(2)}%` : "已达最低档"}</td>
      </tr>`
    )
    .join("");

  return `
    ${shortfallNote}
    <div class="v9-plan-kpis">
      <div class="v9-mini-kpi">
        <span class="muted">本次模拟提取额</span>
        <strong>${fmtCny(now.grossCoveredCny, 2)}</strong>
      </div>
      <div class="v9-mini-kpi">
        <span class="muted">立即提取手续费</span>
        <strong class="${now.penaltyExposedCny > 0 ? "val-down" : ""}">${fmtCny(now.totalFeeCny, 2)} (${now.effectiveFeeRatePct.toFixed(3)}%)</strong>
      </div>
      <div class="v9-mini-kpi">
        <span class="muted">预计净到手金额</span>
        <strong class="val-up">${fmtCny(now.netProceedsCny, 2)}</strong>
      </div>
      <div class="v9-mini-kpi">
        <span class="muted">短期 7 天惩罚检测</span>
        <div>${penaltyBadge}</div>
      </div>
    </div>
    ${waitBanner}
    <div class="table-scroll" style="margin-top:10px">
      <table class="market-table">
        <thead>
          <tr>
            <th>核销标的 (FIFO 顺序)</th>
            <th>买入日期</th>
            <th class="num">已持有</th>
            <th class="num">提取金额</th>
            <th>适用费率</th>
            <th class="num">赎回费</th>
            <th class="num">净到手</th>
            <th>下一降费节点</th>
          </tr>
        </thead>
        <tbody>${sliceRows}</tbody>
      </table>
    </div>`;
}

/**
 * Pure HTML builder for user-defined IPS compliance checklist.
 */
export function buildIpsChecklistHtml(ipsResult) {
  if (!ipsResult || !Array.isArray(ipsResult.rules)) return "";
  return ipsResult.rules
    .map((r) => {
      const badge =
        r.status === "ok"
          ? badgeHtml("符合自设护栏", "ok")
          : r.status === "drift"
            ? badgeHtml("偏离自设护栏", "warn")
            : badgeHtml("待录入持仓", "neutral");
      return `
        <div class="v9-ips-row v9-ips-${escHtml(r.status)}">
          <div class="v9-ips-head">
            <strong>${escHtml(r.label)}</strong>
            ${badge}
          </div>
          <div class="v9-ips-metrics">
            <span class="muted">自设规则：<strong>${escHtml(r.ruleText)}</strong></span>
            <span>当前读数：<strong>${escHtml(r.actualText)}</strong></span>
          </div>
          <div class="muted" style="font-size:12px">${escHtml(r.gapText)}</div>
        </div>`;
    })
    .join("");
}

/**
 * Pure HTML builder for sealed-snapshot decision journal cards.
 */
export function buildJournalListHtml(entries, activeTag = "ALL", hindsightMap = null) {
  const list = (Array.isArray(entries) ? entries : []).filter((e) =>
    activeTag === "ALL" ? true : e.tag === activeTag
  );
  if (!list.length) {
    return `<div class="chart-empty" style="min-height:84px">暂无决策复盘记录。写下一次思考或纪律核对，系统会自动将当下市场温度、中美 10Y 利率与批次快照封印进该条日记。</div>`;
  }
  return list
    .map((e) => {
      const snap = e.snapshot || {};
      const chips = [
        `批次 ${snap.batch_id || "—"}`,
        isValidNum(snap.cn_temp) ? `A股温度 ${Number(snap.cn_temp).toFixed(1)}` : null,
        isValidNum(snap.us_temp) ? `美股温度 ${Number(snap.us_temp).toFixed(1)}` : null,
        isValidNum(snap.hk_temp) ? `港股温度 ${Number(snap.hk_temp).toFixed(1)}` : null,
        isValidNum(snap.cn_10y) ? `中债10Y ${Number(snap.cn_10y).toFixed(3)}%` : null,
        isValidNum(snap.us_10y) ? `美债10Y ${Number(snap.us_10y).toFixed(3)}%` : null,
        isValidNum(snap.etf_5d_yi) ? `宽基5日 ${fmtSigned(snap.etf_5d_yi, 1, "亿")}` : null,
        isValidNum(snap.us_net_liq_t) ? `美元净流动性 $${Number(snap.us_net_liq_t).toFixed(2)}T` : null,
      ].filter(Boolean);

      const hs = hindsightMap?.[e.id] || null;
      const hsPills = hs
        ? [
            `已过 ${hs.elapsedDays} 天`,
            isValidNum(hs.retToDatePct) ? `标的至今 ${fmtSigned(hs.retToDatePct, 2, "%")}` : null,
            isValidNum(hs.ret30dPct) ? `T+30日 ${fmtSigned(hs.ret30dPct, 2, "%")}` : null,
            isValidNum(hs.ret90dPct) ? `T+90日 ${fmtSigned(hs.ret90dPct, 2, "%")}` : null,
            isValidNum(hs.ret180dPct) ? `T+180日 ${fmtSigned(hs.ret180dPct, 2, "%")}` : null,
            isValidNum(hs.cnTempDelta) ? `A股温度变动 ${fmtSigned(hs.cnTempDelta, 1)}` : null,
            isValidNum(hs.cn10yDeltaBp) ? `中债10Y变动 ${fmtSigned(hs.cn10yDeltaBp, 0, "bp")}` : null,
          ].filter(Boolean)
        : [];
      const hsHtml = hsPills.length
        ? `<div class="v9-snap-strip v105-hindsight-strip"><span class="muted">后验复盘回填：</span>${hsPills.map((p) => `<span class="v9-snap-chip">${escHtml(p)}</span>`).join("")}</div>`
        : "";

      return `
        <article class="v9-journal-card">
          <div class="v9-journal-top">
            <div class="v9-journal-title-row">
              <span class="badge badge-neutral">${escHtml(e.tag || "复盘")}</span>
              <strong>${escHtml(e.title)}</strong>
              ${e.assetRef ? `<span class="cell-code">${escHtml(e.assetRef)}</span>` : ""}
            </div>
            <div class="v9-journal-actions">
              <span class="muted">${escHtml(e.date || "")}</span>
              <button class="ctrl-btn btn-xs btn-danger" type="button" data-del-journal="${escHtml(e.id)}">删除</button>
            </div>
          </div>
          ${e.thesis ? `<p class="v9-journal-body">${escHtml(e.thesis)}</p>` : ""}
          ${e.disciplineNote ? `<div class="v9-journal-note">纪律核对：${escHtml(e.disciplineNote)}</div>` : ""}
          <div class="v9-snap-strip">
            <span class="muted">封印市场快照：</span>
            ${chips.map((c) => `<span class="v9-snap-chip">${escHtml(c)}</span>`).join("")}
          </div>
          ${hsHtml}
        </article>`;
    })
    .join("");
}

/**
 * Initialize interactive Private Wealth OS controller inside #panel-calc.
 */
export function initWealthOsView({
  getLatest,
  getCatalog,
  getRtQuotes,
  getMacroSnapshot,
  onSyncToCalculator,
  onVaultRestored,
  onLedgerChanged,
} = {}) {
  const rootFifo = document.getElementById("sec-v9-fifo");
  if (!rootFifo) return { refresh: () => {}, reload: () => {} };

  let transactions = loadTransactions();
  let ipsConfig = loadIpsConfig();
  let journalEntries = loadJournal();
  let activeSubTab = "lots"; // "lots" | "txs"
  let activeJournalTag = "ALL";
  let lastLedger = null;
  const journalBarsCache = new Map();

  function loadTransactions() {
    const raw = loadLocalJson(STORAGE_KEYS.lots, []);
    return Array.isArray(raw) ? raw.map((x, i) => sanitizeTransaction(x, i)) : [];
  }

  function loadIpsConfig() {
    const raw = loadLocalJson(STORAGE_KEYS.ips, null);
    if (!raw || typeof raw !== "object") return { ...DEFAULT_IPS_CONFIG };
    return {
      equityMaxPct: isValidNum(raw.equityMaxPct) ? Number(raw.equityMaxPct) : DEFAULT_IPS_CONFIG.equityMaxPct,
      bondMinPct: isValidNum(raw.bondMinPct) ? Number(raw.bondMinPct) : DEFAULT_IPS_CONFIG.bondMinPct,
      goldMinPct: isValidNum(raw.goldMinPct) ? Number(raw.goldMinPct) : DEFAULT_IPS_CONFIG.goldMinPct,
      goldMaxPct: isValidNum(raw.goldMaxPct) ? Number(raw.goldMaxPct) : DEFAULT_IPS_CONFIG.goldMaxPct,
      singleAssetMaxPct: isValidNum(raw.singleAssetMaxPct) ? Number(raw.singleAssetMaxPct) : DEFAULT_IPS_CONFIG.singleAssetMaxPct,
      emergencyCashMinCny: isValidNum(raw.emergencyCashMinCny) ? Number(raw.emergencyCashMinCny) : DEFAULT_IPS_CONFIG.emergencyCashMinCny,
      rebalanceBandPct: isValidNum(raw.rebalanceBandPct) ? Number(raw.rebalanceBandPct) : DEFAULT_IPS_CONFIG.rebalanceBandPct,
    };
  }

  function loadJournal() {
    const raw = loadLocalJson(STORAGE_KEYS.journal, []);
    return Array.isArray(raw) ? raw : [];
  }

  function persistTransactions() {
    saveLocalJson(STORAGE_KEYS.lots, transactions);
    onLedgerChanged?.();
  }
  function persistIps() {
    saveLocalJson(STORAGE_KEYS.ips, ipsConfig);
    onLedgerChanged?.();
  }
  function persistJournal() {
    saveLocalJson(STORAGE_KEYS.journal, journalEntries);
  }

  function getLiveFxAndPrices() {
    const catalog = getCatalog?.() || new Map();
    const rt = getRtQuotes?.() || {};
    const priceMap = {};
    for (const [id, item] of catalog.entries()) {
      const q = (item.qt && rt[item.qt]) || (item.symbol && rt[item.symbol]) || null;
      const px = q?.price ?? item.price;
      if (isValidNum(px) && Number(px) > 0) priceMap[id] = Number(px);
    }
    const usdItem = catalog.get("USDCNY");
    const hkdItem = catalog.get("HKDCNY");
    const usdPx = (usdItem?.qt && rt[usdItem.qt]?.price) || (usdItem?.symbol && rt[usdItem.symbol]?.price) || usdItem?.price || 7.25;
    const hkdPx = (hkdItem?.qt && rt[hkdItem.qt]?.price) || (hkdItem?.symbol && rt[hkdItem.symbol]?.price) || hkdItem?.price || 0.93;
    return {
      priceMap,
      fxRates: {
        CNY: 1,
        USD: isValidNum(usdPx) && Number(usdPx) > 0 ? Number(usdPx) : 7.25,
        HKD: isValidNum(hkdPx) && Number(hkdPx) > 0 ? Number(hkdPx) : 0.93,
      },
    };
  }

  function populateSymbolSelect() {
    const sel = document.getElementById("v9-tx-symbol");
    if (!sel) return;
    const catalog = getCatalog?.();
    if (!catalog || !catalog.size || sel.options.length > 1) return;
    const items = Array.from(catalog.values()).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    for (const it of items) {
      const opt = document.createElement("option");
      opt.value = it.id;
      opt.textContent = `${it.id} · ${it.name}`;
      sel.appendChild(opt);
    }
  }

  function inferCatAndCur(item) {
    if (!item) return { category: "other", currency: "CNY" };
    const id = String(item.id || "").toUpperCase();
    if (["511010", "511090", "511260", "TLT", "SHY", "IEF"].includes(id)) {
      return { category: ["511010", "SHY"].includes(id) ? "bond_short" : "bond_mid", currency: item.region === "美股" ? "USD" : "CNY" };
    }
    if (["GLD", "518880", "IAU"].includes(id)) {
      return { category: "gold", currency: item.region === "美股" ? "USD" : "CNY" };
    }
    if (item.region === "美股") return { category: "us_eq", currency: "USD" };
    if (item.region === "港股") return { category: "cn_eq", currency: "HKD" };
    return { category: "cn_eq", currency: "CNY" };
  }

  function renderLedgerAndPlanner() {
    populateSymbolSelect();
    const { priceMap, fxRates } = getLiveFxAndPrices();
    const refDate = todayIsoLocal();
    const ledger = computeFifoLedger(transactions, { priceMap, fxRates, refDateIso: refDate });
    lastLedger = ledger;
    const s = ledger.summary;

    // 1. KPI strip
    const kpiEl = document.getElementById("v9-fifo-kpis");
    if (kpiEl) {
      const xirrText = isValidNum(s.xirrPct) ? fmtSigned(s.xirrPct, 2, "%") : "—";
      const xirrSub = isValidNum(s.xirrPct) ? "精确自然日资金加权年化" : "需持仓满7天且有买/市值现金流";
      const penCls = s.penaltyValueCny > 0 ? "val-down" : "val-up";
      kpiEl.innerHTML = `
        <div class="v9-kpi-box">
          <span class="muted">账本在途总市值</span>
          <strong>${fmtCny(s.totalMarketValueCny, 2)}</strong>
          <span class="muted">${s.positionCount} 个标的 · ${s.openLotCount} 个活跃批次</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">精准年化 XIRR</span>
          <strong class="${valClass(s.xirrPct)}">${xirrText}</strong>
          <span class="muted">${escHtml(xirrSub)}</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">累计总盈亏 (含分红/已实现)</span>
          <strong class="${valClass(s.totalPnlCny)}">${fmtSignedCny(s.totalPnlCny, 2)}</strong>
          <span class="muted">浮盈 ${fmtSignedCny(s.totalUnrealizedPnlCny, 0)} · 已实现+分红 ${fmtSignedCny(s.realizedPnlCny + s.realizedDividendCny, 0)}</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">未满 7 天高费警报 (1.5%)</span>
          <strong class="${penCls}">${fmtCny(s.penaltyValueCny, 0)}</strong>
          <span class="muted">${s.penaltyLotsCount > 0 ? `${s.penaltyLotsCount} 个批次未满 7 天` : "当前全部满 7 天或免短期惩罚"}</span>
        </div>`;
    }

    // 2. Warnings
    const warnEl = document.getElementById("v9-fifo-warnings");
    if (warnEl) {
      warnEl.innerHTML = ledger.warnings.length
        ? ledger.warnings.map((w) => `<div class="v9-alert-banner v9-alert-warn">${escHtml(w)}</div>`).join("")
        : "";
    }

    // 3. Withdrawal asset scope selector
    const scopeSel = document.getElementById("v9-wd-scope");
    if (scopeSel) {
      const prev = scopeSel.value || "ALL";
      const opts = [
        `<option value="ALL">全组合跨标的最低费率优先（各基金内部严格 FIFO）</option>`,
        ...ledger.positions.map(
          (p) => `<option value="${escHtml(p.assetKey)}">仅提取：${escHtml(p.name)} (${escHtml(p.assetKey)} · ${fmtCny(p.marketValueCny, 0)})</option>`
        ),
      ];
      scopeSel.innerHTML = opts.join("");
      if (prev === "ALL" || ledger.positions.some((p) => p.assetKey === prev)) {
        scopeSel.value = prev;
      }
    }

    renderWithdrawalPlan();

    // 4. Open lots & raw transactions tables
    const lotsBody = document.getElementById("v9-lots-tbody");
    if (lotsBody) lotsBody.innerHTML = buildFifoLotsTableHtml(ledger.activeLots);

    const txBody = document.getElementById("v9-tx-tbody");
    if (txBody) {
      txBody.innerHTML = buildTxHistoryTableHtml(transactions);
      txBody.querySelectorAll("[data-del-tx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.delTx;
          transactions = transactions.filter((t) => t.id !== id);
          persistTransactions();
          renderAll();
        });
      });
    }

    document.getElementById("v9-lots-wrap")?.classList.toggle("hidden", activeSubTab !== "lots");
    document.getElementById("v9-txs-wrap")?.classList.toggle("hidden", activeSubTab !== "txs");
    document.querySelectorAll("[data-v9-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.v9Tab === activeSubTab);
    });

    // 5. X-Ray & IPS Guardrails
    renderXrayAndIps(ledger);
    renderVaultStatus();
  }

  function renderWithdrawalPlan() {
    const out = document.getElementById("v9-wd-output");
    if (!out || !lastLedger) return;
    const scope = document.getElementById("v9-wd-scope")?.value || "ALL";
    const amt = Math.max(0, Number(document.getElementById("v9-wd-amount")?.value) || 0);
    const plan = planFifoWithdrawal(lastLedger.activeLots, amt, {
      assetFilter: scope,
      refDateIso: lastLedger.refDateIso,
    });
    out.innerHTML = buildWithdrawalPlanHtml(plan);
  }

  function renderXrayAndIps(ledger) {
    const catBox = document.getElementById("v9-xray-cat");
    const curBox = document.getElementById("v9-xray-cur");
    if (catBox) catBox.innerHTML = buildXrayBarSvg(ledger.categoryXray, "录入定投流水后自动穿透各类资产占比");
    if (curBox) curBox.innerHTML = buildXrayBarSvg(ledger.currencyXray, "录入定投流水后自动穿透 CNY / USD / HKD 币种敞口");

    const durEl = document.getElementById("v105-xray-duration");
    if (durEl) {
      const s = ledger.summary;
      if (s.totalMarketValueCny > 0) {
        durEl.innerHTML = `组合加权利率久期：<strong>${s.portfolioWeightedDuration.toFixed(2)} 年</strong>（其中固收部分加权久期 <strong>${s.bondWeightedDuration.toFixed(2)} 年</strong>）· 若利率平行上行 +50bp，估算组合债券端静态冲击 <strong class="${valClass(s.rateShock50bpPct)}">${fmtSigned(s.rateShock50bpPct, 2, "%")} (${fmtSignedCny(s.rateShock50bpCny, 0)})</strong>`;
      } else {
        durEl.textContent = "录入定投批次后自动测算组合加权修正久期与利率 +50bp 静态敏感度。";
      }
    }

    const ipsRes = evaluateIpsGuardrails(ledger.summary, ipsConfig);
    const badge = document.getElementById("v9-ips-badge");
    if (badge) {
      if (ledger.summary.totalMarketValueCny <= 0) {
        badge.className = "badge badge-neutral";
        badge.textContent = "等待账本数据";
      } else if (ipsRes.driftCount === 0) {
        badge.className = "badge badge-ok";
        badge.textContent = `全部通过 (${ipsRes.passCount}/${ipsRes.totalRules})`;
      } else {
        badge.className = "badge badge-warn";
        badge.textContent = `${ipsRes.driftCount} 项偏离自设护栏`;
      }
    }
    const listEl = document.getElementById("v9-ips-list");
    if (listEl) listEl.innerHTML = buildIpsChecklistHtml(ipsRes);
  }

  function syncIpsInputsFromState() {
    const map = {
      "v9-ips-eq-max": ipsConfig.equityMaxPct,
      "v9-ips-bd-min": ipsConfig.bondMinPct,
      "v9-ips-gd-min": ipsConfig.goldMinPct,
      "v9-ips-gd-max": ipsConfig.goldMaxPct,
      "v9-ips-single-max": ipsConfig.singleAssetMaxPct,
      "v9-ips-cash-min": ipsConfig.emergencyCashMinCny,
    };
    for (const [id, val] of Object.entries(map)) {
      const el = document.getElementById(id);
      if (el) el.value = String(val);
    }
  }

  function renderJournal() {
    const previewEl = document.getElementById("v9-journal-snap-preview");
    const latest = getLatest?.();
    const macro = getMacroSnapshot?.();
    if (previewEl) {
      const temps = latest?.temperatures || {};
      const cn10 = (latest?.bonds?.cn_curve || []).find((x) => x.tenor === "10Y");
      const us10 = (latest?.bonds?.us_curve || []).find((x) => x.tenor === "10Y");
      const usLiq = macro?.series?.us_net_liquidity?.latest?.net_liq_t ?? macro?.us_liquidity?.latest_net_liq_t ?? null;
      const parts = [
        `批次 ${latest?.batch_id || "—"}`,
        isValidNum(temps.CN?.score) ? `A股温度 ${Number(temps.CN.score).toFixed(1)}` : null,
        isValidNum(temps.US?.score) ? `美股温度 ${Number(temps.US.score).toFixed(1)}` : null,
        isValidNum(cn10?.yield) ? `中债10Y ${Number(cn10.yield).toFixed(3)}%` : null,
        isValidNum(us10?.yield) ? `美债10Y ${Number(us10.yield).toFixed(3)}%` : null,
        isValidNum(usLiq) ? `美元净流动性 $${Number(usLiq).toFixed(2)}T` : null,
      ].filter(Boolean);
      previewEl.textContent = `提交时将自动封印当下快照：${parts.join(" · ")}`;
    }

    const listEl = document.getElementById("v9-journal-list");
    if (listEl) {
      const hsMap = {};
      const catalog = getCatalog?.() || new Map();
      const pendingRefs = [];
      for (const e of journalEntries) {
        const refId = String(e.assetRef || "").trim().toUpperCase();
        const bars = refId && journalBarsCache.get(refId) ? journalBarsCache.get(refId) : null;
        if (refId && catalog.has(refId) && !journalBarsCache.has(refId)) {
          pendingRefs.push(refId);
        }
        hsMap[e.id] = computeJournalHindsight(e, latest, bars);
      }
      listEl.innerHTML = buildJournalListHtml(journalEntries, activeJournalTag, hsMap);
      listEl.querySelectorAll("[data-del-journal]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.delJournal;
          journalEntries = journalEntries.filter((j) => j.id !== id);
          persistJournal();
          renderJournal();
          renderVaultStatus();
        });
      });
      if (pendingRefs.length) {
        Promise.all(
          [...new Set(pendingRefs)].map(async (sid) => {
            const hist = await loadSymbolHistory(sid);
            journalBarsCache.set(sid, hist?.bars || []);
          })
        ).then(() => renderJournal()).catch(() => {});
      }
    }
  }

  function renderVaultStatus() {
    const badge = document.getElementById("v9-vault-crypto-badge");
    const summaryEl = document.getElementById("v9-vault-summary");
    const cryptoOk = isWebCryptoAvailable();
    if (badge) {
      badge.className = `badge ${cryptoOk ? "badge-ok" : "badge-warn"}`;
      badge.textContent = cryptoOk ? "Web Crypto AES-256-GCM 就绪" : "需 HTTPS / localhost 启用加密";
    }
    if (summaryEl) {
      const data = collectLocalPersonalData();
      summaryEl.textContent = `当前本机可加密封存的个人数据项：${data.key_count} / ${PERSONAL_STORAGE_KEYS.length} 项（含 FIFO 账本 ${transactions.length} 条、投资宪章、复盘日记 ${journalEntries.length} 条、持仓/计算器/自选/提醒/画线）。口令与 Token 仅驻留内存，绝不写入 localStorage。`;
    }
  }

  function setVaultMessage(msg, level = "neutral") {
    const el = document.getElementById("v9-vault-msg");
    if (!el) return;
    el.className = `v9-alert-banner v9-alert-${level}`;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function renderAll() {
    renderLedgerAndPlanner();
    renderJournal();
    renderVaultStatus();
  }

  // ==================== EVENT BINDINGS ====================

  // Default date input to today
  const txDateInput = document.getElementById("v9-tx-date");
  if (txDateInput && !txDateInput.value) txDateInput.value = todayIsoLocal();

  // Auto-fill fields when binding a catalog symbol
  document.getElementById("v9-tx-symbol")?.addEventListener("change", (e) => {
    const symId = e.target.value;
    const catalog = getCatalog?.();
    const item = symId && catalog?.get(symId);
    if (!item) return;
    const nameEl = document.getElementById("v9-tx-name");
    const catEl = document.getElementById("v9-tx-cat");
    const curEl = document.getElementById("v9-tx-cur");
    const schedEl = document.getElementById("v9-tx-sched");
    const pxEl = document.getElementById("v9-tx-price");
    const { category, currency } = inferCatAndCur(item);
    if (nameEl) nameEl.value = item.name;
    if (catEl) catEl.value = category;
    if (curEl) curEl.value = currency;
    if (schedEl) schedEl.value = "etf_exchange";
    const { priceMap } = getLiveFxAndPrices();
    if (pxEl && isValidNum(priceMap[symId])) {
      pxEl.value = Number(priceMap[symId]).toFixed(priceMap[symId] < 10 ? 4 : 2);
    }
  });

  // Add transaction form submit
  document.getElementById("v9-tx-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const tx = sanitizeTransaction({
      date: document.getElementById("v9-tx-date")?.value,
      type: document.getElementById("v9-tx-type")?.value,
      symbol: document.getElementById("v9-tx-symbol")?.value,
      name: document.getElementById("v9-tx-name")?.value,
      category: document.getElementById("v9-tx-cat")?.value,
      currency: document.getElementById("v9-tx-cur")?.value,
      shares: document.getElementById("v9-tx-shares")?.value,
      unitPrice: document.getElementById("v9-tx-price")?.value,
      fee: document.getElementById("v9-tx-fee")?.value,
      scheduleId: document.getElementById("v9-tx-sched")?.value,
      note: document.getElementById("v9-tx-note")?.value,
    });
    if (tx.type !== "dividend" && (tx.shares <= 0 || tx.unitPrice <= 0)) return;
    if (tx.type === "dividend" && tx.unitPrice <= 0) return;
    transactions.push(tx);
    persistTransactions();
    e.target.reset();
    if (txDateInput) txDateInput.value = todayIsoLocal();
    renderAll();
  });

  // Demo batch loader
  const demoButton = document.getElementById("btn-v9-demo");
  demoButton?.addEventListener("click", () => {
    transactions = buildDemoTransactions(todayIsoLocal());
    persistTransactions();
    const amtInput = document.getElementById("v9-wd-amount");
    if (amtInput) amtInput.value = "80000";
    renderAll();
    const scopeSel = document.getElementById("v9-wd-scope");
    if (scopeSel && Array.from(scopeSel.options).some((o) => o.value === "DEMO_BOND_A")) {
      scopeSel.value = "DEMO_BOND_A";
      renderWithdrawalPlan();
    }
  });

  if (demoButton) demoButton.disabled = false;

  // Sync X-Ray totals to Allocation Calculator
  document.getElementById("btn-v9-sync-calc")?.addEventListener("click", () => {
    if (!lastLedger) return;
    const totals = { bond_short: 0, bond_mid: 0, cn_eq: 0, us_eq: 0, gold: 0 };
    for (const c of lastLedger.categoryXray) {
      if (c.id === "cash") totals.bond_short += c.valueCny;
      else if (c.id in totals) totals[c.id] += c.valueCny;
    }
    onSyncToCalculator?.(totals);
    document.getElementById("sec-calc-main")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // V18.0: 1-Click Print-Ready Private Annual/Quarterly Wealth Report (100% browser-local)
  document.getElementById("btn-v18-annual-report")?.addEventListener("click", async () => {
    const { generatePrivateAnnualReportHtml } = await import("../annualReport.js");
    const ledger = lastLedger || computeFifoLedger(transactions, { refDateIso: todayIsoLocal() });
    const ipsRep = evaluateIpsGuardrails(ledger, ipsConfig);
    const today = todayIsoLocal();
    const html = generatePrivateAnnualReportHtml({
      ledger,
      ipsReport: ipsRep,
      journalEntries,
      latest: getLatest?.(),
      todayIso: today,
    });
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    downloadBlob(`Global-Flow-Radar-Private-Report-${today}.html`, blob);
    const warnEl = document.getElementById("v9-fifo-warnings");
    if (warnEl) {
      warnEl.innerHTML = `<div class="v9-alert-banner v9-alert-ok">已在本机离线生成打印级《私人资产体检与纪律复盘报告》HTML（零数据上传，双击打开后可一键打印或另存为 PDF）。</div>`;
    }
  });

  // Export ledger CSV
  document.getElementById("btn-v9-export-csv")?.addEventListener("click", () => {
    const headers = ["日期", "类型", "代码", "名称", "分类", "币种", "份额", "单价", "费用", "费率模板", "备注"];
    const rows = transactions.map((t) => [
      t.date,
      txTypeLabel(t.type),
      t.assetKey,
      t.name,
      CATEGORY_MAP[t.category]?.label || t.category,
      t.currency,
      t.shares,
      t.unitPrice,
      t.fee,
      t.scheduleId,
      t.note,
    ]);
    exportCsv(`wealth_fifo_ledger_${todayIsoLocal()}.csv`, headers, rows);
  });

  // Import ledger CSV batch
  document.getElementById("btn-v9-import-csv")?.addEventListener("click", () => {
    document.getElementById("v9-import-csv-file")?.click();
  });
  document.getElementById("v9-import-csv-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const { transactions: imported, skipped } = parseTransactionsCsv(txt);
      if (imported.length) {
        transactions.push(...imported);
        persistTransactions();
        renderAll();
      }
      const warnEl = document.getElementById("v9-fifo-warnings");
      if (warnEl) {
        warnEl.innerHTML = `<div class="v9-alert-banner v9-alert-ok">CSV 批量导入完成：成功记入 ${imported.length} 条流水${skipped ? `（跳过 ${skipped} 行格式不符记录）` : ""}。</div>`;
      }
    } finally {
      e.target.value = "";
    }
  });

  // Clear ledger
  document.getElementById("btn-v9-clear-lots")?.addEventListener("click", () => {
    transactions = [];
    persistTransactions();
    renderAll();
  });

  // Switch lots vs raw txs subtab
  document.querySelectorAll("[data-v9-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeSubTab = btn.dataset.v9Tab;
      renderLedgerAndPlanner();
    });
  });

  // Withdrawal simulator live inputs & chips
  document.getElementById("v9-wd-scope")?.addEventListener("change", renderWithdrawalPlan);
  document.getElementById("v9-wd-amount")?.addEventListener("input", renderWithdrawalPlan);
  document.querySelectorAll("[data-v9-wd-chip]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const inp = document.getElementById("v9-wd-amount");
      if (inp) {
        inp.value = chip.dataset.v9WdChip;
        renderWithdrawalPlan();
      }
    });
  });

  // IPS Guardrails form
  syncIpsInputsFromState();
  document.getElementById("v9-ips-form")?.addEventListener("input", () => {
    ipsConfig = {
      ...ipsConfig,
      equityMaxPct: Math.max(0, Math.min(100, Number(document.getElementById("v9-ips-eq-max")?.value) || 0)),
      bondMinPct: Math.max(0, Math.min(100, Number(document.getElementById("v9-ips-bd-min")?.value) || 0)),
      goldMinPct: Math.max(0, Math.min(100, Number(document.getElementById("v9-ips-gd-min")?.value) || 0)),
      goldMaxPct: Math.max(0, Math.min(100, Number(document.getElementById("v9-ips-gd-max")?.value) || 0)),
      singleAssetMaxPct: Math.max(5, Math.min(100, Number(document.getElementById("v9-ips-single-max")?.value) || 5)),
      emergencyCashMinCny: Math.max(0, Number(document.getElementById("v9-ips-cash-min")?.value) || 0),
    };
    persistIps();
    if (lastLedger) renderXrayAndIps(lastLedger);
    renderVaultStatus();
  });

  document.getElementById("btn-v9-ips-reset")?.addEventListener("click", () => {
    ipsConfig = { ...DEFAULT_IPS_CONFIG };
    persistIps();
    syncIpsInputsFromState();
    if (lastLedger) renderXrayAndIps(lastLedger);
  });

  // Decision Journal form & filters
  document.getElementById("v9-journal-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const entry = buildSealedJournalEntry(
      {
        title: document.getElementById("v9-jrn-title")?.value,
        tag: document.getElementById("v9-jrn-tag")?.value,
        assetRef: document.getElementById("v9-jrn-asset")?.value,
        thesis: document.getElementById("v9-jrn-thesis")?.value,
        disciplineNote: document.getElementById("v9-jrn-discipline")?.value,
      },
      getLatest?.(),
      getMacroSnapshot?.()
    );
    journalEntries.unshift(entry);
    persistJournal();
    e.target.reset();
    renderJournal();
    renderVaultStatus();
  });

  document.querySelectorAll("[data-v9-jtag]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeJournalTag = btn.dataset.v9Jtag;
      document.querySelectorAll("[data-v9-jtag]").forEach((b) => b.classList.toggle("active", b.dataset.v9Jtag === activeJournalTag));
      renderJournal();
    });
  });

  document.getElementById("btn-v9-jrn-csv")?.addEventListener("click", () => {
    const headers = ["日期", "标签", "标题", "关联标的", "核心依据", "纪律核对", "快照批次", "A股温度", "美股温度", "中债10Y%", "美债10Y%"];
    const rows = journalEntries.map((j) => [
      j.date,
      j.tag,
      j.title,
      j.assetRef || "",
      j.thesis || "",
      j.disciplineNote || "",
      j.snapshot?.batch_id || "",
      j.snapshot?.cn_temp ?? "",
      j.snapshot?.us_temp ?? "",
      j.snapshot?.cn_10y ?? "",
      j.snapshot?.us_10y ?? "",
    ]);
    exportCsv(`decision_journal_${todayIsoLocal()}.csv`, headers, rows);
  });

  document.getElementById("btn-v9-jrn-json")?.addEventListener("click", () => {
    exportJson(`decision_journal_${todayIsoLocal()}.json`, { exported_at: new Date().toISOString(), entries: journalEntries });
  });

  // Zero-Knowledge Encrypted Vault controls
  async function encryptCurrentPersonalState() {
    const pass = document.getElementById("v9-vault-pass")?.value || "";
    const personal = collectLocalPersonalData();
    return encryptVaultPayload(personal, pass);
  }

  function applyRestoredPersonalState(plainPayload) {
    const mode = document.getElementById("v9-vault-mode")?.value || "replace";
    const res = restoreLocalPersonalData(plainPayload, localStorage, mode);
    transactions = loadTransactions();
    ipsConfig = loadIpsConfig();
    journalEntries = loadJournal();
    syncIpsInputsFromState();
    renderAll();
    onVaultRestored?.(res);
    return res;
  }

  function formatRestoreToast(res, prefix) {
    if (res?.mode === "crdt" && res.crdtStats) {
      const s = res.crdtStats;
      return `${prefix}（CRDT 无损合并：共 ${res.count} 项，新增 ${s.addedLots} 笔批次 / ${s.addedJournals} 条日记，自动消解 ${s.conflictsResolved} 处冲突）。`;
    }
    return `${prefix}，已恢复 ${res.count} 项本机个人数据（页面组件已即时刷新）。`;
  }

  document.getElementById("btn-v9-vault-download")?.addEventListener("click", async () => {
    try {
      const vault = await encryptCurrentPersonalState();
      const box = document.getElementById("v9-vault-cipher");
      if (box) box.value = JSON.stringify(vault, null, 2);
      exportJson(`global_flow_radar_${todayIsoLocal()}.gfrvault.json`, vault);
      setVaultMessage(`已完成 PBKDF2-SHA256 (200,000次) + AES-256-GCM 加密并导出 .gfrvault.json 密文文件。`, "ok");
    } catch (err) {
      setVaultMessage(err?.message || "加密导出失败", "warn");
    }
  });

  document.getElementById("btn-v9-vault-copy")?.addEventListener("click", async () => {
    try {
      const vault = await encryptCurrentPersonalState();
      const text = JSON.stringify(vault, null, 2);
      const box = document.getElementById("v9-vault-cipher");
      if (box) box.value = text;
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      setVaultMessage("AES-256-GCM 密文已生成并写入下方文本框与剪贴板（不含任何明文与口令）。", "ok");
    } catch (err) {
      setVaultMessage(err?.message || "密文生成失败", "warn");
    }
  });

  document.getElementById("btn-v9-vault-import-file")?.addEventListener("click", () => {
    document.getElementById("v9-vault-file")?.click();
  });

  document.getElementById("v9-vault-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const box = document.getElementById("v9-vault-cipher");
      if (box) box.value = text;
      const pass = document.getElementById("v9-vault-pass")?.value || "";
      const vaultObj = JSON.parse(text);
      const plain = await decryptVaultPayload(vaultObj, pass);
      const res = applyRestoredPersonalState(plain);
      setVaultMessage(formatRestoreToast(res, "AES-256-GCM 认证解密成功"), "ok");
    } catch (err) {
      setVaultMessage(err?.message || "文件解密失败，请确认口令与 .gfrvault.json 文件", "warn");
    } finally {
      e.target.value = "";
    }
  });

  document.getElementById("btn-v9-vault-decrypt-text")?.addEventListener("click", async () => {
    try {
      const text = document.getElementById("v9-vault-cipher")?.value?.trim() || "";
      if (!text) throw new Error("请先在下方文本框粘贴 gfr-vault-v1 密文 JSON");
      const pass = document.getElementById("v9-vault-pass")?.value || "";
      const vaultObj = JSON.parse(text);
      const plain = await decryptVaultPayload(vaultObj, pass);
      const res = applyRestoredPersonalState(plain);
      setVaultMessage(formatRestoreToast(res, "密文解密并校验通过"), "ok");
    } catch (err) {
      setVaultMessage(err?.message || "文本解密失败", "warn");
    }
  });

  // Optional Zero-Knowledge GitHub Gist Sync (ciphertext-only, memory-only PAT)
  document.getElementById("btn-v9-gist-push")?.addEventListener("click", async () => {
    try {
      const token = document.getElementById("v9-gist-token")?.value?.trim() || "";
      const gistIdEl = document.getElementById("v9-gist-id");
      const gistId = gistIdEl?.value?.trim() || "";
      const vault = await encryptCurrentPersonalState();
      const res = await syncVaultWithGist({ action: "push", token, gistId, vaultObj: vault });
      if (gistIdEl && res.gistId) gistIdEl.value = res.gistId;
      setVaultMessage(`密文已推送至私有 GitHub Gist（ID: ${res.gistId}，仅密文落云，Token 未持久化）。`, "ok");
    } catch (err) {
      setVaultMessage(err?.message || "私有 Gist 密文推送失败", "warn");
    }
  });

  document.getElementById("btn-v9-gist-pull")?.addEventListener("click", async () => {
    try {
      const token = document.getElementById("v9-gist-token")?.value?.trim() || "";
      const gistId = document.getElementById("v9-gist-id")?.value?.trim() || "";
      const pass = document.getElementById("v9-vault-pass")?.value || "";
      const pulled = await syncVaultWithGist({ action: "pull", token, gistId });
      const plain = await decryptVaultPayload(pulled.vaultObj, pass);
      const res = applyRestoredPersonalState(plain);
      setVaultMessage(formatRestoreToast(res, `已从 Gist (${pulled.gistId}) 拉取密文并本地解密`), "ok");
    } catch (err) {
      setVaultMessage(err?.message || "私有 Gist 拉取解密失败", "warn");
    }
  });

  // Populate journal tags select once
  const tagSel = document.getElementById("v9-jrn-tag");
  if (tagSel && !tagSel.options.length) {
    for (const tag of JOURNAL_TAGS) {
      const opt = document.createElement("option");
      opt.value = tag;
      opt.textContent = tag;
      tagSel.appendChild(opt);
    }
  }

  renderAll();

  return {
    refresh: () => renderAll(),
    reload: () => {
      transactions = loadTransactions();
      ipsConfig = loadIpsConfig();
      journalEntries = loadJournal();
      syncIpsInputsFromState();
      renderAll();
    },
    redrawTheme: () => renderAll(),
  };
}
