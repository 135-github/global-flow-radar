import{g as j,e as u,v as B,f as w,i as O}from"./opening-DeejV10b.js";const M="gfr_v19_policy_notes_v1",C={expand:{id:"expand",label:"积极扩张",score:86,level:"ok"},targeted:{id:"targeted",label:"定向加码",score:74,level:"ok"},neutral:{id:"neutral",label:"审慎观察",score:50,level:"warn"},tighten:{id:"tighten",label:"边际收紧",score:26,level:"err"}},q=new Set(Object.keys(C)),L=new Set(["CN","US","GLOBAL"]);function b(t,f,i){return Math.max(f,Math.min(i,t))}function v(t){return O(t)?Number(t):null}function E(t){const f=String(t||"").trim();if(!f)return"";try{const i=new URL(f);if(i.protocol==="https:"||i.protocol==="http:")return i.href}catch{}return""}function z(t){if(!t||typeof t!="object")return null;const f=String(t.meeting||"").trim().slice(0,120),i=String(t.curr_stance||"").trim().slice(0,320);if(!f||!i)return null;const g=String(t.institution||"用户政策备忘").trim().slice(0,60)||"用户政策备忘",e=String(t.date||new Date().toISOString().slice(0,10)).trim().slice(0,10),c=L.has(t.region)?t.region:"CN",a=q.has(t.marginal_shift)?t.marginal_shift:"targeted",s=String(t.prev_stance||"此前公开口径对照").trim().slice(0,240),l=Array.isArray(t.tracks)?t.tracks.map(n=>String(n).trim()).filter(Boolean).slice(0,6):[],o=Array.isArray(t.key_signals)?t.key_signals.map(n=>String(n).trim().slice(0,24)).filter(Boolean).slice(0,5):[];return{id:String(t.id||`user-${Date.now()}-${Math.random().toString(36).slice(2,6)}`),date:e,institution:g,meeting:f,region:c,marginal_shift:a,prev_stance:s,curr_stance:i,key_signals:o,tracks:l,official_url:E(t.official_url),source_tier:"user_note",isUserNote:!0}}function H(){try{const t=JSON.parse(localStorage.getItem(M)||"[]");return Array.isArray(t)?t.map(z).filter(Boolean):[]}catch{return[]}}function D(t){try{const f=(Array.isArray(t)?t:[]).map(z).filter(Boolean);return localStorage.setItem(M,JSON.stringify(f)),f}catch{return[]}}function R(t=[],f=[]){const i=new Set,g=[];for(const e of(f||[]).map(z).filter(Boolean))i.has(e.id)||(i.add(e.id),g.push({...e,isUserNote:!0}));for(const e of t||[])!e?.id||i.has(e.id)||(i.add(e.id),g.push({...e,official_url:E(e.official_url),isUserNote:!1}));return g.sort((e,c)=>String(c.date||"").localeCompare(String(e.date||""))),g}function V(t,f={}){const{latest:i,macro:g,positioning:e}=f,c=String(t?.label||"实证核验"),a=t?.type,s=(l,o,n,d)=>({label:c,type:a,status:l,statusText:l==="ok"?"已实证":l==="warn"?"观察中":l==="err"?"未兑现/受压":"数据待补",score:o,reading:n,detail:d});if(a==="macro_metric"){const l=v(g?.series?.[t.series]?.latest?.[t.field]);if(l==null)return s("na",50,"—","宏观序列尚未加载");const o=t.unit||"",n=o==="pp"||o==="B"?w(l,1,o):`${l.toFixed(2).replace(/\.00$/,".0")}${o}`;return t.invert?l<=t.ok_lte?s("ok",86,n,`低于宽松观察线 ${t.ok_lte}${o}`):l<=t.warn_lte?s("warn",56,n,`位于中性偏紧带 (${t.ok_lte}–${t.warn_lte}${o})`):s("err",24,n,`高于压力线 ${t.warn_lte}${o}，估值折现承压`):l>=t.ok_gte?s("ok",86,n,`达到或高于确认门槛 ${t.ok_gte}${o}`):l>=t.warn_gte?s("warn",56,n,`处于温和过渡带 (${t.warn_gte}–${t.ok_gte}${o})`):s("err",26,n,`低于门槛 ${t.warn_gte}${o}，基本面尚待验证`)}if(a==="bond_yield"){const o=(i?.bonds?.[t.curve]||[]).find(p=>p.tenor===(t.tenor||"10Y")),n=v(o?.yield);if(n==null)return s("na",50,"—","收益率曲线暂缺");const d=`${n.toFixed(2)}%`;return n<=t.ok_lte?s("ok",84,d,"低无风险利率凸显红利股息利差（同时提示长债静态票息变薄）"):n<=t.warn_lte?s("warn",58,d,"利率位于温和区间"):s("err",30,d,"利率偏高压缩高股息相对性价比")}if(a==="etf_flow_sum"){const l=i?.cn_etfs||[],o=t.window||"flow_20d_yi";let n=0,d=0;for(const m of t.symbols||[]){const r=l.find(x=>x.id===m),$=v(r?.[o]);$!=null&&(n+=$,d+=1)}if(!d)return s("na",50,"—","官方份额净申赎暂缺");const p=`${w(n,1,"亿")}`;return n>=t.ok_gte?s("ok",88,p,`${d}只样本ETF呈显著真金白银净流入`):n>=t.warn_gte?s("warn",56,p,`${d}只样本ETF资金流向偏中性震荡`):s("err",25,p,`${d}只样本ETF呈净流出，资金尚未形成一致回流`)}if(a==="basket_return"){const l=i?.dashboard?.returns||{},o=String(t.days||"20"),n=[];for(const m of t.symbols||[]){const r=v(l[m]?.[o]?.pct);r!=null&&n.push(r)}if(!n.length)return s("na",50,"—","阶段收益数据暂缺");const d=n.reduce((m,r)=>m+r,0)/n.length,p=`${w(d,2,"%")}`;return d>=t.ok_gte?s("ok",85,p,`${n.length}只跟踪标的近${o}日均涨幅走强`):d>=t.warn_gte?s("warn",56,p,`${n.length}只跟踪标的近${o}日横盘消化`):s("err",26,p,`${n.length}只跟踪标的近${o}日走弱，与政策预期存在背离`)}if(a==="southbound_flow"){const l=i?.southbound?.series;if(!Array.isArray(l)||!l.length)return s("na",50,"—","港股通南向序列暂缺");const o=l.slice(-(t.days||20)),n=o.reduce((p,m)=>p+(v(m?.[1])||0),0),d=`${w(n,1,"亿港元")}`;return n>=t.ok_gte?s("ok",88,d,`近${o.length}日南向资金持续净流入提供支撑`):n>=t.warn_gte?s("warn",58,d,`近${o.length}日南向小幅净流入，节奏温和`):s("err",26,d,`近${o.length}日南向净流出，离岸资金承接偏弱`)}if(a==="cot_percentile"){const l=(e?.cot?.contracts||[]).find(d=>String(d.id||"").toUpperCase()===String(t.contract||"").toUpperCase()),o=v(l?.latest?.percentile_3y);if(o==null)return s("na",50,"—","CFTC 期货持仓尚未加载");const n=`3年分位 ${o.toFixed(0)}%`;return o<=t.ok_lte?s("ok",82,n,"期货机构筹码结构健康，未出现极端拥挤"):o<=t.warn_lte?s("warn",55,n,"期货持仓偏高，短线波动敏感度上升"):s("err",28,n,"期货净多头极度拥挤，谨防获利回吐踩踏")}if(a==="qdii_premium_guard"){const l=i?.qdii_monitor?.items||[],o=(t.symbols||[]).map(m=>l.find(r=>String(r.id||"").toUpperCase()===m.toUpperCase())).filter(m=>m&&v(m.premium_pct)!=null);if(!o.length)return s("na",50,"—","QDII 净值折溢价暂缺");const n=o.reduce((m,r)=>Number(r.premium_pct)>Number(m.premium_pct)?r:m,o[0]),d=Number(n.premium_pct),p=`${n.id} 溢价 ${w(d,2,"%")}`;return d<=t.ok_lte?s("ok",86,p,"场内二级市场折溢价处于合理成本带"):d<=t.warn_lte?s("warn",52,p,"场内溢价偏高，需警惕溢价回落侵蚀收益"):s("err",20,p,"场内显著高溢价，二级市场价格已明显偏离官方 NAV")}return s("na",50,"—","未配置核验口径")}function Y(t,f){return t>=65&&f>=65?{id:"resonance",label:"政策与实证共振",badgeCls:"badge-ok",tone:"ok",note:"政策定调偏暖且高频资金与宏观数据同步印证，趋势延续基础扎实。"}:t>=65&&f<65?{id:"policy_ahead",label:"政策先行 · 待数据兑现",badgeCls:"badge-warn",tone:"warn",note:"政策暖风明确但物价、景气或资金流尚未完全跟进，宜以高频数据确认节奏。"}:t<65&&f>=65?{id:"data_ahead",label:"实证强于政策预期",badgeCls:"badge-info",tone:"info",note:"政策表述偏审慎但资金动能仍强，留意政策边际收紧带来的估值波动。"}:{id:"headwind",label:"政策与实证双承压",badgeCls:"badge-err",tone:"err",note:"政策约束与高频数据压力并存，波动偏大、趋势连续性较弱。"}}function G({doc:t=null,userEvents:f=[],latest:i=null,macro:g=null,positioning:e=null,catalog:c=null}={}){const a=R(t?.policy_events||[],f||[]),s=new Map((i?.qdii_monitor?.items||[]).map(r=>[String(r.id||"").toUpperCase(),r])),l=i?.dashboard?.returns||{},o=new Map((i?.cn_etfs||[]).map(r=>[String(r.id||"").toUpperCase(),r])),n=(t?.tracks||[]).map(r=>{const $=a.filter(h=>Array.isArray(h.tracks)&&h.tracks.includes(r.id));let x=52;if($.length){let h=0,k=0;$.forEach((F,N)=>{const T=C[F.marginal_shift]||C.neutral,P=F.isUserNote?1.35:Math.max(.7,1.15-N*.15);h+=P,k+=T.score*P}),x=b(Math.round(k/Math.max(.01,h)),15,95)}const S=(r.checks||[]).map(h=>V(h,{latest:i,macro:g,positioning:e})),_=S.filter(h=>h.status!=="na"),y=_.length?b(Math.round(_.reduce((h,k)=>h+k.score,0)/_.length),15,95):50,A=b(Math.round(x*.4+y*.6),15,95),U=Y(x,y),I=(r.symbols||[]).map(h=>{const k=String(h).toUpperCase(),F=c?.get?.(h)||c?.get?.(k)||o.get(k)||null,N=s.get(k)||null;return{id:h,name:j(h,F?.name||h),price:v(F?.price),ret20:v(l[h]?.["20"]?.pct),ret60:v(l[h]?.["60"]?.pct),flow20:v(o.get(k)?.flow_20d_yi),qdiiPremiumPct:v(N?.premium_pct)}});return{...r,policyScore:x,realizationScore:y,compositeScore:A,alignment:U,checks:S,linkedEvents:$,symbolSnapshots:I}});n.sort((r,$)=>$.compositeScore-r.compositeScore);const d=r=>n.filter($=>$.alignment.id===r).length,p=n[0]||null,m=n.find(r=>r.alignment.id==="policy_ahead")||n.reduce((r,$)=>!r||Math.abs($.policyScore-$.realizationScore)>Math.abs(r.policyScore-r.realizationScore)?$:r,null);return{horizon:t?.horizon||"2027 宏观政策与产业主线展望",updatedAt:t?.updated_at||"—",methodologyNote:t?.methodology_note||"",officialPortals:t?.official_portals||[],events:a,tracks:n,summary:{totalTracks:n.length,totalEvents:a.length,userEventCount:a.filter(r=>r.isUserNote).length,resonanceCount:d("resonance"),policyAheadCount:d("policy_ahead"),dataAheadCount:d("data_ahead"),headwindCount:d("headwind"),topTrack:p,divergenceTrack:m}}}function J(t=[],f=null){if(!Array.isArray(t)||!t.length)return'<div class="chart-empty">暂无 2027 政策主线评估数据</div>';const i=540,g=310,e={top:30,right:24,bottom:40,left:52},c=i-e.left-e.right,a=g-e.top-e.bottom,s=r=>e.left+(b(r,10,98)-10)/88*c,l=r=>e.top+a-(b(r,10,98)-10)/88*a,o=s(65),n=l(65),d={ok:"var(--st-ok)",warn:"var(--st-warn)",info:"var(--st-info)",err:"var(--st-err)"},p=[],m=t.map(r=>{const $=s(r.policyScore),x=l(r.realizationScore),S=d[r.alignment.tone]||"var(--accent)",_=r.id===f;let y=x-13;for(const U of p)Math.abs(U.x-$)<76&&Math.abs(U.y-y)<16&&(y=x+20);y=b(y,e.top+12,e.top+a-6);const A=b($,e.left+38,i-e.right-38);return p.push({x:A,y}),`<g class="v19-pc-bubble ${_?"is-selected":""}" data-pc-track="${u(r.id)}" style="cursor:pointer">
        <circle cx="${$.toFixed(1)}" cy="${x.toFixed(1)}" r="${_?11:8.5}" fill="${S}" fill-opacity="${_?"0.34":"0.22"}" stroke="${S}" stroke-width="${_?2.4:1.8}" />
        <circle cx="${$.toFixed(1)}" cy="${x.toFixed(1)}" r="3.4" fill="${S}" />
        <text x="${A.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="${_?"700":"600"}">${u(r.short_name||r.name)} (${r.compositeScore})</text>
        <title>${u(r.name)} | 政策定调 ${r.policyScore} · 高频实证 ${r.realizationScore} · 综合 ${r.compositeScore} (${u(r.alignment.label)})</title>
      </g>`}).join("");return`<svg class="v19-pc-svg simple-svg" viewBox="0 0 ${i} ${g}" width="100%" height="${g}" role="img" aria-label="2027 政策预期与高频数据兑现四象限图">
    <rect x="${o.toFixed(1)}" y="${e.top}" width="${(i-e.right-o).toFixed(1)}" height="${(n-e.top).toFixed(1)}" fill="var(--st-ok)" opacity="0.06" />
    <rect x="${o.toFixed(1)}" y="${n.toFixed(1)}" width="${(i-e.right-o).toFixed(1)}" height="${(e.top+a-n).toFixed(1)}" fill="var(--st-warn)" opacity="0.06" />
    <rect x="${e.left}" y="${e.top}" width="${(o-e.left).toFixed(1)}" height="${(n-e.top).toFixed(1)}" fill="var(--st-info)" opacity="0.05" />
    <rect x="${e.left}" y="${n.toFixed(1)}" width="${(o-e.left).toFixed(1)}" height="${(e.top+a-n).toFixed(1)}" fill="var(--st-err)" opacity="0.05" />
    <rect x="${e.left}" y="${e.top}" width="${c}" height="${a}" fill="none" stroke="var(--border-strong)" />
    <line x1="${o.toFixed(1)}" y1="${e.top}" x2="${o.toFixed(1)}" y2="${e.top+a}" stroke="var(--text-sec)" stroke-dasharray="4 3" opacity="0.55" />
    <line x1="${e.left}" y1="${n.toFixed(1)}" x2="${i-e.right}" y2="${n.toFixed(1)}" stroke="var(--text-sec)" stroke-dasharray="4 3" opacity="0.55" />

    <text x="${(i-e.right-6).toFixed(1)}" y="${(e.top+14).toFixed(1)}" text-anchor="end" fill="var(--st-ok)" font-size="10" font-weight="600">政策 + 实证共振</text>
    <text x="${(i-e.right-6).toFixed(1)}" y="${(e.top+a-7).toFixed(1)}" text-anchor="end" fill="var(--st-warn)" font-size="10" font-weight="600">政策先行 · 待数据兑现</text>
    <text x="${(e.left+6).toFixed(1)}" y="${(e.top+14).toFixed(1)}" text-anchor="start" fill="var(--st-info)" font-size="10" font-weight="600">实证强于政策</text>
    <text x="${(e.left+6).toFixed(1)}" y="${(e.top+a-7).toFixed(1)}" text-anchor="start" fill="var(--st-err)" font-size="10" font-weight="600">双重承压观望</text>

    ${[20,40,65,85].map(r=>`<text x="${s(r).toFixed(1)}" y="${(e.top+a+14).toFixed(1)}" text-anchor="middle" fill="var(--text-sec)" font-size="9.5">${r}</text>`).join("")}
    ${[20,40,65,85].map(r=>`<text x="${(e.left-7).toFixed(1)}" y="${(l(r)+3).toFixed(1)}" text-anchor="end" fill="var(--text-sec)" font-size="9.5">${r}</text>`).join("")}

    <text x="${(e.left+c/2).toFixed(1)}" y="${g-7}" text-anchor="middle" fill="var(--text-sec)" font-size="10.5">权威政策边际定调分 (40% 权重) &rarr;</text>
    <text x="14" y="${(e.top+a/2).toFixed(1)}" text-anchor="middle" fill="var(--text-sec)" font-size="10.5" transform="rotate(-90 14 ${(e.top+a/2).toFixed(1)})">高频客观实证兑现分 (60% 权重) &rarr;</text>

    ${m}
  </svg>`}function K(t=[],f=null){return t.length?t.map(i=>{const g=i.id===f?"is-selected":"",e=(i.checks||[]).map(a=>{const s=a.status==="ok"?"dot-ok":a.status==="err"?"dot-err":"dot-warn";return`<div class="v19-pc-check" title="${u(a.detail)}">
            <span class="status-dot ${s}"></span>
            <span class="v19-pc-ck-lbl">${u(a.label)}</span>
            <strong class="mono">${u(a.reading)}</strong>
            <span class="v19-pc-ck-st muted">(${u(a.statusText)})</span>
          </div>`}).join(""),c=(i.symbolSnapshots||[]).map(a=>{const s=a.ret20!=null?` <small class="${B(a.ret20)}">${w(a.ret20,1,"%")}</small>`:"",l=a.qdiiPremiumPct!=null&&a.qdiiPremiumPct>=3?` <small class="val-down">溢+${a.qdiiPremiumPct.toFixed(1)}%</small>`:"";return`<a class="v19-pc-sym-pill" href="#/tab/radar?sym=${encodeURIComponent(a.id)}" title="前往 V12 条件雷达查看 ${u(a.id)} 价格阶梯与范式体检">
            <span class="mono">${u(a.id)}</span> ${u(a.name)}${s}${l}
          </a>`}).join("");return`<article class="v19-pc-track ${g}" data-pc-track="${u(i.id)}">
        <div class="v19-pc-track-head">
          <div>
            <div class="v19-pc-track-title">
              <strong>${u(i.name)}</strong>
              <span class="freq-pill">${u(i.horizon_tag||"2027")}</span>
            </div>
            <div class="v19-pc-align-row">
              <span class="badge ${i.alignment.badgeCls}">${u(i.alignment.label)}</span>
              <span class="mono muted">综合景气 <strong style="color:var(--text)">${i.compositeScore}</strong>/100</span>
            </div>
          </div>
          <div class="v19-pc-bars">
            <div class="v19-pc-bar-row">
              <span>政策定调</span>
              <span class="v19-pc-track-bar"><i style="width:${i.policyScore}%;background:var(--accent)"></i></span>
              <strong class="mono">${i.policyScore}</strong>
            </div>
            <div class="v19-pc-bar-row">
              <span>高频实证</span>
              <span class="v19-pc-track-bar"><i style="width:${i.realizationScore}%;background:var(--st-${i.alignment.tone==="ok"?"ok":i.alignment.tone==="err"?"err":"info"})"></i></span>
              <strong class="mono">${i.realizationScore}</strong>
            </div>
          </div>
        </div>
        <p class="v19-pc-logic">${u(i.policy_logic)}</p>
        <div class="v19-pc-checks">${e}</div>
        <div class="v19-pc-risk"><strong>预期差与风险锚：</strong>${u(i.risk_watch)}</div>
        <div class="v19-pc-syms">
          <span class="muted" style="font-size:11px">关联观察标的（直达条件雷达）：</span>
          ${c}
        </div>
      </article>`}).join(""):'<div class="chart-empty">暂无主线数据</div>'}function Q(t=[],{region:f="ALL",trackId:i=null,trackNameMap:g={}}={}){const e=(t||[]).filter(c=>!(f!=="ALL"&&c.region!==f||i&&!(Array.isArray(c.tracks)&&c.tracks.includes(i))));return e.length?e.map(c=>{const a=C[c.marginal_shift]||C.neutral,s=a.level==="ok"?"badge-ok":a.level==="err"?"badge-err":"badge-warn",l=(c.tracks||[]).map(n=>`<span class="v19-pc-mini-tag">${u(g[n]||n)}</span>`).join(""),o=(c.key_signals||[]).map(n=>`<span class="freq-pill">${u(n)}</span>`).join("");return`<article class="v19-pc-diff-item">
        <div class="v19-pc-diff-top">
          <div class="v19-pc-diff-meta">
            <span class="mono muted">${u(c.date||"—")}</span>
            <strong>${u(c.institution||"—")}</strong>
            <span class="badge ${s}">${u(a.label)}</span>
            ${c.isUserNote?'<span class="badge badge-neutral">本地补充记录</span>':""}
          </div>
          <div class="v19-pc-diff-actions">
            ${c.official_url?`<a class="ext-link-btn ext-link-auth" href="${u(c.official_url)}" target="_blank" rel="noopener noreferrer">${c.source_tier==="user_note"?"个人参考链接":"机构网站 · 非逐条原文"} &#8599;</a>`:""}
            ${c.isUserNote?`<button class="ctrl-btn btn-xs" type="button" data-pc-del="${u(c.id)}">删除</button>`:""}
          </div>
        </div>
        <div class="v19-pc-diff-title">${u(c.meeting)}</div>
        <div class="v19-pc-diff-grid">
          <div class="v19-pc-diff-col is-prev">
            <span class="v19-pc-diff-lbl">此前表述对照</span>
            <p>${u(c.prev_stance||"—")}</p>
          </div>
          <div class="v19-pc-diff-col is-curr">
            <span class="v19-pc-diff-lbl">最新边际定调</span>
            <p>${u(c.curr_stance||"—")}</p>
          </div>
        </div>
        <div class="v19-pc-diff-foot">
          <div class="v19-pc-sig-wrap">${o}</div>
          <div class="v19-pc-sig-wrap">${l}</div>
        </div>
      </article>`}).join(""):'<div class="chart-empty">当前筛选条件下暂无政策纪要记录，可点击上方「记录最新公报」补充或切换全部区域。</div>'}export{z as a,J as b,K as c,Q as d,G as e,H as l,D as s};
