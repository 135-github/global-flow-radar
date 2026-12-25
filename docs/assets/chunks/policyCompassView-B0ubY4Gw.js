import{m as R,n as U,l as z,e as r}from"../main.js";import{l as N,s as x,a as A,e as q,b as J,c as F,d as K}from"./policyCompass-nhgvcB6u.js";function V(_={}){const $=document.getElementById("sec-v19-policy-compass");if(!$)return{activate(){},redrawTheme(){},reset(){}};let b=null,T=null,S=null,g=N(),d=null,C="ALL",k=!1,y=!1,L=0,f=null,D=null;const t=a=>document.getElementById(a);function h(a,i=!1){const e=t("v19-pc-toast");e&&(e.textContent=a,e.className=`v9-alert-banner ${i?"v9-alert-warn":"v9-alert-ok"}`,clearTimeout(D),D=setTimeout(()=>e.classList.add("hidden"),4e3))}function u(){if(!b)return;const a=_.getLatest?.()||null,i=_.getCatalog?.()||null;f=q({doc:b,userEvents:g,latest:a,macro:T,positioning:S,catalog:i});const{summary:e,tracks:c,events:s,officialPortals:o}=f;(!d||!c.some(n=>n.id===d))&&(d=c[0]?.id||null);const p=t("v19-pc-badge");p&&(p.textContent=`${e.totalTracks} 大主线 · ${e.totalEvents} 份纪要${e.userEventCount?` (+${e.userEventCount}本地)`:""}`,p.className="badge badge-ok");const v=t("v19-pc-summary");v&&(v.innerHTML=`
        <div class="v9-kpi-box">
          <span class="muted">政策 + 实证共振主线</span>
          <strong class="val-up">${e.resonanceCount} / ${e.totalTracks} 条</strong>
          <span class="muted">表述偏暖且高频资金/数据已验证</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">政策先行 · 待数据兑现</span>
          <strong>${e.policyAheadCount} 条</strong>
          <span class="muted">政策暖风领先基本面，谨防预期差</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">当前综合实证领先</span>
          <strong>${r(e.topTrack?.short_name||"—")} (${e.topTrack?.compositeScore??"—"})</strong>
          <span class="muted">${r(e.topTrack?.alignment?.label||"—")}</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">客观权重防漂移公式</span>
          <strong>40% 政策 · 60% 实证</strong>
          <span class="muted">实盘高频数据权重高于口头定调</span>
        </div>`);const m=t("v19-pc-portals");m&&o.length&&(m.innerHTML='<span class="muted" style="font-size:11.5px">权威一手公报官网核验：</span>'+o.map(n=>`<a class="ext-link-btn ext-link-auth" href="${r(n.url)}" target="_blank" rel="noopener noreferrer">${r(n.name)} &#8599;</a>`).join(""));const P=t("v19-pc-matrix");P&&(P.innerHTML=J(c,d));const l=c.find(n=>n.id===d)||c[0]||null,H=t("v19-pc-focus");H&&l&&(H.innerHTML=`
        <div class="v19-pc-focus-head">
          <div>
            <span class="v19-rv-eyebrow">选中主线深度对照</span>
            <h4>${r(l.name)}</h4>
          </div>
          <span class="badge ${l.alignment.badgeCls}">${r(l.alignment.label)}</span>
        </div>
        <p class="v19-pc-focus-note">${r(l.alignment.note)}</p>
        <div class="v19-pc-focus-metrics">
          <span>权威政策边际：<strong>${l.policyScore}/100</strong></span>
          <span>高频实盘兑现：<strong>${l.realizationScore}/100</strong></span>
          <span>综合景气：<strong>${l.compositeScore}/100</strong></span>
          <span>关联纪要：<strong>${l.linkedEvents.length} 份</strong></span>
        </div>
        <p class="v19-pc-focus-sub"><strong>核心逻辑：</strong>${r(l.policy_logic)}</p>
        <p class="v19-pc-focus-sub"><strong>预期差警示：</strong>${r(l.risk_watch)}</p>
        <div class="v19-pc-focus-links">
          ${(l.symbolSnapshots||[]).map(n=>`<a class="ctrl-btn btn-xs" href="#/symbol/${encodeURIComponent(n.id)}">${r(n.id)} ${r(n.name)} K线 &rarr;</a>`).join("")}
        </div>`);const M=t("v19-pc-tracks");M&&(M.innerHTML=F(c,d));const O=Object.fromEntries(c.map(n=>[n.id,n.short_name||n.name])),I=t("v19-pc-diff-list");I&&(I.innerHTML=K(s,{region:C,trackId:k?d:null,trackNameMap:O}));const E=t("btn-v19-pc-only-track");E&&(E.classList.toggle("active",k),E.textContent=k?`仅看「${l?.short_name||"当前"}」`:"筛选当前选中主线");const j=t("btn-v19-pc-clear-notes");j&&j.classList.toggle("hidden",!g.length);const w=t("v19-pc-form-tracks");w&&!w.childElementCount&&c.length&&(w.innerHTML=c.map(n=>`<label class="v19-pc-ck-opt"><input type="checkbox" name="pc_tracks" value="${r(n.id)}" /> <span>${r(n.short_name||n.name)}</span></label>`).join(""))}async function B(){if(y&&b){u();return}const a=++L,[i,e,c]=await Promise.all([R().catch(()=>null),U().catch(()=>null),z().catch(()=>null)]);if(a===L){if(!i){const s=t("v19-pc-badge");s&&(s.textContent="政策基线暂缺",s.className="badge badge-warn");return}b=i,T=e,S=c,y=!0,u()}}return $.addEventListener("click",a=>{const i=a.target.closest("[data-pc-track]");if(i&&!a.target.closest("a")){d=i.dataset.pcTrack,u();return}const e=a.target.closest("[data-pc-region]");if(e){C=e.dataset.pcRegion||"ALL",$.querySelectorAll("[data-pc-region]").forEach(s=>s.classList.toggle("active",s===e)),u();return}if(a.target.closest("#btn-v19-pc-only-track")){k=!k,u();return}if(a.target.closest("#btn-v19-pc-toggle-form")){const s=t("v19-pc-form-wrap");if(s){s.classList.toggle("hidden");const o=t("v19-pc-in-date");o&&!o.value&&(o.value=new Date().toISOString().slice(0,10))}return}const c=a.target.closest("[data-pc-del]");if(c){const s=c.dataset.pcDel;g=x(g.filter(o=>o.id!==s)),u(),h("已删除本地补充的政策纪要记录并重新计算主线评分。");return}if(a.target.closest("#btn-v19-pc-clear-notes")){g=x([]),u(),h("已清空全部本地补充记录，恢复至权威内置基线。");return}if(a.target.closest("#btn-v19-pc-export")){if(!f)return;const s={exported_at:new Date().toISOString(),horizon:f.horizon,tracks_summary:f.tracks.map(m=>({id:m.id,name:m.name,policyScore:m.policyScore,realizationScore:m.realizationScore,compositeScore:m.compositeScore,alignment:m.alignment.label})),events:f.events},o=new Blob([JSON.stringify(s,null,2)],{type:"application/json;charset=utf-8"}),p=URL.createObjectURL(o),v=document.createElement("a");v.href=p,v.download=`policy-compass-2027-${new Date().toISOString().slice(0,10)}.json`,document.body.appendChild(v),v.click(),v.remove(),setTimeout(()=>URL.revokeObjectURL(p),1e3),h("已导出 2027 政策罗盘与纪要对照 JSON 快照。")}}),t("v19-pc-form")?.addEventListener("submit",a=>{a.preventDefault();const i=a.currentTarget,e=Array.from(i.querySelectorAll('input[name="pc_tracks"]:checked')).map(p=>p.value),s=String(t("v19-pc-in-signals")?.value||"").split(/[,，、;；]/).map(p=>p.trim()).filter(Boolean),o=A({date:t("v19-pc-in-date")?.value,institution:t("v19-pc-in-inst")?.value,meeting:t("v19-pc-in-meeting")?.value,region:t("v19-pc-in-region")?.value,marginal_shift:t("v19-pc-in-shift")?.value,prev_stance:t("v19-pc-in-prev")?.value,curr_stance:t("v19-pc-in-curr")?.value,official_url:t("v19-pc-in-url")?.value,key_signals:s,tracks:e.length?e:[d||"cn_demand"]});if(!o){h("请填写会议名称与最新边际定调内容后再保存。",!0);return}g=x([o,...g]),i.reset(),t("v19-pc-form-wrap")?.classList.add("hidden"),u(),h(`已保存本地政策纪要「${o.meeting}」，四象限与主线景气分已实时重算。`)}),{activate:B,redrawTheme(){y&&b&&u()},reset(){L+=1,y=!1,T=null,S=null,f=null}}}export{V as initPolicyCompassView};
