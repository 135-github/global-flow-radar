import"./studio-panel-styles-CZ0QUySt.js";import{e as d,f as h,v as S,n as st,l as et,u as G,p as _,o as ot,a as lt}from"../main.js";import{decodeColumnarBars as U}from"./columnar-C2sGCWnL.js";import{l as j,s as it,t as ct}from"./wealthOs-Th9I156C.js";import{r as rt}from"./quantWorkerClient-DLPNVjFZ.js";import{c as M}from"./wealthContext-DatyCMX1.js";import{e as dt,b as pt}from"./regimeValidity-D7_vRVnm.js";import{n as W,S as J,b as ut,a as V}from"../workers/quant.worker.js";function R(n){const l=Number(n);return Number.isFinite(l)?Math.abs(l)>=1e4?`${(l/1e4).toFixed(2)}万`:l.toLocaleString("zh-CN",{maximumFractionDigits:0}):"—"}function Q(n){if(!n||n.error||!n.series?.dates?.length)return`<div class="chart-empty">${d(n?.error||"点击上方按钮开始 15 年跨周期验真")}</div>`;const{dates:l,strategy:t,naiveDca:o,invested:y,stratDd:q,dcaDd:x}=n.series,m=l.length;if(m<2)return'<div class="chart-empty">样本点不足</div>';const w=720,v=192,r=74,H=28,p={top:26,right:18,bottom:26,left:60},E=p.top+v+H+r+p.bottom,k=w-p.left-p.right,$=f=>p.left+f/(m-1)*k,T=[...t,...o,...y],u=Math.min(...T)*.95,a=Math.max(...T)*1.04,e=Math.max(1,a-u),s=f=>p.top+v-(f-u)/e*v,i=p.top+v+H,c=Math.min(-10,...q,...x)*1.08,b=f=>i+Math.min(0,f)/c*r,C=M("--s-1","#CFAF70"),P=M("--s-2","#5D9CEC"),L=M("--text-dim","#69798F"),z=M("--s-4","#24B38A"),A=M("--s-3","#E05A6A"),B=M("--grid","rgba(150,164,184,0.12)"),D=M("--text-sec","#96A4B8"),g=(f,N)=>f.map((Y,O)=>`${O===0?"M":"L"}${$(O).toFixed(1)},${N(Y).toFixed(1)}`).join(" "),F=g(t,s),I=`${F} L${$(m-1).toFixed(1)},${(p.top+v).toFixed(1)} L${$(0).toFixed(1)},${(p.top+v).toFixed(1)} Z`,tt=[0,.25,.5,.75,1].map(f=>{const N=u+e*f,Y=s(N).toFixed(1);return`<line x1="${p.left}" y1="${Y}" x2="${w-p.right}" y2="${Y}" stroke="${B}" />
              <text x="${p.left-6}" y="${(Number(Y)+3).toFixed(1)}" text-anchor="end" fill="${D}" font-size="9.5">${d(R(N))}</text>`}).join(""),nt=[0,Math.floor(m*.25),Math.floor(m*.5),Math.floor(m*.75),m-1].map(f=>`<text x="${$(f).toFixed(1)}" y="${E-7}" text-anchor="middle" fill="${D}" font-size="9.5">${d(l[f].slice(0,7))}</text>`).join(""),at=[0,.5,1].map(f=>{const N=c*f,Y=b(N).toFixed(1);return`<line x1="${p.left}" y1="${Y}" x2="${w-p.right}" y2="${Y}" stroke="${B}" />
              <text x="${p.left-6}" y="${(Number(Y)+3).toFixed(1)}" text-anchor="end" fill="${D}" font-size="9">${N.toFixed(0)}%</text>`}).join("");return`<svg class="v15-equity-svg simple-svg" viewBox="0 0 ${w} ${E}" width="100%" height="${E}" role="img" aria-label="规则策略与机械定投15年净值及水下回撤对比图">
    <text x="${p.left}" y="14" fill="${D}" font-size="10.5">
      <tspan fill="${C}" font-weight="700">━━ 你的规则策略</tspan>
      <tspan dx="12" fill="${P}" font-weight="600">━━ 无脑机械定投</tspan>
      <tspan dx="12" fill="${L}">┈┈ 累计投入本金</tspan>
      <tspan dx="14">区间 ${d(n.startDate)} ~ ${d(n.endDate)} (${n.years}年)</tspan>
    </text>
    ${tt}
    <path d="${I}" fill="${C}" opacity="0.08" />
    <path d="${g(y,s)}" fill="none" stroke="${L}" stroke-width="1.25" stroke-dasharray="4,3" />
    <path d="${g(o,s)}" fill="none" stroke="${P}" stroke-width="1.7" opacity="0.88" />
    <path d="${F}" fill="none" stroke="${C}" stroke-width="2.1" />
    <text x="${p.left}" y="${(i-9).toFixed(1)}" fill="${D}" font-size="9.5">水下回撤曲线（TWR 口径）：<tspan fill="${z}">绿=规则策略</tspan> · <tspan fill="${A}">红=机械定投</tspan></text>
    ${at}
    <path d="${g(x,b)}" fill="none" stroke="${A}" stroke-width="1.4" opacity="0.75" />
    <path d="${g(q,b)}" fill="none" stroke="${z}" stroke-width="1.7" />
    ${nt}
  </svg>`}function K(n){if(!n||n.error||!n.cells?.length)return`<div class="chart-empty">${d(n?.error||"暂无参数高原矩阵")}</div>`;const l=440,t=74,o=16,y=36,q=42,x=(l-t-o)/5,m=38,w=y+5*m+q,v=M("--text-sec","#96A4B8"),r=M("--text","#EDF1F7"),H=M("--accent","#CFAF70"),p=[];for(let k=0;k<5;k++){const $=y+k*m;p.push(`<text x="${t-8}" y="${($+m/2+4).toFixed(1)}" text-anchor="end" fill="${v}" font-size="10.5">${d(String(n.yValues[k]))}</text>`);for(let T=0;T<5;T++){const u=n.cells[k][T],a=t+T*x,e=u.calmarDelta,s=e>=.08?"rgba(36,179,138,0.34)":e>=-.02||u.ddImprovePct>=1.5?"rgba(36,179,138,0.17)":e>=-.12?"rgba(207,175,112,0.20)":"rgba(224,90,106,0.24)",i=u.isCenter?H:"rgba(150,164,184,0.22)",c=u.isCenter?2.2:1,b=`${h(u.calmarDelta,2)}`,C=`DD ${u.maxDdPct.toFixed(0)}%`;p.push(`<g>
        <rect x="${(a+2).toFixed(1)}" y="${($+2).toFixed(1)}" width="${(x-4).toFixed(1)}" height="${(m-4).toFixed(1)}" rx="4" fill="${s}" stroke="${i}" stroke-width="${c}">
          <title>${d(n.xLabel)}=${u.xVal}, ${d(n.yLabel)}=${u.yVal} | CAGR ${u.cagrPct}% | MaxDD ${u.maxDdPct}% | Calmar Δ ${b}</title>
        </rect>
        <text x="${(a+x/2).toFixed(1)}" y="${($+16).toFixed(1)}" text-anchor="middle" fill="${r}" font-size="10.5" font-weight="${u.isCenter?"700":"600"}">${d(b)}</text>
        <text x="${(a+x/2).toFixed(1)}" y="${($+29).toFixed(1)}" text-anchor="middle" fill="${v}" font-size="9">${d(C)}</text>
      </g>`)}}const E=n.xValues.map((k,$)=>`<text x="${(t+($+.5)*x).toFixed(1)}" y="${y+5*m+16}" text-anchor="middle" fill="${v}" font-size="10.5">${d(String(k))}</text>`).join("");return`<svg class="v15-plateau-svg simple-svg" viewBox="0 0 ${l} ${w}" width="100%" height="${w}" role="img" aria-label="2D参数敏感度高原热力图">
    <text x="${t}" y="15" fill="${r}" font-size="11" font-weight="700">2D 参数敏感度高原（格内值 = Calmar 相对无脑定投差值）</text>
    <text x="${t}" y="29" fill="${v}" font-size="9.5">绿块越多越稳健 · 金框为当前参数点 · 稳健格 ${n.sturdyCount}/${n.totalCells} (${n.stabilityScore}%)</text>
    ${p.join("")}
    ${E}
    <text x="${(t+(l-t-o)/2).toFixed(1)}" y="${w-6}" text-anchor="middle" fill="${v}" font-size="10">X轴：${d(n.xLabel)}  |  Y轴：${d(n.yLabel)}</text>
  </svg>`}function X(n){if(!n||n.error)return"";const l=n.strategy,t=n.naiveDca,o=n.buyHold,y=n.fxAttribution?`<div class="v15-fx-strip">
        <strong>USD/CNY 三维归因（${d(n.startDate)} ~ ${d(n.endDate)}）：</strong>
        <span>本币总收益 <strong>${h(n.fxAttribution.localReturnPct,2,"%")}</strong></span>
        <span>· 汇率贡献 (${n.fxAttribution.fxStart} &rarr; ${n.fxAttribution.fxEnd}) <strong class="${S(n.fxAttribution.fxReturnPct)}">${h(n.fxAttribution.fxReturnPct,2,"%")}</strong></span>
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
          <td class="num mono">${R(l.totalInvested)}</td>
          <td class="num mono"><strong>${R(l.finalValue)}</strong></td>
          <td class="num mono ${S(l.totalReturnPct)}"><strong>${h(l.totalReturnPct,2,"%")}</strong></td>
          <td class="num mono ${S(l.cagrPct)}"><strong>${h(l.cagrPct,2,"%")}</strong></td>
          <td class="num mono val-down"><strong>${l.maxDrawdownPct.toFixed(2)}%</strong></td>
          <td class="num mono">${l.sharpe.toFixed(2)} / <strong>${l.calmar.toFixed(2)}</strong></td>
          <td class="num mono">${l.longestUnderwaterMonths} 月</td>
          <td class="num muted">买${l.buyCount}/调${l.trimCount} · 费${R(l.feesPaid)} · 息${R(l.dividendsReinvested)}</td>
        </tr>
        <tr>
          <td><strong>无脑等额定期定投</strong> <span class="badge badge-neutral">同现金流基准</span></td>
          <td class="num mono">${R(t.totalInvested)}</td>
          <td class="num mono">${R(t.finalValue)}</td>
          <td class="num mono ${S(t.totalReturnPct)}">${h(t.totalReturnPct,2,"%")}</td>
          <td class="num mono ${S(t.cagrPct)}">${h(t.cagrPct,2,"%")}</td>
          <td class="num mono val-down">${t.maxDrawdownPct.toFixed(2)}%</td>
          <td class="num mono">${t.sharpe.toFixed(2)} / ${t.calmar.toFixed(2)}</td>
          <td class="num mono">${t.longestUnderwaterMonths} 月</td>
          <td class="num muted">按月机械投入 · 息${R(t.dividendsReinvested)}</td>
        </tr>
        <tr>
          <td>期初一次性买入持有 <span class="badge badge-neutral">纯标的走势</span></td>
          <td class="num mono">${R(o.totalInvested)}</td>
          <td class="num mono">${R(o.finalValue)}</td>
          <td class="num mono ${S(o.totalReturnPct)}">${h(o.totalReturnPct,2,"%")}</td>
          <td class="num mono ${S(o.cagrPct)}">${h(o.cagrPct,2,"%")}</td>
          <td class="num mono val-down">${o.maxDrawdownPct.toFixed(2)}%</td>
          <td class="num mono">${o.sharpe.toFixed(2)} / ${o.calmar.toFixed(2)}</td>
          <td class="num mono">${o.longestUnderwaterMonths} 月</td>
          <td class="num muted">全程满仓参照</td>
        </tr>
      </tbody>
    </table>
  </div>${y}`}function Z(n){if(!n||n.error||!n.folds?.length)return`<div class="chart-empty">${d(n?.error||"暂无样本外滚动验证结果")}</div>`;const l=n.folds.map(o=>`<tr>
      <td class="num muted">#${o.foldIndex}</td>
      <td class="mono">${d(o.trainPeriod)}</td>
      <td><code>${d(o.chosenParams)}</code></td>
      <td class="num mono">${o.trainCalmar.toFixed(2)}</td>
      <td class="mono"><strong>${d(o.testPeriod)}</strong></td>
      <td class="num mono ${S(o.oosStratRetPct)}">${h(o.oosStratRetPct,2,"%")}</td>
      <td class="num mono ${S(o.oosDcaRetPct)}">${h(o.oosDcaRetPct,2,"%")}</td>
      <td class="num mono">${o.oosStratDdPct.toFixed(1)}% vs ${o.oosDcaDdPct.toFixed(1)}%</td>
      <td><span class="badge ${o.oosBeatDca?"badge-ok":"badge-warn"}">${o.oosBeatDca?"样本外达标":"落后基准"}</span></td>
    </tr>`).join(""),t=n.decayRatioPct!=null?`样本外卡尔玛保持率 <strong>${n.decayRatioPct}%</strong>（训练均值 ${n.avgTrainCalmar} &rarr; 样本外均值 ${n.avgOosCalmar}）`:`样本外平均卡尔玛 <strong>${n.avgOosCalmar}</strong>`;return`<div class="v15-wf-summary">
    <span>滚动方案：<strong>${n.trainYears}年训练 &rarr; 1年未知样本外实考</strong>（共 ${n.foldCount} 折）</span>
    <span>· 样本外胜率 <strong>${n.winCount}/${n.foldCount} (${n.oosWinRatePct}%)</strong></span>
    <span>· ${t}</span>
    <span>· 样本外平均减缓回撤 <strong class="${S(n.avgOosDdSaved)}">${h(n.avgOosDdSaved,2,"%")}</strong></span>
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
  </div>`}function bt(n={}){const l=document.getElementById("sec-v15-strategy-lab");if(!l)return{activate(){},redrawTheme(){},reload(){}};let t=W(j(V,null)),o=!1,y=null,q=null,x=null,m=null,w={sourceTag:"",barCount:0},v=0;const r=a=>document.getElementById(a);function H(){it(V,t)}function p(a){return rt("strategy_lab",a)}function E(){const a=r("v15-sym-select");if(!a)return;const e=n.getCatalog?.(),s=e&&e.size?Array.from(e.values()):[{id:"510300",name:"华泰柏瑞沪深300ETF"},{id:"SPY",name:"标普500ETF"},{id:"QQQ",name:"纳指100ETF"},{id:"GLD",name:"黄金现货ETF"},{id:"511010",name:"国债5年期ETF"},{id:"512890",name:"红利低波ETF"}];if(a.options.length===s.length){a.value=t.symbol;return}a.innerHTML=s.map(i=>`<option value="${d(i.id)}">${d(i.id)} · ${d(ot(i.id)||i.name)}</option>`).join(""),s.some(i=>i.id===t.symbol)||(t.symbol=s[0]?.id||"510300"),a.value=t.symbol}function k(){E();const a=(s,i)=>{const c=r(s);c&&(c.value=String(i))},e=(s,i)=>{const c=r(s);c&&(c.checked=!!i)};a("v15-sym-select",t.symbol),a("v15-mode",t.mode),a("v15-combinator",t.combinator),a("v15-horizon",t.horizonYears),a("v15-init-cap",t.initialCapital),a("v15-monthly",t.monthlyCash),a("v15-fee-bps",t.feeBps),e("v15-reinvest",t.reinvestDivs),e("v15-use-dd",t.useDrawdown),a("v15-dd-pct",t.ddThreshPct),e("v15-use-rsi",t.useRsi),a("v15-rsi-val",t.rsiThresh),e("v15-use-ma",t.useMa),a("v15-ma-win",t.maWindow),e("v15-use-boll",t.useBoll),e("v15-use-pct3y",t.usePct3y),a("v15-pct3y-val",t.pct3yThresh),a("v15-deploy-pct",t.deployFracPct),a("v15-cooldown",t.cooldownDays),e("v15-use-overheat",t.useOverheatExit),a("v15-overheat-rsi",t.overheatRsi),a("v15-overheat-ma",t.overheatMaPct),l.querySelectorAll("[data-v15-tpl]").forEach(s=>{s.classList.toggle("active",s.dataset.v15Tpl===t.templateId)})}function $(){const a=(s,i)=>{const c=Number(r(s)?.value);return Number.isFinite(c)?c:i},e=s=>!!r(s)?.checked;t=W({...t,symbol:r("v15-sym-select")?.value||t.symbol,mode:r("v15-mode")?.value||t.mode,combinator:r("v15-combinator")?.value||t.combinator,horizonYears:a("v15-horizon",t.horizonYears),initialCapital:a("v15-init-cap",t.initialCapital),monthlyCash:a("v15-monthly",t.monthlyCash),feeBps:a("v15-fee-bps",t.feeBps),reinvestDivs:e("v15-reinvest"),useDrawdown:e("v15-use-dd"),ddThreshPct:a("v15-dd-pct",t.ddThreshPct),useRsi:e("v15-use-rsi"),rsiThresh:a("v15-rsi-val",t.rsiThresh),useMa:e("v15-use-ma"),maWindow:a("v15-ma-win",t.maWindow),useBoll:e("v15-use-boll"),usePct3y:e("v15-use-pct3y"),pct3yThresh:a("v15-pct3y-val",t.pct3yThresh),deployFracPct:a("v15-deploy-pct",t.deployFracPct),cooldownDays:a("v15-cooldown",t.cooldownDays),useOverheatExit:e("v15-use-overheat"),overheatRsi:a("v15-overheat-rsi",t.overheatRsi),overheatMaPct:a("v15-overheat-ma",t.overheatMaPct)}),H()}function T(a){if(!a)return;const{backtest:e,plateau:s,walkForward:i,engine:c}=a,b=(g,F)=>{const I=r(g);I&&(I.textContent=F)},C=r("v15-source-badge");if(C&&(C.textContent=`${w.sourceTag} · ${w.barCount} 日线 · ${c==="worker"?"Web Worker 并行":"主线程"}`,C.className="badge badge-ok"),e?.error){b("v15-kpi-cagr","—"),b("v15-kpi-dd","—"),b("v15-kpi-plateau","—"),b("v15-kpi-wf","—");const g=r("v15-equity-host");g&&(g.innerHTML=`<div class="chart-empty">${d(e.error)}</div>`);return}b("v15-kpi-cagr",`${h(e.strategy.cagrPct,2,"%")} (vs ${h(e.naiveDca.cagrPct,2,"%")})`),b("v15-kpi-dd",`${e.strategy.maxDrawdownPct.toFixed(1)}% (${h(e.drawdownImprovementPct,1,"%")})`),b("v15-kpi-plateau",s&&!s.error?`${s.stabilityScore}/100 · ${s.sturdyCount}/25格`:"—"),b("v15-kpi-wf",i&&!i.error?`${i.oosWinRatePct}% (${i.winCount}/${i.foldCount}折)`:"样本不足");const P=r("v15-plateau-verdict");P&&s?.verdict&&(P.textContent=s.verdict.label,P.className=`badge badge-${s.verdict.level}`);const L=r("v15-regime-host");if(L){const g=n.getCatalog?.()?.get(t.symbol)||{id:t.symbol},F=dt({item:g,bars:q,latest:n.getLatest?.(),macro:x,positioning:m,backtestYears:e?.years||t.horizonYears||10});L.innerHTML=pt(F)}const z=r("v15-equity-host");z&&(z.innerHTML=Q(e));const A=r("v15-plateau-host");A&&(A.innerHTML=K(s));const B=r("v15-metrics-host");B&&(B.innerHTML=X(e));const D=r("v15-wf-host");D&&(D.innerHTML=Z(i))}async function u(){$();const a=++v,e=r("v15-equity-host");e&&(e.innerHTML=`<div class="chart-empty">正在加载 ${d(t.symbol)} 15 年列式日线并在 Web Worker 中执行回测、25 点参数高原与滚动样本外实考...</div>`);let s=[],i=[],c="5Y 历史";const b=x?Promise.resolve(x):st().catch(()=>null),C=m?Promise.resolve(m):et().catch(()=>null),P=await G(t.symbol);if(a!==v)return;if(P?.c?.length)s=U(P),i=Array.isArray(P.divs)?P.divs:[],c=`15Y 列式湖 (${s[0]?.[0]?.slice(0,4)||""}~${s[s.length-1]?.[0]?.slice(0,4)||""})`;else{const F=await _(t.symbol);if(a!==v)return;s=F?.bars||[],c="5Y 日线快照"}const L=n.getCatalog?.()?.get(t.symbol),z=!!(L&&(L.market==="US"||["美股","美债","商品"].includes(L.region))&&!/^\d{6}$/.test(t.symbol));let A=null;if(z){const F=await G("USDCNY");if(F?.c?.length?A=U(F):A=(await _("USDCNY"))?.bars||null,a!==v)return}const[B,D]=await Promise.all([b,C]);if(a!==v)return;B&&(x=B),D&&(m=D),q=s,w={sourceTag:c,barCount:s.length,divCount:i.length};const g=await p({bars:s,divs:i,fxBars:A,currency:z?"USD":"CNY",config:t});a===v&&(y=g,T(g))}return l.addEventListener("click",a=>{const e=a.target.closest("[data-v15-tpl]");if(e){const s=e.dataset.v15Tpl;J[s]&&(t=W({...J[s].config,templateId:s}),H(),k(),u());return}if(a.target.closest("#btn-v15-run")){u();return}if(a.target.closest("#btn-v15-export-sentinel")){$();const s=ut(t,n.getLatest?.()),i=JSON.stringify(s,null,2),c=r("v15-sentinel-export-box");c&&(c.textContent=i,c.classList.remove("hidden")),navigator.clipboard?.writeText&&navigator.clipboard.writeText(i).catch(()=>{});const b=r("v15-toast");b&&(b.textContent=`已生成 ${t.symbol} 的云端哨兵规则 JSON（已复制到剪贴板，可直接粘贴至 config/sentinel_rules.json）。`,b.classList.remove("hidden"));return}if(a.target.closest("#btn-v15-export-csv")){const s=y?.backtest?.series;if(!s?.dates?.length)return;lt(`strategy-lab-${t.symbol}-${ct()}.csv`,["日期","规则策略净值","机械定投净值","累计投入本金","策略回撤(%)","定投回撤(%)"],s.dates.map((i,c)=>[i,s.strategy[c],s.naiveDca[c],s.invested[c],s.stratDd[c],s.dcaDd[c]]))}}),l.addEventListener("change",a=>{(a.target.id==="v15-sym-select"||a.target.id==="v15-mode"||a.target.id==="v15-horizon")&&u()}),{activate(){k(),o||(o=!0,u())},reload(){t=W(j(V,null)),k(),o&&u()},reset(){v+=1,o=!1,y=null,q=null,x=null,m=null},redrawTheme(){y&&T(y)}}}{const n=document.querySelector("#panel-research[data-deferred]");n&&(n.innerHTML=`<div class="panel-card anchor-sec" id="sec-v15-strategy-lab">
<div class="card-head wrap-head">
<div>
<h3>策略回测与过拟合检验 <span class="badge badge-ok" id="v15-source-badge">15年历史数据</span> <span class="badge badge-neutral" id="v15-plateau-verdict">待运行</span></h3>
<p class="card-sub">对比规则策略、定期定投和买入持有，检查参数敏感性和样本外表现。</p>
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
<span>检验标的 (52只15年数据湖)</span>
<select class="ctrl-select" id="v15-sym-select"></select>
</label>
<label class="ind-param-field">
<span>执行模式</span>
<select class="ctrl-select" id="v15-mode">
<option value="smart_dca">智能现金流定投 (低位从安全垫加速投入)</option>
<option value="regime_switch">趋势/条件轮动 (满足持有·破位转安全垫)</option>
</select>
</label>
<label class="ind-param-field">
<span>条件组合逻辑</span>
<select class="ctrl-select" id="v15-combinator">
<option value="AND">同时满足 (AND · 更严格)</option>
<option value="OR">任一满足 (OR · 更宽松)</option>
</select>
</label>
<label class="ind-param-field">
<span>回测跨越年限</span>
<select class="ctrl-select" id="v15-horizon">
<option value="5">近 5 年</option>
<option value="10">近 10 年</option>
<option value="15" selected>近 15 年 (全周期)</option>
</select>
</label>
<label class="ind-param-field">
<span>初始资金 (元)</span>
<input class="num-input" id="v15-init-cap" type="number" min="0" step="10000" value="100000" />
</label>
<label class="ind-param-field">
<span>每月新增现金流 (元)</span>
<input class="num-input" id="v15-monthly" type="number" min="0" step="500" value="5000" />
</label>
<label class="ind-param-field">
<span>单边摩擦成本 (bp)</span>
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
<div class="toolbar v15-run-bar">
<label class="v10-check-label">
<input type="checkbox" id="v15-reinvest" checked />
<span>叠加 15 年官方除权分红再投资（美股自动附带 USD/CNY 汇率三维归因）</span>
</label>
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-v15-export-csv" type="button">导出净值 CSV</button>
<button class="ctrl-btn btn-xs" id="btn-v15-export-sentinel" type="button">一键导出云端哨兵规则 JSON</button>
<button class="btn-primary" id="btn-v15-run" type="button">运行 15 年回测 + 防过拟合验真</button>
</div>
</div>
<div id="v15-toast" class="v9-alert-banner v9-alert-ok hidden"></div>
<pre id="v15-sentinel-export-box" class="v15-json-pre hidden"></pre>
<div class="v9-kpi-grid" style="margin-top:10px">
<div class="v9-kpi-box">
<span class="muted">策略 TWR 年化 (vs 无脑定投)</span>
<strong id="v15-kpi-cagr">—</strong>
<span class="muted">剔除现金流扭曲的真实时间加权年化</span>
</div>
<div class="v9-kpi-box">
<span class="muted">最大回撤 (相对机械定投改善)</span>
<strong id="v15-kpi-dd">—</strong>
<span class="muted">正值代表比无脑定投回撤更浅</span>
</div>
<div class="v9-kpi-box">
<span class="muted">2D 参数高原稳健评分</span>
<strong id="v15-kpi-plateau">—</strong>
<span class="muted">25 组相邻参数中抗过拟合达标占比</span>
</div>
<div class="v9-kpi-box">
<span class="muted">Walk-Forward 样本外胜率</span>
<strong id="v15-kpi-wf">—</strong>
<span class="muted">3年训练选参 &rarr; 1年未知年份盲测</span>
</div>
</div>
<div id="v15-regime-host" style="margin-top:10px"></div>
<div id="v15-metrics-host" style="margin-top:10px"></div>
<div class="v15-split">
<div class="v15-visual-box" id="v15-equity-host"></div>
<div class="v15-visual-box" id="v15-plateau-host"></div>
</div>
<div class="v12-sec-title">Walk-Forward 样本外滚动实考明细（前 3 年选参 &rarr; 冻结后盲考下 1 年，防止马后炮过拟合）</div>
<div id="v15-wf-host"></div>
<p class="muted" style="font-size:11.5px;margin:8px 0 0">客观声明：所有策略回测、参数高原热力图与样本外滚动实考均基于历史公开行情进行确定性数学验证（严格 T 日收盘触发、T+1 执行，杜绝未来函数），历史统计规律绝不代表未来收益，不构成任何投资建议。</p>
</div>
<div class="panel-card anchor-sec" id="sec-backtest">
<div class="card-head wrap-head">
<div>
<h3>定投与再平衡回测 <span class="badge badge-warn">历史数学模拟 · 不代表未来</span></h3>
<p class="card-sub">基于 5 年真实日线收盘价验证初始本金、每月定期投入与周期再平衡的净值与回撤表现</p>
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
<h3>多标的叠加对比（5 年日线）</h3>
<p class="card-sub">最多同图叠加 6 只标的（首日 = 100），缩放时自动重算收益与回撤</p>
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
<h3>2×2 多市场联动工作区</h3>
<p class="card-sub">悬停任一子图自动对齐 4 个市场同日走势与关键宏观事件日</p>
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
<h3>跨资产相关性矩阵热力图（日收益率 Pearson r）</h3>
<p class="card-sub">严格按两两资产重合交易日收益率计算（不填充休市日 0 收益）；暖色正相关，冷色负相关，用于分散度检查</p>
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
<h3>风险平价与资金权重</h3>
<p class="card-sub">按历史协方差矩阵拆解每项资产的真实波动贡献，识别“名义低股比、高波动占比”</p>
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
<h3>债券久期凸性与票息回本模拟器 <span class="badge badge-warn">数学推演</span></h3>
<p class="card-sub">基于当前中债曲线模拟利率剧变下各久期涨跌及靠票息回本所需月数</p>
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
<h3>历史危机重演与蒙特卡洛路径 <span class="badge badge-warn">历史重抽样</span></h3>
<p class="card-sub">左表复盘近 5 年五大高波动窗口，右图展示 600 次分块重抽样 P10–P90 净值区间</p>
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
<h3>全球宏观经济日历（FOMC / CPI / 非农 / LPR）</h3>
<p class="card-sub">仅展示官方已公布排期与常规日程（绝不编造预测值或实际值）；具体时间以各央行与统计局公告为准</p>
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
