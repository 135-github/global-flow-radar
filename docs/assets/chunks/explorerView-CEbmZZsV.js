import{e as i,i as E,a as o,v as O,j as J,f as R}from"./opening-CHlc5W32.js";import{p as D,j as P,k as Q,l as z,m as U,n as N,b as X}from"../main-DNsLEzb_.js";import{buildMacroChartSvg as Y}from"./macroView-Bjx71DSV.js";import{c as W}from"./wealthContext-CxSMJruK.js";import"./studio-panel-styles-ByW8jswg.js";import"./wealthOs-BLBSime9.js";function Z(t,I=20){const $=2/(I+1);let x=null;return t.map(q=>{if(!E(q))return null;const A=Number(q);return x=x===null?A:A*$+x*(1-$),Number(x.toFixed(4))})}function ee(){const t={parsed:null,gran:"60m",range:"6mo",reqSeq:0,lastChart:null};function I(n,e,a,u){if(!n||!a||a.length<2)return;const L=a.map(r=>r[0]),b=a.map(r=>r[4]),C=a.map(r=>r[5]||0),M=Z(b,20),m=W("--s-1","#CFAF70"),v=W("--s-2","#5D9CEC"),{html:T,xPos:w}=Y({W:880,H:290,dates:L,bars:C.some(r=>r>0)?{label:"成交量",values:C,posColor:v,negColor:v,axis:"right",opacity:.22}:null,leftSeries:[{label:`${e.symbol} 收盘`,values:b,color:m,area:!0,width:2.1},{label:"EMA20",values:M,color:v,dashed:!0,width:1.4}],leftFmt:r=>r.toFixed(u),rightFmt:r=>N(r),ariaLabel:`${e.symbol} 即时走势图`});n.innerHTML=T,w.length&&X(n,w,r=>{const s=a[r];return`
          <div class="tt-date">${i(s[0])}</div>
          <div class="tt-row"><span style="color:${m}">收盘</span><strong>${o(s[4],u)}</strong></div>
          <div class="tt-row"><span>开 / 高 / 低</span><span>${o(s[1],u)} / ${o(s[2],u)} / ${o(s[3],u)}</span></div>
          ${s[5]>0?`<div class="tt-row"><span style="color:${v}">成交量</span><span>${i(N(s[5]))}</span></div>`:""}`})}async function $(){if(!t.parsed)return;const n=++t.reqSeq,e=t.parsed,a=document.getElementById("explorer-name"),u=document.getElementById("explorer-sub"),L=document.getElementById("explorer-price"),b=document.getElementById("explorer-change"),C=document.getElementById("explorer-freshness"),M=document.getElementById("explorer-metrics"),m=document.getElementById("chart-explorer"),v=document.getElementById("foot-explorer"),T=document.getElementById("explorer-official-links"),w=document.getElementById("explorer-config-snippet");if(a&&(a.textContent=e.name),u&&(u.textContent=`${e.symbol} · ${e.exchange} · ${e.region} · 即时按需查询（未写入仓库快照）`),m&&(m.innerHTML=`<div class="chart-empty">正在通过边缘中转节点拉取 ${i(e.symbol)} 实时行情与 K 线...</div>`),w&&(w.textContent=P(e)),T){const l=Q(e),S=l.filter(f=>f.tier==="authority"),H=l.filter(f=>f.tier!=="authority"),V=f=>`<a class="ext-link-btn ${f.tier==="authority"?"ext-link-auth":""}" href="${i(f.url)}" target="_blank" rel="noopener noreferrer">${i(f.label)} &#8599;</a>`;T.innerHTML=(S.length?'<span class="muted">法定公告与官方核验：</span>'+S.map(V).join(""):"")+(H.length?`<span class="muted" style="margin-left:${S.length?"6px":"0"}">行情参考：</span>`+H.map(V).join(""):"")}const[r,s]=await Promise.allSettled([z([e.symbol],9e3),U(e.symbol,t.gran,t.range,11e3)]);if(n!==t.reqSeq)return;const c=r.status==="fulfilled"?r.value?.[e.symbol]:null,y=s.status==="fulfilled"?s.value:null,g=y?.bars||[],h=c?.price??y?.price??(g.length?g[g.length-1][4]:null),B=c?.prevClose??y?.prevClose??null,j=c?.changePct??(E(h)&&E(B)&&B>0?(h-B)/B*100:null),d=E(h)&&Number(h)<20?3:2,_=y?.currency||e.currency||"";if(L&&(L.textContent=E(h)?`${o(h,d)} ${_}`:"暂未取得报价"),b&&(b.className=`detail-change ${O(j)}`,b.textContent=J(j,2,"%")),C){const l=c?.quoteTime||y?.quoteTime;C.textContent=l?`即时中转报价 · ${l} · ${c?.source||y?.source||"CF中转"}`:"若未返回报价，请检查代码后缀（如 A股 600519 / 港股 00700 / 美股 NVDA）或确认中转节点在线"}const p=g.map(l=>Number(l[4])).filter(Number.isFinite),k=p.length?Math.max(...p):null,F=p.length?Math.min(...p):null,K=p.length>=2&&p[0]>0?(p[p.length-1]/p[0]-1)*100:null,G=k&&E(h)?(h-k)/k*100:null;if(M){const l=[["昨收",o(B,d)],["今开",o(c?.open,d)],["日内高 / 低",`${o(c?.high,d)} / ${o(c?.low,d)}`],["成交量",c?.volume?N(c.volume):"—"],["窗口区间",F!=null&&k!=null?`${o(F,d)} ~ ${o(k,d)}`:"—"],["窗口涨跌幅",R(K,2,"%")],["距窗口高点",R(G,2,"%")],["K 线样本",`${g.length} 根 (${t.gran} / ${t.range})`]];M.innerHTML=l.map(([S,H])=>`<div class="dm-cell"><div class="dm-lbl">${i(S)}</div><div class="dm-val">${i(H)}</div></div>`).join("")}if(m)if(g.length<2){t.lastChart=null;const l=s.status==="rejected"?s.reason?.message||"中转拉取失败":"未返回有效走势数据";m.innerHTML=`<div class="chart-empty">暂未获取到 ${i(e.symbol)} 的历史走势（${i(l)}）。你仍可使用上方官方链接直达交易所 / SEC / 巨潮公告核验。</div>`}else t.lastChart={p:e,bars:g,dec:d},I(m,e,g,d);v&&(v.textContent="即时按需查询仅经 Cloudflare Worker 实时转发公开行情，不修改仓库快照；如需纳入每日自动采集与 5 年完整复权日线，请复制下方配置至 config/custom_symbols.json。")}function x(){document.querySelectorAll("[data-exp-gran]").forEach(n=>{n.addEventListener("click",()=>{t.gran=n.dataset.expGran,t.range=n.dataset.expRange,document.querySelectorAll("[data-exp-gran]").forEach(e=>e.classList.toggle("active",e===n)),$()})}),document.getElementById("btn-explorer-copy")?.addEventListener("click",async()=>{const n=document.getElementById("explorer-config-snippet")?.textContent||"",e=document.getElementById("btn-explorer-copy");try{if(await navigator.clipboard.writeText(n),e){const a=e.textContent;e.textContent="已复制 JSON 片段",setTimeout(()=>{e.textContent=a},1800)}}catch{}})}x();function q(n){const e=D(n);if(!e){const a=document.getElementById("chart-explorer");a&&(a.innerHTML=`<div class="chart-empty">无法识别的代码格式：${i(n)}。请输入 A 股 6 位代码（如 600519）、港股代码（如 00700）或美股代码（如 NVDA / BRK-B）。</div>`);return}t.parsed=e,$()}function A(){if(!t.lastChart)return;const n=document.getElementById("chart-explorer");I(n,t.lastChart.p,t.lastChart.bars,t.lastChart.dec)}return{open:q,redrawTheme:A}}{const t=document.querySelector("#explorer-view[data-deferred]");t&&(t.innerHTML=`<div class="detail-topbar">
<button class="ctrl-btn" id="btn-explorer-back" type="button">&larr; 返回</button>
<div class="detail-title-group">
<h2 id="explorer-name">—</h2>
<span class="cell-code" id="explorer-sub">—</span>
</div>
<div class="detail-actions">
<div class="range-group" role="group" aria-label="探索图表周期">
<button class="range-btn active" data-exp-gran="60m" data-exp-range="6mo" type="button">60分/6月</button>
<button class="range-btn" data-exp-gran="15m" data-exp-range="1mo" type="button">15分/1月</button>
<button class="range-btn" data-exp-gran="5m" data-exp-range="5d" type="button">5分/5日</button>
<button class="range-btn" data-exp-gran="1m" data-exp-range="1d" type="button">1分/当日</button>
</div>
</div>
</div>
<div class="detail-hero anchor-sec" id="sec-explorer-hero">
<div class="detail-price-block">
<div class="detail-price" id="explorer-price">—</div>
<div class="detail-change" id="explorer-change">—</div>
<div class="muted" id="explorer-freshness">—</div>
</div>
<div class="detail-metrics-grid" id="explorer-metrics"></div>
</div>
<div class="official-links-bar" id="explorer-official-links"></div>
<div class="panel-card anchor-sec" id="sec-explorer-chart">
<div class="card-head wrap-head">
<div>
<h3>即时行情与 EMA20 走势</h3>
<p class="card-sub">输入 A 股、港股或美股代码，查看价格和 20 日均线。</p>
</div>
</div>
<div class="chart-stage" id="chart-explorer"></div>
<div class="chart-foot" id="foot-explorer"></div>
</div>
<div class="panel-card anchor-sec" id="sec-explorer-config">
<div class="card-head wrap-head">
<div>
<h3>纳入永久跟踪清单</h3>
<p class="card-sub">将下面的配置加到 <code>config/custom_symbols.json</code>，下一轮采集就会带上它。</p>
</div>
<button class="ctrl-btn btn-xs" id="btn-explorer-copy" type="button">复制配置片段</button>
</div>
<pre class="explorer-snippet" id="explorer-config-snippet"></pre>
</div>`,t.removeAttribute("data-deferred"))}export{P as buildCustomSymbolSnippet,ee as initExplorerView,D as parseAdhocSymbol};
