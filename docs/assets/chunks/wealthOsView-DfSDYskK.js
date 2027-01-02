import"./studio-panel-styles-ByW8jswg.js";import{e as d,a as O,v as G,c as P,i as u,f as M,G as _t}from"./opening-DeejV10b.js";import{g as Pt,e as ct,f as pt}from"../main-C-FJjPJY.js";import{R as ut,C as vt,l as et,a as bt,D as N,t as S,b as St,d as mt,e as yt,p as Lt,f as Mt,J as Nt,S as A,s as at,g as jt,h as At}from"./wealthOs-BLBSime9.js";import{d as st,s as gt,c as ht,P as Ft,e as Tt,r as Dt,i as qt}from"./cryptoVault-CZlGIh_v.js";import{f as E,a as Y,r as Ht,b as Ot}from"./wealthContext-CuEMzniu.js";{const i=document.createElement("style");i.dataset.studio="wealthOsView",i.textContent=`.v16-sliders-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:10px}.v16-slider-card{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--panel-alt);border:1px solid var(--border);font-size:11.5px;min-width:0}.v16-slider-card input[type=range]{width:100%;accent-color:var(--accent);cursor:pointer}.v16-slider-head{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:12px;color:var(--text)}.v16-slider-head strong{color:var(--accent);font-variant-numeric:tabular-nums;white-space:nowrap}.v16-factor-strip{display:flex;flex-wrap:wrap;gap:6px 12px;padding:8px 12px;margin-top:10px;border-radius:var(--radius-sm);background:var(--panel-alt);border:1px solid var(--border);font-size:12px;color:var(--text-sec)}.v16-war-svg{display:block;max-width:100%;height:auto}@media(max-width:1024px){.v16-sliders-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:768px){.v16-sliders-grid{grid-template-columns:1fr}}.v17-controls-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;align-items:end;margin-bottom:10px}.v17-controls-grid input,.v17-controls-grid select{width:100%;min-width:0;box-sizing:border-box}.v17-events-bar{display:flex;flex-direction:column;gap:8px;padding:9px 11px;border-radius:var(--radius-sm);background:var(--panel-alt);border:1px solid var(--border)}.v17-events-pills{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.v17-event-pill{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;font-size:11.5px;background:var(--panel);border:1px solid var(--border-strong);color:var(--text)}.v17-event-pill.is-out{border-color:color-mix(in srgb,var(--st-err) 45%,var(--border))}.v17-event-pill.is-in{border-color:color-mix(in srgb,var(--st-ok) 45%,var(--border))}.v17-ev-del{appearance:none;background:none;border:none;color:var(--text-sec);cursor:pointer;font-size:14px;line-height:1;padding:0 2px}.v17-ev-del:hover{color:var(--st-err)}.v17-ev-add-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.v17-ev-add-row input{min-width:0;box-sizing:border-box}.v17-parse-summary{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-bottom:8px;font-size:12px;color:var(--text-sec)}.v17-life-svg,.v17-swr-svg{display:block;max-width:100%;height:auto}@media(max-width:1024px){.v17-controls-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:768px){.v17-controls-grid{grid-template-columns:1fr}.v17-ev-add-row input{width:100%!important;flex:1 1 100%}}#sec-portfolio{position:relative}#sec-portfolio [hidden]{display:none!important}.pf-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.pf-heading h3{margin:0;font-size:17px}#pf-kpis{margin-block:12px 14px;font-variant-numeric:tabular-nums}#sec-portfolio #pf-kpis.pf-empty{display:block;background:transparent;padding:0;margin-bottom:0}#pf-kpis.pf-empty p{margin:0;padding:0;line-height:1.65;color:var(--text-sec);font-size:13px}#pf-kpis .sim-kpi-val small{font-size:12px;font-weight:500;display:inline-block}#pf-actions{justify-content:flex-start}#sec-portfolio:has(.pf-empty) .pf-heading:first-child{padding-right:92px;min-height:36px}#pf-kpis.pf-empty~#pf-actions{position:absolute;right:16px;top:12px}#pf-add-form button[type=submit]{justify-content:center;min-height:42px;background:var(--btn-primary-bg);color:var(--btn-primary-ink);border:0}#pf-add-form button[type=submit]:enabled:hover{background:var(--accent-hover)}#pf-holdings .pf-more{display:none}#pf-actions .ctrl-btn{min-height:36px}#pf-manage{margin-top:8px}#pf-manage summary{cursor:pointer;padding:7px 0;font-size:13px;color:var(--accent)}#pf-manage .toolbar{flex-wrap:wrap;margin-block:5px 13px}#pf-add-form,#pf-holdings{margin-top:14px}#pf-scope,#pf-notice{font-size:13px;line-height:1.6;color:var(--st-warn)}#pf-foot{font-size:12px;line-height:1.6;margin-top:14px}@media(max-width:760px){#pf-holdings{max-height:none;overflow:visible;border:0}#pf-holdings .pf-more{display:inline-flex;float:right;margin-left:5px;align-items:center;min-height:34px;gap:5px;color:var(--accent)}#pf-holdings .pf-more:after{content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1px 1px 0;transform:rotate(45deg);margin:0 2px 3px}#pf-holdings .pf-more[aria-expanded=true]:after{transform:rotate(225deg);margin:3px 2px 0}#pf-tbody tr:not(.pf-expanded) td:not(:first-child,:nth-child(6),:nth-child(7),:nth-child(8),:nth-child(9)){display:none}#pf-holdings table,#pf-tbody{display:block;min-width:0;width:100%}#pf-holdings thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}#pf-tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px 12px;padding:13px 12px;border:1px solid var(--border);background:var(--panel);border-radius:10px;margin-bottom:10px}#pf-tbody tr td{position:static;box-shadow:none;background:transparent;white-space:normal;overflow-wrap:anywhere;text-align:left;border:0;padding:0;min-width:0;font-size:13px}#pf-tbody tr td:first-child{grid-column:1/-1;max-width:none;width:auto}#pf-tbody .cell-primary{white-space:normal;max-width:none;font-weight:600}#pf-tbody tr td:not(:first-child):not(:last-child):before{display:block;font-weight:400;font-size:11px;color:var(--text-sec);line-height:1.75}#pf-tbody td:nth-child(2):before{content:"分类"}#pf-tbody td:nth-child(3):before{content:"份额"}#pf-tbody td:nth-child(4):before{content:"成本价"}#pf-tbody td:nth-child(5):before{content:"现价 / 净值"}#pf-tbody td:nth-child(6):before{content:"市值（元）"}#pf-tbody td:nth-child(7):before{content:"浮动盈亏（元）"}#pf-tbody td:nth-child(8):before{content:"收益率"}#pf-tbody td:nth-child(9):before{content:"占比"}#pf-tbody tr td:first-child{order:-2}#pf-tbody tr td:is(:nth-child(6),:nth-child(7)){order:-1;font-size:16px;font-weight:600}#pf-tbody td:last-child{grid-column:1/-1;justify-self:end}#pf-tbody .pf-inline-px{width:100%;font-size:16px}#pf-add-form{grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}#pf-add-form .ind-param-field:first-child{grid-column:1/-1}#pf-add-form input,#pf-add-form select{font-size:16px;min-height:40px}#pf-add-form .ind-param-field:is(:nth-child(2),:nth-child(3)){grid-column:1/-1}#pf-add-form button[type=submit]{grid-column:1/-1}}
`,document.head.prepend(i)}function ft(i){if(!i)return P("—","neutral");const a=`${Number(i.ratePct).toFixed(2)}%`;return i.isShortPenalty?P(`${a} 短期惩罚`,"err"):i.ratePct>=.4?P(`${a} 中档费率`,"warn"):i.ratePct>.001?P(`${a} 低档费率`,"neutral"):P("0.00% 免赎回费","ok")}function xt(i){return i==="buy"?"买入":i==="reinvest"?"红利再投":i==="sell"?"卖出":i==="dividend"?"现金分红":i||"—"}function lt(i,a="暂无持仓数据"){const o=Array.isArray(i)?i.filter(r=>Number(r.valueCny)>0):[];if(!o.length)return`<div class="chart-empty" style="min-height:84px">${d(a)}</div>`;const w=o.reduce((r,g)=>r+Number(g.valueCny),0)||1,p=520,b=26;let m=0;const y=[];for(const r of o){const g=Math.max(0,Number(r.valueCny)/w),j=g*p;y.push(`<rect x="${m.toFixed(2)}" y="2" width="${Math.max(0,j-1).toFixed(2)}" height="${b-4}" rx="3" fill="${d(r.color||"#5D9CEC")}"><title>${d(r.label)}: ${E(r.valueCny,0)} (${(g*100).toFixed(1)}%)</title></rect>`),m+=j}const f=o.map(r=>`<span class="v9-xray-leg-item">
        <i class="v9-xray-dot" style="background:${d(r.color||"#5D9CEC")}"></i>
        <span>${d(r.label)}</span>
        <strong>${Number(r.weightPct||0).toFixed(1)}%</strong>
        <span class="muted">${E(r.valueCny,0)}</span>
      </span>`).join("");return`
    <div class="v9-xray-bar-wrap">
      <svg class="v9-xray-svg" viewBox="0 0 ${p} ${b}" preserveAspectRatio="none" role="img" aria-label="资产占比穿透条">
        ${y.join("")}
      </svg>
      <div class="v9-xray-legend">${f}</div>
    </div>`}function wt(i){return!Array.isArray(i)||!i.length?'<tr><td colspan="10" class="empty-cell">暂无在途 FIFO 批次。点击上方「载入示例定投批次」立即体验 1年期 0% vs 5天期 1.5% 赎回费差测算，或手动录入您的真实定投记录。</td></tr>':i.map(a=>{const o=a.currentPrice<10?4:2,w=ut[a.scheduleId]?.shortLabel||a.scheduleId,p=a.tier.nextDropInDays!=null?`<span class="${a.tier.isShortPenalty?"val-down":"muted"}">再持 ${a.tier.nextDropInDays} 天降至 ${Number(a.tier.nextRatePct).toFixed(2)}%</span>`:'<span class="val-up">已达最低费率</span>',b=a.priceSource==="live"?"行情联动":"末次净值",m=a.isReinvest?' <span class="badge badge-ok">红利再投</span>':"";return`
        <tr>
          <td class="sticky-col">
            <div class="cell-primary">${d(a.name)}${m}</div>
            <div class="cell-code">${d(a.assetKey)} · ${d(w)} · ${d(a.currency)}</div>
          </td>
          <td>${d(a.date)}</td>
          <td class="num"><strong>${a.heldDays}</strong> 天</td>
          <td class="num">${O(a.remShares,2)}</td>
          <td class="num" title="${d(b)}">${O(a.currentPrice,o)}</td>
          <td class="num">${E(a.marketValueCny,2)}</td>
          <td class="num ${G(a.unrealizedPnlCny)}">${Y(a.unrealizedPnlCny,2)}</td>
          <td>${ft(a.tier)}</td>
          <td>${p}</td>
          <td class="num">${E(a.feeNowCny,2)}</td>
        </tr>`}).join("")}function Et(i){return!Array.isArray(i)||!i.length?'<tr><td colspan="9" class="empty-cell">暂无交易流水记录。</td></tr>':[...i].sort((o,w)=>o.date>w.date?-1:o.date<w.date?1:0).map(o=>{const w=o.unitPrice<10?4:2,p=vt[o.category]?.label||o.category,b=o.type==="sell"?"badge-warn":o.type==="reinvest"||o.type==="dividend"?"badge-ok":"badge-neutral";return`
        <tr>
          <td class="sticky-col">
            <div class="cell-primary">${d(o.name)}</div>
            <div class="cell-code">${d(o.assetKey)} · ${d(p)}</div>
          </td>
          <td>${d(o.date)}</td>
          <td><span class="badge ${b}">${d(xt(o.type))}</span></td>
          <td class="num">${o.shares>0?O(o.shares,2):"—"}</td>
          <td class="num">${O(o.unitPrice,w)} ${d(o.currency)}</td>
          <td class="num">${O(o.fee,2)}</td>
          <td><span class="muted">${d(ut[o.scheduleId]?.shortLabel||o.scheduleId)}</span></td>
          <td><span class="muted">${d(o.note||"—")}</span></td>
          <td class="num"><button class="ctrl-btn btn-xs btn-danger" type="button" data-del-tx="${d(o.id)}">删除</button></td>
        </tr>`}).join("")}function $t(i){if(!i||i.availableTotalCny<=0)return'<div class="chart-empty" style="min-height:92px">请先录入定投批次或点击「载入示例定投批次」，即可自动按先进先出 (FIFO) 测算最低赎回费路径与等待省费节点。</div>';const a=i.now;if(!a||a.grossRequestedCny<=0)return'<div class="chart-empty" style="min-height:92px">请在上方输入拟提取金额（人民币），系统将按先进先出顺序计算每笔赎回费率与等待降费节省金额。</div>';const o=a.penaltyExposedCny>0?P(`触及 1.5% 短期惩罚 ¥${Math.round(a.penaltyExposedCny).toLocaleString("zh-CN")}`,"err"):P("未触及 7 天高费惩罚","ok"),w=a.shortfallCny>1?`<div class="v9-alert-banner v9-alert-warn">当前所选范围内可用市值 ${E(i.availableTotalCny,2)}，不足目标金额，尚缺 ${E(a.shortfallCny,2)}。</div>`:"";let p="";i.waitOpportunities.length?p=`
      <div class="v9-wait-box">
        <div class="v9-wait-title">等待降费窗口测算（按现有份额 FIFO 持有天数自然推移，纯费率数学推演）</div>
        <div class="v9-wait-list">${i.waitOpportunities.slice(0,4).map(y=>`<div class="v9-wait-chip">
          <strong>再等 ${y.waitDays} 天</strong>
          <span class="muted">(${d(y.targetDateIso)})</span>
          <span>费率降至 <strong>${y.projectedRatePct.toFixed(3)}%</strong></span>
          <span class="val-up">预计省费 <strong>${E(y.savedCny,2)}</strong></span>
          ${y.penaltyCleared?'<span class="badge badge-ok">解除1.5%惩罚</span>':""}
        </div>`).join("")}</div>
      </div>`:a.totalFeeCny<=.01?p='<div class="v9-alert-banner v9-alert-ok">当前提取方案已全部落入 0.00% 免赎回费区间，无需为降费而等待。</div>':p='<div class="v9-alert-banner v9-alert-neutral">未来 365 天内所选批次费率阶梯无进一步下调节点（如场内 ETF 固定佣金或已达最低档）。</div>';const b=a.slices.map(m=>`
      <tr>
        <td><strong>${d(m.name)}</strong> <span class="cell-code">${d(m.assetKey)}</span></td>
        <td>${d(m.date)}</td>
        <td class="num">${m.heldDays} 天</td>
        <td class="num">${E(m.redeemAmountCny,2)}</td>
        <td>${ft({ratePct:m.ratePct,isShortPenalty:m.isShortPenalty})}</td>
        <td class="num ${m.isShortPenalty?"val-down":""}">${E(m.feeCny,2)}</td>
        <td class="num">${E(m.netCny,2)}</td>
        <td class="muted">${m.nextDropInDays!=null?`再持 ${m.nextDropInDays} 天 -> ${Number(m.nextRatePct).toFixed(2)}%`:"已达最低档"}</td>
      </tr>`).join("");return`
    ${w}
    <div class="v9-plan-kpis">
      <div class="v9-mini-kpi">
        <span class="muted">本次模拟提取额</span>
        <strong>${E(a.grossCoveredCny,2)}</strong>
      </div>
      <div class="v9-mini-kpi">
        <span class="muted">立即提取手续费</span>
        <strong class="${a.penaltyExposedCny>0?"val-down":""}">${E(a.totalFeeCny,2)} (${a.effectiveFeeRatePct.toFixed(3)}%)</strong>
      </div>
      <div class="v9-mini-kpi">
        <span class="muted">预计净到手金额</span>
        <strong class="val-up">${E(a.netProceedsCny,2)}</strong>
      </div>
      <div class="v9-mini-kpi">
        <span class="muted">短期 7 天惩罚检测</span>
        <div>${o}</div>
      </div>
    </div>
    ${p}
    <div class="table-scroll" style="margin-top:10px">
      <table class="market-table">
        <thead>
          <tr>
            <th>核销标的 (FIFO 顺序)</th>
            <th>买入日期</th>
            <th class="num">已持有</th>
            <th class="num">提取金额</th>
            <th>适用费率</th>
            <th class="num">赎回费</th>
            <th class="num">净到手</th>
            <th>下一降费节点</th>
          </tr>
        </thead>
        <tbody>${b}</tbody>
      </table>
    </div>`}function kt(i){return!i||!Array.isArray(i.rules)?"":i.rules.map(a=>{const o=a.status==="ok"?P("符合自设护栏","ok"):a.status==="drift"?P("偏离自设护栏","warn"):P("待录入持仓","neutral");return`
        <div class="v9-ips-row v9-ips-${d(a.status)}">
          <div class="v9-ips-head">
            <strong>${d(a.label)}</strong>
            ${o}
          </div>
          <div class="v9-ips-metrics">
            <span class="muted">自设规则：<strong>${d(a.ruleText)}</strong></span>
            <span>当前读数：<strong>${d(a.actualText)}</strong></span>
          </div>
          <div class="muted" style="font-size:12px">${d(a.gapText)}</div>
        </div>`}).join("")}function It(i,a="ALL",o=null){const w=(Array.isArray(i)?i:[]).filter(p=>a==="ALL"?!0:p.tag===a);return w.length?w.map(p=>{const b=p.snapshot||{},m=[`批次 ${b.batch_id||"—"}`,u(b.cn_temp)?`A股温度 ${Number(b.cn_temp).toFixed(1)}`:null,u(b.us_temp)?`美股温度 ${Number(b.us_temp).toFixed(1)}`:null,u(b.hk_temp)?`港股温度 ${Number(b.hk_temp).toFixed(1)}`:null,u(b.cn_10y)?`中债10Y ${Number(b.cn_10y).toFixed(3)}%`:null,u(b.us_10y)?`美债10Y ${Number(b.us_10y).toFixed(3)}%`:null,u(b.etf_5d_yi)?`宽基5日 ${M(b.etf_5d_yi,1,"亿")}`:null,u(b.us_net_liq_t)?`美元净流动性 $${Number(b.us_net_liq_t).toFixed(2)}T`:null].filter(Boolean),y=o?.[p.id]||null,f=y?[`已过 ${y.elapsedDays} 天`,u(y.retToDatePct)?`标的至今 ${M(y.retToDatePct,2,"%")}`:null,u(y.ret30dPct)?`T+30日 ${M(y.ret30dPct,2,"%")}`:null,u(y.ret90dPct)?`T+90日 ${M(y.ret90dPct,2,"%")}`:null,u(y.ret180dPct)?`T+180日 ${M(y.ret180dPct,2,"%")}`:null,u(y.cnTempDelta)?`A股温度变动 ${M(y.cnTempDelta,1)}`:null,u(y.cn10yDeltaBp)?`中债10Y变动 ${M(y.cn10yDeltaBp,0,"bp")}`:null].filter(Boolean):[],r=f.length?`<div class="v9-snap-strip v105-hindsight-strip"><span class="muted">后验复盘回填：</span>${f.map(g=>`<span class="v9-snap-chip">${d(g)}</span>`).join("")}</div>`:"";return`
        <article class="v9-journal-card">
          <div class="v9-journal-top">
            <div class="v9-journal-title-row">
              <span class="badge badge-neutral">${d(p.tag||"复盘")}</span>
              <strong>${d(p.title)}</strong>
              ${p.assetRef?`<span class="cell-code">${d(p.assetRef)}</span>`:""}
            </div>
            <div class="v9-journal-actions">
              <span class="muted">${d(p.date||"")}</span>
              <button class="ctrl-btn btn-xs btn-danger" type="button" data-del-journal="${d(p.id)}">删除</button>
            </div>
          </div>
          ${p.thesis?`<p class="v9-journal-body">${d(p.thesis)}</p>`:""}
          ${p.disciplineNote?`<div class="v9-journal-note">纪律核对：${d(p.disciplineNote)}</div>`:""}
          <div class="v9-snap-strip">
            <span class="muted">当时的市场</span>
            ${m.map(g=>`<span class="v9-snap-chip">${d(g)}</span>`).join("")}
          </div>
          ${r}
        </article>`}).join(""):'<div class="chart-empty" style="min-height:84px">还没有日记。保存后，可以在这里回看当时的市场数据。</div>'}function Yt({getLatest:i,getCatalog:a,getRtQuotes:o,getMacroSnapshot:w,onSyncToCalculator:p,onVaultRestored:b,onLedgerChanged:m}={}){if(!document.getElementById("sec-v9-fifo"))return{refresh:()=>{},reload:()=>{}};let f=J(),r=K(),g=U(),j="lots",V="ALL",C=null;const R=new Map;function J(){const t=et(A.lots,[]);return Array.isArray(t)?t.map((n,e)=>bt(n,e)):[]}function K(){const t=et(A.ips,null);return!t||typeof t!="object"?{...N}:{equityMaxPct:u(t.equityMaxPct)?Number(t.equityMaxPct):N.equityMaxPct,bondMinPct:u(t.bondMinPct)?Number(t.bondMinPct):N.bondMinPct,goldMinPct:u(t.goldMinPct)?Number(t.goldMinPct):N.goldMinPct,goldMaxPct:u(t.goldMaxPct)?Number(t.goldMaxPct):N.goldMaxPct,singleAssetMaxPct:u(t.singleAssetMaxPct)?Number(t.singleAssetMaxPct):N.singleAssetMaxPct,emergencyCashMinCny:u(t.emergencyCashMinCny)?Number(t.emergencyCashMinCny):N.emergencyCashMinCny,rebalanceBandPct:u(t.rebalanceBandPct)?Number(t.rebalanceBandPct):N.rebalanceBandPct}}function U(){const t=et(A.journal,[]);return Array.isArray(t)?t:[]}function F(){at(A.lots,f),m?.()}function it(){at(A.ips,r),m?.()}function dt(){at(A.journal,g)}function ot(){const t=i?.(),n=a?.()||new Map,e=o?.()||{};return{priceMap:Ot({catalog:n,rtQuotes:e}),fxRates:Ht({latest:t,catalog:n,rtQuotes:e})}}function Ct(){const t=document.getElementById("v9-tx-symbol");if(!t)return;const n=a?.();if(!n||!n.size||t.options.length>1)return;const e=Array.from(n.values()).sort((l,s)=>String(l.id).localeCompare(String(s.id)));for(const l of e){const s=document.createElement("option");s.value=l.id,s.textContent=`${l.id} · ${l.name}`,t.appendChild(s)}}function Bt(t){if(!t)return{category:"other",currency:"CNY"};const n=String(t.id||"").toUpperCase();return["511010","511090","511260","TLT","SHY","IEF"].includes(n)?{category:["511010","SHY"].includes(n)?"bond_short":"bond_mid",currency:t.region==="美股"?"USD":"CNY"}:["GLD","518880","IAU"].includes(n)?{category:"gold",currency:t.region==="美股"?"USD":"CNY"}:t.region==="美股"?{category:"us_eq",currency:"USD"}:t.region==="港股"?{category:"cn_eq",currency:"HKD"}:{category:"cn_eq",currency:"CNY"}}function rt(){Ct();const{priceMap:t,fxRates:n}=ot(),e=S(),l=mt(f,{priceMap:t,fxRates:n,refDateIso:e});C=l;const s=l.summary,v=document.getElementById("v9-fifo-kpis");if(v){const $=u(s.xirrPct)?M(s.xirrPct,2,"%"):"—",L=u(s.xirrPct)?"精确自然日资金加权年化":"需持仓满7天且有买/市值现金流",_=s.penaltyValueCny>0?"val-down":"val-up";v.innerHTML=`
        <div class="v9-kpi-box">
          <span class="muted">账本在途总市值</span>
          <strong>${E(s.totalMarketValueCny,2)}</strong>
          <span class="muted">${s.positionCount} 个标的 · ${s.openLotCount} 个活跃批次</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">精准年化 XIRR</span>
          <strong class="${G(s.xirrPct)}">${$}</strong>
          <span class="muted">${d(L)}</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">累计总盈亏 (含分红/已实现)</span>
          <strong class="${G(s.totalPnlCny)}">${Y(s.totalPnlCny,2)}</strong>
          <span class="muted">浮盈 ${Y(s.totalUnrealizedPnlCny,0)} · 已实现+分红 ${Y(s.realizedPnlCny+s.realizedDividendCny,0)}</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">未满 7 天高费警报 (1.5%)</span>
          <strong class="${_}">${E(s.penaltyValueCny,0)}</strong>
          <span class="muted">${s.penaltyLotsCount>0?`${s.penaltyLotsCount} 个批次未满 7 天`:"当前全部满 7 天或免短期惩罚"}</span>
        </div>`}const h=document.getElementById("v9-fifo-warnings");h&&(h.innerHTML=l.warnings.length?l.warnings.map($=>`<div class="v9-alert-banner v9-alert-warn">${d($)}</div>`).join(""):"");const c=document.getElementById("v9-wd-scope");if(c){const $=c.value||"ALL",L=['<option value="ALL">全组合跨标的最低费率优先（各基金内部严格 FIFO）</option>',...l.positions.map(_=>`<option value="${d(_.assetKey)}">仅提取：${d(_.name)} (${d(_.assetKey)} · ${E(_.marketValueCny,0)})</option>`)];c.innerHTML=L.join(""),($==="ALL"||l.positions.some(_=>_.assetKey===$))&&(c.value=$)}T();const x=document.getElementById("v9-lots-tbody");x&&(x.innerHTML=wt(l.activeLots));const I=document.getElementById("v9-tx-tbody");I&&(I.innerHTML=Et(f),I.querySelectorAll("[data-del-tx]").forEach($=>{$.addEventListener("click",()=>{const L=$.dataset.delTx;f=f.filter(_=>_.id!==L),F(),B()})})),document.getElementById("v9-lots-wrap")?.classList.toggle("hidden",j!=="lots"),document.getElementById("v9-txs-wrap")?.classList.toggle("hidden",j!=="txs"),document.querySelectorAll("[data-v9-tab]").forEach($=>{$.classList.toggle("active",$.dataset.v9Tab===j)}),W(l),q()}function T(){const t=document.getElementById("v9-wd-output");if(!t||!C)return;const n=document.getElementById("v9-wd-scope")?.value||"ALL",e=Math.max(0,Number(document.getElementById("v9-wd-amount")?.value)||0),l=At(C.activeLots,e,{assetFilter:n,refDateIso:C.refDateIso});t.innerHTML=$t(l)}function W(t){const n=document.getElementById("v9-xray-cat"),e=document.getElementById("v9-xray-cur");n&&(n.innerHTML=lt(t.categoryXray,"录入定投流水后自动穿透各类资产占比")),e&&(e.innerHTML=lt(t.currencyXray,"录入定投流水后自动穿透 CNY / USD / HKD 币种敞口"));const l=document.getElementById("v105-xray-duration");if(l){const c=t.summary;c.totalMarketValueCny>0?l.innerHTML=`组合加权利率久期：<strong>${c.portfolioWeightedDuration.toFixed(2)} 年</strong>（其中固收部分加权久期 <strong>${c.bondWeightedDuration.toFixed(2)} 年</strong>）· 若利率平行上行 +50bp，估算组合债券端静态冲击 <strong class="${G(c.rateShock50bpPct)}">${M(c.rateShock50bpPct,2,"%")} (${Y(c.rateShock50bpCny,0)})</strong>`:l.textContent="录入定投批次后自动测算组合加权修正久期与利率 +50bp 静态敏感度。"}const s=yt(t.summary,r),v=document.getElementById("v9-ips-badge");v&&(t.summary.totalMarketValueCny<=0?(v.className="badge badge-neutral",v.textContent="等待账本数据"):s.driftCount===0?(v.className="badge badge-ok",v.textContent=`全部通过 (${s.passCount}/${s.totalRules})`):(v.className="badge badge-warn",v.textContent=`${s.driftCount} 项偏离自设护栏`));const h=document.getElementById("v9-ips-list");h&&(h.innerHTML=kt(s))}function z(){const t={"v9-ips-eq-max":r.equityMaxPct,"v9-ips-bd-min":r.bondMinPct,"v9-ips-gd-min":r.goldMinPct,"v9-ips-gd-max":r.goldMaxPct,"v9-ips-single-max":r.singleAssetMaxPct,"v9-ips-cash-min":r.emergencyCashMinCny};for(const[n,e]of Object.entries(t)){const l=document.getElementById(n);l&&(l.value=String(e))}}function D(){const t=document.getElementById("v9-journal-snap-preview"),n=i?.(),e=w?.();if(t){const s=n?.temperatures||{},v=(n?.bonds?.cn_curve||[]).find(I=>I.tenor==="10Y"),h=(n?.bonds?.us_curve||[]).find(I=>I.tenor==="10Y"),c=e?.series?.us_net_liquidity?.latest?.net_liq_t??e?.us_liquidity?.latest_net_liq_t??null,x=[`批次 ${n?.batch_id||"—"}`,u(s.CN?.score)?`A股温度 ${Number(s.CN.score).toFixed(1)}`:null,u(s.US?.score)?`美股温度 ${Number(s.US.score).toFixed(1)}`:null,u(v?.yield)?`中债10Y ${Number(v.yield).toFixed(3)}%`:null,u(h?.yield)?`美债10Y ${Number(h.yield).toFixed(3)}%`:null,u(c)?`美元净流动性 $${Number(c).toFixed(2)}T`:null].filter(Boolean);t.textContent=`将一并保存${x.join(" · ")}`}const l=document.getElementById("v9-journal-list");if(l){const s={},v=a?.()||new Map,h=[];for(const c of g){const x=String(c.assetRef||"").trim().toUpperCase(),I=x&&R.get(x)?R.get(x):null;x&&v.has(x)&&!R.has(x)&&h.push(x),s[c.id]=jt(c,n,I)}l.innerHTML=It(g,V,s),l.querySelectorAll("[data-del-journal]").forEach(c=>{c.addEventListener("click",()=>{const x=c.dataset.delJournal;g=g.filter(I=>I.id!==x),dt(),D(),q()})}),h.length&&Promise.all([...new Set(h)].map(async c=>{const x=await _t(c);R.set(c,x?.bars||[])})).then(()=>D()).catch(()=>{})}}function q(){const t=document.getElementById("v9-vault-crypto-badge"),n=document.getElementById("v9-vault-summary"),e=qt();if(t&&(t.className=`badge ${e?"badge-ok":"badge-warn"}`,t.textContent=e?"Web Crypto AES-256-GCM 就绪":"需 HTTPS / localhost 启用加密"),n){const l=ht();n.textContent=`当前本机可加密封存的个人数据项：${l.key_count} / ${Ft.length} 项（含 FIFO 账本 ${f.length} 条、投资宪章、复盘日记 ${g.length} 条、持仓/计算器/自选/提醒/画线）。口令与 Token 仅驻留内存，绝不写入 localStorage。`}}function k(t,n="neutral"){const e=document.getElementById("v9-vault-msg");e&&(e.className=`v9-alert-banner v9-alert-${n}`,e.textContent=t,e.classList.remove("hidden"))}function B(){rt(),D(),q()}const H=document.getElementById("v9-tx-date");H&&!H.value&&(H.value=S()),document.getElementById("v9-tx-symbol")?.addEventListener("change",t=>{const n=t.target.value,e=a?.(),l=n&&e?.get(n);if(!l)return;const s=document.getElementById("v9-tx-name"),v=document.getElementById("v9-tx-cat"),h=document.getElementById("v9-tx-cur"),c=document.getElementById("v9-tx-sched"),x=document.getElementById("v9-tx-price"),{category:I,currency:$}=Bt(l);s&&(s.value=l.name),v&&(v.value=I),h&&(h.value=$),c&&(c.value="etf_exchange");const{priceMap:L}=ot();x&&u(L[n])&&(x.value=Number(L[n]).toFixed(L[n]<10?4:2))}),document.getElementById("v9-tx-form")?.addEventListener("submit",t=>{t.preventDefault();const n=bt({date:document.getElementById("v9-tx-date")?.value,type:document.getElementById("v9-tx-type")?.value,symbol:document.getElementById("v9-tx-symbol")?.value,name:document.getElementById("v9-tx-name")?.value,category:document.getElementById("v9-tx-cat")?.value,currency:document.getElementById("v9-tx-cur")?.value,shares:document.getElementById("v9-tx-shares")?.value,unitPrice:document.getElementById("v9-tx-price")?.value,fee:document.getElementById("v9-tx-fee")?.value,scheduleId:document.getElementById("v9-tx-sched")?.value,note:document.getElementById("v9-tx-note")?.value});n.type!=="dividend"&&(n.shares<=0||n.unitPrice<=0)||n.type==="dividend"&&n.unitPrice<=0||(f.push(n),F(),t.target.reset(),H&&(H.value=S()),B())});const X=document.getElementById("btn-v9-demo");X?.addEventListener("click",()=>{f=St(S()),F();const t=document.getElementById("v9-wd-amount");t&&(t.value="80000"),B();const n=document.getElementById("v9-wd-scope");n&&Array.from(n.options).some(e=>e.value==="DEMO_BOND_A")&&(n.value="DEMO_BOND_A",T())}),X&&(X.disabled=!1),document.getElementById("btn-v9-sync-calc")?.addEventListener("click",()=>{if(!C)return;const t={bond_short:0,bond_mid:0,cn_eq:0,us_eq:0,gold:0};for(const n of C.categoryXray)n.id==="cash"?t.bond_short+=n.valueCny:n.id in t&&(t[n.id]+=n.valueCny);p?.(t)}),document.getElementById("btn-v18-annual-report")?.addEventListener("click",async()=>{const{generatePrivateAnnualReportHtml:t}=await import("./annualReport-DtlfkbAX.js"),n=C||mt(f,{refDateIso:S()}),e=yt(n,r),l=S(),s=t({ledger:n,ipsReport:e,journalEntries:g,latest:i?.(),todayIso:l}),v=new Blob([s],{type:"text/html;charset=utf-8"});Pt(`Global-Flow-Radar-Private-Report-${l}.html`,v);const h=document.getElementById("v9-fifo-warnings");h&&(h.innerHTML='<div class="v9-alert-banner v9-alert-ok">已在本机离线生成打印级《私人资产体检与纪律复盘报告》HTML（零数据上传，双击打开后可一键打印或另存为 PDF）。</div>')}),document.getElementById("btn-v9-export-csv")?.addEventListener("click",()=>{const t=["日期","类型","代码","名称","分类","币种","份额","单价","费用","费率模板","备注"],n=f.map(e=>[e.date,xt(e.type),e.assetKey,e.name,vt[e.category]?.label||e.category,e.currency,e.shares,e.unitPrice,e.fee,e.scheduleId,e.note]);ct(`wealth_fifo_ledger_${S()}.csv`,t,n)}),document.getElementById("btn-v9-import-csv")?.addEventListener("click",()=>{document.getElementById("v9-import-csv-file")?.click()}),document.getElementById("v9-import-csv-file")?.addEventListener("change",async t=>{const n=t.target.files?.[0];if(n)try{const e=await n.text(),{transactions:l,skipped:s}=Lt(e);l.length&&(f.push(...l),F(),B());const v=document.getElementById("v9-fifo-warnings");v&&(v.innerHTML=`<div class="v9-alert-banner v9-alert-ok">CSV 批量导入完成：成功记入 ${l.length} 条流水${s?`（跳过 ${s} 行格式不符记录）`:""}。</div>`)}finally{t.target.value=""}}),document.getElementById("btn-v9-clear-lots")?.addEventListener("click",()=>{f=[],F(),B()}),document.querySelectorAll("[data-v9-tab]").forEach(t=>{t.addEventListener("click",()=>{j=t.dataset.v9Tab,rt()})}),document.getElementById("v9-wd-scope")?.addEventListener("change",T),document.getElementById("v9-wd-amount")?.addEventListener("input",T),document.querySelectorAll("[data-v9-wd-chip]").forEach(t=>{t.addEventListener("click",()=>{const n=document.getElementById("v9-wd-amount");n&&(n.value=t.dataset.v9WdChip,T())})}),z(),document.getElementById("v9-ips-form")?.addEventListener("input",()=>{r={...r,equityMaxPct:Math.max(0,Math.min(100,Number(document.getElementById("v9-ips-eq-max")?.value)||0)),bondMinPct:Math.max(0,Math.min(100,Number(document.getElementById("v9-ips-bd-min")?.value)||0)),goldMinPct:Math.max(0,Math.min(100,Number(document.getElementById("v9-ips-gd-min")?.value)||0)),goldMaxPct:Math.max(0,Math.min(100,Number(document.getElementById("v9-ips-gd-max")?.value)||0)),singleAssetMaxPct:Math.max(5,Math.min(100,Number(document.getElementById("v9-ips-single-max")?.value)||5)),emergencyCashMinCny:Math.max(0,Number(document.getElementById("v9-ips-cash-min")?.value)||0)},it(),C&&W(C),q()}),document.getElementById("btn-v9-ips-reset")?.addEventListener("click",()=>{r={...N},it(),z(),C&&W(C)}),document.getElementById("v9-journal-form")?.addEventListener("submit",t=>{t.preventDefault();const n=Mt({title:document.getElementById("v9-jrn-title")?.value,tag:document.getElementById("v9-jrn-tag")?.value,assetRef:document.getElementById("v9-jrn-asset")?.value,thesis:document.getElementById("v9-jrn-thesis")?.value,disciplineNote:document.getElementById("v9-jrn-discipline")?.value},i?.(),w?.());g.unshift(n),dt(),t.target.reset(),D(),q()}),document.querySelectorAll("[data-v9-jtag]").forEach(t=>{t.addEventListener("click",()=>{V=t.dataset.v9Jtag,document.querySelectorAll("[data-v9-jtag]").forEach(n=>n.classList.toggle("active",n.dataset.v9Jtag===V)),D()})}),document.getElementById("btn-v9-jrn-csv")?.addEventListener("click",()=>{const t=["日期","标签","标题","关联标的","核心依据","纪律核对","快照批次","A股温度","美股温度","中债10Y%","美债10Y%"],n=g.map(e=>[e.date,e.tag,e.title,e.assetRef||"",e.thesis||"",e.disciplineNote||"",e.snapshot?.batch_id||"",e.snapshot?.cn_temp??"",e.snapshot?.us_temp??"",e.snapshot?.cn_10y??"",e.snapshot?.us_10y??""]);ct(`decision_journal_${S()}.csv`,t,n)}),document.getElementById("btn-v9-jrn-json")?.addEventListener("click",()=>{pt(`decision_journal_${S()}.json`,{exported_at:new Date().toISOString(),entries:g})});async function Q(){const t=document.getElementById("v9-vault-pass")?.value||"",n=ht();return Tt(n,t)}function Z(t){const n=document.getElementById("v9-vault-mode")?.value||"replace",e=Dt(t,localStorage,n);return f=J(),r=K(),g=U(),z(),B(),b?.(e),e}function tt(t,n){if(t?.mode==="crdt"&&t.crdtStats){const e=t.crdtStats;return`${n}（CRDT 无损合并：共 ${t.count} 项，新增 ${e.addedLots} 笔批次 / ${e.addedJournals} 条日记，自动消解 ${e.conflictsResolved} 处冲突）。`}return`${n}，已恢复 ${t.count} 项本机个人数据（页面组件已即时刷新）。`}document.getElementById("btn-v9-vault-download")?.addEventListener("click",async()=>{try{const t=await Q(),n=document.getElementById("v9-vault-cipher");n&&(n.value=JSON.stringify(t,null,2)),pt(`global_flow_radar_${S()}.gfrvault.json`,t),k("已完成 PBKDF2-SHA256 (200,000次) + AES-256-GCM 加密并导出 .gfrvault.json 密文文件。","ok")}catch(t){k(t?.message||"加密导出失败","warn")}}),document.getElementById("btn-v9-vault-copy")?.addEventListener("click",async()=>{try{const t=await Q(),n=JSON.stringify(t,null,2),e=document.getElementById("v9-vault-cipher");e&&(e.value=n);try{await navigator.clipboard.writeText(n),k("加密备份已生成并复制，请妥善保存。","ok")}catch{k("加密备份已生成。浏览器未允许复制，请手动复制下方密文。","warn")}}catch(t){k(t?.message||"密文生成失败","warn")}}),document.getElementById("btn-v9-vault-import-file")?.addEventListener("click",()=>{document.getElementById("v9-vault-file")?.click()}),document.getElementById("v9-vault-file")?.addEventListener("change",async t=>{const n=t.target.files?.[0];if(n)try{const e=await n.text(),l=document.getElementById("v9-vault-cipher");l&&(l.value=e);const s=document.getElementById("v9-vault-pass")?.value||"",v=JSON.parse(e),h=await st(v,s),c=Z(h);k(tt(c,"AES-256-GCM 认证解密成功"),"ok")}catch(e){k(e?.message||"文件解密失败，请确认口令与 .gfrvault.json 文件","warn")}finally{t.target.value=""}}),document.getElementById("btn-v9-vault-decrypt-text")?.addEventListener("click",async()=>{try{const t=document.getElementById("v9-vault-cipher")?.value?.trim()||"";if(!t)throw new Error("请先在下方文本框粘贴 gfr-vault-v1 密文 JSON");const n=document.getElementById("v9-vault-pass")?.value||"",e=JSON.parse(t),l=await st(e,n),s=Z(l);k(tt(s,"密文解密并校验通过"),"ok")}catch(t){k(t?.message||"文本解密失败","warn")}}),document.getElementById("btn-v9-gist-push")?.addEventListener("click",async()=>{try{const t=document.getElementById("v9-gist-token")?.value?.trim()||"",n=document.getElementById("v9-gist-id"),e=n?.value?.trim()||"",l=await Q(),s=await gt({action:"push",token:t,gistId:e,vaultObj:l});n&&s.gistId&&(n.value=s.gistId),k(`密文已推送至私有 GitHub Gist（ID: ${s.gistId}，仅密文落云，Token 未持久化）。`,"ok")}catch(t){k(t?.message||"私有 Gist 密文推送失败","warn")}}),document.getElementById("btn-v9-gist-pull")?.addEventListener("click",async()=>{try{const t=document.getElementById("v9-gist-token")?.value?.trim()||"",n=document.getElementById("v9-gist-id")?.value?.trim()||"",e=document.getElementById("v9-vault-pass")?.value||"",l=await gt({action:"pull",token:t,gistId:n}),s=await st(l.vaultObj,e),v=Z(s);k(tt(v,`已从 Gist (${l.gistId}) 拉取密文并本地解密`),"ok")}catch(t){k(t?.message||"私有 Gist 拉取解密失败","warn")}});const nt=document.getElementById("v9-jrn-tag");if(nt&&!nt.options.length)for(const t of Nt){const n=document.createElement("option");n.value=t,n.textContent=t,nt.appendChild(n)}return B(),{refresh:()=>B(),reload:()=>{f=J(),r=K(),g=U(),z(),B()},redrawTheme:()=>B()}}{const i=document.querySelector("#panel-calc[data-deferred]");i&&(i.innerHTML=`<div class="panel-card anchor-sec" id="sec-portfolio">
<div class="pf-heading">
<h3 id="pf-title">持仓与盈亏</h3>
<button class="ctrl-btn btn-xs" id="btn-pf-sync-calc" type="button" disabled>带入资产配置</button>
</div>
<p id="pf-notice" role="status" hidden></p>
<div class="pf-kpi-grid" id="pf-kpis"></div>
<p id="pf-scope" role="status" hidden></p>
<div class="pf-heading" id="pf-actions">
<button class="ctrl-btn active" id="pf-toggle" type="button" aria-expanded="false" aria-controls="pf-add-form">新增持仓</button>
<button class="ctrl-btn" id="btn-pf-import-json" type="button">导入备份</button>
<input type="file" id="pf-import-file" accept="application/json,.json" class="hidden" />
</div>
<details id="pf-manage">
<summary>导出与管理</summary>
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-pf-csv" type="button">导出 CSV</button>
<button class="ctrl-btn btn-xs" id="btn-pf-export-json" type="button">备份 JSON</button>
<button class="ctrl-btn btn-xs btn-danger" id="btn-pf-clear" type="button">清空持仓</button>
</div>
</details>
<form class="pf-add-form" id="pf-add-form" hidden>
<label class="ind-param-field"><span>绑定标的</span><select class="ctrl-select" id="pf-inp-symbol"><option value="">自定义 / 场外手动估值</option></select></label>
<label class="ind-param-field"><span>名称</span><input class="num-input" id="pf-inp-name" type="text" placeholder="如 沪深300ETF 或纯债基金" required /></label>
<label class="ind-param-field"><span>资产分类</span>
<select class="ctrl-select" id="pf-inp-cat">
<option value="bond_short">短期利率债 / 现金类</option>
<option value="bond_mid">中长期利率 / 纯债类</option>
<option value="cn_eq">境内大盘 / 红利指数</option>
<option value="us_eq">海外大盘股票指数</option>
<option value="gold">黄金 / 避险商品</option>
<option value="other">其他资产</option>
</select>
</label>
<label class="ind-param-field"><span>币种</span>
<select class="ctrl-select" id="pf-inp-cur">
<option value="CNY">CNY</option>
<option value="USD">USD</option>
<option value="HKD">HKD</option>
</select>
</label>
<label class="ind-param-field"><span>持有份额</span><input class="num-input" id="pf-inp-shares" type="number" min="0.01" step="0.01" placeholder="份额" required /></label>
<label class="ind-param-field"><span>持仓成本价</span><input class="num-input" id="pf-inp-cost" type="number" min="0" step="0.001" placeholder="单价/净值" required /></label>
<label class="ind-param-field" id="pf-manual-wrap"><span>当前净值 (手动)</span><input class="num-input" id="pf-inp-manual" type="number" min="0" step="0.001" placeholder="留空取成本价" /></label>
<button class="ctrl-btn active" type="submit" style="align-self:end">添加持仓</button>
</form>
<div class="table-scroll" id="pf-holdings">
<table class="market-table">
<thead>
<tr>
<th class="sticky-col">标的 / 名称</th>
<th>分类</th>
<th class="num">份额</th>
<th class="num">成本价</th>
<th class="num">现价 / 净值</th>
<th class="num">折合市值 (CNY)</th>
<th class="num">累计盈亏 (CNY)</th>
<th class="num">收益率</th>
<th class="num">占比</th>
<th class="num">操作</th>
</tr>
</thead>
<tbody id="pf-tbody"></tbody>
</table>
</div>
<div class="chart-foot" id="pf-foot"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v9-fifo">
<div class="card-head wrap-head">
<div>
<h3>分批交易与赎回费</h3>
<p class="card-sub">按买入先后计算持有天数、卖出费用和年化收益。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs active" id="btn-v9-demo" type="button" disabled>载入示例定投批次</button>
<button class="ctrl-btn btn-xs active" id="btn-v18-annual-report" type="button">生成私人年度体检报告 (打印/存PDF)</button>
<button class="ctrl-btn btn-xs" id="btn-v9-sync-calc" type="button">带入资产配置</button>
<button class="ctrl-btn btn-xs" id="btn-v9-import-csv" type="button">批量导入CSV</button>
<input type="file" id="v9-import-csv-file" accept=".csv,text/csv" class="hidden" />
<button class="ctrl-btn btn-xs" id="btn-v9-export-csv" type="button">导出流水CSV</button>
<button class="ctrl-btn btn-xs btn-danger" id="btn-v9-clear-lots" type="button">清空流水</button>
</div>
</div>
<div class="v9-kpi-grid" id="v9-fifo-kpis"></div>
<div id="v9-fifo-warnings"></div>
<div class="v9-wd-panel" id="v9-withdraw-box">
<div class="v9-wd-head">
<div>
<strong>FIFO 赎回手续费与等待省费测算器</strong>
<span class="muted">输入拟提取金额，按先进先出自动核算立即赎回费、7 天 1.5% 短期惩罚敞口，以及多持若干天可省下的手续费</span>
</div>
</div>
<div class="v9-wd-controls">
<label class="ind-param-field" style="flex:1.4;min-width:210px">
<span>提取范围</span>
<select class="ctrl-select" id="v9-wd-scope">
<option value="ALL">全组合跨标的最低费率优先（各基金内部严格 FIFO）</option>
</select>
</label>
<label class="ind-param-field" style="flex:1;min-width:150px">
<span>拟提取金额 (CNY)</span>
<input class="num-input" id="v9-wd-amount" type="number" min="0" step="1000" value="50000" />
</label>
<div class="chip-group" style="align-self:end">
<button class="chip" data-v9-wd-chip="20000" type="button">2万</button>
<button class="chip" data-v9-wd-chip="50000" type="button">5万</button>
<button class="chip" data-v9-wd-chip="80000" type="button">8万</button>
<button class="chip" data-v9-wd-chip="100000" type="button">10万</button>
</div>
</div>
<div id="v9-wd-output"></div>
</div>
<form class="v9-tx-form" id="v9-tx-form">
<label class="ind-param-field"><span>交易日期</span><input class="num-input" id="v9-tx-date" type="date" required /></label>
<label class="ind-param-field"><span>类型</span>
<select class="ctrl-select" id="v9-tx-type">
<option value="buy">买入 / 定投</option>
<option value="reinvest">红利再投资</option>
<option value="sell">卖出 / 赎回</option>
<option value="dividend">现金分红</option>
</select>
</label>
<label class="ind-param-field"><span>联动站内标的 (可选)</span>
<select class="ctrl-select" id="v9-tx-symbol"><option value="">场外基金 / 手动输入</option></select>
</label>
<label class="ind-param-field"><span>标的名称</span><input class="num-input" id="v9-tx-name" type="text" placeholder="如 纯债A类 / 511010" required /></label>
<label class="ind-param-field"><span>资产大类</span>
<select class="ctrl-select" id="v9-tx-cat">
<option value="bond_short">短债 / 现金垫</option>
<option value="bond_mid">中长利率 / 纯债</option>
<option value="cn_eq">境内权益 / 红利</option>
<option value="us_eq">海外权益指数</option>
<option value="gold">黄金 / 避险商品</option>
<option value="cash">活期 / 货币现金</option>
<option value="other">其他资产</option>
</select>
</label>
<label class="ind-param-field"><span>币种</span>
<select class="ctrl-select" id="v9-tx-cur">
<option value="CNY">CNY</option>
<option value="USD">USD</option>
<option value="HKD">HKD</option>
</select>
</label>
<label class="ind-param-field"><span>份额 (分红可填0)</span><input class="num-input" id="v9-tx-shares" type="number" min="0" step="0.01" placeholder="份额" required /></label>
<label class="ind-param-field"><span>单价/净值 (或分红额)</span><input class="num-input" id="v9-tx-price" type="number" min="0" step="0.0001" placeholder="净值/单价" required /></label>
<label class="ind-param-field"><span>手续费</span><input class="num-input" id="v9-tx-fee" type="number" min="0" step="0.01" value="0" /></label>
<label class="ind-param-field"><span>赎回费率模板</span>
<select class="ctrl-select" id="v9-tx-sched">
<option value="bond_a">公募A类阶梯(&lt;7天1.5%/&lt;30天0.5%/&lt;1年0.1%/满1年0%)</option>
<option value="bond_short">短债阶梯(&lt;7天1.5%/&lt;30天0.1%/满30天0%)</option>
<option value="fund_c">C类份额(&lt;7天1.5%/满7天0%)</option>
<option value="etf_exchange">场内ETF(约0.03%佣金)</option>
<option value="cash_free">货币/现金(0赎回费)</option>
</select>
</label>
<label class="ind-param-field"><span>备注 (可选)</span><input class="num-input" id="v9-tx-note" type="text" placeholder="如 月度定投" /></label>
<button class="ctrl-btn active" type="submit" style="align-self:end">记入流水</button>
</form>
<div class="toolbar" style="margin:10px 0 8px">
<button class="ctrl-btn btn-xs active" data-v9-tab="lots" type="button">在途 FIFO 批次与降费倒计时</button>
<button class="ctrl-btn btn-xs" data-v9-tab="txs" type="button">全部原始交易流水</button>
</div>
<div class="table-scroll" id="v9-lots-wrap">
<table class="market-table">
<thead>
<tr>
<th class="sticky-col">标的 / 费率模板</th>
<th>买入日</th>
<th class="num">已持有</th>
<th class="num">剩余份额</th>
<th class="num">现价/净值</th>
<th class="num">折合市值 (CNY)</th>
<th class="num">批次浮盈</th>
<th>当前赎回费档</th>
<th>降费倒计时</th>
<th class="num">立赎费用</th>
</tr>
</thead>
<tbody id="v9-lots-tbody"></tbody>
</table>
</div>
<div class="table-scroll hidden" id="v9-txs-wrap">
<table class="market-table">
<thead>
<tr>
<th class="sticky-col">标的 / 分类</th>
<th>交易日期</th>
<th>类型</th>
<th class="num">份额</th>
<th class="num">单价/分红</th>
<th class="num">费用</th>
<th>费率模板</th>
<th>备注</th>
<th class="num">操作</th>
</tr>
</thead>
<tbody id="v9-tx-tbody"></tbody>
</table>
</div>
<div class="chart-foot">注：公募基金默认按自然日先进先出 (FIFO) 核销份额，红利再投资新份额自再投确认日起重新计算持有天数；具体费率以对应基金招募说明书为准，本工具仅作数学测算。</div>
</div>
<div class="panel-card anchor-sec" id="sec-v17-statement-import">
<div class="card-head wrap-head">
<div>
<h3>导入账单 <span class="badge badge-ok" id="v17-idb-status-badge">检测 IndexedDB 中</span></h3>
<p class="card-sub">在本机读取 CSV 或 TSV 文件。先确认预览，再把新交易记到账本里。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-v17-idb-sync" type="button">立即镜像同步至 IndexedDB</button>
<button class="ctrl-btn btn-xs" id="btn-v17-stmt-sample" type="button">载入示例券商/基金账单</button>
<button class="ctrl-btn btn-xs" id="btn-v17-stmt-file-btn" type="button">选择本地 CSV / TSV 文件</button>
<input type="file" id="v17-stmt-file" accept=".csv,.tsv,.txt,text/csv,text/plain" class="hidden" />
</div>
</div>
<div class="v9-snap-preview" id="v17-idb-detail">正在核验 IndexedDB 主权账本存储状态...</div>
<div id="v17-stmt-toast" class="v9-alert-banner v9-alert-ok hidden"></div>
<textarea class="v9-vault-cipher" id="v17-stmt-text" rows="4" placeholder="在此粘贴券商导出的交割单或公募基金对账单（逗号 CSV / 制表符 TSV 均可，自动跳过标题废行，100% 浏览器本地解析零上传）..."></textarea>
<div class="toolbar" style="justify-content:space-between;margin:8px 0">
<button class="ctrl-btn btn-xs" id="btn-v17-stmt-parse" type="button">本地解析并预览去重结果</button>
<button class="btn-primary" id="btn-v17-stmt-commit" type="button" disabled>确认导入无重复流水至 FIFO 账本</button>
</div>
<div id="v17-stmt-preview"></div>
</div>
<div class="panel-header anchor-sec" id="sec-calc-main">
<div>
<h2>资产配置计算器</h2>
<p class="panel-sub">输入保存在当前浏览器，可随时调整。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn" id="btn-preset-equal" type="button">平均分配</button>
<button class="ctrl-btn" id="btn-preset-classic" type="button">60 / 30 / 10 示例</button>
<button class="ctrl-btn btn-danger" id="btn-clear-local" type="button">清除本地数据</button>
</div>
</div>
<div class="grid-calc">
<div class="panel-card">
<div class="card-head wrap-head">
<div>
<h3>当前市值与目标比例</h3>
<p class="card-sub">各类资产的目标比例加起来应为 100%。</p>
</div>
<div class="total-chip" id="calc-total-chip">合计：¥0.00</div>
</div>
<div class="calc-rows" id="calc-rows"></div>
<div class="sum-status" id="calc-sum-status"></div>
<div class="inflow-block">
<label for="calc-inflow">
<strong>新增资金按缺口数学分摊试算（元）</strong>
<span class="muted">纯算术分摊计算，不含申赎费与限购因素</span>
</label>
<div class="inflow-row">
<input id="calc-inflow" class="num-input" type="number" min="0" step="100" value="0" />
<div class="chip-group">
<button class="chip" data-inflow="1000" type="button">1,000</button>
<button class="chip" data-inflow="5000" type="button">5,000</button>
<button class="chip" data-inflow="10000" type="button">10,000</button>
<button class="chip" data-inflow="0" type="button">清零</button>
</div>
</div>
</div>
</div>
<div class="panel-card">
<div class="card-head">
<div>
<h3>离目标还有多远</h3>
<p class="card-sub">标出偏离目标超过 5 个百分点的类别。</p>
</div>
</div>
<div class="donut-wrap" id="calc-donut"></div>
<div class="rebal-list" id="calc-result-list"></div>
</div>
</div>
<div class="panel-card anchor-sec" id="sec-v14-payday">
<div class="card-head wrap-head">
<div>
<h3>分配新增资金 <span class="badge badge-ok" id="v14-target-sum-badge">目标合计 100.0%</span></h3>
<p class="card-sub">只用新钱补足低于目标的资产。溢价或市场温度过高时，先留作现金。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs active" data-v14-tpl="balanced_30_70" type="button">股债金稳健 (30/60/10)</button>
<button class="ctrl-btn btn-xs" data-v14-tpl="all_weather" type="button">全天候参照 (30/55/15)</button>
<button class="ctrl-btn btn-xs" data-v14-tpl="barbell_defensive" type="button">哑铃防守 (25/65/10)</button>
<button class="ctrl-btn btn-xs" data-v14-tpl="from_ledger" type="button">从 FIFO 账本导入</button>
</div>
</div>
<div class="v14-controls-grid">
<label class="ind-param-field">
<span>本次新增发薪/定投资金 (CNY)</span>
<input class="num-input" id="v14-payday-amount" type="number" min="100" step="500" value="5000" />
</label>
<div class="ind-param-field">
<span>快捷金额</span>
<div class="chip-row">
<button class="chip" data-v14-amt="2000" type="button">2千</button>
<button class="chip" data-v14-amt="5000" type="button">5千</button>
<button class="chip" data-v14-amt="10000" type="button">1万</button>
<button class="chip" data-v14-amt="20000" type="button">2万</button>
<button class="chip" data-v14-amt="50000" type="button">5万</button>
</div>
</div>
<label class="ind-param-field">
<span>QDII 高溢价保护上限 (%)</span>
<input class="num-input" id="v14-qdii-max" type="number" min="0.5" max="20" step="0.5" value="3.5" />
</label>
<label class="ind-param-field">
<span>熔断资金暂存至</span>
<select class="ctrl-select" id="v14-park-cat">
<option value="bond_short">短债 / 现金垫</option>
<option value="cash">活期 / 货币现金</option>
</select>
</label>
</div>
<div class="v14-guard-bar">
<label class="v10-check-label">
<input type="checkbox" id="v14-guard-qdii" checked />
<span>跨境基金溢价过高时，暂留现金</span>
</label>
<label class="v10-check-label">
<input type="checkbox" id="v14-guard-overheat" checked />
<span>触发高位过热条件时，暂留现金</span>
</label>
</div>
<div class="v9-kpi-grid v14-kpi-grid">
<div class="v9-kpi-box">
<span class="muted">注入后预估总资产</span>
<strong id="v14-kpi-after-total">—</strong>
<span class="muted">当前账本 + 本次新增资金</span>
</div>
<div class="v9-kpi-box">
<span class="muted">最大权重偏离收敛</span>
<strong id="v14-kpi-drift">—</strong>
<span class="muted">注入前 &rarr; 免卖单注入后</span>
</div>
<div class="v9-kpi-box">
<span class="muted">高溢价/过热熔断保护</span>
<strong id="v14-kpi-guarded">—</strong>
<span class="muted">触发项自动转入安全垫暂存</span>
</div>
<div class="v9-kpi-box">
<span class="muted">再平衡状态</span>
<strong id="v14-kpi-status">—</strong>
<span class="muted">对比自设 IPS 容忍带</span>
</div>
</div>
<div id="v14-payday-toast" class="v9-alert-banner v9-alert-ok hidden"></div>
<div class="table-wrap" style="margin-top:10px">
<table class="data-table compact-table">
<thead>
<tr>
<th>资产大类 / 当前市值</th>
<th class="num">自设目标 (%)</th>
<th>对应执行标的</th>
<th class="num">注入前偏离</th>
<th>溢价 / 位置保护</th>
<th class="num">本次分配 (CNY)</th>
<th class="num">估算份数</th>
<th class="num">注入后占比 (偏离)</th>
</tr>
</thead>
<tbody id="v14-payday-tbody"></tbody>
</table>
</div>
<div class="v14-visual-wrap" id="v14-drift-svg-host"></div>
<div id="v14-trim-host" style="margin-top:10px"></div>
<div class="toolbar v14-actions-bar">
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-v14-normalize" type="button">归一化目标至 100%</button>
<button class="ctrl-btn btn-xs" id="btn-v14-export-csv" type="button">导出本月执行单 CSV</button>
</div>
<button class="btn-primary" id="btn-v14-commit" type="button">记到账本并保存日记</button>
</div>
<p class="muted" style="font-size:11.5px;margin:8px 0 0">数学模型说明：免卖单分配采用非负注水 KKT 精确求解，最小化新增资金注入后的权重 L2 偏离度；所有目标比例、熔断阈值与执行记录 100% 保存于本机浏览器（并已纳入 AES-256-GCM 加密保险箱），仅供个人纪律执行核对，不构成投资建议。</p>
</div>
<div class="panel-card anchor-sec" id="sec-v19-rebalance">
<div class="card-head wrap-head">
<div>
<h3>调整目标比例 <span class="badge badge-neutral" id="v19-rb-badge">正在计算</span></h3>
<p class="card-sub">历史基准占 70%，政策和周期占 30%。可以给每类资产设调整上限。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs active" data-v19-rb-tpl="payday_current" type="button">当前目标比例</button>
<button class="ctrl-btn btn-xs" data-v19-rb-tpl="balanced_30_70" type="button">稳健 30/60/10</button>
<button class="ctrl-btn btn-xs" data-v19-rb-tpl="all_weather" type="button">全天候 30/55/15</button>
<button class="ctrl-btn btn-xs" data-v19-rb-tpl="barbell_defensive" type="button">哑铃 25/65/10</button>
</div>
</div>
<div class="v19-rb-ctrl-bar">
<div class="ind-param-field">
<span>单大类防漂移上限 (±Max Tilt)</span>
<div class="range-group" role="group" aria-label="单大类最大偏移上限">
<button class="range-btn" data-v19-rb-cap="5" type="button">±5% 严格</button>
<button class="range-btn active" data-v19-rb-cap="10" type="button">±10% 标准</button>
<button class="range-btn" data-v19-rb-cap="15" type="button">±15% 弹性</button>
</div>
</div>
<label class="ind-param-field v19-rb-fwd-wrap">
<span>前瞻校准权重占比：<strong id="v19-rb-fwd-val">30% (量化 70%)</strong></span>
<input type="range" id="v19-rb-fwd-slider" min="0" max="45" step="5" value="30" />
</label>
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-v19-rb-reset-views" type="button">恢复模型默认值</button>
<button class="btn-primary" id="btn-v19-rb-apply-v14" type="button">用于分配新增资金</button>
</div>
</div>
<div id="v19-rb-toast" class="v9-alert-banner v9-alert-ok hidden"></div>
<div class="v9-kpi-grid" style="margin:10px 0">
<div class="v9-kpi-box">
<span class="muted">量化基准 / 前瞻校准配比</span>
<strong id="v19-rb-kpi-split">—</strong>
<span class="muted">量化占主导、前瞻做有界微调</span>
</div>
<div class="v9-kpi-box">
<span class="muted">最大单类偏移幅度</span>
<strong id="v19-rb-kpi-max">—</strong>
<span class="muted">盒式投影严格守住边界与 100% 守恒</span>
</div>
<div class="v9-kpi-box">
<span class="muted">单边权重调整幅度</span>
<strong id="v19-rb-kpi-turn">—</strong>
<span class="muted">可通过发薪日新增资金渐进收敛</span>
</div>
<div class="v9-kpi-box">
<span class="muted">最差极端情景抗压表现</span>
<strong id="v19-rb-kpi-tail">—</strong>
<span class="muted">括号内为相对原量化基准的改善值</span>
</div>
</div>
<div class="v19-rb-visual-split">
<div class="v14-visual-wrap" id="v19-rb-svg-host"></div>
<div id="v19-rb-stress-host"></div>
</div>
<div class="table-wrap" style="margin-top:10px">
<table class="data-table compact-table">
<thead>
<tr>
<th>资产大类与实时归因依据</th>
<th class="num">量化基准</th>
<th>前瞻信号微调 (−1 谨慎 ~ +1 积极)</th>
<th class="num">校准权重</th>
<th class="num">变动</th>
<th class="num">允许区间</th>
</tr>
</thead>
<tbody id="v19-rb-tbody"></tbody>
</table>
</div>
<p class="muted" style="font-size:11.5px;margin:8px 0 0">说明：有界投影严格约束单类偏移并保证总权重 100%，右侧压力对照按标准化 ¥10 万本金测算，不构成配置建议。</p>
</div>
<div class="panel-card anchor-sec" id="sec-v9-ips">
<div class="card-head wrap-head">
<div>
<h3>持仓分布与投资纪律 <span class="badge badge-neutral" id="v9-ips-badge">等待账本数据</span></h3>
<p class="card-sub">按资产和币种拆开持仓，检查有没有超出你设的范围。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-v9-ips-reset" type="button">恢复默认护栏</button>
</div>
</div>
<div class="v9-xray-grid">
<div class="v9-xray-panel">
<div class="v9-xray-title">按资产类别（人民币）</div>
<div id="v9-xray-cat"></div>
</div>
<div class="v9-xray-panel">
<div class="v9-xray-title">按持有币种</div>
<div id="v9-xray-cur"></div>
</div>
</div>
<div class="v9-snap-preview" id="v105-xray-duration">录入定投批次后自动测算组合加权修正久期与利率 +50bp 静态敏感度。</div>
<form class="v9-ips-form" id="v9-ips-form">
<label class="ind-param-field"><span>权益上限 (%)</span><input class="num-input" id="v9-ips-eq-max" type="number" min="0" max="100" step="1" /></label>
<label class="ind-param-field"><span>固收底线 (%)</span><input class="num-input" id="v9-ips-bd-min" type="number" min="0" max="100" step="1" /></label>
<label class="ind-param-field"><span>黄金下限 (%)</span><input class="num-input" id="v9-ips-gd-min" type="number" min="0" max="100" step="1" /></label>
<label class="ind-param-field"><span>黄金上限 (%)</span><input class="num-input" id="v9-ips-gd-max" type="number" min="0" max="100" step="1" /></label>
<label class="ind-param-field"><span>单标的上限 (%)</span><input class="num-input" id="v9-ips-single-max" type="number" min="5" max="100" step="1" /></label>
<label class="ind-param-field"><span>应急流动垫底线 (CNY)</span><input class="num-input" id="v9-ips-cash-min" type="number" min="0" step="1000" /></label>
</form>
<div class="v9-ips-list" id="v9-ips-list"></div>
<div class="chart-foot">注：投资宪章 (IPS) 所有参数完全由您本人设定并仅保存在当前浏览器，页面仅做客观数学偏离比对，不构成任何配置建议。</div>
</div>
<div class="panel-card anchor-sec" id="sec-v16-war-room">
<div class="card-head wrap-head">
<div>
<h3>宏观变化对持仓的影响 <span class="badge badge-neutral" id="v16-war-source-badge">检测组合中</span></h3>
<p class="card-sub">调整利率、汇率等条件，看哪些持仓影响最大。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs active" data-v16-scen="stagflation_2022" type="button">2022 滞胀股债双杀</button>
<button class="ctrl-btn btn-xs" data-v16-scen="cn_easing" type="button">国内超预期降息</button>
<button class="ctrl-btn btn-xs" data-v16-scen="us_recession" type="button">海外硬着陆避险</button>
<button class="ctrl-btn btn-xs" data-v16-scen="usd_surge" type="button">美元急升通胀反复</button>
<button class="ctrl-btn btn-xs" data-v16-scen="reflation_boom" type="button">全球温和再通胀</button>
<button class="ctrl-btn btn-xs" data-v16-scen="reset_zero" type="button">归零基准</button>
</div>
</div>
<div class="v16-sliders-grid">
<label class="v16-slider-card">
<div class="v16-slider-head"><span>美债 10Y 利率冲击 (Δy_US)</span><strong id="v16-val-us">+150 bp</strong></div>
<input type="range" id="v16-shock-us" min="-200" max="200" step="10" value="150" />
<span class="muted">影响美债久期/凸性、黄金实际利率及美股估值</span>
</label>
<label class="v16-slider-card">
<div class="v16-slider-head"><span>中债 10Y 利率冲击 (Δy_CN)</span><strong id="v16-val-cn">+20 bp</strong></div>
<input type="range" id="v16-shock-cn" min="-100" max="100" step="5" value="20" />
<span class="muted">影响国内短债/5Y/10Y/30Y 国债二阶非线性定价</span>
</label>
<label class="v16-slider-card">
<div class="v16-slider-head"><span>美元 / 人民币汇率冲击 (ΔFX)</span><strong id="v16-val-fx">+8%</strong></div>
<input type="range" id="v16-shock-fx" min="-10" max="10" step="1" value="8" />
<span class="muted">正值代表美元走强，增厚美元/QDII/人民币黄金资产</span>
</label>
<label class="v16-slider-card">
<div class="v16-slider-head"><span>全球权益风险溢价冲击 (ΔERP)</span><strong id="v16-val-eq">-22%</strong></div>
<input type="range" id="v16-shock-eq" min="-30" max="20" step="1" value="-22" />
<span class="muted">按宽基/红利/成长风格 Beta 映射，暴跌时触发黄金避险</span>
</label>
</div>
<div class="v9-kpi-grid" style="margin-top:10px">
<div class="v9-kpi-box">
<span class="muted">冲击后组合预估净值</span>
<strong id="v16-kpi-after">—</strong>
<span class="muted">按实时市值叠加四维冲击</span>
</div>
<div class="v9-kpi-box">
<span class="muted">组合净值总变动</span>
<strong id="v16-kpi-delta">—</strong>
<span class="muted">含利率、权益、汇率与凸性合计</span>
</div>
<div class="v9-kpi-box">
<span class="muted">最大拖累来源</span>
<strong id="v16-kpi-drag">—</strong>
<span class="muted">该情景下亏损贡献最大持仓</span>
</div>
<div class="v9-kpi-box">
<span class="muted">最强对冲护盾</span>
<strong id="v16-kpi-hedge">—</strong>
<span class="muted">该情景下发挥缓冲作用的资产</span>
</div>
</div>
<div class="v16-factor-strip" id="v16-factor-strip"></div>
<div class="v14-visual-wrap" id="v16-war-svg-host"></div>
<div class="table-wrap" style="margin-top:10px">
<table class="data-table compact-table">
<thead>
<tr>
<th>持仓标的 / 币种 / 修正久期</th>
<th class="num">基准市值</th>
<th class="num">利率+凸性</th>
<th class="num">权益风险</th>
<th class="num">汇率折算</th>
<th class="num">综合涨跌</th>
<th class="num">盈亏变动 (CNY)</th>
<th class="num">冲击后市值</th>
</tr>
</thead>
<tbody id="v16-war-tbody"></tbody>
</table>
</div>
<p class="muted" style="font-size:11.5px;margin:8px 0 0">数学模型说明：债券采用二阶泰勒展开（−D·Δy + ½·C·Δy²），权益按风格 Beta 与估值久期映射，黄金计入实际利率敏感度及极端风险事件避险溢价；仅作本地情景压力推演，不构成市场预测或投资建议。</p>
</div>
<div class="panel-card sandbox-card anchor-sec" id="sec-stress-sandbox">
<div class="card-head wrap-head">
<div>
<h3>组合压力测试</h3>
<p class="card-sub" id="sandbox-basis-note">用资产配置里的市值或目标比例，估算组合在极端行情下的变化。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs" data-scenario="eq_crash" type="button">权益回撤 25%</button>
<button class="ctrl-btn btn-xs" data-scenario="rate_up" type="button">利率上行 +80bp</button>
<button class="ctrl-btn btn-xs" data-scenario="rate_down" type="button">利率下行 -50bp</button>
<button class="ctrl-btn btn-xs" data-scenario="reset" type="button">重置为 0</button>
</div>
</div>
<div class="sandbox-grid">
<div class="sandbox-sliders" id="sandbox-sliders">
<div class="slider-row">
<div class="slider-top"><span>海外大盘股票涨跌</span><strong id="val-sim-us">0%</strong></div>
<input type="range" id="sim-us" min="-35" max="35" step="1" value="0" />
</div>
<div class="slider-row">
<div class="slider-top"><span>境内大盘 / 红利涨跌</span><strong id="val-sim-cn">0%</strong></div>
<input type="range" id="sim-cn" min="-35" max="35" step="1" value="0" />
</div>
<div class="slider-row">
<div class="slider-top"><span>中债收益率变动（短债约2Y / 中长债约5.5Y久期反向估算）</span><strong id="val-sim-rate">0 bp</strong></div>
<input type="range" id="sim-rate" min="-100" max="150" step="5" value="0" />
</div>
<div class="slider-row">
<div class="slider-top"><span>黄金 / 避险商品涨跌</span><strong id="val-sim-gold">0%</strong></div>
<input type="range" id="sim-gold" min="-25" max="35" step="1" value="0" />
</div>
</div>
<div class="sandbox-output" id="sandbox-output"></div>
</div>
<div class="chart-foot">债券价格变动约等于负的修正久期乘以利率变化。模拟未计入资产间联动。</div>
</div>
<div class="panel-card anchor-sec" id="sec-v17-life-planner">
<div class="card-head wrap-head">
<div>
<h3>退休现金流与提取率</h3>
<p class="card-sub">把存款、未来的大笔支出和退休开销放在一起，估算资金能用多久。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-v17-sync-ledger" type="button">从 FIFO 账本同步当前资产</button>
<button class="ctrl-btn btn-xs active" id="btn-v17-life-run" type="button">重新推演 1,500 路径</button>
</div>
</div>
<div class="v17-controls-grid">
<label class="ind-param-field"><span>当前年龄</span><input class="num-input" id="v17-age-now" type="number" min="18" max="75" value="30" /></label>
<label class="ind-param-field"><span>目标退休年龄</span><input class="num-input" id="v17-age-retire" type="number" min="25" max="85" value="52" /></label>
<label class="ind-param-field"><span>推演终点年龄</span><input class="num-input" id="v17-age-horizon" type="number" min="55" max="100" value="85" /></label>
<label class="ind-param-field"><span>通胀假设 (%/年)</span><input class="num-input" id="v17-inflation" type="number" min="0" max="8" step="0.1" value="2.2" /></label>
<label class="ind-param-field"><span>当前金融资产 (CNY)</span><input class="num-input" id="v17-cur-assets" type="number" min="0" step="10000" value="250000" /></label>
<label class="ind-param-field"><span>退休前月度定投 (CNY)</span><input class="num-input" id="v17-monthly-save" type="number" min="0" step="500" value="6000" /></label>
<label class="ind-param-field"><span>退休后年支出 (现值 CNY)</span><input class="num-input" id="v17-retire-spend" type="number" min="12000" step="10000" value="120000" /></label>
<label class="ind-param-field"><span>参照配置组合风险档</span>
<select class="ctrl-select" id="v17-profile">
<option value="balanced_30_70" selected>股债金稳健 (30股/60债/10金)</option>
<option value="all_weather">全天候四象限 (30股/55债/15金)</option>
<option value="growth_60_40">均衡成长 (60股/30债/10金)</option>
<option value="defensive_15_85">保守固收 (15股/75债/10金)</option>
</select>
</label>
</div>
<div class="v17-events-bar">
<div class="v17-events-pills" id="v17-life-events-list"></div>
<div class="v17-ev-add-row">
<input class="num-input" id="v17-ev-age" type="number" min="18" max="95" placeholder="年龄 (如38)" style="width:92px" />
<input class="num-input" id="v17-ev-label" type="text" maxlength="28" placeholder="大额节点名称 (如 换车/教育金)" style="flex:1;min-width:140px" />
<input class="num-input" id="v17-ev-amt" type="number" step="10000" placeholder="金额(负数为支出)" style="width:140px" />
<button class="ctrl-btn btn-xs" id="btn-v17-add-event" type="button">添加人生节点</button>
</div>
</div>
<div class="v9-kpi-grid" style="margin-top:10px">
<div class="v9-kpi-box">
<span class="muted">全周期不断流存活率</span>
<strong id="v17-kpi-survival">—</strong>
<span class="muted">1,500 条含危机肥尾路径占比</span>
</div>
<div class="v9-kpi-box">
<span class="muted">退休时资产 (今日购买力)</span>
<strong id="v17-kpi-retire-med">—</strong>
<span class="muted">中位数 (P50) 与 P10 压力下限</span>
</div>
<div class="v9-kpi-box">
<span class="muted">≥90% 存活率安全提领率</span>
<strong id="v17-kpi-safe-swr">—</strong>
<span class="muted">退休后每年按通胀上调提领</span>
</div>
<div class="v9-kpi-box">
<span class="muted">对应 FIRE 目标资产额</span>
<strong id="v17-kpi-fire-target">—</strong>
<span class="muted">按所选组合安全提领率反推</span>
</div>
</div>
<div class="v15-split">
<div class="v15-visual-box" id="v17-life-fan-host"></div>
<div class="v15-visual-box" id="v17-swr-bar-host"></div>
</div>
<p class="muted" style="font-size:11.5px;margin:8px 0 0">模拟按扣除通胀后的购买力计算，实际结果取决于收益、支出和提款顺序。</p>
</div>
<div class="panel-card anchor-sec" id="sec-v9-journal">
<div class="card-head wrap-head">
<div>
<h3>复盘日记</h3>
<p class="card-sub">保存想法时，自动记下当时的市场温度、利率和数据日期。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-v9-jrn-csv" type="button">导出日记CSV</button>
<button class="ctrl-btn btn-xs" id="btn-v9-jrn-json" type="button">导出日记JSON</button>
</div>
</div>
<div class="v9-snap-preview" id="v9-journal-snap-preview"></div>
<form class="v9-journal-form" id="v9-journal-form">
<div class="v9-jrn-row">
<label class="ind-param-field" style="flex:1.4;min-width:180px"><span>标题 / 摘要</span><input class="num-input" id="v9-jrn-title" type="text" placeholder="如 季度定投纪律复核" required /></label>
<label class="ind-param-field" style="flex:0.7;min-width:120px"><span>标签</span><select class="ctrl-select" id="v9-jrn-tag"></select></label>
<label class="ind-param-field" style="flex:0.8;min-width:140px"><span>关联标的 (可选)</span><input class="num-input" id="v9-jrn-asset" type="text" placeholder="如 510300 / 511010" /></label>
</div>
<div class="v9-jrn-row">
<label class="ind-param-field" style="flex:1.5;min-width:220px"><span>客观依据与思考过程</span><textarea class="v9-textarea" id="v9-jrn-thesis" rows="2" placeholder="记录当时的客观数据背景、思考逻辑或待观察触发条件..."></textarea></label>
<label class="ind-param-field" style="flex:1;min-width:180px"><span>IPS 纪律核对备忘 (可选)</span><textarea class="v9-textarea" id="v9-jrn-discipline" rows="2" placeholder="是否符合个人宪章护栏、是否避开短期 7 天高费区间..."></textarea></label>
<button class="ctrl-btn active" type="submit" style="align-self:end">保存日记</button>
</div>
</form>
<div class="chip-group" style="margin:10px 0">
<button class="chip active" data-v9-jtag="ALL" type="button">全部</button>
<button class="chip" data-v9-jtag="纪律执行" type="button">纪律执行</button>
<button class="chip" data-v9-jtag="定期复盘" type="button">定期复盘</button>
<button class="chip" data-v9-jtag="观察备忘" type="button">观察备忘</button>
<button class="chip" data-v9-jtag="费率优化" type="button">费率优化</button>
<button class="chip" data-v9-jtag="风险自检" type="button">风险自检</button>
</div>
<div class="v9-journal-list" id="v9-journal-list"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v9-vault">
<div class="card-head wrap-head">
<div>
<h3>加密备份与恢复 <span class="badge badge-ok" id="v9-vault-crypto-badge">AES-256-GCM 就绪</span></h3>
<p class="card-sub">在本机加密账本、日记和自选，再导出到其他设备。</p>
</div>
</div>
<div class="muted" id="v9-vault-summary" style="margin-bottom:10px;font-size:12.5px"></div>
<div id="v9-vault-msg" class="v9-alert-banner hidden"></div>
<div class="v9-vault-controls">
<label class="ind-param-field" style="flex:1.4;min-width:220px">
<span>加密 / 解密主口令（至少 6 位，仅驻留内存永不落盘）</span>
<input class="num-input" id="v9-vault-pass" type="password" autocomplete="off" placeholder="输入自定义强口令..." />
</label>
<label class="ind-param-field" style="flex:0.7;min-width:150px">
<span>解密恢复模式</span>
<select class="ctrl-select" id="v9-vault-mode">
<option value="crdt" selected>CRDT 智能合并 (手机+电脑双端无损合流)</option>
<option value="replace">完整覆盖恢复</option>
<option value="merge">按 Key 增量覆盖</option>
</select>
</label>
</div>
<div class="toolbar" style="margin:10px 0">
<button class="ctrl-btn active" id="btn-v9-vault-download" type="button">加密并下载 .gfrvault</button>
<button class="ctrl-btn" id="btn-v9-vault-copy" type="button">生成并复制密文</button>
<button class="ctrl-btn" id="btn-v9-vault-import-file" type="button">导入 .gfrvault 解密</button>
<input type="file" id="v9-vault-file" accept=".json,.gfrvault,application/json" class="hidden" />
<button class="ctrl-btn" id="btn-v9-vault-decrypt-text" type="button">解密下方密文并恢复</button>
</div>
<textarea class="v9-vault-cipher" id="v9-vault-cipher" rows="4" placeholder="加密后的 gfr-vault-v1 (AES-256-GCM) 密文 JSON 将显示于此；也可将其他设备的密文粘贴至此处点击解密恢复..."></textarea>
<details class="v9-gist-details">
<summary>可选高级功能：零知识私有 GitHub Gist 跨设备同步（仅传输 AES-256-GCM 密文）</summary>
<div class="v9-gist-body">
<p class="muted" style="margin:0 0 8px;font-size:12px">安全边界：仅允许推送加密后的 <code>gfr-vault-v1</code> 密文，系统在代码层拒绝任何明文上传；您临时填入的 Fine-grained Gist Token 与加密主口令绝不写入浏览器本地存储，刷新页面即销毁。</p>
<div class="v9-vault-controls">
<label class="ind-param-field" style="flex:1.2;min-width:200px">
<span>临时 GitHub Token (仅需 gist 权限)</span>
<input class="num-input" id="v9-gist-token" type="password" autocomplete="off" placeholder="ghp_... / github_pat_..." />
</label>
<label class="ind-param-field" style="flex:1;min-width:180px">
<span>私有 Gist ID (首次推送留空自动创建)</span>
<input class="num-input" id="v9-gist-id" type="text" autocomplete="off" placeholder="留空自动新建私有 Gist" />
</label>
<div class="toolbar" style="align-self:end">
<button class="ctrl-btn btn-xs active" id="btn-v9-gist-push" type="button">加密推送至私有 Gist</button>
<button class="ctrl-btn btn-xs" id="btn-v9-gist-pull" type="button">从 Gist 拉取并解密</button>
</div>
</div>
</div>
</details>
</div>
<details class="panel-card fold-card anchor-sec" id="sec-calc-memo">
<summary class="fold-summary">
<span>常用投资术语</span>
<span class="muted">展开 / 收起</span>
</summary>
<div class="study-grid">
<div class="study-item">
<h4>1. 现金分红与红利再投资</h4>
<p>红利再投资可将基金分红自动按除息日净值折算为基金份额，通常免收前端申购费。</p>
</div>
<div class="study-item">
<h4>2. A 类与 C 类份额费率差异</h4>
<p>A 类按笔收取申购费、无年化销售服务费；C 类免申购费但按日计提年化销售服务费。</p>
</div>
<div class="study-item">
<h4>3. 久期与利率反向关系</h4>
<p>债券市场价格与到期收益率呈反向关系，久期越长的债券对利率波动越敏感。</p>
</div>
<div class="study-item">
<h4>4. 短期赎回费与先进先出</h4>
<p>公募基金持有不足 7 个自然日赎回通常适用 1.50% 短期赎回费，分批份额按先进先出计费。</p>
</div>
</div>
</details>`,i.removeAttribute("data-deferred"))}export{wt as buildFifoLotsTableHtml,kt as buildIpsChecklistHtml,It as buildJournalListHtml,Et as buildTxHistoryTableHtml,$t as buildWithdrawalPlanHtml,lt as buildXrayBarSvg,Yt as initWealthOsView};
