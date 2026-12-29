import"./studio-panel-styles-ByW8jswg.js";import{y as nt,i as S,a as d,f as P,e as b,h as ot,G as rt,c as Z,k as it,l as lt}from"./opening-CHlc5W32.js";import{a as ct,c as X,f as dt,b as pt,d as vt,e as ut}from"../main-BtFHJTCE.js";import{c as M}from"./wealthContext-CxSMJruK.js";import"./wealthOs-BLBSime9.js";{const s=document.createElement("style");s.dataset.studio="macroView",s.textContent=`.chapter-wait{margin:0;padding:22px;background:var(--panel);border:1px solid var(--border);border-radius:14px;font-size:14px;color:var(--text-sec)}.chapter-wait:before{content:"";display:inline-block;vertical-align:middle;margin-right:10px;width:12px;height:12px;border:2px solid var(--border);border-top-color:var(--accent);border-radius:50%}.chapter-wait:after{content:"";display:block;height:84px;margin-top:24px;background:linear-gradient(var(--border),var(--border)) 0 0/38% 12px,linear-gradient(var(--panel-alt),var(--panel-alt)) 0 32px/96% 10px,linear-gradient(var(--panel-alt),var(--panel-alt)) 0 58px/68% 10px;background-repeat:no-repeat}@media(prefers-reduced-motion:no-preference){.chapter-wait:before{animation:chapter-turn .9s linear infinite}}@keyframes chapter-turn{to{transform:rotate(360deg)}}[data-retry-view]~* .chapter-wait{display:none}
`,document.head.prepend(s)}function j(s,F){if(!Array.isArray(s)||!s.length||F==="ALL")return s||[];const h=F==="1Y"?1:F==="3Y"?3:5,_=s[s.length-1]?.[0];if(!_)return s;const u=Date.parse(_)-h*365.25*864e5,L=s.filter($=>Date.parse($[0])>=u);return L.length>=4?L:s}function mt(s,F){if(!Array.isArray(F)||!F.length)return s.map(()=>null);const h=new Map,_=[];for(const u of F)u&&u[0]&&S(u[4])&&(h.set(u[0],Number(u[4])),_.push(u[0]));return _.sort(),s.map(u=>{if(h.has(u))return h.get(u);const L=Date.parse(u);let $=0,E=_.length-1,A=-1;for(;$<=E;){const C=$+E>>1;_[C]<=u?(A=C,$=C+1):E=C-1}return A<0?null:(L-Date.parse(_[A]))/864e5<=7?h.get(_[A]):null})}function K(s){const F=s?.kpis||[];if(!F.length)return'<div class="chart-empty" style="grid-column:1/-1">宏观流动性核心指标暂缺，等待下一次官方数据采集。</div>';const h=new Map((s.sources||[]).map(u=>[u.id,u])),_={jp_carry:"us_credit_ratio",cn_money_supply:"cn_lpr"};return F.map(u=>{const L=h.get(u.id),$=h.get(_[u.id]),E=L?.status==="missing",A=L?.status==="stale",B=E?"数据暂缺":A?L.note?.includes("保留")?"沿用上次":"数据滞后":["stale","missing"].includes($?.status)?"附加指标待更新":"";return`
      <article class="kpi-card macro-kpi-card">
        <div class="kpi-top">
          <span class="kpi-title">${b(u.title)}</span>
          <div class="macro-kpi-badges">
            <span class="freq-pill">${b(u.frequency_label||"—")}</span>
            ${E?"":Z(u.badge,u.level)}
          </div>
        </div>
        <div class="kpi-val">${E?"—":b(u.value)}</div>
        ${B?Z(B,E?"err":"warn",(E||A?L:$)?.note):""}
        ${A&&L.note?`<div class="kpi-detail">${b(L.note)}</div>`:""}
        <div class="kpi-sub">${E?"":b(u.sub||"")}</div>
        <div class="kpi-detail">${b(u.authority||"")} · 截至 ${b(u.as_of||"—")}</div>
      </article>`}).join("")}function tt(s){const F=s?.sources||[];return F.length?F.map(h=>{const _=h.status==="ok"?"ok":h.status==="missing"?"err":"warn";return`
        <div class="source-item macro-source-item">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="status-dot ${it(h.status)}"></span>
              <strong>${b(h.name)}</strong>
              <span class="freq-pill">${b(h.frequency_label||"—")}</span>
            </div>
            <div class="muted">${b(h.authority||"")}${h.note?` · ${b(h.note)}`:""}</div>
            <div class="muted">最新观测日：${b(h.as_of||"—")}</div>
          </div>
          <div class="macro-source-right">
            ${Z(lt(h.status),_)}
            ${h.url?`<a class="ext-link-btn ext-link-auth" href="${b(h.url)}" target="_blank" rel="noopener noreferrer">官网核验 &#8599;</a>`:""}
          </div>
        </div>`}).join(""):'<div class="chart-empty">暂无宏观数据源核验记录</div>'}function at(s){const{W:F=600,H:h=260,dates:_=[],leftSeries:u=[],rightSeries:L=[],bars:$=null,leftFmt:E=r=>d(r,2),rightFmt:A=r=>d(r,2),zeroLine:B=!1,refLine:C=null,ariaLabel:V="宏观流动性图表"}=s;if(!_.length||_.length<2)return{html:'<div class="chart-empty">暂无足够历史观测点</div>',xPos:[]};const W=L.some(r=>(r.values||[]).some(S))||$?.axis==="right"&&($.values||[]).some(S),a={top:28,right:W?54:18,bottom:28,left:54},n=F-a.left-a.right,l=h-a.top-a.bottom,g=M("--grid","rgba(132,142,156,0.14)"),m=M("--text-sec","#848E9C"),x=[];for(const r of u)for(const f of r.values||[])S(f)&&x.push(Number(f));if($&&$.axis!=="right")for(const r of $.values||[])S(r)&&x.push(Number(r));if(B&&x.length&&x.push(0),C&&C.axis!=="right"&&x.push(C.value),!x.length)return{html:'<div class="chart-empty">当前区间暂无有效观测数据</div>',xPos:[]};const e=X(Math.min(...x),Math.max(...x),5),c=r=>a.top+l-(r-e.min)/Math.max(1e-6,e.max-e.min)*l;let p=null,v=c;if(W){const r=[];for(const f of L)for(const q of f.values||[])S(q)&&r.push(Number(q));if($&&$.axis==="right")for(const f of $.values||[])S(f)&&r.push(Number(f));C&&C.axis==="right"&&r.push(C.value),r.length&&(p=X(Math.min(...r),Math.max(...r),5),v=f=>a.top+l-(f-p.min)/Math.max(1e-6,p.max-p.min)*l)}const o=_.map((r,f)=>a.left+f/(_.length-1)*n),t=e.ticks.map(r=>{const f=c(r);return`<line x1="${a.left}" y1="${f.toFixed(1)}" x2="${F-a.right}" y2="${f.toFixed(1)}" stroke="${g}" />
              <text x="${a.left-7}" y="${(f+3.5).toFixed(1)}" text-anchor="end" fill="${m}" font-size="10">${b(E(r))}</text>`}).join(""),w=p?p.ticks.map(r=>`<text x="${F-a.right+7}" y="${(v(r)+3.5).toFixed(1)}" text-anchor="start" fill="${m}" font-size="10">${b(A(r))}</text>`).join(""):"";let i="";if(B&&e.min<0&&e.max>0){const r=c(0).toFixed(1);i+=`<line x1="${a.left}" y1="${r}" x2="${F-a.right}" y2="${r}" stroke="${m}" stroke-dasharray="4 3" opacity="0.5" />`}if(C){const f=(C.axis==="right"?v:c)(C.value);f>=a.top&&f<=a.top+l&&(i+=`<line x1="${a.left}" y1="${f.toFixed(1)}" x2="${F-a.right}" y2="${f.toFixed(1)}" stroke="${m}" stroke-dasharray="4 3" opacity="0.55" />`,C.label&&(i+=`<text x="${F-a.right-4}" y="${(f-4).toFixed(1)}" text-anchor="end" fill="${m}" font-size="9.5">${b(C.label)}</text>`))}let G="";if($&&Array.isArray($.values)){const r=$.axis==="right"?v:c,f=$.axis==="right"&&p?p:e,q=f.min<0&&f.max>0?0:f.min,N=r(q),O=Math.max(1.5,Math.min(12,n/_.length*.62));G=$.values.map((z,J)=>{if(!S(z))return"";const T=Number(z),H=r(T),Q=Math.min(N,H),st=Math.max(1,Math.abs(H-N)),et=T>=0?$.posColor||"#CFAF70":$.negColor||"#5D9CEC";return`<rect x="${(o[J]-O/2).toFixed(1)}" y="${Q.toFixed(1)}" width="${O.toFixed(1)}" height="${st.toFixed(1)}" fill="${et}" opacity="${$.opacity??.38}" />`}).join("")}const y=(r,f)=>r.map(q=>{const N=(q.values||[]).map((T,H)=>S(T)?[o[H],f(Number(T))]:null),O=vt(N,0);if(!O)return"";let z="";if(q.area){const T=N.filter(Boolean);if(T.length>=2){const H=(a.top+l).toFixed(1);z=`<path d="${`${O} L ${T[T.length-1][0].toFixed(1)} ${H} L ${T[0][0].toFixed(1)} ${H} Z`}" fill="${q.color}" opacity="0.10" />`}}const J=q.dashed?'stroke-dasharray="5 3"':"";return`${z}<path d="${O}" fill="none" stroke="${q.color}" stroke-width="${q.width||2}" ${J} />`}).join(""),Y=[...$?[{label:$.label,color:$.posColor||"#CFAF70",isBar:!0}]:[],...u.map(r=>({label:r.label,color:r.color,dashed:r.dashed})),...L.map(r=>({label:`${r.label}(右)`,color:r.color,dashed:r.dashed}))];let R=a.left;const D=Y.map(r=>{const f=r.isBar?`<rect x="${R}" y="6" width="9" height="8" rx="1" fill="${r.color}" opacity="0.7" />`:`<line x1="${R}" y1="10" x2="${R+11}" y2="10" stroke="${r.color}" stroke-width="2.2" ${r.dashed?'stroke-dasharray="3 2"':""} />`,q=`<text x="${R+15}" y="13.5" fill="${m}" font-size="10">${b(r.label)}</text>`;return R+=Math.max(72,r.label.length*9+28),f+q}).join(""),U=dt(_,6).map(({idx:r,text:f})=>`<text x="${o[r].toFixed(1)}" y="${h-7}" text-anchor="middle" fill="${m}" font-size="10">${b(f)}</text>`).join("");return{html:`
    <svg class="simple-svg" viewBox="0 0 ${F} ${h}" role="img" aria-label="${b(V)}">
      ${D}
      ${t}
      ${w}
      ${i}
      ${G}
      ${y(u,c)}
      ${y(L,v)}
      <line class="crosshair-v" x1="0" y1="${a.top}" x2="0" y2="${a.top+l}" stroke="${m}" stroke-dasharray="3 3" opacity="0" />
      ${U}
    </svg>`,xPos:o}}function I(s,F,h){if(!s)return;const{html:_,xPos:u}=at(F);s.innerHTML=_,u.length&&typeof h=="function"&&pt(s,u,h)}function ht(){const s={macro:null,loaded:!1,loading:!1,liqRange:"3Y",liqOverlay:"SPY",realRange:"3Y",stressMode:"sofr",cnMode:"money",symbolCache:{}};async function F(a){if(s.symbolCache[a])return s.symbolCache[a];const n=await rt(a);return n?.bars?.length&&(s.symbolCache[a]=n.bars),s.symbolCache[a]||null}function h(){const a=document.getElementById("chart-macro-us-liq"),n=document.getElementById("foot-macro-us-liq"),l=document.getElementById("macro-us-liq-strip"),g=s.macro?.series?.us_net_liquidity;if(!a)return;if(!g?.rows?.length){a.innerHTML='<div class="chart-empty">美联储净流动性序列暂缺</div>';return}const m=j(g.rows,s.liqRange),x=m.map(y=>y[0]),e=m.map(y=>y[1]),c=m.map(y=>y[2]),p=m.map(y=>y[3]),v=m.map(y=>y[4]),o=g.latest||{};if(l){const y=[["美联储 SOMA 持仓",S(o.soma_t)?`$${d(o.soma_t,3)}T`:"—"],["财政部 TGA 账户",S(o.tga_b)?`$${d(o.tga_b,1)}B`:"—"],["隔夜逆回购 RRP",S(o.rrp_b)?`$${d(o.rrp_b,1)}B`:"—"],["4周净变化",S(o.delta_4w_b)?`${P(o.delta_4w_b,1)}B`:"—"],["13周净变化",S(o.delta_13w_b)?`${P(o.delta_13w_b,1)}B`:"—"],["3年历史分位",S(o.percentile_3y)?`${d(o.percentile_3y,1)}%`:"—"]];l.innerHTML=y.map(([Y,R])=>`<div class="macro-mini-cell"><span>${b(Y)}</span><strong>${b(R)}</strong></div>`).join("")}const t=M("--s-1","#CFAF70"),w=M("--s-2","#5D9CEC"),i=M("--s-3","#E05A6A"),G=M("--s-4","#24B38A");if(s.liqOverlay==="COMPONENTS")I(a,{W:880,H:270,dates:x,leftSeries:[{label:"美元净流动性 ($T)",values:v,color:t,area:!0,width:2.2},{label:"SOMA 证券持仓 ($T)",values:e,color:w,dashed:!0,width:1.6}],rightSeries:[{label:"TGA 账户 ($B)",values:c,color:i,width:1.7},{label:"ON RRP ($B)",values:p,color:G,width:1.7}],leftFmt:y=>`$${y.toFixed(2)}T`,rightFmt:y=>`$${y.toFixed(0)}B`,ariaLabel:"美联储净流动性与三因子拆解"},y=>`
          <div class="tt-date">${b(x[y])} (周频)</div>
          <div class="tt-row"><span style="color:${t}">净流动性</span><strong>$${d(v[y],3)}T</strong></div>
          <div class="tt-row"><span style="color:${w}">SOMA 持仓</span><span>$${d(e[y],3)}T</span></div>
          <div class="tt-row"><span style="color:${i}">财政部 TGA</span><span>$${d(c[y],1)}B</span></div>
          <div class="tt-row"><span style="color:${G}">隔夜逆回购 RRP</span><span>$${d(p[y],1)}B</span></div>`);else{const y=s.liqOverlay,Y=s.symbolCache[y],R=mt(x,Y),D=y==="GLD"?"黄金 GLD":"标普 SPY",U=y==="GLD"?i:w;I(a,{W:880,H:270,dates:x,leftSeries:[{label:"美元净流动性 ($T)",values:v,color:t,area:!0,width:2.2}],rightSeries:R.some(S)?[{label:D,values:R,color:U,width:1.9}]:[],leftFmt:k=>`$${k.toFixed(2)}T`,rightFmt:k=>`$${k.toFixed(0)}`,ariaLabel:`美元净流动性对比 ${D}`},k=>`
          <div class="tt-date">${b(x[k])} (周频)</div>
          <div class="tt-row"><span style="color:${t}">美元净流动性</span><strong>$${d(v[k],3)}T</strong></div>
          ${S(R[k])?`<div class="tt-row"><span style="color:${U}">${b(D)} 收盘</span><strong>$${d(R[k],2)}</strong></div>`:""}
          <div class="tt-row"><span>SOMA / TGA / RRP</span><span>$${d(e[k],2)}T / $${d(c[k],0)}B / $${d(p[k],1)}B</span></div>`),Y||F(y).then(k=>{k&&s.liqOverlay===y&&s.loaded&&h()})}n&&(n.textContent=`${g.formula} · 截至 ${g.as_of}（TGA 截至 ${o.tga_as_of||"—"}，RRP 截至 ${o.rrp_as_of||"—"}）`)}function _(){const a=document.getElementById("chart-macro-real-yield"),n=document.getElementById("foot-macro-real-yield"),l=s.macro?.series?.us_real_yields;if(!a)return;if(!l?.rows?.length){a.innerHTML='<div class="chart-empty">美国 TIPS 实际利率数据暂缺</div>';return}const g=j(l.rows,s.realRange),m=g.map(t=>t[0]),x=g.map(t=>t[1]),e=g.map(t=>t[2]),c=g.map(t=>t[3]),p=M("--s-3","#E05A6A"),v=M("--s-1","#CFAF70"),o=M("--s-2","#5D9CEC");if(I(a,{W:580,H:250,dates:m,leftSeries:[{label:"10Y 实际利率 (TIPS)",values:x,color:p,width:2.1},{label:"10Y 通胀预期 (Breakeven)",values:c,color:v,width:1.9},{label:"10Y 名义美债",values:e,color:o,dashed:!0,width:1.4}],leftFmt:t=>`${t.toFixed(2)}%`,zeroLine:!0,ariaLabel:"美国 10Y 实际利率与通胀预期走势"},t=>`
        <div class="tt-date">${b(m[t])} (日频)</div>
        <div class="tt-row"><span style="color:${p}">10Y 实际利率</span><strong>${d(x[t],2,"%")}</strong></div>
        <div class="tt-row"><span style="color:${v}">10Y 通胀预期</span><strong>${d(c[t],2,"%")}</strong></div>
        <div class="tt-row"><span style="color:${o}">10Y 名义收益率</span><span>${d(e[t],2,"%")}</span></div>`),n){const t=l.latest||{};n.textContent=`${l.formula} · 截至 ${l.as_of} · 实际利率 3 年分位 ${d(t.real_10y_pct_3y,1,"%")}`}}function u(){const a=document.getElementById("chart-macro-stress"),n=document.getElementById("foot-macro-stress");if(!a)return;const l=M("--s-1","#CFAF70"),g=M("--s-2","#5D9CEC"),m=M("--s-3","#E05A6A"),x=M("--s-4","#24B38A");if(s.stressMode==="sofr"){const e=s.macro?.series?.us_funding;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">SOFR / EFFR 资金利差暂缺</div>';return}const c=j(e.rows,"3Y"),p=c.map(i=>i[0]),v=c.map(i=>i[1]),o=c.map(i=>i[2]),t=c.map(i=>i[3]),w=c.map(i=>i[4]);I(a,{W:580,H:250,dates:p,bars:{label:"SOFR−EFFR (bp)",values:t,posColor:m,negColor:x,axis:"left",opacity:.55},leftSeries:[{label:"SOFR−EFFR 利差",values:t,color:l,width:1.5}],rightSeries:[{label:"SOFR 利率(%)",values:v,color:g,dashed:!0,width:1.5}],leftFmt:i=>`${i.toFixed(0)}bp`,rightFmt:i=>`${i.toFixed(2)}%`,zeroLine:!0,ariaLabel:"SOFR 减 EFFR 美元隔夜资金利差"},i=>`
          <div class="tt-date">${b(p[i])} (日频)</div>
          <div class="tt-row"><span style="color:${l}">SOFR − EFFR</span><strong>${P(t[i],1," bp")}</strong></div>
          <div class="tt-row"><span style="color:${g}">SOFR / EFFR</span><span>${d(v[i],2,"%")} / ${d(o[i],2,"%")}</span></div>
          ${S(w[i])?`<div class="tt-row"><span>SOFR 日成交额</span><span>$${d(w[i],0)}B</span></div>`:""}`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 近 20 日峰值 ${P(e.latest?.max_spread_20d_bp,1," bp")}`)}else if(s.stressMode==="credit"){const e=s.macro?.series?.us_credit_ratio;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">高收益信用偏好比暂缺</div>';return}const c=j(e.rows,"3Y"),p=c.map(w=>w[0]),v=c.map(w=>w[1]),o=c.map(w=>w[2]),t=c.map(w=>w[3]);I(a,{W:580,H:250,dates:p,leftSeries:[{label:"HYG / IEF 信用偏好比",values:t,color:x,area:!0,width:2}],leftFmt:w=>w.toFixed(3),ariaLabel:"美国高收益信用偏好比 HYG 除以 IEF"},w=>`
          <div class="tt-date">${b(p[w])} (日频)</div>
          <div class="tt-row"><span style="color:${x}">HYG / IEF 比值</span><strong>${d(t[w],4)}</strong></div>
          <div class="tt-row"><span>HYG / IEF 收盘</span><span>$${d(v[w],2)} / $${d(o[w],2)}</span></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 3 年分位 ${d(e.latest?.percentile_3y,1,"%")}`)}else{const e=s.macro?.series?.jp_carry;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">USD/JPY 日元套息数据暂缺</div>';return}const c=j(e.rows,"3Y"),p=c.map(t=>t[0]),v=c.map(t=>t[1]),o=c.map(t=>t[2]);I(a,{W:580,H:250,dates:p,leftSeries:[{label:"USD/JPY 汇率",values:v,color:g,width:2}],rightSeries:[{label:"20日年化波动(%)",values:o,color:m,dashed:!0,width:1.5}],leftFmt:t=>t.toFixed(1),rightFmt:t=>`${t.toFixed(1)}%`,ariaLabel:"USD/JPY 汇率与 20 日年化波动率"},t=>`
          <div class="tt-date">${b(p[t])} (日频)</div>
          <div class="tt-row"><span style="color:${g}">USD/JPY</span><strong>${d(v[t],2)}</strong></div>
          <div class="tt-row"><span style="color:${m}">20日年化波动</span><strong>${d(o[t],2,"%")}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 3 年汇率分位 ${d(e.latest?.percentile_3y,1,"%")}`)}}function L(){const a=document.getElementById("chart-macro-cn-money"),n=document.getElementById("foot-macro-cn-money");if(!a)return;const l=M("--s-1","#CFAF70"),g=M("--s-2","#5D9CEC"),m=M("--s-3","#E05A6A"),x=M("--s-4","#24B38A");if(s.cnMode==="money"){const e=s.macro?.series?.cn_money_supply;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">中国 M1/M2 数据暂缺</div>';return}const c=e.rows.map(t=>t[0]),p=e.rows.map(t=>t[1]),v=e.rows.map(t=>t[2]),o=e.rows.map(t=>t[3]);I(a,{W:580,H:250,dates:c,bars:{label:"M1−M2 剪刀差",values:o,posColor:m,negColor:g,axis:"left",opacity:.34},leftSeries:[{label:"M2 同比(%)",values:p,color:l,width:2},{label:"M1 同比(%)",values:v,color:m,width:2}],leftFmt:t=>`${t.toFixed(1)}%`,zeroLine:!0,ariaLabel:"中国 M1 与 M2 同比增速及剪刀差"},t=>`
          <div class="tt-date">${b(c[t].slice(0,7))} (月频)</div>
          <div class="tt-row"><span style="color:${m}">M1 同比</span><strong>${d(v[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${l}">M2 同比</span><strong>${d(p[t],2,"%")}</strong></div>
          <div class="tt-row"><span>M1 − M2 剪刀差</span><strong>${P(o[t],2," pp")}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.latest?.month_label||e.as_of} · M2 存量 ${d(e.latest?.m2_trillion_cny,1)} 万亿元`)}else if(s.cnMode==="lpr"){const e=s.macro?.series?.cn_lpr;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">中国 LPR 利率数据暂缺</div>';return}const c=e.rows.map(o=>o[0]),p=e.rows.map(o=>o[1]),v=e.rows.map(o=>o[2]);I(a,{W:580,H:250,dates:c,leftSeries:[{label:"5年期以上 LPR",values:v,color:m,width:2.2},{label:"1年期 LPR",values:p,color:g,width:2.2}],leftFmt:o=>`${o.toFixed(2)}%`,ariaLabel:"中国 1 年期与 5 年期以上 LPR 走势"},o=>`
          <div class="tt-date">${b(c[o])} (月频)</div>
          <div class="tt-row"><span style="color:${g}">1年期 LPR</span><strong>${d(p[o],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${m}">5年期以上 LPR</span><strong>${d(v[o],2,"%")}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.as_of} · 近 1 年变动 1Y ${P(e.latest?.lpr_1y_chg_1y_bp,0,"bp")} / 5Y ${P(e.latest?.lpr_5y_chg_1y_bp,0,"bp")}`)}else if(s.cnMode==="inf"){const e=s.macro?.series?.cn_inflation_pmi;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">中国 CPI/PPI/PMI 数据暂缺</div>';return}const c=e.rows.map(t=>t[0]),p=e.rows.map(t=>t[1]),v=e.rows.map(t=>t[2]),o=e.rows.map(t=>t[3]);I(a,{W:580,H:250,dates:c,leftSeries:[{label:"CPI 同比(%)",values:p,color:l,width:2},{label:"PPI 同比(%)",values:v,color:m,width:1.9}],rightSeries:[{label:"制造业 PMI",values:o,color:g,dashed:!0,width:1.7}],leftFmt:t=>`${t.toFixed(1)}%`,rightFmt:t=>t.toFixed(1),zeroLine:!0,refLine:{value:50,label:"PMI 50 荣枯线",axis:"right"},ariaLabel:"中国 CPI、PPI 同比与制造业 PMI"},t=>`
          <div class="tt-date">${b(c[t].slice(0,7))} (月频)</div>
          <div class="tt-row"><span style="color:${l}">CPI 同比</span><strong>${P(p[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${m}">PPI 同比</span><strong>${P(v[t],2,"%")}</strong></div>
          <div class="tt-row"><span style="color:${g}">制造业 PMI</span><strong>${d(o[t],1)}</strong></div>`),n&&(n.textContent=`${e.formula} · 截至 ${e.latest?.month_label||e.as_of}`)}else{const e=s.macro?.series?.cn_margin,c=s.macro?.series?.cn_shibor;if(!e?.rows?.length){a.innerHTML='<div class="chart-empty">A 股两融余额与 SHIBOR 数据暂缺</div>';return}const p=e.rows.map(i=>i[0]),v=e.rows.map(i=>S(i[1])?Number(i[1])/1e4:null),o=e.rows.map(i=>i[2]),t=new Map((c?.rows||[]).map(i=>[i[0],i[1]])),w=p.map(i=>t.get(i)??null);I(a,{W:580,H:250,dates:p,leftSeries:[{label:"沪深融资余额(万亿)",values:v,color:l,area:!0,width:2}],rightSeries:w.some(S)?[{label:"SHIBOR 隔夜(%)",values:w,color:x,dashed:!0,width:1.5}]:[],leftFmt:i=>`${i.toFixed(2)}万亿`,rightFmt:i=>`${i.toFixed(2)}%`,ariaLabel:"A 股沪深两融余额与 SHIBOR 隔夜利率"},i=>`
          <div class="tt-date">${b(p[i])} (日频)</div>
          <div class="tt-row"><span style="color:${l}">融资余额</span><strong>${d(v[i],3)} 万亿元</strong></div>
          <div class="tt-row"><span>占流通市值比</span><span>${d(o[i],2,"%")}</span></div>
          ${S(w[i])?`<div class="tt-row"><span style="color:${x}">SHIBOR O/N</span><span>${d(w[i],3,"%")}</span></div>`:""}`),n&&(n.textContent=`${e.formula} · 两融截至 ${e.as_of}（近 20 日 ${P(e.latest?.chg_20d_yi,1," 亿")}）· SHIBOR 截至 ${c?.as_of||"—"}`)}}function $(){const a=document.getElementById("chart-macro-cn-reserves"),n=document.getElementById("foot-macro-cn-reserves"),l=s.macro?.series?.cn_reserves;if(!a)return;if(!l?.rows?.length){a.innerHTML='<div class="chart-empty">中国官方黄金与外汇储备数据暂缺</div>';return}const g=l.rows.map(t=>t[0]),m=l.rows.map(t=>t[1]),x=l.rows.map(t=>t[2]),e=l.rows.map(t=>t[3]),c=l.rows.map(t=>t[4]),p=l.rows.map(t=>t[6]),v=M("--s-1","#CFAF70"),o=M("--s-2","#5D9CEC");if(I(a,{W:580,H:250,dates:g,bars:{label:"黄金储备估值(亿美元)",values:m,posColor:v,negColor:v,axis:"left",opacity:.42},leftSeries:[{label:"黄金储备估值",values:m,color:v,width:1.6}],rightSeries:[{label:"占外储+黄金比重(%)",values:e,color:o,width:2.2}],leftFmt:t=>`$${t.toFixed(0)}亿`,rightFmt:t=>`${t.toFixed(1)}%`,ariaLabel:"中国央行官方黄金储备估值及外储占比"},t=>`
        <div class="tt-date">${b(g[t].slice(0,7))} (月频)</div>
        <div class="tt-row"><span style="color:${v}">官方黄金储备估值</span><strong>$${d(m[t],2)} 亿</strong></div>
        <div class="tt-row"><span style="color:${o}">黄金占总储备比重</span><strong>${d(e[t],2,"%")}</strong></div>
        <div class="tt-row"><span>国家外汇储备</span><span>$${d(x[t],2)} 亿</span></div>
        <div class="tt-row"><span>单月估值变动 / 同比</span><span>${P(p[t],1," 亿")} / ${P(c[t],1,"%")}</span></div>`),n){const t=l.latest||{};n.textContent=`${l.formula} · 截至 ${t.month_label||l.as_of} · 近 1 年占比变动 ${P(t.gold_share_chg_1y_pp,2," pp")}`}}function E(){const a=document.getElementById("macro-kpi-grid"),n=document.getElementById("macro-sources-list"),l=document.getElementById("macro-coverage-badge"),g=document.getElementById("macro-header-sub");if(s.macro){if(a&&(a.innerHTML=K(s.macro)),n&&(n.innerHTML=tt(s.macro)),l){const m=s.macro.coverage||{},x=s.macro.status==="ok"?"ok":s.macro.status==="missing"?"err":"warn";l.className=`badge badge-${x}`,l.textContent=`${m.ok||0}/${m.total||0} 项已更新`}g&&(g.textContent=`更新于 ${ot(s.macro.updated_at)}`),h(),_(),u(),L(),$()}}function A(){document.querySelectorAll("[data-macro-liq-range]").forEach(a=>{a.addEventListener("click",()=>{s.liqRange=a.dataset.macroLiqRange,document.querySelectorAll("[data-macro-liq-range]").forEach(n=>n.classList.toggle("active",n===a)),h()})}),document.querySelectorAll("[data-macro-liq-ov]").forEach(a=>{a.addEventListener("click",()=>{s.liqOverlay=a.dataset.macroLiqOv,document.querySelectorAll("[data-macro-liq-ov]").forEach(n=>n.classList.toggle("active",n===a)),h()})}),document.querySelectorAll("[data-macro-real-range]").forEach(a=>{a.addEventListener("click",()=>{s.realRange=a.dataset.macroRealRange,document.querySelectorAll("[data-macro-real-range]").forEach(n=>n.classList.toggle("active",n===a)),_()})}),document.querySelectorAll("[data-macro-stress]").forEach(a=>{a.addEventListener("click",()=>{s.stressMode=a.dataset.macroStress,document.querySelectorAll("[data-macro-stress]").forEach(n=>n.classList.toggle("active",n===a)),u()})}),document.querySelectorAll("[data-macro-cn]").forEach(a=>{a.addEventListener("click",()=>{s.cnMode=a.dataset.macroCn,document.querySelectorAll("[data-macro-cn]").forEach(n=>n.classList.toggle("active",n===a)),L()})}),document.getElementById("btn-export-macro-liq-csv")?.addEventListener("click",()=>{const a=s.macro?.series?.us_net_liquidity;a?.rows?.length&&ut("us-net-liquidity.csv",["日期","美联储SOMA持仓($T)","财政部TGA($B)","隔夜逆回购RRP($B)","美元净流动性($T)"],a.rows.map(n=>[n[0],n[1],n[2],n[3],n[4]]))}),document.getElementById("btn-export-macro-liq-png")?.addEventListener("click",()=>{ct(document.getElementById("chart-macro-us-liq"),"us-net-liquidity.png")})}A();let B=0;async function C(a=!1){if(s.loading)return;if(s.loaded&&!a){E();return}s.loading=!0;const n=++B,l=document.getElementById("macro-kpi-grid");l&&!s.macro&&(l.innerHTML='<div class="chart-empty" style="grid-column:1/-1">正在按需加载全球宏观流动性官方数据...</div>');try{const g=await nt();if(n!==B)return;g?(s.macro=g,s.loaded=!0,E()):l&&(l.innerHTML='<div class="chart-empty" style="grid-column:1/-1">宏观流动性快照暂不可用，请点击顶部“刷新”重试。</div>')}finally{n===B&&(s.loading=!1)}}function V(){B+=1,s.loading=!1,s.loaded=!1,s.macro=null,s.symbolCache={}}function W(){s.loaded&&s.macro&&E()}return{activate:C,reset:V,redrawTheme:W,getSnapshot:()=>s.macro}}{const s=document.querySelector("#panel-macro[data-deferred]");s&&(s.innerHTML=`<div class="panel-header anchor-sec" id="macro-intro">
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
</div>`,s.removeAttribute("data-deferred"))}export{at as buildMacroChartSvg,K as buildMacroKpisHtml,tt as buildMacroSourcesHtml,ht as initMacroView};
