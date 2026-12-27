import{D as Z,e as o,f as A,a as z,i as L,v as N,c as O}from"./opening-a4xEWcXw.js";import{e as tt,a as et,b as ot,h as at,c as G,s as nt}from"../main-CHLFAQ3b.js";import{buildMacroChartSvg as st}from"./macroView-B1aOcQV0.js";import{c as b}from"./wealthContext-Coj5nozB.js";import"./studio-panel-styles-DVHm3VNK.js";import"./wealthOs-Th9I156C.js";function k(t){if(!L(t))return"—";const p=Number(t),c=Math.abs(p),r=p>0?"+":p<0?"−":"";return c>=1e6?`${r}${(c/1e6).toFixed(2)}M`:c>=1e3?`${r}${(c/1e3).toFixed(1)}K`:`${r}${Math.round(c)}`}function D(t){const p=Array.isArray(t)?t:[];return p.length?p.map(c=>`
      <div class="res-card">
        <div class="res-top">
          <span class="res-dim">${o(c.dim)}</span>
          ${O(c.state,c.level)}
        </div>
        <div class="res-val">${o(c.metric)}</div>
        <div class="muted res-sub">${o(c.source||"")} · ${o(c.as_of||"—")}</div>
      </div>`).join(""):'<div class="chart-empty" style="grid-column:1/-1">三维资金共振数据暂缺</div>'}function P(t,p){const c=t?.contracts||[];return c.length?c.map(r=>{const e=r.latest||{},m=Math.max(0,Math.min(100,Number(e.percentile_3y??50)));return`
        <button type="button" class="cot-card ${r.id===p?"active":""}" data-cot-id="${o(r.id)}" aria-pressed="${r.id===p}">
          <div class="cot-card-top">
            <div>
              <strong>${o(r.name)}</strong>
              <span class="cell-code">${o(r.exchange)} · ${o(r.report_type)}</span>
            </div>
            ${O(e.zone_label,e.zone_level)}
          </div>
          <div class="cot-card-mid">
            <span class="cot-net ${N(e.primary_net)}">${o(k(e.primary_net))}</span>
            <span class="cot-oi">${A(e.net_oi_pct,1,"% OI")}</span>
          </div>
          <div class="mini-spectrum"><span class="mini-spectrum-pin" style="left:${m.toFixed(1)}%"></span></div>
          <div class="cot-card-foot muted">
            <span>${o(r.primary_label)} · 3年分位 ${L(e.percentile_3y)?`${Number(e.percentile_3y).toFixed(0)}%`:"—"}</span>
            <span>周变动 ${o(k(e.chg_1w))}</span>
          </div>
        </button>`}).join(""):'<div class="chart-empty" style="grid-column:1/-1">CFTC 官方期货持仓报告暂缺</div>'}function Y(t){const p=t?.trajectory||[];if(p.length<3)return{html:'<div class="chart-empty">暂无足够宏观历史点位绘制四象限轨迹</div>',points:[]};const c=560,r=340,e={top:28,right:24,bottom:42,left:54},m=c-e.left-e.right,h=r-e.top-e.bottom,q=p.map(n=>Number(n.x)).concat([t.x_anchor]),T=p.map(n=>Number(n.y)).concat([t.y_anchor]),E=G(Math.min(...q),Math.max(...q),5),a=G(Math.min(...T),Math.max(...T),5),i=n=>e.left+(n-E.min)/Math.max(1e-6,E.max-E.min)*m,l=n=>e.top+h-(n-a.min)/Math.max(1e-6,a.max-a.min)*h,s=i(t.x_anchor),u=l(t.y_anchor),C=b("--grid","rgba(132,142,156,0.16)"),g=b("--text-sec","#848E9C"),$=b("--panel","#10151E"),v=b("--s-1","#CFAF70"),f=b("--s-2","#5D9CEC"),_=b("--s-3","#E05A6A"),w=b("--s-4","#24B38A"),F=Object.fromEntries((t.quadrants||[]).map(n=>[n.id,n])),M=`
    <rect x="${s.toFixed(1)}" y="${e.top}" width="${Math.max(0,c-e.right-s).toFixed(1)}" height="${Math.max(0,u-e.top).toFixed(1)}" fill="${_}" opacity="0.06" />
    <rect x="${e.left}" y="${e.top}" width="${Math.max(0,s-e.left).toFixed(1)}" height="${Math.max(0,u-e.top).toFixed(1)}" fill="${v}" opacity="0.06" />
    <rect x="${e.left}" y="${u.toFixed(1)}" width="${Math.max(0,s-e.left).toFixed(1)}" height="${Math.max(0,e.top+h-u).toFixed(1)}" fill="${f}" opacity="0.06" />
    <rect x="${s.toFixed(1)}" y="${u.toFixed(1)}" width="${Math.max(0,c-e.right-s).toFixed(1)}" height="${Math.max(0,e.top+h-u).toFixed(1)}" fill="${w}" opacity="0.06" />
  `,Q=E.ticks.map(n=>{const x=i(n);return`<line x1="${x.toFixed(1)}" y1="${e.top}" x2="${x.toFixed(1)}" y2="${e.top+h}" stroke="${C}" />
              <text x="${x.toFixed(1)}" y="${e.top+h+15}" text-anchor="middle" fill="${g}" font-size="10">${n.toFixed(1)}</text>`}).join(""),B=a.ticks.map(n=>{const x=l(n);return`<line x1="${e.left}" y1="${x.toFixed(1)}" x2="${c-e.right}" y2="${x.toFixed(1)}" stroke="${C}" />
              <text x="${e.left-8}" y="${(x+3.5).toFixed(1)}" text-anchor="end" fill="${g}" font-size="10">${n.toFixed(1)}</text>`}).join(""),d=`
    <line x1="${s.toFixed(1)}" y1="${e.top}" x2="${s.toFixed(1)}" y2="${e.top+h}" stroke="${g}" stroke-dasharray="5 3" opacity="0.7" />
    <line x1="${e.left}" y1="${u.toFixed(1)}" x2="${c-e.right}" y2="${u.toFixed(1)}" stroke="${g}" stroke-dasharray="5 3" opacity="0.7" />
  `,W=`
    <text x="${c-e.right-6}" y="${e.top+14}" text-anchor="end" fill="${_}" font-size="10.5" font-weight="600">Q1 ${o(F.Q1?.short||"")}</text>
    <text x="${e.left+6}" y="${e.top+14}" text-anchor="start" fill="${v}" font-size="10.5" font-weight="600">Q2 ${o(F.Q2?.short||"")}</text>
    <text x="${e.left+6}" y="${e.top+h-8}" text-anchor="start" fill="${f}" font-size="10.5" font-weight="600">Q3 ${o(F.Q3?.short||"")}</text>
    <text x="${c-e.right-6}" y="${e.top+h-8}" text-anchor="end" fill="${w}" font-size="10.5" font-weight="600">Q4 ${o(F.Q4?.short||"")}</text>
  `,y=p.map((n,x)=>({...n,px:i(n.x),py:l(n.y),idx:x})),R=[];for(let n=1;n<y.length;n++){const x=n/(y.length-1),H=(.22+x*.72).toFixed(2),I=(1.1+x*1.4).toFixed(2),S=x>.75?v:f;R.push(`<line x1="${y[n-1].px.toFixed(1)}" y1="${y[n-1].py.toFixed(1)}" x2="${y[n].px.toFixed(1)}" y2="${y[n].py.toFixed(1)}" stroke="${S}" stroke-width="${I}" opacity="${H}" />`)}const j=new Set,K=y.map((n,x)=>{const H=x===y.length-1,I=n.month.slice(0,4);let S="";if(j.has(I)||(j.add(I),S=`<text x="${(n.px+5).toFixed(1)}" y="${(n.py-5).toFixed(1)}" fill="${g}" font-size="9.5" font-weight="600">${o(I)}</text>`),H)return`
          <circle cx="${n.px.toFixed(1)}" cy="${n.py.toFixed(1)}" r="9" fill="${v}" opacity="0.22" />
          <circle class="phase-dot" data-pidx="${x}" cx="${n.px.toFixed(1)}" cy="${n.py.toFixed(1)}" r="4.8" fill="${v}" stroke="${$}" stroke-width="1.5" />
          <text x="${(n.px-6).toFixed(1)}" y="${(n.py-10).toFixed(1)}" text-anchor="end" fill="${v}" font-size="10.5" font-weight="700">当前 ${o(n.month)}</text>`;const J=x>y.length-12?3:2.2,X=x>y.length-12?v:f;return`${S}<circle class="phase-dot" data-pidx="${x}" cx="${n.px.toFixed(1)}" cy="${n.py.toFixed(1)}" r="${J}" fill="${X}" opacity="${(.35+x/y.length*.6).toFixed(2)}" />`}).join(""),U=`
    <text x="${(e.left+m/2).toFixed(1)}" y="${r-7}" text-anchor="middle" fill="${g}" font-size="10.5">${o(t.x_label)}（虚线锚点 ${t.x_anchor}）</text>
    <text x="14" y="${(e.top+h/2).toFixed(1)}" text-anchor="middle" fill="${g}" font-size="10.5" transform="rotate(-90 14 ${(e.top+h/2).toFixed(1)})">${o(t.y_label)}</text>
  `;return{html:`
    <svg class="regime-svg" viewBox="0 0 ${c} ${r}" role="img" aria-label="${o(t.title)}">
      ${M}
      ${Q}
      ${B}
      ${d}
      ${W}
      ${R.join("")}
      ${K}
      ${U}
    </svg>`,points:y}}function V(t,p){const c=t?.quadrants||[],r=c.find(m=>m.id===p)||c[0];if(!r)return'<div class="chart-empty">暂无历史象限统计</div>';const e=(r.assets||[]).map(m=>`
      <tr>
        <td><a class="regime-asset-link" href="#/symbol/${encodeURIComponent(m.id)}">${o(m.label)}</a></td>
        <td class="num">${o(String(m.months))} 月</td>
        <td class="num ${N(m.ann_ret_pct)}"><strong>${L(m.ann_ret_pct)?A(m.ann_ret_pct,1,"%"):"—"}</strong></td>
        <td class="num ${N(m.cum_ret_pct)}">${L(m.cum_ret_pct)?A(m.cum_ret_pct,1,"%"):"—"}</td>
        <td class="num">${L(m.win_rate_pct)?`${Number(m.win_rate_pct).toFixed(0)}%`:"—"}</td>
      </tr>`).join("");return`
    <div class="regime-quad-head">
      <div>
        <strong>${o(r.id)} · ${o(r.name)}</strong>
        <div class="muted">${o(r.desc)} · 近 5 年共出现 <b>${r.months}</b> 个月（${o(r.sample_range)}）</div>
      </div>
    </div>
    <div class="table-scroll">
      <table class="market-table regime-table">
        <thead>
          <tr>
            <th>代表资产</th>
            <th class="num">样本月</th>
            <th class="num">折年均值</th>
            <th class="num">象限累计</th>
            <th class="num">正收益月占比</th>
          </tr>
        </thead>
        <tbody>${e}</tbody>
      </table>
    </div>`}function it(){const t={data:null,loaded:!1,loading:!1,activeCotId:"GOLD",cotRange:"3Y",regimeMarket:"us",activeQuad:null};function p(){const a=document.getElementById("chart-v7-cot"),i=document.getElementById("foot-v7-cot"),l=t.data?.cot?.contracts||[],s=l.find(d=>d.id===t.activeCotId)||l[0];if(!a||!s)return;t.activeCotId=s.id;const u=t.cotRange==="1Y"?s.rows.slice(-53):t.cotRange==="3Y"?s.rows.slice(-156):s.rows,C=u.map(d=>d[0]),g=u.map(d=>d[1]),$=u.map(d=>d[2]),v=u.map(d=>d[3]),f=u.map(d=>d[4]),_=b("--s-1","#CFAF70"),w=b("--s-2","#5D9CEC"),F=b("--s-3","#E05A6A"),M=b("--s-4","#24B38A"),{html:Q,xPos:B}=st({W:880,H:255,dates:C,bars:{label:s.primary_label,values:g,posColor:F,negColor:M,axis:"left",opacity:.42},leftSeries:[{label:s.primary_label,values:g,color:_,width:2},{label:s.secondary_label,values:$,color:w,dashed:!0,width:1.6}],rightSeries:[{label:"净持仓/OI(%)",values:f,color:F,width:1.5}],leftFmt:d=>k(d),rightFmt:d=>`${d.toFixed(0)}%`,zeroLine:!0,ariaLabel:`${s.name} CFTC 机构净持仓走势`});if(a.innerHTML=Q,B.length&&ot(a,B,d=>`
        <div class="tt-date">${o(C[d])} · ${o(s.name)}</div>
        <div class="tt-row"><span style="color:${_}">${o(s.primary_label)}</span><strong>${o(k(g[d]))} 手 (${A(f[d],2,"% OI")})</strong></div>
        <div class="tt-row"><span style="color:${w}">${o(s.secondary_label)}</span><span>${o(k($[d]))} 手</span></div>
        <div class="tt-row"><span>总持仓量 Open Interest</span><span>${z(v[d],0)} 手</span></div>`),i){const d=s.latest||{};i.innerHTML=`${o(s.name)}（CFTC ${o(s.code)} · ${o(s.report_type)}）· 截至 ${o(s.as_of)} · 4周净变动 ${o(k(d.chg_4w))} 手 · <a href="${o(t.data.cot.verify_url||"https://www.cftc.gov/")}" target="_blank" rel="noopener noreferrer">CFTC 官网核验 &#8599;</a>`}}function c(){const a=document.getElementById("v7-cot-grid"),i=document.getElementById("v7-cot-badge"),l=t.data?.cot;if(!(!a||!l)){if(!l.contracts?.some(s=>s.id===t.activeCotId)&&l.contracts?.[0]&&(t.activeCotId=l.contracts[0].id),a.innerHTML=P(l,t.activeCotId),a.querySelectorAll("[data-cot-id]").forEach(s=>{s.addEventListener("click",()=>{t.activeCotId=s.dataset.cotId,c()})}),i){const s=l.coverage||{},u=l.status==="ok"?"ok":l.status==="missing"?"err":"warn";i.className=`badge badge-${u}`,i.textContent=`CFTC 周频 ${s.ok||0}/${s.total||0} 合约 · 截至 ${l.as_of||"—"}`}p()}}function r(){const a=t.data?.regimes?.[t.regimeMarket],i=document.getElementById("chart-v7-regime"),l=document.getElementById("v7-regime-quad-tabs"),s=document.getElementById("v7-regime-table"),u=document.getElementById("v7-regime-current");if(!a||!i)return;(!t.activeQuad||!a.quadrants?.some($=>$.id===t.activeQuad))&&(t.activeQuad=a.current?.q||"Q1"),u&&a.current&&(u.textContent=`当前位置 (${a.current.month})：${a.current.q} ${a.current.short}`);const{html:C,points:g}=Y(a);i.innerHTML=C,i.querySelectorAll(".phase-dot").forEach($=>{const v=Number($.dataset.pidx),f=g[v];if(!f)return;const _=w=>{const F=(a.quadrants||[]).find(M=>M.id===f.q);nt(w,`
          <div class="tt-date">${o(f.month)} · ${o(f.q)} ${o(F?.short||"")}</div>
          <div class="tt-row"><span>${o(a.x_label)}</span><strong>${z(f.x,2)}</strong></div>
          <div class="tt-row"><span>${o(a.y_label)}</span><strong>${z(f.y,2)}</strong></div>`)};$.addEventListener("mouseenter",_),$.addEventListener("mousemove",_),$.addEventListener("mouseleave",at),$.addEventListener("click",()=>{t.activeQuad=f.q,r()})}),l&&(l.innerHTML=(a.quadrants||[]).map($=>`<button type="button" class="chip ${$.id===t.activeQuad?"active":""}" data-rq="${o($.id)}">${o($.id)} ${o($.short)} (${$.months}月)</button>`).join(""),l.querySelectorAll("[data-rq]").forEach($=>{$.addEventListener("click",()=>{t.activeQuad=$.dataset.rq,r()})})),s&&(s.innerHTML=V(a,t.activeQuad))}function e(){if(!t.data)return;const a=document.getElementById("v7-resonance-grid");a&&(a.innerHTML=D(t.data.resonance)),c(),r()}function m(){document.querySelectorAll("[data-cot-range]").forEach(a=>{a.addEventListener("click",()=>{t.cotRange=a.dataset.cotRange,document.querySelectorAll("[data-cot-range]").forEach(i=>i.classList.toggle("active",i===a)),p()})}),document.querySelectorAll("[data-regime-mkt]").forEach(a=>{a.addEventListener("click",()=>{t.regimeMarket=a.dataset.regimeMkt,t.activeQuad=null,document.querySelectorAll("[data-regime-mkt]").forEach(i=>i.classList.toggle("active",i===a)),r()})}),document.getElementById("btn-export-cot-csv")?.addEventListener("click",()=>{const a=(t.data?.cot?.contracts||[]).find(i=>i.id===t.activeCotId);a?.rows?.length&&tt(`cftc-cot-${a.id.toLowerCase()}.csv`,["日期",a.primary_label,a.secondary_label,"总持仓量(OI)","净持仓占OI(%)"],a.rows.map(i=>[i[0],i[1],i[2],i[3],i[4]]))}),document.getElementById("btn-export-cot-png")?.addEventListener("click",()=>{et(document.getElementById("chart-v7-cot"),`cftc-cot-${(t.activeCotId||"gold").toLowerCase()}.png`)})}m();let h=0;async function q(a=!1){if(t.loading)return;if(t.loaded&&!a){e();return}t.loading=!0;const i=++h;try{const l=await Z();if(i!==h)return;l&&(t.data=l,t.loaded=!0,e())}finally{i===h&&(t.loading=!1)}}function T(){h+=1,t.loading=!1,t.loaded=!1,t.data=null}function E(){t.loaded&&t.data&&e()}return{activate:q,reset:T,redrawTheme:E}}export{P as buildCotCardsHtml,Y as buildRegimePhaseSvg,V as buildRegimeTableHtml,D as buildResonanceHtml,it as initRegimeCotView};
