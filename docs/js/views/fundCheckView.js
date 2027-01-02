import {watchFundDay} from "../fundDay.js";
import {inputFen} from "../fundMath.js";
import {escHtml as h} from "../format.js";
import {availability,groups,states,sum,today} from "../fundBook.js";
import {hkRisk,strategies,sleeve,sleeves} from "../fundGuide.js";
import {research} from "../discovery.js";
import {alternatives,checkPlan,recordCheck,researchContext,reviewFund} from "../fundCheck.js";
import {loadDailyStock,loadDiscovery} from "../data.js";
import {money} from "./fundResearchView.js";

const yuan=n=>money(n).replace(/\.00$/,"")+" 元";
const pct=n=>n.toFixed(2)+"%";
const choice=(value,text,on)=>`<option value="${h(String(value))}" ${on?"selected":""}>${h(text)}</option>`;
const meter=n=>`<span class="ic-meter"><i style="width:${Math.min(100,Math.max(0,n))}%"></i></span>`;
const risk={
  sp:"留意汇率、跨境额度和头部公司的集中度。",nas:"关注科技企业盈利和资本开支，也要看与标普的重叠。",
  gold:"关注黄金价格与汇率波动。黄金本身没有利息。",bond:"关注利率变化、久期与信用风险，核对赎回到账时间。",
  cn:"留意利润、现金流与分红能否持续。"
};
function holdings(fund,r){
  const {pos,other,quality,dividend,evidence,assessed}=r;
  const insight=research[fund.code]?.[3]||risk[sleeve(fund)]||"请核对基金合同中的投资范围。";
  if(!pos){
    const desc=!other?"当前没有可核对的持仓明细。":other.kind==="gold"?
      `${other.day} 季报中，黄金 ETF 占 ${pct(other.portion)}。`:
      `${other.day} 季报中，前五只债券占 ${pct(sum(other.top,"weight"))}，其中包括 ${h(other.top[0].name)}。`;
    return `<p>${desc}</p><small>${insight}</small>`;
  }
  const top=evidence.slice(0,3);
  return `<p>${top.map(s=>h(s.name)).join("、")}，三家合计约占基金的 <b>${pct(sum(top,"weight"))}</b>。</p>
    ${assessed.length?`<p>${assessed.length} 家有可比财报，${quality.length} 家通过经营筛选，其中 ${dividend.length} 家也通过分红筛选。</p>`:
      "<small>暂无足够的同口径财报，无法判断经营与分红质量。</small>"}
    <details><summary>${pos.day} 持仓明细 · 已披露部分占 ${pct(pos.cover)}</summary>
      ${evidence.map(s=>`<div class="ic-stock"><span>${h(s.name)}</span><span>${pct(s.weight)}</span><small>${s.company?.quality?
        s.company.dividend?"经营与分红达标":"经营达标":s.company?.qualityReady?h(s.company.reasons[0]):"未评估"}</small></div>`).join("")}
      <small>按同季披露折算，未披露部分不推断。经营筛选结合连续五年盈利、现金流、资本回报、负债与最新财报。分红另核对连续性、现金覆盖和派息比例。</small>
    </details><small>${insight}</small>`;
}
function valuation(fund,r){
  const m=r.market;
  if(!m){
    if(["bond","gold"].includes(sleeve(fund)))return "<p>这里不适用股票市盈率和市净率。请结合持有期限和风险看配置比例。</p>";
    return "<p>没有可验证的同指数估值，暂不判断贵或便宜。</p><small>不借用相邻指数的估值，也不根据近期涨跌下结论。</small>";
  }
  const metric=(name,v,n)=>`<div class="ic-factor"><span>${name} ${v.toFixed(2)} 倍</span>${meter(n)}<b>${n.toFixed(1)}%</b></div>`;
  return `<p>${groups[fund.group][0]} · <b>${m.level}</b></p>
    ${metric("市盈率",m.pe,m.peRank)}${metric("市净率",m.pb,m.pbRank)}
    <small>${h(m.start)} 至 ${h(m.end)}，共 ${m.samples} 个样本。百分位越高，历史上比当前便宜的样本越多。两项均在最低或最高两成时标为偏低或偏高。</small>`;
}
import {channelText,publicTerms} from "../fundTerms.js";
import {feeNote} from "./fundTermsView.js";
function researchPanel(fund,r){
  const facts=publicTerms(fund);
  const match=r.related[0];
  const overlap=!match?"":match.same?`同一组合的其他份额还有 ${h(match.row.code)}。`:
    `与已持有的 ${h(match.row.code)} 在同季披露部分重叠 ${pct(match.weight)}，完整重叠可能更高。`;
  const fee=[fund.management,fund.custody,fund.service];
  const note=feeNote(fund)||(fee.every(Number.isFinite)?`公开年费合计 ${pct(fee.reduce((a,b)=>a+b))}`:"缺费率表");
  return `<div class="ic-evidence">
    <section><h3><i>01</i> 长期持有什么</h3>${holdings(fund,r)}
    ${r.pos?`<details data-ic-cross><summary>同一家公司，还能通过哪些基金参与？</summary>
      <label>从本季披露的持仓中选择<select data-ic-company>${r.evidence.map(s=>choice(s.code,s.name+" · "+pct(s.weight),false)).join("")}</select></label>
      <div data-ic-routes></div></details>`:""}</section>
    <section><h3><i>02</i> 现在价格如何</h3>${valuation(fund,r)}</section>
    <section><h3><i>03</i> 通过哪只基金参与</h3><p>搜索 <b>${h(fund.code)}</b>，核对${h(fund.name)}的份额和今日可购额度。</p>
      <p>${groups[fund.group][0]} · ${r.same.length?`已持有 ${r.same.length} 只，共 ${yuan(r.sameAmount)}。`:"清单里还没有这个方向的持仓。"}${overlap}</p>
      <small>${note} · ${r.nav?"净值日期 "+h(r.nav):facts?"存档净值 "+facts.nav.toFixed(4)+"（"+facts.day+"）":"无同期净值"}。${r.channel?.state==="listed"?"蚂蚁基金在代销名录内 · "+h(r.channel.day):channelText(fund)}，实际可购状态与费率以当日交易页为准。</small>
      <div class="ic-jumps"><button type="button" data-ic-go="compare">同类费用与回撤 →</button>
       ${r.pos||r.other?'<button type="button" data-ic-go="inside">查看持仓 →</button>':""}</div>
    </section>
    <small>持仓与经营资料来自基金季报和公司财报，估值来自百分位网站，净值来自天天基金。仅供研究，历史表现不保证未来回报。</small></div>`;
}

function allocation(plan,guide,active){
  const total=guide.budget*100;
  return `<div class="ic-total"><span>今日额度内 <b>${yuan(plan.placed)}</b></span><span>暂留 <b>${yuan(plan.held)}</b></span></div>
    ${meter(plan.placed/total*100)}
    ${plan.retained?`<small>港股 ${yuan(plan.retained)} 保留原额。目标比例只用于表内五类。</small>`:""}
    <small>${plan.outside?`另有 ${yuan(plan.outside)} 需要核对分类，补差暂停。`:
      plan.total?"按投入后的目标缺口分配，超限部分暂留。":"空仓演示 · 选择基金并核实额度后才计入。"}</small>
    <div class="ic-grid ic-label"><span>方向与入口</span><span>目标</span><span>应补</span><span>可安排</span></div>
    ${plan.lines.map(l=>`<button class="ic-grid" data-lane="${l.key}" aria-pressed="${active===l.key}">
      <span>${l.label}<small>${l.row?.code?h(l.row.code)+" · ":""}${l.reason}</small></span>
      <span>${l.weight}%</span><span>${plan.outside?"—":l.add}</span><strong>${money(l.today).replace(/\.00$/,"")}</strong>
    </button>`).join("")}
    <small>金额单位为元。先扣除计划扣款和在途款。示例假设资产同时下跌时，${plan.outside?"五类示例":"目标组合"+(plan.retained?"（含港股）":"")}变化 ${pct(plan.decline)}，不代表最大亏损。</small>`;
}

import {placeTool} from "./fundShelf.js";

export function openCheck({host,trigger,book,guide,catalog,getLatest,initial,research=false,commit,jump}){
  const dialog=document.createElement("dialog");
  dialog.className="ic-desk";
  dialog.setAttribute("aria-label","定投前检查");
  dialog.innerHTML=`<header><h2>定投前检查</h2><button type="button" data-ic-close>关闭</button></header>
    <div class="ic-nav"><button data-scroll="aside">预算分配</button><button data-scroll=".ic-main">基金研究</button><button data-scroll="form">额度核对</button></div>
    <div class="ic-scroll"><div class="ic-layout">
    <aside><h3>下一笔怎么分</h3>
      <div class="ic-controls"><label>新增预算（元）<input data-ic-budget type="number" required min="1" max="100000000" step="1" value="${guide.budget}"></label>
      <label>配置示例<select data-ic-profile>${strategies.map((p,i)=>choice(i,p.title,i===guide.choice)).join("")}</select></label></div>
      <div data-ic-summary aria-live="polite"></div>
      <details><summary>如何计算</summary><small>按五类缺口比例分配到整元。港股保留原额，现金、其他美股和待分类持仓会暂停补差。假设债券、境内权益、标普、纳指与黄金同时下跌 3%、30%、30%、40%、10%，如有港股则假设下跌 ${-hkRisk.shock}%。</small></details>
    </aside>
    <section class="ic-main">
      <div class="ic-pick-head"><span>选择基金或份额</span>
        <small data-ic-position></small>
        <button type="button" data-ic-step="-1" aria-label="上一只基金">‹</button>
        <button type="button" data-ic-step="1" aria-label="下一只基金">›</button>
      </div><select data-ic-fund aria-label="选择基金或份额"></select>
      <div data-ic-detail></div>
      <form data-ic-form></form>
      <div class="ic-jumps"><button type="button" data-scroll="aside">↑ 预算分配</button><button type="button" data-ic-return>收起并返回</button></div>
    </section></div></div>`;
  const q=s=>dialog.querySelector(s),budget=q("[data-ic-budget]"),profile=q("[data-ic-profile]");
  const select=q("[data-ic-fund]"),form=q("form"),out=q("[data-ic-summary]"),detail=q("[data-ic-detail]");
  const drafts=new Map();
  let day=today(),context=null,selected,items,loading=false;
  const options=()=>({choice:+profile.value,budget:budget.valueAsNumber});
  const plan=()=>checkPlan(book,options(),day);
  const owned=()=>book.rows.find(r=>r===selected||r.code&&r.code===selected.code);
  function list(){
    const entries=book.rows.map(r=>catalog.find(f=>f.code===r.code&&f.group===r.group&&!r.partial)||r);
    items=entries.concat(catalog.filter(f=>!book.rows.some(r=>r.code===f.code)));
    select.innerHTML=items.map((f,i)=>choice(i,(i<entries.length?(book.rows[i].amount?"持有":"候选"):"样本")+" · "+(f.code||"缺代码")+" "+f.name,false)).join("");
  }
  function routes(){
    const field=q("[data-ic-company]");
    if(!field)return;
    const {pos}=reviewFund(selected,book.rows,context);
    const rows=alternatives(catalog,book.rows,context,pos,field.value);
    const line=({fund,weight,flag,held,limit})=>`<button type="button" data-ic-other="${fund.code}">
      <span>${h(fund.name)}<small>${fund.code} · ${held?"已持有 · ":""}${states[flag]}${flag==="capped"?" "+yuan(limit):""}</small></span>
      <b>${pct(weight)} →</b></button>`;
    q("[data-ic-routes]").innerHTML=rows.length?
      `<small>另有 ${rows.length} 个同季份额，${rows.filter(r=>r.open).length} 个已核可申购。先看今日已核和已有持仓，百分比是披露权重。</small>`+
      rows.slice(0,3).map(line).join("")+(rows.length>3?`<details><summary>展开其余 ${rows.length-3} 个份额</summary>${rows.slice(3).map(line).join("")}</details>`:""):
      "<small>同季公开样本中没有其他已披露的份额，未披露部分未知。</small>";
  }
  function drawEvidence(){
    if(!catalog.includes(selected)){
      detail.innerHTML="<p>这笔记录尚未匹配到同一份额的公开资料。请核对代码和投资方向。</p>";
      return;
    }
    detail.innerHTML=loading?"<p>正在核对净值、估值与季报…</p>":
      (context?.data?"":'<p>公开资料暂缺或已过期。<button data-reload type="button">重新读取</button></p>')+
      researchPanel(selected,reviewFund(selected,book.rows,context||{data:null,day,companies:new Map()}));
    const cross=q("[data-ic-cross]");
    if(cross){
      cross.ontoggle=()=>{if(cross.open&&cross.isConnected)routes();};
      q("[data-ic-company]").onchange=routes;
    }
  }
  function totals(){
    const result=plan();
    out.innerHTML=result?allocation(result,options(),sleeve(selected)):"<p>请输入 1 至 1 亿之间的整数。</p>";
    const resultBox=q("[data-ic-result]");
    if(!resultBox)return;
    const submit=form.querySelector("button[type=submit]");
    submit.disabled=!result;
    const l=result?.lines.find(x=>x.key===sleeve(selected));
    if(!l||result.outside){
      resultBox.textContent=!result?"请先核对预算。":result.outside?"有资产需要核对分类，已暂停补差。":
        sleeve(selected)==="hk"?"港股可在此核对额度。要加入本次预算，请用「按我的方向补差」。":"不在五类方案内，仅核实可购状态。";
      return;
    }
    if(!l.add){resultBox.textContent="本次该方向无需增加。";return;}
    if(!q("[name=pick]")?.checked){resultBox.textContent=`${l.label}应补 ${l.add} 元。未勾选时，这只基金不计入本次安排。`;return;}
    try{
      const trial=recordCheck(book,options(),selected,fields(),day);
      const line=checkPlan(trial,options(),day).lines.find(x=>x.key===l.key);
      resultBox.textContent=`按表单试算，应补 ${l.add} 元，额度内 ${yuan(line.today)}，暂留 ${yuan(line.left)}。${line.reason}。`;
    }catch(err){resultBox.textContent=err.message;}
  }
  function fields(){
    const min=q("[name=minimum]");
    return {day,method:q("[name=method]").value,minimum:inputFen(min,null),
      status:q("[name=status]").value,limit:inputFen(q("[name=limit]"),NaN),
      pick:!!q("[name=pick]")?.checked};
  }
  function show(fund){
    selected=fund;
    const index=items.indexOf(fund);
    select.value=String(index);
    q("[data-ic-position]").textContent=(index+1)+" / "+items.length;
    q('[data-ic-step="-1"]').disabled=index<=0;
    q('[data-ic-step="1"]').disabled=index>=items.length-1;
    drawEvidence();
    const row=owned(),flag=row?availability(row,day):"unknown";
    const lane=(plan()?.lines||sleeves).find(l=>l.key===sleeve(fund));
    const conflict=catalog.some(f=>f.code===fund.code&&f.group!==fund.group);
    if(!fund.code||fund.partial||conflict){
      form.innerHTML='<button type="button" class="ctrl-btn" data-ic-go="edit">补全这笔记录 →</button>';
      totals();return;
    }
    const prev=book.rows.find(r=>r.guidePick&&sleeve(r)===lane?.key);
    const previous=prev&&prev!==row?prev.code||prev.name:null;
    form.innerHTML=`<h3>核对今日申购</h3><p>${fund.code} · ${h(fund.name)}</p>
      <small>按今天的基金交易页填写。单笔和定投可能不同，仅记录一种。剩余额度请扣掉已用及在途占用，次日请重新填写。</small>
      <div class="ic-controls"><label>可购状态<select name="status">${Object.entries(states).map(([k,t])=>choice(k,t,flag===k)).join("")}</select></label>
        <label data-ic-limit>剩余额度（元）<input name="limit" type="number" step=".01" min=".01" max="10000000000" required value="${flag==="capped"?row.limit/100:""}"></label></div>
      <div class="ic-controls"><label>本次方式<select name="method">${choice("buy","单笔买入",row?.method!=="auto")}${choice("auto","定投",row?.method==="auto")}</select></label>
        <label>起购额（元）<input name="minimum" type="number" step=".01" min=".01" max="10000000000" placeholder="留空则不校验" value="${row?.minimum?row.minimum/100:""}"></label></div>
      ${lane?`<label class="ic-pick"><input type="checkbox" name="pick" ${row?.guidePick?"checked":""}>用这只补足${lane.label}${previous?"（替换 "+h(previous)+"）":""}</label>`:""}
      <p data-ic-result aria-live="polite"></p>
      <small>保存预算、档位和这只的核对结果。${row?"持有金额不变。":"将作为零持仓候选加入清单。"}不会下单。</small>
      <button type="submit" class="btn-primary">保存到本机</button><div role="status"></div>`;
    const draft=drafts.get(fund.code);
    if(draft){
      q("[name=status]").value=draft.status;
      q("[name=limit]").value=draft.limit;
      q("[name=method]").value=draft.method;
      q("[name=minimum]").value=draft.minimum==null?"":draft.minimum/100;
      const pick=q("[name=pick]");
      if(pick)pick.checked=draft.pick;
      q("[role=status]").textContent="已恢复这只基金的未保存输入。";
    }
    limitMode();totals();
  }
  function limitMode(){
    const off=q("[name=status]").value!=="capped";
    q("[data-ic-limit]").hidden=off;
    q("[name=limit]").disabled=off;
  }
  function pickLane(l){
    const row=l.row||l.funds.find(f=>f.focus&&f.code)||l.funds.find(f=>f.amount&&f.code)||l.funds[0];
    return row?items[book.rows.indexOf(row)]:items.find(f=>sleeve(f)===l.key);
  }
  async function load(){
    if(loading)return;
    loading=true;
    drawEvidence();
    try{
      const [data,stock]=await Promise.all([loadDiscovery().catch(()=>null),loadDailyStock().catch(()=>null)]);
      if(dialog.open)context=researchContext(getLatest(),data,stock,day);
    }catch{context=null;}
    finally{loading=false;if(dialog.open)drawEvidence();}
  }
  function rollover(){
    if(day===today())return false;
    drafts.clear();day=today();context=null;
    show(selected);load();
    if(q("[role=status]"))q("[role=status]").textContent="已跨日，请重新核对。";
    return true;
  }
  dialog.onclose=()=>dialog.remove();
  dialog.onclick=e=>{
    const b=e.target.closest("button");
    if(!b)return;
    if(b.dataset.scroll)q(b.dataset.scroll).scrollIntoView({block:"start"});
    if(b.dataset.icOther){
      const other=items.find(f=>f.code===b.dataset.icOther);
      if(other){show(other);q(".ic-main").scrollIntoView({block:"start"});select.focus({preventScroll:true});}
    }
    if(b.dataset.icStep){
      const next=items[select.selectedIndex+Number(b.dataset.icStep)];
      if(next)show(next);
    }
    if(b.hasAttribute("data-ic-close")||b.hasAttribute("data-ic-return"))dialog.close();
    if(b.hasAttribute("data-reload"))load();
    if(b.dataset.icGo){
      const row=owned();
      dialog.close();jump(b.dataset.icGo,selected,book.rows.indexOf(row));
    }
    if(b.dataset.lane){
      const l=plan()?.lines.find(x=>x.key===b.dataset.lane);
      if(!l)return;
      show(pickLane(l));
      select.focus({preventScroll:true});
      if(dialog.clientWidth<=780)q(".ic-main").scrollIntoView({block:"start"});
    }
  };
  select.onchange=()=>show(items[+select.value]);
  budget.oninput=profile.onchange=()=>{
    if(q("[role=status]"))q("[role=status]").textContent="";
    totals();
  };
  form.oninput=event=>{
    if(rollover())return;
    if(event.target.name==="method"){
      q("[name=status]").value="unknown";
      q("[name=limit]").value=q("[name=minimum]").value="";
      q("[role=status]").textContent="方式已切换，请重新核对额度和起购额。";
    }
    drafts.set(selected.code,{...fields(),limit:q("[name=limit]").value,lane:sleeve(selected)});
    if(event.target.name!=="method")q("[role=status]").textContent="这只基金的核对结果尚未保存。";
    limitMode();totals();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(rollover()||!form.checkValidity()||!budget.reportValidity()||!q("[name=status]"))return;
    try{
      const code=selected.code;
      const values=fields();
      book=commit(recordCheck(book,options(),selected,values,day));
      drafts.delete(code);
      if(values.pick)for(const draft of drafts.values()){
        if(draft.lane===sleeve(selected))draft.pick=false;
      }
      list();show(items.find(f=>f.code===code));
      q("[role=status]").textContent="已保存，未发起交易。";
    }catch(err){q("[role=status]").textContent=err.message;}
  };
  list();
  const lines=plan().lines;
  const first=lines.filter(l=>l.left).sort((a,b)=>b.left-a.left)[0]||lines.find(l=>l.add)||lines[1];
  show(items.find(f=>initial&&f.code===initial)||(book.rows.length?pickLane(first):items.find(f=>f.code==="110020")));
  placeTool(dialog,host,trigger);
  if(research||initial&&dialog.clientWidth<=780){
    q(".ic-main").scrollIntoView({block:"start",behavior:"instant"});
    select.focus({preventScroll:true});
  }
  watchFundDay(rollover,dialog);
  load();
}
