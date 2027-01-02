import{B as U,f as j,t as k,v as g,w as B,q as I,g as H,m as r,C as M,D as V,h as _}from"./fundDesk-CgqsZLp6.js";import{e as A}from"./opening-BU0Lesbd.js";import"./wealthOs-BLBSime9.js";const G={unknown:"未核对",open:"可申购",capped:"有限额",closed:"暂停申购"},L={"":"请选择",buy:"单笔",auto:"定投"},N=(e,m)=>Object.entries(e).map(([n,d])=>`<option value="${n}" ${n===m?"selected":""}>${d}</option>`).join("");function w(e,m,n,d=1e10){return`<label>${m}<input data-dp="${e}" type="number" inputmode="decimal" min="0" max="${d}" step="0.01" placeholder="0.00" value="${n?n/100:""}"></label>`}function z(e,m){if(!e)return"<small>选择具体份额后可核对当日申购条件。</small>";const n=_(e,m);return`<div class="dp-pair">
    <label>购买方式<select data-dp="method">${N(L,e.method||"")}</select></label>
    <label>今日状态<select data-dp="status">${N(G,n)}</select></label>
    ${w("minimum","起购额（元）",e.minimum)}
    <div data-limit-box ${n==="capped"?"":"hidden"}>${w("limit","剩余额度（元）",n==="capped"?e.limit:null)}</div>
  </div>`}function J(e,m,n){const d=e.funds.filter(f=>f.code&&!f.partial);return`<section class="dp-line" data-direction="${e.group}">
    <div class="dp-top">
      <div><b>${H[e.group][0]}</b><small>现有 ¥${r(e.current)} · ${M(e.current,n)}</small></div>
      ${w("weight","目标 %",e.weight,100)}
    </div>
    <details><summary><span data-result></span></summary>
      <div class="dp-controls">
        <button type="button" data-fill="${m}">把剩余比例填到这里</button>
        ${w("paid","本笔已付且尚未计入持仓（元）",0)}
        <label>选择份额<select data-dp="code">
          <option value="">${d.length?"只试算，暂不选基金":"请先将完整份额加入清单"}</option>
          ${d.map(f=>`<option value="${f.code}" ${f.code===e.code?"selected":""}>${f.code} · ${A(f.name)}${f.amount?"":" · 候选"}</option>`).join("")}
        </select></label>
        <div data-check></div>
        <div class="dp-local"><small data-local-sum></small>
          <div class="dp-actions"><button data-result-top>看合计 ↑</button><button data-another>核对下一项</button></div>
        </div>
      </div>
    </details></section>`}function K(e){const m=[e.day+" · 本机投入试算（元）","仅供核对，未下单。金额未扣手续费。","本次 "+r(e.gross)+"　预留 "+r(e.reserve)+"　已付 "+r(e.paid),"额度内 "+r(e.placed)+"　暂留 "+r(e.held)];for(const n of e.lines.filter(d=>d.target>0)){const d=n.row?n.row.code+" "+n.row.name.replace(/[\r\n\t]/g," ")+" "+(L[n.row.method]||""):"未选份额";m.push(H[n.group][0]+" · "+d,"计划 "+r(n.target)+"　额度内 "+r(n.amount)+"　暂留 "+r(n.held)+" · "+n.reason)}return m.join(`
`)}function Q(e){if(e.error)return`<p class="dp-error">${A(e.error)}</p>`;const m=[["额度内",e.placed],["暂留",e.held],["近期预留",e.reserve],["已付",e.paid]],n=e.lines.flatMap((d,f)=>d.amount>0?[`<button class="dp-fund" data-review-line="${f}"><span>${A(d.row.name)}<small>${d.row.code} · ${L[d.row.method]}</small></span><b>¥${r(d.amount)} ›</b></button>`]:[]);return`<div class="dp-money">${m.map(([d,f])=>`<div><small>${d}（元）</small><b>${r(f)}</b></div>`).join("")}</div>
    ${n.length?`<div class="dp-orders"><b>本次可安排 · ${n.length} 只</b>${n.join("")}</div>`:""}
    <p>${e.left?e.held?"暂留部分不会自动转投其他方向。":"计划金额均在已核额度内。":"这笔资金已全部预留或支付。"} 不卖出、不下单，金额未扣交易费用。</p>`}function W(e,m,n,d,f,D){const h=U(n.rows,n.directionPlan),F=j(h,"current"),b=document.createElement("dialog");b.className="fj-desk dp-panel",b.setAttribute("aria-label","按我的方向补差");let v=k(),c;const i=s=>b.querySelector(s),u=(s,t=b)=>t.querySelector('[data-dp="'+s+'"]'),P=d?.gross??n.topup??(n.guide?.budget||100)*100;b.innerHTML=`<div class="fj-header"><h2>按我的方向补差</h2><button data-done>收起</button></div>
    <div class="dp-layout"><div class="dp-summary">
      ${n.snapshot?'<small class="dp-seed">按保存的持仓快照试算。已调仓请先导入新清单。</small>':""}
      <div class="dp-pair">${w("gross","本次资金（元）",P)}${w("reserve","其中近期要用（元）",d?.reserve)}</div>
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
      <small data-intro>${n.directionPlan?"已载入保存的目标。":"默认沿用当前持仓比例，可逐项修改。"} 目标合计需为 100%。展开每项核对份额、额度和已付金额。</small>
      <div data-lines>${h.map((s,t)=>J(s,t,F)).join("")}</div>
      <div class="dp-actions"><button data-save-goal>保存方向与份额</button><button data-result-top>看合计 ↑</button></div>
      <small>只保存比例和份额代码。金额与临时核对条件关闭后清空，不改持仓或定投。</small>
      <p data-note role="status"></p>
    </div></div>`;const p=[...b.querySelectorAll("[data-direction]")];function T(s){return h[s].funds.find(t=>t.code&&t.code===h[s].code&&!t.partial)}function C(s){p[s].querySelector("[data-check]").innerHTML=z(T(s),v)}function E(s,t){const a=p[t],o=T(t),$={...s,weight:g(u("weight",a)),paid:g(u("paid",a)),funds:[]};if(o){const l=u("status",a).value;$.funds=[{...o,method:u("method",a).value,checked:v,status:l,minimum:g(u("minimum",a)),limit:l==="capped"?g(u("limit",a)):null}]}return $}const R=s=>s.scrollIntoView({block:"center",behavior:"instant"});function x(){const s=h.map(E),t=j(s,"weight");c=V(s,g(u("gross")),g(u("reserve")),v),i("[data-sum]").textContent=Number.isFinite(t)?"目标合计 "+r(t)+"%":"请核对目标比例",i("[data-totals]").innerHTML=Q(c),i("[data-download]").disabled=!!c.error||!c.left,i("[data-save-goal]").disabled=t!==1e4||!!c.error;const a=c.lines?.filter(o=>o.held>0).length||0;i("[data-next]").disabled=!a,i("[data-next]").textContent=a?"核对暂留 · "+a+" 项":"暂无待核金额",i("[data-day]").textContent="请按 "+v+" 的交易页核对。导出文件含基金和金额，请勿转发。",p.forEach((o,$)=>{const l=c.lines?.[$],S=o.querySelector("[data-result]");S.innerHTML=l?`<b>计划 ¥${r(l.target)} · 额度内 ¥${r(l.amount)}</b>
        <small>${l.reason}${l.row&&l.target?" · "+l.row.code:""}${l.held?" · 暂留 ¥"+r(l.held):""} · 投后 ${M(l.after,c.after)}</small>`:"核对份额和额度",o.toggleAttribute("data-held-back",!!l?.held),o.querySelector("[data-local-sum]").textContent=c.error||"合计可安排 ¥"+r(c.placed)+" · 暂留 ¥"+r(c.held),o.querySelector("[data-another]").disabled=a<=(l?.held?1:0)})}function q(){return v===k()?!1:(v=k(),p.forEach((s,t)=>C(t)),x(),i("[data-day]").textContent="日期已变，请按 "+v+" 的交易页面重新核对。",!0)}b.oninput=s=>{const t=s.target,a=t.closest("[data-direction]");if(a){const o=p.indexOf(a);t.dataset.dp==="code"?(h[o].code=t.value,C(o)):t.dataset.dp==="method"?(u("status",a).value="unknown",u("minimum",a).value=u("limit",a).value="",a.querySelector("[data-limit-box]").hidden=!0):t.dataset.dp==="status"&&(a.querySelector("[data-limit-box]").hidden=t.value!=="capped")}i("[data-note]").textContent="",q()||x()};let y=-1;function O(s){y=s;const t=p[s];t.querySelector("details").open=!0,t.querySelector("summary").focus({preventScroll:!0}),R(t)}b.onclick=s=>{const t=s.target.closest("button");if(t){if(t.hasAttribute("data-done"))return b.close();if(!q()){if(t.hasAttribute("data-basis")&&(p.forEach((a,o)=>u("weight",a).value=h[o].basis/100),i("[data-intro]").textContent="已按本机市值比例填入。可修改目标，合计需为 100%。",i("[data-note]").textContent="",x()),t.dataset.fill!=null){const a=Number(t.dataset.fill),o=1e4-p.reduce(($,l,S)=>$+(a===S?0:g(u("weight",l))),0);if(!Number.isFinite(o)||o<0){t.textContent="请先检查其他方向的比例";return}u("weight",p[a]).value=o/100,t.textContent="把剩余比例填到这里",i("[data-note]").textContent="",x()}if(t.hasAttribute("data-result-top")&&(i("[data-totals]").setAttribute("tabindex","-1"),i("[data-totals]").focus({preventScroll:!0}),i(".dp-summary").scrollIntoView({block:"start",behavior:"instant"})),t.dataset.reviewLine!=null&&O(Number(t.dataset.reviewLine)),t.hasAttribute("data-another")&&(y=p.indexOf(t.closest("[data-direction]"))),t.matches("[data-next],[data-another]")){for(let a=0;a<p.length;a++)if(y=(y+1)%p.length,!!p[y].hasAttribute("data-held-back")){O(y);break}}if(t.hasAttribute("data-save-goal")){if(c.error||j(h.map(E),"weight")!==1e4)return;const a=h.map((o,$)=>({group:o.group,code:o.code,weight:g(u("weight",p[$]))})).filter(o=>o.weight||o.code);try{f(a),i("[data-note]").textContent="已在本机保存方向与份额。",i("[data-intro]").textContent="已保存目标。金额和申购条件仅用于本次试算。"}catch(o){i("[data-note]").textContent=o.message}}if(t.hasAttribute("data-download")&&!c.error&&c.left){try{D()}catch(o){i("[data-note]").textContent=o.message;return}const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\uFEFF",K(c)],{type:"text/plain;charset=utf-8"})),a.download="投入核对清单-"+v+".txt",a.click(),setTimeout(()=>URL.revokeObjectURL(a.href),3e4)}}}},B(q,b),b.onclose=()=>b.remove(),p.forEach((s,t)=>C(t)),x(),I(b,e,m)}export{W as openDeposit};
