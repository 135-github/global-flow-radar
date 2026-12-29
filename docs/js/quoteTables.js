import { lookupRtQuote, quoteStamp, visibleQuotes } from "./components.js";
import { usedClose } from "./quality.js";
import { exportCsv } from "./exporter.js";

function priceInfo(item,rt) {
  const source=rt ? rt.source : item.data_source;
  return [quoteStamp(item,rt),source].filter(Boolean).join(" · ");
}

// Desktop drag-scroll for wide tables. Keep the native touch scroller, controls,
// double-click and Shift-selection. A small movement is still a normal click.
function startTablePan(e) {
  if (e.button !== 0 || e.detail > 1 || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
  const cell = e.target.closest("td,th");
  if (!cell || e.target.closest("input,textarea,button,a,select,label,summary,[contenteditable],[role=button]")) return;
  const box = cell.closest(".table-wrap,.table-scroll,.yield-scroll,.cr-scroll");
  if (!box || box.scrollWidth <= box.clientWidth + 1) return;
  const left = box.scrollLeft;
  let moved = false;
  const finish = () => {
    if (moved) {
      const suppress = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); };
      box.addEventListener("click", suppress, true);
      setTimeout(() => box.removeEventListener("click", suppress, true), 0);
    }
    box.classList.remove("is-table-panning");
    window.removeEventListener("mousemove", move, true);
    window.removeEventListener("mouseup", finish, true);
    window.removeEventListener("blur", finish);
  };
  const move = ev => {
    if (!(ev.buttons & 1)) return finish();
    const dx = ev.clientX - e.clientX;
    if (!moved) {
      if (Math.abs(ev.clientY - e.clientY) > Math.abs(dx) + 4) return finish();
      if (Math.abs(dx) < 4) return;
      moved = true;
      box.classList.add("is-table-panning");
      const selection = window.getSelection();
      if (selection && box.contains(selection.anchorNode)) selection.removeAllRanges();
    }
    ev.preventDefault();
    box.scrollLeft = left - dx;
  };
  window.addEventListener("mousemove", move, true);
  window.addEventListener("mouseup", finish, true);
  window.addEventListener("blur", finish);
}

export function bindQuoteTables(state,redrawTables) {
  document.addEventListener("mousedown", startTablePan);
  function downloadEtfs(filtered=false) {
    const list = filtered ? visibleQuotes("etf",state.etf.view) : state.latest?.cn_etfs;
    if (!list?.length) return;
    exportCsv(
      `cn-etf-flows-${filtered?"filtered-":""}${list[0]?.flow_as_of || new Date().toISOString().slice(0, 10)}.csv`,
      ["代码", "名称", "交易所", "分类", "跟踪指数", "最新价", "涨跌幅(%)", "成交额(亿)", "20日量比", "总份额(亿份)", "份额日期", "申赎日期", "连续有效交易日", "单日净申赎(亿)", "5日累计(亿)", "10日累计(亿)", "20日累计(亿)", "60日累计(亿)", "连流天数", "三因子分", "状态","报价时间与来源","申赎使用净值日期","估算方法","估算使用价格","最新单位净值","净值日期"],
      list.map((e) => {
        const rt = lookupRtQuote(e, state.rtQuotes);
        return [
          e.code, e.name, e.exchange, e.category, e.index_tracked,
          rt?.price ?? e.price, rt?.changePct ?? e.change_pct,
          e.turnover_yi, e.volume_ratio, e.shares_yi, e.shares_as_of, e.flow_as_of, e.valid_sessions,
          e.net_flow_yi, e.flow_5d_yi, e.flow_10d_yi, e.flow_20d_yi, e.flow_60d_yi,
          e.flow_streak, e.three_factor_score, e.signal, priceInfo(e,rt), usedClose(e)?null:e.flow_audit?.valuation_date,
          e.flow_audit?.method, e.flow_audit?.valuation, e.nav, e.nav_as_of
        ];
      })
    );
  }
  function downloadMarkets(filtered=false) {
    const list = filtered ? visibleQuotes("global") : state.latest?.global_markets;
    if (!list?.length) return;
    exportCsv(
      `global-markets-${filtered?"filtered-":""}${state.latest?.meta?.trade_date || new Date().toISOString().slice(0, 10)}.csv`,
      ["代码", "名称", "区域", "跟踪基准", "最新价", "日涨跌(%)", "距52周高点(%)", "52周分位(%)", "20日量比", "区间状态", "指标收盘日","报价时间与来源"],
      list.map((g) => {
        const rt = lookupRtQuote(g, state.rtQuotes);
        return [
          g.id, g.name, g.region, g.tracked_index, rt?.price ?? g.price, rt?.changePct ?? g.change_pct,
          g.drawdown_52w_pct, g.percentile_52w, g.volume_ratio, g.state_label, g.as_of, priceInfo(g,rt)
        ];
      })
    );
  }

  for (const tab of ["etf", "global"]) {
    bindQuoteActions(tab,state[tab],tab==="global"?downloadMarkets:downloadEtfs,redrawTables);
    document.querySelectorAll("#"+tab+"-filters .chip").forEach(c=>{
      c.setAttribute("aria-pressed",String(c.dataset.filter===state[tab].filter));
    });
    document.getElementById(tab+"-search")?.addEventListener("input", e => {
      state[tab].query = e.target.value;
      redrawTables();
    });
    document.getElementById(tab+"-filters")?.addEventListener("click", e => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      state[tab].filter = btn.dataset.filter;
      e.currentTarget.querySelectorAll(".chip").forEach(c => {
        c.classList.toggle("active", c === btn);
        c.setAttribute("aria-pressed",String(c===btn));
      });
      redrawTables();
    });
    bindTableSort(tab+"-table", state[tab].sort, redrawTables);
  }
}

function bindQuoteActions(tab,options,download,redrawTables) {
  const get=suffix=>document.getElementById(tab+"-"+suffix);
  const bar=get("actions");
  const full=document.getElementById("btn-"+tab+"-csv");
  if(full)full.onclick=()=>download();
  if(!bar)return;
  bar.innerHTML=`<span id="${tab}-count" role="status"></span>
    <button type="button" id="${tab}-watch" aria-pressed="false">仅自选</button>
    <button type="button" id="${tab}-reset" hidden>清除筛选</button>
    <div class="quote-tools">
      <select id="${tab}-order" aria-label="选择排序指标"></select>
      <button type="button" id="${tab}-direction" aria-label="切换排序方向"></button>
      ${tab==="global"?'<button type="button" id="global-mode"></button>':""}
      <button type="button" id="${tab}-filtered" disabled>导出结果</button>
    </div>`;
  for(const th of get("table").querySelectorAll("th[data-sort]")){
    const o=new Option(th.textContent,th.dataset.sort);
    if(th.id==="th-etf-win")o.dataset.window="";
    get("order").add(o);
  }
  const toggleWatch=on=>{
    options.onlyWatch=on;
    get("watch").setAttribute("aria-pressed",String(on));
  };
  get("watch").onclick=()=>{toggleWatch(!options.onlyWatch);redrawTables();};
  get("filtered").onclick=()=>download(true);
  get("reset").onclick=()=>{
    toggleWatch(false);
    get("search").value=options.query="";
    get("filters").querySelector('[data-filter="all"]').click();
    get("search").focus({preventScroll:true});
  };
  get("order").onchange=e=>{
    options.sort.key=e.target.value;
    redrawTables();
  };
  get("direction").onclick=()=>{
    options.sort.dir=options.sort.dir==="asc"?"desc":"asc";
    redrawTables();
  };
  if(tab==="global"){
    const mode=get("mode"),wrap=get("table-wrap");
    const adjust=cards=>{
      wrap.classList.toggle("market-cards",cards);
      mode.textContent=cards?"看表格":"看卡片";
    };
    const narrow=matchMedia("(max-width: 900px)");
    let manual=false;
    adjust(narrow.matches);
    mode.onclick=()=>{manual=true;adjust(!wrap.classList.contains("market-cards"));};
    narrow.addEventListener?.("change",e=>{if(!manual)adjust(e.matches);});
  }
}

function bindTableSort(tableId, sortObj, cb) {
  document.getElementById(tableId)?.querySelectorAll("th.sortable").forEach((th) => {
    th.tabIndex = 0;
    th.onkeydown = e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); th.click(); }
    };
    th.addEventListener("click", () => {
      const k = th.dataset.sort;
      if (sortObj.key === k) sortObj.dir = sortObj.dir === "desc" ? "asc" : "desc";
      else { sortObj.key = k; sortObj.dir = "desc"; }
      cb();
    });
  });
}
