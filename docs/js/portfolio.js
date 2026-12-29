/**
 * Global Flow Radar v4 — Local Portfolio PnL Tracker (Phase 4 H2)
 * Strictly stored in browser localStorage; never uploaded.
 * Automatically binds live/snapshot quotes & FX rates (USD/CNY, HKD/CNY) for mixed-market holdings.
 */

import { escHtml, fmtArrowChange, fmtNum, fmtSigned, isValidNum, valClass } from "./format.js";
import { lookupRtQuote } from "./components.js";
import { exportCsv, exportJson } from "./exporter.js";

const STORAGE_KEY = "gfr_portfolio_v1";

export const PORTFOLIO_CATEGORIES = [
  { id: "bond_short", label: "短期利率债 / 现金类" },
  { id: "bond_mid", label: "中长期利率 / 纯债类" },
  { id: "cn_eq", label: "境内大盘 / 红利指数" },
  { id: "us_eq", label: "海外大盘股票指数" },
  { id: "gold", label: "黄金 / 避险商品" },
  { id: "other", label: "其他资产" },
];

const CAT_LABEL_MAP = Object.fromEntries(PORTFOLIO_CATEGORIES.map((c) => [c.id, c.label]));

export function inferCurrencyForItem(item) {
  if (!item) return "CNY";
  if (item.exchange === "SSE" || item.exchange === "SZSE" || item.market === "CN" || item.region === "A股") return "CNY";
  if (item.market === "HK" || item.region === "港股") return "HKD";
  return "USD";
}

export function inferCategoryForItem(item) {
  if (!item) return "other";
  const id = String(item.id || "");
  if (id === "511010") return "bond_short";
  if (id === "511090" || id === "TLT" || item.category === "利率债") return "bond_mid";
  if (id === "518880" || id === "GLD" || item.category === "商品黄金") return "gold";
  if (["SPY", "QQQ", "DJI", "513100", "513500"].includes(id) || item.category === "跨境美股") return "us_eq";
  if (item.exchange === "SSE" || item.exchange === "SZSE" || item.region === "A股" || item.region === "港股") return "cn_eq";
  return "other";
}

export function getFxRatesToCny(catalogMap, rtQuotes) {
  const getRate = (id) => {
    const it = catalogMap?.get?.(id);
    const rt = it ? lookupRtQuote(it, rtQuotes) : null;
    const v = rt?.price ?? it?.price;
    return isValidNum(v) && Number(v) > 0 ? Number(v) : null;
  };
  const usdcny = getRate("USDCNY");
  const usdhkd = getRate("USDHKD");
  const hkdcny = usdcny && usdhkd ? usdcny / usdhkd : null;
  return { CNY: 1, USD: usdcny, HKD: hkdcny };
}

export function computePortfolioSnapshot(positions, catalogMap, rtQuotes) {
  const fx = getFxRatesToCny(catalogMap, rtQuotes);
  const categoryTotalsCny = Object.fromEntries(PORTFOLIO_CATEGORIES.map((c) => [c.id, 0]));
  let totalValueCny = 0;
  let totalCostCny = 0;
  let totalDayPnlCny = 0;
  let hasAnyDayPnl = false;
  let missingFxCurrencies = new Set();

  const rows = (positions || []).map((pos) => {
    const shares = Math.max(0, Number(pos.shares) || 0);
    const avgCost = Math.max(0, Number(pos.avgCost) || 0);
    const item = pos.symbolId ? catalogMap?.get?.(pos.symbolId) : null;
    const rt = item ? lookupRtQuote(item, rtQuotes) : null;
    const currency = pos.currency || inferCurrencyForItem(item);
    const fxRate = fx[currency];
    const hasFx = isValidNum(fxRate) && fxRate > 0;
    if (!hasFx) missingFxCurrencies.add(currency);

    const isLive = Boolean(rt && isValidNum(rt.price));
    const currentPrice = pos.symbolId
      ? (isValidNum(rt?.price) ? Number(rt.price) : isValidNum(item?.price) ? Number(item.price) : null)
      : (isValidNum(pos.manualPrice) ? Number(pos.manualPrice) : avgCost);

    const prevClose = item
      ? (isValidNum(rt?.prevClose) ? Number(rt.prevClose) : isValidNum(item.prev_close) ? Number(item.prev_close) : null)
      : null;

    const mvNative = currentPrice != null ? shares * currentPrice : null;
    const costNative = shares * avgCost;
    const pnlNative = mvNative != null ? mvNative - costNative : null;
    const pnlPct = pnlNative != null && costNative > 0 ? (pnlNative / costNative) * 100 : null;
    const dayPnlNative = currentPrice != null && prevClose != null ? shares * (currentPrice - prevClose) : null;

    const mvCny = mvNative != null && hasFx ? mvNative * fxRate : null;
    const costCny = hasFx ? costNative * fxRate : null;
    const pnlCny = pnlNative != null && hasFx ? pnlNative * fxRate : null;
    const dayPnlCny = dayPnlNative != null && hasFx ? dayPnlNative * fxRate : null;

    if (mvCny != null) {
      totalValueCny += mvCny;
      const cat = CAT_LABEL_MAP[pos.category] ? pos.category : "other";
      categoryTotalsCny[cat] += mvCny;
    }
    // Compare cost and value for the same priced positions only.
    if (costCny != null && mvCny != null) totalCostCny += costCny;
    if (dayPnlCny != null) {
      totalDayPnlCny += dayPnlCny;
      hasAnyDayPnl = true;
    }

    return {
      ...pos,
      displayName: pos.name || item?.name || pos.symbolId || "未命名持仓",
      currency,
      categoryLabel: CAT_LABEL_MAP[pos.category] || "其他资产",
      shares,
      avgCost,
      currentPrice,
      isLive,
      delayLabel: !pos.symbolId ? "手动估值" : currentPrice==null ? "报价暂缺" : rt?.delayLabel || "收盘快照",
      mvNative,
      costNative,
      pnlNative,
      pnlPct,
      mvCny,
      costCny,
      pnlCny,
      dayPnlCny,
      weightPct: 0,
    };
  });

  for (const r of rows) {
    r.weightPct = totalValueCny > 0 && r.mvCny != null ? (r.mvCny / totalValueCny) * 100 : null;
  }

  const totalPnlCny = totalValueCny - totalCostCny;
  const totalPnlPct = totalCostCny > 0 ? (totalPnlCny / totalCostCny) * 100 : null;

  return {
    rows,
    priced: rows.filter(r=>r.mvCny!=null).length,
    daily: rows.filter(r=>r.dayPnlCny!=null).length,
    fx,
    missingFxCurrencies: Array.from(missingFxCurrencies),
    categoryTotalsCny,
    totalValueCny,
    totalCostCny,
    totalPnlCny,
    totalPnlPct,
    totalDayPnlCny: hasAnyDayPnl ? totalDayPnlCny : null,
  };
}

export function loadPositions() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
}

function savePositions(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch (_) { return false; }
}

export function initPortfolioTracker({ getCatalog, getRtQuotes, onSyncToCalculator }) {
  const kpiEl = document.getElementById("pf-kpis");
  const tbodyEl = document.getElementById("pf-tbody");
  const footEl = document.getElementById("pf-foot");
  const symSelect = document.getElementById("pf-inp-symbol");
  const nameInp = document.getElementById("pf-inp-name");
  const catSel = document.getElementById("pf-inp-cat");
  const curSel = document.getElementById("pf-inp-cur");
  const sharesInp = document.getElementById("pf-inp-shares");
  const costInp = document.getElementById("pf-inp-cost");
  const manualInp = document.getElementById("pf-inp-manual");
  const manualWrap = document.getElementById("pf-manual-wrap");
  const formEl = document.getElementById("pf-add-form");
  const importInp = document.getElementById("pf-import-file");

  if (!tbodyEl || !formEl) return { refresh() {} };

  let positions = loadPositions();
  let lastSnap = null;
  let catalogPopulated = false;
  const expanded = new Set();
  tbodyEl.addEventListener("click",event=>{
    const button=event.target.closest("[data-pf-more]");
    if (!button) return;
    const key=button.dataset.pfMore;
    if (expanded.has(key)) expanded.delete(key);
    else expanded.add(key);
    const show=expanded.has(key);
    button.closest("tr").classList.toggle("pf-expanded",show);
    button.setAttribute("aria-expanded",String(show));
    button.textContent=show ? "收起" : "明细";
  });
  const toggle = document.getElementById("pf-toggle");
  const manage = document.getElementById("pf-manage");
  const notice = document.getElementById("pf-notice");
  const sync = document.getElementById("btn-pf-sync-calc");
  const table = document.getElementById("pf-holdings");
  const setForm = show => {
    formEl.hidden = !show;
    toggle.setAttribute("aria-expanded",String(show));
    toggle.textContent = show ? "收起表单" : "＋ 新增持仓";
  };
  toggle.onclick = () => setForm(formEl.hidden);
  const commit = next => {
    if (!savePositions(next)) {
      notice.hidden = false;
      notice.textContent = "本机保存失败，原持仓未变。请检查浏览器存储空间。";
      return false;
    }
    notice.hidden = true;
    positions = next;
    return true;
  };
  setForm(!positions.length);

  const populateSymbolOptions = () => {
    const catalog = getCatalog?.();
    if (!symSelect || !catalog || catalog.size === 0 || catalogPopulated) return;
    const opts = [`<option value="">自定义 / 场外手动估值</option>`];
    const sorted = Array.from(catalog.values()).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    for (const it of sorted) {
      opts.push(`<option value="${escHtml(it.id)}">${escHtml(it.id)} · ${escHtml(it.name)}</option>`);
    }
    symSelect.innerHTML = opts.join("");
    catalogPopulated = true;
  };

  symSelect?.addEventListener("change", () => {
    const sid = symSelect.value;
    const it = sid ? getCatalog?.()?.get(sid) : null;
    if (it) {
      if (nameInp) nameInp.value = it.name;
      if (catSel) catSel.value = inferCategoryForItem(it);
      if (curSel) curSel.value = inferCurrencyForItem(it);
      if (costInp && !costInp.value && isValidNum(it.price)) costInp.placeholder = `现价 ${it.price}`;
      manualWrap?.classList.add("hidden");
    } else {
      manualWrap?.classList.remove("hidden");
      if (curSel) curSel.value = "CNY";
    }
  });

  const render = () => {
    populateSymbolOptions();
    const snap = computePortfolioSnapshot(positions, getCatalog?.(), getRtQuotes?.());
    lastSnap = snap;

    const size=snap.rows.length;
    const partial=snap.priced<size;
    const scope=partial ? "已估值" : "持仓";
    sync.hidden=manage.hidden=table.hidden=toggle.hidden=!size;
    if (!size) { setForm(true); manage.open=false; }
    document.getElementById("pf-title").textContent=size ? "持仓与盈亏" : "添加第一笔持仓";
    sync.disabled=partial || snap.totalValueCny<=0;
    if (kpiEl) {
      kpiEl.classList.toggle("pf-empty",!size);
      kpiEl.innerHTML = !size ? `<p>选择标的自动跟踪行情，或手动填写场外基金净值。已有 JSON 备份可直接导入。</p>` : `
        <div class="sim-kpi"><div class="sim-kpi-lbl">${scope}市值 · 元</div><div class="sim-kpi-val">${snap.priced?fmtNum(snap.totalValueCny,2):"—"}</div></div>
        <div class="sim-kpi"><div class="sim-kpi-lbl">浮动盈亏</div><div class="sim-kpi-val ${valClass(snap.totalPnlCny)}">${snap.priced?fmtSigned(snap.totalPnlCny,2):"—"} <small>${snap.totalPnlPct==null?"":fmtSigned(snap.totalPnlPct,2,"%")}</small></div></div>
        <div class="sim-kpi"><div class="sim-kpi-lbl">${scope}成本 · 元</div><div class="sim-kpi-val">${snap.priced?fmtNum(snap.totalCostCny,2):"—"}</div></div>
        <div class="sim-kpi"><div class="sim-kpi-lbl">当日估算 · ${snap.daily}/${size} 笔</div><div class="sim-kpi-val ${valClass(snap.totalDayPnlCny)}">${snap.totalDayPnlCny!=null?fmtSigned(snap.totalDayPnlCny,2):"—"}</div></div>`;
    }
    const status = document.getElementById("pf-scope");
    status.hidden=!partial;
    status.textContent=partial ? `仅计入 ${snap.priced}/${size} 笔。缺少价格或汇率的持仓未参与市值、成本、盈亏及占比计算。` : "";
    if (!size) {
      tbodyEl.replaceChildren();
    } else {
      tbodyEl.innerHTML = snap.rows
        .map((r) => {
          const dec = isValidNum(r.currentPrice) && Number(r.currentPrice) < 20 ? 3 : 2;
          const nameCell = r.symbolId
            ? `<a href="#/symbol/${encodeURIComponent(r.symbolId)}" class="cell-primary">${escHtml(r.displayName)}</a><div class="cell-code">${escHtml(r.symbolId)} · ${escHtml(r.currency)} · ${r.isLive ? "准实时" : escHtml(r.delayLabel)}</div>`
            : `<div class="cell-primary">${escHtml(r.displayName)}</div><div class="cell-code">手动 · ${escHtml(r.currency)}</div>`;
          const priceCell = r.symbolId
            ? fmtNum(r.currentPrice, dec)
            : `<input class="num-input pf-inline-px" type="number" step="0.001" min="0" data-uid="${escHtml(r.uid)}" value="${r.currentPrice ?? ""}" aria-label="手动净值" />`;
          const show=expanded.has(r.uid);
          return `<tr class="${show?"pf-expanded":""}" style="cursor:default">
            <td class="sticky-col"><button type="button" class="ctrl-btn pf-more" data-pf-more="${escHtml(r.uid)}" aria-expanded="${show}">${show?"收起":"明细"}</button>${nameCell}</td>
            <td><span class="muted">${escHtml(r.categoryLabel)}</span></td>
            <td class="num">${fmtNum(r.shares, 2)}</td>
            <td class="num">${fmtNum(r.avgCost, dec)}</td>
            <td class="num">${priceCell}</td>
            <td class="num"><strong>${r.mvCny==null?"—":"¥"+fmtNum(r.mvCny, 2)}</strong></td>
            <td class="num ${valClass(r.pnlCny)}">${r.pnlCny != null ? fmtSigned(r.pnlCny, 2) : "—"}</td>
            <td class="num ${valClass(r.pnlPct)}">${r.pnlPct != null ? fmtArrowChange(r.pnlPct, 2, "%") : "—"}</td>
            <td class="num">${r.weightPct==null?"—":fmtNum(r.weightPct,1)+"%"}</td>
            <td class="num"><button class="ctrl-btn btn-xs btn-danger" data-del-pf="${escHtml(r.uid)}" type="button">删除</button></td>
          </tr>`;
        })
        .join("");

      tbodyEl.querySelectorAll("[data-del-pf]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!commit(positions.filter((p) => p.uid !== btn.dataset.delPf))) return;
          expanded.delete(btn.dataset.delPf);
          render();
        });
      });
      tbodyEl.querySelectorAll(".pf-inline-px").forEach((inp) => {
        inp.addEventListener("change", () => {
          const old = positions.find(p=>p.uid===inp.dataset.uid);
          if (!inp.value || !inp.validity.valid || !commit(positions.map(p =>
            p.uid===inp.dataset.uid ? {...p,manualPrice:Number(inp.value)} : p))) {
            inp.value = old?.manualPrice ?? old?.avgCost ?? "";
            return;
          }
          render();
        });
      });
    }

    if (footEl) {
      const fxNote = [
        snap.fx.USD ? `USD/CNY ≈ ${snap.fx.USD.toFixed(4)}` : "USD/CNY 暂缺",
        snap.fx.HKD ? `HKD/CNY ≈ ${snap.fx.HKD.toFixed(4)}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      footEl.textContent = (size ? "按人民币折算 · "+fxNote+"。当日估算只含有可比前收盘价的持仓。" : "")+"持仓仅保存在此浏览器。";
    }
  };

  formEl.addEventListener("submit", (e) => {
    e.preventDefault();
    const symbolId = symSelect?.value || "";
    const name = (nameInp?.value || "").trim() || symbolId;
    const category = catSel?.value || "other";
    const currency = curSel?.value || "CNY";
    const shares = Math.max(0, Number(sharesInp?.value) || 0);
    const avgCost = Math.max(0, Number(costInp?.value) || 0);
    const manualPrice = symbolId ? null : (isValidNum(manualInp?.value) ? Math.max(0, Number(manualInp.value)) : avgCost);
    if (!name || shares <= 0) return;

    if (!commit([
      ...positions,
      { uid: `pf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`, symbolId, name, category, currency, shares, avgCost, manualPrice },
    ])) return;
    setForm(false);
    if (sharesInp) sharesInp.value = "";
    if (costInp) costInp.value = "";
    if (manualInp) manualInp.value = "";
    if (!symbolId && nameInp) nameInp.value = "";
    render();
  });

  document.getElementById("btn-pf-sync-calc")?.addEventListener("click", () => {
    if (!lastSnap || lastSnap.priced!==lastSnap.rows.length || lastSnap.totalValueCny <= 0) return;
    onSyncToCalculator?.(lastSnap.categoryTotalsCny);

  });

  document.getElementById("btn-pf-csv")?.addEventListener("click", () => {
    if (!lastSnap) return;
    exportCsv(
      `portfolio-${new Date().toISOString().slice(0, 10)}.csv`,
      ["代码", "名称", "分类", "币种", "份额", "成本价", "现价", "折合市值(CNY)", "累计盈亏(CNY)", "收益率(%)", "占比(%)"],
      lastSnap.rows.map((r) => [
        r.symbolId || "MANUAL",
        r.displayName,
        r.categoryLabel,
        r.currency,
        r.shares,
        r.avgCost,
        r.currentPrice,
        r.mvCny != null ? r.mvCny.toFixed(2) : "",
        r.pnlCny != null ? r.pnlCny.toFixed(2) : "",
        r.pnlPct != null ? r.pnlPct.toFixed(2) : "",
        r.weightPct?.toFixed(2) ?? "",
      ])
    );
  });

  document.getElementById("btn-pf-export-json")?.addEventListener("click", () => {
    exportJson(`portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`, { schema_version: 1, exported_at: new Date().toISOString(), positions });
  });

  document.getElementById("btn-pf-import-json")?.addEventListener("click", () => importInp?.click());
  importInp?.addEventListener("change", async () => {
    const file = importInp.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const arr = Array.isArray(parsed) ? parsed : parsed?.positions;
      if (Array.isArray(arr)) {
        const next = arr.filter(x=>x && (x.name || x.symbolId) && isValidNum(x.shares) && Number(x.shares)>0 &&
          isValidNum(x.avgCost) && Number(x.avgCost)>=0 &&
          (x.manualPrice==null || (isValidNum(x.manualPrice) && Number(x.manualPrice)>=0))).map((x, i) => ({
          uid: String(x.uid || `pf-imp-${Date.now()}-${i}`),
          symbolId: String(x.symbolId || ""),
          name: String(x.name || x.symbolId || ""),
          category: String(x.category || "other"),
          currency: String(x.currency || "CNY"),
          shares: Math.max(0, Number(x.shares) || 0),
          avgCost: Math.max(0, Number(x.avgCost) || 0),
          manualPrice: x.manualPrice != null ? Math.max(0, Number(x.manualPrice) || 0) : null,
        }));
        if (!next.length || next.length!==arr.length || new Set(next.map(x=>x.uid)).size!==next.length) throw Error("Invalid positions");
        if (positions.length && !window.confirm(`将用 ${next.length} 笔备份覆盖现有 ${positions.length} 笔持仓，确认导入？`)) return;
        if (!commit(next)) return;
        expanded.clear();
        setForm(false);
        render();
      } else throw Error("Invalid backup");
    } catch (_) {
      window.alert("JSON 备份文件解析失败，请确认格式正确。");
    } finally { importInp.value = ""; }
  });

  document.getElementById("btn-pf-clear")?.addEventListener("click", () => {
    if (!positions.length) return;
    if (!window.confirm("确认清空本地浏览器中保存的全部持仓记录？")) return;
    if (!commit([])) return;
    expanded.clear();
    render();
  });

  render();
  return { refresh() {
    // A quote tick must not replace a manual price while the user is typing.
    if (!tbodyEl.contains(document.activeElement) || !document.activeElement.matches(".pf-inline-px")) render();
  } };
}
