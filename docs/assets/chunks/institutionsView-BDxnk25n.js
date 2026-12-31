import{E as W,e as a,f as C,a as _,v as G}from"./opening-8E2xea0i.js";function I(c){const l=c?.items||[];if(!l.length)return'<div class="chart-empty">暂无跨境 QDII 折溢价监控快照（将在下一次云端同步后自动补全）</div>';const m={high:"badge-err",warn:"badge-warn",low:"badge-ok",ok:"badge-neutral",neutral:"badge-neutral"};return`<div class="table-wrap">
    <table class="data-table compact-table">
      <thead>
        <tr>
          <th>跨境 QDII / 黄金 ETF</th>
          <th class="num">二级市场价</th>
          <th class="num">官方单位净值 (NAV)</th>
          <th class="num">净值滞后</th>
          <th class="num">实时折溢价</th>
          <th class="num">近1年溢价分位</th>
          <th>状态核验</th>
          <th class="num">雷达</th>
        </tr>
      </thead>
      <tbody>${l.map(t=>{const o=m[t.status_level]||"badge-neutral",r=t.premium_pct!=null?C(t.premium_pct,2,"%"):"—",d=t.premium_pct!=null?t.premium_pct>=2?"val-down":t.premium_pct<=-1?"val-up":"":"",p=t.nav_lag_days!=null?`T+${t.nav_lag_days}日`:"—",b=t.premium_pct_1y!=null?`${t.premium_pct_1y.toFixed(0)}%`:"—";return`<tr class="${t.status_level==="high"?"v13-prem-high":""}">
        <td>
          <a class="row-link" href="#/symbol/${encodeURIComponent(t.id)}"><strong>${a(t.name)}</strong></a>
          <span class="cell-code">${a(t.id)}</span>
          <div class="muted" style="font-size:11px">${a(t.market_ref||"")}</div>
        </td>
        <td class="num mono">${t.price!=null?_(t.price,3):"—"}</td>
        <td class="num mono">${t.nav!=null?_(t.nav,4):"—"} <small class="muted">(${a((t.nav_as_of||"").slice(5))})</small></td>
        <td class="num"><span class="muted">${a(p)}</span></td>
        <td class="num mono ${d}"><strong>${r}</strong></td>
        <td class="num mono">${b}</td>
        <td><span class="badge ${o}">${a(t.status_label||"—")}</span></td>
        <td class="num"><a class="ctrl-btn btn-xs" href="#/tab/radar?sym=${encodeURIComponent(t.id)}">观察位</a></td>
      </tr>`}).join("")}</tbody>
    </table>
  </div>`}function M(c){const l=Array.isArray(c)?c.filter(e=>e&&(Number.isFinite(Number(e.equity_b))||Number.isFinite(Number(e.total_cash_tbills_b)))):[];if(l.length<2)return'<div class="chart-empty">暂无伯克希尔季度资产负债表 XBRL 序列（SEC EDGAR 同步后显示）</div>';const m=l.some(e=>Number(e.equity_b)>0),s=720,t=228,o=54,r=52,d=26,p=34,b=s-o-r,$=t-d-p,y=l.map(e=>Number(m?e.equity_b:e.total_cash_tbills_b)||0),g=l.map(e=>{const u=m?e.equity_assets_pct:e.cash_assets_pct;return Number.isFinite(Number(u))?Number(u):null}),F=Math.max(...y,100)*1.12,n=g.filter(e=>e!=null),h=n.length?Math.max(...n,25)*1.15:40,i=n.length?Math.max(0,Math.min(...n)*.85):0,q=b/l.length,w=Math.max(8,Math.min(26,q*.58)),T=e=>d+$-e/F*$,R=e=>d+$-(e-i)/Math.max(1,h-i)*$,L=[0,.25,.5,.75,1].map(e=>{const u=d+$*(1-e),v=`$${Math.round(F*e)}B`;return`<line x1="${o}" y1="${u.toFixed(1)}" x2="${s-r}" y2="${u.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3,3" />
        <text x="${o-6}" y="${(u+3.5).toFixed(1)}" text-anchor="end" fill="var(--text-sec)" font-size="10">${v}</text>`}).join(""),S=l.map((e,u)=>{const v=o+q*(u+.5),x=y[u],E=T(x),z=Math.max(2,d+$-E),N=u===l.length-1,j=u===0||N||u%Math.max(1,Math.ceil(l.length/6))===0,U=m?`${e.date}: 股票组合 $${x.toFixed(1)}B (占总资产 ${e.equity_assets_pct??"—"}%) · 现金+固收 $${Number(e.total_cash_tbills_b||0).toFixed(1)}B`:`${e.date}: 现金+固收 $${x.toFixed(1)}B`;return`<g>
        <rect x="${(v-w/2).toFixed(1)}" y="${E.toFixed(1)}" width="${w.toFixed(1)}" height="${z.toFixed(1)}" rx="3" fill="${N?"var(--accent)":"var(--s-2)"}" opacity="${N?"0.95":"0.70"}">
          <title>${a(U)}</title>
        </rect>
        ${j?`<text x="${v.toFixed(1)}" y="${t-12}" text-anchor="middle" fill="var(--text-sec)" font-size="9.5">${a(String(e.date).slice(0,7))}</text>`:""}
      </g>`}).join("");let k="";const B=[];l.forEach((e,u)=>{const v=g[u];if(v==null)return;const x=o+q*(u+.5),E=R(v);k+=`${k?" L":"M"}${x.toFixed(1)},${E.toFixed(1)}`,B.push(`<circle cx="${x.toFixed(1)}" cy="${E.toFixed(1)}" r="2.8" fill="var(--st-ok)" />`)});const f=l[l.length-1],D=n.length?`<text x="${s-r+6}" y="${d+4}" fill="var(--st-ok)" font-size="10">${h.toFixed(0)}%</text>
       <text x="${s-r+6}" y="${d+$+3}" fill="var(--st-ok)" font-size="10">${i.toFixed(0)}%</text>`:"",A=m?`柱体：伯克希尔公开股票组合 ($B) · 最新 ${a(f.date)} = $${Number(f.equity_b).toFixed(1)}B (占总资产 ${f.equity_assets_pct??"—"}%) · 现金及等价物 $${Number(f.cash_b||0).toFixed(1)}B`:`柱体：现金+固收 ($B) · 最新 ${a(f.date)} = $${Number(f.total_cash_tbills_b).toFixed(1)}B`;return`<svg class="v13-cash-svg simple-svg" viewBox="0 0 ${s} ${t}" width="100%" height="${t}" role="img" aria-label="伯克希尔季度公开股票组合与总资产占比">
    ${L}
    ${S}
    ${k?`<path d="${k}" fill="none" stroke="var(--st-ok)" stroke-width="2" />`:""}
    ${B.join("")}
    ${D}
    <text x="${o}" y="15" fill="var(--text-sec)" font-size="11">${A}</text>
  </svg>`}function H(c){if(!c)return'<div class="chart-empty">暂无 SEC EDGAR Form 13F-HR 机构季度持仓记录</div>';const l={NEW:"badge-ok",INCREASED:"badge-ok",REDUCED:"badge-warn",UNCHANGED:"badge-neutral"},m=(c.top_holdings||[]).map((s,t)=>{const o=s.qoq_shares_pct!=null?C(s.qoq_shares_pct,1,"%"):s.action==="NEW"?"新进仓":"—",r=s.put_call?`<span class="v12-tag v12-tag-watch">${a(s.put_call)}</span>`:"";return`<tr>
        <td class="num muted">${t+1}</td>
        <td><strong>${a(s.issuer)}</strong> ${r}<div class="muted" style="font-size:11px">CUSIP ${a(s.cusip)} · ${a(s.title||"")}</div></td>
        <td class="num mono">$${_(s.value_b,2)}B</td>
        <td class="num mono">${_(s.weight_pct,2)}%</td>
        <td class="num mono">${_(s.shares,0)}</td>
        <td><span class="badge ${l[s.action]||"badge-neutral"}">${a(s.action_cn||s.action)}</span></td>
        <td class="num mono ${G(s.qoq_shares_pct)}">${a(o)}</td>
      </tr>`}).join("");return`
    <div class="v13-mgr-meta">
      <div>
        <strong>${a(c.name)}</strong>
        <span class="muted"> · ${a(c.manager||"")} · ${a(c.style||"")}</span>
      </div>
      <div class="v13-mgr-stats">
        <span>报告期 <strong>${a(c.report_date||"—")}</strong>（申报日 ${a(c.filing_date||"—")}）</span>
        <span>美股 13F 总市值 <strong>$${_(c.total_value_b,2)}B</strong>（共 ${c.holdings_count||0} 只）</span>
        ${c.sec_url?`<a class="ctrl-btn btn-xs" href="${a(c.sec_url)}" target="_blank" rel="noopener noreferrer">SEC 原始申报 &#8599;</a>`:""}
      </div>
    </div>
    <div class="table-wrap">
      <table class="data-table compact-table">
        <thead>
          <tr>
            <th class="num">#</th>
            <th>持仓标的 (Issuer / CUSIP)</th>
            <th class="num">持仓市值</th>
            <th class="num">组合占比</th>
            <th class="num">股数 / 份数</th>
            <th>季度变动</th>
            <th class="num">环比股数变化</th>
          </tr>
        </thead>
        <tbody>${m||'<tr><td colspan="7" class="muted" style="text-align:center">暂无明细</td></tr>'}</tbody>
      </table>
    </div>`}function P({getLatest:c}={}){const l=document.getElementById("v13-qdii-body"),m=document.getElementById("chart-v13-brk-cash"),s=document.getElementById("v13-13f-tabs"),t=document.getElementById("v13-13f-body"),o=document.getElementById("v13-13f-badge");let r=null,d="berkshire",p=!1,b=!1,$=0;function y(){const n=c?.();l&&(l.innerHTML=I(n?.qdii_monitor))}function g(){if(!r)return;const n=r.managers||[];if(o){const i=r.coverage||{};o.textContent=`SEC EDGAR ${i.ok||n.length}/${i.total||4} 家 · 报告期 ${r.as_of||"—"}`,o.className=`badge ${n.length?"badge-ok":"badge-neutral"}`}m&&(m.innerHTML=M(r.berkshire_cash_series)),s&&n.length&&(n.some(i=>i.id===d)||(d=n[0].id),s.innerHTML=n.map(i=>`<button class="range-btn ${i.id===d?"active":""}" type="button" data-v13-mgr="${a(i.id)}">${a(i.name.split(" (")[0])}</button>`).join(""));const h=n.find(i=>i.id===d)||n[0]||null;t&&(t.innerHTML=H(h))}s?.addEventListener("click",n=>{const h=n.target.closest("[data-v13-mgr]");h&&(d=h.dataset.v13Mgr,g())});async function F(){if(y(),document.getElementById("panel-macro")?.dataset.section==="sec-v13-qdii"||b)return;if(p&&r){g();return}b=!0;const n=++$;m&&(m.innerHTML='<div class="chart-empty" role="status">正在核对机构持仓与现金比例…</div>'),s&&s.replaceChildren(),t&&t.replaceChildren(),o&&(o.className="badge badge-neutral",o.textContent="核对中");try{const h=await W().catch(()=>null);if(n!==$)return;if(!h){o&&(o.textContent="资料待核");const i=m||t;i&&(i.innerHTML='<div class="chart-empty" role="status">未取得同一批次的机构持仓。<button type="button" class="ctrl-btn" data-retry-institutions>重新加载</button><small>若仍无结果，请刷新整页以同步数据。</small></div>',i.querySelector("[data-retry-institutions]").onclick=F);return}p=!0,r=h,g()}finally{n===$&&(b=!1)}}return{activate:F,reset(){$+=1,b=!1,p=!1,r=null},redrawTheme(){y(),r&&g()}}}export{H as build13fHoldingsHtml,M as buildBerkshireCashSvg,I as buildQdiiPremiumHtml,P as initInstitutionsView};
