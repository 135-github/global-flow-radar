import{q as H,n as G,u as F,r as W,j as U,t as K,D as x,a as J,e as X,v as Z,w as Q,x as tt,l as et,y as nt}from"../main-CYM5D4K7.js";import{a as k,v as Y,j as at,f as D,i as A,e as S,F as it,n as R,G as lt}from"./opening-BU0Lesbd.js";import{e as dt,I as ot}from"./charts-B332Mt3f.js";import{renderEtfFlowChart as rt}from"./simpleCharts-Ch_afgUV.js";import"./responsivePlot-xFF9P1yx.js";function st(t,o){const p=!o||t.as_of&&o.quoteTime?.slice(0,10)===t.as_of,d=(E,B)=>o?.[E]??(p?t[B]:null),g=d("prevClose","prev_close"),m=d("high","high"),b=d("low","low"),w=A(m)&&A(b)&&g>0&&m>=b?(m-b)*100/g:p?t.amplitude_pct:null;return{prev:g,high:m,low:b,range:w,open:d("open","open")}}function M(t){return t.map(([o,p])=>`<div class="dm-cell"><div class="dm-lbl">${S(o)}</div><div class="dm-val">${S(p)}</div></div>`).join("")}let q;function j(t,o,p){const d=a=>document.getElementById(a),g=o?.price??t.price,m=o?o.changePct:t.change_pct,b=A(g)&&Number(g)<20?3:2,w=d("btn-detail-watch");w&&w.getAttribute("aria-pressed")!==String(p)&&(w.textContent=p?"已加入自选":"加入自选",w.classList.toggle("active",p),w.setAttribute("aria-pressed",String(p)));const E=d("detail-metrics-grid"),B=q?.item===t&&E.childElementCount;if(B&&q.quote===o)return;q={item:t,quote:o},d("detail-price").textContent=k(g,b);const _=d("detail-change");_.className="detail-change "+Y(m),_.textContent=at(m,2,"%");const f=d("detail-freshness");f.textContent=H(t,o),f.classList.toggle("is-cached",!o&&!!t.data_source?.includes("缓存")),f.title=(o?o.source:t.data_source)||"";const L=st(t,o),l=M([["昨收",k(L.prev,b)],["今开",k(L.open,b)],["最高 / 最低",k(L.high,b)+" / "+k(L.low,b)],["振幅",k(L.range,2,"%")]]);if(d("detail-session").dataset.key!==l&&(d("detail-session").innerHTML=l,d("detail-session").dataset.key=l),B)return;d("detail-name").textContent=t.name,d("detail-sub").textContent=[t.id,t.exchange||t.region||t.market,t.index_tracked||t.tracked_index].filter(Boolean).join(" · "),E.innerHTML=M([["52周区间",k(t.low_52w,b)+" – "+k(t.high_52w,b)],["距52周高点",D(t.drawdown_52w_pct,2,"%")],["52周分位",k(t.percentile_52w,1,"%")],[t.volume_unit==="HKD"?"20日成交额比":"20日量比",k(t.volume_ratio,2,"x")]]);const i=d("detail-evidence"),v=!!(t.shares_as_of||t.flow_as_of||t.flow_audit);i.open=!1,i.querySelector("summary").textContent=v?"查看份额、净值、计算明细与来源":"查看行情来源与核验链接";const r=d("detail-flow-summary");if(r.hidden=!v,r.replaceChildren(),v){const a=t.flow_audit?.valuation_date,h=G(t),P=h&&F(t)?"按收盘价估算 · 当日净值待补":h?a?"按 "+a+" 净值估算":"净值日期待核对":A(t.net_flow_yi)?"按当日净值估算":"申赎待核对";r.innerHTML=`<div class="flow-heading"><strong>${S(t.flow_as_of||"")} 净申赎</strong>
      <span class="${h||!A(t.net_flow_yi)?"is-cached":""}">${S(P)}</span></div>
      <div class="detail-metrics-grid">${M([["单日（亿元）",D(t.net_flow_yi,2)],["5日（亿元）",D(t.flow_5d_yi,2)],["20日（亿元）",D(t.flow_20d_yi,2)],["总份额（亿份）",k(t.shares_yi,2)]])}</div>`}const e=[];if(e.push(["收盘行情来源",t.data_source||"未记录"],["行情日期",t.as_of||"—"]),t.expected_close&&t.expected_close!==t.as_of&&e.push(["待更新至",t.expected_close]),t.volume_review&&e.push(["量能核验",t.volume_review.reason+" · 原值 "+t.volume_review.raw]),v){e.push(["份额日期",t.shares_as_of||"—"],["净值日期",t.nav_as_of||"—"]),e.push(["申赎统计日",t.flow_as_of||"—"],["连续有效记录",`${t.valid_sessions??"—"} 个交易日`]),e.push(["申赎估值口径",t.net_flow_method||"缺连续份额或估值"]),e.push(["单位净值",k(t.nav,4)],["同日折溢价",t.nav_as_of&&t.nav_as_of===t.as_of?D(t.premium_pct,2,"%"):"—"]),e.push(["份额日变动",A(t.share_diff_yi)?`${D(t.share_diff_yi,3)} 亿份`:"—"]);const a=t.flow_streak;e.push(["连续净申赎",a>0?`连入${a}日`:a<0?`连出${Math.abs(a)}日`:"—"]),e.push(["申赎日三因子评分",A(t.three_factor_score)?`${t.three_factor_score} (${t.signal})`:t.signal||"—"])}d("detail-data-fields").innerHTML=M(e),d("detail-audit").innerHTML=t.flow_audit?W(t,!1):"";const n=U(t),s=n.filter(a=>a.tier==="authority"),u=n.filter(a=>a.tier!=="authority"),c=a=>`<a class="ext-link-btn ${a.tier==="authority"?"ext-link-auth":""}" href="${S(a.url)}" target="_blank" rel="noopener noreferrer">${S(a.label)} &#8599;</a>`;document.getElementById("detail-official-links").innerHTML=(s.length?'<span class="muted">独立核验入口：</span>'+s.map(c).join(""):"")+(u.length?`<span class="muted" style="margin-left:${s.length?"6px":"0"}">行情参考：</span>`+u.map(c).join(""):"")}{const t=document.createElement("style");t.dataset.studio="symbolDetailView",t.textContent=`.unknown-symbol>:not(.detail-topbar){display:none}.detail-navigation,#detail-stepper:not([hidden]){display:flex;align-items:center;gap:8px}#detail-alert-form:not([hidden]){display:flex;flex-wrap:wrap;align-items:end;gap:10px;padding:14px;border-radius:var(--radius);margin-bottom:12px;background:var(--panel);border:1px solid var(--border)}#detail-alert-form label{display:grid;gap:4px;min-width:0;font-size:12px}#detail-alert-form .num-input{width:155px;max-width:100%;min-width:0}#detail-alert-form :is(.ctrl-btn,.num-input){min-height:36px}#price-notice{flex-basis:100%;font-size:13px;overflow-wrap:anywhere}#price-notice[data-tone=error]{color:var(--st-warn)}#price-notice[data-tone=saved]{color:var(--accent)}#detail-stepper:not([hidden]){gap:0;border:1px solid var(--border);border-radius:8px;background:var(--panel)}#detail-stepper button{min-height:34px;padding:0 10px;cursor:pointer;color:var(--accent);font:inherit;font-size:13px;border:0;background:transparent}#detail-stepper button:hover{background:var(--accent-soft)}#detail-stepper button:disabled{opacity:.38;cursor:default}#detail-position{color:var(--text-sec);font-size:12px;font-variant-numeric:tabular-nums}#sec-detail-hero{gap:12px 24px;padding:18px 20px}.detail-price-block{display:flex;align-items:baseline;flex-wrap:wrap;gap:0 12px}#detail-freshness{width:100%;font-size:12px;line-height:1.6;overflow-wrap:anywhere}#sec-detail-hero .is-cached{color:var(--st-warn);font-weight:600}#detail-metrics-grid,#detail-flow-summary{grid-column:1/-1;border-top:1px solid var(--border);padding-top:12px}#sec-detail-hero .dm-cell{border:0;background:transparent;padding:0;min-width:0}#sec-detail-hero .dm-val{font-size:15px;letter-spacing:-.01em}#detail-flow-summary .flow-heading{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:4px;margin-bottom:10px}.flow-heading span{color:var(--text-sec);font-size:12px}#detail-evidence{margin:0 0 14px;background:var(--panel);border:1px solid var(--border);border-radius:var(--radius);padding:0 15px}#detail-evidence summary{color:var(--accent);cursor:pointer;font-size:13px;font-weight:600;padding:12px 0}#detail-evidence .detail-metrics-grid{margin-bottom:12px}#detail-evidence .official-links-bar{margin-top:12px}@media(max-width:1080px){#sec-detail-hero{grid-template-columns:minmax(0,1fr)}}@media(max-width:680px){.detail-navigation,.detail-title-group{width:100%;min-width:0;flex:1 0 100%}.detail-navigation{justify-content:space-between;flex-wrap:wrap}.detail-topbar{gap:10px}#symbol-detail-view .detail-actions:not(.hidden){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}#symbol-detail-view .ctrl-btn{font-size:12px;min-height:34px;justify-content:center}#symbol-detail-view .detail-actions .ctrl-btn{display:flex;align-items:center;line-height:1.3}#detail-alert-form :is(label,button){flex:1 0 42%}#detail-alert-form .num-input{width:100%}#detail-stepper button{padding-inline:8px}#sec-detail-hero{padding:14px;gap:10px}#sec-detail-hero .detail-metrics-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px}#sec-detail-hero .dm-val{font-size:14px}#detail-evidence .detail-metrics-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#detail-evidence .dm-val{font-size:12px}}
`,document.head.prepend(t)}function ct(t,o){const p=f=>document.getElementById(f),d=p("detail-alert-form"),g=p("btn-detail-alert"),m=p("price-limit"),b=p("price-rule"),w=p("price-notice"),E=()=>{d.hidden=!0,g.setAttribute("aria-expanded","false")};function B(){E(),g.focus({preventScroll:!0})}const _=()=>{const{symbol:f,price:L,stamp:l}=t();w.dataset.tone="",w.textContent=[f,L??"暂无报价",l,"仅在本页打开并更新行情时检查，触发一次后停止。"].join(" · ")};return g.onclick=()=>{if(!d.hidden)return E();const{price:f}=t();b.value=">=",m.value=f??"",_(),d.hidden=!1,g.setAttribute("aria-expanded","true"),m.focus(),m.select()},d.oninput=_,d.onkeydown=f=>{f.key==="Escape"&&B()},p("price-cancel").onclick=B,d.onsubmit=f=>{f.preventDefault();const{symbol:L}=t(),l=o({symbol:L,op:b.value,value:m.valueAsNumber});w.dataset.tone=l.error?"error":"saved",w.textContent=l.error||(l.persisted?"已保存本地提醒 ":"浏览器未能保存，仅本次打开有效 ")+L+(b.value===">="?" ≥ ":" ≤ ")+l.rule.value,l.error&&m.focus()},E}function V(t){document.getElementById("detail-range-group")?.classList.toggle("hidden",t),document.getElementById("detail-date-inputs")?.classList.toggle("hidden",t),document.getElementById("btn-detail-intraday-refresh")?.classList.toggle("hidden",!t)}function O(t,o,p){const d=document.getElementById("detail-period-returns");if(!d)return;const g=Z(t,p?.price??o?.price,p?p.changePct:o?.change_pct,p?.quoteTime?.slice(0,10)||o?.as_of);if(!g.length){d.innerHTML="";return}const m=JSON.stringify(g);d.dataset.key===m&&d.childElementCount||(d.dataset.key=m,d.innerHTML=g.map(b=>`<div class="period-cell">
        <div class="period-lbl">${b.label}</div>
        <div class="period-val ${Y(b.pct)}">${b.pct!=null?D(b.pct,2,"%"):"—"}</div>
      </div>`).join(""))}function ut(t){document.getElementById("detail-draw-bar")?.querySelectorAll("[data-tool]").forEach(g=>g.classList.toggle("active",g.dataset.tool===t));const p=document.getElementById("draw-hint-text");if(!p)return;const d={none:"按日期与价格锚定保存在本地，按 ESC 退出绘制",hline:"水平线模式：在主图任意位置点击 1 次放置水平参考线",trend:"趋势线模式：在主图依次点击起点和终点绘制（自动标注涨跌幅）",fib:"斐波那契模式：在主图依次点击波段起点和终点绘制回撤带"};p.textContent=d[t]||d.none}function pt(t){const o=document.getElementById("draw-count-badge");o&&(o.textContent=t>0?` (${t})`:"")}function bt(t,o){return o&&(o.endsWith("m")||o==="4H")?`${t}:${o}`:`${t}:daily`}function mt({state:t,saveKlinePrefs:o,toggleWatchlist:p,addAlert:d}={}){const g=ct(()=>{const l=t.catalog.get(t.activeSymbol),i=R(l,t.rtQuotes);return{symbol:t.activeSymbol,price:i?.price??l?.price,stamp:H(l||{},i)}},d);function m(){const l=document.getElementById("detail-indicator-bar");l&&(l.querySelectorAll("[data-overlay]").forEach(i=>{i.classList.toggle("active",t.klinePrefs.overlays.includes(i.dataset.overlay))}),l.querySelector("[data-sub-vol]")?.classList.toggle("active",t.klinePrefs.showVol),l.querySelectorAll("[data-osc]").forEach(i=>{i.classList.toggle("active",t.klinePrefs.subOsc===i.dataset.osc)}))}let b=0;function w(){const l=t.detailDailyBars,i=document.getElementById("foot-detail-kline");if(!l?.length||!i)return;const v=t.detailVolUnit==="HKD"?" · 成交量列为恒指日成交额（港元）":"";i.textContent=`${t.detailLongLoaded?"长期历史":"历史日线"} · ${l[0][0]} 至 ${l.at(-1)[0]} · 共 ${l.length} 个交易日 · ${t.detailDataSource}${v}`}function E(l){for(const i of["btn-detail-csv","btn-detail-png"])document.getElementById(i).disabled=!l;if(!l){t.detailChart?.setData([]),document.getElementById("foot-detail-kline").textContent="";for(const i of["detail-date-start","detail-date-end"])document.getElementById(i).value=""}}function B(l,i,v){t.detailChart?t.detailChart.container=l:t.detailChart=new ot(l,{mode:"ohlcv",overlays:t.klinePrefs.overlays,showVol:t.klinePrefs.showVol,subOsc:t.klinePrefs.subOsc,indParams:t.klinePrefs.params,onDrawToolChanged:ut,onDrawingsChanged:pt,onRangeChanged:(e,n)=>{const s=document.getElementById("detail-date-start"),u=document.getElementById("detail-date-end");s&&e.length===10&&(s.value=e),u&&n.length===10&&(u.value=n)}});const r=t.detailChart;r.granularity=v,r.setDrawTool("none"),r.setDrawingScope(bt(i.id,v)),r.contextOverlays=t.dailyOverlays||{positionOverlay:null,ladderLevels:null}}async function _(l,i){const v=++t.detailLoadSeq;E(!1);const r=document.getElementById("chart-detail-kline"),e=document.getElementById("detail-chart-sub"),n=document.getElementById("foot-detail-kline"),s=Q(l);if(V(!0),!s||!tt()){r.innerHTML='<div class="chart-empty">当前标的暂不支持分钟分时或未启用中转节点，请切回日线/周线/月线。</div>';return}r.innerHTML=`<div class="chart-empty">正在通过 Cloudflare Workers 拉取 ${S(s)} (${S(i)}) 盘中分时 K 线...</div>`;try{const a=await et(s,i==="4H"?"60m":i,i==="4H"||i==="60m"?"6mo":i==="1m"?"5d":"1mo");if(v!==t.detailLoadSeq||t.activeSymbol!==l.id||t.detailGran!==i)return;const h=i==="4H"?nt(a.bars):a.bars;if(!h?.length){r.innerHTML=`<div class="chart-empty">当前区间暂无有效 ${S(i)} 分时 K 线，可尝试切换 5分/15分/1时/4时 或日线。</div>`;return}t.lastIntradaySyncAt=Date.now(),B(r,l,i),t.detailChart.setData(h,{resetRange:!0,defaultRange:"ALL",prevClose:a.prevClose,initialVisibleBars:140}),E(!0),e&&(e.textContent=`盘中 ${i} K 线（已载入 ${h.length} 根 · 指标按全量计算 · 支持拖动/双指缩放查看更早数据）`),n&&(n.textContent=`数据来源：${a.source} · 时区 ${a.timezone} · 最新时间 ${a.quoteTime||h[h.length-1][0]}`)}catch(u){if(v!==t.detailLoadSeq||t.activeSymbol!==l.id||t.detailGran!==i)return;r.innerHTML=`<div class="chart-empty">分时拉取失败（${S(u?.message||"网络异常")}），请点击“刷新分时”或切回日线视图。</div>`}}async function f(l,i="1D"){g();const v=++t.detailLoadSeq;E(!1),t.dailyOverlays=null,t.detailDailyBars=null,t.detailGran=i,t.detailLongLoaded=!1;for(const y of["detail-period-returns","detail-sub","detail-price","detail-change","detail-freshness","detail-metrics-grid","detail-chart-sub","chart-detail-kline"])document.getElementById(y)?.replaceChildren();document.getElementById("detail-etf-flow-card")?.classList.add("hidden"),document.getElementById("detail-dividends-strip")?.classList.add("hidden");const r=t.catalog.get(l);if(document.getElementById("symbol-detail-view")?.classList.toggle("unknown-symbol",!r),document.querySelector("#symbol-detail-view .detail-actions")?.classList.toggle("hidden",!r),!r){for(const C of["detail-session","detail-audit","detail-data-fields","detail-official-links","detail-flow-summary","chart-detail-etf-flow","detail-dividends-strip"]){const I=document.getElementById(C);I?.replaceChildren(),I&&delete I.dataset.key}document.getElementById("detail-evidence").open=!1;const y=document.getElementById("detail-name");y&&(y.textContent=`未找到标的：${l}`);return}const e=R(r,t.rtQuotes);j(r,e,t.watchlist.includes(r.id));const n=document.getElementById("btn-detail-radar");n&&(n.href=`#/tab/radar?sym=${encodeURIComponent(r.id)}`);const s=document.getElementById("chart-detail-kline"),u=document.getElementById("detail-etf-flow-card"),c=document.getElementById("detail-chart-sub");s.innerHTML='<div class="chart-empty">正在加载历史价格和成交量…</div>',document.querySelectorAll("#detail-gran-group .range-btn").forEach(y=>y.classList.toggle("active",y.dataset.gran===i)),document.querySelectorAll("#detail-range-group .range-btn").forEach(y=>y.classList.toggle("active",y.dataset.range==="1Y")),V(!1),c&&(c.textContent="选择周期或起止日期，也可以拖动图表、双指缩放。");const a=await lt(r.id);if(v!==t.detailLoadSeq||t.activeSymbol!==r.id)return;if(t.detailDataSource=a?.data_source||r.data_source||"Yahoo Finance",t.detailVolUnit=a?.volume_unit||r.volume_unit||null,!a||!a.bars?.length){s.innerHTML='<div class="chart-empty">暂时没有可用的日线。<button type="button" class="ctrl-btn">重新加载</button></div>',s.querySelector("button").onclick=()=>f(r.id,i);return}t.detailDailyBars=a.bars,w(),O(a.bars,r,R(r,t.rtQuotes)),B(s,r,i),m(),document.getElementById("btn-detail-log")?.classList.toggle("active",!!t.detailChart.logScale);let h=null;try{const y=JSON.parse(localStorage.getItem("gfr_wealth_lots_v1")||"[]");h=dt(r.id,y,e?.price??r.price)}catch{}t.dailyOverlays=t.detailChart.contextOverlays={positionOverlay:h,ladderLevels:null},t.detailChart.setData(a.bars,{resetRange:!0,defaultRange:"1Y",prevClose:null}),E(!0);const P=document.getElementById("detail-engine-badge");if(P&&(P.textContent=t.detailChart.hybridCanvasActive?"交互图":"矢量图"),import("./signalScanner-BfI4ss-v.js").then(({evaluateInstrumentSetup:y})=>{if(v!==t.detailLoadSeq||t.activeSymbol!==r.id||!t.detailChart)return;const C=y(r,t.detailDailyBars,{latest:t.latest});C?.ladder&&t.detailChart.setContextOverlays({ladderLevels:C.ladder})}).catch(()=>{}),Array.isArray(a.etf_flows)&&a.etf_flows.length>0&&u){u.classList.remove("hidden");const y=a.etf_flows.map(([C,I,$])=>({date:C,cn_etf_net_flow_yi:$}));rt(document.getElementById("chart-detail-etf-flow"),y,"3M")}}function L(){document.getElementById("btn-detail-watch")?.addEventListener("click",()=>{t.activeSymbol&&p(t.activeSymbol)}),document.getElementById("btn-detail-share")?.addEventListener("click",e=>K(e.currentTarget,location.hash)),document.getElementById("detail-gran-group")?.addEventListener("click",e=>{const n=e.target.closest(".range-btn");if(!n||!t.activeSymbol)return;const s=n.dataset.gran,u=t.catalog.get(t.activeSymbol);if(u)if(e.currentTarget.querySelectorAll(".range-btn").forEach(c=>c.classList.toggle("active",c===n)),t.detailGran=s,s.endsWith("m")||s==="4H")_(u,s);else{if(!t.detailDailyBars?.length)return f(u.id,s);t.detailLoadSeq+=1,V(!1);const c=document.getElementById("detail-chart-sub");c&&(c.textContent="支持日线、周线、月线和盘中分时。实际可用的交易日区间见图下方。"),w(),t.detailChart&&t.detailDailyBars?.length&&(B(document.getElementById("chart-detail-kline"),u,s),t.detailChart.setData(t.detailDailyBars,{resetRange:!0,defaultRange:"1Y",prevClose:null}),E(!0),document.querySelectorAll("#detail-range-group .range-btn").forEach(a=>a.classList.toggle("active",a.dataset.range==="1Y")))}}),document.getElementById("btn-detail-intraday-refresh")?.addEventListener("click",()=>{if(!t.activeSymbol||!(t.detailGran.endsWith("m")||t.detailGran==="4H"))return;const e=t.catalog.get(t.activeSymbol);e&&_(e,t.detailGran)}),document.getElementById("detail-indicator-bar")?.addEventListener("click",e=>{const n=e.target.closest("[data-overlay]");if(n){const c=n.dataset.overlay;t.klinePrefs.overlays.includes(c)?t.klinePrefs.overlays=t.klinePrefs.overlays.filter(a=>a!==c):t.klinePrefs.overlays=[...t.klinePrefs.overlays,c],o(t.klinePrefs),m(),t.detailChart&&t.detailChart.toggleOverlay(c);return}if(e.target.closest("[data-sub-vol]")){t.klinePrefs.showVol=!t.klinePrefs.showVol,o(t.klinePrefs),m(),t.detailChart&&t.detailChart.setShowVol(t.klinePrefs.showVol);return}const u=e.target.closest("[data-osc]");if(u){const c=u.dataset.osc;t.klinePrefs.subOsc=t.klinePrefs.subOsc===c?"NONE":c,o(t.klinePrefs),m(),t.detailChart&&t.detailChart.setSubOsc(c)}});const l=()=>{const e=t.klinePrefs.params||x,n=(s,u)=>{const c=document.getElementById(s);c&&(c.value=u)};n("inp-ind-ma",(e.ma||x.ma).join(",")),n("inp-ind-ema",(e.ema||x.ema).join(",")),n("inp-ind-boll",(e.boll||x.boll).join(",")),n("inp-ind-super",(e.super||x.super).join(",")),n("inp-ind-macd",(e.macd||x.macd).join(",")),n("inp-ind-rsi",(e.rsi||x.rsi).join(",")),n("inp-ind-atr",String(e.atr||x.atr))},i=(e,n,s=1,u=900)=>{const c=String(e||"").split(/[,，\s]+/).map(Number).filter(a=>Number.isFinite(a)&&a>=s&&a<=u);return c.length!==n.length?[...n]:c};document.getElementById("btn-toggle-ind-params")?.addEventListener("click",e=>{const s=document.getElementById("ind-params-panel")?.classList.toggle("hidden")===!1;e.currentTarget.classList.toggle("active",s),s&&l()}),document.getElementById("btn-ind-params-apply")?.addEventListener("click",()=>{const e={ma:i(document.getElementById("inp-ind-ma")?.value,x.ma),ema:i(document.getElementById("inp-ind-ema")?.value,x.ema),boll:i(document.getElementById("inp-ind-boll")?.value,x.boll,.5,500),super:i(document.getElementById("inp-ind-super")?.value,x.super,.5,500),macd:i(document.getElementById("inp-ind-macd")?.value,x.macd),rsi:i(document.getElementById("inp-ind-rsi")?.value,x.rsi),atr:Math.max(2,Math.min(200,Number(document.getElementById("inp-ind-atr")?.value)||x.atr))};t.klinePrefs.params=e,o(t.klinePrefs),l(),t.detailChart?.setIndParams(e)}),document.getElementById("btn-ind-params-reset")?.addEventListener("click",()=>{t.klinePrefs.params={...x},o(t.klinePrefs),l(),t.detailChart?.setIndParams(t.klinePrefs.params)});let v=null;window.addEventListener("resize",()=>{v&&clearTimeout(v),v=setTimeout(()=>{t.detailChart&&t.activeSymbol&&t.detailChart.render()},180)}),l(),m(),document.getElementById("detail-range-group")?.addEventListener("click",async e=>{const n=e.target.closest(".range-btn");if(!n||!t.detailChart||!t.detailDailyBars?.length)return;const s=++b,u=n.dataset.range;if(e.currentTarget.querySelectorAll(".range-btn").forEach(c=>c.classList.toggle("active",c===n)),["10Y","15Y","ALL"].includes(u)&&t.activeSymbol&&!t.detailLongLoaded){const c=t.activeSymbol,a=t.detailLoadSeq,h=await it(c).catch(()=>null);if(s!==b||a!==t.detailLoadSeq||t.activeSymbol!==c)return;if(h){const{decodeColumnarBars:P,summarizeDividends:y}=await import("./columnar-C2sGCWnL.js");if(s!==b||a!==t.detailLoadSeq||t.activeSymbol!==c)return;const C=P(h);t.detailLongLoaded=C.length>0,C.length>t.detailDailyBars.length&&C.at(-1)[0]>=t.detailDailyBars.at(-1)[0]?(t.detailDailyBars=C,t.detailDataSource=h.source||"Columnar Lake",t.detailChart.setData(C,{resetRange:!0,defaultRange:u,prevClose:null})):t.detailChart.applyRangePreset(u),w();const I=document.getElementById("detail-dividends-strip"),$=t.catalog.get(c),T=y(h.divs,$?.price,$?.as_of);I&&T.count>0&&(I.classList.remove("hidden"),I.innerHTML=`<span class="v13-div-lbl">官方历年分红/派息 (${T.count} 次${T.ttmYieldPct!=null?` · 近12个月派息 ${T.ttmSum} / TTM股息率 ${T.ttmYieldPct}%`:""})：</span>`+T.recent.map(([N,z])=>`<span class="v13-div-pill">${S(N)} <strong>${z}</strong></span>`).join(""));return}document.getElementById("foot-detail-kline").textContent="长期数据暂缺，当前仅展示已有日线。可再次点击重试。"}t.detailChart.applyRangePreset(u)});const r=()=>{b++,t.detailChart?.applyDateRange(document.getElementById("detail-date-start")?.value,document.getElementById("detail-date-end")?.value)};document.getElementById("detail-date-start")?.addEventListener("change",r),document.getElementById("detail-date-end")?.addEventListener("change",r),document.getElementById("btn-detail-log")?.addEventListener("click",e=>{if(!t.detailChart)return;const n=!t.detailChart.logScale;t.detailChart.toggleLogScale(n),e.currentTarget.classList.toggle("active",n)}),document.getElementById("detail-draw-bar")?.addEventListener("click",e=>{const n=e.target.closest("[data-tool]");if(!n||!t.detailChart)return;const s=n.dataset.tool;t.detailChart.setDrawTool(t.detailChart.drawTool===s&&s!=="none"?"none":s)}),document.getElementById("btn-draw-undo")?.addEventListener("click",()=>t.detailChart?.undoDrawing()),document.getElementById("btn-draw-clear")?.addEventListener("click",()=>t.detailChart?.clearDrawings()),document.addEventListener("keydown",e=>{e.key==="Escape"&&t.activeSymbol&&t.detailChart?.drawTool&&t.detailChart.drawTool!=="none"&&t.detailChart.setDrawTool("none")}),document.getElementById("btn-detail-png")?.addEventListener("click",()=>{if(!t.activeSymbol)return;const e=t.catalog.get(t.activeSymbol);J(document.getElementById("chart-detail-kline"),`${t.activeSymbol}-${t.detailGran}.png`,{title:`${e?.name||t.activeSymbol} (${t.activeSymbol} · ${t.detailGran})`})}),document.getElementById("btn-detail-csv")?.addEventListener("click",()=>{const e=t.detailChart?.displayRows;!t.activeSymbol||!e?.length||X(`${t.activeSymbol}-${t.detailGran}.csv`,["时间","开盘","最高","最低","收盘","成交量"],e.map(n=>[n[0],n[1],n[2],n[3],n[4],n[5]??""]))})}return L(),{open:f,loadIntraday:_,renderDetailHeader:j,renderPeriodReturns:O}}{const t=document.querySelector("#symbol-detail-view[data-deferred]");t&&(t.innerHTML=`<div class="detail-topbar">
<div class="detail-navigation">
<button class="ctrl-btn" id="btn-detail-back" type="button">&larr; 返回列表</button>
<div id="detail-stepper" hidden role="group" aria-label="按进入详情时的列表顺序查看">
<button type="button" data-step="-1">上一只</button>
<span id="detail-position" role="status"></span>
<button type="button" data-step="1">下一只</button>
</div>
</div>
<div class="detail-title-group">
<h2 id="detail-name">—</h2>
<span class="cell-code" id="detail-sub">—</span>
</div>
<div class="detail-actions">
<a class="ctrl-btn" id="btn-detail-radar" href="#/tab/radar">观察位与胜率</a>
<button class="ctrl-btn" id="btn-detail-watch" type="button">加入自选</button>
<button class="ctrl-btn" id="btn-detail-alert" type="button" aria-controls="detail-alert-form" aria-expanded="false">价格提醒</button>
<button class="ctrl-btn" id="btn-detail-share" type="button">复制分享链接</button>
</div>
</div>
<form id="detail-alert-form" hidden>
<label>提醒条件
<select id="price-rule" class="num-input">
<option value=">=">达到或高于</option>
<option value="<=">达到或低于</option>
</select>
</label>
<label>目标价格
<input id="price-limit" class="num-input" type="number" inputmode="decimal" step="any" min="0" required>
</label>
<button type="submit" class="ctrl-btn">保存提醒</button>
<button type="button" class="ctrl-btn" id="price-cancel">取消</button>
<div class="muted" id="price-notice" role="status"></div>
</form>
<div class="detail-hero anchor-sec" id="sec-detail-hero">
<div class="detail-price-block">
<div class="detail-price" id="detail-price">—</div>
<div class="detail-change" id="detail-change">—</div>
<div class="muted" id="detail-freshness">—</div>
</div>
<div class="detail-metrics-grid" id="detail-session"></div>
<div class="detail-metrics-grid" id="detail-metrics-grid"></div>
<div id="detail-flow-summary" hidden></div>
</div>
<details id="detail-evidence">
<summary>查看行情来源与指标明细</summary>
<div class="detail-metrics-grid" id="detail-data-fields"></div>
<div id="detail-audit"></div>
<div class="official-links-bar" id="detail-official-links"></div>
</details>
<div class="panel-card anchor-sec" id="sec-detail-kline">
<div class="card-head wrap-head">
<div>
<h3>K 线与成交量 <span class="badge badge-ok" id="detail-engine-badge">日线图</span> <span class="info-icon" title="支持鼠标滚轮缩放、按住拖动平移、双击重置、键盘左右键移动光标、底部导航条自由选区">ⓘ</span></h3>
<p class="card-sub" id="detail-chart-sub">用同一段日线切换到周线或月线。</p>
</div>
<div class="chart-toolbar">
<div class="range-group" id="detail-gran-group" title="1分/5分/15分/1时/4时通过 Cloudflare Workers 实时拉取；日/周/月基于5年历史日线重采样">
<button class="range-btn" data-gran="1m" type="button">1分</button>
<button class="range-btn" data-gran="5m" type="button">5分</button>
<button class="range-btn" data-gran="15m" type="button">15分</button>
<button class="range-btn" data-gran="60m" type="button">1时</button>
<button class="range-btn" data-gran="4H" type="button">4时</button>
<button class="range-btn active" data-gran="1D" type="button">日线</button>
<button class="range-btn" data-gran="1W" type="button">周线</button>
<button class="range-btn" data-gran="1M" type="button">月线</button>
</div>
<div class="range-group" id="detail-range-group">
<button class="range-btn" data-range="1M" type="button">1M</button>
<button class="range-btn" data-range="3M" type="button">3M</button>
<button class="range-btn" data-range="6M" type="button">6M</button>
<button class="range-btn" data-range="YTD" type="button">YTD</button>
<button class="range-btn active" data-range="1Y" type="button">1Y</button>
<button class="range-btn" data-range="3Y" type="button">3Y</button>
<button class="range-btn" data-range="5Y" type="button">5Y</button>
<button class="range-btn" data-range="10Y" type="button">10Y</button>
<button class="range-btn" data-range="15Y" type="button">15Y</button>
<button class="range-btn" data-range="ALL" type="button">全部</button>
</div>
<div class="date-inputs" id="detail-date-inputs">
<input type="date" id="detail-date-start" aria-label="开始日期" />
<span class="muted">~</span>
<input type="date" id="detail-date-end" aria-label="结束日期" />
</div>
<button class="ctrl-btn btn-xs hidden" id="btn-detail-intraday-refresh" type="button">刷新分时</button>
<button class="ctrl-btn btn-xs" id="btn-detail-log" type="button">对数坐标</button>
<button class="ctrl-btn btn-xs" id="btn-detail-png" type="button" title="导出当前 K 线图为高清 PNG">导出PNG</button>
<button class="ctrl-btn btn-xs" id="btn-detail-csv" type="button" title="导出当前周期 OHLCV 数据为 CSV">导出CSV</button>
</div>
</div>
<div class="draw-toolbar" id="detail-draw-bar" aria-label="K线画线工具栏">
<span class="ind-group-lbl">画线</span>
<button class="ind-btn active" data-tool="none" type="button" title="指针模式（拖动平移）">指针</button>
<button class="ind-btn" data-tool="hline" type="button" title="水平参考线（在主图点击 1 次）">水平线</button>
<button class="ind-btn" data-tool="trend" type="button" title="趋势线（在主图依次点击起点和终点）">趋势线</button>
<button class="ind-btn" data-tool="fib" type="button" title="斐波那契回撤（在主图依次点击起点和终点）">斐波那契</button>
<span class="ind-sep" aria-hidden="true"></span>
<button class="ctrl-btn btn-xs" id="btn-draw-undo" type="button">撤销</button>
<button class="ctrl-btn btn-xs" id="btn-draw-clear" type="button">清空画线<span id="draw-count-badge"></span></button>
<span class="muted draw-hint" id="draw-hint-text">按日期与价格锚定保存在本地，按 ESC 退出绘制</span>
</div>
<div class="chart-stage" id="chart-detail-kline"></div>
<div class="ind-toolbar" id="detail-indicator-bar" aria-label="技术指标切换栏">
<div class="ind-group">
<span class="ind-group-lbl">主图</span>
<button class="ind-btn active" data-overlay="MA" type="button" title="均线 MA">MA</button>
<button class="ind-btn" data-overlay="EMA" type="button" title="指数均线 EMA">EMA</button>
<button class="ind-btn" data-overlay="VEGAS" type="button" title="维加斯通道：EMA(12)过滤线 + EMA(144/169)主隧道 + EMA(576/676)长周期隧道">维加斯通道</button>
<button class="ind-btn" data-overlay="BOLL" type="button" title="布林带 BOLL">BOLL</button>
<button class="ind-btn" data-overlay="SUPER" type="button" title="超级趋势 Supertrend (ATR跟踪线)">SUPER</button>
<button class="ind-btn" data-overlay="SAR" type="button" title="抛物线转向 Parabolic SAR(0.02, 0.20)">SAR</button>
<button class="ind-btn" data-overlay="VWAP" type="button" title="成交量加权均价 VWAP">VWAP</button>
<button class="ind-btn" data-overlay="AVL" type="button" title="日内/滚动典型均价线 AVL">AVL</button>
</div>
<div class="ind-sep" aria-hidden="true"></div>
<div class="ind-group">
<span class="ind-group-lbl">实景</span>
<button class="ind-btn" data-overlay="VRVP" type="button" title="可视区间价位成交量密集区 (VRVP) 与筹码峰值 POC">筹码VRVP</button>
<button class="ind-btn" data-overlay="POS" type="button" title="叠加本机 FIFO 账本该标的买卖点与加权持仓成本线">个人成本</button>
<button class="ind-btn" data-overlay="LADDER" type="button" title="叠加 V12.0 条件雷达三档支撑与过热警戒参考位">观察价位</button>
<button class="ind-btn" data-overlay="EVENTS" type="button" title="标注 2015-2026 美联储/中国央行关键宏观大事记">宏观大事记</button>
</div>
<div class="ind-sep" aria-hidden="true"></div>
<div class="ind-group">
<span class="ind-group-lbl">副图</span>
<button class="ind-btn active" data-sub-vol="1" type="button" title="成交量柱 + MA(5/10)均量线">VOL</button>
<button class="ind-btn" data-osc="MACD" type="button" title="MACD 指标">MACD</button>
<button class="ind-btn" data-osc="RSI" type="button" title="相对强弱指标 RSI">RSI</button>
<button class="ind-btn" data-osc="KDJ" type="button" title="随机指标 KDJ(9,3,3)">KDJ</button>
<button class="ind-btn" data-osc="ATR" type="button" title="平均真实波幅 ATR">ATR</button>
<button class="ind-btn" data-osc="OBV" type="button" title="能量潮指标 OBV + MA(10)">OBV</button>
</div>
<button class="ctrl-btn btn-xs" id="btn-toggle-ind-params" type="button" style="margin-left:auto" title="自定义 MA/EMA/BOLL/SUPER/MACD/RSI/ATR 周期参数">参数设置</button>
</div>
<div class="ind-params-panel hidden" id="ind-params-panel" aria-label="技术指标参数设置">
<label class="ind-param-field"><span>MA 周期 (逗号分隔)</span><input class="num-input" id="inp-ind-ma" type="text" value="7,25,99" /></label>
<label class="ind-param-field"><span>EMA 周期 (逗号分隔)</span><input class="num-input" id="inp-ind-ema" type="text" value="12,26,50" /></label>
<label class="ind-param-field"><span>BOLL (周期,倍数)</span><input class="num-input" id="inp-ind-boll" type="text" value="20,2" /></label>
<label class="ind-param-field"><span>SUPER (周期,倍数)</span><input class="num-input" id="inp-ind-super" type="text" value="10,3" /></label>
<label class="ind-param-field"><span>MACD (快,慢,信号)</span><input class="num-input" id="inp-ind-macd" type="text" value="12,26,9" /></label>
<label class="ind-param-field"><span>RSI 周期 (逗号分隔)</span><input class="num-input" id="inp-ind-rsi" type="text" value="6,12,24" /></label>
<label class="ind-param-field"><span>ATR 周期</span><input class="num-input" id="inp-ind-atr" type="number" min="2" max="200" value="14" /></label>
<div class="ind-param-actions">
<span class="muted" style="margin-right:auto">设置保存在本地浏览器</span>
<button class="ctrl-btn btn-xs" id="btn-ind-params-reset" type="button">恢复默认</button>
<button class="ctrl-btn btn-xs active" id="btn-ind-params-apply" type="button">应用参数</button>
</div>
</div>
<div class="period-strip" id="detail-period-returns"></div>
<div class="v13-div-strip hidden" id="detail-dividends-strip"></div>
<div class="chart-foot" id="foot-detail-kline"></div>
</div>
<div class="panel-card hidden" id="detail-etf-flow-card">
<div class="card-head">
<div>
<h3>单只 ETF 近期净申赎估算</h3>
<p class="card-sub">用相邻交易日的份额变化估算。</p>
</div>
</div>
<div class="chart-stage" id="chart-detail-etf-flow"></div>
</div>`,t.removeAttribute("data-deferred"))}export{mt as initSymbolDetailView,O as renderDetailPeriodReturns};
