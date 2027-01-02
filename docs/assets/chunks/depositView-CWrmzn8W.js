import{B,f as L,t as A,v as g,w as V,q as _,g as N,m as l,C as I,D as G,E as z,F as E,h as J}from"./fundDesk-B2Ee8RUw.js";import{e as x}from"./opening-DeejV10b.js";import"./wealthOs-BLBSime9.js";import"../main-B2obsdl9.js";const K={unknown:"未核对",open:"可申购",capped:"有限额",closed:"暂停申购"},M={"":"请选择",buy:"单笔",auto:"定投"},P=(e,u)=>Object.entries(e).map(([o,a])=>`<option value="${o}" ${o===u?"selected":""}>${a}</option>`).join("");function S(e,u,o,a=1e10){return`<label>${u}<input data-dp="${e}" type="number" inputmode="decimal" min="0" max="${a}" step="0.01" placeholder="0.00" value="${o?o/100:""}"></label>`}function Q(e,u){if(!e)return"<small>选择具体份额后可核对当日申购条件。</small>";const o=J(e,u);return`<div class="dp-pair">
    <label>购买方式<select data-dp="method">${P(M,e.method||"")}</select></label>
    <label>今日状态<select data-dp="status">${P(K,o)}</select></label>
    ${S("minimum","起购额（元）",e.minimum)}
    <div data-limit-box ${o==="capped"?"":"hidden"}>${S("limit","剩余额度（元）",o==="capped"?e.limit:null)}</div>
  </div>`}function W(e,u,o,a){const m=e.funds.filter(s=>s.code&&!s.partial);return`<section class="dp-line" data-direction="${e.group}">
    <div class="dp-top">
      <div><b>${N[e.group][0]}</b><small>现有 ¥${l(e.current)} · ${I(e.current,o)}</small></div>
      ${S("weight","目标 %",e.weight,100)}
    </div>
    <details><summary><span data-result></span></summary>
      <div class="dp-controls">
        ${G(e.group,a)}
        <button type="button" data-fill="${u}">把剩余比例填到这里</button>
        ${S("paid","本笔已付且尚未计入持仓（元）",0)}
        <label>选择份额<select data-dp="code">
          <option value="">${m.length?"只试算，暂不选基金":"请先将完整份额加入清单"}</option>
          ${m.map(s=>`<option value="${s.code}" ${s.code===e.code?"selected":""}>${s.code} · ${x(s.name)}${s.amount?"":" · 候选"}</option>`).join("")}
        </select></label>
        <div data-check></div>
        <div class="dp-local"><small data-local-sum></small>
          <div class="dp-actions"><button data-result-top>看合计 ↑</button><button data-another>核对下一项</button></div>
        </div>
      </div>
    </details></section>`}function X(e){const u=E(e),o=[e.day+" · 本机投入试算（元）","仅供核对，未下单。金额未扣手续费。","本次 "+l(e.gross)+"　预留 "+l(e.reserve)+"　已付 "+l(e.paid),"额度内 "+l(e.placed)+"　暂留 "+l(e.held)];for(const a of e.lines.filter(m=>m.target>0)){const m=a.row?a.row.code+" "+a.row.name.replace(/[\r\n\t]/g," ")+" "+(M[a.row.method]||""):"未选份额",s=u.items.find(r=>r.group===a.group&&r.code===a.row?.code),w=s?` · 预计 ${s.batches[0].confirmDate} 确认(${s.confirmTag})`:"";if(o.push(N[a.group][0]+" · "+m,"计划 "+l(a.target)+"　额度内 "+l(a.amount)+"　暂留 "+l(a.held)+" · "+a.reason+w),s?.isSplit){o.push("  限额多日排程（共 "+s.totalDays+" 个交易日，按当前日限额 ¥"+l(s.dailyCap)+" 推算）：");for(const r of s.batches)o.push(`    第 ${r.step} 日 ${r.date}：¥${l(r.amount)}（预计 ${r.confirmDate} 确认）`);s.truncatedDays>0&&o.push(`    …后续还有 ${s.truncatedDays} 个交易日`),s.unbuyableTail>0&&o.push(`    尾差 ¥${l(s.unbuyableTail)} 低于起购额，暂留现金`)}}return o.join(`
`)}function Y(e){const u=E(e);if(!u.hasCappedSplit)return"";const o=u.items.filter(a=>a.isSplit).map(a=>`<div class="dp-sched-fund">
    <div class="dp-sched-head"><strong>${x(a.name)} <small>${x(a.code)} · ${x(a.confirmTag)}</small></strong><span>共 ${a.totalDays} 个交易日 · 日限 ¥${l(a.dailyCap)}</span></div>
    <div class="dp-sched-rows">${a.batches.map(m=>`<div><span>第 ${m.step} 日 · ${m.date}</span><b>¥${l(m.amount)}</b><small>预计 ${m.confirmDate} 确认</small></div>`).join("")}</div>
    ${a.truncatedDays?`<small class="muted">其余 ${a.truncatedDays} 个交易日请按当日实际限额续排。</small>`:""}
    ${a.unbuyableTail?`<small class="dp-sched-tail">尾差 ¥${l(a.unbuyableTail)} 低于起购额 ¥${l(a.minimum)}，建议暂留现金垫。</small>`:""}
  </div>`).join("");return`<details class="dp-schedule" open><summary>限额多日拆单排程（共 ${u.totalDays} 个交易日 · 含 T+1/T+2 预计确认日）</summary>
    ${o}
    <small>按当前填写的日限额与 2026–2027 交易日历静态推算，实际每日额度、临时限购调整与费率请以交易页当日公告为准。</small></details>`}function Z(e){if(e.error)return`<p class="dp-error">${x(e.error)}</p>`;const u=E(e),o=new Map(u.items.map(s=>[s.group+":"+s.code,s])),a=[["额度内",e.placed],["暂留",e.held],["近期预留",e.reserve],["已付",e.paid]],m=e.lines.flatMap((s,w)=>{if(s.amount<=0)return[];const r=o.get(s.group+":"+s.row.code),D=r?` · ${r.confirmTag}(${r.batches[0].confirmDate.slice(5)})${r.isSplit?" · 拆 "+r.totalDays+" 日":""}`:"";return[`<button class="dp-fund" data-review-line="${w}"><span>${x(s.row.name)}<small>${s.row.code} · ${M[s.row.method]}${D}</small></span><b>¥${l(s.amount)} ›</b></button>`]});return`<div class="dp-money">${a.map(([s,w])=>`<div><small>${s}（元）</small><b>${l(w)}</b></div>`).join("")}</div>
    ${m.length?`<div class="dp-orders"><b>本次可安排 · ${m.length} 只</b>${m.join("")}</div>`:""}
    ${Y(e)}
    <p>${e.left?e.held?"暂留部分不会自动转投其他方向。":"计划金额均在已核额度内。":"这笔资金已全部预留或支付。"} 不卖出、不下单，金额未扣交易费用。</p>`}function tt(e,u,o,a,m,s,w=null){const r=B(o.rows,o.directionPlan),D=L(r,"current"),v=document.createElement("dialog");v.className="fj-desk dp-panel",v.setAttribute("aria-label","按我的方向补差");let $=A(),f;const c=i=>v.querySelector(i),h=(i,t=v)=>t.querySelector('[data-dp="'+i+'"]'),R=a?.gross??o.topup??(o.guide?.budget||100)*100;v.innerHTML=`<div class="fj-header"><h2>按我的方向补差</h2><button data-done>收起</button></div>
    <div class="dp-layout"><div class="dp-summary">
      ${o.snapshot?'<small class="dp-seed">按保存的持仓快照试算。已调仓请先导入新清单。</small>':""}
      <div class="dp-pair">${S("gross","本次资金（元）",R)}${S("reserve","其中近期要用（元）",a?.reserve)}</div>
      <div data-totals aria-live="polite"></div>
      <div class="dp-actions"><button data-next>核对下一项</button><button data-download>导出本次清单</button></div>
      <details class="dp-why"><summary>怎么算、怎么填</summary>
        <p>系统用加钱后的总资产算出各方向还差多少，只给低于目标的方向补差，按缺口大小分到分。持仓金额来自本机记录。</p>
        <p>已付只填本次预算中已扣款、尚未计入持仓的金额。剩余额度填交易页扣除已付和在途占用后还能买的金额，计算时不会再扣一次。</p>
        <p>同一方向可持有多只，本次只选一个入口。请按当天交易页确认单笔或定投的条件。份额、起购额或状态未核实时，资金会暂留。</p>
      </details>
      <small data-day></small>
    </div>
    <div class="dp-entries">
      <div class="dp-status"><b data-sum></b><button data-basis>按现有比例填入</button></div>
      <small data-intro>${o.directionPlan?"已载入保存的目标。":"默认沿用当前持仓比例，可逐项修改。"} 目标合计需为 100%。展开每项核对份额、额度和已付金额。</small>
      <div data-lines>${r.map((i,t)=>W(i,t,D,w)).join("")}</div>
      <div class="dp-actions"><button data-save-goal>保存方向与份额</button><button data-result-top>看合计 ↑</button></div>
      <small>只保存比例和份额代码。金额与临时核对条件关闭后清空，不改持仓或定投。</small>
      <p data-note role="status"></p>
    </div></div>`;const b=[...v.querySelectorAll("[data-direction]")];function H(i){return r[i].funds.find(t=>t.code&&t.code===r[i].code&&!t.partial)}function j(i){b[i].querySelector("[data-check]").innerHTML=Q(H(i),$)}function O(i,t){const n=b[t],d=H(t),y={...i,weight:g(h("weight",n)),paid:g(h("paid",n)),funds:[]};if(d){const p=h("status",n).value;y.funds=[{...d,method:h("method",n).value,checked:$,status:p,minimum:g(h("minimum",n)),limit:p==="capped"?g(h("limit",n)):null}]}return y}const U=i=>i.scrollIntoView({block:"center",behavior:"instant"});function T(){const i=r.map(O),t=L(i,"weight");f=z(i,g(h("gross")),g(h("reserve")),$),c("[data-sum]").textContent=Number.isFinite(t)?"目标合计 "+l(t)+"%":"请核对目标比例",c("[data-totals]").innerHTML=Z(f),c("[data-download]").disabled=!!f.error||!f.left,c("[data-save-goal]").disabled=t!==1e4||!!f.error;const n=f.lines?.filter(d=>d.held>0).length||0;c("[data-next]").disabled=!n,c("[data-next]").textContent=n?"核对暂留 · "+n+" 项":"暂无待核金额",c("[data-day]").textContent="请按 "+$+" 的交易页核对。导出文件含基金和金额，请勿转发。",b.forEach((d,y)=>{const p=f.lines?.[y],q=d.querySelector("[data-result]");q.innerHTML=p?`<b>计划 ¥${l(p.target)} · 额度内 ¥${l(p.amount)}</b>
        <small>${p.reason}${p.row&&p.target?" · "+p.row.code:""}${p.held?" · 暂留 ¥"+l(p.held):""} · 投后 ${I(p.after,f.after)}</small>`:"核对份额和额度",d.toggleAttribute("data-held-back",!!p?.held),d.querySelector("[data-local-sum]").textContent=f.error||"合计可安排 ¥"+l(f.placed)+" · 暂留 ¥"+l(f.held),d.querySelector("[data-another]").disabled=n<=(p?.held?1:0)})}function k(){return $===A()?!1:($=A(),b.forEach((i,t)=>j(t)),T(),c("[data-day]").textContent="日期已变，请按 "+$+" 的交易页面重新核对。",!0)}v.oninput=i=>{const t=i.target,n=t.closest("[data-direction]");if(n){const d=b.indexOf(n);t.dataset.dp==="code"?(r[d].code=t.value,j(d)):t.dataset.dp==="method"?(h("status",n).value="unknown",h("minimum",n).value=h("limit",n).value="",n.querySelector("[data-limit-box]").hidden=!0):t.dataset.dp==="status"&&(n.querySelector("[data-limit-box]").hidden=t.value!=="capped")}c("[data-note]").textContent="",k()||T()};let C=-1;function F(i){C=i;const t=b[i];t.querySelector("details").open=!0,t.querySelector("summary").focus({preventScroll:!0}),U(t)}v.onclick=i=>{const t=i.target.closest("button");if(t){if(t.hasAttribute("data-done"))return v.close();if(!k()){if(t.hasAttribute("data-basis")&&(b.forEach((n,d)=>h("weight",n).value=r[d].basis/100),c("[data-intro]").textContent="已按本机市值比例填入。可修改目标，合计需为 100%。",c("[data-note]").textContent="",T()),t.dataset.fill!=null){const n=Number(t.dataset.fill),d=1e4-b.reduce((y,p,q)=>y+(n===q?0:g(h("weight",p))),0);if(!Number.isFinite(d)||d<0){t.textContent="请先检查其他方向的比例";return}h("weight",b[n]).value=d/100,t.textContent="把剩余比例填到这里",c("[data-note]").textContent="",T()}if(t.hasAttribute("data-result-top")&&(c("[data-totals]").setAttribute("tabindex","-1"),c("[data-totals]").focus({preventScroll:!0}),c(".dp-summary").scrollIntoView({block:"start",behavior:"instant"})),t.dataset.reviewLine!=null&&F(Number(t.dataset.reviewLine)),t.hasAttribute("data-another")&&(C=b.indexOf(t.closest("[data-direction]"))),t.matches("[data-next],[data-another]")){for(let n=0;n<b.length;n++)if(C=(C+1)%b.length,!!b[C].hasAttribute("data-held-back")){F(C);break}}if(t.hasAttribute("data-save-goal")){if(f.error||L(r.map(O),"weight")!==1e4)return;const n=r.map((d,y)=>({group:d.group,code:d.code,weight:g(h("weight",b[y]))})).filter(d=>d.weight||d.code);try{m(n),c("[data-note]").textContent="已在本机保存方向与份额。",c("[data-intro]").textContent="已保存目标。金额和申购条件仅用于本次试算。"}catch(d){c("[data-note]").textContent=d.message}}if(t.hasAttribute("data-download")&&!f.error&&f.left){try{s()}catch(d){c("[data-note]").textContent=d.message;return}const n=document.createElement("a");n.href=URL.createObjectURL(new Blob(["\uFEFF",X(f)],{type:"text/plain;charset=utf-8"})),n.download="投入核对清单-"+$+".txt",n.click(),setTimeout(()=>URL.revokeObjectURL(n.href),3e4)}}}},V(k,v),v.onclose=()=>v.remove(),b.forEach((i,t)=>j(t)),T(),_(v,e,u)}export{tt as openDeposit};
