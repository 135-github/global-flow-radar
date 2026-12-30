import"./studio-panel-styles-ByW8jswg.js";import{e as r,y as st,D as et,F as W,G as _,g as ot,f as h,v as T}from"./opening-LsZbTlJ2.js";import{decodeColumnarBars as j}from"./columnar-C2sGCWnL.js";import{e as lt}from"../main-CMuxUe_q.js";import{l as U,s as it,t as ct}from"./wealthOs-BLBSime9.js";import{r as dt}from"./quantWorkerClient-DLPNVjFZ.js";import{c as M}from"./wealthContext-Pue1TF56.js";import{e as rt,b as pt}from"./regimeValidity-DdTjuUOK.js";import{n as V,S as G,a as J,b as ut}from"../workers/quant.worker.js";{const n=document.createElement("style");n.dataset.studio="strategyLabView",n.textContent=`.quad-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.quad-pane{background:var(--panel-alt);border:1px solid var(--border);border-radius:var(--radius-sm);padding:10px 12px;min-width:0;display:flex;flex-direction:column;gap:6px}.quad-pane-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.quad-sym-sel{font-size:12px;max-width:210px}.quad-readout{font-size:12px;font-variant-numeric:tabular-nums;display:inline-flex;gap:6px;align-items:baseline}.quad-svg,.risk-svg,.bond-conv-svg{width:100%;height:auto;display:block}.v8-split{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:14px;align-items:start}.v8-kpi-4{grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:1050px){.quad-grid,.v8-split{grid-template-columns:1fr}.v8-kpi-4{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.v8-kpi-4{grid-template-columns:1fr}}
`,document.head.prepend(n)}function L(n){const l=Number(n);return Number.isFinite(l)?Math.abs(l)>=1e4?`${(l/1e4).toFixed(2)}万`:l.toLocaleString("zh-CN",{maximumFractionDigits:0}):"—"}function Q(n){if(!n||n.error||!n.series?.dates?.length)return`<div class="chart-empty">${r(n?.error||"点击上方按钮开始 15 年跨周期验真")}</div>`;const{dates:l,strategy:t,naiveDca:o,invested:x,stratDd:z,dcaDd:$}=n.series,m=l.length;if(m<2)return'<div class="chart-empty">样本点不足</div>';const C=720,b=192,d=74,E=28,p={top:26,right:18,bottom:26,left:60},H=p.top+b+E+d+p.bottom,w=C-p.left-p.right,f=k=>p.left+k/(m-1)*w,S=[...t,...o,...x],u=Math.min(...S)*.95,a=Math.max(...S)*1.04,e=Math.max(1,a-u),s=k=>p.top+b-(k-u)/e*b,i=p.top+b+E,c=Math.min(-10,...z,...$)*1.08,v=k=>i+Math.min(0,k)/c*d,g=M("--s-1","#CFAF70"),P=M("--s-2","#5D9CEC"),R=M("--text-dim","#69798F"),Y=M("--s-4","#24B38A"),q=M("--s-3","#E05A6A"),B=M("--grid","rgba(150,164,184,0.12)"),D=M("--text-sec","#96A4B8"),y=(k,N)=>k.map((A,O)=>`${O===0?"M":"L"}${f(O).toFixed(1)},${N(A).toFixed(1)}`).join(" "),F=y(t,s),I=`${F} L${f(m-1).toFixed(1)},${(p.top+b).toFixed(1)} L${f(0).toFixed(1)},${(p.top+b).toFixed(1)} Z`,tt=[0,.25,.5,.75,1].map(k=>{const N=u+e*k,A=s(N).toFixed(1);return`<line x1="${p.left}" y1="${A}" x2="${C-p.right}" y2="${A}" stroke="${B}" />
              <text x="${p.left-6}" y="${(Number(A)+3).toFixed(1)}" text-anchor="end" fill="${D}" font-size="9.5">${r(L(N))}</text>`}).join(""),nt=[0,Math.floor(m*.25),Math.floor(m*.5),Math.floor(m*.75),m-1].map(k=>`<text x="${f(k).toFixed(1)}" y="${H-7}" text-anchor="middle" fill="${D}" font-size="9.5">${r(l[k].slice(0,7))}</text>`).join(""),at=[0,.5,1].map(k=>{const N=c*k,A=v(N).toFixed(1);return`<line x1="${p.left}" y1="${A}" x2="${C-p.right}" y2="${A}" stroke="${B}" />
              <text x="${p.left-6}" y="${(Number(A)+3).toFixed(1)}" text-anchor="end" fill="${D}" font-size="9">${N.toFixed(0)}%</text>`}).join("");return`<svg class="v15-equity-svg simple-svg" viewBox="0 0 ${C} ${H}" width="100%" height="${H}" role="img" aria-label="规则策略与机械定投15年净值及水下回撤对比图">
    <text x="${p.left}" y="14" fill="${D}" font-size="10.5">
      <tspan fill="${g}" font-weight="700">━━ 你的规则策略</tspan>
      <tspan dx="12" fill="${P}" font-weight="600">━━ 等额定投</tspan>
      <tspan dx="12" fill="${R}">┈┈ 累计投入本金</tspan>
      <tspan dx="14">区间 ${r(n.startDate)} ~ ${r(n.endDate)} (${n.years}年)</tspan>
    </text>
    ${tt}
    <path d="${I}" fill="${g}" opacity="0.08" />
    <path d="${y(x,s)}" fill="none" stroke="${R}" stroke-width="1.25" stroke-dasharray="4,3" />
    <path d="${y(o,s)}" fill="none" stroke="${P}" stroke-width="1.7" opacity="0.88" />
    <path d="${F}" fill="none" stroke="${g}" stroke-width="2.1" />
    <text x="${p.left}" y="${(i-9).toFixed(1)}" fill="${D}" font-size="9.5">水下回撤曲线（TWR 口径）：<tspan fill="${Y}">绿=规则策略</tspan> · <tspan fill="${q}">红=机械定投</tspan></text>
    ${at}
    <path d="${y($,v)}" fill="none" stroke="${q}" stroke-width="1.4" opacity="0.75" />
    <path d="${y(z,v)}" fill="none" stroke="${Y}" stroke-width="1.7" />
    ${nt}
  </svg>`}function K(n){if(!n||n.error||!n.cells?.length)return`<div class="chart-empty">${r(n?.error||"暂无参数对比")}</div>`;const l=440,t=74,o=16,x=36,z=42,$=(l-t-o)/5,m=38,C=x+5*m+z,b=M("--text-sec","#96A4B8"),d=M("--text","#EDF1F7"),E=M("--accent","#CFAF70"),p=[];for(let w=0;w<5;w++){const f=x+w*m;p.push(`<text x="${t-8}" y="${(f+m/2+4).toFixed(1)}" text-anchor="end" fill="${b}" font-size="10.5">${r(String(n.yValues[w]))}</text>`);for(let S=0;S<5;S++){const u=n.cells[w][S],a=t+S*$,e=u.calmarDelta,s=e>=.08?"rgba(36,179,138,0.34)":e>=-.02||u.ddImprovePct>=1.5?"rgba(36,179,138,0.17)":e>=-.12?"rgba(207,175,112,0.20)":"rgba(224,90,106,0.24)",i=u.isCenter?E:"rgba(150,164,184,0.22)",c=u.isCenter?2.2:1,v=`${h(u.calmarDelta,2)}`,g=`DD ${u.maxDdPct.toFixed(0)}%`;p.push(`<g>
        <rect x="${(a+2).toFixed(1)}" y="${(f+2).toFixed(1)}" width="${($-4).toFixed(1)}" height="${(m-4).toFixed(1)}" rx="4" fill="${s}" stroke="${i}" stroke-width="${c}">
          <title>${r(n.xLabel)}=${u.xVal}, ${r(n.yLabel)}=${u.yVal} | CAGR ${u.cagrPct}% | MaxDD ${u.maxDdPct}% | Calmar Δ ${v}</title>
        </rect>
        <text x="${(a+$/2).toFixed(1)}" y="${(f+16).toFixed(1)}" text-anchor="middle" fill="${d}" font-size="10.5" font-weight="${u.isCenter?"700":"600"}">${r(v)}</text>
        <text x="${(a+$/2).toFixed(1)}" y="${(f+29).toFixed(1)}" text-anchor="middle" fill="${b}" font-size="9">${r(g)}</text>
      </g>`)}}const H=n.xValues.map((w,f)=>`<text x="${(t+(f+.5)*$).toFixed(1)}" y="${x+5*m+16}" text-anchor="middle" fill="${b}" font-size="10.5">${r(String(w))}</text>`).join("");return`<svg class="v15-plateau-svg simple-svg" viewBox="0 0 ${l} ${C}" width="100%" height="${C}" role="img" aria-label="2D参数敏感度高原热力图">
    <text x="${t}" y="15" fill="${d}" font-size="11" font-weight="700">参数敏感度 · 与定投的 Calmar 比率差</text>
    <text x="${t}" y="29" fill="${b}" font-size="9.5">绿块越多越稳健 · 金框为当前参数点 · 稳健格 ${n.sturdyCount}/${n.totalCells} (${n.stabilityScore}%)</text>
    ${p.join("")}
    ${H}
    <text x="${(t+(l-t-o)/2).toFixed(1)}" y="${C-6}" text-anchor="middle" fill="${b}" font-size="10">X轴：${r(n.xLabel)}  |  Y轴：${r(n.yLabel)}</text>
  </svg>`}function X(n){if(!n||n.error)return"";const l=n.strategy,t=n.naiveDca,o=n.buyHold,x=n.fxAttribution?`<div class="v15-fx-strip">
        <strong>USD/CNY 三维归因（${r(n.startDate)} ~ ${r(n.endDate)}）：</strong>
        <span>本币总收益 <strong>${h(n.fxAttribution.localReturnPct,2,"%")}</strong></span>
        <span>· 汇率贡献 (${n.fxAttribution.fxStart} &rarr; ${n.fxAttribution.fxEnd}) <strong class="${T(n.fxAttribution.fxReturnPct)}">${h(n.fxAttribution.fxReturnPct,2,"%")}</strong></span>
        <span>· 折合 CNY 总收益 <strong>${h(n.fxAttribution.cnyReturnPct,2,"%")}</strong></span>
      </div>`:"";return`<div class="table-wrap">
    <table class="data-table compact-table">
      <thead>
        <tr>
          <th>对比策略方案</th>
          <th class="num">累计投入</th>
          <th class="num">期末净值</th>
          <th class="num">累计收益率</th>
          <th class="num">TWR 年化 (CAGR)</th>
          <th class="num">最大回撤</th>
          <th class="num">夏普 / 卡尔玛</th>
          <th class="num">最长水下修复</th>
          <th class="num">成交次数 / 费用与分红</th>
        </tr>
      </thead>
      <tbody>
        <tr class="v14-row-alloc">
          <td><strong>你的规则策略</strong> <span class="badge badge-ok">${n.config.mode==="regime_switch"?"趋势轮动":"智能定投"}</span></td>
          <td class="num mono">${L(l.totalInvested)}</td>
          <td class="num mono"><strong>${L(l.finalValue)}</strong></td>
          <td class="num mono ${T(l.totalReturnPct)}"><strong>${h(l.totalReturnPct,2,"%")}</strong></td>
          <td class="num mono ${T(l.cagrPct)}"><strong>${h(l.cagrPct,2,"%")}</strong></td>
          <td class="num mono val-down"><strong>${l.maxDrawdownPct.toFixed(2)}%</strong></td>
          <td class="num mono">${l.sharpe.toFixed(2)} / <strong>${l.calmar.toFixed(2)}</strong></td>
          <td class="num mono">${l.longestUnderwaterMonths} 月</td>
          <td class="num muted">买${l.buyCount}/调${l.trimCount} · 费${L(l.feesPaid)} · 息${L(l.dividendsReinvested)}</td>
        </tr>
        <tr>
          <td><strong>等额定投</strong> <span class="badge badge-neutral">同现金流基准</span></td>
          <td class="num mono">${L(t.totalInvested)}</td>
          <td class="num mono">${L(t.finalValue)}</td>
          <td class="num mono ${T(t.totalReturnPct)}">${h(t.totalReturnPct,2,"%")}</td>
          <td class="num mono ${T(t.cagrPct)}">${h(t.cagrPct,2,"%")}</td>
          <td class="num mono val-down">${t.maxDrawdownPct.toFixed(2)}%</td>
          <td class="num mono">${t.sharpe.toFixed(2)} / ${t.calmar.toFixed(2)}</td>
          <td class="num mono">${t.longestUnderwaterMonths} 月</td>
          <td class="num muted">按月机械投入 · 息${L(t.dividendsReinvested)}</td>
        </tr>
        <tr>
          <td>期初一次性买入持有 <span class="badge badge-neutral">纯标的走势</span></td>
          <td class="num mono">${L(o.totalInvested)}</td>
          <td class="num mono">${L(o.finalValue)}</td>
          <td class="num mono ${T(o.totalReturnPct)}">${h(o.totalReturnPct,2,"%")}</td>
          <td class="num mono ${T(o.cagrPct)}">${h(o.cagrPct,2,"%")}</td>
          <td class="num mono val-down">${o.maxDrawdownPct.toFixed(2)}%</td>
          <td class="num mono">${o.sharpe.toFixed(2)} / ${o.calmar.toFixed(2)}</td>
          <td class="num mono">${o.longestUnderwaterMonths} 月</td>
          <td class="num muted">全程满仓参照</td>
        </tr>
      </tbody>
    </table>
  </div>${x}`}function Z(n){if(!n||n.error||!n.folds?.length)return`<div class="chart-empty">${r(n?.error||"暂无样本外滚动验证结果")}</div>`;const l=n.folds.map(o=>`<tr>
      <td class="num muted">#${o.foldIndex}</td>
      <td class="mono">${r(o.trainPeriod)}</td>
      <td><code>${r(o.chosenParams)}</code></td>
      <td class="num mono">${o.trainCalmar.toFixed(2)}</td>
      <td class="mono"><strong>${r(o.testPeriod)}</strong></td>
      <td class="num mono ${T(o.oosStratRetPct)}">${h(o.oosStratRetPct,2,"%")}</td>
      <td class="num mono ${T(o.oosDcaRetPct)}">${h(o.oosDcaRetPct,2,"%")}</td>
      <td class="num mono">${o.oosStratDdPct.toFixed(1)}% vs ${o.oosDcaDdPct.toFixed(1)}%</td>
      <td><span class="badge ${o.oosBeatDca?"badge-ok":"badge-warn"}">${o.oosBeatDca?"样本外达标":"落后基准"}</span></td>
    </tr>`).join(""),t=n.decayRatioPct!=null?`样本外卡尔玛保持率 <strong>${n.decayRatioPct}%</strong>（训练均值 ${n.avgTrainCalmar} &rarr; 样本外均值 ${n.avgOosCalmar}）`:`样本外平均卡尔玛 <strong>${n.avgOosCalmar}</strong>`;return`<div class="v15-wf-summary">
    <span>滚动方案：<strong>${n.trainYears}年训练 &rarr; 1年未知样本外实考</strong>（共 ${n.foldCount} 折）</span>
    <span>· 样本外胜率 <strong>${n.winCount}/${n.foldCount} (${n.oosWinRatePct}%)</strong></span>
    <span>· ${t}</span>
    <span>· 样本外平均减缓回撤 <strong class="${T(n.avgOosDdSaved)}">${h(n.avgOosDdSaved,2,"%")}</strong></span>
  </div>
  <div class="table-wrap">
    <table class="data-table compact-table">
      <thead>
        <tr>
          <th class="num">折</th>
          <th>训练窗口 (仅用于选参)</th>
          <th>训练集入选参数</th>
          <th class="num">训练Calmar</th>
          <th>样本外实考年 (完全冻结)</th>
          <th class="num">策略收益</th>
          <th class="num">机械定投</th>
          <th class="num">样本外回撤对照</th>
          <th>实考判定</th>
        </tr>
      </thead>
      <tbody>${l}</tbody>
    </table>
  </div>`}function bt(n={}){const l=document.getElementById("sec-v15-strategy-lab");if(!l)return{activate(){},redrawTheme(){},reload(){}};let t=V(U(G,null)),o=!1,x=null,z=null,$=null,m=null,C={sourceTag:"",barCount:0},b=0;const d=a=>document.getElementById(a);function E(){it(G,t)}function p(a){return dt("strategy_lab",a)}function H(){const a=d("v15-sym-select");if(!a)return;const e=n.getCatalog?.(),s=e&&e.size?Array.from(e.values()):[{id:"510300",name:"华泰柏瑞沪深300ETF"},{id:"SPY",name:"标普500ETF"},{id:"QQQ",name:"纳指100ETF"},{id:"GLD",name:"黄金现货ETF"},{id:"511010",name:"国债5年期ETF"},{id:"512890",name:"红利低波ETF"}];if(a.options.length===s.length){a.value=t.symbol;return}a.innerHTML=s.map(i=>`<option value="${r(i.id)}">${r(i.id)} · ${r(ot(i.id)||i.name)}</option>`).join(""),s.some(i=>i.id===t.symbol)||(t.symbol=s[0]?.id||"510300"),a.value=t.symbol}function w(){H();const a=(s,i)=>{const c=d(s);c&&(c.value=String(i))},e=(s,i)=>{const c=d(s);c&&(c.checked=!!i)};a("v15-sym-select",t.symbol),a("v15-mode",t.mode),a("v15-combinator",t.combinator),a("v15-horizon",t.horizonYears),a("v15-init-cap",t.initialCapital),a("v15-monthly",t.monthlyCash),a("v15-fee-bps",t.feeBps),e("v15-reinvest",t.reinvestDivs),e("v15-use-dd",t.useDrawdown),a("v15-dd-pct",t.ddThreshPct),e("v15-use-rsi",t.useRsi),a("v15-rsi-val",t.rsiThresh),e("v15-use-ma",t.useMa),a("v15-ma-win",t.maWindow),e("v15-use-boll",t.useBoll),e("v15-use-pct3y",t.usePct3y),a("v15-pct3y-val",t.pct3yThresh),a("v15-deploy-pct",t.deployFracPct),a("v15-cooldown",t.cooldownDays),e("v15-use-overheat",t.useOverheatExit),a("v15-overheat-rsi",t.overheatRsi),a("v15-overheat-ma",t.overheatMaPct),l.querySelectorAll("[data-v15-tpl]").forEach(s=>{s.classList.toggle("active",s.dataset.v15Tpl===t.templateId)})}function f(){const a=(s,i)=>{const c=Number(d(s)?.value);return Number.isFinite(c)?c:i},e=s=>!!d(s)?.checked;t=V({...t,symbol:d("v15-sym-select")?.value||t.symbol,mode:d("v15-mode")?.value||t.mode,combinator:d("v15-combinator")?.value||t.combinator,horizonYears:a("v15-horizon",t.horizonYears),initialCapital:a("v15-init-cap",t.initialCapital),monthlyCash:a("v15-monthly",t.monthlyCash),feeBps:a("v15-fee-bps",t.feeBps),reinvestDivs:e("v15-reinvest"),useDrawdown:e("v15-use-dd"),ddThreshPct:a("v15-dd-pct",t.ddThreshPct),useRsi:e("v15-use-rsi"),rsiThresh:a("v15-rsi-val",t.rsiThresh),useMa:e("v15-use-ma"),maWindow:a("v15-ma-win",t.maWindow),useBoll:e("v15-use-boll"),usePct3y:e("v15-use-pct3y"),pct3yThresh:a("v15-pct3y-val",t.pct3yThresh),deployFracPct:a("v15-deploy-pct",t.deployFracPct),cooldownDays:a("v15-cooldown",t.cooldownDays),useOverheatExit:e("v15-use-overheat"),overheatRsi:a("v15-overheat-rsi",t.overheatRsi),overheatMaPct:a("v15-overheat-ma",t.overheatMaPct)}),E()}function S(a){if(!a)return;const{backtest:e,plateau:s,walkForward:i,engine:c}=a,v=(y,F)=>{const I=d(y);I&&(I.textContent=F)},g=d("v15-source-badge");if(g&&(g.textContent=`${C.sourceTag} · ${C.barCount} 个交易日`,g.className="badge badge-ok"),e?.error){v("v15-kpi-cagr","—"),v("v15-kpi-dd","—"),v("v15-kpi-plateau","—"),v("v15-kpi-wf","—");const y=d("v15-equity-host");y&&(y.innerHTML=`<div class="chart-empty">${r(e.error)}</div>`);return}v("v15-kpi-cagr",`${h(e.strategy.cagrPct,2,"%")} (vs ${h(e.naiveDca.cagrPct,2,"%")})`),v("v15-kpi-dd",`${e.strategy.maxDrawdownPct.toFixed(1)}% (${h(e.drawdownImprovementPct,1,"%")})`),v("v15-kpi-plateau",s&&!s.error?`${s.stabilityScore}/100 · ${s.sturdyCount}/25格`:"—"),v("v15-kpi-wf",i&&!i.error?`${i.oosWinRatePct}% (${i.winCount}/${i.foldCount}折)`:"样本不足");const P=d("v15-plateau-verdict");P&&s?.verdict&&(P.textContent=s.verdict.label,P.className=`badge badge-${s.verdict.level}`);const R=d("v15-regime-host");if(R){const y=n.getCatalog?.()?.get(t.symbol)||{id:t.symbol},F=rt({item:y,bars:z,latest:n.getLatest?.(),macro:$,positioning:m,backtestYears:e?.years||t.horizonYears||10});R.innerHTML=pt(F)}const Y=d("v15-equity-host");Y&&(Y.innerHTML=Q(e));const q=d("v15-plateau-host");q&&(q.innerHTML=K(s));const B=d("v15-metrics-host");B&&(B.innerHTML=X(e));const D=d("v15-wf-host");D&&(D.innerHTML=Z(i))}async function u(){f();const a=++b,e=d("v15-equity-host");e&&(e.innerHTML=`<div class="chart-empty">正在加载 ${r(t.symbol)} 15 年列式日线并在 Web Worker 中执行回测、25 点参数高原与滚动样本外实考...</div>`);let s=[],i=[],c="近 5 年历史";const v=$?Promise.resolve($):st().catch(()=>null),g=m?Promise.resolve(m):et().catch(()=>null),P=await W(t.symbol);if(a!==b)return;if(P?.c?.length)s=j(P),i=Array.isArray(P.divs)?P.divs:[],c=`历史日线 (${s[0]?.[0]?.slice(0,4)||""}~${s[s.length-1]?.[0]?.slice(0,4)||""})`;else{const F=await _(t.symbol);if(a!==b)return;s=F?.bars||[],c="近 5 年日线"}const R=n.getCatalog?.()?.get(t.symbol),Y=!!(R&&(R.market==="US"||["美股","美债","商品"].includes(R.region))&&!/^\d{6}$/.test(t.symbol));let q=null;if(Y){const F=await W("USDCNY");if(F?.c?.length?q=j(F):q=(await _("USDCNY"))?.bars||null,a!==b)return}const[B,D]=await Promise.all([v,g]);if(a!==b)return;B&&($=B),D&&(m=D),z=s,C={sourceTag:c,barCount:s.length,divCount:i.length};const y=await p({bars:s,divs:i,fxBars:q,currency:Y?"USD":"CNY",config:t});a===b&&(x=y,S(y))}return l.addEventListener("click",async a=>{const e=a.target.closest("[data-v15-tpl]");if(e){const s=e.dataset.v15Tpl;J[s]&&(t=V({...J[s].config,templateId:s}),E(),w(),u());return}if(a.target.closest("#btn-v15-run")){u();return}if(a.target.closest("#btn-v15-export-sentinel")){f();const s=ut(t,n.getLatest?.()),i=JSON.stringify(s,null,2),c=d("v15-sentinel-export-box");c&&(c.textContent=i,c.classList.remove("hidden"));let v="请从下方复制。";try{await navigator.clipboard.writeText(i),v="已复制到剪贴板。"}catch{}const g=d("v15-toast");g&&(g.textContent=`已生成 ${t.symbol} 的预警规则 JSON。${v}`,g.classList.remove("hidden"));return}if(a.target.closest("#btn-v15-export-csv")){const s=x?.backtest?.series;if(!s?.dates?.length)return;lt(`strategy-lab-${t.symbol}-${ct()}.csv`,["日期","规则策略净值","机械定投净值","累计投入本金","策略回撤(%)","定投回撤(%)"],s.dates.map((i,c)=>[i,s.strategy[c],s.naiveDca[c],s.invested[c],s.stratDd[c],s.dcaDd[c]]))}}),l.addEventListener("change",a=>{(a.target.id==="v15-sym-select"||a.target.id==="v15-mode"||a.target.id==="v15-horizon")&&u()}),{activate(){w(),o||(o=!0,u())},reload(){t=V(U(G,null)),w(),o&&u()},reset(){b+=1,o=!1,x=null,z=null,$=null,m=null},redrawTheme(){x&&S(x)}}}{const n=document.querySelector("#panel-research[data-deferred]");n&&(n.innerHTML=`<div class="panel-card anchor-sec" id="sec-v15-strategy-lab">
<div class="card-head wrap-head">
<div>
<h3>检验策略 <span class="badge badge-ok" id="v15-source-badge">15年历史数据</span> <span class="badge badge-neutral" id="v15-plateau-verdict">待运行</span></h3>
<p class="card-sub">把同一笔钱分别用于规则策略、定投和长期持有，比较结果。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs active" data-v15-tpl="dip_value_dca" type="button">深跌分批定投</button>
<button class="ctrl-btn btn-xs" data-v15-tpl="vegas_trend" type="button">维加斯趋势轮动</button>
<button class="ctrl-btn btn-xs" data-v15-tpl="boll_rsi_meanrev" type="button">布林+RSI回归</button>
<button class="ctrl-btn btn-xs" data-v15-tpl="gold_cycle" type="button">黄金15年周期</button>
</div>
</div>
<div class="v15-controls-grid">
<label class="ind-param-field">
<span>回测标的</span>
<select class="ctrl-select" id="v15-sym-select"></select>
</label>
<label class="ind-param-field">
<span>执行模式</span>
<select class="ctrl-select" id="v15-mode">
<option value="smart_dca">低位增加定投</option>
<option value="regime_switch">轮动与现金切换</option>
</select>
</label>
<label class="ind-param-field">
<span>触发方式</span>
<select class="ctrl-select" id="v15-combinator">
<option value="AND">全部满足</option>
<option value="OR">满足任一条件</option>
</select>
</label>
<label class="ind-param-field">
<span>回测区间</span>
<select class="ctrl-select" id="v15-horizon">
<option value="5">近 5 年</option>
<option value="10">近 10 年</option>
<option value="15" selected>近 15 年 (全周期)</option>
</select>
</label>
</div>
<details class="fold-notes" id="strategy-settings"><summary>调整本金、每月投入和筛选条件</summary>
<div class="v15-controls-grid">
<label class="ind-param-field">
<span>初始资金 (元)</span>
<input class="num-input" id="v15-init-cap" type="number" min="0" step="10000" value="100000" />
</label>
<label class="ind-param-field">
<span>每月投入（元）</span>
<input class="num-input" id="v15-monthly" type="number" min="0" step="500" value="5000" />
</label>
<label class="ind-param-field">
<span>单边交易成本（基点）</span>
<input class="num-input" id="v15-fee-bps" type="number" min="0" max="150" step="1" value="5" />
</label>
<label class="ind-param-field">
<span>每次触发投入比例 (%)</span>
<input class="num-input" id="v15-deploy-pct" type="number" min="10" max="100" step="5" value="40" />
</label>
</div>
<div class="v15-blocks-grid">
<label class="v15-block-card">
<span class="v15-block-head"><input type="checkbox" id="v15-use-dd" checked /> <strong>52周回撤触发</strong></span>
<span class="v15-block-body">距 52W 高点回撤 &ge; <input class="num-input v15-mini-in" id="v15-dd-pct" type="number" min="2" max="45" step="1" value="12" /> %</span>
</label>
<label class="v15-block-card">
<span class="v15-block-head"><input type="checkbox" id="v15-use-rsi" checked /> <strong>RSI(14) 动量区</strong></span>
<span class="v15-block-body">14日 RSI &le; <input class="num-input v15-mini-in" id="v15-rsi-val" type="number" min="15" max="65" step="1" value="40" /></span>
</label>
<label class="v15-block-card">
<span class="v15-block-head"><input type="checkbox" id="v15-use-ma" /> <strong>均线 / 维加斯通道</strong></span>
<span class="v15-block-body">对照
<select class="ctrl-select v15-mini-sel" id="v15-ma-win">
<option value="60">MA60</option>
<option value="120">MA120</option>
<option value="144">EMA144 (维加斯)</option>
<option value="200">MA200</option>
<option value="250" selected>MA250 (年线)</option>
</select>
</span>
</label>
<label class="v15-block-card">
<span class="v15-block-head"><input type="checkbox" id="v15-use-pct3y" /> <strong>3年价格分位</strong></span>
<span class="v15-block-body">3年分位 &le; <input class="num-input v15-mini-in" id="v15-pct3y-val" type="number" min="5" max="80" step="5" value="35" /> %</span>
</label>
<label class="v15-block-card">
<span class="v15-block-head"><input type="checkbox" id="v15-use-boll" /> <strong>布林下轨 + 冷却</strong></span>
<span class="v15-block-body">跌破 BOLL(20,2) · 冷却 <input class="num-input v15-mini-in" id="v15-cooldown" type="number" min="1" max="60" step="1" value="15" /> 日</span>
</label>
<label class="v15-block-card">
<span class="v15-block-head"><input type="checkbox" id="v15-use-overheat" checked /> <strong>高位过热保护 + 分红</strong></span>
<span class="v15-block-body">RSI &ge; <input class="num-input v15-mini-in" id="v15-overheat-rsi" type="number" min="60" max="90" step="1" value="75" /> 且偏离年线 &ge; <input class="num-input v15-mini-in" id="v15-overheat-ma" type="number" min="5" max="60" step="1" value="22" />%</span>
</label>
</div>
</details>
<div class="toolbar v15-run-bar">
<label class="v10-check-label">
<input type="checkbox" id="v15-reinvest" checked />
<span>分红再投入 · 美股另计汇率影响</span>
</label>
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-v15-export-csv" type="button">导出净值 CSV</button>
<button class="ctrl-btn btn-xs" id="btn-v15-export-sentinel" type="button">导出预警规则 JSON</button>
<button class="btn-primary" id="btn-v15-run" type="button">运行回测</button>
</div>
</div>
<div id="v15-toast" class="v9-alert-banner v9-alert-ok hidden"></div>
<pre id="v15-sentinel-export-box" class="v15-json-pre hidden"></pre>
<div class="v9-kpi-grid" id="v15-summary-grid" style="margin-top:10px">
<div class="v9-kpi-box">
<span class="muted">年化收益 · 对比定投</span>
<strong id="v15-kpi-cagr">—</strong>
<span class="muted">按时间加权，减少资金进出的影响</span>
</div>
<div class="v9-kpi-box">
<span class="muted">最大回撤 · 对比定投</span>
<strong id="v15-kpi-dd">—</strong>
<span class="muted">括号内为正，表示回撤更小</span>
</div>
<div class="v9-kpi-box">
<span class="muted">参数稳定性</span>
<strong id="v15-kpi-plateau">—</strong>
<span class="muted">25 组相近参数中达标的比例</span>
</div>
<div class="v9-kpi-box">
<span class="muted">样本外胜率</span>
<strong id="v15-kpi-wf">—</strong>
<span class="muted">用前 3 年选参数，再检验下一年</span>
</div>
</div>
<div class="v15-split">
<div class="v15-visual-box" id="v15-equity-host"></div>
<div class="v15-visual-box" id="v15-plateau-host"></div>
</div>
<div id="v15-regime-host" style="margin-top:10px"></div>
<div id="v15-metrics-host" style="margin-top:10px"></div>
<div class="v12-sec-title">逐年检验结果</div>
<div id="v15-wf-host"></div>
<p class="muted" style="font-size:11.5px;margin:8px 0 0">按收盘信号在下一交易日执行。历史结果仅供参考，不代表未来收益。</p>
</div>
<div class="panel-card anchor-sec" id="sec-backtest">
<div class="card-head wrap-head">
<div>
<h3>定投与定期再平衡 <span class="badge badge-warn">历史表现仅供参考</span></h3>
<p class="card-sub">调整投入节奏和持仓比例，看过去 5 年的收益和回撤。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs" data-bt-preset="balanced50" type="button">50/40/10 示例</button>
<button class="ctrl-btn btn-xs" data-bt-preset="classic60" type="button">60/30/10 示例</button>
<button class="ctrl-btn btn-xs" data-bt-preset="equal4" type="button">等权 4 资产</button>
<button class="ctrl-btn btn-xs" data-bt-preset="eqbond50" type="button">股债 50/50</button>
<button class="ctrl-btn btn-xs" id="btn-bt-png" type="button">导出PNG</button>
<button class="ctrl-btn btn-xs" id="btn-bt-csv" type="button">导出CSV</button>
</div>
</div>
<div class="bt-grid">
<div class="bt-config">
<div class="bt-holdings-rows" id="bt-holdings-rows"></div>
<div style="display:flex;align-items:center;gap:8px;margin-top:8px">
<button class="ctrl-btn btn-xs" id="btn-bt-add" type="button">+ 添加资产</button>
</div>
<div class="sum-status" id="bt-weight-sum"></div>
<div class="bt-params-grid">
<label class="ind-param-field"><span>初始本金 (元)</span><input class="num-input" id="bt-init-cap" type="number" min="0" step="1000" value="10000" /></label>
<label class="ind-param-field"><span>每月定期投入 (元)</span><input class="num-input" id="bt-monthly" type="number" min="0" step="100" value="1000" /></label>
<label class="ind-param-field"><span>再平衡频率</span>
<select class="ctrl-select" id="bt-freq">
<option value="none">不再平衡 (买入持有)</option>
<option value="monthly">每月再平衡</option>
<option value="quarterly" selected>每季再平衡</option>
<option value="yearly">每年再平衡</option>
</select>
</label>
<label class="ind-param-field"><span>对照基准 (同现金流)</span>
<select class="ctrl-select" id="bt-bench">
<option value="510300" selected>510300 (沪深300ETF)</option>
<option value="SPY">SPY (标普500ETF)</option>
<option value="GLD">GLD (黄金ETF)</option>
<option value="">不显示基准</option>
</select>
</label>
<label class="ind-param-field"><span>开始日期</span><input class="num-input" id="bt-start" type="date" /></label>
<label class="ind-param-field"><span>结束日期 (留空为最新)</span><input class="num-input" id="bt-end" type="date" /></label>
</div>
<button class="btn-primary" id="btn-bt-run" type="button" style="width:100%;margin-top:10px">运行历史回测</button>
</div>
<div class="bt-result">
<div class="bt-kpis" id="bt-kpis"></div>
<div class="chart-stage" id="chart-backtest"></div>
</div>
</div>
<div class="chart-foot" id="foot-backtest">注：纯历史收盘价数学模拟，不含交易费率、分红税与滑点，不构成投资建议。</div>
</div>
<div class="panel-card anchor-sec" id="sec-compare">
<div class="card-head wrap-head">
<div>
<h3>多资产走势</h3>
<p class="card-sub">最多选 6 个标的。区间起点统一为 100。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs" data-cmp-preset="core" type="button">股债金经典</button>
<button class="ctrl-btn btn-xs" data-cmp-preset="tech" type="button">中美港科技</button>
<button class="ctrl-btn btn-xs" data-cmp-preset="broad" type="button">全球宽基</button>
<button class="ctrl-btn btn-xs" data-cmp-preset="safe" type="button">利率/黄金/美元</button>
<button class="ctrl-btn btn-xs" id="btn-cmp-png" type="button">导出PNG</button>
<button class="ctrl-btn btn-xs" id="btn-cmp-csv" type="button">导出CSV</button>
</div>
</div>
<div class="cmp-controls">
<div class="cmp-chips" id="cmp-chips"></div>
<select class="ctrl-select" id="cmp-add-select" aria-label="添加对比标的"></select>
<div class="range-group" id="cmp-range-group" style="margin-left:auto">
<button class="range-btn" data-range="3M" type="button">3M</button>
<button class="range-btn" data-range="6M" type="button">6M</button>
<button class="range-btn" data-range="YTD" type="button">YTD</button>
<button class="range-btn" data-range="1Y" type="button">1Y</button>
<button class="range-btn active" data-range="3Y" type="button">3Y</button>
<button class="range-btn" data-range="5Y" type="button">5Y</button>
<button class="range-btn" data-range="ALL" type="button">全部</button>
</div>
<button class="ctrl-btn btn-xs active" id="btn-cmp-gap" type="button" title="点击切换显示缺口、连续走势和原始数据。虚线跨越短缺口，不生成数值。">显示缺口</button>
<button class="ctrl-btn btn-xs" id="btn-cmp-log" type="button">对数坐标</button>
</div>
<div class="chart-stage" id="chart-compare"></div>
<div class="table-scroll" style="margin-top:10px">
<table class="market-table">
<thead>
<tr>
<th>标的</th>
<th>统计区间</th>
<th class="num">区间总涨跌</th>
<th class="num">年化收益率</th>
<th class="num">最大回撤</th>
<th class="num">年化波动率</th>
</tr>
</thead>
<tbody id="cmp-stats-tbody"></tbody>
</table>
</div>
</div>
<div class="panel-card anchor-sec" id="sec-v8-quad">
<div class="card-head wrap-head">
<div>
<h3>四图联动</h3>
<p class="card-sub">移动指针，四张图会一起对齐到同一天。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs" data-quad-preset="core" type="button">股债金四联</button>
<button class="ctrl-btn btn-xs" data-quad-preset="tech" type="button">中美港科技</button>
<button class="ctrl-btn btn-xs" data-quad-preset="safe" type="button">利率/黄金/美元</button>
<button class="ctrl-btn btn-xs" data-quad-preset="dividend" type="button">红利/宽基</button>
<div class="range-group" role="group" aria-label="2x2联动时间窗口">
<button class="range-btn" data-quad-range="3M" type="button">3M</button>
<button class="range-btn" data-quad-range="6M" type="button">6M</button>
<button class="range-btn active" data-quad-range="1Y" type="button">1Y</button>
<button class="range-btn" data-quad-range="3Y" type="button">3Y</button>
</div>
<button class="ctrl-btn btn-xs active" id="btn-quad-events" type="button">宏观事件标点</button>
</div>
</div>
<div class="quad-grid" id="v8-quad-grid"></div>
</div>
<div class="panel-card anchor-sec" id="sec-corr">
<div class="card-head wrap-head">
<div>
<h3>资产相关性</h3>
<p class="card-sub">只比较共同交易日。暖色表示同向，冷色表示反向。</p>
</div>
<div class="toolbar">
<div class="range-group" id="corr-win-group">
<button class="range-btn" data-win="60" type="button">60日</button>
<button class="range-btn" data-win="120" type="button">120日</button>
<button class="range-btn active" data-win="252" type="button">252日</button>
<button class="range-btn" data-win="756" type="button">3年</button>
</div>
<button class="ctrl-btn btn-xs" id="btn-corr-png" type="button">导出PNG</button>
<button class="ctrl-btn btn-xs" id="btn-corr-csv" type="button">导出CSV</button>
</div>
</div>
<div class="corr-summary" id="corr-summary"></div>
<div class="table-scroll"><div class="corr-stage" id="chart-corr"></div></div>
</div>
<div class="panel-card anchor-sec" id="sec-v8-risk">
<div class="card-head wrap-head">
<div>
<h3>持仓和风险占比</h3>
<p class="card-sub">持仓占比和风险占比可能不同。这里看每项资产对组合波动的影响。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs active" data-risk-preset="bond70" type="button">30股 / 70债</button>
<button class="ctrl-btn btn-xs" data-risk-preset="balanced50" type="button">50债 / 40股 / 10金</button>
<button class="ctrl-btn btn-xs" data-risk-preset="allweather" type="button">全天候五资产</button>
<button class="ctrl-btn btn-xs" data-risk-preset="equal4" type="button">等权四资产</button>
<button class="ctrl-btn btn-xs" data-risk-preset="sync_bt" type="button">同步上方回测权重</button>
<div class="range-group" role="group" aria-label="协方差样本窗口">
<button class="range-btn active" data-risk-win="252" type="button">1年</button>
<button class="range-btn" data-risk-win="756" type="button">3年</button>
</div>
</div>
</div>
<div class="macro-mini-strip v8-kpi-4" id="v8-risk-kpis"></div>
<div class="v8-split">
<div class="chart-stage" id="chart-v8-risk"></div>
<div class="table-scroll">
<table class="market-table regime-table">
<thead>
<tr>
<th>资产</th>
<th class="num">资金权重</th>
<th class="num">年化波动</th>
<th class="num">真实风险占比</th>
<th class="num">风险−权重差</th>
<th class="num">逆波参考权重</th>
</tr>
</thead>
<tbody id="v8-risk-tbody"></tbody>
</table>
</div>
</div>
<div class="chart-foot">注：逆波动率权重仅为等风险预算数学参照，基于历史波动率与相关性计算，不构成配置或调仓建议。</div>
</div>
<div class="panel-card anchor-sec" id="sec-v8-bond-sim">
<div class="card-head wrap-head">
<div>
<h3>利率变化对债券的影响</h3>
<p class="card-sub">调整利率变化幅度，看债券价格可能怎么变、多久能靠票息补回。</p>
</div>
<div class="toolbar">
<label style="display:inline-flex;align-items:center;gap:8px;font-size:12px">
<span>收益率变动 Δy:</span>
<input type="range" id="v8-bond-shock" min="-150" max="200" step="10" value="50" style="width:130px" />
<strong id="v8-bond-shock-val" style="min-width:52px">+50 bp</strong>
</label>
<div class="range-group" role="group" aria-label="持有期静态票息窗口">
<button class="range-btn" data-bond-horizon="6" type="button">持6月</button>
<button class="range-btn active" data-bond-horizon="12" type="button">持1年</button>
<button class="range-btn" data-bond-horizon="24" type="button">持2年</button>
<button class="range-btn" data-bond-horizon="36" type="button">持3年</button>
</div>
</div>
</div>
<div class="v8-split">
<div class="chart-stage" id="chart-v8-bond-conv"></div>
<div class="table-scroll">
<table class="market-table regime-table">
<thead>
<tr>
<th>久期档位</th>
<th class="num">当前参考YTM</th>
<th class="num">非线性价格变动</th>
<th class="num">凸性正贡献</th>
<th class="num">含静态票息总计</th>
<th class="num">票息回本耗时</th>
</tr>
</thead>
<tbody id="v8-bond-conv-tbody"></tbody>
</table>
</div>
</div>
</div>
<div class="panel-card anchor-sec" id="sec-v8-mc">
<div class="card-head wrap-head">
<div>
<h3>历史回放与模拟区间 <span class="badge badge-warn">历史重抽样</span></h3>
<p class="card-sub">对照历史波动期和 600 次模拟结果，图中范围为第 10 至第 90 百分位。</p>
</div>
<div class="toolbar">
<div class="range-group" role="group" aria-label="蒙特卡洛推演年限">
<button class="range-btn" data-mc-years="1" type="button">1年</button>
<button class="range-btn active" data-mc-years="3" type="button">3年</button>
<button class="range-btn" data-mc-years="5" type="button">5年</button>
</div>
<label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px"><span>初始</span><input class="num-input" id="v8-mc-init" type="number" min="0" step="10000" value="100000" style="width:86px;padding:3px 6px" /></label>
<label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px"><span>月投</span><input class="num-input" id="v8-mc-monthly" type="number" min="0" step="500" value="2000" style="width:74px;padding:3px 6px" /></label>
<button class="ctrl-btn btn-xs" id="btn-v8-mc-run" type="button">重新推演</button>
</div>
</div>
<div class="macro-mini-strip v8-kpi-4" id="v8-mc-kpis"></div>
<div class="v8-split">
<div class="table-scroll">
<table class="market-table regime-table">
<thead>
<tr>
<th>历史压力窗口（真实日线区间）</th>
<th class="num">样本</th>
<th class="num">组合涨跌</th>
<th class="num">区间最大回撤</th>
<th class="num">沪深300对照</th>
</tr>
</thead>
<tbody id="v8-crisis-tbody"></tbody>
</table>
</div>
<div class="chart-stage" id="chart-v8-mc"></div>
</div>
<div class="chart-foot">注：Block-Bootstrap 按 10 个连续交易日为块从真实历史收益中放回抽样（固定随机种子可复现），优于正态分布假设，但历史分布绝不代表未来实际收益。</div>
</div>
<div class="panel-card anchor-sec" id="sec-macro">
<div class="card-head wrap-head">
<div>
<h3>经济数据与央行日程</h3>
<p class="card-sub">常规日程可能调整，准确时间以发布机构公告为准。</p>
</div>
<div class="toolbar">
<div class="chip-group" id="macro-region-group">
<button class="chip active" data-region="all" type="button">全部</button>
<button class="chip" data-region="US" type="button">美国</button>
<button class="chip" data-region="CN" type="button">中国</button>
<button class="chip" data-region="GLOBAL" type="button">全球/自定义</button>
</div>
<div class="chip-group" id="macro-imp-group">
<button class="chip active" data-imp="all" type="button">全部级别</button>
<button class="chip" data-imp="high" type="button">仅高关注</button>
</div>
<div class="range-group" id="macro-win-group">
<button class="range-btn active" data-win="upcoming" type="button">即将到来</button>
<button class="range-btn" data-win="30d" type="button">未来30天</button>
<button class="range-btn" data-win="all" type="button">全部</button>
</div>
<button class="ctrl-btn btn-xs" id="btn-macro-csv" type="button">导出CSV</button>
</div>
</div>
<form class="macro-add-form" id="macro-add-form">
<input class="num-input" id="macro-inp-date" type="date" required aria-label="事件日期" />
<select class="ctrl-select" id="macro-inp-region" aria-label="地区">
<option value="GLOBAL">全球/其他</option>
<option value="CN">中国</option>
<option value="US">美国</option>
</select>
<input class="search-input" id="macro-inp-title" type="text" placeholder="添加本地自定义宏观/财报/备忘日程..." required />
<input class="search-input" id="macro-inp-note" type="text" placeholder="备注（可选）" />
<button class="ctrl-btn" type="submit">新增日程</button>
</form>
<div class="macro-list" id="macro-calendar-list"></div>
</div>`,n.removeAttribute("data-deferred"))}export{X as buildCompareMetricsHtml,Q as buildEquityCompareSvg,K as buildPlateauHeatmapSvg,Z as buildWalkForwardTableHtml,bt as initStrategyLabView};
