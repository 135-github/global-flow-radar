/**
 * Global Flow Radar V7.0 — Ad-hoc Global Symbol Explorer (#/explore/:code)
 * Lets users inspect ANY non-preset A-share / HK / US stock or ETF on demand via
 * the existing Cloudflare Worker proxy, complete with interactive SVG price+volume chart,
 * official exchange/SEC/CNINFO/HKEXnews links, and a 1-click custom_symbols.json snippet.
 */

import { escHtml, fmtArrowChange, fmtNum, fmtSigned, getCssVar, isValidNum, valClass } from "../format.js";
import { attachSimpleHover, fmtCompactVol } from "../chartUtils.js";
import { getOfficialLinks } from "../links.js";
import { fetchWorkerIntraday, fetchWorkerQuotes } from "../providers/worker.js";
import { buildMacroChartSvg } from "./macroView.js";

function cssColor(name, fallback) {
  if (typeof document === "undefined" || typeof getComputedStyle === "undefined") return fallback;
  return getCssVar(name) || fallback;
}

/**
 * Pure ticker normalizer (exported for Node unit tests).
 * Supports: 600519 / 511360 / 000858.SZ / sh600519 / 00700 / 0700.HK / NVDA / BRK-B / ^GSPC
 */
export function parseAdhocSymbol(rawInput) {
  const s = String(rawInput || "").trim().toUpperCase();
  if (!s || s.length > 16 || /[^A-Z0-9._^=-]/.test(s)) return null;

  // 1. Explicit A-share prefix/suffix or bare 6-digit code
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

  // 2. HK stock/ETF (4-5 digits, optional .HK or HK prefix)
  const hkMatch = s.match(/^(?:HK)?(\d{4,5})(?:\.HK)?$/);
  if (hkMatch) {
    const digits = hkMatch[1];
    const trimmed = digits.replace(/^0+/, "") || "0";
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

  // 3. US stock / ETF / Index / Future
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

function calcSimpleEma(values, period = 20) {
  const k = 2 / (period + 1);
  let ema = null;
  return values.map((v) => {
    if (!isValidNum(v)) return null;
    const n = Number(v);
    ema = ema === null ? n : n * k + ema * (1 - k);
    return Number(ema.toFixed(4));
  });
}

export function initExplorerView() {
  const ui = {
    parsed: null,
    gran: "60m",
    range: "6mo",
    reqSeq: 0,
  };

  async function loadAndRender() {
    if (!ui.parsed) return;
    const seq = ++ui.reqSeq;
    const p = ui.parsed;

    const titleEl = document.getElementById("explorer-name");
    const subEl = document.getElementById("explorer-sub");
    const priceEl = document.getElementById("explorer-price");
    const chgEl = document.getElementById("explorer-change");
    const freshEl = document.getElementById("explorer-freshness");
    const metricsEl = document.getElementById("explorer-metrics");
    const chartEl = document.getElementById("chart-explorer");
    const footEl = document.getElementById("foot-explorer");
    const linksEl = document.getElementById("explorer-official-links");
    const snippetEl = document.getElementById("explorer-config-snippet");

    if (titleEl) titleEl.textContent = p.name;
    if (subEl) subEl.textContent = `${p.symbol} · ${p.exchange} · ${p.region} · 即时按需查询（未写入仓库快照）`;
    if (chartEl) chartEl.innerHTML = `<div class="chart-empty">正在通过边缘中转节点拉取 ${escHtml(p.symbol)} 实时行情与 K 线...</div>`;
    if (snippetEl) snippetEl.textContent = buildCustomSymbolSnippet(p);

    // Render authoritative official links immediately (even while chart loads!)
    if (linksEl) {
      const links = getOfficialLinks(p);
      const auth = links.filter((l) => l.tier === "authority");
      const ref = links.filter((l) => l.tier !== "authority");
      const mk = (lk) => `<a class="ext-link-btn ${lk.tier === "authority" ? "ext-link-auth" : ""}" href="${escHtml(lk.url)}" target="_blank" rel="noopener noreferrer">${escHtml(lk.label)} &#8599;</a>`;
      linksEl.innerHTML =
        (auth.length ? `<span class="muted">法定公告与官方核验：</span>` + auth.map(mk).join("") : "") +
        (ref.length ? `<span class="muted" style="margin-left:${auth.length ? "6px" : "0"}">行情参考：</span>` + ref.map(mk).join("") : "");
    }

    const [quoteRes, chartRes] = await Promise.allSettled([
      fetchWorkerQuotes([p.symbol], 9000),
      fetchWorkerIntraday(p.symbol, ui.gran, ui.range, 11000),
    ]);
    if (seq !== ui.reqSeq) return; // stale request

    const quote = quoteRes.status === "fulfilled" ? quoteRes.value?.[p.symbol] : null;
    const chart = chartRes.status === "fulfilled" ? chartRes.value : null;
    const bars = chart?.bars || [];

    const px = quote?.price ?? chart?.price ?? (bars.length ? bars[bars.length - 1][4] : null);
    const prevClose = quote?.prevClose ?? chart?.prevClose ?? null;
    const chgPct = quote?.changePct ?? (isValidNum(px) && isValidNum(prevClose) && prevClose > 0 ? ((px - prevClose) / prevClose) * 100 : null);
    const dec = isValidNum(px) && Number(px) < 20 ? 3 : 2;
    const cur = chart?.currency || p.currency || "";

    if (priceEl) priceEl.textContent = isValidNum(px) ? `${fmtNum(px, dec)} ${cur}` : "暂未取得报价";
    if (chgEl) {
      chgEl.className = `detail-change ${valClass(chgPct)}`;
      chgEl.textContent = fmtArrowChange(chgPct, 2, "%");
    }
    if (freshEl) {
      const qt = quote?.quoteTime || chart?.quoteTime;
      freshEl.textContent = qt
        ? `即时中转报价 · ${qt} · ${quote?.source || chart?.source || "CF中转"}`
        : "若未返回报价，请检查代码后缀（如 A股 600519 / 港股 00700 / 美股 NVDA）或确认中转节点在线";
    }

    // Compute window high/low/drawdown from returned bars
    const closes = bars.map((b) => Number(b[4])).filter(Number.isFinite);
    const wHigh = closes.length ? Math.max(...closes) : null;
    const wLow = closes.length ? Math.min(...closes) : null;
    const wRet = closes.length >= 2 && closes[0] > 0 ? ((closes[closes.length - 1] / closes[0]) - 1) * 100 : null;
    const wDd = wHigh && isValidNum(px) ? ((px - wHigh) / wHigh) * 100 : null;

    if (metricsEl) {
      const cells = [
        ["昨收", fmtNum(prevClose, dec)],
        ["今开", fmtNum(quote?.open, dec)],
        ["日内高 / 低", `${fmtNum(quote?.high, dec)} / ${fmtNum(quote?.low, dec)}`],
        ["成交量", quote?.volume ? fmtCompactVol(quote.volume) : "—"],
        ["窗口区间", wLow != null && wHigh != null ? `${fmtNum(wLow, dec)} ~ ${fmtNum(wHigh, dec)}` : "—"],
        ["窗口涨跌幅", fmtSigned(wRet, 2, "%")],
        ["距窗口高点", fmtSigned(wDd, 2, "%")],
        ["K 线样本", `${bars.length} 根 (${ui.gran} / ${ui.range})`],
      ];
      metricsEl.innerHTML = cells
        .map(([l, v]) => `<div class="dm-cell"><div class="dm-lbl">${escHtml(l)}</div><div class="dm-val">${escHtml(v)}</div></div>`)
        .join("");
    }

    if (chartEl) {
      if (bars.length < 2) {
        const errMsg = chartRes.status === "rejected" ? chartRes.reason?.message || "中转拉取失败" : "未返回有效走势数据";
        chartEl.innerHTML = `<div class="chart-empty">暂未获取到 ${escHtml(p.symbol)} 的历史走势（${escHtml(errMsg)}）。你仍可使用上方官方链接直达交易所 / SEC / 巨潮公告核验。</div>`;
      } else {
        const dates = bars.map((b) => b[0]);
        const cVals = bars.map((b) => b[4]);
        const vVals = bars.map((b) => b[5] || 0);
        const ema20 = calcSimpleEma(cVals, 20);
        const cGold = cssColor("--s-1", "#F0B90B");
        const cBlue = cssColor("--s-2", "#38BDF8");
        const { html, xPos } = buildMacroChartSvg({
          W: 880,
          H: 290,
          dates,
          bars: vVals.some((v) => v > 0) ? { label: "成交量", values: vVals, posColor: cBlue, negColor: cBlue, axis: "right", opacity: 0.22 } : null,
          leftSeries: [
            { label: `${p.symbol} 收盘`, values: cVals, color: cGold, area: true, width: 2.1 },
            { label: "EMA20", values: ema20, color: cBlue, dashed: true, width: 1.4 },
          ],
          leftFmt: (v) => v.toFixed(dec),
          rightFmt: (v) => fmtCompactVol(v),
          ariaLabel: `${p.symbol} 即时走势图`,
        });
        chartEl.innerHTML = html;
        if (xPos.length) {
          attachSimpleHover(chartEl, xPos, (i) => {
            const b = bars[i];
            return `
              <div class="tt-date">${escHtml(b[0])}</div>
              <div class="tt-row"><span style="color:${cGold}">收盘</span><strong>${fmtNum(b[4], dec)}</strong></div>
              <div class="tt-row"><span>开 / 高 / 低</span><span>${fmtNum(b[1], dec)} / ${fmtNum(b[2], dec)} / ${fmtNum(b[3], dec)}</span></div>
              ${b[5] > 0 ? `<div class="tt-row"><span style="color:${cBlue}">成交量</span><span>${escHtml(fmtCompactVol(b[5]))}</span></div>` : ""}`;
          });
        }
      }
    }

    if (footEl) {
      footEl.textContent = `即时按需查询仅经 Cloudflare Worker 实时转发公开行情，不修改仓库快照；如需纳入每日自动采集与 5 年完整复权日线，请复制下方配置至 config/custom_symbols.json。`;
    }
  }

  function bindEvents() {
    document.getElementById("btn-explorer-back")?.addEventListener("click", () => {
      if (window.history.length > 1) window.history.back();
      else window.location.hash = "#/tab/overview";
    });
    document.querySelectorAll("[data-exp-gran]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.gran = btn.dataset.expGran;
        ui.range = btn.dataset.expRange;
        document.querySelectorAll("[data-exp-gran]").forEach((b) => b.classList.toggle("active", b === btn));
        loadAndRender();
      });
    });
    document.getElementById("btn-explorer-copy")?.addEventListener("click", async () => {
      const txt = document.getElementById("explorer-config-snippet")?.textContent || "";
      const btn = document.getElementById("btn-explorer-copy");
      try {
        await navigator.clipboard.writeText(txt);
        if (btn) {
          const orig = btn.textContent;
          btn.textContent = "已复制 JSON 片段";
          setTimeout(() => { btn.textContent = orig; }, 1800);
        }
      } catch (_) {}
    });
  }

  bindEvents();

  function open(rawCode) {
    const parsed = parseAdhocSymbol(rawCode);
    if (!parsed) {
      const chartEl = document.getElementById("chart-explorer");
      if (chartEl) chartEl.innerHTML = `<div class="chart-empty">无法识别的代码格式：${escHtml(rawCode)}。请输入 A 股 6 位代码（如 600519）、港股代码（如 00700）或美股代码（如 NVDA / BRK-B）。</div>`;
      return;
    }
    ui.parsed = parsed;
    loadAndRender();
  }

  return { open };
}
