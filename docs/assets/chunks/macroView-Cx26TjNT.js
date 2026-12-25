import"./studio-panel-styles-CZ0QUySt.js";import{h as d,i as L,c as Z,e as b,t as nt,b as K,I as ot,J as rt,r as lt,d as it,n as ct,f as P,K as dt,g as pt,p as vt,a as ut}from"../main.js";import{c as M}from"./wealthContext-DatyCMX1.js";import"./wealthOs-Th9I156C.js";function W(s,w){if(!Array.isArray(s)||!s.length||w==="ALL")return s||[];const p=w==="1Y"?1:w==="3Y"?3:5,F=s[s.length-1]?.[0];if(!F)return s;const S=Date.parse(F)-p*365.25*864e5,R=s.filter(x=>Date.parse(x[0])>=S);return R.length>=4?R:s}function mt(s,w){if(!Array.isArray(w)||!w.length)return s.map(()=>null);const p=new Map,F=[];for(const S of w)S&&S[0]&&L(S[4])&&(p.set(S[0],Number(S[4])),F.push(S[0]));return F.sort(),s.map(S=>{if(p.has(S))return p.get(S);const R=Date.parse(S);let x=0,k=F.length-1,B=-1;for(;x<=k;){const C=x+k>>1;F[C]<=S?(B=C,x=C+1):k=C-1}return B<0?null:(R-Date.parse(F[B]))/864e5<=7?p.get(F[B]):null})}function X(s){const w=s?.kpis||[];return w.length?w.map(p=>`
      <article class="kpi-card macro-kpi-card">
        <div class="kpi-top">
          <span class="kpi-title">${b(p.title)}</span>
          <div class="macro-kpi-badges">
            <span class="freq-pill">${b(p.frequency_label||"—")}</span>
            ${K(p.badge,p.level)}
          </div>
        </div>
        <div class="kpi-val">${b(p.value)}</div>
        <div class="kpi-sub">${b(p.sub||"")}</div>
        <div class="kpi-detail">${b(p.authority||"")} · 截至 ${b(p.as_of||"—")}</div>
      </article>`).join(""):'<div class="chart-empty" style="grid-column:1/-1">宏观流动性核心指标暂缺，等待下一次官方数据采集。</div>'}function tt(s){const w=s?.sources||[];return w.length?w.map(p=>{const F=p.status==="ok"?"ok":p.status==="missing"?"err":"warn";return`
        <div class="source-item macro-source-item">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="status-dot ${ot(p.status)}"></span>
              <strong>${b(p.name)}</strong>
              <span class="freq-pill">${b(p.frequency_label||"—")}</span>
            </div>
            <div class="muted">${b(p.authority||"")}${p.note?` · ${b(p.note)}`:""}</div>
            <div class="muted">最新观测日：${b(p.as_of||"—")}</div>
          </div>
          <div class="macro-source-right">
            ${K(rt(p.status),F)}
            ${p.url?`<a class="ext-link-btn ext-link-auth" href="${b(p.url)}" target="_blank" rel="noopener noreferrer">官网核验 &#8599;</a>`:""}
          </div>
        </div>`}).join(""):'<div class="chart-empty">暂无宏观数据源核验记录</div>'}function at(s){const{W:w=600,H:p=260,dates:F=[],leftSeries:S=[],rightSeries:R=[],bars:x=null,leftFmt:k=r=>d(r,2),rightFmt:B=r=>d(r,2),zeroLine:T=!1,refLine:C=null,ariaLabel:V="宏观流动性图表"}=s;if(!F.length||F.length<2)return{html:'<div class="chart-empty">暂无足够历史观测点</div>',xPos:[]};const j=R.some(r=>(r.values||[]).some(L))||x?.axis==="right"&&(x.values||[]).some(L),a={top:28,right:j?54:18,bottom:28,left:54},n=w-a.left-a.right,i=p-a.top-a.bottom,g=M("--grid","rgba(132,142,156,0.14)"),m=M("--text-sec","#848E9C"),$=[];for(const r of S)for(const h of r.values||[])L(h)&&$.push(Number(h));if(x&&x.axis!=="right")for(const r of x.values||[])L(r)&&$.push(Number(r));if(T&&$.length&&$.push(0),C&&C.axis!=="right"&&$.push(C.value),!$.length)return{html:'<div class="chart-empty">当前区间暂无有效观测数据</div>',xPos:[]};const e=Z(Math.min(...$),Math.max(...$),5),c=r=>a.top+i-(r-e.min)/Math.max(1e-6,e.max-e.min)*i;let v=null,u=c;if(j){const r=[];for(const h of R)for(const E of h.values||[])L(E)&&r.push(Number(E));if(x&&x.axis==="right")for(const h of x.values||[])L(h)&&r.push(Number(h));C&&C.axis==="right"&&r.push(C.value),r.length&&(v=Z(Math.min(...r),Math.max(...r),5),u=h=>a.top+i-(h-v.min)/Math.max(1e-6,v.max-v.min)*i)}const o=F.map((r,h)=>a.left+h/(F.length-1)*n),t=e.ticks.map(r=>{const h=c(r);return`<line x1="${a.left}" y1="${h.toFixed(1)}" x2="${w-a.right}" y2="${h.toFixed(1)}" stroke="${g}" />
              <text x="${a.left-7}" y="${(h+3.5).toFixed(1)}" text-anchor="end" fill="${m}" font-size="10">${b(k(r))}</text>`}).join(""),y=v?v.ticks.map(r=>`<text x="${w-a.right+7}" y="${(u(r)+3.5).toFixed(1)}" text-anchor="start" fill="${m}" font-size="10">${b(B(r))}</text>`).join(""):"";let l="";if(T&&e.min<0&&e.max>0){const r=c(0).toFixed(1);l+=`<line x1="${a.left}" y1="${r}" x2="${w-a.right}" y2="${r}" stroke="${m}" stroke-dasharray="4 3" opacity="0.5" />`}if(C){const h=(C.axis==="right"?u:c)(C.value);h>=a.top&&h<=a.top+i&&(l+=`<line x1="${a.left}" y1="${h.toFixed(1)}" x2="${w-a.right}" y2="${h.toFixed(1)}" stroke="${m}" stroke-dasharray="4 3" opacity="0.55" />`,C.label&&(l+=`<text x="${w-a.right-4}" y="${(h-4).toFixed(1)}" text-anchor="end" fill="${m}" font-size="9.5">${b(C.label)}</text>`))}let G="";if(x&&Array.isArray(x.values)){const r=x.axis==="right"?u:c,h=x.axis==="right"&&v?v:e,E=h.min<0&&h.max>0?0:h.min,N=r(E),O=Math.max(1.5,Math.min(12,n/F.length*.62));G=x.values.map((z,J)=>{if(!L(z))return"";const I=Number(z),Y=r(I),Q=Math.min(N,Y),st=Math.max(1,Math.abs(Y-N)),et=I>=0?x.posColor||"#CFAF70":x.negColor||"#5D9CEC";return`<rect x="${(o[J]-O/2).toFixed(1)}" y="${Q.toFixed(1)}" width="${O.toFixed(1)}" height="${st.toFixed(1)}" fill="${et}" opacity="${x.opacity??.38}" />`}).join("")}const f=(r,h)=>r.map(E=>{const N=(E.values||[]).map((I,Y)=>L(I)?[o[Y],h(Number(I))]:null),O=lt(N,0);if(!O)return"";let z="";if(E.area){const I=N.filter(Boolean);if(I.length>=2){const Y=(a.top+i).toFixed(1);z=`<path d="${`${O} L ${I[I.length-1][0].toFixed(1)} ${Y} L ${I[0][0].toFixed(1)} ${Y} Z`}" fill="${E.color}" opacity="0.10" />`}}const J=E.dashed?'stroke-dasharray="5 3"':"";return`${z}<path d="${O}" fill="none" stroke="${E.color}" stroke-width="${E.width||2}" ${J} />`}).join(""),H=[...x?[{label:x.label,color:x.posColor||"#CFAF70",isBar:!0}]:[],...S.map(r=>({label:r.label,color:r.color,dashed:r.dashed})),...R.map(r=>({label:`${r.label}(右)`,color:r.color,dashed:r.dashed}))];let A=a.left;const D=H.map(r=>{const h=r.isBar?`<rect x="${A}" y="6" width="9" height="8" rx="1" fill="${r.color}" opacity="0.7" />`:`<line x1="${A}" y1="10" x2="${A+11}" y2="10" stroke="${r.color}" stroke-width="2.2" ${r.dashed?'stroke-dasharray="3 2"':""} />`,E=`<text x="${A+15}" y="13.5" fill="${m}" font-size="10">${b(r.label)}</text>`;return A+=Math.max(72,r.label.length*9+28),h+E}).join(""),U=nt(F,6).map(({idx:r,text:h})=>`<text x="${o[r].toFixed(1)}" y="${p-7}" text-anchor="middle" fill="${m}" font-size="10">${b(h)}</text>`).join("");return{html:`
    <svg class="simple-svg" viewBox="0 0 ${w} ${p}" role="img" aria-label="${b(V)}">
      ${D}
      ${t}
      ${y}
      ${l}
      ${G}
      ${f(S,c)}
      ${f(R,u)}
      <line class="crosshair-v" x1="0" y1="${a.top}" x2="0" y2="${a.top+i}" stroke="${m}" stroke-dasharray="3 3" opacity="0" />
      ${U}
    </svg>`,xPos:o}}function q(s,w,p){if(!s)return;const{html:F,xPos:S}=at(w);s.innerHTML=F,S.length&&typeof p=="function"&&pt(s,S,p)}function gt(){const s={macro:null,loaded:!1,loading:!1,liqRange:"3Y",liqOverlay:"SPY",realRange:"3Y",stressMode:"sofr",cnMode:"money",symbolCache:{}};async function w(a){if(s.symbolCache[a])return s.symbolCache[a];const n=await vt(a);return n?.bars?.length&&(s.symbolCache[a]=n.bars),s.symbolCache[a]||null}function p(){const a=document.getElementById("chart-macro-us-liq"),n=document.getElementById("foot-macro-us-liq"),i=document.getElementById("macro-us-liq-strip"),g=s.macro?.series?.us_net_liquidity;if(!a)return;if(!g?.rows?.length){a.innerHTML='<div class="chart-empty">美联储净流动性序列暂缺</div>';return}const m=W(g.rows,s.liqRange),$=m.map(f=>f[0]),e=m.map(f=>f[1]),c=m.map(f=>f[2]),v=m.map(f=>f[3]),u=m.map(f=>f[4]),o=g.latest||{};if(i){const f=[["美联储 SOMA 持仓",L(o.soma_t)?`$${d(o.soma_t,3)}T`:"—"],["财政部 TGA 账户",L(o.tga_b)?`$${d(o.tga_b,1)}B`:"—"],["隔夜逆回购 RRP",L(o.rrp_b)?`$${d(o.rrp_b,1)}B`:"—"],["4周净变化",L(o.delta_4w_b)?`${P(o.delta_4w_b,1)}B`:"—"],["13周净变化",L(o.delta_13w_b)?`${P(o.delta_13w_b,1)}B`:"—"],["3年历史分位",L(o.percentile_3y)?`${d(o.percentile_3y,1)}%`:"—"]];i.innerHTML=f.map(([H,A])=>`<div class="macro-mini-cell"><span>${b(H)}</span><strong>${b(A)}</strong></div>`).join("")}const t=M("--s-1","#CFAF70"),y=M("--s-2","#5D9CEC"),l=M("--s-3","#E05A6A"),G=M("--s-4","#24B38A");if(s.liqOverlay==="COMPONENTS")q(a,{W:880,H:270,dates:$,leftSeries:[{label:"美元净流动性 ($T)",values:u,color:t,area:!0,width:2.2},{label:"SOMA 证券持仓 ($T)",values:e,color:y,dashed:!0,width:1.6}],rightSeries:[{label:"TGA 账户 ($B)",values:c,color:l,width:1.7},{label:"ON RRP ($B)",values:v,color:G,width:1.7}],leftFmt:f=>`$${f.toFixed(2)}T`,rightFmt:f=>`$${f.toFixed(0)}B`,ariaLabel:"美联储净流动性与三因子拆解"},f=>`
          <div class="tt-date">${b($[f])} (周频)</div>
          <div class="tt-row"><span style="color:${t}">净流动性</span><strong>$${d(u[f],3)}T</strong></div>
          <div class="tt-row"><span style="color:${y}">SOMA 持仓</span><span>$${d(e[f],3)}T</span></div>
          <div class="tt-row"><span style="color:${l}">财政部 TGA</span><span>$${d(c[f],1)}B</span></div>
          <div class="tt-row"><span style="color:${G}">隔夜逆回购 RRP</span><span>$${d(v[f],1)}B</span></div>`);else{const f=s.liqOverlay,H=s.symbolCache[f],A=mt($,H),D=f==="GLD"?"黄金 GLD":"标普 SPY",U=f==="GLD"?l:y;q(a,{W:880,H:270,dates:$,leftSeries:[{label:"美元净流动性 ($T)",values:u,color:t,area:!0,width:2.2}],rightSeries:A.some(L)?[{label:D,values:A,color:U,width:1.9}]:[],leftFmt:_=>`$${_.toFixed(2)}T`,rightFmt:_=>`$${_.toFixed(0)}`,ariaLabel:`美元净流动性对比 ${D}`},_=>`
          <div class="tt-date">${b($[_])} (周频)</div>
          <div class="tt-row"><span style="color:${t}">美元净流动性</span><strong>$${d(u[_],3)}T</strong></div>
          ${L(A[_])?`<div class="tt-row"><span style="color:${U}">${b(D)} 收盘</span><strong>$${d(A[_],2)}</strong></div>`:""}
          <div class="tt-row"><span>SOMA / TGA / RRP</span><span>$${d(e[_],2)}T / $${d(c[_],0)}B / $${d(v[_],1)}B</span></div>`),H||w(f).then(_=>{_&&s.liqOverlay===f&&s.loaded&&p()})}n&&(n.textContent=`${g.formula} · 截至 ${g.as_of}（TGA 截至 ${o.tga_as_of||"—"}，RRP 截至 ${o.rrp_as_of||"—"}）`)}function F(){const a=document.getElementById("chart-macro-real-yield"),n=document.getElementById("foot-macro-real-yield"),i=s.macro?.series?.us_real_yields;if(!a)return;if(!i?.rows?.length){a.innerHTML='<div class="chart-empty">美国 TIPS 实际利率数据暂缺</div>';return}const g=W(i.rows,s.realRange),m=g.map(t=>t[0]),$=g.map(t=>t[1]),e=g.map(t=>t[2]),c=g.map(t=>t[3]),v=M("--s-3","#E05A6A"),u=M("--s-1","#CFAF70"),o=M("--s-2","#5D9CEC");if(q(a,{W:580,H:250,dates:m,leftSeries:[{label:"10Y 实际利率 (TIPS)",values:$,color:v,width:2.1},{label:"10Y 通胀预期 (Breakeven)",values:c,color:u,width:1.9},{label:"10Y 名义美债",values:e,color:o,dashed:!0,width:1.4}],leftFmt:t=>`${t.toFixed(2)}%`,zeroLine:!0,ariaLabel:"美国 10Y 实际利率与通胀预期走势"},t=>`
        <div class="tt-date">${b(m[t])} (日频)</div>
        <div class="tt-row"><span style="color:${v}">10Y 实际利率</span><strong>${d($[t],2,"%")}</strong></div>
        <div class="tt-row"><span style="color:${u}">10Y 通胀预期</span><strong>${d(c[t],2,"%")}</strong></div>
        <div class="tt-row"><span style="color:${o}">10Y 名义收益率</span><span>${d(e[t],2,"%")}</span></div>`),n){const t=i.latest||{};n.textContent=`${i.formula} · 截至 ${i.as_of} · 实际利率 3 年分位 ${d(t.real_10y_pct_3y,1,"%")}`}}function S(){const a=document.getElementById("chart-macro-stress"),n=document.getElementById("foot-macro-stress");if(!a)return;const i=M("--s-1","#CFAF70"),g=M("--s-2","#5D9CEC"),m=M("--s-3","#E05A6A"),$=M("--s-4","#24B38A");if(s.stressMode==="sofr"){const e=s.macro?.series?.us_funding;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">SOFR / EFFR 资金利差暂缺</div>';return}const c=W(e.rows,"3Y"),v=c.map(l=>l[0]),u=c.map(l=>l[1]),o=c.map(l=>l[2]),t=c.map(l=>l[3]),y=c.map(l=>l[4]);q(a,{W:580,H:250,dates:v,bars:{label:"SOFR−EFFR (bp)",values:t,posColor:m,negColor:$,axis:"left",opacity:.55},leftSeries:[{label:"SOFR−EFFR 利差",values:t,color:i,width:1.5}],rightSeries:[{label:"SOFR 利率(%)",values:u,color:g,dashed:!0,width:1.5}],leftFmt:l=>`${l.toFixed(0)}bp`,rightFmt:l=>`${l.toFixed(2)}%`,zeroLine:!0,ariaLabel:"SOFR 减 EFFR 美元隔夜资金利差"},l=>`
          <div class="tt-date">${b(v[l])} (日频)</div>
          <div class="tt-row"><span style="color:${i}">SOFR − EFFR</span><strong>${P(t[l],1," bp")}</strong></div>
          <div class="tt-row"><span style="color:${g}">SOFR / EFFR</span><span>${d(u[l],2,"%")} / ${d(o[l],2,"%")}</span></div>
          ${L(y[l])?`<div class="tt-row"><span>SOFR 日成交额</span><span>$${d(y[l],0)}B</span></div>`:""}`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 近 20 日峰值 ${P(e.latest?.max_spread_20d_bp,1," bp")}`)}else if(s.stressMode==="credit"){const e=s.macro?.series?.us_credit_ratio;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">高收益信用偏好比暂缺</div>';return}const c=W(e.rows,"3Y"),v=c.map(y=>y[0]),u=c.map(y=>y[1]),o=c.map(y=>y[2]),t=c.map(y=>y[3]);q(a,{W:580,H:250,dates:v,leftSeries:[{label:"HYG / IEF 信用偏好比",values:t,color:$,area:!0,width:2}],leftFmt:y=>y.toFixed(3),ariaLabel:"美国高收益信用偏好比 HYG 除以 IEF"},y=>`
          <div class="tt-date">${b(v[y])} (日频)</div>
          <div class="tt-row"><span style="color:${$}">HYG / IEF 比值</span><strong>${d(t[y],4)}</strong></div>
          <div class="tt-row"><span>HYG / IEF 收盘</span><span>$${d(u[y],2)} / $${d(o[y],2)}</span></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 3 年分位 ${d(e.latest?.percentile_3y,1,"%")}`)}else{const e=s.macro?.series?.jp_carry;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">USD/JPY 日元套息数据暂缺</div>';return}const c=W(e.rows,"3Y"),v=c.map(t=>t[0]),u=c.map(t=>t[1]),o=c.map(t=>t[2]);q(a,{W:580,H:250,dates:v,leftSeries:[{label:"USD/JPY 汇率",values:u,color:g,width:2}],rightSeries:[{label:"20日年化波动(%)",values:o,color:m,dashed:!0,width:1.5}],leftFmt:t=>t.toFixed(1),rightFmt:t=>`${t.toFixed(1)}%`,ariaLabel:"USD/JPY 汇率与 20 日年化波动率"},t=>`
          <div class="tt-date">${b(v[t])} (日频)</div>
          <div class="tt-row"><span style="color:${g}">USD/JPY</span><strong>${d(u[t],2)}</strong></div>
          <div class="tt-row"><span style="color:${m}">20日年化波动</span><strong>${d(o[t],2,"%")}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 3 年汇率分位 ${d(e.latest?.percentile_3y,1,"%")}`)}}function R(){const a=document.getElementById("chart-macro-cn-money"),n=document.getElementById("foot-macro-cn-money");if(!a)return;const i=M("--s-1","#CFAF70"),g=M("--s-2","#5D9CEC"),m=M("--s-3","#E05A6A"),$=M("--s-4","#24B38A");if(s.cnMode==="money"){const e=s.macro?.series?.cn_money_supply;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">中国 M1/M2 数据暂缺</div>';return}const c=e.rows.map(t=>t[0]),v=e.rows.map(t=>t[1]),u=e.rows.map(t=>t[2]),o=e.rows.map(t=>t[3]);q(a,{W:580,H:250,dates:c,bars:{label:"M1−M2 剪刀差",values:o,posColor:m,negColor:g,axis:"left",opacity:.34},leftSeries:[{label:"M2 同比(%)",values:v,color:i,width:2},{label:"M1 同比(%)",values:u,color:m,width:2}],leftFmt:t=>`${t.toFixed(1)}%`,zeroLine:!0,ariaLabel:"中国 M1 与 M2 同比增速及剪刀差"},t=>`
          <div class="tt-date">${b(c[t].slice(0,7))} (月频)</div>
          <div class="tt-row"><span style="color:${m}">M1 同比</span><strong>${d(u[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${i}">M2 同比</span><strong>${d(v[t],2,"%")}</strong></div>
          <div class="tt-row"><span>M1 − M2 剪刀差</span><strong>${P(o[t],2," pp")}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.latest?.month_label||e.as_of} · M2 存量 ${d(e.latest?.m2_trillion_cny,1)} 万亿元`)}else if(s.cnMode==="lpr"){const e=s.macro?.series?.cn_lpr;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">中国 LPR 利率数据暂缺</div>';return}const c=e.rows.map(o=>o[0]),v=e.rows.map(o=>o[1]),u=e.rows.map(o=>o[2]);q(a,{W:580,H:250,dates:c,leftSeries:[{label:"5年期以上 LPR",values:u,color:m,width:2.2},{label:"1年期 LPR",values:v,color:g,width:2.2}],leftFmt:o=>`${o.toFixed(2)}%`,ariaLabel:"中国 1 年期与 5 年期以上 LPR 走势"},o=>`
          <div class="tt-date">${b(c[o])} (月频)</div>
          <div class="tt-row"><span style="color:${g}">1年期 LPR</span><strong>${d(v[o],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${m}">5年期以上 LPR</span><strong>${d(u[o],2,"%")}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 近 1 年变动 1Y ${P(e.latest?.lpr_1y_chg_1y_bp,0,"bp")} / 5Y ${P(e.latest?.lpr_5y_chg_1y_bp,0,"bp")}`)}else if(s.cnMode==="inf"){const e=s.macro?.series?.cn_inflation_pmi;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">中国 CPI/PPI/PMI 数据暂缺</div>';return}const c=e.rows.map(t=>t[0]),v=e.rows.map(t=>t[1]),u=e.rows.map(t=>t[2]),o=e.rows.map(t=>t[3]);q(a,{W:580,H:250,dates:c,leftSeries:[{label:"CPI 同比(%)",values:v,color:i,width:2},{label:"PPI 同比(%)",values:u,color:m,width:1.9}],rightSeries:[{label:"制造业 PMI",values:o,color:g,dashed:!0,width:1.7}],leftFmt:t=>`${t.toFixed(1)}%`,rightFmt:t=>t.toFixed(1),zeroLine:!0,refLine:{value:50,label:"PMI 50 荣枯线",axis:"right"},ariaLabel:"中国 CPI、PPI 同比与制造业 PMI"},t=>`
          <div class="tt-date">${b(c[t].slice(0,7))} (月频)</div>
          <div class="tt-row"><span style="color:${i}">CPI 同比</span><strong>${P(v[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${m}">PPI 同比</span><strong>${P(u[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${g}">制造业 PMI</span><strong>${d(o[t],1)}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.latest?.month_label||e.as_of}`)}else{const e=s.macro?.series?.cn_margin,c=s.macro?.series?.cn_shibor;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">A 股两融余额与 SHIBOR 数据暂缺</div>';return}const v=e.rows.map(l=>l[0]),u=e.rows.map(l=>L(l[1])?Number(l[1])/1e4:null),o=e.rows.map(l=>l[2]),t=new Map((c?.rows||[]).map(l=>[l[0],l[1]])),y=v.map(l=>t.get(l)??null);q(a,{W:580,H:250,dates:v,leftSeries:[{label:"沪深融资余额(万亿)",values:u,color:i,area:!0,width:2}],rightSeries:y.some(L)?[{label:"SHIBOR 隔夜(%)",values:y,color:$,dashed:!0,width:1.5}]:[],leftFmt:l=>`${l.toFixed(2)}万亿`,rightFmt:l=>`${l.toFixed(2)}%`,ariaLabel:"A 股沪深两融余额与 SHIBOR 隔夜利率"},l=>`
          <div class="tt-date">${b(v[l])} (日频)</div>
          <div class="tt-row"><span style="color:${i}">融资余额</span><strong>${d(u[l],3)} 万亿元</strong></div>
          <div class="tt-row"><span>占流通市值比</span><span>${d(o[l],2,"%")}</span></div>
          ${L(y[l])?`<div class="tt-row"><span style="color:${$}">SHIBOR O/N</span><span>${d(y[l],3,"%")}</span></div>`:""}`),n&&(n.textContent=`${e.formula} · 两融截至 ${e.as_of}（近 20 日 ${P(e.latest?.chg_20d_yi,1," 亿")}）· SHIBOR 截至 ${c?.as_of||"—"}`)}}function x(){const a=document.getElementById("chart-macro-cn-reserves"),n=document.getElementById("foot-macro-cn-reserves"),i=s.macro?.series?.cn_reserves;if(!a)return;if(!i?.rows?.length){a.innerHTML='<div class="chart-empty">中国官方黄金与外汇储备数据暂缺</div>';return}const g=i.rows.map(t=>t[0]),m=i.rows.map(t=>t[1]),$=i.rows.map(t=>t[2]),e=i.rows.map(t=>t[3]),c=i.rows.map(t=>t[4]),v=i.rows.map(t=>t[6]),u=M("--s-1","#CFAF70"),o=M("--s-2","#5D9CEC");if(q(a,{W:580,H:250,dates:g,bars:{label:"黄金储备估值(亿美元)",values:m,posColor:u,negColor:u,axis:"left",opacity:.42},leftSeries:[{label:"黄金储备估值",values:m,color:u,width:1.6}],rightSeries:[{label:"占外储+黄金比重(%)",values:e,color:o,width:2.2}],leftFmt:t=>`$${t.toFixed(0)}亿`,rightFmt:t=>`${t.toFixed(1)}%`,ariaLabel:"中国央行官方黄金储备估值及外储占比"},t=>`
        <div class="tt-date">${b(g[t].slice(0,7))} (月频)</div>
        <div class="tt-row"><span style="color:${u}">官方黄金储备估值</span><strong>$${d(m[t],2)} 亿</strong></div>
        <div class="tt-row"><span style="color:${o}">黄金占总储备比重</span><strong>${d(e[t],2,"%")}</strong></div>
        <div class="tt-row"><span>国家外汇储备</span><span>$${d($[t],2)} 亿</span></div>
        <div class="tt-row"><span>单月估值变动 / 同比</span><span>${P(v[t],1," 亿")} / ${P(c[t],1,"%")}</span></div>`),n){const t=i.latest||{};n.textContent=`${i.formula} · 截至 ${t.month_label||i.as_of} · 近 1 年占比变动 ${P(t.gold_share_chg_1y_pp,2," pp")}`}}function k(){const a=document.getElementById("macro-kpi-grid"),n=document.getElementById("macro-sources-list"),i=document.getElementById("macro-coverage-badge"),g=document.getElementById("macro-header-sub");if(s.macro){if(a&&(a.innerHTML=X(s.macro)),n&&(n.innerHTML=tt(s.macro)),i){const m=s.macro.coverage||{},$=s.macro.status==="ok"?"ok":s.macro.status==="missing"?"err":"warn";i.className=`badge badge-${$}`,i.textContent=`${m.ok||0}/${m.total||0} 项官方口径同步正常`}g&&(g.textContent=`全部来自纽约联储、美国财政部、中国人民银行、国家外汇管理局与国家统计局公开接口，明确标注日频 / 周频 / 月频，绝不插值伪造 · 采集于 ${dt(s.macro.updated_at)}`),p(),F(),S(),R(),x()}}function B(){document.querySelectorAll("[data-macro-liq-range]").forEach(a=>{a.addEventListener("click",()=>{s.liqRange=a.dataset.macroLiqRange,document.querySelectorAll("[data-macro-liq-range]").forEach(n=>n.classList.toggle("active",n===a)),p()})}),document.querySelectorAll("[data-macro-liq-ov]").forEach(a=>{a.addEventListener("click",()=>{s.liqOverlay=a.dataset.macroLiqOv,document.querySelectorAll("[data-macro-liq-ov]").forEach(n=>n.classList.toggle("active",n===a)),p()})}),document.querySelectorAll("[data-macro-real-range]").forEach(a=>{a.addEventListener("click",()=>{s.realRange=a.dataset.macroRealRange,document.querySelectorAll("[data-macro-real-range]").forEach(n=>n.classList.toggle("active",n===a)),F()})}),document.querySelectorAll("[data-macro-stress]").forEach(a=>{a.addEventListener("click",()=>{s.stressMode=a.dataset.macroStress,document.querySelectorAll("[data-macro-stress]").forEach(n=>n.classList.toggle("active",n===a)),S()})}),document.querySelectorAll("[data-macro-cn]").forEach(a=>{a.addEventListener("click",()=>{s.cnMode=a.dataset.macroCn,document.querySelectorAll("[data-macro-cn]").forEach(n=>n.classList.toggle("active",n===a)),R()})}),document.getElementById("btn-export-macro-liq-csv")?.addEventListener("click",()=>{const a=s.macro?.series?.us_net_liquidity;a?.rows?.length&&ut("us-net-liquidity.csv",["日期","美联储SOMA持仓($T)","财政部TGA($B)","隔夜逆回购RRP($B)","美元净流动性($T)"],a.rows.map(n=>[n[0],n[1],n[2],n[3],n[4]]))}),document.getElementById("btn-export-macro-liq-png")?.addEventListener("click",()=>{it(document.getElementById("chart-macro-us-liq"),"us-net-liquidity.png")})}B();let T=0;async function C(a=!1){if(s.loading)return;if(s.loaded&&!a){k();return}s.loading=!0;const n=++T,i=document.getElementById("macro-kpi-grid");i&&!s.macro&&(i.innerHTML='<div class="chart-empty" style="grid-column:1/-1">正在按需加载全球宏观流动性官方数据...</div>');try{const g=await ct();if(n!==T)return;g?(s.macro=g,s.loaded=!0,k()):i&&(i.innerHTML='<div class="chart-empty" style="grid-column:1/-1">宏观流动性快照暂不可用，请点击顶部“刷新”重试。</div>')}finally{s.loading=!1}}function V(){T+=1,s.loaded=!1,s.macro=null,s.symbolCache={}}function j(){s.loaded&&s.macro&&k()}return{activate:C,reset:V,redrawTheme:j,getSnapshot:()=>s.macro}}{const s=document.querySelector("#panel-macro[data-deferred]");s&&(s.innerHTML=`<div class="panel-header">
<div>
<h2>宏观指标概览</h2>
<p class="panel-sub" id="macro-header-sub">直连美联储、美国财政部、中国央行与统计局官方口径，同步跟踪流动性、利率与政策兑现。</p>
</div>
<div class="card-head-right">
<span class="badge badge-neutral" id="macro-coverage-badge">等待按需加载</span>
<span class="src-dot" id="dot-macro-panel"></span>
</div>
</div>
<div class="kpi-grid macro-kpi-grid anchor-sec" id="macro-kpi-grid"></div>
<div class="panel-card anchor-sec" id="sec-macro-us-liq">
<div class="card-head wrap-head">
<div>
<h3>美联储美元净流动性（SOMA − TGA − ON RRP）</h3>
<p class="card-sub">逐期对齐官方资产负债表、财政存款与逆回购，可叠加对比 SPY 或黄金</p>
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
<h3>美国 10Y 实际利率（TIPS）与通胀预期</h3>
<p class="card-sub">美国财政部官方每日 TIPS 实际收益率与名义收益率差值（10Y Breakeven）</p>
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
<h3>美元资金面、信用偏好与日元套息</h3>
<p class="card-sub">一键切换纽约联储 SOFR−EFFR 资金利差、高收益信用偏好比 (HYG/IEF) 与 USD/JPY 波动率</p>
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
<h3>中国货币信用传导与场内杠杆</h3>
<p class="card-sub">涵盖央行 M1/M2 剪刀差、LPR 报价、统计局 CPI/PPI/PMI 与沪深两融余额及 SHIBOR</p>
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
<h3>中国官方黄金储备估值与外储占比</h3>
<p class="card-sub">国家外汇管理局月度官方黄金储备美元估值（亿美元）及其占总外储与黄金之和的比例</p>
</div>
<span class="freq-pill">月频官方披露</span>
</div>
<div class="chart-stage" id="chart-macro-cn-reserves"></div>
<div class="chart-foot" id="foot-macro-cn-reserves"></div>
</div>
</div>
<div class="panel-card anchor-sec" id="sec-v19-policy-compass">
<div class="card-head wrap-head">
<div>
<h3>2027 政策纪要与产业方向罗盘 <span class="badge badge-neutral" id="v19-pc-badge">等待按需加载</span></h3>
<p class="card-sub">40% 权威政策边际定调 + 60% 高频资金与宏观实证，识别预期差并支持录入最新公报</p>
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
<div class="official-links-bar" id="v19-pc-portals" style="margin-bottom:10px"></div>
<div class="v19-pc-split">
<div class="v19-pc-matrix-box">
<div class="v19-pc-subhead">2027 政策边际定调 × 高频客观实证四象限（点击气泡联动下方主线与纪要）</div>
<div id="v19-pc-matrix"></div>
</div>
<div class="v19-pc-focus-box" id="v19-pc-focus"></div>
</div>
<div class="v12-sec-title">六大 2027 主线实盘兑现矩阵（点击卡片切换对照，点击标的直达雷达）</div>
<div class="v19-pc-tracks-grid" id="v19-pc-tracks"></div>
<div class="v19-pc-diff-head">
<div class="v12-sec-title" style="margin:0">政策边际变化对照（此前表述 vs 最新定调）</div>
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
<p class="muted" style="font-size:11.5px;margin:8px 0 0">客观声明：所有政策表述均来自公开权威机构政策框架与用户本机补充记录，高频兑现指标由本机实盘数据确定性计算，仅供宏观方向与预期差研究复盘，不构成任何投资建议。</p>
</div>
<div class="panel-card anchor-sec" id="sec-v7-resonance">
<div class="card-head wrap-head">
<div>
<h3>三维跨市场资金共振矩阵</h3>
<p class="card-sub">同屏对照美元流动性、A 股 ETF 申赎、两融、南向与期货机构持仓</p>
</div>
</div>
<div class="res-grid" id="v7-resonance-grid"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v7-regime">
<div class="card-head wrap-head">
<div>
<h3>宏观四象限周期轨迹</h3>
<p class="card-sub">按中美宏观坐标复盘近 5 年各象限内股/债/金真实历史折年收益</p>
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
<h3>CFTC 官方期货机构持仓雷达</h3>
<p class="card-sub">直连 CFTC 官方周报，点击合约查看近 3–5 年机构净持仓分位</p>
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
<h3>跨境 QDII 与黄金 ETF 折溢价哨兵 <span class="badge badge-warn">溢价核验</span></h3>
<p class="card-sub">实时比对场内价与官方 NAV，标注净值滞后天数与近 1 年溢价分位</p>
</div>
</div>
<div id="v13-qdii-body"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v13-13f">
<div class="card-head wrap-head">
<div>
<h3>SEC EDGAR 顶级机构 13F 持仓与伯克希尔水位</h3>
<p class="card-sub">直连美国证监会官方季报，追踪巴菲特、桥水、喜马拉雅与 Scion 重仓变化</p>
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
<h3>宏观流动性数据源口径、更新频次与官网核验</h3>
<p class="card-sub">严格按日频（≤14日）、周频（≤18日）、月频（≤75日）分别评估新鲜度，上游故障时保留上次核验值并标为延迟，绝不编造</p>
</div>
</div>
<div class="source-list macro-sources-grid" id="macro-sources-list"></div>
</div>`,s.removeAttribute("data-deferred"))}export{at as buildMacroChartSvg,X as buildMacroKpisHtml,tt as buildMacroSourcesHtml,gt as initMacroView};
