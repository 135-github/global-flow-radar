import{f as I,e as a,h as f,v as G,k as W}from"../main.js";function M(o){const l=o?.items||[];if(!l.length)return'<div class="chart-empty">暂无跨境 QDII 折溢价监控快照（将在下一次云端同步后自动补全）</div>';const m={high:"badge-err",warn:"badge-warn",low:"badge-ok",ok:"badge-neutral",neutral:"badge-neutral"};return`<div class="table-wrap">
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
      <tbody>${l.map(t=>{const d=m[t.status_level]||"badge-neutral",c=t.premium_pct!=null?I(t.premium_pct,2,"%"):"—",r=t.premium_pct!=null?t.premium_pct>=2?"val-down":t.premium_pct<=-1?"val-up":"":"",b=t.nav_lag_days!=null?`T+${t.nav_lag_days}日`:"—",p=t.premium_pct_1y!=null?`${t.premium_pct_1y.toFixed(0)}%`:"—";return`<tr class="${t.status_level==="high"?"v13-prem-high":""}">
        <td>
          <a class="row-link" href="#/symbol/${encodeURIComponent(t.id)}"><strong>${a(t.name)}</strong></a>
          <span class="cell-code">${a(t.id)}</span>
          <div class="muted" style="font-size:11px">${a(t.market_ref||"")}</div>
        </td>
        <td class="num mono">${t.price!=null?f(t.price,3):"—"}</td>
        <td class="num mono">${t.nav!=null?f(t.nav,4):"—"} <small class="muted">(${a((t.nav_as_of||"").slice(5))})</small></td>
        <td class="num"><span class="muted">${a(b)}</span></td>
        <td class="num mono ${r}"><strong>${c}</strong></td>
        <td class="num mono">${p}</td>
        <td><span class="badge ${d}">${a(t.status_label||"—")}</span></td>
        <td class="num"><a class="ctrl-btn btn-xs" href="#/tab/radar?sym=${encodeURIComponent(t.id)}">观察位</a></td>
      </tr>`}).join("")}</tbody>
    </table>
  </div>`}function C(o){const l=Array.isArray(o)?o.filter(s=>s&&(Number.isFinite(Number(s.equity_b))||Number.isFinite(Number(s.total_cash_tbills_b)))):[];if(l.length<2)return'<div class="chart-empty">暂无伯克希尔季度资产负债表 XBRL 序列（SEC EDGAR 同步后显示）</div>';const m=l.some(s=>Number(s.equity_b)>0),e=720,t=228,d=54,c=52,r=26,b=34,p=e-d-c,$=t-r-b,y=l.map(s=>Number(m?s.equity_b:s.total_cash_tbills_b)||0),g=l.map(s=>{const i=m?s.equity_assets_pct:s.cash_assets_pct;return Number.isFinite(Number(i))?Number(i):null}),E=Math.max(...y,100)*1.12,n=g.filter(s=>s!=null),h=n.length?Math.max(...n,25)*1.15:40,u=n.length?Math.max(0,Math.min(...n)*.85):0,q=p/l.length,N=Math.max(8,Math.min(26,q*.58)),R=s=>r+$-s/E*$,T=s=>r+$-(s-u)/Math.max(1,h-u)*$,D=[0,.25,.5,.75,1].map(s=>{const i=r+$*(1-s),v=`$${Math.round(E*s)}B`;return`<line x1="${d}" y1="${i.toFixed(1)}" x2="${e-c}" y2="${i.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3,3" />
        <text x="${d-6}" y="${(i+3.5).toFixed(1)}" text-anchor="end" fill="var(--text-sec)" font-size="10">${v}</text>`}).join(""),L=l.map((s,i)=>{const v=d+q*(i+.5),x=y[i],F=R(x),z=Math.max(2,r+$-F),w=i===l.length-1,j=i===0||w||i%Math.max(1,Math.ceil(l.length/6))===0,U=m?`${s.date}: 股票组合 $${x.toFixed(1)}B (占总资产 ${s.equity_assets_pct??"—"}%) · 现金+固收 $${Number(s.total_cash_tbills_b||0).toFixed(1)}B`:`${s.date}: 现金+固收 $${x.toFixed(1)}B`;return`<g>
        <rect x="${(v-N/2).toFixed(1)}" y="${F.toFixed(1)}" width="${N.toFixed(1)}" height="${z.toFixed(1)}" rx="3" fill="${w?"var(--accent)":"var(--s-2)"}" opacity="${w?"0.95":"0.70"}">
          <title>${a(U)}</title>
        </rect>
        ${j?`<text x="${v.toFixed(1)}" y="${t-12}" text-anchor="middle" fill="var(--text-sec)" font-size="9.5">${a(String(s.date).slice(0,7))}</text>`:""}
      </g>`}).join("");let k="";const B=[];l.forEach((s,i)=>{const v=g[i];if(v==null)return;const x=d+q*(i+.5),F=T(v);k+=`${k?" L":"M"}${x.toFixed(1)},${F.toFixed(1)}`,B.push(`<circle cx="${x.toFixed(1)}" cy="${F.toFixed(1)}" r="2.8" fill="var(--st-ok)" />`)});const _=l[l.length-1],S=n.length?`<text x="${e-c+6}" y="${r+4}" fill="var(--st-ok)" font-size="10">${h.toFixed(0)}%</text>
       <text x="${e-c+6}" y="${r+$+3}" fill="var(--st-ok)" font-size="10">${u.toFixed(0)}%</text>`:"",A=m?`柱体：伯克希尔公开股票组合 ($B) · 最新 ${a(_.date)} = $${Number(_.equity_b).toFixed(1)}B (占总资产 ${_.equity_assets_pct??"—"}%) · 现金及等价物 $${Number(_.cash_b||0).toFixed(1)}B`:`柱体：现金+固收 ($B) · 最新 ${a(_.date)} = $${Number(_.total_cash_tbills_b).toFixed(1)}B`;return`<svg class="v13-cash-svg simple-svg" viewBox="0 0 ${e} ${t}" width="100%" height="${t}" role="img" aria-label="伯克希尔季度公开股票组合与总资产占比">
    ${D}
    ${L}
    ${k?`<path d="${k}" fill="none" stroke="var(--st-ok)" stroke-width="2" />`:""}
    ${B.join("")}
    ${S}
    <text x="${d}" y="15" fill="var(--text-sec)" font-size="11">${A}</text>
  </svg>`}function H(o){if(!o)return'<div class="chart-empty">暂无 SEC EDGAR Form 13F-HR 机构季度持仓记录</div>';const l={NEW:"badge-ok",INCREASED:"badge-ok",REDUCED:"badge-warn",UNCHANGED:"badge-neutral"},m=(o.top_holdings||[]).map((e,t)=>{const d=e.qoq_shares_pct!=null?I(e.qoq_shares_pct,1,"%"):e.action==="NEW"?"新进仓":"—",c=e.put_call?`<span class="v12-tag v12-tag-watch">${a(e.put_call)}</span>`:"";return`<tr>
        <td class="num muted">${t+1}</td>
        <td><strong>${a(e.issuer)}</strong> ${c}<div class="muted" style="font-size:11px">CUSIP ${a(e.cusip)} · ${a(e.title||"")}</div></td>
        <td class="num mono">$${f(e.value_b,2)}B</td>
        <td class="num mono">${f(e.weight_pct,2)}%</td>
        <td class="num mono">${f(e.shares,0)}</td>
        <td><span class="badge ${l[e.action]||"badge-neutral"}">${a(e.action_cn||e.action)}</span></td>
        <td class="num mono ${G(e.qoq_shares_pct)}">${a(d)}</td>
      </tr>`}).join("");return`
    <div class="v13-mgr-meta">
      <div>
        <strong>${a(o.name)}</strong>
        <span class="muted"> · ${a(o.manager||"")} · ${a(o.style||"")}</span>
      </div>
      <div class="v13-mgr-stats">
        <span>报告期 <strong>${a(o.report_date||"—")}</strong>（申报日 ${a(o.filing_date||"—")}）</span>
        <span>美股 13F 总市值 <strong>$${f(o.total_value_b,2)}B</strong>（共 ${o.holdings_count||0} 只）</span>
        ${o.sec_url?`<a class="ctrl-btn btn-xs" href="${a(o.sec_url)}" target="_blank" rel="noopener noreferrer">SEC 原始申报 &#8599;</a>`:""}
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
    </div>`}function P({getLatest:o}={}){const l=document.getElementById("v13-qdii-body"),m=document.getElementById("chart-v13-brk-cash"),e=document.getElementById("v13-13f-tabs"),t=document.getElementById("v13-13f-body"),d=document.getElementById("v13-13f-badge");let c=null,r="berkshire",b=!1,p=!1,$=0;function y(){const n=o?.();l&&(l.innerHTML=M(n?.qdii_monitor))}function g(){if(!c)return;const n=c.managers||[];if(d){const u=c.coverage||{};d.textContent=`SEC EDGAR ${u.ok||n.length}/${u.total||4} 家 · 报告期 ${c.as_of||"—"}`,d.className=`badge ${n.length?"badge-ok":"badge-neutral"}`}m&&(m.innerHTML=C(c.berkshire_cash_series)),e&&n.length&&(n.some(u=>u.id===r)||(r=n[0].id),e.innerHTML=n.map(u=>`<button class="range-btn ${u.id===r?"active":""}" type="button" data-v13-mgr="${a(u.id)}">${a(u.name.split(" (")[0])}</button>`).join(""));const h=n.find(u=>u.id===r)||n[0]||null;t&&(t.innerHTML=H(h))}e?.addEventListener("click",n=>{const h=n.target.closest("[data-v13-mgr]");h&&(r=h.dataset.v13Mgr,g())});async function E(){if(y(),p)return;if(b&&c){g();return}p=!0;const n=++$;t&&(t.innerHTML='<div class="chart-empty">正在按需加载 SEC EDGAR 13F 顶级机构持仓与巴菲特现金水位...</div>');try{const h=await W();if(n!==$)return;b=!0,c=h,g()}finally{p=!1}}return{activate:E,reset(){$+=1,b=!1,c=null},redrawTheme(){y(),c&&g()}}}export{H as build13fHoldingsHtml,C as buildBerkshireCashSvg,M as buildQdiiPremiumHtml,P as initInstitutionsView};
