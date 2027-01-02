import {plot,bindPlot} from "./fundPlot.js";
import {formatFen} from "../fundMath.js";
import {escHtml as h} from "../format.js";
import {availability,buckets,groups,indexed,kinds,states,sum,summary,today} from "../fundBook.js";
import {feeNote} from "./fundTermsView.js";
import {compareFunds,currentTargets,progress,rebalance,stress} from "../fundResearch.js";
import {ledger,portfolioFeeDrag} from "../compound.js";
import {effectiveConstitution} from "../constitution.js";

export const $ = (root,sel)=>root.querySelector(sel);
export const money = n=>n==null?"—":formatFen(n);
export const percent = (n,total)=>total?(100*n/total).toFixed(1)+"%":"—";
export const signed = n=>n==null?"—":(n>0?"+":"")+money(n);
export const link = (id,text,style="")=>`<a class="${style}" href="#/tab/funds?section=fund-${id}">${text}</a>`;
export const button = (act,text,cls="ctrl-btn")=>`<button type="button" class="${cls}" data-fund="${act}">${text}</button>`;
export const opts=(set,value)=>Object.entries(set).map(([k,label])=>`<option value="${k}" ${k===value?"selected":""}>${h(Array.isArray(label)?label[0]:label)}</option>`).join("");
export const statusText=r=>states[availability(r)]+(availability(r)==="capped"?" · 剩 "+money(r.limit)+" 元":"");
export const cents = v=>v===""?null:Math.round(Number(v)*100);

const fields={
  annual:["年度运作费合计 %",100], buy:["折后申购费 %",100], sell:["到期赎回费 %",100],
  term:["对应持有月数",600], error:["年化跟踪误差 %",100], scale:["最近规模（亿元）",1e7]
};
const number=(key,label,value,min,max,step=".01",extra="")=>`<label>${label}<input type="number" name="${key}" step="${step}" min="${min}" max="${max}" value="${value??""}" ${extra}></label>`;
const formValues=form=>Object.fromEntries(new FormData(form));
const mark=(t)=>`<span class="fd-mark">${t}</span>`;
function metrics(p) {
  const fields=[["年费",p.annual,"%"],["跟踪误差",p.error,"%"],["规模",p.scale," 亿"]];
  const known=fields.filter(([,v])=>v!=null).map(([title,v,u])=>title+" "+v+u);
  return known.length?`<small>${known.join(" · ")}</small>`:"";
}

export function profileInputs(row,sample) {
  const fee=sample&&sample.service!=null?(sample.management+sample.custody+sample.service).toFixed(2):null;
  return `<details class="fd-span fd-profile"><summary>补充比较资料 · 选填</summary>
    <small>年费填管理、托管和销售服务费合计。按计划金额与期限核实申赎费，未知留空，确认为零才填 0。${feeNote(row)||(fee?"公开样本年费合计 "+fee+"%，请核对最新公告。":"")} ${sample?.firstYear?"销售服务费只计首年，使用公开首年费率时自动分段试算。":""}</small>
    ${fee?`<button class="ctrl-btn" type="button" data-use-rate="${fee}" data-rate-code="${h(sample.code)}">采用公开${sample.firstYear?"首年费":"年费"} ${fee}% · 填入 ${compare.months} 个月</button>`:""}
    <div class="fd-form">${Object.entries(fields).map(([k,[label,max]])=>number(k,label,row.profile?.[k],k==="term"?1:0,max,k==="term"?1:".0001")).join("")}</div></details>`;
}
export function useRate(form){
  const btn=form.querySelector("[data-use-rate]");
  if(!btn)return;
  const code=form.elements.namedItem("code");
  code.addEventListener("input",()=>{btn.hidden=code.value!==btn.dataset.rateCode;});
  btn.onclick=()=>{
    if(code.value!==btn.dataset.rateCode)return;
    const term=form.elements.namedItem("term");
    if(Number(term.value)!==compare.months)form.elements.namedItem("sell").value="";
    term.value=compare.months;
    form.elements.namedItem("annual").value=btn.dataset.useRate;
    form.elements.namedItem("buy").focus();
  };
}
export const profileData=f=>Object.fromEntries(Object.keys(fields).filter(k=>f[k]!=="").map(k=>[k,Number(f[k])]));

export function simplify(book,s) {
  if(!s.overlap.length)return "";
  const count=s.held.length-s.overlap.reduce((n,x)=>n+x.items.length-1,0);
  const done=s.overlap.filter(x=>x.items.some(r=>r.focus)).length;
  return `<section class="fd-card fd-simplify">
    <div class="fd-section-title"><h2>同指数放在一起看</h2>${mark("已选重点 "+done+" / "+s.overlap.length+" 组")}</div>
    <p>${s.held.length} 条持仓可归为 ${count} 个跟踪项。同指数共 ${money(sum(s.overlap,"amount"))} 元，占 ${percent(sum(s.overlap,"amount"),s.total)}。选重点只改变跟踪标记，保留每一笔持仓。</p>
    ${s.overlap.map(x=>`<details><summary>${groups[x.key][0]} <small>${x.items.length} 条</small><b>${money(x.amount)} 元 · ${percent(x.amount,s.total)}</b>
      ${x.items.some(r=>r.focus)?`<small class="fd-focus">重点 · ${h(x.items.find(r=>r.focus).name)}</small>`:""}</summary>
      ${x.items.map(r=>`<div class="fd-pair"><span>${h(r.name)}<small>${money(r.amount)} 元${availability(r)==="unknown"?"":" · "+statusText(r)}</small></span>${button("focus:"+book.rows.indexOf(r),r.focus?"取消重点":"设为重点",r.focus?"btn-primary":"ctrl-btn")}</div>`).join("")}
      <div class="fd-actions">${button("compare:"+x.key,"比较这组基金 →")}</div></details>`).join("")}
    <small>仅按所选指数分组，不代表成分股重合率。先核对份额、费率和持有天数，再决定后续跟踪对象。</small></section>`;
}

const compare={group:"",amount:100,months:36,open:false};
const peers={filter:"all",years:3,sort:"cost"};
export function setComparison(group,code) {
  Object.assign(compare,{group:group||"",open:true,requested:code});
  Object.assign(peers,{filter:"all",a:null,b:null,diff:false});
}
export function comparePanel(book,catalog) {
  const rows=[...book.rows,...catalog.filter(r=>!book.rows.some(q=>q.code===r.code))];
  const choices=[...new Set(rows.map(r=>r.group))];
  const group=choices.includes(compare.group)?compare.group:summary(book.rows).overlap[0]?.key||choices[0];
  return `<section class="fd-card fd-study"><details ${compare.open?"open":""}><summary>基金优选 <small>同指数比回报、回撤、跟踪误差与成本</small></summary>
    <div class="fc-quick">${["large","broad","sp","nas"].map(k=>`<button type="button" data-peer="${k}">${groups[k][0]}</button>`).join("")}</div>
    <form class="fd-form fd-three" data-compare>
    <label>比较方向<select name="benchmark">${opts(Object.fromEntries(choices.map(k=>[k,groups[k]])),group)}</select></label>
    ${number("costBase","单笔申购（元）",compare.amount,.01,1e9,".01","required")}
    ${number("months","持有（月）",compare.months,1,600,1,"required")}</form>
    <div data-ranked></div>
    <small>公开回报可供浏览。费用优先模式只对今天核实可购、额度足够、代码与成本齐全的同指数份额排名。假定规模和净值不变，按前端费率折算净申购额，再估算年费与对应期限赎回费。阶梯费、固定收费需另核实。净值已计提的费用不重复扣除。跟踪误差和规模需对照同一期报告，低费率不保证高回报。</small>
    </details></section>`;
}
function bindComparison(form,book,catalog,latest) {
  const panel=form.closest("details");
  let draw=null,data=null,busy=false;
  async function load(){
    if(draw||busy||!panel.open)return;
    busy=true;
    try{
      const [view,store]=await Promise.all([import("./shareCompare.js"),import("../data.js")]);
      const snapshot=await store.loadDiscovery();
      if(!form.isConnected)return;
      data=snapshot?.batch_id&&snapshot.batch_id===latest?.batch_id?snapshot:null;
      if(!data?.comparison)return;
      draw=view.drawComparison;
      form.oninput();
    }catch{draw=null;}
    finally{busy=false;}
  }
  panel.ontoggle=()=>{compare.open=panel.open;load();};
  panel.querySelectorAll("[data-peer]").forEach(b=>b.onclick=()=>{
    form.elements.benchmark.value=b.dataset.peer;
    form.oninput();
  });
  form.onsubmit=e=>e.preventDefault();
  const output=$(panel,"[data-ranked]");
  const rows=book.rows.concat(catalog.filter(r=>!book.rows.some(q=>q.code===r.code)));
  form.oninput=()=>{
    if(!form.checkValidity()){output.textContent="请填写正金额与完整月数。";return;}
    const f=formValues(form);
    if(peers.group!==f.benchmark){
      Object.assign(peers,{group:f.benchmark,years:f.benchmark==="broad"||f.benchmark==="value"||f.benchmark==="medical"?1:3,filter:"all",a:null,b:null,diff:false});
    }
    if(compare.requested){peers.a=compare.requested;compare.requested=null;}
    panel.querySelectorAll("[data-peer]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.peer===f.benchmark)));
    Object.assign(compare,{group:f.benchmark,amount:Number(f.costBase),months:Number(f.months)});
    const ranked=compareFunds(rows,f.benchmark,cents(f.costBase),Number(f.months));
    if(draw){
      draw(output,data,ranked,f.benchmark,catalog,book,peers);
      return;
    }
    const qualified=ranked.filter(r=>r.eligible);
    const indexedGroup=indexed.includes(f.benchmark);
    const intro=indexedGroup?`${qualified.length} / ${ranked.length} 条可比较。${qualified.length>=2?"按估算总费用从低到高，首尾相差 "+money(qualified.at(-1).cost-qualified[0].cost)+" 元。":"资料齐全且至少两只可购才比较高低。"}`:
      "仅并列展示，不按费用排名。"+(groups[f.benchmark][1]==="bond"?"先核对债券类型、久期和信用风险。":"请核对投资范围是否一致。");
    output.innerHTML=`<p>历史资料加载中或暂缺，先按本机费用比较。</p><p>${intro}</p>`+
      ranked.map(({row:r,cost,reference,reasons,eligible})=>{
        const i=book.rows.indexOf(r),p=r.profile||{};
        return `<div class="fd-pair fd-rank"><span><strong>${h(r.name)}</strong> ${r.focus?mark("重点"):""}
          <small>${[r.code,i<0?"公开样本":r.amount?"持有 "+money(r.amount)+" 元":"候选",availability(r)==="unknown"?"":statusText(r)].filter(Boolean).join(" · ")}</small>
          ${metrics(p)}
          ${reasons.length?`<small>${reasons.join(" · ")}</small>`:""}</span>
          <div><strong>${(eligible||(!indexedGroup&&!reasons.length))?"约 "+money(cost)+" 元":reference?"原费率示例 "+money(reference.cost)+" 元":"—"}</strong>${button(i<0?"sample:"+r.code:"edit:"+i,i<0?"加入核对":"核对")}</div></div>`;
      }).join("");
  };
  form.oninput();
  load();
}

function trend(points){
  const first=points[0].date,last=points.at(-1).date;
  const stamp=Date.parse(first),span=Date.parse(last)-stamp;
  const rows=points.map(p=>({x:(Date.parse(p.date)-stamp)/span,value:p.amount,base:p.basis}));
  return `<div class="fd-trend">
    <header><span data-index-day></span><b data-net></b></header>
    ${plot(rows,"逐笔查看持仓市值和净投入")}
    <footer><span>${first}</span><span>${last}</span></footer>
    <footer class="fx-key"><span data-balance></span><span data-basis></span></footer>
    <small>拖动查看各日记录。持有收益只看现有持仓，期间净收益按期末市值减净投入计算。</small>
  </div>`;
}
function bindTrend(root,events){
  if(!root)return;
  const points=progress(events).points;
  bindPlot(root,i=>{
    const point=points[i];
    $(root,"[data-index-day]").textContent=point.date;
    $(root,"[data-net]").textContent="净收益 "+signed(point.profit)+" 元";
    $(root,"[data-balance]").textContent="市值 "+money(point.amount);
    $(root,"[data-basis]").textContent="净投入 "+money(point.basis);
    return point.date+"，市值 "+money(point.amount)+"，净投入 "+money(point.basis)+"，净收益 "+signed(point.profit);
  });
}

let trackingOpen=false;
export function progressPanel(book,total,catalog=[]) {
  const events=book.events||[], r=ledger(events);
  const {points,end,days,pending,rate,reason,twr,twrAnnual,behaviorAlpha}=r;
  const started=points.length>0, measured=points.length>1;
  const firstDay=started?new Date(Date.parse(points[0].date)+86400000).toISOString().slice(0,10):"1900-01-01";
  const day=today(),closed=firstDay>day;
  const fee=catalog.length?portfolioFeeDrag(book.rows,catalog):null;
  const c=effectiveConstitution(book);
  const alphaBlock=behaviorAlpha!=null
    ? `<div class="cp-alpha-pill ${behaviorAlpha>=0?"is-pos":"is-neg"}"><b>行为超额（XIRR − 年化 TWR）：${behaviorAlpha>=0?"+":""}${behaviorAlpha.toFixed(2)}%</b><small>${behaviorAlpha>=0?"你的分批与克制跑赢了基金自身净值走势":"高位追入偏多，后续坚守纪律补差可改善"}</small></div>`
    : measured
      ? `<div class="cp-alpha-pill is-wait"><b>复利成长进度：${Math.min(days,365)} / 365 天</b><small>满一年自动解锁 XIRR 真实年化与行为超额（短期区间不展示百分比收益率）</small></div>`
      : "";
  const feeBlock=fee?`<div class="cp-fee-card">
    <div class="cp-fee-head"><strong>组合加权综合年费率 ${fee.weightedFeePct.toFixed(2)}%</strong><small>较主动基常见 ${fee.benchmarkFeePct.toFixed(2)}% 低 ${Math.max(0,fee.feeGapPct).toFixed(2)}%</small></div>
    <p>按 7% 长期名义年化复利静态测算，低费率纪律在 10 年维度可为你多保留约 <b>¥${money(Math.max(0,fee.savedIn10Y))}</b>（20 年约 <b>¥${money(Math.max(0,fee.savedIn20Y))}</b>）复利底座。</p>
  </div>`:"";
  const purposeBlock=c.purposes?.length?`<div class="cp-purpose-bars">
    <div class="cp-fee-head"><strong>复利安稳与善意用途锚</strong><small>${h(c.motto)}</small></div>
    ${c.purposes.map(p=>`<div class="cp-p-row"><span>${h(p.label)}</span><i><i style="width:${p.pct}%"></i></i><b>${p.pct}%${total?` · ¥${money(Math.round(total*p.pct/100))}`:""}</b></div>`).join("")}
  </div>`:"";
  return `<section class="fd-card fd-study fd-tracking">
    <div class="fd-section-title"><h2>真实复利驾驶舱</h2>${mark(started?points[0].date+" 至 "+end.date:"尚未建立期初")}</div>
    ${measured?`<div class="fd-facts"><span><small>净投入含期初</small>${money(end.basis)}</span><span><small>期间净收益</small>${signed(end.profit)}</span><span><small>期末市值</small>${money(end.amount)}</span></div>
    <small>已记录 ${days} 天 · 资金加权年化（XIRR）${rate==null?"（"+reason+"）":" "+rate.toFixed(2)+"%"}${twrAnnual!=null?" · 年化 TWR "+twrAnnual.toFixed(2)+"%":""}</small>`:
    `<p>${started?"期初 "+money(end.amount)+" 元。再记一次日终市值就能看到期间净收益。":"记下期初市值，再跟踪投入了多少、实际赚了多少。"}</p>`}
    ${alphaBlock}
    ${measured?trend(points):""}
    ${feeBlock}
    ${purposeBlock}
    ${pending?`<p class="fd-warn">期末之后还有 ${pending} 笔进出，补记日终市值后才计入收益。</p>`:""}
    <details ${trackingOpen?"open":""}><summary>${started?"记一笔 / 看历史（"+events.length+"）":"记录期初市值"}</summary>
      <form data-events class="fd-form fd-three">
        <label>确认日期<input required type="date" name="date" min="${closed?day:firstDay}" max="${day}"${closed?" disabled":""}></label>
        <label>类型<select name="kind"${closed?" disabled":""}>${opts(started?kinds:{value:"期初日终市值"},"value")}</select></label>
        ${number("eventAmount","金额（元）",null,0,1e10,".01",closed?"disabled":"required")}
        <label class="fd-span" data-order hidden>流水标识（选填）<input name="orderId" maxlength="64" placeholder="本机区分同日同额，可填自编编号" autocomplete="off" disabled></label>
        <div class="fd-actions fd-span">${total&&!closed?button("use-total","填入持有合计"):""}<button class="btn-primary"${closed?" disabled":""}>确认记录</button></div>
        <small class="fd-span" role="status">${closed?"今天的交易已含在期初市值里，明天起可继续记账。":""}</small></form>
      ${measured?`<p>净投入 = 期初 ${money(points[0].amount)} + 追加 ${money(end.paid)} − 取出 ${money(end.drawn)} − 分红转出 ${money(end.dividends)}（元）</p>`:""}
      <p>期初已含当天交易。之后按资金进出后的日终市值记账，待确认款只计一次。内部换基和分红再投只更新市值。</p>
      <small>仅按本机记录计算，满一年且结果可靠时显示 <a target="_blank" rel="noreferrer noopener" href="https://support.microsoft.com/zh-cn/excel/functions/xirr-function">XIRR 年化 ↗</a>。市值与试算预算互不改写。</small>
      ${eventList(events,points)}</details></section>`;
}
function eventList(events,points) {
  const byDay=new Map(points.map(e=>[e.date,e.profit]));
  return events.map((e,i)=>`<div class="fd-row"><span>${e.date}<small>${i?kinds[e.kind]:"期初市值"}${e.orderId?" · "+h(e.orderId):""}</small></span>
    <span>${money(e.amount)}${i&&e.kind==="value"?`<small>累计净收益 ${signed(byDay.get(e.date))}</small>`:""}</span>
    ${button("remove-event:"+i,"删除")}</div>`).reverse().join("");
}
function bindTracking(form,getBook,save,repaint) {
  const panel=form.closest("details"),amount=form.elements.eventAmount;
  const fill=$(form,"[data-fund=use-total]");
  const note=$(form,"[role=status]");
  bindTrend($(panel.parentElement,".fd-trend"),getBook().events);
  panel.ontoggle=()=>{trackingOpen=panel.open;};
  if(fill)fill.onclick=()=>{amount.value=summary(getBook().rows).total/100;};
  form.elements.kind.onchange=()=>{
    const value=form.elements.kind.value==="value";
    amount.value="";
    amount.min=value?"0":"0.01";
    if(fill)fill.disabled=!value;
    $(form,"[data-order]").hidden=form.elements.orderId.disabled=value;
    if(value)form.elements.orderId.value="";
  };
  function record(events) {
    try {save({...getBook(),events});trackingOpen=true;repaint();}
    catch(e){note.textContent=e.message;}
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const f=formValues(form), amount=cents(f.eventAmount), events=getBook().events||[];
    const orderId=f.kind==="value"?"":(f.orderId||"").trim();
    if(f.kind!=="value"&&!orderId&&events.some(x=>x.date===f.date&&x.kind===f.kind&&x.amount===amount)&&
      !confirm("同一天已有相同记录，确定再记一笔？"))return;
    record([...events,{date:f.date,kind:f.kind,amount,...(orderId?{orderId}:{})}]);
  };
  for(const btn of panel.querySelectorAll("[data-fund^=remove-event]"))btn.onclick=()=>{
    const i=Number(btn.dataset.fund.split(":")[1]);
    const events=getBook().events;
    if(!i&&events.length>1){note.textContent="请先删除后续记录，再删除期初。";note.scrollIntoView({block:"center"});return;}
    if(confirm("删除这一笔本机记录并重算收益？"))record(events.filter((_,j)=>i!==j));
  };
}

export function allocationPanel(book,s) {
  if(!book.rows.length)return "";
  return `<section class="fd-card fd-study"><details ${book.targets?"open":""}><summary>按目标比例补差 <small>只用新增资金</small></summary>
    <p>先设定希望长期持有的比例，再为每类资产选一只基金。超出目标的部分不卖出。这个方案与下方手动预算分开试算，二选一使用。</p>
    <form data-targets><div class="fd-form">
      ${number("topup","本次新增（元）",book.topup?book.topup/100:null,.01,1e9,".01","required")}
      ${s.total?button("current","填入当前比例"):""}</div>
      ${Object.entries(buckets).map(([k,label])=>{
        const options=book.rows.map((r,i)=>({r,i})).filter(({r})=>groups[r.group][1]===k);
        return `<div class="fd-goal"><span><i class="fd-${k}"></i>${label}<small>现有 ${percent(s.byBucket[k]||0,s.total)}</small></span>
        ${number("weight-"+k,"目标 %",book.targets?.[k]?book.targets[k]/100:null,0,100)}
        <label>补差基金<select name="route-${k}"><option value="">${options.length?"尚未选择":"清单中暂无"}</option>
        ${options.sort((a,b)=>Number(b.r.focus)-Number(a.r.focus)).map(({r,i})=>`<option value="${i}" ${r.route?"selected":""}>${r.focus?"★ ":""}${h(r.name)}${availability(r)==="unknown"?"":" · "+statusText(r)}</option>`).join("")}</select></label></div>`;
      }).join("")}
      <div data-gap aria-live="polite"></div>
      <div class="fd-actions"><button class="btn-primary">保存补差方案</button><span role="status"></span></div></form></details></section>`;
}
function bindAllocation(form,getBook,save) {
  const result=$(form,"[data-gap]"), note=$(form,"[role=status]");
  const keys=Object.keys(buckets);
  const copy=$(form,"[data-fund=current]");
  if(copy)copy.onclick=()=>{
    const points=currentTargets(getBook().rows);
    for(const k of keys)form.elements["weight-"+k].value=points[k]/100;
    form.oninput();
  };
  const prepare=()=>{
    const f=formValues(form),book=getBook();
    const targets=Object.fromEntries(keys.map(k=>[k,cents(f["weight-"+k])??0]));
    const rows=book.rows.map((r,i)=>({...r,route:String(i)===f["route-"+groups[r.group][1]]}));
    return {...book,rows,targets,topup:cents(f.topup)};
  };
  form.oninput=()=>{
    const {rows,targets,topup}=prepare();
    const plan=form.checkValidity()&&rebalance(rows,targets,topup);
    if(!plan) {
      const total=Object.values(targets).reduce((n,v)=>n+v,0);
      result.innerHTML=`<p>目标合计 ${money(total)}% · 请填正数预算，比例合计需为 100%。</p>`;
    }else{
      result.innerHTML=`<div class="fd-result">核实范围内 ${money(plan.placed)} 元　<b>暂留 ${money(plan.heldBack)} 元</b></div>
        ${plan.lines.filter(l=>l.current||targets[l.key]).map(l=>`<div class="fd-pair"><span>${buckets[l.key]}<small>${l.target?(l.row?statusText(l.row):"尚未选基金"):"无需补差"}</small>
          <small>${percent(l.current,plan.total)} → ${percent(l.after,plan.after)} · 目标 ${money(targets[l.key])}%</small></span>
          <span>可补 ${money(l.available)} 元<small>计划 ${money(l.target)} 元</small></span></div>`).join("")}
        <small>按投入后各类目标金额的正缺口分摊，精确到分。未选择、未录入条件、暂停及超限金额暂留，不计入新占比。未扣交易费，不自动下单。</small>`;
    }
    note.textContent="尚未保存";
    return !!plan;
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(!form.oninput())return;
    try{save(prepare());note.textContent="已保存到本机";}
    catch(err){note.textContent=err.message;}
  };
  form.oninput();
  note.textContent="";
}

export function stressPanel(s) {
  const b=s.byBucket;
  if(!(b.cn||b.us||b.bond||b.gold))return "";
  const move=(k,label)=>number(k,label+" %",0,-100,100,".01","required");
  return `<section class="fd-card fd-study">
    <div class="fd-section-title"><h2>如果几件事同时发生</h2>${mark("假设情景")}</div>
    <form data-stress class="fd-form fd-three">
      ${b.cn?move("cn","境内权益"):""}${b.us?move("us","美股美元涨跌")+move("fx","美元兑人民币"):""}
      ${b.hk?move("hk","港股人民币计价"):""}
      ${b.gold?move("gold","人民币金价"):""}
      ${b.bond?number("bp","利率变动（基点）",0,-200,200,1,"required")+number("duration","债基平均修正久期（年）",null,.01,50):""}
      <div class="fd-actions fd-span">${button("example","示例 · 权益回落")}${button("zero","全部归零")}</div></form>
    <div data-combined aria-live="polite"></div>
    <small>${b.us?"美股按未对冲美元敞口计算，汇率与资产涨跌相乘。":""}${b.bond?'债券用<a href="https://syndication.finra.org/content/duration-what-interest-rate-hike-could-do-your-bond-portfolio" rel="noopener noreferrer" target="_blank">修正久期 ↗</a>近似估算，期限不能替代久期，不含利差与凸性。':""}现金和其他资产假定不变。仅作压力测试，不是净值预测。</small></section>`;
}
function bindStress(form,book) {
  const output=$(form.parentElement,"[data-combined]");
  form.onsubmit=e=>e.preventDefault();
  form.oninput=()=>{
    const f=Object.fromEntries(Array.from(new FormData(form),([k,v])=>[k,v===""?null:Number(v)]));
    const result=form.checkValidity()&&stress(book.rows,f);
    if(!result){output.textContent="请检查输入范围。利率有变化时，需填入已核实的组合修正久期。";return;}
    output.innerHTML=`<div class="fd-result">组合变化 <b>${signed(result.diff)} 元（${percent(result.diff,result.total)}）</b>　情景总额 ${money(result.after)} 元</div>
      ${result.lines.map(l=>`<div class="fd-pair"><span><i class="fd-${l.key}"></i>${buckets[l.key]}　${l.move.toFixed(2)}%</span><b>${signed(l.diff)} 元</b></div>`).join("")}`;
  };
  for(const btn of form.querySelectorAll("button"))btn.onclick=()=>{
    form.reset();
    if(btn.dataset.fund==="example") {
      for(const [key,value] of Object.entries({cn:-5,hk:-8,us:-10,fx:3,gold:2}))
        if(form.elements[key])form.elements[key].value=value;
    }
    form.oninput();
  };
  form.oninput();
}

export function bindResearch(host,getBook,save,repaint,catalog,latest) {
  const bindings={
    compare:form=>bindComparison(form,getBook(),catalog,latest),
    targets:form=>bindAllocation(form,getBook,save),
    events:form=>bindTracking(form,getBook,save,repaint),
    stress:form=>bindStress(form,getBook())
  };
  for(const [key,bind] of Object.entries(bindings)){
    const form=$(host,`[data-${key}]`);
    if(form)bind(form);
  }
}
