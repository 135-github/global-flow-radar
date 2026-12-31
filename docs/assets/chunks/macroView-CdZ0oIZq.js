import"./studio-panel-styles-ByW8jswg.js";import{y as et,i as L,a as d,f as q,e as f,h as nt,G as ot,c as J,k as rt,l as it}from"./opening-BU0Lesbd.js";import{r as lt,a as ct,p as dt,d as pt}from"./responsivePlot-CbZ7qrdj.js";import{a as vt,c as Q,b as ut,e as mt}from"../main-Bz94ZD1g.js";import{c as S}from"./wealthContext-BqHlPk78.js";import"./wealthOs-BLBSime9.js";{const a=document.createElement("style");a.dataset.studio="macroView",a.textContent=`.chapter-wait{margin:0;padding:22px;background:var(--panel);border:1px solid var(--border);border-radius:14px;font-size:14px;color:var(--text-sec)}.chapter-wait:before{content:"";display:inline-block;vertical-align:middle;margin-right:10px;width:12px;height:12px;border:2px solid var(--border);border-top-color:var(--accent);border-radius:50%}.chapter-wait:after{content:"";display:block;height:84px;margin-top:24px;background:linear-gradient(var(--border),var(--border)) 0 0/38% 12px,linear-gradient(var(--panel-alt),var(--panel-alt)) 0 32px/96% 10px,linear-gradient(var(--panel-alt),var(--panel-alt)) 0 58px/68% 10px;background-repeat:no-repeat}@media(prefers-reduced-motion:no-preference){.chapter-wait:before{animation:chapter-turn .9s linear infinite}}@keyframes chapter-turn{to{transform:rotate(360deg)}}[data-retry-view]~* .chapter-wait{display:none}
`,document.head.prepend(a)}function N(a,w){if(!Array.isArray(a)||!a.length||w==="ALL")return a||[];const b=w==="1Y"?1:w==="3Y"?3:5,F=a[a.length-1]?.[0];if(!F)return a;const u=Date.parse(F)-b*365.25*864e5,M=a.filter(y=>Date.parse(y[0])>=u);return M.length>=4?M:a}function bt(a,w){if(!Array.isArray(w)||!w.length)return a.map(()=>null);const b=new Map,F=[];for(const u of w)u&&u[0]&&L(u[4])&&(b.set(u[0],Number(u[4])),F.push(u[0]));return F.sort(),a.map(u=>{if(b.has(u))return b.get(u);const M=Date.parse(u);let y=0,E=F.length-1,P=-1;for(;y<=E;){const C=y+E>>1;F[C]<=u?(P=C,y=C+1):E=C-1}return P<0?null:(M-Date.parse(F[P]))/864e5<=7?b.get(F[P]):null})}function X(a){const w=a?.kpis||[];if(!w.length)return'<div class="chart-empty" style="grid-column:1/-1">宏观流动性核心指标暂缺，等待下一次官方数据采集。</div>';const b=new Map((a.sources||[]).map(u=>[u.id,u])),F={jp_carry:"us_credit_ratio",cn_money_supply:"cn_lpr"};return w.map(u=>{const M=b.get(u.id),y=b.get(F[u.id]),E=M?.status==="missing",P=M?.status==="stale",A=E?"数据暂缺":P?M.note?.includes("保留")?"沿用上次":"数据滞后":["stale","missing"].includes(y?.status)?"附加指标待更新":"";return`
      <article class="kpi-card macro-kpi-card">
        <div class="kpi-top">
          <span class="kpi-title">${f(u.title)}</span>
          <div class="macro-kpi-badges">
            <span class="freq-pill">${f(u.frequency_label||"—")}</span>
            ${E?"":J(u.badge,u.level)}
          </div>
        </div>
        <div class="kpi-val">${E?"—":f(u.value)}</div>
        ${A?J(A,E?"err":"warn",(E||P?M:y)?.note):""}
        ${P&&M.note?`<div class="kpi-detail">${f(M.note)}</div>`:""}
        <div class="kpi-sub">${E?"":f(u.sub||"")}</div>
        <div class="kpi-detail">${f(u.authority||"")} · 截至 ${f(u.as_of||"—")}</div>
      </article>`}).join("")}function K(a){const w=a?.sources||[];return w.length?w.map(b=>{const F=b.status==="ok"?"ok":b.status==="missing"?"err":"warn";return`
        <div class="source-item macro-source-item">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="status-dot ${rt(b.status)}"></span>
              <strong>${f(b.name)}</strong>
              <span class="freq-pill">${f(b.frequency_label||"—")}</span>
            </div>
            <div class="muted">${f(b.authority||"")}${b.note?` · ${f(b.note)}`:""}</div>
            <div class="muted">最新观测日：${f(b.as_of||"—")}</div>
          </div>
          <div class="macro-source-right">
            ${J(it(b.status),F)}
            ${b.url?`<a class="ext-link-btn ext-link-auth" href="${f(b.url)}" target="_blank" rel="noopener noreferrer">官网核验 &#8599;</a>`:""}
          </div>
        </div>`}).join(""):'<div class="chart-empty">暂无宏观数据源核验记录</div>'}function tt(a){const{W:w=600,H:b=260,dates:F=[],leftSeries:u=[],rightSeries:M=[],bars:y=null,leftFmt:E=o=>d(o,2),rightFmt:P=o=>d(o,2),zeroLine:A=!1,refLine:C=null,ariaLabel:j="宏观流动性图表"}=a;if(!F.length||F.length<2)return{html:'<div class="chart-empty">暂无足够历史观测点</div>',xPos:[]};const W=M.some(o=>(o.values||[]).some(L))||y?.axis==="right"&&(y.values||[]).some(L),e=[...y?[{label:y.label,color:y.posColor||"#CFAF70",isBar:!0}]:[],...u.map(o=>({label:o.label,color:o.color,dashed:o.dashed})),...M.map(o=>({label:`${o.label}(右)`,color:o.color,dashed:o.dashed}))],r=dt(e,w,S("--text-sec","#848E9C")),n={top:r.bottom,right:W?58:28,bottom:28,left:58},h=w-n.left-n.right,m=b-n.top-n.bottom,_=S("--grid","rgba(132,142,156,0.14)"),s=S("--text-sec","#848E9C"),c=[];for(const o of u)for(const x of o.values||[])L(x)&&c.push(Number(x));if(y&&y.axis!=="right")for(const o of y.values||[])L(o)&&c.push(Number(o));if(A&&c.length&&c.push(0),C&&C.axis!=="right"&&c.push(C.value),!c.length)return{html:'<div class="chart-empty">当前区间暂无有效观测数据</div>',xPos:[]};const v=Q(Math.min(...c),Math.max(...c),5),p=o=>n.top+m-(o-v.min)/Math.max(1e-6,v.max-v.min)*m;let i=null,t=p;if(W){const o=[];for(const x of M)for(const R of x.values||[])L(R)&&o.push(Number(R));if(y&&y.axis==="right")for(const x of y.values||[])L(x)&&o.push(Number(x));C&&C.axis==="right"&&o.push(C.value),o.length&&(i=Q(Math.min(...o),Math.max(...o),5),t=x=>n.top+m-(x-i.min)/Math.max(1e-6,i.max-i.min)*m)}const $=F.map((o,x)=>n.left+x/(F.length-1)*h),l=v.ticks.map(o=>{const x=p(o);return`<line x1="${n.left}" y1="${x.toFixed(1)}" x2="${w-n.right}" y2="${x.toFixed(1)}" stroke="${_}" />
              <text x="${n.left-7}" y="${(x+3.5).toFixed(1)}" text-anchor="end" fill="${s}" font-size="11">${f(E(o))}</text>`}).join(""),z=i?i.ticks.map(o=>`<text x="${w-n.right+7}" y="${(t(o)+3.5).toFixed(1)}" text-anchor="start" fill="${s}" font-size="11">${f(P(o))}</text>`).join(""):"";let g="";if(A&&v.min<0&&v.max>0){const o=p(0).toFixed(1);g+=`<line x1="${n.left}" y1="${o}" x2="${w-n.right}" y2="${o}" stroke="${s}" stroke-dasharray="4 3" opacity="0.5" />`}if(C){const x=(C.axis==="right"?t:p)(C.value);x>=n.top&&x<=n.top+m&&(g+=`<line x1="${n.left}" y1="${x.toFixed(1)}" x2="${w-n.right}" y2="${x.toFixed(1)}" stroke="${s}" stroke-dasharray="4 3" opacity="0.55" />`,C.label&&(g+=`<text x="${w-n.right-4}" y="${(x-4).toFixed(1)}" text-anchor="end" fill="${s}" font-size="11">${f(C.label)}</text>`))}let T="";if(y&&Array.isArray(y.values)){const o=y.axis==="right"?t:p,x=y.axis==="right"&&i?i:v,R=x.min<0&&x.max>0?0:x.min,G=o(R),Y=Math.max(.6,Math.min(12,h/F.length*.62));T=y.values.map((D,V)=>{if(!L(D))return"";const B=Number(D),H=o(B),Z=Math.min(G,H),at=Math.max(1,Math.abs(H-G)),st=B>=0?y.posColor||"#CFAF70":y.negColor||"#5D9CEC";return`<rect x="${($[V]-Y/2).toFixed(1)}" y="${Z.toFixed(1)}" width="${Y.toFixed(1)}" height="${at.toFixed(1)}" fill="${st}" opacity="${y.opacity??.38}" />`}).join("")}const I=(o,x)=>o.map(R=>{const G=(R.values||[]).map((B,H)=>L(B)?[$[H],x(Number(B))]:null),Y=ut(G,0);if(!Y)return"";let D="";if(R.area){const B=G.filter(Boolean);if(B.length>=2){const H=(n.top+m).toFixed(1);D=`<path d="${`${Y} L ${B[B.length-1][0].toFixed(1)} ${H} L ${B[0][0].toFixed(1)} ${H} Z`}" fill="${R.color}" opacity="0.10" />`}}const V=R.dashed?'stroke-dasharray="5 3"':"";return`${D}<path d="${Y}" fill="none" stroke="${R.color}" stroke-width="${R.width||2}" ${V} />`}).join(""),O=pt(F,h).map(({idx:o,text:x})=>`<text x="${$[o].toFixed(1)}" y="${b-7}" text-anchor="middle" fill="${s}" font-size="11">${f(x)}</text>`).join("");return{html:`
    <svg class="simple-svg" viewBox="0 0 ${w} ${b}" role="img" aria-label="${f(j)}">
      ${r.svg}
      ${l}
      ${z}
      ${g}
      ${T}
      ${I(u,p)}
      ${I(M,t)}
      <line class="crosshair-v" x1="0" y1="${n.top}" x2="0" y2="${n.top+m}" stroke="${s}" stroke-dasharray="3 3" opacity="0" />
      ${O}
    </svg>`,xPos:$}}const k=lt((a,w,b)=>{if(!a)return;const{html:F,xPos:u}=tt({...w,W:Math.max(270,a.clientWidth||w.W||600)});a.innerHTML=F,u.length&&typeof b=="function"&&ct(a,u,b)});function ht(){const a={macro:null,loaded:!1,loading:!1,liqRange:"3Y",liqOverlay:"SPY",realRange:"3Y",stressMode:"sofr",cnMode:"money",symbolCache:{}};async function w(e){if(a.symbolCache[e])return a.symbolCache[e];const r=await ot(e);return r?.bars?.length&&(a.symbolCache[e]=r.bars),a.symbolCache[e]||null}function b(){const e=document.getElementById("chart-macro-us-liq"),r=document.getElementById("foot-macro-us-liq"),n=document.getElementById("macro-us-liq-strip"),h=a.macro?.series?.us_net_liquidity;if(!e)return;if(!h?.rows?.length){e.innerHTML='<div class="chart-empty">美联储净流动性序列暂缺</div>';return}const m=N(h.rows,a.liqRange),_=m.map(g=>g[0]),s=m.map(g=>g[1]),c=m.map(g=>g[2]),v=m.map(g=>g[3]),p=m.map(g=>g[4]),i=h.latest||{};if(n){const g=[["美联储 SOMA 持仓",L(i.soma_t)?`$${d(i.soma_t,3)}T`:"—"],["财政部 TGA 账户",L(i.tga_b)?`$${d(i.tga_b,1)}B`:"—"],["隔夜逆回购 RRP",L(i.rrp_b)?`$${d(i.rrp_b,1)}B`:"—"],["4周净变化",L(i.delta_4w_b)?`${q(i.delta_4w_b,1)}B`:"—"],["13周净变化",L(i.delta_13w_b)?`${q(i.delta_13w_b,1)}B`:"—"],["3年历史分位",L(i.percentile_3y)?`${d(i.percentile_3y,1)}%`:"—"]];n.innerHTML=g.map(([T,I])=>`<div class="macro-mini-cell"><span>${f(T)}</span><strong>${f(I)}</strong></div>`).join("")}const t=S("--s-1","#CFAF70"),$=S("--s-2","#5D9CEC"),l=S("--s-3","#E05A6A"),z=S("--s-4","#24B38A");if(a.liqOverlay==="COMPONENTS")k(e,{W:880,H:270,dates:_,leftSeries:[{label:"美元净流动性 ($T)",values:p,color:t,area:!0,width:2.2},{label:"SOMA 证券持仓 ($T)",values:s,color:$,dashed:!0,width:1.6}],rightSeries:[{label:"TGA 账户 ($B)",values:c,color:l,width:1.7},{label:"ON RRP ($B)",values:v,color:z,width:1.7}],leftFmt:g=>`$${g.toFixed(2)}T`,rightFmt:g=>`$${g.toFixed(0)}B`,ariaLabel:"美联储净流动性与三因子拆解"},g=>`
          <div class="tt-date">${f(_[g])} (周频)</div>
          <div class="tt-row"><span style="color:${t}">净流动性</span><strong>$${d(p[g],3)}T</strong></div>
          <div class="tt-row"><span style="color:${$}">SOMA 持仓</span><span>$${d(s[g],3)}T</span></div>
          <div class="tt-row"><span style="color:${l}">财政部 TGA</span><span>$${d(c[g],1)}B</span></div>
          <div class="tt-row"><span style="color:${z}">隔夜逆回购 RRP</span><span>$${d(v[g],1)}B</span></div>`);else{const g=a.liqOverlay,T=a.symbolCache[g],I=bt(_,T),O=g==="GLD"?"黄金 GLD":"标普 SPY",U=g==="GLD"?l:$;k(e,{W:880,H:270,dates:_,leftSeries:[{label:"美元净流动性 ($T)",values:p,color:t,area:!0,width:2.2}],rightSeries:I.some(L)?[{label:O,values:I,color:U,width:1.9}]:[],leftFmt:o=>`$${o.toFixed(2)}T`,rightFmt:o=>`$${o.toFixed(0)}`,ariaLabel:`美元净流动性对比 ${O}`},o=>`
          <div class="tt-date">${f(_[o])} (周频)</div>
          <div class="tt-row"><span style="color:${t}">美元净流动性</span><strong>$${d(p[o],3)}T</strong></div>
          ${L(I[o])?`<div class="tt-row"><span style="color:${U}">${f(O)} 收盘</span><strong>$${d(I[o],2)}</strong></div>`:""}
          <div class="tt-row"><span>SOMA / TGA / RRP</span><span>$${d(s[o],2)}T / $${d(c[o],0)}B / $${d(v[o],1)}B</span></div>`),T||w(g).then(o=>{o&&a.liqOverlay===g&&a.loaded&&b()})}r&&(r.textContent=`${h.formula} · 截至 ${h.as_of}（TGA 截至 ${i.tga_as_of||"—"}，RRP 截至 ${i.rrp_as_of||"—"}）`)}function F(){const e=document.getElementById("chart-macro-real-yield"),r=document.getElementById("foot-macro-real-yield"),n=a.macro?.series?.us_real_yields;if(!e)return;if(!n?.rows?.length){e.innerHTML='<div class="chart-empty">美国 TIPS 实际利率数据暂缺</div>';return}const h=N(n.rows,a.realRange),m=h.map(t=>t[0]),_=h.map(t=>t[1]),s=h.map(t=>t[2]),c=h.map(t=>t[3]),v=S("--s-3","#E05A6A"),p=S("--s-1","#CFAF70"),i=S("--s-2","#5D9CEC");if(k(e,{W:580,H:250,dates:m,leftSeries:[{label:"10Y 实际利率 (TIPS)",values:_,color:v,width:2.1},{label:"10Y 通胀预期 (Breakeven)",values:c,color:p,width:1.9},{label:"10Y 名义美债",values:s,color:i,dashed:!0,width:1.4}],leftFmt:t=>`${t.toFixed(2)}%`,zeroLine:!0,ariaLabel:"美国 10Y 实际利率与通胀预期走势"},t=>`
        <div class="tt-date">${f(m[t])} (日频)</div>
        <div class="tt-row"><span style="color:${v}">10Y 实际利率</span><strong>${d(_[t],2,"%")}</strong></div>
        <div class="tt-row"><span style="color:${p}">10Y 通胀预期</span><strong>${d(c[t],2,"%")}</strong></div>
        <div class="tt-row"><span style="color:${i}">10Y 名义收益率</span><span>${d(s[t],2,"%")}</span></div>`),r){const t=n.latest||{};r.textContent=`${n.formula} · 截至 ${n.as_of} · 实际利率 3 年分位 ${d(t.real_10y_pct_3y,1,"%")}`}}function u(){const e=document.getElementById("chart-macro-stress"),r=document.getElementById("foot-macro-stress");if(!e)return;const n=S("--s-1","#CFAF70"),h=S("--s-2","#5D9CEC"),m=S("--s-3","#E05A6A"),_=S("--s-4","#24B38A");if(a.stressMode==="sofr"){const s=a.macro?.series?.us_funding;if(!s?.rows?.length){e.innerHTML='<div class="chart-empty">SOFR / EFFR 资金利差暂缺</div>';return}const c=N(s.rows,"3Y"),v=c.map(l=>l[0]),p=c.map(l=>l[1]),i=c.map(l=>l[2]),t=c.map(l=>l[3]),$=c.map(l=>l[4]);k(e,{W:580,H:250,dates:v,bars:{label:"SOFR−EFFR (bp)",values:t,posColor:m,negColor:_,axis:"left",opacity:.55},leftSeries:[{label:"SOFR−EFFR 利差",values:t,color:n,width:1.5}],rightSeries:[{label:"SOFR 利率(%)",values:p,color:h,dashed:!0,width:1.5}],leftFmt:l=>`${l.toFixed(0)}bp`,rightFmt:l=>`${l.toFixed(2)}%`,zeroLine:!0,ariaLabel:"SOFR 减 EFFR 美元隔夜资金利差"},l=>`
          <div class="tt-date">${f(v[l])} (日频)</div>
          <div class="tt-row"><span style="color:${n}">SOFR − EFFR</span><strong>${q(t[l],1," bp")}</strong></div>
          <div class="tt-row"><span style="color:${h}">SOFR / EFFR</span><span>${d(p[l],2,"%")} / ${d(i[l],2,"%")}</span></div>
          ${L($[l])?`<div class="tt-row"><span>SOFR 日成交额</span><span>$${d($[l],0)}B</span></div>`:""}`),r&&(r.textContent=`${s.formula} · 截至 ${s.as_of} · 近 20 日峰值 ${q(s.latest?.max_spread_20d_bp,1," bp")}`)}else if(a.stressMode==="credit"){const s=a.macro?.series?.us_credit_ratio;if(!s?.rows?.length){e.innerHTML='<div class="chart-empty">高收益信用偏好比暂缺</div>';return}const c=N(s.rows,"3Y"),v=c.map($=>$[0]),p=c.map($=>$[1]),i=c.map($=>$[2]),t=c.map($=>$[3]);k(e,{W:580,H:250,dates:v,leftSeries:[{label:"HYG / IEF 信用偏好比",values:t,color:_,area:!0,width:2}],leftFmt:$=>$.toFixed(3),ariaLabel:"美国高收益信用偏好比 HYG 除以 IEF"},$=>`
          <div class="tt-date">${f(v[$])} (日频)</div>
          <div class="tt-row"><span style="color:${_}">HYG / IEF 比值</span><strong>${d(t[$],4)}</strong></div>
          <div class="tt-row"><span>HYG / IEF 收盘</span><span>$${d(p[$],2)} / $${d(i[$],2)}</span></div>`),r&&(r.textContent=`${s.formula} · 截至 ${s.as_of} · 3 年分位 ${d(s.latest?.percentile_3y,1,"%")}`)}else{const s=a.macro?.series?.jp_carry;if(!s?.rows?.length){e.innerHTML='<div class="chart-empty">USD/JPY 日元套息数据暂缺</div>';return}const c=N(s.rows,"3Y"),v=c.map(t=>t[0]),p=c.map(t=>t[1]),i=c.map(t=>t[2]);k(e,{W:580,H:250,dates:v,leftSeries:[{label:"USD/JPY 汇率",values:p,color:h,width:2}],rightSeries:[{label:"20日年化波动(%)",values:i,color:m,dashed:!0,width:1.5}],leftFmt:t=>t.toFixed(1),rightFmt:t=>`${t.toFixed(1)}%`,ariaLabel:"USD/JPY 汇率与 20 日年化波动率"},t=>`
          <div class="tt-date">${f(v[t])} (日频)</div>
          <div class="tt-row"><span style="color:${h}">USD/JPY</span><strong>${d(p[t],2)}</strong></div>
          <div class="tt-row"><span style="color:${m}">20日年化波动</span><strong>${d(i[t],2,"%")}</strong></div>`),r&&(r.textContent=`${s.formula} · 截至 ${s.as_of} · 3 年汇率分位 ${d(s.latest?.percentile_3y,1,"%")}`)}}function M(){const e=document.getElementById("chart-macro-cn-money"),r=document.getElementById("foot-macro-cn-money");if(!e)return;const n=S("--s-1","#CFAF70"),h=S("--s-2","#5D9CEC"),m=S("--s-3","#E05A6A"),_=S("--s-4","#24B38A");if(a.cnMode==="money"){const s=a.macro?.series?.cn_money_supply;if(!s?.rows?.length){e.innerHTML='<div class="chart-empty">中国 M1/M2 数据暂缺</div>';return}const c=s.rows.map(t=>t[0]),v=s.rows.map(t=>t[1]),p=s.rows.map(t=>t[2]),i=s.rows.map(t=>t[3]);k(e,{W:580,H:250,dates:c,bars:{label:"M1−M2 剪刀差",values:i,posColor:m,negColor:h,axis:"left",opacity:.34},leftSeries:[{label:"M2 同比(%)",values:v,color:n,width:2},{label:"M1 同比(%)",values:p,color:m,width:2}],leftFmt:t=>`${t.toFixed(1)}%`,zeroLine:!0,ariaLabel:"中国 M1 与 M2 同比增速及剪刀差"},t=>`
          <div class="tt-date">${f(c[t].slice(0,7))} (月频)</div>
          <div class="tt-row"><span style="color:${m}">M1 同比</span><strong>${d(p[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${n}">M2 同比</span><strong>${d(v[t],2,"%")}</strong></div>
          <div class="tt-row"><span>M1 − M2 剪刀差</span><strong>${q(i[t],2," pp")}</strong></div>`),r&&(r.textContent=`${s.formula} · 截至 ${s.latest?.month_label||s.as_of} · M2 存量 ${d(s.latest?.m2_trillion_cny,1)} 万亿元`)}else if(a.cnMode==="lpr"){const s=a.macro?.series?.cn_lpr;if(!s?.rows?.length){e.innerHTML='<div class="chart-empty">中国 LPR 利率数据暂缺</div>';return}const c=s.rows.map(i=>i[0]),v=s.rows.map(i=>i[1]),p=s.rows.map(i=>i[2]);k(e,{W:580,H:250,dates:c,leftSeries:[{label:"5年期以上 LPR",values:p,color:m,width:2.2},{label:"1年期 LPR",values:v,color:h,width:2.2}],leftFmt:i=>`${i.toFixed(2)}%`,ariaLabel:"中国 1 年期与 5 年期以上 LPR 走势"},i=>`
          <div class="tt-date">${f(c[i])} (月频)</div>
          <div class="tt-row"><span style="color:${h}">1年期 LPR</span><strong>${d(v[i],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${m}">5年期以上 LPR</span><strong>${d(p[i],2,"%")}</strong></div>`),r&&(r.textContent=`${s.formula} · 截至 ${s.as_of} · 近 1 年变动 1Y ${q(s.latest?.lpr_1y_chg_1y_bp,0,"bp")} / 5Y ${q(s.latest?.lpr_5y_chg_1y_bp,0,"bp")}`)}else if(a.cnMode==="inf"){const s=a.macro?.series?.cn_inflation_pmi;if(!s?.rows?.length){e.innerHTML='<div class="chart-empty">中国 CPI/PPI/PMI 数据暂缺</div>';return}const c=s.rows.map(t=>t[0]),v=s.rows.map(t=>t[1]),p=s.rows.map(t=>t[2]),i=s.rows.map(t=>t[3]);k(e,{W:580,H:250,dates:c,leftSeries:[{label:"CPI 同比(%)",values:v,color:n,width:2},{label:"PPI 同比(%)",values:p,color:m,width:1.9}],rightSeries:[{label:"制造业 PMI",values:i,color:h,dashed:!0,width:1.7}],leftFmt:t=>`${t.toFixed(1)}%`,rightFmt:t=>t.toFixed(1),zeroLine:!0,refLine:{value:50,label:"PMI 50 荣枯线",axis:"right"},ariaLabel:"中国 CPI、PPI 同比与制造业 PMI"},t=>`
          <div class="tt-date">${f(c[t].slice(0,7))} (月频)</div>
          <div class="tt-row"><span style="color:${n}">CPI 同比</span><strong>${q(v[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${m}">PPI 同比</span><strong>${q(p[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${h}">制造业 PMI</span><strong>${d(i[t],1)}</strong></div>`),r&&(r.textContent=`${s.formula} · 截至 ${s.latest?.month_label||s.as_of}`)}else{const s=a.macro?.series?.cn_margin,c=a.macro?.series?.cn_shibor;if(!s?.rows?.length){e.innerHTML='<div class="chart-empty">A 股两融余额与 SHIBOR 数据暂缺</div>';return}const v=s.rows.map(l=>l[0]),p=s.rows.map(l=>L(l[1])?Number(l[1])/1e4:null),i=s.rows.map(l=>l[2]),t=new Map((c?.rows||[]).map(l=>[l[0],l[1]])),$=v.map(l=>t.get(l)??null);k(e,{W:580,H:250,dates:v,leftSeries:[{label:"沪深融资余额(万亿)",values:p,color:n,area:!0,width:2}],rightSeries:$.some(L)?[{label:"SHIBOR 隔夜(%)",values:$,color:_,dashed:!0,width:1.5}]:[],leftFmt:l=>`${l.toFixed(2)}万亿`,rightFmt:l=>`${l.toFixed(2)}%`,ariaLabel:"A 股沪深两融余额与 SHIBOR 隔夜利率"},l=>`
          <div class="tt-date">${f(v[l])} (日频)</div>
          <div class="tt-row"><span style="color:${n}">融资余额</span><strong>${d(p[l],3)} 万亿元</strong></div>
          <div class="tt-row"><span>占流通市值比</span><span>${d(i[l],2,"%")}</span></div>
          ${L($[l])?`<div class="tt-row"><span style="color:${_}">SHIBOR O/N</span><span>${d($[l],3,"%")}</span></div>`:""}`),r&&(r.textContent=`${s.formula} · 两融截至 ${s.as_of}（近 20 日 ${q(s.latest?.chg_20d_yi,1," 亿")}）· SHIBOR 截至 ${c?.as_of||"—"}`)}}function y(){const e=document.getElementById("chart-macro-cn-reserves"),r=document.getElementById("foot-macro-cn-reserves"),n=a.macro?.series?.cn_reserves;if(!e)return;if(!n?.rows?.length){e.innerHTML='<div class="chart-empty">中国官方黄金与外汇储备数据暂缺</div>';return}const h=n.rows.map(t=>t[0]),m=n.rows.map(t=>t[1]),_=n.rows.map(t=>t[2]),s=n.rows.map(t=>t[3]),c=n.rows.map(t=>t[4]),v=n.rows.map(t=>t[6]),p=S("--s-1","#CFAF70"),i=S("--s-2","#5D9CEC");if(k(e,{W:580,H:250,dates:h,bars:{label:"黄金储备估值(亿美元)",values:m,posColor:p,negColor:p,axis:"left",opacity:.42},leftSeries:[{label:"黄金储备估值",values:m,color:p,width:1.6}],rightSeries:[{label:"占外储+黄金比重(%)",values:s,color:i,width:2.2}],leftFmt:t=>`$${t.toFixed(0)}亿`,rightFmt:t=>`${t.toFixed(1)}%`,ariaLabel:"中国央行官方黄金储备估值及外储占比"},t=>`
        <div class="tt-date">${f(h[t].slice(0,7))} (月频)</div>
        <div class="tt-row"><span style="color:${p}">官方黄金储备估值</span><strong>$${d(m[t],2)} 亿</strong></div>
        <div class="tt-row"><span style="color:${i}">黄金占总储备比重</span><strong>${d(s[t],2,"%")}</strong></div>
        <div class="tt-row"><span>国家外汇储备</span><span>$${d(_[t],2)} 亿</span></div>
        <div class="tt-row"><span>单月估值变动 / 同比</span><span>${q(v[t],1," 亿")} / ${q(c[t],1,"%")}</span></div>`),r){const t=n.latest||{};r.textContent=`${n.formula} · 截至 ${t.month_label||n.as_of} · 近 1 年占比变动 ${q(t.gold_share_chg_1y_pp,2," pp")}`}}function E(){const e=document.getElementById("macro-kpi-grid"),r=document.getElementById("macro-sources-list"),n=document.getElementById("macro-coverage-badge"),h=document.getElementById("macro-header-sub");if(a.macro){if(e&&(e.innerHTML=X(a.macro)),r&&(r.innerHTML=K(a.macro)),n){const m=a.macro.coverage||{},_=a.macro.status==="ok"?"ok":a.macro.status==="missing"?"err":"warn";n.className=`badge badge-${_}`,n.textContent=`${m.ok||0}/${m.total||0} 项已更新`}h&&(h.textContent=`更新于 ${nt(a.macro.updated_at)}`),b(),F(),u(),M(),y()}}function P(){document.querySelectorAll("[data-macro-liq-range]").forEach(e=>{e.addEventListener("click",()=>{a.liqRange=e.dataset.macroLiqRange,document.querySelectorAll("[data-macro-liq-range]").forEach(r=>r.classList.toggle("active",r===e)),b()})}),document.querySelectorAll("[data-macro-liq-ov]").forEach(e=>{e.addEventListener("click",()=>{a.liqOverlay=e.dataset.macroLiqOv,document.querySelectorAll("[data-macro-liq-ov]").forEach(r=>r.classList.toggle("active",r===e)),b()})}),document.querySelectorAll("[data-macro-real-range]").forEach(e=>{e.addEventListener("click",()=>{a.realRange=e.dataset.macroRealRange,document.querySelectorAll("[data-macro-real-range]").forEach(r=>r.classList.toggle("active",r===e)),F()})}),document.querySelectorAll("[data-macro-stress]").forEach(e=>{e.addEventListener("click",()=>{a.stressMode=e.dataset.macroStress,document.querySelectorAll("[data-macro-stress]").forEach(r=>r.classList.toggle("active",r===e)),u()})}),document.querySelectorAll("[data-macro-cn]").forEach(e=>{e.addEventListener("click",()=>{a.cnMode=e.dataset.macroCn,document.querySelectorAll("[data-macro-cn]").forEach(r=>r.classList.toggle("active",r===e)),M()})}),document.getElementById("btn-export-macro-liq-csv")?.addEventListener("click",()=>{const e=a.macro?.series?.us_net_liquidity;e?.rows?.length&&mt("us-net-liquidity.csv",["日期","美联储SOMA持仓($T)","财政部TGA($B)","隔夜逆回购RRP($B)","美元净流动性($T)"],e.rows.map(r=>[r[0],r[1],r[2],r[3],r[4]]))}),document.getElementById("btn-export-macro-liq-png")?.addEventListener("click",()=>{vt(document.getElementById("chart-macro-us-liq"),"us-net-liquidity.png")})}P();let A=0;async function C(e=!1){if(a.loading)return;if(a.loaded&&!e){E();return}a.loading=!0;const r=++A,n=document.getElementById("macro-kpi-grid");n&&!a.macro&&(n.innerHTML='<div class="chart-empty" style="grid-column:1/-1">正在按需加载全球宏观流动性官方数据...</div>');try{const h=await et();if(r!==A)return;h?(a.macro=h,a.loaded=!0,E()):n&&(n.innerHTML='<div class="chart-empty" style="grid-column:1/-1">宏观流动性快照暂不可用，请点击顶部“刷新”重试。</div>')}finally{r===A&&(a.loading=!1)}}function j(){A+=1,a.loading=!1,a.loaded=!1,a.macro=null,a.symbolCache={}}function W(){a.loaded&&a.macro&&E()}return{activate:C,reset:j,redrawTheme:W,getSnapshot:()=>a.macro}}{const a=document.querySelector("#panel-macro[data-deferred]");a&&(a.innerHTML=`<div class="panel-header anchor-sec" id="macro-intro">
<div>
<h2>主要经济指标</h2>
<p class="panel-sub" id="macro-header-sub">按各项指标的发布日期显示。</p>
</div>
<div class="card-head-right">
<a class="ctrl-btn" href="#/tab/macro?section=decision-center">全球资产决策研究 →</a>
<a class="ctrl-btn" href="#/tab/macro?section=wealth-center">财富迁移研究 →</a>
<span class="badge badge-neutral" id="macro-coverage-badge">等待按需加载</span>
<span class="src-dot" id="dot-macro-panel"></span>
</div>
</div>
<div class="kpi-grid macro-kpi-grid anchor-sec" id="macro-kpi-grid"></div>
<div class="panel-card anchor-sec" id="sec-macro-us-liq">
<div class="card-head wrap-head">
<div>
<h3>美元净流动性</h3>
<p class="card-sub">净流动性 = 美联储持仓 − 财政部存款 − 隔夜逆回购。</p>
</div>
<div class="toolbar">
<div class="range-group" role="group" aria-label="净流动性叠加标的">
<button class="range-btn active" data-macro-liq-ov="SPY" type="button">对比 SPY</button>
<button class="range-btn" data-macro-liq-ov="GLD" type="button">对比 GLD</button>
<button class="range-btn" data-macro-liq-ov="COMPONENTS" type="button">拆解 SOMA/TGA/RRP</button>
</div>
<div class="range-group" role="group" aria-label="净流动性时间窗口">
<button class="range-btn" data-macro-liq-range="1Y" type="button">1Y</button>
<button class="range-btn active" data-macro-liq-range="3Y" type="button">3Y</button>
<button class="range-btn" data-macro-liq-range="ALL" type="button">全部</button>
</div>
<button class="ctrl-btn btn-xs" id="btn-export-macro-liq-csv" type="button">导出 CSV</button>
<button class="ctrl-btn btn-xs" id="btn-export-macro-liq-png" type="button">导出 PNG</button>
</div>
</div>
<div class="macro-mini-strip" id="macro-us-liq-strip"></div>
<div class="chart-stage" id="chart-macro-us-liq"></div>
<div class="chart-foot" id="foot-macro-us-liq"></div>
</div>
<div class="grid-2 anchor-sec" id="sec-macro-rates">
<div class="panel-card">
<div class="card-head wrap-head">
<div>
<h3>美国 10 年期实际利率与通胀预期</h3>
<p class="card-sub">名义利率减去实际利率，得到市场隐含的通胀预期。</p>
</div>
<div class="range-group" role="group" aria-label="实际利率时间窗口">
<button class="range-btn" data-macro-real-range="1Y" type="button">1Y</button>
<button class="range-btn active" data-macro-real-range="3Y" type="button">3Y</button>
<button class="range-btn" data-macro-real-range="ALL" type="button">全部</button>
</div>
</div>
<div class="chart-stage" id="chart-macro-real-yield"></div>
<div class="chart-foot" id="foot-macro-real-yield"></div>
</div>
<div class="panel-card">
<div class="card-head wrap-head">
<div>
<h3>美元融资与日元汇率</h3>
<p class="card-sub">切换指标，比较短期融资成本、信用偏好和汇率波动。</p>
</div>
<div class="range-group" role="group" aria-label="压力指标切换">
<button class="range-btn active" data-macro-stress="sofr" type="button">SOFR−EFFR</button>
<button class="range-btn" data-macro-stress="credit" type="button">HYG/IEF 信用</button>
<button class="range-btn" data-macro-stress="carry" type="button">日元套息</button>
</div>
</div>
<div class="chart-stage" id="chart-macro-stress"></div>
<div class="chart-foot" id="foot-macro-stress"></div>
</div>
</div>
<div class="grid-2 anchor-sec" id="sec-macro-cn">
<div class="panel-card">
<div class="card-head wrap-head">
<div>
<h3>中国货币与信贷</h3>
<p class="card-sub">切换查看货币供应、贷款利率、物价和两融余额。</p>
</div>
<div class="range-group" role="group" aria-label="中国宏观维度切换">
<button class="range-btn active" data-macro-cn="money" type="button">M1−M2</button>
<button class="range-btn" data-macro-cn="lpr" type="button">LPR</button>
<button class="range-btn" data-macro-cn="inf" type="button">CPI/PPI/PMI</button>
<button class="range-btn" data-macro-cn="shibor" type="button">两融/SHIBOR</button>
</div>
</div>
<div class="chart-stage" id="chart-macro-cn-money"></div>
<div class="chart-foot" id="foot-macro-cn-money"></div>
</div>
<div class="panel-card">
<div class="card-head wrap-head">
<div>
<h3>黄金与外汇储备</h3>
<p class="card-sub">黄金占比按黄金和外汇储备的合计金额计算。</p>
</div>
<span class="freq-pill">月频官方披露</span>
</div>
<div class="chart-stage" id="chart-macro-cn-reserves"></div>
<div class="chart-foot" id="foot-macro-cn-reserves"></div>
</div>
</div>
<div class="anchor-sec" id="decision-center" aria-label="全球资产决策研究平台">
<p class="chapter-wait" role="status">正在打开资产决策…</p>
</div>
<div class="anchor-sec" id="hypothesis-center" aria-label="宏观假设长期追踪">
<p class="chapter-wait" role="status">正在打开假设追踪…</p>
</div>
<div class="anchor-sec" id="wealth-center" aria-label="全球宏观与财富迁移研究中心">
<p class="chapter-wait" role="status">正在打开财富迁移研究…</p>
</div>
<div class="panel-card anchor-sec" id="sec-v19-policy-compass">
<div class="card-head wrap-head">
<div>
<h3>政策纪要与行业动向 <span class="badge badge-neutral" id="v19-pc-badge">等待按需加载</span></h3>
<p class="card-sub">政策信号占 40%，资金与宏观数据占 60%。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs active" id="btn-v19-pc-toggle-form" type="button">+ 记录最新权威公报</button>
<button class="ctrl-btn btn-xs" id="btn-v19-pc-export" type="button">导出 JSON</button>
<button class="ctrl-btn btn-xs hidden" id="btn-v19-pc-clear-notes" type="button">清空本地补充</button>
</div>
</div>
<div id="v19-pc-toast" class="v9-alert-banner v9-alert-ok hidden"></div>
<div id="v19-pc-form-wrap" class="v19-pc-form-wrap hidden">
<form id="v19-pc-form" class="v19-pc-form">
<div class="v19-pc-form-grid">
<label class="ind-param-field">
<span>发布日期</span>
<input class="num-input" id="v19-pc-in-date" type="date" required />
</label>
<label class="ind-param-field">
<span>权威发布机构</span>
<input class="search-input" id="v19-pc-in-inst" type="text" placeholder="如：国务院常务会议 / 美联储 FOMC" required />
</label>
<label class="ind-param-field">
<span>区域口径</span>
<select class="ctrl-select" id="v19-pc-in-region">
<option value="CN">中国政策 (CN)</option>
<option value="US">美国政策 (US)</option>
<option value="GLOBAL">全球央行与资源 (GLOBAL)</option>
</select>
</label>
<label class="ind-param-field">
<span>边际定调方向</span>
<select class="ctrl-select" id="v19-pc-in-shift">
<option value="expand">积极扩张</option>
<option value="targeted" selected>定向加码</option>
<option value="neutral">审慎观察</option>
<option value="tighten">边际收紧</option>
</select>
</label>
</div>
<div class="v19-pc-form-grid2">
<label class="ind-param-field">
<span>会议 / 报告名称</span>
<input class="search-input" id="v19-pc-in-meeting" type="text" placeholder="如：2027 年一季度国务院常务会议扩内需部署" required />
</label>
<label class="ind-param-field">
<span>官网核验链接（可选，仅支持 http/https）</span>
<input class="search-input" id="v19-pc-in-url" type="url" placeholder="https://www.gov.cn/..." />
</label>
</div>
<div class="v19-pc-form-grid2">
<label class="ind-param-field">
<span>此前表述对照（用于边际 Diff）</span>
<input class="search-input" id="v19-pc-in-prev" type="text" placeholder="如：稳步推进传统消费复苏" />
</label>
<label class="ind-param-field">
<span>最新边际表述（必填）</span>
<input class="search-input" id="v19-pc-in-curr" type="text" placeholder="如：加力扩围超长期特别国债支持消费与设备更新" required />
</label>
</div>
<div class="v19-pc-form-grid2">
<label class="ind-param-field">
<span>关键词标签（逗号分隔）</span>
<input class="search-input" id="v19-pc-in-signals" type="text" placeholder="如：特别国债, 消费补贴, 降准" />
</label>
<div class="ind-param-field">
<span>映射至 2027 产业主线</span>
<div id="v19-pc-form-tracks" class="v19-pc-ck-grid"></div>
</div>
</div>
<div class="toolbar" style="justify-content:flex-end;margin-top:6px">
<button class="btn-primary" type="submit">保存至本机并实时重算 2027 罗盘</button>
</div>
</form>
</div>
<div class="v9-kpi-grid" id="v19-pc-summary" style="margin-bottom:10px"></div>
<div class="v19-pc-split">
<div class="v19-pc-matrix-box">
<div class="v19-pc-subhead">政策与市场反应 · 选择圆点查看行业详情</div>
<div id="v19-pc-matrix"></div>
</div>
<div class="v19-pc-focus-box" id="v19-pc-focus"></div>
</div>
<div class="v12-sec-title">六个行业方向</div>
<div class="v19-pc-tracks-grid" id="v19-pc-tracks"></div>
<details class="fold-notes" id="policy-notes"><summary>对比前后两次政策表述</summary>
<div class="v19-pc-diff-head">
<div class="toolbar">
<div class="chip-group" role="group" aria-label="政策区域筛选">
<button class="chip active" data-pc-region="ALL" type="button">全部</button>
<button class="chip" data-pc-region="CN" type="button">中国政策</button>
<button class="chip" data-pc-region="US" type="button">美国政策</button>
<button class="chip" data-pc-region="GLOBAL" type="button">全球央行/资源</button>
</div>
<button class="ctrl-btn btn-xs" id="btn-v19-pc-only-track" type="button">筛选当前选中主线</button>
</div>
</div>
<div class="v19-pc-diff-list" id="v19-pc-diff-list"></div>
</details>
<p class="muted" style="font-size:11.5px;margin:8px 0 0">政策纪要来自公开资料和本机补充记录。行业分数用于比较当前数据。</p>
<div class="official-links-bar" id="v19-pc-portals" style="margin-bottom:10px"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v7-resonance">
<div class="card-head wrap-head">
<div>
<h3>资金流向对照</h3>
<p class="card-sub">一起看美元流动性、ETF 申赎、两融、南向资金和期货持仓。</p>
</div>
</div>
<div class="res-grid" id="v7-resonance-grid"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v7-regime">
<div class="card-head wrap-head">
<div>
<h3>经济周期与资产表现</h3>
<p class="card-sub">对比不同经济阶段里，股票、债券和黄金的历史表现。</p>
</div>
<div class="toolbar">
<span class="badge badge-ok" id="v7-regime-current">—</span>
<div class="range-group" role="group" aria-label="宏观四象限市场切换">
<button class="range-btn active" data-regime-mkt="us" type="button">美国 (TIPS × Breakeven)</button>
<button class="range-btn" data-regime-mkt="cn" type="button">中国 (PMI × M1−M2)</button>
</div>
</div>
</div>
<div class="regime-layout">
<div class="chart-stage" id="chart-v7-regime"></div>
<div class="regime-side">
<div class="chip-group" id="v7-regime-quad-tabs"></div>
<div id="v7-regime-table"></div>
<p class="muted" style="font-size:11px;margin:8px 0 0">注：统计严格采用真实月度收盘序列并自动剔除未复权拆分跳变，样本不足 3 个月留白显示 <code>—</code>，仅供历史周期复盘，不构成未来收益预测。</p>
</div>
</div>
</div>
<div class="panel-card anchor-sec" id="sec-v7-cot">
<div class="card-head wrap-head">
<div>
<h3>期货机构持仓</h3>
<p class="card-sub">选择合约，查看机构净持仓在过去 3 至 5 年的位置。</p>
</div>
<div class="toolbar">
<span class="badge badge-neutral" id="v7-cot-badge">等待加载</span>
<div class="range-group" role="group" aria-label="CFTC 持仓时间窗口">
<button class="range-btn" data-cot-range="1Y" type="button">1Y</button>
<button class="range-btn active" data-cot-range="3Y" type="button">3Y</button>
<button class="range-btn" data-cot-range="ALL" type="button">5Y</button>
</div>
<button class="ctrl-btn btn-xs" id="btn-export-cot-csv" type="button">导出 CSV</button>
<button class="ctrl-btn btn-xs" id="btn-export-cot-png" type="button">导出 PNG</button>
</div>
</div>
<div class="cot-grid" id="v7-cot-grid"></div>
<div class="chart-stage" id="chart-v7-cot" style="margin-top:12px"></div>
<div class="chart-foot" id="foot-v7-cot"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v13-qdii">
<div class="card-head wrap-head">
<div>
<h3>跨境与黄金 ETF 折溢价</h3>
<p class="card-sub">看场内价格比净值高出或低了多少。比较前请留意净值日期。</p>
</div>
</div>
<div id="v13-qdii-body"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v13-13f">
<div class="card-head wrap-head">
<div>
<h3>美股机构持仓与伯克希尔现金比例</h3>
<p class="card-sub">按季度对比机构增减持，披露时间晚于持仓日期。</p>
</div>
<div class="card-head-right">
<span class="badge badge-neutral" id="v13-13f-badge">按需加载</span>
<div class="range-group" id="v13-13f-tabs" role="group" aria-label="切换顶级机构"></div>
</div>
</div>
<div class="chart-stage" id="chart-v13-brk-cash" style="min-height:210px;margin-bottom:12px"></div>
<div id="v13-13f-body"></div>
</div>
<div class="panel-card anchor-sec" id="sec-macro-sources">
<div class="card-head wrap-head">
<div>
<h3>来源与更新频率</h3>
<p class="card-sub">超过 14 天的日度数据、18 天的周度数据或 75 天的月度数据会标为延迟。</p>
</div>
</div>
<div class="source-list macro-sources-grid" id="macro-sources-list"></div>
</div>`,a.removeAttribute("data-deferred"))}export{tt as buildMacroChartSvg,X as buildMacroKpisHtml,K as buildMacroSourcesHtml,ht as initMacroView,k as mountChart};
