import {watchFundDay} from "../fundDay.js";
import {inputFen as read} from "../fundMath.js";
import {escHtml as h} from "../format.js";
import {availability,groups,today,sum} from "../fundBook.js";
import {depositGroups,depositPlan,buildCapSchedule} from "../fundResearch.js";
import {renderMacroCue} from "../fundMacroBrief.js";
import {auditConstitution,evaluateDisciplineTrigger} from "../constitution.js";
import {money,percent} from "./fundResearchView.js";
import {placeTool} from "./fundShelf.js";

const states={unknown:"未核对",open:"可申购",capped:"有限额",closed:"暂停申购"};
const methods={"":"请选择",buy:"单笔",auto:"定投"};
const options=(choices,current)=>Object.entries(choices).map(([value,label])=>
  `<option value="${value}" ${value===current?"selected":""}>${label}</option>`).join("");
function amount(key,label,value,max=1e10){
  return `<label>${label}<input data-dp="${key}" type="number" inputmode="decimal" min="0" max="${max}" step="0.01" placeholder="0.00" value="${value?value/100:""}"></label>`;
}
function restrictions(row,day){
  if(!row)return "<small>选择具体份额后可核对当日申购条件。</small>";
  const flag=availability(row,day);
  return `<div class="dp-pair">
    <label>购买方式<select data-dp="method">${options(methods,row.method||"")}</select></label>
    <label>今日状态<select data-dp="status">${options(states,flag)}</select></label>
    ${amount("minimum","起购额（元）",row.minimum)}
    <div data-limit-box ${flag==="capped"?"":"hidden"}>${amount("limit","剩余额度（元）",flag==="capped"?row.limit:null)}</div>
  </div>`;
}
function line(g,i,total,latest){
  const list=g.funds.filter(f=>f.code&&!f.partial);
  return `<section class="dp-line" data-direction="${g.group}">
    <div class="dp-top">
      <div><b>${groups[g.group][0]}</b><small>现有 ¥${money(g.current)} · ${percent(g.current,total)}</small></div>
      ${amount("weight","目标 %",g.weight,100)}
    </div>
    <details><summary><span data-result></span></summary>
      <div class="dp-controls">
        ${renderMacroCue(g.group,latest)}
        <button type="button" data-fill="${i}">把剩余比例填到这里</button>
        ${amount("paid","本笔已付且尚未计入持仓（元）",0)}
        <label>选择份额<select data-dp="code">
          <option value="">${list.length?"只试算，暂不选基金":"请先将完整份额加入清单"}</option>
          ${list.map(row=>`<option value="${row.code}" ${row.code===g.code?"selected":""}>${row.code} · ${h(row.name)}${row.amount?"":" · 候选"}</option>`).join("")}
        </select></label>
        <div data-check></div>
        <div class="dp-local"><small data-local-sum></small>
          <div class="dp-actions"><button data-result-top>看合计 ↑</button><button data-another>核对下一项</button></div>
        </div>
      </div>
    </details></section>`;
}
function orderText(plan){
  const sched=buildCapSchedule(plan);
  const lines=[plan.day+" · 本机投入试算（元）","仅供核对，未下单。金额未扣手续费。",
    "本次 "+money(plan.gross)+"　预留 "+money(plan.reserve)+"　已付 "+money(plan.paid),
    "额度内 "+money(plan.placed)+"　暂留 "+money(plan.held)];
  for(const l of plan.lines.filter(l=>l.target>0)){
    const fund=l.row?l.row.code+" "+l.row.name.replace(/[\r\n\t]/g," ")+" "+(methods[l.row.method]||""):"未选份额";
    const sItem=sched.items.find(x=>x.group===l.group&&x.code===l.row?.code);
    const confirmTxt=sItem?` · 预计 ${sItem.batches[0].confirmDate} 确认(${sItem.confirmTag})`:"";
    lines.push(groups[l.group][0]+" · "+fund,"计划 "+money(l.target)+"　额度内 "+money(l.amount)+"　暂留 "+money(l.held)+" · "+l.reason+confirmTxt);
    if(sItem?.isSplit){
      lines.push("  限额多日排程（共 "+sItem.totalDays+" 个交易日，按当前日限额 ¥"+money(sItem.dailyCap)+" 推算）：");
      for(const b of sItem.batches){
        lines.push(`    第 ${b.step} 日 ${b.date}：¥${money(b.amount)}（预计 ${b.confirmDate} 确认）`);
      }
      if(sItem.truncatedDays>0)lines.push(`    …后续还有 ${sItem.truncatedDays} 个交易日`);
      if(sItem.unbuyableTail>0)lines.push(`    尾差 ¥${money(sItem.unbuyableTail)} 低于起购额，暂留现金`);
    }
  }
  return lines.join("\n");
}
function capScheduleHtml(plan){
  const sched=buildCapSchedule(plan);
  if(!sched.hasCappedSplit)return "";
  const blocks=sched.items.filter(x=>x.isSplit).map(x=>`<div class="dp-sched-fund">
    <div class="dp-sched-head"><strong>${h(x.name)} <small>${h(x.code)} · ${h(x.confirmTag)}</small></strong><span>共 ${x.totalDays} 个交易日 · 日限 ¥${money(x.dailyCap)}</span></div>
    <div class="dp-sched-rows">${x.batches.map(b=>`<div><span>第 ${b.step} 日 · ${b.date}</span><b>¥${money(b.amount)}</b><small>预计 ${b.confirmDate} 确认</small></div>`).join("")}</div>
    ${x.truncatedDays?`<small class="muted">其余 ${x.truncatedDays} 个交易日请按当日实际限额续排。</small>`:""}
    ${x.unbuyableTail?`<small class="dp-sched-tail">尾差 ¥${money(x.unbuyableTail)} 低于起购额 ¥${money(x.minimum)}，建议暂留现金垫。</small>`:""}
  </div>`).join("");
  return `<details class="dp-schedule" open><summary>限额多日拆单排程（共 ${sched.totalDays} 个交易日 · 含 T+1/T+2 预计确认日）</summary>
    ${blocks}
    <small>按当前填写的日限额与 2026–2027 交易日历静态推算，实际每日额度、临时限购调整与费率请以交易页当日公告为准。</small></details>`;
}
function results(plan){
  if(plan.error)return `<p class="dp-error">${h(plan.error)}</p>`;
  const sched=buildCapSchedule(plan);
  const byLine=new Map(sched.items.map(x=>[x.group+":"+x.code,x]));
  const stats=[["额度内",plan.placed],["暂留",plan.held],["近期预留",plan.reserve],["已付",plan.paid]];
  const ready=plan.lines.flatMap((l,i)=>{
    if(l.amount<=0)return [];
    const sItem=byLine.get(l.group+":"+l.row.code);
    const extra=sItem?` · ${sItem.confirmTag}(${sItem.batches[0].confirmDate.slice(5)})${sItem.isSplit?" · 拆 "+sItem.totalDays+" 日":""}`:"";
    return [`<button class="dp-fund" data-review-line="${i}"><span>${h(l.row.name)}<small>${l.row.code} · ${methods[l.row.method]}${extra}</small></span><b>¥${money(l.amount)} ›</b></button>`];
  });
  return `<div class="dp-money">${stats.map(([label,value])=>`<div><small>${label}（元）</small><b>${money(value)}</b></div>`).join("")}</div>
    ${ready.length?`<div class="dp-orders"><b>本次可安排 · ${ready.length} 只</b>${ready.join("")}</div>`:""}
    ${capScheduleHtml(plan)}
    <p>${!plan.left?"这笔资金已全部预留或支付。":plan.held?"暂留部分不会自动转投其他方向。":"计划金额均在已核额度内。"} 不卖出、不下单，金额未扣交易费用。</p>`;
}

export function openDeposit(host,trigger,book,trial,commit,verifyExport,latest=null,onRestrain=null){
  const items=depositGroups(book.rows,book.directionPlan);
  const total=sum(items,"current");
  const panel=document.createElement("dialog");
  panel.className="fj-desk dp-panel";
  panel.setAttribute("aria-label","按我的方向补差");
  let day=today(),plan;
  const q=sel=>panel.querySelector(sel);
  const field=(key,root=panel)=>root.querySelector('[data-dp="'+key+'"]');
  const gross=trial?.gross??book.topup??(book.guide?.budget||100)*100;
  panel.innerHTML=`<div class="fj-header"><h2>按我的方向补差</h2><button data-done>收起</button></div>
    <div class="dp-layout"><div class="dp-summary">
      ${book.snapshot?"<small class=\"dp-seed\">按保存的持仓快照试算。已调仓请先导入新清单。</small>":""}
      <div class="dp-pair">${amount("gross","本次资金（元）",gross)}${amount("reserve","其中近期要用（元）",trial?.reserve)}</div>
      <div data-totals aria-live="polite"></div>
      <div data-cs-audit></div>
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
      <small data-intro>${book.directionPlan?"已载入保存的目标。":"默认沿用当前持仓比例，可逐项修改。"} 目标合计需为 100%。展开每项核对份额、额度和已付金额。</small>
      <div data-lines>${items.map((g,i)=>line(g,i,total,latest)).join("")}</div>
      <div class="dp-actions"><button data-save-goal>保存方向与份额</button><button data-result-top>看合计 ↑</button></div>
      <small>只保存比例和份额代码。金额与临时核对条件关闭后清空，不改持仓或定投。</small>
      <p data-note role="status"></p>
    </div></div>`;
  const lines=[...panel.querySelectorAll("[data-direction]")];
  function rowOf(i){
    return items[i].funds.find(r=>r.code&&r.code===items[i].code&&!r.partial);
  }
  function setChecks(i){
    lines[i].querySelector("[data-check]").innerHTML=restrictions(rowOf(i),day);
  }
  function inputs(g,i){
    const el=lines[i],row=rowOf(i);
    const group={...g,weight:read(field("weight",el)),paid:read(field("paid",el)),funds:[]};
    if(row){
      const status=field("status",el).value;
      group.funds=[{...row,method:field("method",el).value,checked:day,status,
        minimum:read(field("minimum",el)),limit:status==="capped"?read(field("limit",el)):null}];
    }
    return group;
  }
  const jump=el=>el.scrollIntoView({block:"center",behavior:"instant"});
  function calculate(){
    const data=items.map(inputs);
    const weight=sum(data,"weight");
    plan=depositPlan(data,read(field("gross")),read(field("reserve")),day);
    q("[data-sum]").textContent=Number.isFinite(weight)?"目标合计 "+money(weight)+"%":"请核对目标比例";
    q("[data-totals]").innerHTML=results(plan);
    const audit=auditConstitution(book,{plan,latest,day});
    const warnItem=audit.checks.find(x=>x.status==="warn");
    q("[data-cs-audit]").innerHTML=warnItem
      ? `<div class="cs-dep-bar is-warn"><span><b>宪法提醒 · ${h(warnItem.title)}</b> ${h(warnItem.detail)}</span><button type="button" class="ctrl-btn" data-cooling-gate>冷静三问</button></div>`
      : `<div class="cs-dep-bar is-ok"><span><b>守正宪法 ${audit.passedCount}/${audit.totalActive}</b> · ${h(audit.motto)}</span></div>`;
    const blocked=!!plan.error||!plan.left;
    q("[data-copy]").disabled=blocked;
    q("[data-download]").disabled=blocked;
    q("[data-save-goal]").disabled=weight!==10000||!!plan.error;
    const needs=plan.lines?.filter(l=>l.held>0).length||0;
    q("[data-next]").disabled=!needs;
    q("[data-next]").textContent=needs?"核对暂留 · "+needs+" 项":"暂无待核金额";
    q("[data-day]").textContent="请按 "+day+" 的交易页核对。导出文件含基金和金额，请勿转发。";
    lines.forEach((el,i)=>{
      const l=plan.lines?.[i];
      const text=el.querySelector("[data-result]");
      text.innerHTML=l?`<b>计划 ¥${money(l.target)} · 额度内 ¥${money(l.amount)}</b>
        <small>${l.reason}${l.row&&l.target?" · "+l.row.code:""}${l.held?" · 暂留 ¥"+money(l.held):""} · 投后 ${percent(l.after,plan.after)}</small>`:"核对份额和额度";
      el.toggleAttribute("data-held-back",!!l?.held);
      el.querySelector("[data-local-sum]").textContent=plan.error||
        "合计可安排 ¥"+money(plan.placed)+" · 暂留 ¥"+money(plan.held);
      el.querySelector("[data-another]").disabled=needs<=(l?.held?1:0);
    });
  }
  function checkDay(){
    if(day===today())return false;
    day=today();
    lines.forEach((_,i)=>setChecks(i));
    calculate();
    q("[data-day]").textContent="日期已变，请按 "+day+" 的交易页面重新核对。";
    return true;
  }
  panel.oninput=e=>{
    const input=e.target;
    const el=input.closest("[data-direction]");
    if(el){
      const i=lines.indexOf(el);
      if(input.dataset.dp==="code"){
        items[i].code=input.value;
        setChecks(i);
      }else if(input.dataset.dp==="method"){
        field("status",el).value="unknown";
        field("minimum",el).value=field("limit",el).value="";
        el.querySelector("[data-limit-box]").hidden=true;
      }else if(input.dataset.dp==="status"){
        el.querySelector("[data-limit-box]").hidden=input.value!=="capped";
      }
    }
    q("[data-note]").textContent="";
    if(!checkDay())calculate();
  };
  let pointer=-1;
  function openLine(i){
    pointer=i;
    const el=lines[i];
    el.querySelector("details").open=true;
    el.querySelector("summary").focus({preventScroll:true});
    jump(el);
  }
  panel.onclick=e=>{
    const button=e.target.closest("button");
    if(!button)return;
    if(button.hasAttribute("data-done"))return panel.close();
    if(checkDay())return;
    if(button.hasAttribute("data-basis")){
      lines.forEach((el,i)=>field("weight",el).value=items[i].basis/100);
      q("[data-intro]").textContent="已按本机市值比例填入。可修改目标，合计需为 100%。";
      q("[data-note]").textContent="";
      calculate();
    }
    if(button.dataset.fill!=null){
      const i=Number(button.dataset.fill);
      const room=10000-lines.reduce((n,el,j)=>n+(i===j?0:read(field("weight",el))),0);
      if(!Number.isFinite(room)||room<0){
        button.textContent="请先检查其他方向的比例";
        return;
      }
      field("weight",lines[i]).value=room/100;
      button.textContent="把剩余比例填到这里";
      q("[data-note]").textContent="";
      calculate();
    }
    if(button.hasAttribute("data-result-top")){
      q("[data-totals]").setAttribute("tabindex","-1");
      q("[data-totals]").focus({preventScroll:true});
      q(".dp-summary").scrollIntoView({block:"start",behavior:"instant"});
    }
    if(button.dataset.reviewLine!=null)openLine(Number(button.dataset.reviewLine));
    if(button.hasAttribute("data-another"))pointer=lines.indexOf(button.closest("[data-direction]"));
    if(button.matches("[data-next],[data-another]")){
      for(let n=0;n<lines.length;n++){
        pointer=(pointer+1)%lines.length;
        const el=lines[pointer];
        if(!el.hasAttribute("data-held-back"))continue;
        openLine(pointer);break;
      }
    }
    if(button.hasAttribute("data-save-goal")){
      if(plan.error||sum(items.map(inputs),"weight")!==10000)return;
      const directionPlan=items.map((g,i)=>({group:g.group,code:g.code,weight:read(field("weight",lines[i]))}))
        .filter(g=>g.weight||g.code);
      try{
        commit(directionPlan);
        q("[data-note]").textContent="已在本机保存方向与份额。";
        q("[data-intro]").textContent="已保存目标。金额和申购条件仅用于本次试算。";
      }catch(error){q("[data-note]").textContent=error.message;}
    }
    if(button.hasAttribute("data-cooling-gate")){
      const topLine=(plan?.lines||[]).filter(l=>l.amount>0).sort((a,b)=>b.after-a.after)[0];
      const pct=topLine&&plan.after?(topLine.after/plan.after)*100:null;
      const trig=evaluateDisciplineTrigger({actionKind:"deposit",group:topLine?.group||"",name:topLine?groups[topLine.group][0]:"本次新增投入",projectedPct:pct,book,day});
      const info=trig.triggered?trig:{triggered:true,kind:"fomo",headline:"新增投入前 · 冷静三问",reason:"对照个人投资宪法，再次确认本次投入符合长期纪律。",prompts:["这笔投入是原定长期计划，还是被短期行情带动？","未来 3 年内是否确定不会动用这笔钱？","当前仓位边界与限购节奏是否清晰？"]};
      import("./disciplineView.js").then(({openCoolingGate})=>{
        openCoolingGate(panel,button,info,{
          onRestrain:note=>{
            onRestrain?.({date:day,kind:info.kind,group:topLine?.group||"",code:topLine?.row?.code||"",name:topLine?.row?.name||"本次新增试算",amount:plan?.placed||0,note});
            q("[data-note]").textContent="已记入守正克制本，本次暂缓执行。";
          },
          onProceed:()=>{q("[data-note]").textContent="已冷静核实，可按下方清单分批执行。";}
        });
      });
      return;
    }
    if(button.hasAttribute("data-copy")&&!plan.error&&plan.left){
      try{verifyExport();}
      catch(error){q("[data-note]").textContent=error.message;return;}
      const txt=orderText(plan);
      const done=ok=>{
        button.textContent=ok?"已复制清单":"请点右侧导出";
        q("[data-note]").textContent=ok?"已复制投入与多日拆单清单到剪贴板，含基金与金额请勿转发。":"当前环境不支持一键复制，请点击「导出本次清单」。";
        setTimeout(()=>{if(button.isConnected)button.textContent="复制排程清单";},2200);
      };
      if(navigator.clipboard?.writeText){
        navigator.clipboard.writeText(txt).then(()=>done(true),()=>done(false));
      }else{
        done(false);
      }
      return;
    }
    if(button.hasAttribute("data-download")&&!plan.error&&plan.left){
      try{verifyExport();}
      catch(error){q("[data-note]").textContent=error.message;return;}
      const link=document.createElement("a");
      link.href=URL.createObjectURL(new Blob(["\ufeff",orderText(plan)],{type:"text/plain;charset=utf-8"}));
      link.download="投入核对清单-"+day+".txt";
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }
  };
  watchFundDay(checkDay,panel);
  panel.onclose=()=>panel.remove();
  lines.forEach((_,i)=>setChecks(i));
  calculate();
  placeTool(panel,host,trigger);
}
