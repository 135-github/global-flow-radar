import"./studio-panel-styles-ByW8jswg.js";import{G as Z,y as ct,D as dt,n as ot,f as A,e as d,g as ut,a as U,v as D}from"./opening-At0w95eN.js";import"../main-CCO1OXAU.js";import{RADAR_PRESETS as tt,RADAR_STORAGE_KEY as et,TRANCHE_STYLES as at,resolveRules as st,scanAllInstruments as vt,runSetupEventStudy as pt,buildTranchePlan as mt}from"./signalScanner-CDv7tVqO.js";import{e as ht,b as bt}from"./regimeValidity-_zDC6w5c.js";{const e=document.createElement("style");e.dataset.studio="signalRadarView",e.textContent=`.v12-compliance-note{padding:6px 10px;border-radius:var(--radius-sm);margin-bottom:10px;background:transparent;border-left:2px solid var(--border-strong);font-size:11.5px;color:var(--text-dim);line-height:1.5}.v12-preset-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:12px}.v12-preset-card{text-align:left;padding:11px 13px;border-radius:var(--radius-sm);background:var(--panel-alt);border:1px solid var(--border);color:var(--text);cursor:pointer;display:flex;flex-direction:column;gap:4px;transition:border-color .15s,background .15s,transform .12s}.v12-preset-card strong{font-size:13.5px}.v12-preset-card span{font-size:11.5px;color:var(--text-sec);line-height:1.45}.v12-preset-card:hover{border-color:var(--accent)}.v12-preset-card.active{border-color:var(--accent);background:var(--accent-soft);box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 45%,transparent)}.v12-kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.v12-kpi-card{padding:11px 14px;border-radius:var(--radius-sm);background:var(--panel-alt);border:1px solid var(--border);transition:border-color .15s ease}.v12-kpi-card:hover{border-color:var(--border-strong)}.v12-kpi-lbl{font-size:11.5px;color:var(--text-sec);margin-bottom:4px}.v12-kpi-val{font-size:19px;font-weight:700;letter-spacing:-.015em;font-variant-numeric:tabular-nums}.v12-rules-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}.v12-rules-grid .ind-param-field{min-width:0}.v12-rules-grid input{width:100%;min-width:0;box-sizing:border-box}.v12-matrix-scroll{max-height:420px;overflow-y:auto}
`,document.head.prepend(e)}function gt(){try{const e=JSON.parse(localStorage.getItem(et)||"null");if(e&&typeof e=="object")return{...e,budget:Number.isFinite(e.budget)&&e.budget>=100?e.budget:1e4,trancheStyle:Object.hasOwn(at,e.trancheStyle)?e.trancheStyle:"pyramid"}}catch{}return{presetId:"balanced",budget:1e4,trancheStyle:"pyramid"}}function j(e){try{localStorage.setItem(et,JSON.stringify(e))}catch{}}function yt(){const e=new Set;try{const g=JSON.parse(localStorage.getItem("gfr_wealth_lots_v1")||"[]");if(Array.isArray(g)){const n=new Map;for(const o of g){const u=String(o?.symbol||o?.assetKey||"").trim().toUpperCase();if(!u)continue;const k=Number(o?.shares)||0;o?.type==="buy"||o?.type==="reinvest"?n.set(u,(n.get(u)||0)+k):o?.type==="sell"&&n.set(u,(n.get(u)||0)-k)}for(const[o,u]of n.entries())u>1e-6&&e.add(o)}const a=JSON.parse(localStorage.getItem("gfr_portfolio_v1")||"[]");if(Array.isArray(a))for(const n of a){const o=String(n?.symbolId||n?.id||"").trim().toUpperCase();o&&Number(n?.shares||n?.amount||0)>0&&e.add(o)}}catch{}return e}function nt(e){return`<span class="v12-status-pill ${{strong:"v12-pill-strong",entry:"v12-pill-entry",trend:"v12-pill-trend",overheat:"v12-pill-overheat",neutral:"v12-pill-neutral"}[e.statusTone]||"v12-pill-neutral"}">${d(e.statusLabel)}</span>`}function rt(e){if(!e?.tier3||!e?.overheat||!e.currentPrice)return'<div class="chart-empty">暂无可用价格阶梯数据</div>';const g=e.digits??2,a=[{key:"t3",label:"三档深度位",price:e.tier3.price,color:"var(--st-ok)"},{key:"t2",label:"二档中度位",price:e.tier2.price,color:"var(--st-ok)"},{key:"t1",label:"一档轻度位",price:e.tier1.price,color:"var(--st-info)"},{key:"oh",label:"过热警戒位",price:e.overheat.price,color:"var(--st-err)"}],n=[...a.map(w=>w.price),e.currentPrice],o=Math.min(...n),u=Math.max(...n),k=Math.max(u-o,e.currentPrice*.04,.001),E=o-k*.1,I=u+k*.1,S=720,_=110,P=54,$=54,R=w=>P+(w-E)/(I-E)*(S-P-$),C=52,T=R(e.currentPrice),z=R(e.tier3.price),H=R(e.tier1.price),B=R(e.overheat.price),V=a.map((w,b)=>{const L=R(w.price),N=Math.max(58,Math.min(S-58,L)),J=b%2===0?84:100;return`<g>
        <line x1="${L.toFixed(1)}" y1="${C-8}" x2="${L.toFixed(1)}" y2="${C+12}" stroke="${w.color}" stroke-width="2" />
        <circle cx="${L.toFixed(1)}" cy="${C}" r="4.2" fill="${w.color}" />
        <text x="${N.toFixed(1)}" y="${J}" text-anchor="middle" fill="var(--text-sec)" font-size="10.5">${d(w.label)} ${w.price.toFixed(g)}</text>
      </g>`}).join("");return`<svg class="v12-ladder-svg" viewBox="0 0 ${S} ${_}" width="100%" height="${_}" role="img" aria-label="客观价格触发阶梯标尺">
    <rect x="${P}" y="${C-4}" width="${S-P-$}" height="8" rx="4" fill="var(--border)" opacity="0.6" />
    <rect x="${Math.min(z,H).toFixed(1)}" y="${C-4}" width="${Math.max(4,Math.abs(H-z)).toFixed(1)}" height="8" rx="4" fill="var(--st-ok)" opacity="0.28" />
    <rect x="${B.toFixed(1)}" y="${C-4}" width="${Math.max(4,S-$-B).toFixed(1)}" height="8" rx="4" fill="var(--st-err)" opacity="0.24" />
    ${V}
    <g>
      <polygon points="${T.toFixed(1)},${C-10} ${(T-6).toFixed(1)},${C-20} ${(T+6).toFixed(1)},${C-20}" fill="var(--accent)" />
      <rect x="${Math.max(8,Math.min(S-124,T-58)).toFixed(1)}" y="4" width="116" height="22" rx="5" fill="var(--btn-primary-bg)" />
      <text x="${Math.max(66,Math.min(S-66,T)).toFixed(1)}" y="19" text-anchor="middle" fill="var(--btn-primary-ink)" font-size="11.5" font-weight="700">当前 ${e.currentPrice.toFixed(g)}</text>
    </g>
  </svg>`}function lt(e){if(!e)return'<div class="chart-empty">正在加载 5 年历史日线并计算历史同类条件胜率...</div>';if(!e.triggerCount)return`<div class="v12-study-empty">近 5 年历史日线中，未出现同时满足「${d(e.modeLabel)}」的触发样本（说明当前阈值对该标的较严格，可适当放宽上方门槛查看历史统计）。</div>`;const g=(n,o)=>o?`<div class="v12-horizon-card">
      <div class="v12-h-lbl">${d(n)}（样本 ${o.n} 次）</div>
      <div class="v12-h-val ${o.winRatePct>=60?"val-up":o.winRatePct<=40?"val-down":""}">正收益占比 ${o.winRatePct.toFixed(1)}%</div>
      <div class="v12-h-sub">中位数 <strong class="${D(o.medianPct)}">${A(o.medianPct,2,"%")}</strong> · 均值 ${A(o.avgPct,2,"%")}</div>
    </div>`:`<div class="v12-horizon-card"><div class="v12-h-lbl">${d(n)}</div><div class="v12-h-val muted">—</div><div class="v12-h-sub">样本不足</div></div>`,a=(e.recentEvents||[]).map(n=>`<tr>
      <td class="mono">${d(n.date)}</td>
      <td class="num">${n.close??"—"}</td>
      <td class="num">${n.rsi!=null?n.rsi.toFixed(1):"—"}</td>
      <td class="num val-down">${n.ddPct!=null?n.ddPct.toFixed(1)+"%":"—"}</td>
      <td class="num ${D(n.ret20)}">${n.ret20!=null?A(n.ret20,2,"%"):"—"}</td>
      <td class="num ${D(n.ret60)}">${n.ret60!=null?A(n.ret60,2,"%"):"—"}</td>
      <td class="num ${D(n.ret120)}">${n.ret120!=null?A(n.ret120,2,"%"):"—"}</td>
      <td class="num val-down">${n.maxDd60!=null?n.maxDd60.toFixed(2)+"%":"—"}</td>
    </tr>`).join("");return`
    <div class="v12-study-meta">
      <span>检验条件：<strong>${d(e.modeLabel)}</strong>（20 个交易日冷却去重，零未来函数）</span>
      <span>近 5 年共触发 <strong>${e.triggerCount}</strong> 次${e.lowSample?' <em class="v12-warn-txt">（样本少于 3 次，仅供参考）</em>':""}</span>
      <span>60 日最大继续回撤中位数（有效样本 ${e.ddSampleCount??0} 次）<strong class="val-down">${e.medianMaxDd60Pct!=null?e.medianMaxDd60Pct.toFixed(2)+"%":"—"}</strong></span>
    </div>
    <div class="v12-horizon-grid">
      ${g("触发后 20 个交易日（约1月）",e.horizons.d20)}
      ${g("触发后 60 个交易日（约3月）",e.horizons.d60)}
      ${g("触发后 120 个交易日（约6月）",e.horizons.d120)}
    </div>
    <div class="table-wrap" style="margin-top:10px">
      <table class="data-table compact-table">
        <thead>
          <tr>
            <th>历史触发日</th>
            <th class="num">当日收盘</th>
            <th class="num">RSI(14)</th>
            <th class="num">当时52周回撤</th>
            <th class="num">20日后</th>
            <th class="num">60日后</th>
            <th class="num">120日后</th>
            <th class="num">60日内最深回撤</th>
          </tr>
        </thead>
        <tbody>${a}</tbody>
      </table>
    </div>`}function X(e,g){return e?.length?e.map(a=>{const n=a.id===g?"v12-row-selected":"",o=[a.isHeld?'<span class="v12-tag v12-tag-held">已持有</span>':"",a.isWatched?'<span class="v12-tag v12-tag-watch">自选</span>':"",a.qdiiHighPremium?`<span class="v12-tag v13-tag-prem">溢价 +${a.qdiiPremiumPct.toFixed(1)}%</span>`:""].join(""),u=a.ladder?.tier1,k=u?`<span class="mono">${u.price.toFixed(a.ladder.digits)}</span> <small class="${u.reached?"val-up":"muted"}">(${u.reached?"已触及":A(u.gapPct,1,"%")})</small>`:"—",E=a.price!=null&&a.price<20?3:2;return`<tr class="v12-scan-row ${n}" data-radar-sym="${d(a.id)}">
        <td>
          <div class="v12-sym-cell">
            <strong>${d(ut(a.id,a.name))}</strong>
            <span class="cell-code">${d(a.id)}</span>
            ${o}
          </div>
          <div class="muted" style="font-size:11px">${d(a.bucketLabel)}</div>
        </td>
        <td>${nt(a)}</td>
        <td class="num">
          <div>${a.price!=null?U(a.price,E):"—"}</div>
          <small class="${D(a.changePct)}">${a.changePct!=null?A(a.changePct,2,"%"):"—"}</small>
        </td>
        <td class="num ${a.dd52wPct!=null&&a.dd52wPct<=-8?"val-up":""}">${a.dd52wPct!=null?a.dd52wPct.toFixed(1)+"%":"—"}</td>
        <td class="num">${a.rsi14!=null?a.rsi14.toFixed(1):"—"}</td>
        <td class="num">${a.pct3y!=null?a.pct3y.toFixed(0)+"%":"—"}</td>
        <td class="num">${k}</td>
        <td class="num"><strong>${a.entryMetCount}</strong>/4</td>
        <td class="num">
          <div class="v12-score-bar" title="低位/支撑分 ${a.opportunityScore} · 过热分 ${a.overheatScore}">
            <span class="v12-score-num">${a.opportunityScore}</span>
            <span class="v12-score-track"><i style="width:${a.opportunityScore}%"></i></span>
          </div>
        </td>
        <td class="num">
          <button class="ctrl-btn btn-xs" type="button" data-radar-inspect="${d(a.id)}">诊断</button>
        </td>
      </tr>`}).join(""):'<tr><td colspan="10" class="muted" style="text-align:center;padding:20px">当前筛选条件下暂无匹配标的，可切换筛选标签或放宽条件阈值。</td></tr>'}function ft(e={}){const g=document.getElementById("panel-radar");if(!g)return{activate(){},reset(){},refresh(){},selectSymbol(){}};let a=gt(),n="investable",o="",u=null,k=null,E=null,I={},S=null,_=null,P=0,$=null,R=!1;const C=new WeakMap,T=new WeakMap;let z=null,H=new Map,B="";function V(t,s,r,y){if(!t)return null;const v=JSON.stringify([y.id,s,r]),i=T.get(t);if(i?.key===v)return i.study;const c=pt(t,s,r,y);return T.set(t,{key:v,study:c}),c}let w=null;const b=t=>document.getElementById(t);function L(t,s=!1){const r=b("v12-radar-toast");r&&(r.textContent=t,r.className=`v9-alert-banner ${s?"v9-alert-warn":"v9-alert-ok"}`,clearTimeout(w),w=setTimeout(()=>r.classList.add("hidden"),4e3))}function N(){const t=st(a),s=(r,y)=>{const v=b(r);v&&(v.value=String(y))};s("v12-rule-dd",t.ddMin),s("v12-rule-rsi",t.rsiMax),s("v12-rule-vegas",t.vegasBandPct),s("v12-rule-temp",t.tempMax),s("v12-rule-oh-rsi",t.overheatRsi),s("v12-rule-oh-ma250",t.overheatMa250Pct),s("v12-tranche-budget",a.budget||1e4),s("v12-tranche-style",a.trancheStyle||"pyramid"),g.querySelectorAll("[data-v12-preset]").forEach(r=>{r.classList.toggle("active",r.dataset.v12Preset===t.presetId)})}function J(t){const s=o.trim().toLowerCase();return t.filter(r=>!(n==="investable"&&r.isMacroRef||n==="watch"&&!r.isWatched||n==="held"&&!r.isHeld||n==="triggered"&&!["resonance_entry","dip_entry","trend_entry"].includes(r.statusId)||n==="overheat"&&r.statusId!=="overheat_alert"||["cn_eq","sector","us_eq","hk_eq","qdii","gold_cmd","bond"].includes(n)&&r.bucket!==n||s&&!`${r.id} ${r.name} ${r.bucketLabel} ${r.statusLabel}`.toLowerCase().includes(s)))}function it(t){const s=b("v12-spotlight");if(!s)return;if(!t){s.innerHTML='<div class="chart-empty">没有符合当前条件的标的，请调整分组或搜索词。</div>';return}const r=document.activeElement?.id==="v12-tranche-budget"?document.activeElement:null,y=st(a),v=k||y.eventMode,i=I[t.id]||null,c=R&&!t.hasDeepBars,h=V(i,v,y,t),M=ht({item:t,bars:i,latest:e.getLatest?.(),macro:S,positioning:_,backtestYears:5}),x=t.ladder,p=x?.digits??2,m=t.checks.map(l=>`<div class="v12-check-item ${l.met?l.direction==="overheat"?"is-warn":"is-hit":""}">
          <div class="v12-check-top">
            <strong>${d(l.label)}</strong>
            <span class="v12-check-badge">${l.met?l.direction==="overheat"?"已触发警示":"已满足":"未触发"}</span>
          </div>
          <div class="v12-check-actual">${d(l.actualText)}</div>
          <div class="v12-check-rule muted">规则：${d(l.ruleText)}</div>
        </div>`).join(""),f=x?[x.tier1,x.tier2,x.tier3,x.overheat].map(l=>{const Y=l.isOverheat?">=":"<=";return`<tr class="${l.reached?"v12-lvl-reached":""}">
              <td><strong>${d(l.label)}</strong></td>
              <td class="num mono"><strong>${l.price.toFixed(p)}</strong></td>
              <td>${d(l.basis)}</td>
              <td class="num ${l.isOverheat?"val-down":l.reached?"val-up":""}">${l.reached?"已进入区间":A(l.gapPct,2,"%")}</td>
              <td class="num">
                <button class="ctrl-btn btn-xs" type="button" data-v12-alert-sym="${d(t.id)}" data-v12-alert-op="${Y}" data-v12-alert-val="${l.price}">设为到价提醒</button>
              </td>
            </tr>`}).join(""):"",q=h?.horizons?.d60?`历史共触发 ${h.triggerCount} 次。满 60 个交易日且数据有效的 ${h.horizons.d60.n} 次中，正收益占比 ${h.horizons.d60.winRatePct.toFixed(1)}%，收益中位数 ${A(h.horizons.d60.medianPct,2,"%")}。`+(h.ddSampleCount?`同期最大继续回撤中位数为 ${h.medianMaxDd60Pct.toFixed(2)}%（${h.ddSampleCount} 次）。`:""):c?"日线数据暂缺，无法进行历史检验。":i?`共触发 ${h?.triggerCount||0} 次，尚无可用的完整 60 个交易日样本。`:"正在载入历史日线…",W=[["balanced","综合回调/回踩"],["dip","深跌左侧"],["trend","趋势回踩"],["overheat","高位过热"]].map(([l,Y])=>`<button class="range-btn ${v===l?"active":""}" type="button" data-v12-study-mode="${l}">${Y}</button>`).join("");if(s.innerHTML=`
      <div class="v12-spot-head">
        <div>
          <div class="v12-spot-title-row">
            <h3>${d(t.name)} <span class="cell-code">${d(t.id)}</span></h3>
            ${nt(t)}
            ${t.isHeld?'<span class="v12-tag v12-tag-held">财富OS已持有</span>':""}
          </div>
          <p class="card-sub">${d(t.bucketLabel)} · 客观支撑/低位分 <strong>${t.opportunityScore}/100</strong> · 过热分 <strong>${t.overheatScore}/100</strong>${t.tech?.asOf?` · 日线截至 ${d(t.tech.asOf)}`:""}</p>
        </div>
        <div class="v12-spot-actions">
          <a class="ctrl-btn btn-xs" href="#/symbol/${encodeURIComponent(t.id)}">查看交互式 K 线 &rarr;</a>
          <button class="ctrl-btn btn-xs" type="button" data-v12-watch="${d(t.id)}">${t.isWatched?"移出自选":"加入自选"}</button>
          <button class="ctrl-btn btn-xs" type="button" data-v12-share="${d(t.id)}">复制链接</button>
        </div>
      </div>

      <div class="v12-plain-box">
        <div class="v12-plain-lbl">三句话看懂当前位置</div>
        <ol class="v12-plain-list">
          <li>${d(t.summaryLines[0])}</li>
          <li>${d(t.summaryLines[1])}</li>
          <li>${d(q)}</li>
        </ol>
      </div>

      <div class="v12-sec-title">1. 六项客观条件核对</div>
      <div class="v12-checks-grid">${m}</div>

      <div class="v12-sec-title">2. 精确价格触发阶梯（支持一键设本机提醒）</div>
      <div class="v12-ladder-wrap">${rt(x)}</div>
      <div class="table-wrap">
        <table class="data-table compact-table">
          <thead>
            <tr>
              <th>客观观察阶梯</th>
              <th class="num">精确参考价</th>
              <th>客观计算依据</th>
              <th class="num">距当前价</th>
              <th class="num">本地提醒</th>
            </tr>
          </thead>
          <tbody>${f}</tbody>
        </table>
      </div>

      <div class="v12-sec-title">3. 分批预算试算</div>
      <div class="v12-tranche-bar">
        <label class="ind-param-field">
          <span>拟分批预算（按标的计价币种）</span>
          <input class="num-input" id="v12-tranche-budget" type="number" min="100" required step="0.01" value="${a.budget||1e4}" />
        </label>
        <label class="ind-param-field">
          <span>分批节奏模板</span>
          <select class="ctrl-select" id="v12-tranche-style">
            ${Object.values(at).map(l=>`<option value="${l.id}" ${l.id===(a.trancheStyle||"pyramid")?"selected":""}>${d(l.label)}</option>`).join("")}
          </select>
        </label>
        <div class="v12-tranche-summary">
          <div id="v12-tranche-avg" aria-live="polite"></div>
          <button class="ctrl-btn btn-xs active" type="button" id="btn-v12-alert-all" data-v12-alert-all="${d(t.id)}">一键将一/二/三档全设为到价提醒</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table compact-table">
          <thead>
            <tr><th>阶梯与技术依据</th><th class="num">触发价格</th><th class="num">比例</th><th class="num">对应预算</th><th class="num">估算份数</th></tr>
          </thead>
          <tbody id="v12-tranche-tbody"></tbody>
        </table>
      </div>

      <div class="v12-study-head">
        <div class="v12-sec-title" style="margin:0">4. 近 5 年历史同类条件胜率</div>
        <div class="range-group">${W}</div>
      </div>
      ${bt(M,{compact:!0})}
      <div id="v12-study-body">${c?"历史数据暂缺，可在顶部重试。":lt(h)}</div>
    `,r){const l=b("v12-tranche-budget");l.value=r.value,l.focus({preventScroll:!0})}Q()}function F(){const t=e.getLatest?.(),s=e.getCatalog?.();if(!t||!s?.size)return;const r=e.getRtQuotes?.()||{},y=new Set(e.getWatchlist?.()||[]),v=yt(),i=Array.from(s.values(),m=>{const f=ot(m,r);return f?.price>0?{...m,_livePrice:f.price,price:f.price,change_pct:f.changePct??m.change_pct}:m});$=vt(i,I,{latest:t,positioning:_,heldIds:v,watchIds:y,techCache:C},a);const{summary:c}=$,h=(m,f)=>{const q=b(m);q&&(q.textContent=f)};h("v12-kpi-entry",`${c.entryCount} 只`),h("v12-kpi-resonance",`${c.resonanceCount} 只`),h("v12-kpi-overheat",`${c.overheatCount} 只`),h("v12-kpi-neutral",`${c.neutralCount} 只`);const M=$.results.length,x=`${c.deepCount}/${M}`,p=c.deepCount<M;h("v12-scan-progress",p?R?`已扫描 ${x} 只 · 其余日线缺失或不足，暂用快照`:`正在补全历史日线 · ${x} 只`:`日线扫描完成 · ${x} 只`),b("v12-retry").hidden=!R||!p,O(!0)}function O(t=!1){if(!$)return;const s=J($.results),r=s.find(c=>c.id===u)??s[0],y=r?.id??null;y!==u&&(k=null,u=y,t=!0);const v=b("v12-radar-tbody");if(z!==$){const c=document.createElement("tbody");c.innerHTML=X($.results,u),H=new Map(Array.from(c.rows,h=>[h.dataset.radarSym,h])),z=$,B=null}const i=s.map(c=>c.id).join(",");i!==B&&(s.length?v.replaceChildren(...s.map(c=>H.get(c.id))):v.innerHTML=X([],null),B=i);for(const[c,h]of H)h.classList.toggle("v12-row-selected",c===u);t&&it(r)}function K(t){t&&(o=b("v12-radar-search").value="",n="all",g.querySelectorAll("[data-v12-bucket]").forEach(s=>s.classList.toggle("active",s.dataset.v12Bucket==="all")),u=t,k=null)}async function G(){const t=e.getLatest?.(),s=e.getCatalog?.();if(!t||!s?.size)return;const r=t.batch_id||"default";E!==r&&(E=r,I={},S=null,_=null);const y=++P,v=Array.from(s.keys()).filter(i=>!I[i]);R=!v.length,F(),Promise.all([ct(),dt()]).then(([i,c])=>{y!==P||i===S&&c===_||(S=i,_=c,F())}).catch(()=>{}),v.includes(u)&&v.unshift(...v.splice(v.indexOf(u),1));for(let i=0;i<v.length;i+=8){const c=v.slice(i,i+8),h=await Promise.all(c.map(M=>Z(M).catch(()=>null)));if(y!==P)return;h.forEach((M,x)=>{M?.bars?.length>=25&&(I[c[x]]=M.bars)}),R=i+8>=v.length,F()}}g.addEventListener("click",t=>{if(t.target.id==="v12-retry")return G();const s=t.target.closest("[data-v12-preset]");if(s){const p=s.dataset.v12Preset,m=tt[p];m&&(a={...a,presetId:p,ddMin:m.ddMin,rsiMax:m.rsiMax,vegasBandPct:m.vegasBandPct,tempMax:m.tempMax,overheatRsi:m.overheatRsi,overheatMa250Pct:m.overheatMa250Pct},k=null,j(a),N(),F());return}const r=t.target.closest("[data-v12-bucket]");if(r){n=r.dataset.v12Bucket,g.querySelectorAll("[data-v12-bucket]").forEach(p=>p.classList.toggle("active",p===r)),O();return}const y=t.target.closest("[data-radar-inspect]"),v=t.target.closest("[data-radar-sym]");if(y||v){const p=y?.dataset.radarInspect||v?.dataset.radarSym;if(p&&p!==u){if(u=p,k=null,O(!0),!I[p]){const m=P;Z(p).then(f=>{m===P&&f?.bars?.length>=25&&(I[p]=f.bars,F())}).catch(()=>{})}y&&b("v12-spotlight")?.scrollIntoView({behavior:"smooth",block:"nearest"})}return}const i=t.target.closest("[data-v12-study-mode]");if(i){k=i.dataset.v12StudyMode,O(!0);return}const c=t.target.closest("[data-v12-alert-sym]");if(c){const p=c.dataset.v12AlertSym,m=c.dataset.v12AlertOp,f=Number(c.dataset.v12AlertVal);p&&Number.isFinite(f)&&(e.onAddAlert?.({symbol:p,op:m,value:f,triggered:!1}),L(`已添加本地到价提醒：${p} ${m} ${f}（盘中实时触及自动提醒，可在右侧提醒栏管理）`));return}const h=t.target.closest("[data-v12-alert-all]");if(h&&$){const p=h.dataset.v12AlertAll,m=$.results.find(f=>f.id===p);if(m?.ladder){const f=[m.ladder.tier1,m.ladder.tier2,m.ladder.tier3].map(l=>e.onAddAlert?.({symbol:p,op:"<=",value:l.price,triggered:!1})),q=f.filter(l=>l?.rule),W=new Set(f.map(l=>l?.error).filter(Boolean));q.some(l=>!l.persisted)&&W.add("部分提醒仅本次打开有效。"),L(`${p} 新增 ${q.length} 条本地提醒。${[...W].join("")}`)}return}const M=t.target.closest("[data-v12-watch]");if(M){e.onToggleWatch?.(M.dataset.v12Watch),F();return}const x=t.target.closest("[data-v12-share]");if(x){const p=x.dataset.v12Share,m=`${window.location.origin}${window.location.pathname}#/tab/radar?sym=${encodeURIComponent(p)}`;navigator.clipboard?.writeText(m).then(()=>L(`已复制 ${p} 条件诊断直达链接`)).catch(()=>{})}});function Q(){if(!$||!u)return;const t=$.results.find(i=>i.id===u);if(!t?.ladder)return;if(!b("v12-tranche-budget").validity.valid){b("v12-tranche-avg").textContent="请输入至少 100 的金额，最多保留两位小数。",b("v12-tranche-tbody").replaceChildren();return}const s=mt(t.ladder,a.budget||1e4,a.trancheStyle||"pyramid"),r=t.ladder.digits??2,y=b("v12-tranche-avg");y&&s&&(y.innerHTML=`模拟综合均价 <strong class="mono">${s.avgCost!=null?s.avgCost.toFixed(r):"—"}</strong> · 相对现价 ${s.avgDiscountPct!=null?A(s.avgDiscountPct,2,"%"):"—"}`);const v=b("v12-tranche-tbody");v&&s&&(v.innerHTML=s.rows.map(i=>`<tr>
          <td><strong>${d(i.label)}</strong> <span class="muted">(${d(i.basis)})</span></td>
          <td class="num mono">${i.price.toFixed(r)}</td>
          <td class="num">${i.weightPct}%</td>
          <td class="num mono">${U(i.amount,2)}</td>
          <td class="num mono">${U(i.estShares,2)}</td>
        </tr>`).join(""))}return g.addEventListener("input",t=>{if(t.target.id==="v12-radar-search")o=t.target.value,O();else if(t.target.id==="v12-tranche-budget"){const s=Number(t.target.value);t.target.validity.valid&&(a.budget=s,j(a)),Q()}}),g.addEventListener("change",t=>{t.target.id==="v12-tranche-style"&&(a.trancheStyle=t.target.value,j(a),Q())}),b("btn-v12-apply-rules")?.addEventListener("click",()=>{for(const t of g.querySelectorAll('input[id^="v12-rule-"]'))if(t.required=!0,!t.reportValidity())return;a={...a,ddMin:Number(b("v12-rule-dd")?.value),rsiMax:Number(b("v12-rule-rsi")?.value),vegasBandPct:Number(b("v12-rule-vegas")?.value),tempMax:Number(b("v12-rule-temp")?.value),overheatRsi:Number(b("v12-rule-oh-rsi")?.value),overheatMa250Pct:Number(b("v12-rule-oh-ma250")?.value)},j(a),N(),F(),L("已应用自定义条件门槛并重新扫描全部标的（保存在本机浏览器）")}),b("btn-v12-reset-rules")?.addEventListener("click",()=>{a={...tt.balanced,presetId:"balanced",budget:1e4,trancheStyle:"pyramid"},k=null,j(a),N(),F(),L("已恢复默认稳健回调条件配置")}),N(),{activate(t=null){K(t),G()},selectSymbol(t){t&&(K(t),O(!0))},refresh(){F()},reset(){P++,$=null,z=null,H.clear(),E=null,I={},S=null,_=null},redrawTheme(){F()}}}{const e=document.querySelector("#panel-radar[data-deferred]");e&&(e.innerHTML=`<div class="panel-card anchor-sec" id="sec-v12-presets">
<div class="card-head wrap-head">
<div>
<h3>选择筛选条件</h3>
<p class="card-sub">先选一组条件，再查看有哪些标的符合。</p>
</div>
<span class="muted" id="v12-scan-progress" role="status">等待初始化扫描…</span>
<button class="ctrl-btn" id="v12-retry" type="button" hidden>重试缺失日线</button>
</div>
<div class="v12-compliance-note">
筛选使用公开行情。阈值可调整，历史结果仅供参考，不构成投资建议。
</div>
<div class="v12-preset-grid" role="group" aria-label="切换观察模式">
<button class="v12-preset-card active" type="button" data-v12-preset="balanced">
<strong>稳健回调</strong>
<span>综合回撤、均线支撑与资金流入</span>
</button>
<button class="v12-preset-card" type="button" data-v12-preset="value_dip">
<strong>深度回撤</strong>
<span>回撤 ≥ 12%、近 3 年低分位与 RSI 超卖</span>
</button>
<button class="v12-preset-card" type="button" data-v12-preset="trend_pullback">
<strong>趋势回踩</strong>
<span>上升趋势中回踩 MA60 或维加斯通道</span>
</button>
<button class="v12-preset-card" type="button" data-v12-preset="overheat_watch">
<strong>高位过热复核</strong>
<span>复核短线偏离、RSI 与持仓拥挤度</span>
</button>
</div>
<div class="v12-kpi-grid">
<div class="v12-kpi-card">
<div class="v12-kpi-lbl">低位或回踩</div>
<div class="v12-kpi-val val-up" id="v12-kpi-entry">—</div>
</div>
<div class="v12-kpi-card">
<div class="v12-kpi-lbl">多条件同时满足</div>
<div class="v12-kpi-val" id="v12-kpi-resonance">—</div>
</div>
<div class="v12-kpi-card">
<div class="v12-kpi-lbl">高位过热</div>
<div class="v12-kpi-val val-down" id="v12-kpi-overheat">—</div>
</div>
<div class="v12-kpi-card">
<div class="v12-kpi-lbl">中性区间</div>
<div class="v12-kpi-val muted" id="v12-kpi-neutral">—</div>
</div>
</div>
<details class="v9-gist-details" style="margin-top:10px">
<summary>自定义条件门槛（回撤比例、RSI、维加斯通道容差、市场温度、过热警戒 — 保存在本机浏览器）</summary>
<div class="v9-gist-body">
<div class="v12-rules-grid">
<label class="ind-param-field"><span>52周回调门槛 (%)</span><input class="num-input" id="v12-rule-dd" type="number" min="2" max="35" step="1" value="8" /></label>
<label class="ind-param-field"><span>RSI(14) 低位门槛 (&le;)</span><input class="num-input" id="v12-rule-rsi" type="number" min="18" max="60" step="1" value="42" /></label>
<label class="ind-param-field"><span>回踩通道容差 (&plusmn;%)</span><input class="num-input" id="v12-rule-vegas" type="number" min="0.5" max="10" step="0.1" value="3.0" /></label>
<label class="ind-param-field"><span>低温共振门槛 (&le;)</span><input class="num-input" id="v12-rule-temp" type="number" min="15" max="70" step="1" value="38" /></label>
<label class="ind-param-field"><span>过热 RSI 门槛 (&ge;)</span><input class="num-input" id="v12-rule-oh-rsi" type="number" min="58" max="88" step="1" value="70" /></label>
<label class="ind-param-field"><span>过热偏离年线 (+%)</span><input class="num-input" id="v12-rule-oh-ma250" type="number" min="6" max="60" step="1" value="20" /></label>
</div>
<div class="toolbar" style="margin-top:10px">
<span class="muted" style="font-size:12px;margin-right:auto">注：债券标的自动按历史波动率/久期折算回撤与偏离门槛，避免套用股票标准导致失真。</span>
<button class="ctrl-btn btn-xs" id="btn-v12-reset-rules" type="button">恢复默认</button>
<button class="ctrl-btn btn-xs active" id="btn-v12-apply-rules" type="button">应用并重扫</button>
</div>
</div>
</details>
</div>
<div id="v12-radar-toast" class="v9-alert-banner v9-alert-ok hidden"></div>
<div class="panel-card anchor-sec" id="sec-v12-matrix">
<div class="card-head wrap-head">
<div>
<h3>筛选结果</h3>
<p class="card-sub">选择一行，查看触发价格和过去 5 年的同类表现。</p>
</div>
<input class="search-input" id="v12-radar-search" type="search" placeholder="筛选代码或名称..." aria-label="筛选条件扫描标的" style="max-width:210px" />
</div>
<div class="chip-row" style="margin-bottom:10px">
<button class="chip active" type="button" data-v12-bucket="investable">全部可配置</button>
<button class="chip" type="button" data-v12-bucket="triggered">仅看命中条件</button>
<button class="chip" type="button" data-v12-bucket="overheat">高位过热</button>
<button class="chip" type="button" data-v12-bucket="watch">我的自选</button>
<button class="chip" type="button" data-v12-bucket="held">已持有</button>
<button class="chip" type="button" data-v12-bucket="cn_eq">A股</button>
<button class="chip" type="button" data-v12-bucket="sector">行业轮动</button>
<button class="chip" type="button" data-v12-bucket="us_eq">美股</button>
<button class="chip" type="button" data-v12-bucket="hk_eq">港股</button>
<button class="chip" type="button" data-v12-bucket="qdii">跨境QDII</button>
<button class="chip" type="button" data-v12-bucket="gold_cmd">贵金属/商品</button>
<button class="chip" type="button" data-v12-bucket="bond">全久期债</button>
<button class="chip" type="button" data-v12-bucket="all">含宏观风向标</button>
</div>
<div class="table-wrap v12-matrix-scroll">
<table class="data-table compact-table">
<thead>
<tr>
<th>标的与分类</th>
<th>客观条件状态</th>
<th class="num">最新价 / 日涨跌</th>
<th class="num">52周回撤</th>
<th class="num">RSI(14)</th>
<th class="num">3年分位</th>
<th class="num">一档观察位</th>
<th class="num">命中项</th>
<th class="num">支撑/低位分</th>
<th class="num">操作</th>
</tr>
</thead>
<tbody id="v12-radar-tbody"></tbody>
</table>
</div>
</div>
<div class="panel-card anchor-sec" id="sec-v12-spotlight">
<div id="v12-spotlight"></div>
</div>`,e.removeAttribute("data-deferred"))}export{lt as buildEventStudyHtml,rt as buildPriceLadderSvg,X as buildRadarTableHtml,ft as initSignalRadarView};
