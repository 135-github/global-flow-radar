import"./studio-panel-styles-CZ0QUySt.js";import{h as d,i as S,c as K,e as g,t as nt,b as Q,J as ot,K as rt,r as lt,d as it,n as ct,f as q,L as dt,g as pt,p as vt,a as ut}from"../main.js";import{c as _}from"./wealthContext-DatyCMX1.js";import"./wealthOs-Th9I156C.js";function W(s,w){if(!Array.isArray(s)||!s.length||w==="ALL")return s||[];const p=w==="1Y"?1:w==="3Y"?3:5,F=s[s.length-1]?.[0];if(!F)return s;const L=Date.parse(F)-p*365.25*864e5,P=s.filter(x=>Date.parse(x[0])>=L);return P.length>=4?P:s}function mt(s,w){if(!Array.isArray(w)||!w.length)return s.map(()=>null);const p=new Map,F=[];for(const L of w)L&&L[0]&&S(L[4])&&(p.set(L[0],Number(L[4])),F.push(L[0]));return F.sort(),s.map(L=>{if(p.has(L))return p.get(L);const P=Date.parse(L);let x=0,B=F.length-1,I=-1;for(;x<=B;){const M=x+B>>1;F[M]<=L?(I=M,x=M+1):B=M-1}return I<0?null:(P-Date.parse(F[I]))/864e5<=7?p.get(F[I]):null})}function X(s){const w=s?.kpis||[];return w.length?w.map(p=>`
      <article class="kpi-card macro-kpi-card">
        <div class="kpi-top">
          <span class="kpi-title">${g(p.title)}</span>
          <div class="macro-kpi-badges">
            <span class="freq-pill">${g(p.frequency_label||"—")}</span>
            ${Q(p.badge,p.level)}
          </div>
        </div>
        <div class="kpi-val">${g(p.value)}</div>
        <div class="kpi-sub">${g(p.sub||"")}</div>
        <div class="kpi-detail">${g(p.authority||"")} · 截至 ${g(p.as_of||"—")}</div>
      </article>`).join(""):'<div class="chart-empty" style="grid-column:1/-1">宏观流动性核心指标暂缺，等待下一次官方数据采集。</div>'}function tt(s){const w=s?.sources||[];return w.length?w.map(p=>{const F=p.status==="ok"?"ok":p.status==="missing"?"err":"warn";return`
        <div class="source-item macro-source-item">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="status-dot ${ot(p.status)}"></span>
              <strong>${g(p.name)}</strong>
              <span class="freq-pill">${g(p.frequency_label||"—")}</span>
            </div>
            <div class="muted">${g(p.authority||"")}${p.note?` · ${g(p.note)}`:""}</div>
            <div class="muted">最新观测日：${g(p.as_of||"—")}</div>
          </div>
          <div class="macro-source-right">
            ${Q(rt(p.status),F)}
            ${p.url?`<a class="ext-link-btn ext-link-auth" href="${g(p.url)}" target="_blank" rel="noopener noreferrer">官网核验 &#8599;</a>`:""}
          </div>
        </div>`}).join(""):'<div class="chart-empty">暂无宏观数据源核验记录</div>'}function at(s){const{W:w=600,H:p=260,dates:F=[],leftSeries:L=[],rightSeries:P=[],bars:x=null,leftFmt:B=r=>d(r,2),rightFmt:I=r=>d(r,2),zeroLine:T=!1,refLine:M=null,ariaLabel:V="宏观流动性图表"}=s;if(!F.length||F.length<2)return{html:'<div class="chart-empty">暂无足够历史观测点</div>',xPos:[]};const j=P.some(r=>(r.values||[]).some(S))||x?.axis==="right"&&(x.values||[]).some(S),a={top:28,right:j?54:18,bottom:28,left:54},n=w-a.left-a.right,i=p-a.top-a.bottom,b=_("--grid","rgba(132,142,156,0.14)"),m=_("--text-sec","#848E9C"),$=[];for(const r of L)for(const h of r.values||[])S(h)&&$.push(Number(h));if(x&&x.axis!=="right")for(const r of x.values||[])S(r)&&$.push(Number(r));if(T&&$.length&&$.push(0),M&&M.axis!=="right"&&$.push(M.value),!$.length)return{html:'<div class="chart-empty">当前区间暂无有效观测数据</div>',xPos:[]};const e=K(Math.min(...$),Math.max(...$),5),c=r=>a.top+i-(r-e.min)/Math.max(1e-6,e.max-e.min)*i;let v=null,u=c;if(j){const r=[];for(const h of P)for(const E of h.values||[])S(E)&&r.push(Number(E));if(x&&x.axis==="right")for(const h of x.values||[])S(h)&&r.push(Number(h));M&&M.axis==="right"&&r.push(M.value),r.length&&(v=K(Math.min(...r),Math.max(...r),5),u=h=>a.top+i-(h-v.min)/Math.max(1e-6,v.max-v.min)*i)}const o=F.map((r,h)=>a.left+h/(F.length-1)*n),t=e.ticks.map(r=>{const h=c(r);return`<line x1="${a.left}" y1="${h.toFixed(1)}" x2="${w-a.right}" y2="${h.toFixed(1)}" stroke="${b}" />
              <text x="${a.left-7}" y="${(h+3.5).toFixed(1)}" text-anchor="end" fill="${m}" font-size="10">${g(B(r))}</text>`}).join(""),y=v?v.ticks.map(r=>`<text x="${w-a.right+7}" y="${(u(r)+3.5).toFixed(1)}" text-anchor="start" fill="${m}" font-size="10">${g(I(r))}</text>`).join(""):"";let l="";if(T&&e.min<0&&e.max>0){const r=c(0).toFixed(1);l+=`<line x1="${a.left}" y1="${r}" x2="${w-a.right}" y2="${r}" stroke="${m}" stroke-dasharray="4 3" opacity="0.5" />`}if(M){const h=(M.axis==="right"?u:c)(M.value);h>=a.top&&h<=a.top+i&&(l+=`<line x1="${a.left}" y1="${h.toFixed(1)}" x2="${w-a.right}" y2="${h.toFixed(1)}" stroke="${m}" stroke-dasharray="4 3" opacity="0.55" />`,M.label&&(l+=`<text x="${w-a.right-4}" y="${(h-4).toFixed(1)}" text-anchor="end" fill="${m}" font-size="9.5">${g(M.label)}</text>`))}let G="";if(x&&Array.isArray(x.values)){const r=x.axis==="right"?u:c,h=x.axis==="right"&&v?v:e,E=h.min<0&&h.max>0?0:h.min,N=r(E),O=Math.max(1.5,Math.min(12,n/F.length*.62));G=x.values.map((z,J)=>{if(!S(z))return"";const k=Number(z),H=r(k),Z=Math.min(N,H),st=Math.max(1,Math.abs(H-N)),et=k>=0?x.posColor||"#CFAF70":x.negColor||"#5D9CEC";return`<rect x="${(o[J]-O/2).toFixed(1)}" y="${Z.toFixed(1)}" width="${O.toFixed(1)}" height="${st.toFixed(1)}" fill="${et}" opacity="${x.opacity??.38}" />`}).join("")}const f=(r,h)=>r.map(E=>{const N=(E.values||[]).map((k,H)=>S(k)?[o[H],h(Number(k))]:null),O=lt(N,0);if(!O)return"";let z="";if(E.area){const k=N.filter(Boolean);if(k.length>=2){const H=(a.top+i).toFixed(1);z=`<path d="${`${O} L ${k[k.length-1][0].toFixed(1)} ${H} L ${k[0][0].toFixed(1)} ${H} Z`}" fill="${E.color}" opacity="0.10" />`}}const J=E.dashed?'stroke-dasharray="5 3"':"";return`${z}<path d="${O}" fill="none" stroke="${E.color}" stroke-width="${E.width||2}" ${J} />`}).join(""),Y=[...x?[{label:x.label,color:x.posColor||"#CFAF70",isBar:!0}]:[],...L.map(r=>({label:r.label,color:r.color,dashed:r.dashed})),...P.map(r=>({label:`${r.label}(右)`,color:r.color,dashed:r.dashed}))];let A=a.left;const D=Y.map(r=>{const h=r.isBar?`<rect x="${A}" y="6" width="9" height="8" rx="1" fill="${r.color}" opacity="0.7" />`:`<line x1="${A}" y1="10" x2="${A+11}" y2="10" stroke="${r.color}" stroke-width="2.2" ${r.dashed?'stroke-dasharray="3 2"':""} />`,E=`<text x="${A+15}" y="13.5" fill="${m}" font-size="10">${g(r.label)}</text>`;return A+=Math.max(72,r.label.length*9+28),h+E}).join(""),U=nt(F,6).map(({idx:r,text:h})=>`<text x="${o[r].toFixed(1)}" y="${p-7}" text-anchor="middle" fill="${m}" font-size="10">${g(h)}</text>`).join("");return{html:`
    <svg class="simple-svg" viewBox="0 0 ${w} ${p}" role="img" aria-label="${g(V)}">
      ${D}
      ${t}
      ${y}
      ${l}
      ${G}
      ${f(L,c)}
      ${f(P,u)}
      <line class="crosshair-v" x1="0" y1="${a.top}" x2="0" y2="${a.top+i}" stroke="${m}" stroke-dasharray="3 3" opacity="0" />
      ${U}
    </svg>`,xPos:o}}function R(s,w,p){if(!s)return;const{html:F,xPos:L}=at(w);s.innerHTML=F,L.length&&typeof p=="function"&&pt(s,L,p)}function bt(){const s={macro:null,loaded:!1,loading:!1,liqRange:"3Y",liqOverlay:"SPY",realRange:"3Y",stressMode:"sofr",cnMode:"money",symbolCache:{}};async function w(a){if(s.symbolCache[a])return s.symbolCache[a];const n=await vt(a);return n?.bars?.length&&(s.symbolCache[a]=n.bars),s.symbolCache[a]||null}function p(){const a=document.getElementById("chart-macro-us-liq"),n=document.getElementById("foot-macro-us-liq"),i=document.getElementById("macro-us-liq-strip"),b=s.macro?.series?.us_net_liquidity;if(!a)return;if(!b?.rows?.length){a.innerHTML='<div class="chart-empty">美联储净流动性序列暂缺</div>';return}const m=W(b.rows,s.liqRange),$=m.map(f=>f[0]),e=m.map(f=>f[1]),c=m.map(f=>f[2]),v=m.map(f=>f[3]),u=m.map(f=>f[4]),o=b.latest||{};if(i){const f=[["美联储 SOMA 持仓",S(o.soma_t)?`$${d(o.soma_t,3)}T`:"—"],["财政部 TGA 账户",S(o.tga_b)?`$${d(o.tga_b,1)}B`:"—"],["隔夜逆回购 RRP",S(o.rrp_b)?`$${d(o.rrp_b,1)}B`:"—"],["4周净变化",S(o.delta_4w_b)?`${q(o.delta_4w_b,1)}B`:"—"],["13周净变化",S(o.delta_13w_b)?`${q(o.delta_13w_b,1)}B`:"—"],["3年历史分位",S(o.percentile_3y)?`${d(o.percentile_3y,1)}%`:"—"]];i.innerHTML=f.map(([Y,A])=>`<div class="macro-mini-cell"><span>${g(Y)}</span><strong>${g(A)}</strong></div>`).join("")}const t=_("--s-1","#CFAF70"),y=_("--s-2","#5D9CEC"),l=_("--s-3","#E05A6A"),G=_("--s-4","#24B38A");if(s.liqOverlay==="COMPONENTS")R(a,{W:880,H:270,dates:$,leftSeries:[{label:"美元净流动性 ($T)",values:u,color:t,area:!0,width:2.2},{label:"SOMA 证券持仓 ($T)",values:e,color:y,dashed:!0,width:1.6}],rightSeries:[{label:"TGA 账户 ($B)",values:c,color:l,width:1.7},{label:"ON RRP ($B)",values:v,color:G,width:1.7}],leftFmt:f=>`$${f.toFixed(2)}T`,rightFmt:f=>`$${f.toFixed(0)}B`,ariaLabel:"美联储净流动性与三因子拆解"},f=>`
          <div class="tt-date">${g($[f])} (周频)</div>
          <div class="tt-row"><span style="color:${t}">净流动性</span><strong>$${d(u[f],3)}T</strong></div>
          <div class="tt-row"><span style="color:${y}">SOMA 持仓</span><span>$${d(e[f],3)}T</span></div>
          <div class="tt-row"><span style="color:${l}">财政部 TGA</span><span>$${d(c[f],1)}B</span></div>
          <div class="tt-row"><span style="color:${G}">隔夜逆回购 RRP</span><span>$${d(v[f],1)}B</span></div>`);else{const f=s.liqOverlay,Y=s.symbolCache[f],A=mt($,Y),D=f==="GLD"?"黄金 GLD":"标普 SPY",U=f==="GLD"?l:y;R(a,{W:880,H:270,dates:$,leftSeries:[{label:"美元净流动性 ($T)",values:u,color:t,area:!0,width:2.2}],rightSeries:A.some(S)?[{label:D,values:A,color:U,width:1.9}]:[],leftFmt:C=>`$${C.toFixed(2)}T`,rightFmt:C=>`$${C.toFixed(0)}`,ariaLabel:`美元净流动性对比 ${D}`},C=>`
          <div class="tt-date">${g($[C])} (周频)</div>
          <div class="tt-row"><span style="color:${t}">美元净流动性</span><strong>$${d(u[C],3)}T</strong></div>
          ${S(A[C])?`<div class="tt-row"><span style="color:${U}">${g(D)} 收盘</span><strong>$${d(A[C],2)}</strong></div>`:""}
          <div class="tt-row"><span>SOMA / TGA / RRP</span><span>$${d(e[C],2)}T / $${d(c[C],0)}B / $${d(v[C],1)}B</span></div>`),Y||w(f).then(C=>{C&&s.liqOverlay===f&&s.loaded&&p()})}n&&(n.textContent=`${b.formula} · 截至 ${b.as_of}（TGA 截至 ${o.tga_as_of||"—"}，RRP 截至 ${o.rrp_as_of||"—"}）`)}function F(){const a=document.getElementById("chart-macro-real-yield"),n=document.getElementById("foot-macro-real-yield"),i=s.macro?.series?.us_real_yields;if(!a)return;if(!i?.rows?.length){a.innerHTML='<div class="chart-empty">美国 TIPS 实际利率数据暂缺</div>';return}const b=W(i.rows,s.realRange),m=b.map(t=>t[0]),$=b.map(t=>t[1]),e=b.map(t=>t[2]),c=b.map(t=>t[3]),v=_("--s-3","#E05A6A"),u=_("--s-1","#CFAF70"),o=_("--s-2","#5D9CEC");if(R(a,{W:580,H:250,dates:m,leftSeries:[{label:"10Y 实际利率 (TIPS)",values:$,color:v,width:2.1},{label:"10Y 通胀预期 (Breakeven)",values:c,color:u,width:1.9},{label:"10Y 名义美债",values:e,color:o,dashed:!0,width:1.4}],leftFmt:t=>`${t.toFixed(2)}%`,zeroLine:!0,ariaLabel:"美国 10Y 实际利率与通胀预期走势"},t=>`
        <div class="tt-date">${g(m[t])} (日频)</div>
        <div class="tt-row"><span style="color:${v}">10Y 实际利率</span><strong>${d($[t],2,"%")}</strong></div>
        <div class="tt-row"><span style="color:${u}">10Y 通胀预期</span><strong>${d(c[t],2,"%")}</strong></div>
        <div class="tt-row"><span style="color:${o}">10Y 名义收益率</span><span>${d(e[t],2,"%")}</span></div>`),n){const t=i.latest||{};n.textContent=`${i.formula} · 截至 ${i.as_of} · 实际利率 3 年分位 ${d(t.real_10y_pct_3y,1,"%")}`}}function L(){const a=document.getElementById("chart-macro-stress"),n=document.getElementById("foot-macro-stress");if(!a)return;const i=_("--s-1","#CFAF70"),b=_("--s-2","#5D9CEC"),m=_("--s-3","#E05A6A"),$=_("--s-4","#24B38A");if(s.stressMode==="sofr"){const e=s.macro?.series?.us_funding;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">SOFR / EFFR 资金利差暂缺</div>';return}const c=W(e.rows,"3Y"),v=c.map(l=>l[0]),u=c.map(l=>l[1]),o=c.map(l=>l[2]),t=c.map(l=>l[3]),y=c.map(l=>l[4]);R(a,{W:580,H:250,dates:v,bars:{label:"SOFR−EFFR (bp)",values:t,posColor:m,negColor:$,axis:"left",opacity:.55},leftSeries:[{label:"SOFR−EFFR 利差",values:t,color:i,width:1.5}],rightSeries:[{label:"SOFR 利率(%)",values:u,color:b,dashed:!0,width:1.5}],leftFmt:l=>`${l.toFixed(0)}bp`,rightFmt:l=>`${l.toFixed(2)}%`,zeroLine:!0,ariaLabel:"SOFR 减 EFFR 美元隔夜资金利差"},l=>`
          <div class="tt-date">${g(v[l])} (日频)</div>
          <div class="tt-row"><span style="color:${i}">SOFR − EFFR</span><strong>${q(t[l],1," bp")}</strong></div>
          <div class="tt-row"><span style="color:${b}">SOFR / EFFR</span><span>${d(u[l],2,"%")} / ${d(o[l],2,"%")}</span></div>
          ${S(y[l])?`<div class="tt-row"><span>SOFR 日成交额</span><span>$${d(y[l],0)}B</span></div>`:""}`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 近 20 日峰值 ${q(e.latest?.max_spread_20d_bp,1," bp")}`)}else if(s.stressMode==="credit"){const e=s.macro?.series?.us_credit_ratio;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">高收益信用偏好比暂缺</div>';return}const c=W(e.rows,"3Y"),v=c.map(y=>y[0]),u=c.map(y=>y[1]),o=c.map(y=>y[2]),t=c.map(y=>y[3]);R(a,{W:580,H:250,dates:v,leftSeries:[{label:"HYG / IEF 信用偏好比",values:t,color:$,area:!0,width:2}],leftFmt:y=>y.toFixed(3),ariaLabel:"美国高收益信用偏好比 HYG 除以 IEF"},y=>`
          <div class="tt-date">${g(v[y])} (日频)</div>
          <div class="tt-row"><span style="color:${$}">HYG / IEF 比值</span><strong>${d(t[y],4)}</strong></div>
          <div class="tt-row"><span>HYG / IEF 收盘</span><span>$${d(u[y],2)} / $${d(o[y],2)}</span></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 3 年分位 ${d(e.latest?.percentile_3y,1,"%")}`)}else{const e=s.macro?.series?.jp_carry;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">USD/JPY 日元套息数据暂缺</div>';return}const c=W(e.rows,"3Y"),v=c.map(t=>t[0]),u=c.map(t=>t[1]),o=c.map(t=>t[2]);R(a,{W:580,H:250,dates:v,leftSeries:[{label:"USD/JPY 汇率",values:u,color:b,width:2}],rightSeries:[{label:"20日年化波动(%)",values:o,color:m,dashed:!0,width:1.5}],leftFmt:t=>t.toFixed(1),rightFmt:t=>`${t.toFixed(1)}%`,ariaLabel:"USD/JPY 汇率与 20 日年化波动率"},t=>`
          <div class="tt-date">${g(v[t])} (日频)</div>
          <div class="tt-row"><span style="color:${b}">USD/JPY</span><strong>${d(u[t],2)}</strong></div>
          <div class="tt-row"><span style="color:${m}">20日年化波动</span><strong>${d(o[t],2,"%")}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 3 年汇率分位 ${d(e.latest?.percentile_3y,1,"%")}`)}}function P(){const a=document.getElementById("chart-macro-cn-money"),n=document.getElementById("foot-macro-cn-money");if(!a)return;const i=_("--s-1","#CFAF70"),b=_("--s-2","#5D9CEC"),m=_("--s-3","#E05A6A"),$=_("--s-4","#24B38A");if(s.cnMode==="money"){const e=s.macro?.series?.cn_money_supply;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">中国 M1/M2 数据暂缺</div>';return}const c=e.rows.map(t=>t[0]),v=e.rows.map(t=>t[1]),u=e.rows.map(t=>t[2]),o=e.rows.map(t=>t[3]);R(a,{W:580,H:250,dates:c,bars:{label:"M1−M2 剪刀差",values:o,posColor:m,negColor:b,axis:"left",opacity:.34},leftSeries:[{label:"M2 同比(%)",values:v,color:i,width:2},{label:"M1 同比(%)",values:u,color:m,width:2}],leftFmt:t=>`${t.toFixed(1)}%`,zeroLine:!0,ariaLabel:"中国 M1 与 M2 同比增速及剪刀差"},t=>`
          <div class="tt-date">${g(c[t].slice(0,7))} (月频)</div>
          <div class="tt-row"><span style="color:${m}">M1 同比</span><strong>${d(u[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${i}">M2 同比</span><strong>${d(v[t],2,"%")}</strong></div>
          <div class="tt-row"><span>M1 − M2 剪刀差</span><strong>${q(o[t],2," pp")}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.latest?.month_label||e.as_of} · M2 存量 ${d(e.latest?.m2_trillion_cny,1)} 万亿元`)}else if(s.cnMode==="lpr"){const e=s.macro?.series?.cn_lpr;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">中国 LPR 利率数据暂缺</div>';return}const c=e.rows.map(o=>o[0]),v=e.rows.map(o=>o[1]),u=e.rows.map(o=>o[2]);R(a,{W:580,H:250,dates:c,leftSeries:[{label:"5年期以上 LPR",values:u,color:m,width:2.2},{label:"1年期 LPR",values:v,color:b,width:2.2}],leftFmt:o=>`${o.toFixed(2)}%`,ariaLabel:"中国 1 年期与 5 年期以上 LPR 走势"},o=>`
          <div class="tt-date">${g(c[o])} (月频)</div>
          <div class="tt-row"><span style="color:${b}">1年期 LPR</span><strong>${d(v[o],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${m}">5年期以上 LPR</span><strong>${d(u[o],2,"%")}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 近 1 年变动 1Y ${q(e.latest?.lpr_1y_chg_1y_bp,0,"bp")} / 5Y ${q(e.latest?.lpr_5y_chg_1y_bp,0,"bp")}`)}else if(s.cnMode==="inf"){const e=s.macro?.series?.cn_inflation_pmi;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">中国 CPI/PPI/PMI 数据暂缺</div>';return}const c=e.rows.map(t=>t[0]),v=e.rows.map(t=>t[1]),u=e.rows.map(t=>t[2]),o=e.rows.map(t=>t[3]);R(a,{W:580,H:250,dates:c,leftSeries:[{label:"CPI 同比(%)",values:v,color:i,width:2},{label:"PPI 同比(%)",values:u,color:m,width:1.9}],rightSeries:[{label:"制造业 PMI",values:o,color:b,dashed:!0,width:1.7}],leftFmt:t=>`${t.toFixed(1)}%`,rightFmt:t=>t.toFixed(1),zeroLine:!0,refLine:{value:50,label:"PMI 50 荣枯线",axis:"right"},ariaLabel:"中国 CPI、PPI 同比与制造业 PMI"},t=>`
          <div class="tt-date">${g(c[t].slice(0,7))} (月频)</div>
          <div class="tt-row"><span style="color:${i}">CPI 同比</span><strong>${q(v[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${m}">PPI 同比</span><strong>${q(u[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${b}">制造业 PMI</span><strong>${d(o[t],1)}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.latest?.month_label||e.as_of}`)}else{const e=s.macro?.series?.cn_margin,c=s.macro?.series?.cn_shibor;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">A 股两融余额与 SHIBOR 数据暂缺</div>';return}const v=e.rows.map(l=>l[0]),u=e.rows.map(l=>S(l[1])?Number(l[1])/1e4:null),o=e.rows.map(l=>l[2]),t=new Map((c?.rows||[]).map(l=>[l[0],l[1]])),y=v.map(l=>t.get(l)??null);R(a,{W:580,H:250,dates:v,leftSeries:[{label:"沪深融资余额(万亿)",values:u,color:i,area:!0,width:2}],rightSeries:y.some(S)?[{label:"SHIBOR 隔夜(%)",values:y,color:$,dashed:!0,width:1.5}]:[],leftFmt:l=>`${l.toFixed(2)}万亿`,rightFmt:l=>`${l.toFixed(2)}%`,ariaLabel:"A 股沪深两融余额与 SHIBOR 隔夜利率"},l=>`
          <div class="tt-date">${g(v[l])} (日频)</div>
          <div class="tt-row"><span style="color:${i}">融资余额</span><strong>${d(u[l],3)} 万亿元</strong></div>
          <div class="tt-row"><span>占流通市值比</span><span>${d(o[l],2,"%")}</span></div>
          ${S(y[l])?`<div class="tt-row"><span style="color:${$}">SHIBOR O/N</span><span>${d(y[l],3,"%")}</span></div>`:""}`),n&&(n.textContent=`${e.formula} · 两融截至 ${e.as_of}（近 20 日 ${q(e.latest?.chg_20d_yi,1," 亿")}）· SHIBOR 截至 ${c?.as_of||"—"}`)}}function x(){const a=document.getElementById("chart-macro-cn-reserves"),n=document.getElementById("foot-macro-cn-reserves"),i=s.macro?.series?.cn_reserves;if(!a)return;if(!i?.rows?.length){a.innerHTML='<div class="chart-empty">中国官方黄金与外汇储备数据暂缺</div>';return}const b=i.rows.map(t=>t[0]),m=i.rows.map(t=>t[1]),$=i.rows.map(t=>t[2]),e=i.rows.map(t=>t[3]),c=i.rows.map(t=>t[4]),v=i.rows.map(t=>t[6]),u=_("--s-1","#CFAF70"),o=_("--s-2","#5D9CEC");if(R(a,{W:580,H:250,dates:b,bars:{label:"黄金储备估值(亿美元)",values:m,posColor:u,negColor:u,axis:"left",opacity:.42},leftSeries:[{label:"黄金储备估值",values:m,color:u,width:1.6}],rightSeries:[{label:"占外储+黄金比重(%)",values:e,color:o,width:2.2}],leftFmt:t=>`$${t.toFixed(0)}亿`,rightFmt:t=>`${t.toFixed(1)}%`,ariaLabel:"中国央行官方黄金储备估值及外储占比"},t=>`
        <div class="tt-date">${g(b[t].slice(0,7))} (月频)</div>
        <div class="tt-row"><span style="color:${u}">官方黄金储备估值</span><strong>$${d(m[t],2)} 亿</strong></div>
        <div class="tt-row"><span style="color:${o}">黄金占总储备比重</span><strong>${d(e[t],2,"%")}</strong></div>
        <div class="tt-row"><span>国家外汇储备</span><span>$${d($[t],2)} 亿</span></div>
        <div class="tt-row"><span>单月估值变动 / 同比</span><span>${q(v[t],1," 亿")} / ${q(c[t],1,"%")}</span></div>`),n){const t=i.latest||{};n.textContent=`${i.formula} · 截至 ${t.month_label||i.as_of} · 近 1 年占比变动 ${q(t.gold_share_chg_1y_pp,2," pp")}`}}function B(){const a=document.getElementById("macro-kpi-grid"),n=document.getElementById("macro-sources-list"),i=document.getElementById("macro-coverage-badge"),b=document.getElementById("macro-header-sub");if(s.macro){if(a&&(a.innerHTML=X(s.macro)),n&&(n.innerHTML=tt(s.macro)),i){const m=s.macro.coverage||{},$=s.macro.status==="ok"?"ok":s.macro.status==="missing"?"err":"warn";i.className=`badge badge-${$}`,i.textContent=`${m.ok||0}/${m.total||0} 项已更新`}b&&(b.textContent=`更新于 ${dt(s.macro.updated_at)}`),p(),F(),L(),P(),x()}}function I(){document.querySelectorAll("[data-macro-liq-range]").forEach(a=>{a.addEventListener("click",()=>{s.liqRange=a.dataset.macroLiqRange,document.querySelectorAll("[data-macro-liq-range]").forEach(n=>n.classList.toggle("active",n===a)),p()})}),document.querySelectorAll("[data-macro-liq-ov]").forEach(a=>{a.addEventListener("click",()=>{s.liqOverlay=a.dataset.macroLiqOv,document.querySelectorAll("[data-macro-liq-ov]").forEach(n=>n.classList.toggle("active",n===a)),p()})}),document.querySelectorAll("[data-macro-real-range]").forEach(a=>{a.addEventListener("click",()=>{s.realRange=a.dataset.macroRealRange,document.querySelectorAll("[data-macro-real-range]").forEach(n=>n.classList.toggle("active",n===a)),F()})}),document.querySelectorAll("[data-macro-stress]").forEach(a=>{a.addEventListener("click",()=>{s.stressMode=a.dataset.macroStress,document.querySelectorAll("[data-macro-stress]").forEach(n=>n.classList.toggle("active",n===a)),L()})}),document.querySelectorAll("[data-macro-cn]").forEach(a=>{a.addEventListener("click",()=>{s.cnMode=a.dataset.macroCn,document.querySelectorAll("[data-macro-cn]").forEach(n=>n.classList.toggle("active",n===a)),P()})}),document.getElementById("btn-export-macro-liq-csv")?.addEventListener("click",()=>{const a=s.macro?.series?.us_net_liquidity;a?.rows?.length&&ut("us-net-liquidity.csv",["日期","美联储SOMA持仓($T)","财政部TGA($B)","隔夜逆回购RRP($B)","美元净流动性($T)"],a.rows.map(n=>[n[0],n[1],n[2],n[3],n[4]]))}),document.getElementById("btn-export-macro-liq-png")?.addEventListener("click",()=>{it(document.getElementById("chart-macro-us-liq"),"us-net-liquidity.png")})}I();let T=0;async function M(a=!1){if(s.loading)return;if(s.loaded&&!a){B();return}s.loading=!0;const n=++T,i=document.getElementById("macro-kpi-grid");i&&!s.macro&&(i.innerHTML='<div class="chart-empty" style="grid-column:1/-1">正在按需加载全球宏观流动性官方数据...</div>');try{const b=await ct();if(n!==T)return;b?(s.macro=b,s.loaded=!0,B()):i&&(i.innerHTML='<div class="chart-empty" style="grid-column:1/-1">宏观流动性快照暂不可用，请点击顶部“刷新”重试。</div>')}finally{s.loading=!1}}function V(){T+=1,s.loaded=!1,s.macro=null,s.symbolCache={}}function j(){s.loaded&&s.macro&&B()}return{activate:M,reset:V,redrawTheme:j,getSnapshot:()=>s.macro}}{const s=document.querySelector("#panel-macro[data-deferred]");s&&(s.innerHTML=`<div class="panel-header anchor-sec" id="macro-intro">
<div>
<h2>主要经济指标</h2>
<p class="panel-sub" id="macro-header-sub">按各项指标的发布日期显示。</p>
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
</div>`,s.removeAttribute("data-deferred"))}export{at as buildMacroChartSvg,X as buildMacroKpisHtml,tt as buildMacroSourcesHtml,bt as initMacroView};
