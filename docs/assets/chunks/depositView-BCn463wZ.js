import{B as _,f as A,t as L,v as g,w as G,q as z,g as N,m as l,C as I,D as J,E as K,F as M,h as Q}from"./fundDesk-DCrRBVlS.js";import{e as T}from"./opening-DeejV10b.js";import"./wealthOs-BLBSime9.js";import"../main-C-FJjPJY.js";const W={unknown:"未核对",open:"可申购",capped:"有限额",closed:"暂停申购"},E={"":"请选择",buy:"单笔",auto:"定投"},P=(e,p)=>Object.entries(e).map(([i,s])=>`<option value="${i}" ${i===p?"selected":""}>${s}</option>`).join("");function S(e,p,i,s=1e10){return`<label>${p}<input data-dp="${e}" type="number" inputmode="decimal" min="0" max="${s}" step="0.01" placeholder="0.00" value="${i?i/100:""}"></label>`}function X(e,p){if(!e)return"<small>选择具体份额后可核对当日申购条件。</small>";const i=Q(e,p);return`<div class="dp-pair">
    <label>购买方式<select data-dp="method">${P(E,e.method||"")}</select></label>
    <label>今日状态<select data-dp="status">${P(W,i)}</select></label>
    ${S("minimum","起购额（元）",e.minimum)}
    <div data-limit-box ${i==="capped"?"":"hidden"}>${S("limit","剩余额度（元）",i==="capped"?e.limit:null)}</div>
  </div>`}function Y(e,p,i,s){const f=e.funds.filter(a=>a.code&&!a.partial);return`<section class="dp-line" data-direction="${e.group}">
    <div class="dp-top">
      <div><b>${N[e.group][0]}</b><small>现有 ¥${l(e.current)} · ${I(e.current,i)}</small></div>
      ${S("weight","目标 %",e.weight,100)}
    </div>
    <details><summary><span data-result></span></summary>
      <div class="dp-controls">
        ${J(e.group,s)}
        <button type="button" data-fill="${p}">把剩余比例填到这里</button>
        ${S("paid","本笔已付且尚未计入持仓（元）",0)}
        <label>选择份额<select data-dp="code">
          <option value="">${f.length?"只试算，暂不选基金":"请先将完整份额加入清单"}</option>
          ${f.map(a=>`<option value="${a.code}" ${a.code===e.code?"selected":""}>${a.code} · ${T(a.name)}${a.amount?"":" · 候选"}</option>`).join("")}
        </select></label>
        <div data-check></div>
        <div class="dp-local"><small data-local-sum></small>
          <div class="dp-actions"><button data-result-top>看合计 ↑</button><button data-another>核对下一项</button></div>
        </div>
      </div>
    </details></section>`}function R(e){const p=M(e),i=[e.day+" · 本机投入试算（元）","仅供核对，未下单。金额未扣手续费。","本次 "+l(e.gross)+"　预留 "+l(e.reserve)+"　已付 "+l(e.paid),"额度内 "+l(e.placed)+"　暂留 "+l(e.held)];for(const s of e.lines.filter(f=>f.target>0)){const f=s.row?s.row.code+" "+s.row.name.replace(/[\r\n\t]/g," ")+" "+(E[s.row.method]||""):"未选份额",a=p.items.find(r=>r.group===s.group&&r.code===s.row?.code),w=a?` · 预计 ${a.batches[0].confirmDate} 确认(${a.confirmTag})`:"";if(i.push(N[s.group][0]+" · "+f,"计划 "+l(s.target)+"　额度内 "+l(s.amount)+"　暂留 "+l(s.held)+" · "+s.reason+w),a?.isSplit){i.push("  限额多日排程（共 "+a.totalDays+" 个交易日，按当前日限额 ¥"+l(a.dailyCap)+" 推算）：");for(const r of a.batches)i.push(`    第 ${r.step} 日 ${r.date}：¥${l(r.amount)}（预计 ${r.confirmDate} 确认）`);a.truncatedDays>0&&i.push(`    …后续还有 ${a.truncatedDays} 个交易日`),a.unbuyableTail>0&&i.push(`    尾差 ¥${l(a.unbuyableTail)} 低于起购额，暂留现金`)}}return i.join(`
`)}function Z(e){const p=M(e);if(!p.hasCappedSplit)return"";const i=p.items.filter(s=>s.isSplit).map(s=>`<div class="dp-sched-fund">
    <div class="dp-sched-head"><strong>${T(s.name)} <small>${T(s.code)} · ${T(s.confirmTag)}</small></strong><span>共 ${s.totalDays} 个交易日 · 日限 ¥${l(s.dailyCap)}</span></div>
    <div class="dp-sched-rows">${s.batches.map(f=>`<div><span>第 ${f.step} 日 · ${f.date}</span><b>¥${l(f.amount)}</b><small>预计 ${f.confirmDate} 确认</small></div>`).join("")}</div>
    ${s.truncatedDays?`<small class="muted">其余 ${s.truncatedDays} 个交易日请按当日实际限额续排。</small>`:""}
    ${s.unbuyableTail?`<small class="dp-sched-tail">尾差 ¥${l(s.unbuyableTail)} 低于起购额 ¥${l(s.minimum)}，建议暂留现金垫。</small>`:""}
  </div>`).join("");return`<details class="dp-schedule" open><summary>限额多日拆单排程（共 ${p.totalDays} 个交易日 · 含 T+1/T+2 预计确认日）</summary>
    ${i}
    <small>按当前填写的日限额与 2026–2027 交易日历静态推算，实际每日额度、临时限购调整与费率请以交易页当日公告为准。</small></details>`}function tt(e){if(e.error)return`<p class="dp-error">${T(e.error)}</p>`;const p=M(e),i=new Map(p.items.map(a=>[a.group+":"+a.code,a])),s=[["额度内",e.placed],["暂留",e.held],["近期预留",e.reserve],["已付",e.paid]],f=e.lines.flatMap((a,w)=>{if(a.amount<=0)return[];const r=i.get(a.group+":"+a.row.code),j=r?` · ${r.confirmTag}(${r.batches[0].confirmDate.slice(5)})${r.isSplit?" · 拆 "+r.totalDays+" 日":""}`:"";return[`<button class="dp-fund" data-review-line="${w}"><span>${T(a.row.name)}<small>${a.row.code} · ${E[a.row.method]}${j}</small></span><b>¥${l(a.amount)} ›</b></button>`]});return`<div class="dp-money">${s.map(([a,w])=>`<div><small>${a}（元）</small><b>${l(w)}</b></div>`).join("")}</div>
    ${f.length?`<div class="dp-orders"><b>本次可安排 · ${f.length} 只</b>${f.join("")}</div>`:""}
    ${Z(e)}
    <p>${e.left?e.held?"暂留部分不会自动转投其他方向。":"计划金额均在已核额度内。":"这笔资金已全部预留或支付。"} 不卖出、不下单，金额未扣交易费用。</p>`}function et(e,p,i,s,f,a,w=null){const r=_(i.rows,i.directionPlan),j=A(r,"current"),$=document.createElement("dialog");$.className="fj-desk dp-panel",$.setAttribute("aria-label","按我的方向补差");let y=L(),u;const c=d=>$.querySelector(d),b=(d,t=$)=>t.querySelector('[data-dp="'+d+'"]'),U=s?.gross??i.topup??(i.guide?.budget||100)*100;$.innerHTML=`<div class="fj-header"><h2>按我的方向补差</h2><button data-done>收起</button></div>
    <div class="dp-layout"><div class="dp-summary">
      ${i.snapshot?'<small class="dp-seed">按保存的持仓快照试算。已调仓请先导入新清单。</small>':""}
      <div class="dp-pair">${S("gross","本次资金（元）",U)}${S("reserve","其中近期要用（元）",s?.reserve)}</div>
      <div data-totals aria-live="polite"></div>
      <div class="dp-actions dp-actions-tri"><button data-next>核对下一项</button><button type="button" data-copy>复制排程清单</button><button data-download>导出本次清单</button></div>
      <details class="dp-why"><summary>怎么算、怎么填</summary>
        <p>系统用加钱后的总资产算出各方向还差多少，只给低于目标的方向补差，按缺口大小分到分。持仓金额来自本机记录。</p>
        <p>已付只填本次预算中已扣款、尚未计入持仓的金额。剩余额度填交易页扣除已付和在途占用后还能买的金额，计算时不会再扣一次。</p>
        <p>同一方向可持有多只，本次只选一个入口。请按当天交易页确认单笔或定投的条件。份额、起购额或状态未核实时，资金会暂留。</p>
      </details>
      <small data-day></small>
    </div>
    <div class="dp-entries">
      <div class="dp-status"><b data-sum></b><button data-basis>按现有比例填入</button></div>
      <small data-intro>${i.directionPlan?"已载入保存的目标。":"默认沿用当前持仓比例，可逐项修改。"} 目标合计需为 100%。展开每项核对份额、额度和已付金额。</small>
      <div data-lines>${r.map((d,t)=>Y(d,t,j,w)).join("")}</div>
      <div class="dp-actions"><button data-save-goal>保存方向与份额</button><button data-result-top>看合计 ↑</button></div>
      <small>只保存比例和份额代码。金额与临时核对条件关闭后清空，不改持仓或定投。</small>
      <p data-note role="status"></p>
    </div></div>`;const h=[...$.querySelectorAll("[data-direction]")];function H(d){return r[d].funds.find(t=>t.code&&t.code===r[d].code&&!t.partial)}function k(d){h[d].querySelector("[data-check]").innerHTML=X(H(d),y)}function O(d,t){const n=h[t],o=H(t),m={...d,weight:g(b("weight",n)),paid:g(b("paid",n)),funds:[]};if(o){const x=b("status",n).value;m.funds=[{...o,method:b("method",n).value,checked:y,status:x,minimum:g(b("minimum",n)),limit:x==="capped"?g(b("limit",n)):null}]}return m}const B=d=>d.scrollIntoView({block:"center",behavior:"instant"});function D(){const d=r.map(O),t=A(d,"weight");u=K(d,g(b("gross")),g(b("reserve")),y),c("[data-sum]").textContent=Number.isFinite(t)?"目标合计 "+l(t)+"%":"请核对目标比例",c("[data-totals]").innerHTML=tt(u);const n=!!u.error||!u.left;c("[data-copy]").disabled=n,c("[data-download]").disabled=n,c("[data-save-goal]").disabled=t!==1e4||!!u.error;const o=u.lines?.filter(m=>m.held>0).length||0;c("[data-next]").disabled=!o,c("[data-next]").textContent=o?"核对暂留 · "+o+" 项":"暂无待核金额",c("[data-day]").textContent="请按 "+y+" 的交易页核对。导出文件含基金和金额，请勿转发。",h.forEach((m,x)=>{const v=u.lines?.[x],V=m.querySelector("[data-result]");V.innerHTML=v?`<b>计划 ¥${l(v.target)} · 额度内 ¥${l(v.amount)}</b>
        <small>${v.reason}${v.row&&v.target?" · "+v.row.code:""}${v.held?" · 暂留 ¥"+l(v.held):""} · 投后 ${I(v.after,u.after)}</small>`:"核对份额和额度",m.toggleAttribute("data-held-back",!!v?.held),m.querySelector("[data-local-sum]").textContent=u.error||"合计可安排 ¥"+l(u.placed)+" · 暂留 ¥"+l(u.held),m.querySelector("[data-another]").disabled=o<=(v?.held?1:0)})}function q(){return y===L()?!1:(y=L(),h.forEach((d,t)=>k(t)),D(),c("[data-day]").textContent="日期已变，请按 "+y+" 的交易页面重新核对。",!0)}$.oninput=d=>{const t=d.target,n=t.closest("[data-direction]");if(n){const o=h.indexOf(n);t.dataset.dp==="code"?(r[o].code=t.value,k(o)):t.dataset.dp==="method"?(b("status",n).value="unknown",b("minimum",n).value=b("limit",n).value="",n.querySelector("[data-limit-box]").hidden=!0):t.dataset.dp==="status"&&(n.querySelector("[data-limit-box]").hidden=t.value!=="capped")}c("[data-note]").textContent="",q()||D()};let C=-1;function F(d){C=d;const t=h[d];t.querySelector("details").open=!0,t.querySelector("summary").focus({preventScroll:!0}),B(t)}$.onclick=d=>{const t=d.target.closest("button");if(t){if(t.hasAttribute("data-done"))return $.close();if(!q()){if(t.hasAttribute("data-basis")&&(h.forEach((n,o)=>b("weight",n).value=r[o].basis/100),c("[data-intro]").textContent="已按本机市值比例填入。可修改目标，合计需为 100%。",c("[data-note]").textContent="",D()),t.dataset.fill!=null){const n=Number(t.dataset.fill),o=1e4-h.reduce((m,x,v)=>m+(n===v?0:g(b("weight",x))),0);if(!Number.isFinite(o)||o<0){t.textContent="请先检查其他方向的比例";return}b("weight",h[n]).value=o/100,t.textContent="把剩余比例填到这里",c("[data-note]").textContent="",D()}if(t.hasAttribute("data-result-top")&&(c("[data-totals]").setAttribute("tabindex","-1"),c("[data-totals]").focus({preventScroll:!0}),c(".dp-summary").scrollIntoView({block:"start",behavior:"instant"})),t.dataset.reviewLine!=null&&F(Number(t.dataset.reviewLine)),t.hasAttribute("data-another")&&(C=h.indexOf(t.closest("[data-direction]"))),t.matches("[data-next],[data-another]")){for(let n=0;n<h.length;n++)if(C=(C+1)%h.length,!!h[C].hasAttribute("data-held-back")){F(C);break}}if(t.hasAttribute("data-save-goal")){if(u.error||A(r.map(O),"weight")!==1e4)return;const n=r.map((o,m)=>({group:o.group,code:o.code,weight:g(b("weight",h[m]))})).filter(o=>o.weight||o.code);try{f(n),c("[data-note]").textContent="已在本机保存方向与份额。",c("[data-intro]").textContent="已保存目标。金额和申购条件仅用于本次试算。"}catch(o){c("[data-note]").textContent=o.message}}if(t.hasAttribute("data-copy")&&!u.error&&u.left){try{a()}catch(m){c("[data-note]").textContent=m.message;return}const n=R(u),o=m=>{t.textContent=m?"已复制清单":"请点右侧导出",c("[data-note]").textContent=m?"已复制投入与多日拆单清单到剪贴板，含基金与金额请勿转发。":"当前环境不支持一键复制，请点击「导出本次清单」。",setTimeout(()=>{t.isConnected&&(t.textContent="复制排程清单")},2200)};navigator.clipboard?.writeText?navigator.clipboard.writeText(n).then(()=>o(!0),()=>o(!1)):o(!1);return}if(t.hasAttribute("data-download")&&!u.error&&u.left){try{a()}catch(o){c("[data-note]").textContent=o.message;return}const n=document.createElement("a");n.href=URL.createObjectURL(new Blob(["\uFEFF",R(u)],{type:"text/plain;charset=utf-8"})),n.download="投入核对清单-"+y+".txt",n.click(),setTimeout(()=>URL.revokeObjectURL(n.href),3e4)}}}},G(q,$),$.onclose=()=>$.remove(),h.forEach((d,t)=>k(t)),D(),z($,e,p)}export{et as openDeposit};
