import { shareRoute } from "../navigation.js";
/**
 * Global Flow Radar — Symbol Detail Interactive K-Line View Controller (#/symbol/:id)
 * Vertical modular extraction from main.js:
 *  - 60fps Canvas2D + SVG hybrid OHLCV chart with zoom/pan/slider & 1m-1M granularity
 *  - 15Y columnar lake lazy-loading & official dividend summary strip
 *  - 4D real-world overlays (VRVP, local FIFO cost/markers, V12 price ladder, macro milestones)
 *  - Persistent drawing tools (hline/trend/fib), custom indicator parameters, PNG/CSV export
 */

import { loadLongHistory, loadSymbolHistory } from "../data.js";
import { exportContainerSvgToPng, exportCsv } from "../exporter.js";
import { extractSymbolPositionOverlay } from "../chartOverlays.js";
import { escHtml, fmtSigned, valClass } from "../format.js";
import { DEFAULT_IND_PARAMS, computePeriodReturns, resampleTo4H } from "../indicators.js";
import { fetchWorkerIntraday, getWorkerBaseUrl, getYahooSymbolForItem } from "../providers/worker.js";
import { InteractiveTimeSeriesChart, renderEtfFlowChart } from "../charts.js";
import { lookupRtQuote, quoteStamp } from "../components.js";
import { renderDetailHeader } from "./detailHeader.js";

function initPriceForm(currentQuote, addAlert) {
  const el = id => document.getElementById(id);
  const form = el("detail-alert-form"), toggle = el("btn-detail-alert");
  const input = el("price-limit"), direction = el("price-rule"), notice = el("price-notice");
  const close = () => {
    form.hidden = true;
    toggle.setAttribute("aria-expanded","false");
  };
  function cancel() {
    close();
    toggle.focus({preventScroll:true});
  }
  const hint = () => {
    const {symbol, price, stamp} = currentQuote();
    notice.dataset.tone = "";
    notice.textContent = [symbol,price??"暂无报价",stamp,"仅在本页打开并更新行情时检查，触发一次后停止。"].join(" · ");
  };
  toggle.onclick = () => {
    if (!form.hidden) return close();
    const {price} = currentQuote();
    direction.value = ">=";
    input.value = price ?? "";
    hint();
    form.hidden = false;
    toggle.setAttribute("aria-expanded","true");
    input.focus();
    input.select();
  };
  form.oninput = hint;
  form.onkeydown = e => { if(e.key==="Escape") cancel(); };
  el("price-cancel").onclick = cancel;
  form.onsubmit = e => {
    e.preventDefault();
    const {symbol} = currentQuote();
    const result = addAlert({symbol,op:direction.value,value:input.valueAsNumber});
    notice.dataset.tone = result.error ? "error" : "saved";
    notice.textContent = result.error || (result.persisted ? "已保存本地提醒 " : "浏览器未能保存，仅本次打开有效 ") +
      symbol + (direction.value===">=" ? " ≥ " : " ≤ ") + result.rule.value;
    if (result.error) input.focus();
  };
  return close;
}

function toggleDetailRangeControls(isIntraday) {
  document.getElementById("detail-range-group")?.classList.toggle("hidden", isIntraday);
  document.getElementById("detail-date-inputs")?.classList.toggle("hidden", isIntraday);
  document.getElementById("btn-detail-intraday-refresh")?.classList.toggle("hidden", !isIntraday);
}

export function renderDetailPeriodReturns(dailyBars, item, rt) {
  const box = document.getElementById("detail-period-returns");
  if (!box) return;
  const rows = computePeriodReturns(dailyBars, rt?.price ?? item?.price,
    rt ? rt.changePct : item?.change_pct, rt?.quoteTime?.slice(0,10) || item?.as_of);
  if (!rows.length) {
    box.innerHTML = "";
    return;
  }
  const key = JSON.stringify(rows);
  if (box.dataset.key === key && box.childElementCount) return;
  box.dataset.key = key;
  box.innerHTML = rows
    .map(
      (r) => `<div class="period-cell">
        <div class="period-lbl">${r.label}</div>
        <div class="period-val ${valClass(r.pct)}">${r.pct != null ? fmtSigned(r.pct, 2, "%") : "—"}</div>
      </div>`
    )
    .join("");
}

function syncDrawToolButtons(tool) {
  const bar = document.getElementById("detail-draw-bar");
  bar?.querySelectorAll("[data-tool]").forEach((btn) => btn.classList.toggle("active", btn.dataset.tool === tool));
  const hint = document.getElementById("draw-hint-text");
  if (!hint) return;
  const hints = {
    none: "按日期与价格锚定保存在本地，按 ESC 退出绘制",
    hline: "水平线模式：在主图任意位置点击 1 次放置水平参考线",
    trend: "趋势线模式：在主图依次点击起点和终点绘制（自动标注涨跌幅）",
    fib: "斐波那契模式：在主图依次点击波段起点和终点绘制回撤带",
  };
  hint.textContent = hints[tool] || hints.none;
}

function syncDrawCount(count) {
  const badge = document.getElementById("draw-count-badge");
  if (badge) badge.textContent = count > 0 ? ` (${count})` : "";
}

function getDrawingScope(symbolId, gran) {
  return gran && (gran.endsWith("m") || gran === "4H") ? `${symbolId}:${gran}` : `${symbolId}:daily`;
}

export function initSymbolDetailView({
  state,
  saveKlinePrefs,
  toggleWatchlist,
  addAlert,
} = {}) {
  const closePriceForm = initPriceForm(() => {
    const item = state.catalog.get(state.activeSymbol);
    const rt = lookupRtQuote(item,state.rtQuotes);
    return {symbol:state.activeSymbol,price:rt?.price??item?.price,stamp:quoteStamp(item||{},rt)};
  },addAlert);
  function syncIndicatorButtons() {
    const bar = document.getElementById("detail-indicator-bar");
    if (!bar) return;
    bar.querySelectorAll("[data-overlay]").forEach((btn) => {
      btn.classList.toggle("active", state.klinePrefs.overlays.includes(btn.dataset.overlay));
    });
    bar.querySelector("[data-sub-vol]")?.classList.toggle("active", state.klinePrefs.showVol);
    bar.querySelectorAll("[data-osc]").forEach((btn) => {
      btn.classList.toggle("active", state.klinePrefs.subOsc === btn.dataset.osc);
    });
  }

  let rangeRequest = 0;
  function updateHistoryNote() {
    const bars = state.detailDailyBars;
    const foot = document.getElementById("foot-detail-kline");
    if (!bars?.length || !foot) return;
    const unit = state.detailVolUnit === "HKD" ? " · 成交量列为恒指日成交额（港元）" : "";
    foot.textContent = `${state.detailLongLoaded ? "长期历史" : "历史日线"} · ${bars[0][0]} 至 ${bars.at(-1)[0]} · 共 ${bars.length} 个交易日 · ${state.detailDataSource}${unit}`;
  }

  function setExportReady(ready) {
    for (const id of ["btn-detail-csv", "btn-detail-png"]) {
      document.getElementById(id).disabled = !ready;
    }
    if (!ready) {
      state.detailChart?.setData([]);
      document.getElementById("foot-detail-kline").textContent = "";
      for (const id of ["detail-date-start", "detail-date-end"]) document.getElementById(id).value = "";
    }
  }

  function prepareChart(chartBox, item, gran) {
    if (!state.detailChart) {
      state.detailChart = new InteractiveTimeSeriesChart(chartBox, {
        mode: "ohlcv",
        overlays: state.klinePrefs.overlays,
        showVol: state.klinePrefs.showVol,
        subOsc: state.klinePrefs.subOsc,
        indParams: state.klinePrefs.params,
        onDrawToolChanged: syncDrawToolButtons,
        onDrawingsChanged: syncDrawCount,
        onRangeChanged: (s, e) => {
          const sIn = document.getElementById("detail-date-start");
          const eIn = document.getElementById("detail-date-end");
          if (sIn && s.length === 10) sIn.value = s;
          if (eIn && e.length === 10) eIn.value = e;
        },
      });
    } else {
      state.detailChart.container = chartBox;
    }

    const chart = state.detailChart;
    chart.granularity = gran;
    chart.setDrawTool("none");
    chart.setDrawingScope(getDrawingScope(item.id, gran));
    chart.contextOverlays = state.dailyOverlays || {positionOverlay:null, ladderLevels:null};
  }

  async function loadIntraday(item, gran) {
    const seq = ++state.detailLoadSeq;
    setExportReady(false);
    const chartBox = document.getElementById("chart-detail-kline");
    const subEl = document.getElementById("detail-chart-sub");
    const foot = document.getElementById("foot-detail-kline");
    const yfSym = getYahooSymbolForItem(item);

    toggleDetailRangeControls(true);
    if (!yfSym || !getWorkerBaseUrl()) {
      chartBox.innerHTML = `<div class="chart-empty">当前标的暂不支持分钟分时或未启用中转节点，请切回日线/周线/月线。</div>`;
      return;
    }

    chartBox.innerHTML = `<div class="chart-empty">正在通过 Cloudflare Workers 拉取 ${escHtml(yfSym)} (${escHtml(gran)}) 盘中分时 K 线...</div>`;
    try {
      const reqInterval = gran === "4H" ? "60m" : gran;
      const reqRange = gran === "4H" || gran === "60m" ? "6mo" : gran === "1m" ? "5d" : "1mo";
      const data = await fetchWorkerIntraday(yfSym, reqInterval, reqRange);
      if (seq !== state.detailLoadSeq || state.activeSymbol !== item.id || state.detailGran !== gran) return;
      const bars = gran === "4H" ? resampleTo4H(data.bars) : data.bars;
      if (!bars?.length) {
        chartBox.innerHTML = `<div class="chart-empty">当前区间暂无有效 ${escHtml(gran)} 分时 K 线，可尝试切换 5分/15分/1时/4时 或日线。</div>`;
        return;
      }
      state.lastIntradaySyncAt = Date.now();
      prepareChart(chartBox, item, gran);
      state.detailChart.setData(bars, { resetRange: true, defaultRange: "ALL", prevClose: data.prevClose, initialVisibleBars: 140 });
      setExportReady(true);
      if (subEl) subEl.textContent = `盘中 ${gran} K 线（已载入 ${bars.length} 根 · 指标按全量计算 · 支持拖动/双指缩放查看更早数据）`;
      if (foot) foot.textContent = `数据来源：${data.source} · 时区 ${data.timezone} · 最新时间 ${data.quoteTime || bars[bars.length - 1][0]}`;
    } catch (err) {
      if (seq !== state.detailLoadSeq || state.activeSymbol !== item.id || state.detailGran !== gran) return;
      chartBox.innerHTML = `<div class="chart-empty">分时拉取失败（${escHtml(err?.message || "网络异常")}），请点击“刷新分时”或切回日线视图。</div>`;
    }
  }

  async function open(symId, gran = "1D") {
    closePriceForm();
    const seq = ++state.detailLoadSeq;
    setExportReady(false);
    state.dailyOverlays = null;
    state.detailDailyBars = null;
    state.detailGran = gran;
    state.detailLongLoaded = false;
    for (const id of ["detail-period-returns", "detail-sub", "detail-price", "detail-change", "detail-freshness",
      "detail-metrics-grid", "detail-chart-sub", "chart-detail-kline"]) document.getElementById(id)?.replaceChildren();
    document.getElementById("detail-etf-flow-card")?.classList.add("hidden");
    document.getElementById("detail-dividends-strip")?.classList.add("hidden");
    const item = state.catalog.get(symId);
    document.getElementById("symbol-detail-view")?.classList.toggle("unknown-symbol",!item);
    document.querySelector("#symbol-detail-view .detail-actions")?.classList.toggle("hidden", !item);
    if (!item) {
      for (const id of ["detail-session","detail-audit","detail-data-fields","detail-official-links",
        "detail-flow-summary","chart-detail-etf-flow","detail-dividends-strip"]) {
        const el = document.getElementById(id);
        el?.replaceChildren();
        if (el) delete el.dataset.key;
      }
      document.getElementById("detail-evidence").open = false;
      const nameEl = document.getElementById("detail-name");
      if (nameEl) nameEl.textContent = `未找到标的：${symId}`;
      return;
    }

    const rt = lookupRtQuote(item, state.rtQuotes);
    renderDetailHeader(item, rt, state.watchlist.includes(item.id));
    const radarLink = document.getElementById("btn-detail-radar");
    if (radarLink) radarLink.href = `#/tab/radar?sym=${encodeURIComponent(item.id)}`;

    const chartBox = document.getElementById("chart-detail-kline");
    const flowCard = document.getElementById("detail-etf-flow-card");
    const subEl = document.getElementById("detail-chart-sub");
    chartBox.innerHTML = '<div class="chart-empty">正在加载历史价格和成交量…</div>';
    document.querySelectorAll("#detail-gran-group .range-btn").forEach(b => b.classList.toggle("active", b.dataset.gran === gran));
    document.querySelectorAll("#detail-range-group .range-btn").forEach(b => b.classList.toggle("active", b.dataset.range === "1Y"));
    toggleDetailRangeControls(false);
    if (subEl) subEl.textContent = "选择周期或起止日期，也可以拖动图表、双指缩放。";

    const histData = await loadSymbolHistory(item.id);
    if (seq !== state.detailLoadSeq || state.activeSymbol !== item.id) return;
    state.detailDataSource = histData?.data_source || item.data_source || "Yahoo Finance";
    state.detailVolUnit = histData?.volume_unit || item.volume_unit || null;

    if (!histData || !histData.bars?.length) {
      chartBox.innerHTML = '<div class="chart-empty">暂时没有可用的日线。<button type="button" class="ctrl-btn">重新加载</button></div>';
      chartBox.querySelector("button").onclick = () => open(item.id, gran);
      return;
    }

    state.detailDailyBars = histData.bars;
    updateHistoryNote();
    renderDetailPeriodReturns(histData.bars, item, lookupRtQuote(item,state.rtQuotes));
    prepareChart(chartBox, item, gran);
    syncIndicatorButtons();
    document.getElementById("btn-detail-log")?.classList.toggle("active", Boolean(state.detailChart.logScale));

    let posOverlay = null;
    try {
      const localTxs = JSON.parse(localStorage.getItem("gfr_wealth_lots_v1") || "[]");
      posOverlay = extractSymbolPositionOverlay(item.id, localTxs, rt?.price ?? item.price);
    } catch (_) {}
    state.dailyOverlays = state.detailChart.contextOverlays = { positionOverlay: posOverlay, ladderLevels: null };
    state.detailChart.setData(histData.bars, { resetRange: true, defaultRange: "1Y", prevClose: null });
    setExportReady(true);
    const engBadge = document.getElementById("detail-engine-badge");
    if (engBadge) {
      engBadge.textContent = state.detailChart.hybridCanvasActive ? "交互图" : "矢量图";
    }
    import("../signalScanner.js")
      .then(({ evaluateInstrumentSetup }) => {
        if (seq !== state.detailLoadSeq || state.activeSymbol !== item.id || !state.detailChart) return;
        const ev = evaluateInstrumentSetup(item, state.detailDailyBars, { latest: state.latest });
        if (ev?.ladder) state.detailChart.setContextOverlays({ ladderLevels: ev.ladder });
      })
      .catch(() => {});

    if (Array.isArray(histData.etf_flows) && histData.etf_flows.length > 0 && flowCard) {
      flowCard.classList.remove("hidden");
      const recs = histData.etf_flows.map(([d, _sh, fl]) => ({ date: d, cn_etf_net_flow_yi: fl }));
      renderEtfFlowChart(document.getElementById("chart-detail-etf-flow"), recs, "3M");
    }
  }

  function bindControls() {
    document.getElementById("btn-detail-watch")?.addEventListener("click", () => {
      if (state.activeSymbol) toggleWatchlist(state.activeSymbol);
    });

    document.getElementById("btn-detail-share")?.addEventListener("click", e => shareRoute(e.currentTarget, location.hash));


    document.getElementById("detail-gran-group")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".range-btn");
      if (!btn || !state.activeSymbol) return;
      const gran = btn.dataset.gran;
      const item = state.catalog.get(state.activeSymbol);
      if (!item) return;

      e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
      state.detailGran = gran;

      if (gran.endsWith("m") || gran === "4H") {
        loadIntraday(item, gran);
      } else {
        if (!state.detailDailyBars?.length) return open(item.id, gran);
        state.detailLoadSeq += 1;
        toggleDetailRangeControls(false);
        const subEl = document.getElementById("detail-chart-sub");
        if (subEl) subEl.textContent = "支持日线、周线、月线和盘中分时。实际可用的交易日区间见图下方。";
        updateHistoryNote();
        if (state.detailChart && state.detailDailyBars?.length) {
          prepareChart(document.getElementById("chart-detail-kline"), item, gran);
          state.detailChart.setData(state.detailDailyBars, { resetRange: true, defaultRange: "1Y", prevClose: null });
          setExportReady(true);
          document.querySelectorAll("#detail-range-group .range-btn").forEach(b => b.classList.toggle("active", b.dataset.range === "1Y"));
        }
      }
    });

    document.getElementById("btn-detail-intraday-refresh")?.addEventListener("click", () => {
      if (!state.activeSymbol || !(state.detailGran.endsWith("m") || state.detailGran === "4H")) return;
      const item = state.catalog.get(state.activeSymbol);
      if (item) loadIntraday(item, state.detailGran);
    });

    document.getElementById("detail-indicator-bar")?.addEventListener("click", (e) => {
      const ovBtn = e.target.closest("[data-overlay]");
      if (ovBtn) {
        const key = ovBtn.dataset.overlay;
        if (state.klinePrefs.overlays.includes(key)) {
          state.klinePrefs.overlays = state.klinePrefs.overlays.filter((x) => x !== key);
        } else {
          state.klinePrefs.overlays = [...state.klinePrefs.overlays, key];
        }
        saveKlinePrefs(state.klinePrefs);
        syncIndicatorButtons();
        if (state.detailChart) state.detailChart.toggleOverlay(key);
        return;
      }

      const volBtn = e.target.closest("[data-sub-vol]");
      if (volBtn) {
        state.klinePrefs.showVol = !state.klinePrefs.showVol;
        saveKlinePrefs(state.klinePrefs);
        syncIndicatorButtons();
        if (state.detailChart) state.detailChart.setShowVol(state.klinePrefs.showVol);
        return;
      }

      const oscBtn = e.target.closest("[data-osc]");
      if (oscBtn) {
        const name = oscBtn.dataset.osc;
        state.klinePrefs.subOsc = state.klinePrefs.subOsc === name ? "NONE" : name;
        saveKlinePrefs(state.klinePrefs);
        syncIndicatorButtons();
        if (state.detailChart) state.detailChart.setSubOsc(name);
      }
    });

    const syncParamInputs = () => {
      const p = state.klinePrefs.params || DEFAULT_IND_PARAMS;
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      setVal("inp-ind-ma", (p.ma || DEFAULT_IND_PARAMS.ma).join(","));
      setVal("inp-ind-ema", (p.ema || DEFAULT_IND_PARAMS.ema).join(","));
      setVal("inp-ind-boll", (p.boll || DEFAULT_IND_PARAMS.boll).join(","));
      setVal("inp-ind-super", (p.super || DEFAULT_IND_PARAMS.super).join(","));
      setVal("inp-ind-macd", (p.macd || DEFAULT_IND_PARAMS.macd).join(","));
      setVal("inp-ind-rsi", (p.rsi || DEFAULT_IND_PARAMS.rsi).join(","));
      setVal("inp-ind-atr", String(p.atr || DEFAULT_IND_PARAMS.atr));
    };
    const parseTuple = (str, fallback, minV = 1, maxV = 900) => {
      const nums = String(str || "").split(/[,，\s]+/).map(Number).filter((n) => Number.isFinite(n) && n >= minV && n <= maxV);
      if (nums.length !== fallback.length) return [...fallback];
      return nums;
    };
    document.getElementById("btn-toggle-ind-params")?.addEventListener("click", (e) => {
      const panel = document.getElementById("ind-params-panel");
      const openFlag = panel?.classList.toggle("hidden") === false;
      e.currentTarget.classList.toggle("active", openFlag);
      if (openFlag) syncParamInputs();
    });
    document.getElementById("btn-ind-params-apply")?.addEventListener("click", () => {
      const next = {
        ma: parseTuple(document.getElementById("inp-ind-ma")?.value, DEFAULT_IND_PARAMS.ma),
        ema: parseTuple(document.getElementById("inp-ind-ema")?.value, DEFAULT_IND_PARAMS.ema),
        boll: parseTuple(document.getElementById("inp-ind-boll")?.value, DEFAULT_IND_PARAMS.boll, 0.5, 500),
        super: parseTuple(document.getElementById("inp-ind-super")?.value, DEFAULT_IND_PARAMS.super, 0.5, 500),
        macd: parseTuple(document.getElementById("inp-ind-macd")?.value, DEFAULT_IND_PARAMS.macd),
        rsi: parseTuple(document.getElementById("inp-ind-rsi")?.value, DEFAULT_IND_PARAMS.rsi),
        atr: Math.max(2, Math.min(200, Number(document.getElementById("inp-ind-atr")?.value) || DEFAULT_IND_PARAMS.atr)),
      };
      state.klinePrefs.params = next;
      saveKlinePrefs(state.klinePrefs);
      syncParamInputs();
      state.detailChart?.setIndParams(next);
    });
    document.getElementById("btn-ind-params-reset")?.addEventListener("click", () => {
      state.klinePrefs.params = { ...DEFAULT_IND_PARAMS };
      saveKlinePrefs(state.klinePrefs);
      syncParamInputs();
      state.detailChart?.setIndParams(state.klinePrefs.params);
    });

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (state.detailChart && state.activeSymbol) state.detailChart.render();
      }, 180);
    });

    syncParamInputs();
    syncIndicatorButtons();

    document.getElementById("detail-range-group")?.addEventListener("click", async (e) => {
      const btn = e.target.closest(".range-btn");
      if (!btn || !state.detailChart || !state.detailDailyBars?.length) return;
      const request = ++rangeRequest;
      const range = btn.dataset.range;
      e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));

      if (["10Y", "15Y", "ALL"].includes(range) && state.activeSymbol && !state.detailLongLoaded) {
        const symId = state.activeSymbol;
        const seq = state.detailLoadSeq;
        const shard = await loadLongHistory(symId).catch(() => null);
        if (request !== rangeRequest || seq !== state.detailLoadSeq || state.activeSymbol !== symId) return;
        if (shard) {
          const { decodeColumnarBars, summarizeDividends } = await import("../columnar.js");
          if (request !== rangeRequest || seq !== state.detailLoadSeq || state.activeSymbol !== symId) return;
          const longBars = decodeColumnarBars(shard);
          state.detailLongLoaded = longBars.length > 0;
          if (longBars.length > state.detailDailyBars.length && longBars.at(-1)[0] >= state.detailDailyBars.at(-1)[0]) {
            state.detailDailyBars = longBars;
            state.detailDataSource = shard.source || "Columnar Lake";
            state.detailChart.setData(longBars, { resetRange: true, defaultRange: range, prevClose: null });
          } else {
            state.detailChart.applyRangePreset(range);
          }
          updateHistoryNote();
          const divBox = document.getElementById("detail-dividends-strip");
          const item = state.catalog.get(symId);
          const divSum = summarizeDividends(shard.divs, item?.price, item?.as_of);
          if (divBox && divSum.count > 0) {
            divBox.classList.remove("hidden");
            divBox.innerHTML = `<span class="v13-div-lbl">官方历年分红/派息 (${divSum.count} 次${divSum.ttmYieldPct != null ? ` · 近12个月派息 ${divSum.ttmSum} / TTM股息率 ${divSum.ttmYieldPct}%` : ""})：</span>` +
              divSum.recent.map(([d, a]) => `<span class="v13-div-pill">${escHtml(d)} <strong>${a}</strong></span>`).join("");
          }
          return;
        }
        document.getElementById("foot-detail-kline").textContent = "长期数据暂缺，当前仅展示已有日线。可再次点击重试。";
      }
      state.detailChart.applyRangePreset(range);
    });

    const applyDetailDates = () => {
      rangeRequest++;
      state.detailChart?.applyDateRange(
        document.getElementById("detail-date-start")?.value,
        document.getElementById("detail-date-end")?.value
      );
    };
    document.getElementById("detail-date-start")?.addEventListener("change", applyDetailDates);
    document.getElementById("detail-date-end")?.addEventListener("change", applyDetailDates);

    document.getElementById("btn-detail-log")?.addEventListener("click", (e) => {
      if (!state.detailChart) return;
      const next = !state.detailChart.logScale;
      state.detailChart.toggleLogScale(next);
      e.currentTarget.classList.toggle("active", next);
    });

    document.getElementById("detail-draw-bar")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tool]");
      if (!btn || !state.detailChart) return;
      const tool = btn.dataset.tool;
      state.detailChart.setDrawTool(state.detailChart.drawTool === tool && tool !== "none" ? "none" : tool);
    });
    document.getElementById("btn-draw-undo")?.addEventListener("click", () => state.detailChart?.undoDrawing());
    document.getElementById("btn-draw-clear")?.addEventListener("click", () => state.detailChart?.clearDrawings());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.activeSymbol && state.detailChart?.drawTool && state.detailChart.drawTool !== "none") {
        state.detailChart.setDrawTool("none");
      }
    });

    document.getElementById("btn-detail-png")?.addEventListener("click", () => {
      if (!state.activeSymbol) return;
      const item = state.catalog.get(state.activeSymbol);
      exportContainerSvgToPng(document.getElementById("chart-detail-kline"), `${state.activeSymbol}-${state.detailGran}.png`, {
        title: `${item?.name || state.activeSymbol} (${state.activeSymbol} · ${state.detailGran})`,
      });
    });
    document.getElementById("btn-detail-csv")?.addEventListener("click", () => {
      const rows = state.detailChart?.displayRows;
      if (!state.activeSymbol || !rows?.length) return;
      exportCsv(
        `${state.activeSymbol}-${state.detailGran}.csv`,
        ["时间", "开盘", "最高", "最低", "收盘", "成交量"],
        rows.map((b) => [b[0], b[1], b[2], b[3], b[4], b[5] ?? ""])
      );
    });
  }

  bindControls();

  return {
    open,
    loadIntraday,
    renderDetailHeader,
    renderPeriodReturns: renderDetailPeriodReturns,
  };
}
