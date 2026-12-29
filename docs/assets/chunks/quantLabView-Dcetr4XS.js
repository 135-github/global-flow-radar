import{g as T,e as u,f as L,a as M,v as D,G as O,i as j}from"./opening-CHlc5W32.js";import{b as K,c as q}from"../main-BtFHJTCE.js";import{c as Q}from"../workers/quant.worker.js";import{r as X}from"./quantWorkerClient-DLPNVjFZ.js";import{c as p}from"./wealthContext-CxSMJruK.js";import"./wealthOs-BLBSime9.js";const R={bond70:[{id:"510300",weight:15},{id:"SPY",weight:15},{id:"511010",weight:50},{id:"511090",weight:20}],balanced50:[{id:"511010",weight:50},{id:"510300",weight:20},{id:"SPY",weight:20},{id:"GLD",weight:10}],allweather:[{id:"510300",weight:15},{id:"SPY",weight:15},{id:"511010",weight:30},{id:"511090",weight:25},{id:"GLD",weight:15}],equal4:[{id:"510300",weight:25},{id:"SPY",weight:25},{id:"511010",weight:25},{id:"GLD",weight:25}]};function Y(n){if(!n||n.error||!n.items?.length)return`<div class="chart-empty">${u(n?.error||"暂无风险归因数据")}</div>`;const a=n.items,t=560,o=44,m={top:28,right:56,bottom:18,left:122},v=m.top+a.length*o+m.bottom,k=t-m.left-m.right,b=Math.max(50,...a.flatMap(i=>[i.weightPct,i.riskSharePct])),w=p("--s-2","#5D9CEC"),e=p("--s-1","#CFAF70"),s=p("--s-3","#E05A6A"),r=p("--text-sec","#848E9C"),h=p("--text","#EAECEF"),$=p("--grid","rgba(132,142,156,0.14)"),y=i=>m.left+Math.max(0,i)/b*k,F=[0,25,50,75,100].filter(i=>i<=b+1).map(i=>{const x=y(i).toFixed(1);return`<line x1="${x}" y1="${m.top-4}" x2="${x}" y2="${v-m.bottom}" stroke="${$}" />
              <text x="${x}" y="${v-4}" text-anchor="middle" fill="${r}" font-size="9.5">${i}%</text>`}).join(""),S=a.map((i,x)=>{const f=m.top+x*o,C=Math.max(2,y(i.weightPct)-m.left),P=Math.max(2,y(i.riskSharePct)-m.left),c=i.riskSharePct>=45?s:e;return`
        <text x="${m.left-8}" y="${(f+17).toFixed(1)}" text-anchor="end" fill="${h}" font-size="11" font-weight="600">${u(T(i.id))}</text>
        <text x="${m.left-8}" y="${(f+30).toFixed(1)}" text-anchor="end" fill="${r}" font-size="9.5">${u(i.id)} · σ ${i.annVolPct.toFixed(1)}%</text>
        <rect x="${m.left}" y="${(f+6).toFixed(1)}" width="${C.toFixed(1)}" height="11" rx="2" fill="${w}" opacity="0.85" />
        <text x="${(m.left+C+5).toFixed(1)}" y="${(f+15).toFixed(1)}" fill="${w}" font-size="10">${i.weightPct.toFixed(1)}%</text>
        <rect x="${m.left}" y="${(f+20).toFixed(1)}" width="${P.toFixed(1)}" height="11" rx="2" fill="${c}" opacity="0.9" />
        <text x="${(m.left+P+5).toFixed(1)}" y="${(f+29).toFixed(1)}" fill="${c}" font-size="10" font-weight="600">${i.riskSharePct.toFixed(1)}%</text>`}).join("");return`
    <svg class="risk-svg" viewBox="0 0 ${t} ${v}" role="img" aria-label="组合名义权重与真实风险贡献对比">
      <g transform="translate(${m.left}, 14)">
        <rect width="10" height="8" y="-7" rx="1" fill="${w}" />
        <text x="14" y="0" fill="${r}" font-size="10">名义资金权重 (%)</text>
        <rect x="115" width="10" height="8" y="-7" rx="1" fill="${e}" />
        <text x="129" y="0" fill="${r}" font-size="10">真实风险贡献占比 (CRC %)</text>
      </g>
      ${F}
      ${S}
    </svg>`}function V(n){if(!n?.buckets?.length)return'<div class="chart-empty">暂无债券久期模拟数据</div>';const a=580,t=250,o={top:28,right:20,bottom:32,left:52},m=a-o.left-o.right,v=t-o.top-o.bottom,k=n.shifts,b=n.buckets.flatMap(l=>l.curvePoints.map(d=>d.pct)),w=q(Math.min(...b),Math.max(...b),5),e=l=>o.left+(l-k[0])/Math.max(1,k[k.length-1]-k[0])*m,s=l=>o.top+v-(l-w.min)/Math.max(1e-6,w.max-w.min)*v,r=p("--grid","rgba(132,142,156,0.14)"),h=p("--text-sec","#848E9C"),$=p("--panel","#10151E"),y=[p("--s-4","#24B38A"),p("--s-2","#5D9CEC"),p("--s-1","#CFAF70"),p("--s-3","#E05A6A")],F=w.ticks.map(l=>{const d=s(l);return`<line x1="${o.left}" y1="${d.toFixed(1)}" x2="${a-o.right}" y2="${d.toFixed(1)}" stroke="${r}" />
              <text x="${o.left-7}" y="${(d+3.5).toFixed(1)}" text-anchor="end" fill="${h}" font-size="10">${l>0?"+":""}${l.toFixed(0)}%</text>`}).join(""),S=[-150,-100,-50,0,50,100,150,200].map(l=>{const d=e(l).toFixed(1);return`<line x1="${d}" y1="${o.top}" x2="${d}" y2="${o.top+v}" stroke="${r}" />
              <text x="${d}" y="${t-9}" text-anchor="middle" fill="${h}" font-size="9.5">${l>0?"+":""}${l}bp</text>`}).join(""),i=s(0).toFixed(1),x=e(0).toFixed(1),f=e(n.shockBp).toFixed(1),C=n.buckets.map((l,d)=>{const B=y[d%y.length],A=l.curvePoints.map(z=>`${e(z.bp).toFixed(1)},${s(z.pct).toFixed(1)}`).join(" "),g=e(n.shockBp).toFixed(1),E=s(l.priceChgPct).toFixed(1);return`<polyline fill="none" stroke="${B}" stroke-width="2" points="${A}" />
              <circle cx="${g}" cy="${E}" r="3.8" fill="${B}" stroke="${$}" stroke-width="1.2" />`}).join("");let P=o.left;const c=n.buckets.map((l,d)=>{const B=y[d%y.length],A=`${l.tenor} (D≈${l.modDuration})`,g=`<line x1="${P}" y1="11" x2="${P+10}" y2="11" stroke="${B}" stroke-width="2.2" />
                 <text x="${P+14}" y="14.5" fill="${h}" font-size="9.8">${u(A)}</text>`;return P+=118,g}).join("");return`
    <svg class="bond-conv-svg" viewBox="0 0 ${a} ${t}" role="img" aria-label="不同久期国债利率变动与净值非线性变化曲线">
      ${c}
      ${F}
      ${S}
      <line x1="${o.left}" y1="${i}" x2="${a-o.right}" y2="${i}" stroke="${h}" stroke-dasharray="4 3" opacity="0.55" />
      <line x1="${x}" y1="${o.top}" x2="${x}" y2="${o.top+v}" stroke="${h}" stroke-dasharray="4 3" opacity="0.4" />
      <line x1="${f}" y1="${o.top}" x2="${f}" y2="${o.top+v}" stroke="${p("--accent","#CFAF70")}" stroke-width="1.4" opacity="0.85" />
      <text x="${f}" y="${o.top+11}" text-anchor="${n.shockBp>100?"end":"start"}" dx="${n.shockBp>100?-4:4}" fill="${p("--accent","#CFAF70")}" font-size="9.8" font-weight="700">当前模拟 ${n.shockBp>0?"+":""}${n.shockBp}bp</text>
      ${C}
    </svg>`}function W(n){return n?.buckets?.length?n.buckets.map(a=>`
      <tr>
        <td><strong>${u(a.name)}</strong><div class="cell-code">修正久期 ${a.modDuration} · 凸性 ${a.convexity}</div></td>
        <td class="num">${M(a.baseYield,3,"%")}</td>
        <td class="num ${D(a.priceChgPct)}"><strong>${L(a.priceChgPct,2,"%")}</strong></td>
        <td class="num muted">${L(a.convexityBonusPct,2,"%")}</td>
        <td class="num ${D(a.totalRetPct)}">${L(a.totalRetPct,2,"%")}</td>
        <td class="num">${a.breakevenMonths>0?`<strong>${M(a.breakevenMonths,1)} 月</strong>`:"无浮亏"}</td>
      </tr>`).join(""):""}function N(n){const a=Array.isArray(n)?n:[];return a.length?a.map(t=>`
      <tr>
        <td><strong>${u(t.name)}</strong><div class="cell-code">${u(t.start)} ~ ${u(t.end)} · ${u(t.note)}</div></td>
        <td class="num">${t.available?`${t.tradingDays} 日`:"样本缺"}</td>
        <td class="num ${D(t.portRetPct)}"><strong>${j(t.portRetPct)?L(t.portRetPct,2,"%"):"—"}</strong></td>
        <td class="num val-down">${j(t.maxDdPct)?L(t.maxDdPct,2,"%"):"—"}</td>
        <td class="num ${D(t.benchRetPct)}">${j(t.benchRetPct)?L(t.benchRetPct,2,"%"):"—"}</td>
      </tr>`).join(""):'<tr><td colspan="5" class="empty-cell">暂无历史危机回放数据</td></tr>'}function G(n){if(!n||n.error||!n.bands?.p50?.length)return{html:`<div class="chart-empty">${u(n?.error||"暂无蒙特卡洛路径数据")}</div>`,xPos:[]};const a=600,t=250,o={top:26,right:18,bottom:28,left:66},m=a-o.left-o.right,v=t-o.top-o.bottom,{p10:k,p25:b,p50:w,p75:e,p90:s}=n.bands,r=w.length,h=[...k,...s,...n.investedLine],$=q(Math.min(...h),Math.max(...h),5),y=w.map((g,E)=>o.left+E/Math.max(1,r-1)*m),F=g=>o.top+v-(g-$.min)/Math.max(1,$.max-$.min)*v,S=p("--grid","rgba(132,142,156,0.14)"),i=p("--text-sec","#848E9C"),x=p("--s-1","#CFAF70"),f=p("--s-2","#5D9CEC"),C=(g,E)=>{const z=g.map((H,I)=>`${y[I].toFixed(1)},${F(H).toFixed(1)}`).join(" "),_=E.map((H,I)=>`${y[I].toFixed(1)},${F(H).toFixed(1)}`).reverse().join(" ");return`${z} ${_}`},P=g=>g.map((E,z)=>`${y[z].toFixed(1)},${F(E).toFixed(1)}`).join(" "),c=g=>g>=1e4?`${(g/1e4).toFixed(1)}万`:`${Math.round(g)}`,l=$.ticks.map(g=>{const E=F(g);return`<line x1="${o.left}" y1="${E.toFixed(1)}" x2="${a-o.right}" y2="${E.toFixed(1)}" stroke="${S}" />
              <text x="${o.left-7}" y="${(E+3.5).toFixed(1)}" text-anchor="end" fill="${i}" font-size="9.8">¥${c(g)}</text>`}).join(""),d=Math.max(1,Math.floor((r-1)/5)),B=[];for(let g=0;g<r;g+=d)B.push(`<text x="${y[g].toFixed(1)}" y="${t-7}" text-anchor="middle" fill="${i}" font-size="9.5">${u(n.monthLabels[g])}</text>`);return(r-1)%d!==0&&B.push(`<text x="${y[r-1].toFixed(1)}" y="${t-7}" text-anchor="end" fill="${i}" font-size="9.5">${u(n.monthLabels[r-1])}</text>`),{html:`
    <svg class="simple-svg" viewBox="0 0 ${a} ${t}" role="img" aria-label="Block-Bootstrap 蒙特卡洛净值分布扇形图">
      <g transform="translate(${o.left}, 13)">
        <rect width="10" height="7" y="-6" fill="${f}" opacity="0.22" />
        <text x="14" y="0" fill="${i}" font-size="9.5">P10–P90 区间</text>
        <rect x="92" width="10" height="7" y="-6" fill="${f}" opacity="0.45" />
        <text x="106" y="0" fill="${i}" font-size="9.5">P25–P75 核心区</text>
        <line x1="194" y1="-2" x2="206" y2="-2" stroke="${x}" stroke-width="2.2" />
        <text x="210" y="0" fill="${i}" font-size="9.5">P50 中位路径</text>
        <line x1="286" y1="-2" x2="298" y2="-2" stroke="${i}" stroke-width="1.4" stroke-dasharray="4 3" />
        <text x="302" y="0" fill="${i}" font-size="9.5">累计本金</text>
      </g>
      ${l}
      <polygon points="${C(s,k)}" fill="${f}" opacity="0.14" />
      <polygon points="${C(e,b)}" fill="${f}" opacity="0.24" />
      <polyline fill="none" stroke="${i}" stroke-width="1.4" stroke-dasharray="4 3" points="${P(n.investedLine)}" />
      <polyline fill="none" stroke="${x}" stroke-width="2.2" points="${P(w)}" />
      <line class="crosshair-v" x1="0" y1="${o.top}" x2="0" y2="${o.top+v}" stroke="${i}" stroke-dasharray="3 3" opacity="0" />
      ${B.join("")}
    </svg>`,xPos:y}}function J({getLatest:n,getBtHoldings:a}={}){const t={holdings:R.bond70.map(e=>({...e})),windowDays:252,shockBp:50,bondHorizon:12,mcYears:3,mcInit:1e5,mcMonthly:2e3,mcSimulations:1200,barsCache:new Map,activated:!1,runSeq:0};function o(e){return X("risk_crisis_mc",e,{timeoutMs:8e3})}async function m(e){await Promise.all(e.map(async s=>{if(t.barsCache.has(s))return;const r=await O(s);r?.bars?.length&&t.barsCache.set(s,r.bars)}))}function v(e){const s={};for(const r of e)t.barsCache.has(r)&&(s[r]=t.barsCache.get(r));return s}async function k(){const e=++t.runSeq,s=Array.from(new Set([...t.holdings.map(c=>c.id),"510300"]));if(await m(s),e!==t.runSeq)return;const r=v(s),h=await o({seriesMap:r,holdings:t.holdings,windowDays:t.windowDays,benchmarkId:"510300",horizonYears:t.mcYears,initialCapital:t.mcInit,monthlyContribution:t.mcMonthly,simulations:t.mcSimulations,blockSize:10});if(e!==t.runSeq)return;const $=h.risk,y=document.getElementById("chart-v8-risk"),F=document.getElementById("v8-risk-kpis"),S=document.getElementById("v8-risk-tbody");y&&(y.innerHTML=Y($)),F&&!$.error&&(F.innerHTML=[["组合年化波动率",`${$.portfolioVolPct.toFixed(2)}%`,`加权平均 ${$.weightedAvgVolPct.toFixed(2)}%`],["分散度比率 (DR)",`${$.diversificationRatio.toFixed(2)}x`,">1.0 代表跨资产有效降波"],["第一风险贡献源",`${T($.topRiskAsset.id)}`,`仅占资金 ${$.topRiskAsset.weightPct}%，贡献风险 ${$.topRiskAsset.riskSharePct}%`],["协方差样本",`${$.sampleDays} 日`,`${$.startDate} ~ ${$.endDate}`]].map(([c,l,d])=>`<div class="macro-mini-cell"><span>${u(c)}</span><strong>${u(l)}</strong><small class="muted">${u(d)}</small></div>`).join("")),S&&(S.innerHTML=$.error?`<tr><td colspan="6" class="empty-cell">${u($.error)}</td></tr>`:$.items.map(c=>`
              <tr>
                <td><strong>${u(T(c.id))}</strong> <span class="cell-code">${u(c.id)}</span></td>
                <td class="num">${c.weightPct.toFixed(1)}%</td>
                <td class="num">${c.annVolPct.toFixed(2)}%</td>
                <td class="num"><strong>${c.riskSharePct.toFixed(1)}%</strong></td>
                <td class="num ${c.deltaRiskVsWeight>5?"val-up":c.deltaRiskVsWeight<-5?"val-down":"muted"}">${L(c.deltaRiskVsWeight,1,"%")}</td>
                <td class="num muted">${c.invVolWeightPct.toFixed(1)}%</td>
              </tr>`).join(""));const i=document.getElementById("v8-crisis-tbody");i&&(i.innerHTML=N(h.episodes));const x=h.mc,f=document.getElementById("chart-v8-mc"),C=document.getElementById("v8-mc-kpis"),P=h.engine==="worker"?`Web Worker 并行 · ${h.simulations} 路径`:`本机线程 · ${h.simulations} 路径`;if(C&&!x.error){const c=x.summary;C.innerHTML=[["累计投入本金",`¥${M(x.totalInvested,0)}`,`${t.mcYears} 年期 (${P})`],["P10 压力情景终值",`¥${M(c.p10End,0)}`,`P10 压力最大回撤 ${c.p10StressMaxDdPct}%`],["P50 中位终值",`¥${M(c.p50End,0)}`,`中位最大回撤 ${c.medianMaxDdPct}%`],["期末高于本金概率",`${c.probBeatPrincipalPct}%`,`P90 乐观终值 ¥${M(c.p90End,0)}`]].map(([l,d,B])=>`<div class="macro-mini-cell"><span>${u(l)}</span><strong>${u(d)}</strong><small class="muted">${u(B)}</small></div>`).join("")}if(f){const{html:c,xPos:l}=G(x);f.innerHTML=c,l.length&&!x.error&&K(f,l,d=>`
          <div class="tt-date">${u(x.monthLabels[d])} (第 ${d} 月)</div>
          <div class="tt-row"><span>P90 乐观路径</span><strong>¥${M(x.bands.p90[d],0)}</strong></div>
          <div class="tt-row"><span>P50 中位路径</span><strong>¥${M(x.bands.p50[d],0)}</strong></div>
          <div class="tt-row"><span>P10 悲观路径</span><strong>¥${M(x.bands.p10[d],0)}</strong></div>
          <div class="tt-row"><span>累计投入本金</span><span>¥${M(x.investedLine[d],0)}</span></div>`)}}function b(){const e=n?.()?.bonds?.cn_curve||null,s=Q({yieldCurve:e,shockBp:t.shockBp,horizonMonths:t.bondHorizon}),r=document.getElementById("chart-v8-bond-conv"),h=document.getElementById("v8-bond-conv-tbody"),$=document.getElementById("v8-bond-shock-val");$&&($.textContent=`${t.shockBp>0?"+":""}${t.shockBp} bp`),r&&(r.innerHTML=V(s)),h&&(h.innerHTML=W(s))}function w(){document.querySelectorAll("[data-risk-preset]").forEach(e=>{e.addEventListener("click",()=>{const s=e.dataset.riskPreset;if(document.querySelectorAll("[data-risk-preset]").forEach(r=>r.classList.toggle("active",r===e)),s==="sync_bt"){const r=a?.();r?.length&&(t.holdings=r.map(h=>({...h})))}else R[s]&&(t.holdings=R[s].map(r=>({...r})));k()})}),document.querySelectorAll("[data-risk-win]").forEach(e=>{e.addEventListener("click",()=>{t.windowDays=Number(e.dataset.riskWin)||252,document.querySelectorAll("[data-risk-win]").forEach(s=>s.classList.toggle("active",s===e)),k()})}),document.getElementById("v8-bond-shock")?.addEventListener("input",e=>{t.shockBp=Number(e.target.value)||0,b()}),document.querySelectorAll("[data-bond-horizon]").forEach(e=>{e.addEventListener("click",()=>{t.bondHorizon=Number(e.dataset.bondHorizon)||12,document.querySelectorAll("[data-bond-horizon]").forEach(s=>s.classList.toggle("active",s===e)),b()})}),document.querySelectorAll("[data-mc-years]").forEach(e=>{e.addEventListener("click",()=>{t.mcYears=Number(e.dataset.mcYears)||3,document.querySelectorAll("[data-mc-years]").forEach(s=>s.classList.toggle("active",s===e)),k()})}),document.getElementById("btn-v8-mc-run")?.addEventListener("click",()=>{t.mcInit=Math.max(0,Number(document.getElementById("v8-mc-init")?.value)||0),t.mcMonthly=Math.max(0,Number(document.getElementById("v8-mc-monthly")?.value)||0),k()})}return w(),{async activate(){t.activated=!0,b(),await k()},reset(){t.runSeq+=1,t.barsCache.clear()},redrawTheme(){t.activated&&(b(),k())}}}export{R as RISK_PRESETS,V as buildBondConvexitySvg,W as buildBondConvexityTableHtml,N as buildCrisisTableHtml,G as buildMcFanSvg,Y as buildRiskParitySvg,J as initQuantLabView};
