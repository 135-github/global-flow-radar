import { mergeQuotes, RealtimePoller } from "./realtime.js";
import { isValidNum } from "../format.js";
import { getMarketSessions, getTradingStatus } from "../marketClock.js";
import { lookupRtQuote, updateMetaLine } from "../components.js";
import { updateMarkets } from "../markets.js";

function fmtCountdown(sec) {
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return s > 0 ? `${m}分${s}秒` : `${m}分钟`;
  }
  return `${sec}s`;
}

export function startRealtimePoller({
  intervalMs,
  pill,
  state,
  onQuotesMerge,
  refreshSidePanel,
  redrawVisuals,
}) {
  const poller = new RealtimePoller({
    intervalMs,
    getTargets: () => Array.from(state.catalog.values()).map((x) => x.qt).filter(Boolean),
    isTradingNow: () => getTradingStatus(new Date()).any,
    getTradingStatus: () => getTradingStatus(new Date()),
    onQuotes: (quotes) => {
      state.prevPrices.clear();
      for (const [id, item] of state.catalog.entries()) {
        const cur = lookupRtQuote(item, state.rtQuotes)?.price ?? item.price;
        if (isValidNum(cur)) state.prevPrices.set(id, cur);
      }
      onQuotesMerge(quotes, mergeQuotes);
      updateMarkets(state.latest, state.rtQuotes);
      if (state.activeSymbol) {
        const item = state.catalog.get(state.activeSymbol);
        if (item) {
          const rt = lookupRtQuote(item, state.rtQuotes);
          state.symbolDetailCtrl?.renderDetailHeader(item, rt, state.watchlist.includes(item.id));
          if (state.detailDailyBars) state.symbolDetailCtrl?.renderPeriodReturns(state.detailDailyBars, item, rt);
          if ((state.detailGran.endsWith("m") || state.detailGran === "4H") && Date.now() - state.lastIntradaySyncAt >= 18000 && getMarketSessions(new Date()).some((s) => s.isTrading)) {
            state.symbolDetailCtrl?.loadIntraday(item, state.detailGran);
          }
        }
      }
      if (state.activeSymbol || state.activeExplorer) return;
      if (state.activeTab === "calc") {
        state.portfolioCtrl?.refresh();
        state.wealthOsCtrl?.redrawTheme();
        state.cashflowCtrl?.refresh();
        state.warRoomCtrl?.refresh();
      }
      if (state.activeTab === "sentinel") state.sentinelCtrl?.redrawTheme();
      if (state.activeTab === "radar") state.radarCtrl?.refresh();
    },
    onStatus: (st) => {
      if (!pill) return;
      if (st.mode === "fallback" && state.lastLiveSyncIso) {
        state.rtQuotes = {};
        state.lastLiveSyncIso = null;
        state.prevPrices.clear();
        updateMetaLine(state);
        redrawVisuals();
        refreshSidePanel();
        const item = state.catalog.get(state.activeSymbol);
        if (item) {
          state.symbolDetailCtrl?.renderDetailHeader(item, null, state.watchlist.includes(item.id));
          if (state.detailDailyBars) state.symbolDetailCtrl?.renderPeriodReturns(state.detailDailyBars, item, null);
        }
      }
      const qtHint = st.quoteTime ? ` · 行情时间 ${st.quoteTime}` : "";
      if (st.mode === "countdown") {
        const tag = st.crossOnly ? "跨资产实时" : "准实时";
        pill.textContent = st.lastTs ? `${tag} ${st.lastTs} · ${fmtCountdown(st.sec)}` : `${tag} · ${fmtCountdown(st.sec)}后`;
        pill.title = st.crossOnly
          ? `股市休市，黄金/外汇/原油/美债 10Y 24小时连续交易轮询中（已同步 ${st.count || 0} 项${qtHint}）`
          : `开盘自动轮询中（已同步 ${st.count || 0} 只标的${qtHint}）`;
        pill.className = "rt-pill live";
      } else if (st.mode === "live") {
        const tag = st.crossOnly ? "跨资产实时" : "准实时";
        pill.textContent = `${tag} ${st.ts}`;
        pill.title = `刚刚同步 ${st.count || 0} 只盘中行情${qtHint}`;
        pill.className = "rt-pill live";
      } else if (st.mode === "checked_closed") {
        pill.textContent = `休市已核对 ${st.ts}`;
        pill.title = `当前全球休市，已核对最新收盘报价（${st.count || 0} 只${qtHint}）；开盘后将自动恢复每 ${fmtCountdown(st.intervalSec || 10)} 轮询`;
        pill.className = "rt-pill";
      } else if (st.mode === "closed") {
        pill.textContent = "休市 · 自动监听开盘";
        pill.title = `三大市场当前休市，已停止网络轮询节省流量；页面每30秒本地检测时钟，开盘瞬间自动启动每 ${fmtCountdown(st.intervalSec || 10)} 准实时同步`;
        pill.className = "rt-pill";
      } else if (st.mode === "manual") {
        pill.textContent = st.lastTs ? `手动模式 · ${st.lastTs}` : "静心模式 · 手动刷新";
        pill.title = `已设为静心手动模式，点击右侧“刷新”随时拉取最新行情${qtHint}`;
        pill.className = "rt-pill";
      } else {
        pill.textContent = st.text || "快照模式";
        pill.title = st.text || "盘中准实时轮询状态";
        pill.className = ["fallback", "partial"].includes(st.mode) ? "rt-pill delayed" : "rt-pill";
      }
    },
  });
  poller.start();
  return poller;
}
