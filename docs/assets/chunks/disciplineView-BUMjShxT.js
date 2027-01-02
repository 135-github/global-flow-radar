import{e as s,H as w}from"./opening-TSOxqUN-.js";import{e as T,a as N,D as S,C as j,p as x,v as k,t as q}from"./fundDesk-GZfflWpV.js";import"./wealthOs-BLBSime9.js";import"../main-CYD5NdcK.js";const C={fomo:"高位克制",panic:"回撤稳守",switch:"忍住折腾"};function E(m,p,o,u,r){const e=T(o),n=N(o,{latest:u}),c=new Set(e.rules),t=document.createElement("dialog");t.className="fj-desk cs-panel",t.setAttribute("aria-label","个人投资宪法与复利初心"),t.innerHTML=`<div class="fj-header"><div><small>守正护栏 · 仅存本机</small><h2>个人投资宪法</h2></div><button type="button" data-done>收起</button></div>
    <p class="cs-lead">复利最大的敌人不是波动，而是失控的情绪。把你的原则写在这里，每次新增投入或大额变动时自动对照校验，绝不替你锁死，但让你清清楚楚看见是否破戒。</p>
    <div class="cs-audit">
      <div class="cs-audit-head"><strong>当前自检：${n.passedCount} / ${n.totalActive} 项符合宪法</strong><small>${n.hasWarnings?"有待留意事项":"全部守正绿灯"}</small></div>
      <div class="cs-audit-list">${n.checks.map(a=>`<div class="cs-check is-${a.status}"><b>${s(a.title)}</b><span>${s(a.detail)}</span></div>`).join("")}</div>
    </div>
    <form class="cs-form">
      <label class="cs-field"><span>平台座右铭（显示在首页主卡片）</span>
        <input name="motto" type="text" maxlength="48" value="${s(e.motto)}" placeholder="${S}">
      </label>
      <fieldset class="cs-rules"><legend>我的六条投资铁律（勾选即启用自动校验）</legend>
        ${j.map(a=>`<label class="cs-rule-row"><input type="checkbox" name="rule" value="${a.id}" ${c.has(a.id)?"checked":""}><span><b>${s(a.title)}</b><small>${s(a.desc)}</small></span></label>`).join("")}
      </fieldset>
      <div class="cs-limits">
        <label>单一高波动卫星上限（%）<input name="maxSatellitePct" type="number" inputmode="numeric" min="5" max="50" step="1" value="${e.maxSatellitePct}"></label>
        <label>年度持仓变动上限（次）<input name="maxAnnualSwitches" type="number" inputmode="numeric" min="1" max="24" step="1" value="${e.maxAnnualSwitches}"></label>
      </div>
      <fieldset class="cs-purposes"><legend>复利回报的安稳与善意用途锚（合计 100%）</legend>
        ${e.purposes.map((a,l)=>`<div class="cs-purpose-row">
              <input type="text" data-p-label="${l}" maxlength="24" value="${s(a.label)}" aria-label="用途名称 ${l+1}">
              <label><input type="number" inputmode="numeric" data-p-pct="${l}" min="0" max="100" step="1" value="${a.pct}" aria-label="用途比例 ${l+1}">%</label>
            </div>`).join("")}
        <small data-p-sum role="status">当前合计 100%</small>
      </fieldset>
      <p class="cs-error" data-error role="alert"></p>
      <div class="cs-actions">
        <button type="submit" class="btn-primary">保存宪法到本机</button>
        <button type="button" class="ctrl-btn" data-reset-motto>恢复默认模板</button>
      </div>
    </form>`;const i=t.querySelector("form"),A=t.querySelector("[data-p-sum]"),$=t.querySelector("[data-error]"),y=[...t.querySelectorAll("[data-p-pct]")],h=[...t.querySelectorAll("[data-p-label]")];function g(){const a=y.reduce((l,b)=>l+(Number.parseInt(b.value,10)||0),0);return A.textContent=a===100?"当前合计 100%（已对齐）":`当前合计 ${a}%（须调整为 100%）`,A.classList.toggle("is-bad",a!==100),a===100}i.oninput=()=>{$.textContent="",g()},t.querySelector("[data-done]").onclick=()=>t.close(),t.querySelector("[data-reset-motto]").onclick=()=>{i.elements.motto.value=S,i.elements.maxSatellitePct.value="15",i.elements.maxAnnualSwitches.value="4";for(const l of i.querySelectorAll('input[name="rule"]'))l.checked=!0;[["家庭应急安全垫",50],["父母 / 教育长期金",40],["年度超额善意回馈",10]].forEach(([l,b],d)=>{h[d]&&(h[d].value=l),y[d]&&(y[d].value=String(b))}),g()},i.onsubmit=a=>{if(a.preventDefault(),!g()){$.textContent="复利用途比例合计必须等于 100%。";return}const l=[...i.querySelectorAll('input[name="rule"]:checked')].map(v=>v.value),b=h.map((v,f)=>({id:e.purposes[f]?.id||`goal_${f+1}`,label:v.value.trim(),pct:Number.parseInt(y[f].value,10)||0})),d={motto:i.elements.motto.value.trim()||S,rules:l,maxSatellitePct:Number.parseInt(i.elements.maxSatellitePct.value,10)||15,maxAnnualSwitches:Number.parseInt(i.elements.maxAnnualSwitches.value,10)||4,purposes:b};try{r({...o,constitution:d}),t.close()}catch(v){$.textContent=v.message||"保存失败，请核对输入。"}},t.onclose=()=>t.remove(),x(t,m,p)}function I(m,p,o,{onRestrain:u,onProceed:r}){const e=document.createElement("dialog");e.className="fd-dialog cs-gate",e.setAttribute("aria-label","反人性冷静三问"),e.innerHTML=`<div class="cs-gate-head"><span class="cs-gate-tag">${s(C[o.kind]||"冷静提醒")}</span><h2>${s(o.headline)}</h2></div>
    <p class="cs-gate-reason">${s(o.reason)}</p>
    <ol class="cs-prompts">${o.prompts.map(n=>`<li>${s(n)}</li>`).join("")}</ol>
    <label class="cs-field"><span>写一句此刻的真实想法（选填 · 留给未来的自己复盘）</span>
      <input type="text" maxlength="160" data-gate-note placeholder="例如：忍住未追高，先按原计划把新钱留给防守端">
    </label>
    <div class="cs-actions">
      <button type="button" class="btn-primary" data-gate-restrain>先忍住 · 记入克制本</button>
      <button type="button" class="ctrl-btn" data-gate-proceed>已冷静核实 · 继续</button>
    </div>`,e.querySelector("[data-gate-restrain]").onclick=()=>{const n=e.querySelector("[data-gate-note]").value.trim();e.close(),u?.(n)},e.querySelector("[data-gate-proceed]").onclick=()=>{e.close(),r?.()},e.onclose=()=>e.remove(),x(e,m,p)}async function L(m,p,o,u){const r=o?.restraints||[],e=document.createElement("dialog");e.className="fj-desk cs-panel",e.setAttribute("aria-label","守正克制本");const n=c=>c.length?`<div class="cs-restraint-list">${c.slice().reverse().map(t=>`<article class="cs-restraint-item">
          <div class="cs-r-head"><span class="cs-gate-tag">${s(C[t.kind]||"克制")}</span><strong>${s(t.name)}${t.code?" · "+s(t.code):""}</strong><time>${s(t.date)}</time></div>
          ${t.note?`<p class="cs-r-note">「${s(t.note)}」</p>`:""}
          <small class="cs-r-verify">${s(t.reviewStatus)}${t.refDays?` · 已过 ${t.refDays} 天`:""}</small>
        </article>`).join("")}</div>`:'<div class="cs-empty"><p>还没有克制记录。下次在估值偏高想追涨、或回撤剧烈想仓皇离场时，冷静三问会帮你把每一次「管住手」的瞬间留存下来，并用后续真实净值验证定力的价值。</p></div>';if(e.innerHTML=`<div class="fj-header"><div><small>做好人 · 守纪律的真实证据</small><h2>守正克制本（${r.length} 条）</h2></div><button type="button" data-done>收起</button></div>
    <p class="cs-lead">每一次没有冲动追高、没有恐慌割离，都是对复利最宝贵的保护。系统会用公开净值自动对照后续走势。</p>
    <div data-r-body>${n(k(r,null,q()))}</div>`,e.querySelector("[data-done]").onclick=()=>e.close(),e.onclose=()=>e.remove(),x(e,m,p),r.some(c=>c.code)){const c=await w().catch(()=>null);e.open&&c&&(!u?.batch_id||!c.batch_id||c.batch_id===u.batch_id)&&(e.querySelector("[data-r-body]").innerHTML=n(k(r,c,q())))}}export{E as openConstitution,I as openCoolingGate,L as openRestraints};
