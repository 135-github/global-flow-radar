import {inputFen} from "../fundMath.js";
import {watchFundDay} from "../fundDay.js";
import {bindShelf,fundFilter,shareClass,pager,placeTool,closeTool} from "./fundShelf.js";
import {paths} from "../fundPaths.js";
import {escHtml as h} from "../format.js";
import {fundStore} from "../storage/fundStore.js";
import {availability,buckets,groups,reference,splitBudget,states,sum,summary,today} from "../fundBook.js";

import {$,money,percent,signed,link,button,opts,statusText,cents,comparePanel,profileInputs,profileData,useRate,
  progressPanel,allocationPanel,stressPanel,bindResearch,setComparison,simplify} from "./fundResearchView.js";

import {progress} from "../fundResearch.js";
import {portfolioFeeDrag,localNavEstimate} from "../compound.js";
import {auditConstitution,evaluateDisciplineTrigger} from "../constitution.js";
import {loadDiscoveryDaily} from "../data.js";
import {icon,ring,growthForm,bindGrowth,openGrowth,bindRings} from "./fundVisuals.js";
import {withTerms,publicTerms} from "../fundTerms.js";
import {sourceSummary,termDetails} from "./fundTermsView.js";
import {guideDefaults,guideView,bindGuide,reviewNotes,reviewMatch} from "./fundGuideView.js";
import {renderMacroCue,renderMacroBadge,qdiiHighPremiumBadge} from "../fundMacroBrief.js";

const localSeed = globalThis.location?.protocol==="file:" && document.getElementById("local-fund-book")?.textContent;
const reading=localSeed&&document.getElementById("local-fund-reading");
const localReview = localSeed && document.getElementById("local-fund-review")?.textContent;
const review=localReview?JSON.parse(localReview):null;
const store=fundStore(localSeed,undefined,localSeed&&document.getElementById("local-fund-book").dataset.edition);
let revision=0, book, warning="", filter="", category="", availableOnly=false, query="";
let latest, history, conflicted=false, toolIntent=0, lastImport=null;
function loadBook(){
  ({book,warning}=store.read());
  const before=store.previous();
  lastImport=before?{before,after:book,message:"已保留上次批量操作前的清单"}:null;
}
function receipt(){
  if(!lastImport||lastImport.after!==book)return "";
  return `<section class="fd-receipt">
    <div><strong>${h(lastImport.message)}</strong><small>本机持有合计 ${money(summary(book.rows).total)} 元 · 下次保存前可撤销，刷新后仍可用</small></div>
    <div class="fd-actions">${book.positions?.length?button("positions","查看变化"):""}${button("undo",lastImport.label||"撤销导入")}</div>
  </section>`;
}

function showConflict(){
  conflicted=true;
  for(const note of document.querySelectorAll(".fund-page>.fd-error")){
    note.classList.remove("fi-saved");
    note.innerHTML=conflictMessage();
  }
}
function conflictMessage(){
  return `${h(warning||"另一页面已更新清单，当前显示的是旧内容。")}${button("reread","重新读取")}`;
}
function verifyExport(source){
  if(source!==book)throw Error("本页清单已更新，请重新打开工具后导出。");
  try{store.assertCurrent();}
  catch(error){
    if(error.conflict)showConflict();
    throw error;
  }
}
function save(next,options) {
  try {book=store.write(next,options);}
  catch(error){
    if(error.conflict)showConflict();
    throw error;
  }
  lastImport=null;
  document.querySelector(".fd-receipt")?.remove();
  revision++;
  conflicted=false;
  warning="";
}

// A deliberately small, public comparison set. The distributor's current
// availability, promotions, purchase and redemption fees are not inferred.
const catalog = [
  ["large","沪深300ETF联接","110020","007339",.15,.05,null],
  ["dividend","中证红利ETF联接","009051","009052",.15,.05,.10],
  ["short","中债1–3年政金债指数","007364","007365",.15,.05,.10],
  ["sp","标普500指数（QDII-LOF）","161125","012860",.80,.20,.35]
].flatMap(([group,title,a,c,management,custody,service])=>[a,c].map((code,i)=>({
  code,group,name:"易方达"+title+(i?"C":"A")+(group==="sp"?"（人民币）":""),management,custody,service:i?service:0
})));
const researchFunds = [
  ["gem","创业板ETF联接A","110026"],["medical","中证医疗ETF联接A","017937"],
  ["hktech","恒生科技ETF联接（QDII）A","013308"],["broad","中证A500ETF联接A","022459"],
  ["nas","纳斯达克100ETF联接（QDII-LOF）A（人民币）","161130"]
].map(([group,title,code])=>({group,name:"易方达"+title,code}));
const publicFunds = withTerms(catalog.concat(researchFunds,Object.values(paths).filter(f=>!catalog.some(c=>c.code===f.code))));
const fundView={key:"",expanded:false},impactView={key:"",expanded:false};
const byCode=code=>publicFunds.find(x=>x.code===code);
function actions() {
  return `<div class="fd-actions">${button("import","导入清单","btn-primary")}${button("add","手动录入")}${book.rows.length||book.events?.length||book.journal?.length||book.targets||book.guide?button("export","备份"):""}</div>`;
}
function journeyLink(){
  const n=book.journal?.length||0;
  const count=summary(book.rows).overlap.length;
  const tasks=[["compass","看方向","投资建议"],["pair","比基金",count?count+" 组同指数":"费用与回撤"],
    ["weights","算投入","分配与限额"],["journal","做复盘",n?n+" 条观察":"观察与收益"]];
  return `<nav class="fj-entry" aria-label="长期投资工作台">${tasks.map(([key,title,hint],i)=>
    button("journey"+(i?":"+i:""),icon(key)+`<span>${title}<small>${hint}</small></span>`,"fj-task")).join("")}</nav>`;
}
function compoundLink(logged){
  return `<button type="button" class="fx-research" data-fund="compound"><span><small>持仓穿透</small><b>${logged?"每 100 元投向哪里":"每 100 元买到了什么"}</b></span><span>查看底层企业与重叠风险</span>${icon("arrow")}</button>`;
}
const growthButton=()=>button("growth",icon("curve")+"复利试算","ctrl-btn fx-tool");
const details=r=>[r.focus?"★ 重点":"",r.code||"缺六位代码",r.partial?"名称不完整":"",r.regular?"截图标有定投":""].filter(Boolean).join(" · ");
let condensed=false;
function holdings(s) {
  const merged=new Map(s.overlap.map(x=>[x.key,x]));
  const compact=condensed&&merged.size>0;
  const toggle=merged.size?button("condense",compact?"逐只查看":"精简查看"):"";
  if(compact) {
    const items=s.held.filter(r=>!merged.has(r.group)).map(r=>({amount:r.amount,row:r}));
    items.push(...s.overlap);
    return `<section class="fd-card"><div class="fd-section-title"><h2>跟踪清单 <small>${items.length} 项</small></h2>${toggle}</div>
      ${items.sort((a,b)=>b.amount-a.amount).map(({row:r,key,items:parts,amount})=>{
        const focus=parts?.find(x=>x.focus);
        return `<div class="fd-row"><span><strong>${r?h(r.name):groups[key][0]}</strong>
          <small>${r?groups[r.group][0]:parts.length+" 条合计"+(focus?" · 重点 "+h(focus.name):"")}</small></span>
          <span>${money(amount)}<small>${percent(amount,s.total)}</small></span>
          ${r?button("edit:"+book.rows.indexOf(r),"编辑"):button("compare:"+key,"比较")}</div>`;
      }).join("")}</section>`;
  }
  return s.held.length ? `<section class="fd-card"><div class="fd-section-title"><h2>持仓明细 <small>${s.held.length} 条</small></h2>${toggle}</div>
    <div class="fx-filters">
      <input type="search" placeholder="搜索持仓、代码或指数" aria-label="搜索持仓" data-find>
      <select aria-label="筛选持仓方向" data-bucket>${opts({"":"全部方向",...Object.fromEntries(Object.keys(s.byBucket).map(k=>[k,buckets[k]]))},"")}</select>
      <select aria-label="持仓排序" data-order>${opts({base:"原始顺序",amount:"金额从高到低",gain:"收益从高到低",loss:"收益从低到高"},"base")}</select>
    </div>
    <small>有公开资料的持仓 ${s.held.filter(publicTerms).length} / ${s.held.length} · 点每只下方的「查资料」查看费率、规模和回撤。持仓金额来自本机记录。</small>
    <small role="status" data-found>${s.held.length} 条 · 合计 ${money(s.total)} 元</small>
    <div class="fd-row fd-title"><span>名称 / 方向</span><span>金额 / 占比 / 持有收益</span><span>操作</span></div>
    <div data-found-rows>${s.held.map((r,i)=>`<div class="fd-row" data-held="${i}"><div>${byCode(r.code)?.group===r.group&&!r.partial?button("journey:0:"+r.code,h(r.name),"rd-study"):`<strong>${h(r.name)}</strong>`}<small class="fx-tag fx-${groups[r.group][1]}">${groups[r.group][0]} · ${details(r)}</small>${renderMacroCue(r.group,latest,{showLink:false})}${reviewMatch(r,review)?.action?`<small class="fd-advice">${h(reviewMatch(r,review).action)}</small>`:""}</div>
    <div><strong>${money(r.amount)}</strong><small>${percent(r.amount,s.total)}</small><small class="${r.gain>0?"val-up":r.gain<0?"val-down":""}">${signed(r.gain)}</small></div>${button("edit:"+book.rows.indexOf(r),"编辑")}${termDetails(r)}</div>`).join("")}
  </div></section>` : "";
}

function filterHoldings(host) {
  const panel=$(host,"[data-holdings]");
  const rows=summary(book.rows).held;
  const matches=fundFilter($(panel,"[data-find]").value);
  const bucket=$(panel,"[data-bucket]").value,order=$(panel,"[data-order]").value;
  const field=order==="amount"?"amount":"gain";
  const list=$(panel,"[data-found-rows]");
  let count=0,total=0;
  const nodes=[...list.children];
  nodes.sort((a,b)=>{
    const i=Number(a.dataset.held),j=Number(b.dataset.held);
    if(order==="base")return i-j;
    const v=rows[i][field],w=rows[j][field];
    if(v==null||w==null)return (v==null)-(w==null)||i-j;
    return (order==="loss"?v-w:w-v)||i-j;
  });
  for(const node of nodes){
    const r=rows[node.dataset.held];
    node.hidden=Boolean((bucket&&groups[r.group][1]!==bucket)||!matches(r));
    if(!node.hidden){count++;total+=r.amount;}
  }
  list.replaceChildren(...nodes);
  $(panel,"[data-found]").textContent=count?`${count} 条 · 合计 ${money(total)} 元`:"没有匹配的持仓，试试其他名称或方向。";
}

function readingDesk(host,trigger,section){
  const archive=JSON.parse(reading.textContent);
  const panel=document.createElement("dialog");
  panel.className="fj-desk fd-reader";
  panel.setAttribute("aria-label","个人投资手册");
  panel.innerHTML=`<div class="fj-header"><h2>投资手册</h2><button data-done>收起</button></div>
    <div class="fj-tabs"><button data-chapter="memo">我的投资方向</button><button data-chapter="study">四组指数回顾</button></div>
    <small>个人研究存档 · 保留写作时的数据，修改持仓不会改写原文。</small>
    <iframe title="个人研究原文" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"></iframe>`;
  const frame=panel.querySelector("iframe");
  const show=key=>{
    for(const el of panel.querySelectorAll("[data-chapter]")){
      el.setAttribute("aria-pressed",String(el.dataset.chapter===key));
    }
    frame.srcdoc=archive[key];
  };
  panel.onclick=e=>{
    if(e.target.closest("[data-done]"))panel.close();
    const tab=e.target.closest("[data-chapter]");
    if(tab&&tab.getAttribute("aria-pressed")!=="true")show(tab.dataset.chapter);
  };
  panel.onclose=()=>panel.remove();
  placeTool(panel,host,trigger);
  show(section==="study"?"study":"memo");
}
function nextSteps(s){
  const funded=s.held.length>0;
  const missing=s.held.filter(r=>!r.code||r.partial);
  const targets=book.directionPlan;
  const intro=funded?(targets?"已保存 "+targets.length+" 个方向的目标。先扣近期用款和已付款，再按缺口分配。":"先选各方向的目标比例，再按缺口分配。可从当前比例开始调整。"):
    "先试算三档示例。录入持有金额后，可按自己的目标分配。";
  return `<section class="fd-card rd-next">
    <div class="rd-rule"><h2>下一笔怎么投</h2></div>
    <p>${intro}</p>
    <form data-next-money>
      <label>本次资金（元）<input type="number" inputmode="numeric" name="gross" min="1" max="100000000" step="1" required placeholder="请输入整元金额"></label>
      <button type="submit" class="btn-primary">${funded?"按我的方向补差":"查看配置示例"} ${icon("arrow")}</button>
    </form>
    ${missing.length?`<div class="fd-pair"><small>${missing.length} 笔待确认份额</small>${button("edit:"+book.rows.indexOf(missing[0]),"核对代码")}</div>`:""}
    <div class="rd-actions">${button("check","定投前检查")}${link("plan","全部计划工具 →")}</div>
  </section>`;
}

function reviewPage(){
  const s=summary(book.rows);
  const n=book.journal?.length||0;
  const rCount=book.restraints?.length||0;
  return `<div class="rd-review">${progressPanel(book,s.total,publicFunds)}
      <section class="fd-card rd-notes"><div class="rd-rule"><h2>守正与复盘</h2></div>
        <p>${n?"已记 "+n+" 条观察，回看当时的理由和之后的表现。":"写下当时看好或担心的理由，再用后续净值检验。"}</p>
        ${button("journey:3","观察记录","btn-primary")}
        ${button("constitution","个人投资宪法")}
        ${button("restraints","守正克制本"+(rCount?"（"+rCount+"）":""))}
        ${button("compound:report","复利月报")}
        ${button("positions","调仓对账")}
        ${button("payout","分红再投试算")}
        ${growthButton()}
        <a href="#/tab/calc?section=sec-v9-vault">加密保险箱 →</a>
      </section>
    </div>`;
}

function reviewPrompt(){
  const {points,end,pending}=progress(book.events);
  const note=!end?"从第一笔市值开始，分清本金和收益。":pending?pending+" 笔资金进出等待日终市值。":
    points.length===1?"再记一次日终市值，查看实际收益。":"期间净收益 "+signed(end.profit)+" 元 · 截至 "+end.date;
  return `<section class="fd-card rd-review-link"><div class="rd-rule"><h2>投资复盘</h2></div>
    <p>${note}</p><div class="rd-actions">${button("record",end?"记一笔":"记录期初")}${link("review","查看复盘 →")}</div></section>`;
}

function suggestions(row){
  if(row.code||!row.name)return "";
  const items=publicFunds.filter(f=>f.group===row.group&&f.name.startsWith(row.name.slice(0,2)));
  if(!items.length)return "";
  return `<label class="fd-span">对照支付宝详情页后选择份额<select data-confirm-share><option value="">保留原记录，暂不匹配</option>${items.map(f=>`<option value="${f.code}">${f.code} · ${h(f.name)}</option>`).join("")}</select></label>`;
}

function backupBanner(){
  const hasData=book.rows.length||book.events?.length||book.journal?.length||book.targets||book.guide||book.directionPlan?.length;
  if(!hasData)return "";
  const st=store.backupStatus();
  let tone="is-ok", text="", cta="";
  if(!st.lastBackupAt){
    tone="is-warn";
    text="本机账本尚未备份 · 清理浏览器缓存会丢失本地记录";
    cta=button("export","立即备份","btn-primary");
  }else if(st.dirty){
    tone="is-warn";
    text=`上次备份 ${h(st.lastBackupDay||"")} · 账本有新改动待备份`;
    cta=button("export","更新备份");
  }else if(st.daysSince!=null&&st.daysSince>=14){
    tone="is-warn";
    text=`距上次备份已 ${st.daysSince} 天（${h(st.lastBackupDay||"")}）· 建议定期更新`;
    cta=button("export","更新备份");
  }else{
    text=`已于 ${h(st.lastBackupDay||"")} 备份 · 与本机最新账本一致`;
  }
  return `<div class="fd-backup-bar ${tone}" data-backup-bar><span>${text}</span><div class="fd-actions">${cta}${button("vault","加密档案 (.gfrvault)")}<a class="ctrl-btn" href="#/tab/calc?section=sec-v9-vault">完整保险箱 →</a></div></div>`;
}
function dashboard() {
  const s=summary(book.rows), snap=book.snapshot;
  const bucketsSorted=Object.entries(s.byBucket).sort((a,b)=>b[1]-a[1]);
  const seedSnapshot=snap&&reading&&JSON.parse(localSeed).snapshot;
  const historical=seedSnapshot&&["total","gain","lifetime","yesterday"].every(key=>seedSnapshot[key]===snap[key]);
  const manual=reading?button("handbook","投资手册","ctrl-btn fd-manual"):"";
  const storage=localSeed?"个人离线版 · 文件内含清单，请勿分享":"清单仅存当前浏览器";
  const directions=[
    ["cn","境内权益","宽基、红利与行业"],
    ["bond","债券基金","期限与信用风险"],
    ["us","美股 QDII","美股指数与汇率"],
    ["gold","黄金联接","黄金与组合风险"],
    ["hk","港股基金","恒生指数与科技"],
    ["compass","全球影响","模拟持仓变化"]
  ];
  const logged=!!s.held.length;
  const candidates=book.rows.filter(r=>!r.amount);
  const audit=auditConstitution(book,{latest});
  const fee=logged?portfolioFeeDrag(book.rows,publicFunds):null;
  const rCount=book.restraints?.length||0;
  const ethosBar=`<div class="cs-ethos-bar ${audit.hasWarnings?"is-warn":"is-ok"}" data-ethos-bar>
    <span><b>${h(audit.motto)}</b> · 守正宪法 ${audit.passedCount}/${audit.totalActive}${audit.hasWarnings?"（有提醒）":" 绿灯"}${fee?` · 加权年费 ${fee.weightedFeePct.toFixed(2)}%`:""}${rCount?` · 克制 ${rCount} 次`:""}</span>
    <div class="fd-actions">${button("constitution","投资宪法")}${button("restraints","克制本")}${logged?button("nav-estimate","公开净值参考"):""}</div>
  </div><div data-nav-est></div>`;
  const hero=!logged?`<section class="fd-card fd-total fx-hero">
        <span class="fx-kicker">${h(audit.motto)}</span>
        <h2>我的长期组合</h2>
        <p>${storage} · 不会自动下单</p>
        <div class="fd-heading">${actions()}${manual}</div>
      </section>`:
    `<div class="fd-grid fx-portfolio"><section class="fd-card fd-total"><div class="pc-heading"><span class="fx-kicker">${snap?(historical?"调仓前快照 · ":"原持仓快照 · "):""}持有合计（元）</span>${button("positions","调仓对账 ›","pc-open")}</div><h2>${money(s.total)}</h2>
      <div class="fd-facts"><div><small>持有收益</small>${signed(s.gain)}</div><div><small>${snap?"昨日收益 · 截图":"昨日收益"}</small>${signed(snap?.yesterday??s.yesterday)}</div><div><small>${snap?"累计收益":"持有条数"}</small>${snap?signed(snap.lifetime):s.held.length}</div></div>
      <small>${snap?.pendingKnown===false?"截图未单列在途款，合计沿用截图金额。":snap?"截图记录 · 买入待确认 "+money(snap.pending)+" 元，未另计入合计。":"按本机录入金额汇总，未接入实时净值。"}</small>
      ${snap&&snap.yesterday!==s.yesterday?`<small>逐笔昨日收益合计 ${signed(s.yesterday)} 元，与顶部差 ${money(Math.abs(snap.yesterday-s.yesterday))} 元，请查看各笔入账日期。</small>`:""}
      <div class="fd-heading">${actions()}${manual}</div></section>
      <section class="fd-card fx-dist"><div class="fd-section-title"><h2>资产分布</h2>${link("impact","全球影响 →")}</div>
      <div class="fx-guide-grid">${ring(bucketsSorted.map(([key,n])=>({key,pct:n/s.total*100})),"资产方向",bucketsSorted.length+" 类")}
      <div class="fx-lines">${bucketsSorted.map(([k,n])=>button("holdings:"+k,`<span><i></i>${buckets[k]}</span><span>${money(n)}</span><b>${percent(n,s.total)}</b><span class="fx-meter" aria-hidden="true" style="width:${percent(n,s.total)}"></span>`,"fx-bucket fx-"+k)).join("")}</div></div>
      <small>选一个方向查看明细 · ${storage}</small>
      </section></div>`;
  const lineup=candidates.length?`<div class="rd-rule rd-pending">
    <span>${candidates.length} 只尚未计入市值</span>
    ${candidates.filter(canFill).length>1?button("fill","批量填金额"):""}</div>
    <div class="rd-candidates">
    ${candidates.map(r=>button("edit:"+book.rows.indexOf(r),`<span>${h(r.name)}<small>${h(r.code||groups[r.group][0])}${renderMacroBadge(r.group,latest)}</small></span><b>补金额 ›</b>`,"rd-candidate")).join("")}</div>`:"";
  const finder=`<section class="fd-card rd-library"><div class="rd-rule"><h2>${logged?"查找基金":"我的基金"}</h2>${link("list","持仓研究 →")}</div>${homeFinder()}
    ${lineup}
    ${logged||lineup?"":`<div class="fx-directions">${directions.map(([k,t,d])=>{
      const extra=k==="us"?qdiiHighPremiumBadge(latest):"";
      const label=`<i>${icon(k)}</i><span>${t}<small>${d}${extra}</small></span>${icon("arrow")}`;
      return k==="compass"?link("impact",label,"fx-dir fx-global"):button("category:"+k,label,"fx-dir fx-"+k);
    }).join("")}</div>`}
  </section>`;
  return `${hero}${ethosBar}${backupBanner()}
    <div class="rd-layout">
      <div class="rd-stack">
        ${logged?`<div data-holdings>${holdings(s)}</div>${simplify(book,s)}`:finder}
        ${logged?finder:""}
      </div>
      <div class="rd-stack">${nextSteps(s)}${reviewPrompt()}</div>
    </div>
    ${journeyLink()}
    <div class="rd-secondary">${compoundLink(logged)}<div class="rd-actions">${button("research","查持仓与估值")}${button("payout","分红再投")}${growthButton()}</div></div>
    <details class="rd-examples"><summary>三档配置试算 · 偏防守 / 均衡 / 偏增长</summary>${guideView(book,logged?review:null)}</details>
    ${reviewNotes(book,review)}`;
}
const prompts={
  cn:"选宽基看费用与跟踪，选红利看派息和现金流。",
  hk:"请核对港股假期、汇率变化、申购限制和净值披露时间。",
  us:"核对币种、申购上限、到账时间和汇率风险。",
  bond:"看久期、信用等级和持有期要求。债基也可能亏损。",
  gold:"看跟踪标的、汇率敞口和费率。黄金不产生利息。",
  cash:"核对取用时限和赎回规则。",other:"先确认完整基金名称和投资范围。"
};
let salesLinks = new Map();
function products() {
  const rows=book.rows.map((r,i)=>({...r,idx:i})).concat(publicFunds.filter(r=>!book.rows.some(q=>q.code===r.code)));
  const matches=fundFilter(query);
  const results=rows.filter(r=>(!category||groups[r.group][1]===category) &&
    (!filter || (filter==="mine"?r.idx!=null:shareClass(r)===filter)) &&
    (!availableOnly || (r.code&&!r.partial&&["open","capped"].includes(availability(r))&&(r.status==="open"||r.limit>0))) &&
    matches(r));
  return `<div class="fs-head">
    ${results.length>1?pager("基金",results.length,fundView.expanded):`<strong role="status">${results.length} 条匹配</strong>`}
    ${button("add","＋ 录入","fs-clear")}</div>
    <div class="fs-strip" data-strip tabindex="0" role="region" aria-label="基金结果，左右键逐只切换">${results.map((r,index)=>{
      const known=byCode(r.code),sample=known?.group===r.group&&Number.isFinite(known.management)?known:null,mine=r.idx!=null;
      return `<article class="fd-card fd-product fx-${groups[r.group][1]}" data-item="${r.code||"local-"+r.idx}" aria-label="${index+1} / ${results.length}">
        <div class="fd-pair"><span class="fx-style">${groups[r.group][0]}</span><span>${mine?r.amount?"已持有":"我的候选":"公开样本"}</span></div>
        <h3>${h(r.name)}</h3><div class="fs-id"><small>${details(r)}</small>${availability(r)==="unknown"?"":`<strong>${statusText(r)}</strong>`}</div>
        ${termDetails(r)}
        ${sample?`<div class="fd-fees"><span>管理 <b>${sample.management.toFixed(2)}%</b></span><span>托管 <b>${sample.custody.toFixed(2)}%</b></span><span>${sample.firstYear?"首年销售服务":"销售服务"} <b>${sample.service==null?"来源未列明":sample.service.toFixed(2)+"%"}</b></span></div>`:""}
        <div class="fx-tip"><small>${prompts[groups[r.group][1]]}</small>${known?`<a href="https://fundf10.eastmoney.com/jjfl_${r.code}.html" target="_blank" rel="noopener noreferrer">年费率来源 ↗</a>`:""}</div>
        ${renderMacroCue(r.group,latest,{showLink:true})}
        <small data-sales="${r.code}">${salesLinks.get(r.code)||""}</small>
        <div class="fx-product-actions">${button(mine?"edit:"+r.idx:"sample:"+r.code,mine?"核对 / 编辑":"加入清单")}
          ${known&&!r.partial&&known.group===r.group?button("journey:0:"+r.code,"投资建议","btn-primary")+button("check:"+r.code,"定投前检查")+button("compound:"+r.code,"看持仓")+button("compare:"+r.group+":"+r.code,"同类对比"):""}
          ${r.code?button("copy:"+r.code,icon("copy")+"复制代码","fx-copy"):""}</div>
      </article>`;
    }).join("")}</div>
    ${results.length?"":`<div class="fd-card">暂无匹配。可从支付宝基金详情页核实代码、份额和申购状态后录入。</div>`}`;
}
function library() {
  return `<section class="fd-card fx-library">
    <div class="fd-filters">
      <input type="search" aria-label="搜索基金" placeholder="搜代码、基金名或指数" value="${h(query)}">
      <select aria-label="投资方向" data-filter="category">${opts({"":"全部方向",...buckets},category)}</select>
      <select aria-label="范围与份额" data-filter="filter">${opts({"":"全部份额",mine:"我的清单",A:"A 类",C:"C 类"},filter)}</select>
      <label><input type="checkbox" data-filter="only" ${availableOnly?"checked":""}> 今日已核可购</label>
      ${button("reset","清空筛选","fs-clear")}</div>
    <nav class="fs-nav" aria-label="基金工具">
      ${button("compare","同指数")}${button("study","企业估值")}${button("compound:risk","持仓重叠")}${button("compound:plan","资金分配")}<a class="ctrl-btn" href="#/tab/overview?section=daily-stock">好公司品格库 →</a>${link("impact","全球影响","ctrl-btn")}
    </nav>
    ${sourceSummary(publicFunds)}
    </section><div data-results>${products()}</div><div data-tool-slot></div>
    ${comparePanel(book,publicFunds)}
    <details class="fs-explain"><summary>样本来源与 A、C 份额费用</summary>
    <p>${publicFunds.length} 个公开样本。请在支付宝核对当天能否申购、最低金额和费率。比较同一基金时，把折后申购费、持有期间的销售服务费和赎回费一起看。展开「查资料」可查看费率核对日和净值来源。联接基金还要核对目标 ETF 的费用计提规则。</p></details>
    <div data-discovery><section class="fd-card" role="status">正在核对财报、估值和基金披露…</section></div>`;
}

function refreshResults(host){
  const result=$(host,"[data-results]");
  result.innerHTML=products();
  bindShelf(result,fundView);
}

// The global finder uses the public directory only. Local searches stay in the current tab.
export function directoryMatches(term){
  return publicFunds.filter(fundFilter(term)).slice(0,6).map(f=>({
    id:f.code,name:f.name,region:"场外基金 · "+groups[f.group][0],_fund:true
  }));
}
export function revealFund(code){
  if(!byCode(code))return;
  searchPublic(code);
  const host=document.getElementById("fund-list");
  if(host?.closest(".active")&&!host.classList.contains("off-topic")){
    closeTool();
    paint(host);
    host.querySelector(".fx-library").scrollIntoView({block:"start",behavior:"instant"});
  }else location.hash="#/tab/funds?section=fund-list";
}
function searchPublic(code){
  query=code;category=filter="";availableOnly=false;
  fundView.key=code;revision++;
}

function homeFinder(){
  return `<form class="fs-find" role="search">
    <input type="search" aria-label="查找场外基金" placeholder="搜基金名、代码、纳指或红利" autocomplete="off" maxlength="60">
    <button type="reset" aria-label="清空搜索" hidden>×</button>
    <button type="submit">找基金</button>
    <div hidden data-suggestions></div>
  </form>`;
}

function bindFinder(host){
  const form=$(host,".fs-find"),input=$(form,"input"),tips=$(form,"[data-suggestions]");
  const rows=book.rows.map((r,idx)=>({...r,idx})).concat(publicFunds.filter(f=>!book.rows.some(r=>r.code===f.code)));
  const clear=$(form,"[type=reset]");
  form.onreset=e=>{
    e.preventDefault();
    input.value="";
    input.oninput();
    input.focus({preventScroll:true});
  };
  input.oninput=()=>{
    clear.hidden=!input.value;
    const value=input.value.trim();
    tips.hidden=!value;
    if(!value){tips.replaceChildren();return;}
    const hits=rows.filter(fundFilter(value));
    tips.innerHTML=hits.slice(0,4).map(r=>`<button type="button" data-fund="${r.idx!=null&&(!r.code||r.partial||!byCode(r.code))?"edit:"+r.idx:"check:"+r.code}">
      <span>${h(r.name)}</span><small>${r.code||"缺代码"} →</small></button>`).join("")||
      '<small role="status">暂无匹配。试试指数简称或六位代码。</small>';
    if(hits.length>4)tips.insertAdjacentHTML("beforeend",`<button type="submit">查看全部 ${hits.length} 只 →</button>`);
  };
  form.onsubmit=e=>{
    e.preventDefault();
    searchPublic(input.value.trim());
    location.hash="#/tab/funds?section=fund-list";
  };
}

function planOutput(rows,budget) {
  const total=sum(rows,"weight");
  if(!budget||total!==10000)return `<p>已分配 ${money(total)}% · ${total>10000?"超出 "+money(total-10000)+"%":total<10000?"还差 "+money(10000-total)+"%":"请填本月预算"}。预算大于零且合计 100% 后计算。</p>`;
  const {lines,heldBack}=splitBudget(rows,budget);
  const overlap=summary(lines.map(l=>({...l.row,amount:l.target}))).overlap;
  return `<div class="fd-section-title"><h2>本次预算分解</h2><b>暂留 ${money(heldBack)} 元</b></div>
    ${overlap.length?`<p class="fd-warn">方向重复 · ${overlap.map(x=>groups[x.key][0]+" "+percent(x.amount,budget)).join("、")}</p>`:""}
    <div class="fd-row fd-title"><span>基金</span><span>目标金额</span><span>核实范围内</span></div>
    ${lines.map(l=>`<div class="fd-row"><span>${h(l.row.name)}${availability(l.row)==="unknown"?"":`<small>${statusText(l.row)}</small>`}</span><span>${money(l.target)}</span><b>${money(l.available)}</b></div>`).join("")}
    <p>按今天一次申购估算。未录入、暂停及超限部分留在预算中。实际最低金额、额度和费率以提交页面为准。</p>`;
}
function plan() {
  const s=summary(book.rows);
  return `<section class="fd-card rd-primary-plan">
      <div><h2>${s.held.length?"按我的方向补差":"先确认你的持仓"}</h2>
        <p>${s.held.length?"把各个指数分开看，按目标缺口试算。扣除近期用款、已付和超限金额后再生成清单。":"录入金额后可以按自己的目标分配。下方试算只做演示，不代表你的实际仓位。"}</p></div>
      ${s.held.length?button("deposit","输入预算 →","btn-primary"):link("book","去录入","btn-primary")}
    </section>${guideView(book,review,true)}${allocationPanel(book,s)}<section class="fd-card" data-monthly><div class="fd-section-title"><h2>每月新增资金</h2>${link("list","管理候选 →")}</div>
    <p>只选这次要投入的几只，再填比例。比例只用于新增资金，不会改动持仓或发起交易。</p>
    ${!book.rows.length?link("list","挑选基金后再分配 →","btn-primary"):`<form data-plan>
      <label>本月预算（元）<input type="number" step=".01" min="0" max="1000000000" name="budget" value="${book.budget/100||""}" placeholder="填写金额"></label>
      <select data-pick aria-label="从清单选择基金"><option value="">＋ 从清单选择基金</option>
      ${book.rows.map((r,i)=>`<option value="${i}" ${r.weight?"disabled":""}>${h(r.name)} · ${r.amount?money(r.amount)+" 元":"候选"}</option>`).join("")}</select>
      ${book.rows.map((r,i)=>`<div class="fd-weight" ${r.weight?"":"hidden"}><span>${h(r.name)}<small>持有 ${money(r.amount)} 元${availability(r)==="unknown"?"":" · "+statusText(r)}</small></span><input aria-label="第 ${i+1} 条分配比例" type="number" name="weight" min="0" max="100" step=".01" placeholder="0" value="${r.weight/100||""}">%<button type="button" class="ctrl-btn" data-omit="${i}" aria-label="移出本次预算">×</button></div>`).join("")}
      <div data-breakdown aria-live="polite">${planOutput(book.rows,book.budget)}</div>
      <button class="btn-primary">保存预算</button><span role="status"></span></form>`}</section>
    <section class="fd-card"><h2>复利试算</h2>${growthForm(book,s.total)}</section>`;
}

const scenarios = {
  cn:["国内需求与企业盈利",["510300"],"若需求改善并传导到利润，宽基可能受益。若只有政策预期、盈利没有跟上，估值可能回落。红利基金另看现金流能否支持分红。","macro?section=sec-v19-policy-compass","核对政策线索"],
  hk:["港股盈利与资金成本",["HSI"],"留意海外利率、人民币折算、互联互通交易日和科技公司的现金流。恒生指数仅作市场背景。","global","查看全球行情"],
  us:["美股盈利、利率与汇率",["SPY","QQQ","USDCNY"],"盈利增长若抵过利率压力，成长股可能受益。若利率维持高位而盈利降温，估值可能承压。人民币升值也可能抵消未对冲份额的美元收益。","macro?section=sec-macro-rates","查看实际利率"],
  bond:["国内利率与债券期限",["2Y","10Y"],"收益率下行时，存量固定利率债通常受益。若收益率上行，久期越长通常越敏感。国债曲线无法代表信用债违约和利差风险。","bonds","查看期限曲线"],
  gold:["实际利率与黄金",["GLD","USDCNY"],"实际利率回落可能降低持有黄金的机会成本。利率回升或避险需求减弱时，金价可能承压。国内黄金产品还受汇率和境内外价差影响。","macro?section=sec-macro-rates","查看利率变化"],
  cash:["短期资金价格",["2Y"],"若短端利率下降，现金管理产品再投资的收益可能逐步回落。先核对取用时限，再比较收益。","bonds","查看利率"],
  other:["先核对基金投向",[],"暂未识别具体方向。请先查阅基金合同，完善清单中的投资方向。","method","查看数据来源"]
};
const symbols={HSI:"恒生指数",SPY:"标普500 ETF",QQQ:"纳斯达克100 ETF",USDCNY:"美元兑人民币",GLD:"美元黄金 ETF","510300":"沪深300 ETF","2Y":"中国2年期国债","10Y":"中国10年期国债"};
function indicator(id) {
  const r=reference(latest,id);
  if(!r)return `<div class="fd-pair"><span>${symbols[id]}</span><small>无有效同期值，不计入本次比较</small></div>`;
  const bond=id==="2Y"||id==="10Y";
  const sign=n=>n>0?"+":"";
  const field={HSI:"idx_hsi_close",SPY:"etf_spy_close",QQQ:"etf_qqq_close",GLD:"etf_gld_close",USDCNY:"usdcny_close","510300":"etf_510300_close","2Y":"cn_2y_yield","10Y":"cn_10y_yield"}[id];
  const observations=(history?.records||[]).filter(x=>x.date<r.date && Number.isFinite(x[field])).slice(-20);
  const previous=observations.length===20?observations[0]:null;
  let trace="";
  let change="";
  if(previous && (bond||previous[field]>0) && Date.parse(r.date)-Date.parse(previous.date)<=50*86400000) {
    const points=[...observations.map(x=>x[field]),r.value];
    const low=Math.min(...points),span=Math.max(...points)-low;
    const path=points.map((v,i)=>`${i?"L":"M"}${i*5},${span?(28-24*(v-low)/span).toFixed(2):16}`).join("");
    trace=`<svg viewBox="0 0 100 32" preserveAspectRatio="none" class="fx-spark" role="img" aria-label="${symbols[id]}近 21 个有效观测值，从 ${h(previous.date)} 至 ${h(r.date)}"><path d="${path}V32H0Z" fill="currentColor" opacity=".08"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.65" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const delta=bond?(r.value-previous[field])*100:(r.value/previous[field]-1)*100;
    change=`较 ${h(previous.date)}　${sign(delta)}${delta.toFixed(2)}${bond?" 基点":"%"}`;
  }
  return `<div class="fd-pair fd-market"><span>${symbols[id]}<small>${r.date}${bond?"":" · "+h(r.source)}</small></span>
    ${trace}<span><strong>${r.value.toFixed(bond?3:id==="USDCNY"?4:2)}${bond?"%":""}</strong>　<b class="${r.move>0?"val-up":r.move<0?"val-down":""}">${sign(r.move)}${r.move.toFixed(2)}${bond?" 基点":"%"}</b><small>${change}</small></span></div>`;
}
function impact() {
  const s=summary(book.rows);
  const keys=s.total?Object.keys(s.byBucket).sort((a,b)=>s.byBucket[b]-s.byBucket[a]):["cn","bond","us","gold"];
  return `<section class="fd-card"><h2>${s.total?"按持有金额看影响":"从市场变化看基金"}</h2>
    <p>数字为参考行情与单日变化，曲线展示最近 21 个有效观测值。数据来自站内采集，未逐项复核，不能代替基金净值或持仓收益。</p>
    <a href="#/tab/method?section=trust-center">检查数据缺口 →</a></section>${stressPanel(s)}
    ${keys.length>1?pager("方向",keys.length,impactView.expanded):""}
    <div class="fs-strip" data-strip tabindex="0" role="region" aria-label="各方向影响，左右键逐项切换">${keys.map(k=>{
      const [title,ids,scenario,route,more]=scenarios[k];
      const local=s.held.filter(r=>groups[r.group][1]===k);
      return `<section class="fd-card fx-impact fx-${k}" data-item="${k}">
        <div class="fd-pair"><strong><i class="fd-${k}"></i>${buckets[k]}</strong><b>${local.length?percent(s.byBucket[k],s.total):""}</b></div>
        <h2>${title}</h2>${local.length?`<details><summary>相关持仓 · ${local.length} 条</summary>${local.map(x=>`<p>${h(x.name)}　${money(x.amount)} 元</p>`).join("")}</details>`:""}
        ${ids.map(indicator).join("")}
        ${ids.some(id=>id.endsWith("Y")&&reference(latest,id))?`<small class="fd-source">来源 · ${h(latest.meta?.sources?.bonds?.name||"国债曲线快照")}</small>`:""}<p>${scenario}</p>
        ${local.length?`<label class="fd-shock">假设这类基金整体变动 <input aria-label="${buckets[k]}净值假设变动百分比" data-shock="${k}" type="number" min="-100" max="100" step=".1" placeholder="0"> %</label>
        <output class="fd-result">按已记录的 ${money(s.byBucket[k])} 元试算，其他资产不变。</output>`:""}
        <a href="#/tab/${route}">${more} →</a></section>`;
    }).join("")}</div>`;
}

const entry=(name,label,n,negative=false)=>`<label>${label}<input name="${name}" type="number" step=".01" min="${negative?-1e9:0}" max="1000000000" value="${n==null?"":n/100}"></label>`;
const canFill=r=>!r.amount&&r.code&&!r.partial&&byCode(r.code)?.group===r.group;
function fillAmounts(host,trigger){
  const before=book;
  const panel=document.createElement("dialog");
  panel.className="fd-dialog";
  panel.setAttribute("aria-label","批量填金额");
  panel.innerHTML=`<form class="fd-form rd-fill">
    <div class="fd-section-title"><h2>批量填金额</h2>${button("cancel","取消")}</div>
    <p>只列出已匹配代码、还没有金额的基金。按支付宝持有金额填写，留空的继续保留在清单里。</p>
    ${before.rows.map((r,i)=>canFill(r)?`<label><span>${h(r.name)}<small>${h(groups[r.group][0])} · ${h(r.code)}</small></span>
      <input data-row="${i}" type="number" min="0.01" max="1000000000" step=".01" inputmode="decimal" placeholder="金额（元）"></label>`:"").join("")}
    <label>本次填写合计（选填）<input name="target" type="number" inputmode="decimal" step=".01" min=".01" max="10000000000" placeholder="核对合计"></label>
    <output aria-live="polite"></output><button class="btn-primary" type="submit">保存到本机</button></form>`;
  const form=$(panel,"form"),note=$(panel,"output"),submit=$(panel,"[type=submit]");
  const fields=[...form.querySelectorAll("[data-row]")];
  form.onkeydown=e=>{
    if(e.key!=="Enter"||!e.target.matches("[data-row]"))return;
    const idx=fields.indexOf(e.target);
    const next=fields.slice(idx+1).find(el=>!el.value)||fields[idx+1];
    if(next){e.preventDefault();next.focus();}
  };
  function check(){
    const values=new Map();
    for(const el of fields)if(el.value)values.set(Number(el.dataset.row),inputFen(el));
    const total=[...values.values()].reduce((a,b)=>a+b,0);
    const target=inputFen(form.elements.target,null);
    const message=!form.checkValidity()?"请输入正数，最多两位小数。":
      !values.size?"至少填写一只基金的金额。":target!=null&&target!==total?
      "本次合计 "+money(total)+" 元，与填写的合计相差 "+money(Math.abs(total-target))+" 元。":"";
    submit.disabled=!!message;
    note.textContent=message||`已填 ${values.size} / ${fields.length} 只，合计 ${money(total)} 元。保存后持有合计 ${money(summary(before.rows).total+total)} 元。`;
    return message?null:values;
  }
  form.oninput=check;
  $(panel,"[data-fund=cancel]").onclick=()=>panel.close();
  form.onsubmit=e=>{
    e.preventDefault();
    const values=check();
    if(!values)return;
    try{
      if(before!==book||conflicted)throw Error("清单有变化，请重新打开核对。");
      const rows=before.rows.map((r,i)=>values.has(i)?{...r,amount:values.get(i)}:r);
      save({...before,rows,snapshot:null},{checkpoint:true,track:true});
      lastImport={before,after:book,label:"撤销填写",message:"已填写 "+values.size+" 只基金的金额"};
      closeTool();
      paint(host);
      $(host,".fd-receipt")?.scrollIntoView({block:"nearest"});
    }catch(error){note.textContent=error.message;}
  };
  check();
  placeTool(panel,host,trigger);
}

function editor(host,idx,seed,trigger) {
  const row=book.rows[idx] || seed || {};
  const opened=book;
  const dialog=document.createElement("dialog");
  dialog.className="fd-dialog";
  dialog.setAttribute("aria-label","基金记录");
  dialog.innerHTML=`<form class="fd-form">
    <div class="fd-section-title"><h2>${idx>=0?"核对记录":"录入基金"}</h2>${button("cancel","取消")}</div>
    <label class="fd-span">基金名称（含份额）<input required name="name" maxlength="80" value="${h(row.name)}"></label>
    ${suggestions(row)}
    <label>基金代码（选填）<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" value="${h(row.code)}"></label>
    <label>投资方向<select name="group">${opts(groups,row.group||"other")}</select></label>
    ${entry("amount","持有金额（元）",row.amount)}${entry("gain","持有收益（元）",row.gain,true)}
    ${entry("yesterday","昨日收益（元）",row.yesterday,true)}
    <label>支付宝今日申购状态<select name="status">${opts(states,availability(row))}</select></label>
    <div class="fd-span" data-limit>${entry("limit","今日剩余可申购金额（元）",availability(row)==="capped"?row.limit:null)}</div>
    <small class="fd-span">金额留空即列为候选。可购状态只按你今天在支付宝确认的结果记录，次日需重新录入额度。${row.partial?"原始名称不完整，请核对份额后补充代码。":""}</small>
    ${profileInputs(row,publicFunds.find(p=>p.code===row.code&&p.group===row.group))}
    <p class="fd-span" role="alert"></p><button class="btn-primary">保存到本机</button>${idx>=0?button("delete","删除此条"):""}
  </form>`;
  dialog.onclose=()=>dialog.remove();
  const form=$(dialog,"form");
  useRate(form);
  const share=$(form,"[data-confirm-share]");
  if(share)share.onchange=()=>{
    const selected=byCode(share.value)||row;
    for(const key of ["name","code","group"])form.elements.namedItem(key).value=selected[key]||"";
    form.elements.namedItem("code").dispatchEvent(new Event("input"));
  };
  form.dataset.day=today();
  form.addEventListener("invalid",e=>{
    if(e.target.closest("details"))e.target.closest("details").open=true;
  },true);
  const flag=form.elements.namedItem("status");
  flag.onchange=()=>{
    const off=flag.value!=="capped",limit=form.elements.namedItem("limit");
    $(dialog,"[data-limit]").hidden=off;
    limit.disabled=off;
    limit.required=!off;
    limit.min=".01";
  };
  flag.onchange();
  form.elements.namedItem("code").addEventListener("input",()=>{
    flag.value="unknown";flag.onchange();
    form.elements.namedItem("limit").value="";
    form.querySelectorAll(".fd-profile input").forEach(field=>field.value="");
  });
  const fail=err=>$(dialog,"[role=alert]").textContent=err.message;
  function update(next) {
    try {
      if(opened!==book)throw Error("清单已变化，请重新打开这条记录。");
      save(next,{track:true});
      dialog.close();
      paint(host);
    }catch(error){fail(error);}
  }
  $(dialog,'[data-fund=cancel]').onclick=()=>dialog.close();
  if(idx>=0)$(dialog,'[data-fund=delete]').onclick=()=>{
    if(confirm("从本机清单删除此条记录？"))update({...book,snapshot:null,rows:book.rows.filter((_,i)=>i!==idx)});
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const f=Object.fromEntries(new FormData(form));
    const code=f.code.trim(), known=byCode(code);
    if(flag.value!=="unknown"&&!code){fail(Error("请先核对六位代码和对应份额，再标记今日申购状态。"));return;}
    const original=code===row.code&&f.name.trim()===row.name&&!row.partial;
    if(known && ((!original&&f.name.trim()!==known.name) || f.group!==known.group)) {
      fail(Error("该代码对应 "+known.name+"。请核对名称、份额及方向，或暂时留空代码。"));
      return;
    }
    if (flag.value!=="unknown" && form.dataset.day!==today()) {fail(Error("日期已变化，请重新核对今日申购状态。"));flag.value="unknown";form.elements.limit.value="";flag.onchange();form.dataset.day=today();return;}
    const same=(!row.code||row.code===code)&&row.group===f.group;
    if(idx>=0&&!same&&(row.code||row.group!==f.group)&&
       !confirm("代码或方向已更改。将清除这条记录的旧费率、申购状态、重点标记和配置选择。继续吗？"))return;
    const next={...(same?{method:row.method,minimum:row.minimum}:{}),guidePick:same&&row.guidePick,focus:same&&row.focus,route:same&&row.route,profile:profileData(f),
      name:f.name,code,group:f.group,amount:cents(f.amount)??0,gain:cents(f.gain),
      yesterday:cents(f.yesterday),weight:row.weight||0,regular:!!row.regular,partial:row.partial&&!code,
      status:f.status,limit:f.status==="capped"?cents(f.limit):null,checked:f.status==="unknown"?"":today()};
    if(idx>=0&&!same)Object.assign(next,{profile:{},status:"unknown",checked:"",limit:null,weight:0});
    const rows=book.rows.slice();
    rows[idx>=0?idx:rows.length]=next;
    const changed=next.amount!==(row.amount||0)||next.gain!==(row.gain??null)||next.yesterday!==(row.yesterday??null);
    const sharpDrop=idx>=0&&row.amount>=10000&&next.amount<row.amount*0.7&&(row.amount-next.amount)>=10000;
    if(sharpDrop&&!form.dataset.cooled){
      const trig=evaluateDisciplineTrigger({actionKind:"reduce",group:row.group,name:row.name,book});
      import("./disciplineView.js").then(({openCoolingGate})=>{
        openCoolingGate(dialog,form.querySelector(".btn-primary"),trig,{
          onRestrain:note=>{
            const restraints=[...(book.restraints||[]),{date:today(),kind:"panic",group:row.group,code:row.code||"",name:row.name,amount:row.amount-next.amount,note}];
            update({...book,restraints});
          },
          onProceed:()=>{
            form.dataset.cooled="1";
            update({...book,rows,snapshot:changed?null:book.snapshot});
          }
        });
      });
      return;
    }
    update({...book,rows,snapshot:changed?null:book.snapshot});
  };
  placeTool(dialog,host,trigger);
}
function bindPlan(host) {
  const form=$(host,"[data-plan]");
  if(form) {
    const draft=()=>{
      const data=new FormData(form), weights=data.getAll("weight");
      return {...book,budget:cents(data.get("budget"))??0,rows:book.rows.map((r,i)=>({...r,weight:cents(weights[i])??0}))};
    };
    const pick=$(form,"[data-pick]");
    const weights=form.querySelectorAll(".fd-weight");
    pick.onchange=()=>{
      if(!pick.value)return;
      const slot=weights[Number(pick.value)];
      pick.selectedOptions[0].disabled=true;
      pick.value="";
      slot.hidden=false;
      $(slot,"input").focus();
    };
    for(const btn of form.querySelectorAll("[data-omit]"))btn.onclick=()=>{
      const i=Number(btn.dataset.omit);
      $(weights[i],"input").value="";
      weights[i].hidden=true;
      pick.options[i+1].disabled=false;
      form.oninput();
    };
    form.oninput=()=>{
      const next=draft();
      $(form,"[role=status]").textContent="尚未保存";
      $(form,"[data-breakdown]").innerHTML=form.checkValidity()?planOutput(next.rows,next.budget):"请检查金额和比例。";
    };
    form.onsubmit=e=>{
      e.preventDefault();
      form.oninput();
      const next=draft(), note=$(form,"[role=status]");
      if(!splitBudget(next.rows,next.budget)) {note.textContent="请填写预算并将比例合计调到 100%。";return;}
      try {save(next);host.dataset.state=String(revision);note.textContent="已保存到本机";$(host,"[name=add]").value=book.budget/100;$(host,"[data-scenario]").refreshCurve();}
      catch(error){note.textContent=error.message;}
    };
  }
  bindGrowth(host);
}
function paint(host) {
  if(!host.dataset.state)bindRings(host);
  host.dataset.day=today();
  host.dataset.state=String(revision);
  host.dataset.batch=latest?.batch_id||"";
  if(host.id==="fund-list")salesLinks=new Map();
  const examplesOpen=host.querySelector(".rd-examples")?.open;
  const savedBudget=host.querySelector("[data-next-money] input")?.value;
  const render={"fund-book":dashboard,"fund-list":library,"fund-plan":plan,"fund-impact":impact,"fund-review":reviewPage}[host.id];
  const drafts=new Map([...host.querySelectorAll("[data-shock]")].map(el=>[el.dataset.shock,el.value]));
  const tool=$(host,"[data-tool-slot] dialog[open]");
  const home=host.id==="fund-book";
  const savedSearch=$(host,".fs-find input")?.value;
  host.innerHTML=`<div role="status" class="fd-error">${conflicted||warning?conflictMessage():""}</div>`+
    (home&&!conflicted&&!warning?receipt():"")+(host.id==="fund-list"?"":"<div data-tool-slot></div>")+render();
  if(tool)$(host,"[data-tool-slot]").append(tool);
  if(home){
    bindFinder(host);
    const budget=$(host,"[data-next-money]");
    if(examplesOpen)$(host,".rd-examples").open=true;
    if(savedBudget)budget.elements.gross.value=savedBudget;
    budget.onsubmit=e=>{
      e.preventDefault();
      const amount=budget.elements.gross.valueAsNumber;
      const trigger=$(budget,"button");
      if(summary(book.rows).held.length)action("deposit",trigger,{gross:amount*100});
      else action("check",trigger,{...guideDefaults(book),budget:amount});
    };
    const input=$(host,".fs-find input");
    if(savedSearch){input.value=savedSearch;input.oninput();}
  }
  const saveHere=next=>{save(next);host.dataset.state=String(revision);};
  bindGuide(host,()=>book,saveHere,review);
  bindResearch(host,()=>book,saveHere,()=>paint(host),publicFunds,latest);
  if(host.id==="fund-plan"){
    bindPlan(host);
    const parts=[["资产配置",".fg-card"],["比例补差","[data-targets]"],["每月新增","[data-monthly]"],["复利试算","[data-curve]"]];
    const nav=document.createElement("nav");
    nav.className="fs-nav fs-parts";
    nav.setAttribute("aria-label","组合工具");
    for(const [name,selector] of parts){
      const node=$(host,selector)?.closest(".fd-card");
      if(!node)continue;
      const b=document.createElement("button");
      b.type="button";b.className="ctrl-btn";b.textContent=name;
      b.onclick=()=>{
        const fold=node.querySelector(":scope>details");
        if(fold)fold.open=true;
        node.scrollIntoView({block:"start",behavior:"instant"});
      };
      nav.append(b);
    }
    $(host,".rd-primary-plan").after(nav);
  }
  if(host.id==="fund-book"){
    const panel=$(host,"[data-holdings]");
    if(panel)panel.oninput=()=>filterHoldings(host);
  }
  if(host.id==="fund-impact") {
    bindShelf(host,impactView);
    const {byBucket,total}=summary(book.rows);
    for(const input of host.querySelectorAll("[data-shock]")) {
      input.oninput=()=>{
        const result=$(input.closest("section"),"output");
        const base=byBucket[input.dataset.shock];
        const rate=input.valueAsNumber;
        const diff=Math.round(base*rate/100);
        result.textContent=!input.validity.valid?"请输入 −100 至 100 之间的数字，最多一位小数。":
          !Number.isFinite(rate)?`按已记录的 ${money(base)} 元试算，其他资产不变。`:
          `假设其他资产不变，组合变化 ${signed(diff)} 元（${percent(diff,total)}），总额 ${money(total+diff)} 元。`;
      };
      if(drafts.has(input.dataset.shock)){
        input.value=drafts.get(input.dataset.shock);
        input.oninput();
      }
    }
  }
  if(host.id==="fund-list") {
    bindShelf($(host,"[data-results]"),fundView);
    const root=$(host,"[data-discovery]");
    host.dataset.batch=latest?.batch_id||"";
    const openDesk=()=>import("./discoveryView.js").then(({mount})=>{
      if (root.isConnected) return mount(root,book,publicFunds,latest,links=>{
        if(!root.isConnected)return;
        salesLinks=links;
        host.querySelectorAll("[data-sales]").forEach(el=>{el.innerHTML=links.get(el.dataset.sales)||"";});
      });
    }).catch(()=>{
      root.innerHTML='<button class="ctrl-btn" type="button">研究暂不可用，点此重试</button>';
      root.firstElementChild.onclick=openDesk;
    });
    if(latest)openDesk();
    else root.textContent="等待公开数据，基金清单仍可使用。";
    $(host,".fd-filters").oninput=e=>{
      const el=e.target;
      fundView.key="";
      if(el.type==="search")query=el.value;
      if(el.dataset.filter==="filter")filter=el.value;
      if(el.dataset.filter==="category")category=el.value;
      if(el.dataset.filter==="only")availableOnly=el.checked;
      refreshResults(host);
    };
  }
  host.onclick=e=>action(e.target.closest("[data-fund]")?.dataset.fund,e.target.closest("button"));
  function action(cmd,trigger,trial){
    if(!cmd)return;
    const [act,k,shareCode]=cmd.split(":");
    const intent=++toolIntent, route=location.hash;
    const current=()=>intent===toolIntent&&route===location.hash&&host.isConnected&&
      !host.classList.contains("off-topic")&&host.closest(".active");
    if(act==="fill")return fillAmounts(host,trigger);
    if(act==="undo"){
      if(!lastImport||lastImport.after!==book||conflicted||!confirm("恢复本次批量操作前的清单、配置和复利记录？"))return;
      try{
        save(lastImport.before);
        closeTool();
        paint(host);
        const note=$(host,".fd-error");
        note.classList.add("fi-saved");
        note.textContent="已撤销本次更改，恢复到原清单。";
        note.scrollIntoView({block:"nearest"});
      }catch(error){if(!conflicted)$(host,".fd-error").textContent=error.message;}
      return;
    }
    if(act==="record"){
      const dest=document.getElementById("fund-review");
      delete dest.dataset.recordOpened;
      if(host===dest){
        const section=host.querySelector(".fd-tracking details");
        section.open=true;
        section.scrollIntoView({block:"center"});
        return;
      }
      location.hash="#/tab/funds?section=fund-review&tool=record";
      return;
    }
    if(act==="reread"){
      if(!confirm("读取本机最新清单会放弃当前页未保存的输入。继续吗？"))return;
      lastImport=null;
      closeTool();
      loadBook();
      conflicted=false;
      revision++;
      paint(host);
      return;
    }
    if(act==="add"||act==="edit"||act==="sample")editor(host,act==="edit"?Number(k):-1,byCode(k),trigger);
    if(act==="check"||act==="research"){
      trigger.disabled=true;
      import("./fundCheckView.js").then(({openCheck})=>{
        if(!current())return;
        let original=book;
        openCheck({host,trigger,book,guide:trial||guideDefaults(book),catalog:publicFunds,getLatest:()=>latest,initial:k||trigger?.dataset.preferred,research:act==="research",
          commit:next=>{
            if(original!==book)throw Error("清单已更新，请重新打开。");
            save(next);original=book;paint(host);return book;
          },
          jump:(mode,fund,idx)=>{
            if(mode==="edit")editor(host,idx,null,trigger);
            else action(mode==="inside"?"compound:"+fund.code:"compare:"+fund.group+":"+fund.code,trigger);
          }});
      }).catch(()=>{
        if(!current())return;
        host.querySelector("dialog.ic-desk")?.close();
        trigger.textContent="定投检查暂不可用，重试";
      }).finally(()=>{trigger.disabled=false;});
    }
    if(act==="copy"){
      const btn=trigger;
      const message=ok=>{
        btn.innerHTML=ok?icon("check")+"已复制":"请长按 "+h(k);
        setTimeout(()=>{btn.innerHTML=icon("copy")+"复制代码";},2000);
      };
      if(!navigator.clipboard?.writeText)message(false);
      else navigator.clipboard.writeText(k).then(()=>message(true),()=>message(false));
    }
    if(act==="handbook"&&reading){
      try{readingDesk(host,trigger,k);}
      catch{$(host,".fd-error").textContent="投资手册读取失败，请重新打开完整的个人版文件。";}
      return;
    }
    if(act==="constitution"||act==="restraints"){
      trigger.disabled=true;
      import("./disciplineView.js").then(({openConstitution,openRestraints})=>{
        if(!current())return;
        if(act==="constitution"){
          let original=book;
          openConstitution(host,trigger,book,latest,next=>{
            if(original!==book||conflicted)throw Error("清单已变化，请重新打开。");
            save(next);
            original=book;
            paint(host);
          });
        }else{
          openRestraints(host,trigger,book,latest);
        }
      }).catch(()=>{
        if(current())$(host,".fd-error").textContent="守正工具暂时无法打开，请重试。";
      }).finally(()=>{trigger.disabled=false;});
      return;
    }
    if(act==="nav-estimate"){
      const slot=$(host,"[data-nav-est]");
      if(!slot)return;
      if(slot.dataset.open==="1"){slot.innerHTML="";delete slot.dataset.open;return;}
      slot.dataset.open="1";
      slot.innerHTML='<div class="cs-nav-est">正在读取公开净值估算参考变动…</div>';
      loadDiscoveryDaily().then(daily=>{
        if(!slot.isConnected)return;
        const est=localNavEstimate(book.rows,daily);
        if(!est){
          slot.innerHTML='<div class="cs-nav-est">暂未匹配到核对日之后的公开净值变动（须具备完整六位代码与核对日期）。请以支付宝实盘为准。</div>';
          return;
        }
        const pct=((est.totalEstimated/est.totalBase)-1)*100;
        slot.innerHTML=`<div class="cs-nav-est"><b>参考净值估算（非实盘）</b>：已覆盖 ${est.coveredCount}/${est.totalHeld} 只持仓（截至 ${h(est.latestNavDay)} 公开净值），核对基数 ¥${money(est.totalBase)} → 推算约 ¥${money(est.totalEstimated)}（${signed(est.estimatedDelta)} 元 / ${pct>=0?"+":""}${pct.toFixed(2)}%）。<small>仅作平日本机参考，绝不覆盖实盘记录；月末或调仓后请点「调仓对账」。</small></div>`;
      }).catch(()=>{
        if(slot.isConnected)slot.innerHTML='<div class="cs-nav-est">公开净值分片暂时不可用，不影响本机实盘记录。</div>';
      });
      return;
    }
    if(act==="deposit"){
      trigger.disabled=true;
      import("./depositView.js").then(({openDeposit})=>{
        if(!current())return;
        let original=book;
        openDeposit(host,trigger,book,trial,directionPlan=>{
          if(original!==book||conflicted)throw Error("清单已变化，请重新打开。");
          save({...book,directionPlan});
          original=book;
          host.dataset.state=String(revision);
        },()=>verifyExport(original),latest,restraint=>{
          if(original!==book||conflicted)return;
          const nextRestraints=[...(book.restraints||[]),restraint];
          save({...book,restraints:nextRestraints});
          original=book;
          host.dataset.state=String(revision);
        });
      }).catch(()=>{
        if(current())$(host,".fd-error").textContent="本次投入清单暂时无法打开，请重试。";
      }).finally(()=>{trigger.disabled=false;});
      return;
    }
    if(act==="payout"){
      trigger.disabled=true;
      import("./investmentView.js").then(({openPayout})=>{
        if(current())openPayout(host,trigger);
      }).catch(()=>{
        if(current())$(host,".fd-error").textContent="分红试算暂时无法打开，请重试。";
      }).finally(()=>{trigger.disabled=false;});
      return;
    }
    if(act==="journey"){
      trigger.disabled=true;
      import("./journeyView.js").then(({openJourney})=>{
        if(!current())return;
        let original=book;
        return openJourney({host,trigger,book,initial:Number(k)||0,focusCode:shareCode,guide:guideDefaults(book),catalog:publicFunds,
          latest:()=>latest,commit:next=>{
            if(original!==book)throw Error("清单已更新，请重新打开。");
            save(next);original=book;paint(host);return book;
          },go:(cmd,trial)=>{
            closeTool();
            action(cmd,host.querySelector("[data-fund=journey]")||trigger,trial);
          }});
      }).catch(()=>{
        if(!current())return;
        host.querySelector(".fj-desk")?.close();
        $(host,".fd-error").textContent="研究数据暂时无法打开，请重试。";
      }).finally(()=>{trigger.disabled=false;});
    }
    if(act==="compound"){
      trigger.disabled=true;
      import("./compoundView.js").then(({openCompound})=>{
        if(!current())return;
        return openCompound(book,publicFunds,latest,(action,code)=>{
          if(action==="verify"){
            editor(host,book.rows.findIndex(r=>r.code===code),byCode(code),trigger);
          }else{
            if(host.id==="fund-review")action("record",trigger);
            else location.hash="#/tab/funds?section=fund-review&tool=record";
          }
        },k,host,trigger,verifyExport);
      }).catch(()=>{
        if(!current())return;
        host.querySelector("dialog.cr-desk")?.close();
        trigger.textContent="研究暂不可用，点此重试";
      }).finally(()=>{trigger.disabled=false;});
    }
    if(act==="growth")openGrowth(book,summary(book.rows).total,host,trigger);
    if(act==="holdings"){
      const panel=$(host,"[data-holdings]");
      condensed=false;
      panel.innerHTML=holdings(summary(book.rows));
      $(panel,"[data-bucket]").value=k;
      filterHoldings(host);
      panel.scrollIntoView({block:"start"});
      $(panel,"[data-bucket]").focus({preventScroll:true});
    }
    if(act==="condense"){
      condensed=!condensed;
      const block=$(host,"[data-holdings]");
      block.innerHTML=holdings(summary(book.rows));
      $(block,"[data-fund=condense]").focus({preventScroll:true});
    }
    if(act==="focus"){
      const selected=book.rows[Number(k)];
      const rows=book.rows.map(r=>r.group===selected.group?{...r,focus:r===selected&&!r.focus}:r);
      try {
        const i=summary(book.rows).overlap.findIndex(x=>x.key===selected.group);
        save({...book,rows});
        paint(host);
        const group=host.querySelectorAll(".fd-simplify details")[i];
        if(group)group.open=true;
      }catch(err){$(host,".fd-error").textContent=err.message;}
    }
    if(act==="study"){
      const root=$(host,"[data-discovery]");
      $(root,"[data-section-dr=companies]")?.click();
      root.scrollIntoView({block:"start"});
    }
    if(act==="today"){
      query=category="";filter="mine";fundView.key="";
      availableOnly=book.rows.some(r=>r.code&&!r.partial&&["open","capped"].includes(availability(r))&&(r.status==="open"||r.limit>0));
      revision++;
      location.hash="#/tab/funds?section=fund-list";
    }
    if(act==="compare") {
      closeTool();
      const current=$(host,"[data-current-card]")?.dataset.item;
      const chosen=!k&&byCode(current);
      if(chosen){setComparison(chosen.group,current);}else setComparison(k,shareCode);
      if(host.id==="fund-list"){
        const form=$(host,"[data-compare]");
        form.closest("details").open=true;
        if(k||chosen)form.elements.benchmark.value=k||chosen.group;
        form.oninput();
        form.closest("section").scrollIntoView({block:"start"});
        return;
      }
      query=filter=category="";availableOnly=false;fundView.key="";
      revision++;
      location.hash="#/tab/funds?section=fund-list";
    }
    if(act==="reset"||act==="category") {
      query=filter="";category=k||"";availableOnly=false;fundView.key="";
      if(act==="category") {revision++;location.hash="#/tab/funds?section=fund-list";}else{
        const form=$(host,".fd-filters");
        form.querySelector("input[type=search]").value="";
        form.querySelectorAll("select").forEach(el=>el.value="");
        form.querySelector("[data-filter=only]").checked=false;
        refreshResults(host);
      }
    }
    if(act==="clear-positions"){
      if(!book.positions?.length||conflicted||warning)return;
      const note=lastImport?"清除后也无法再撤销上一次导入。":"";
      if(!confirm("清除本机的 "+book.positions.length+" 份持仓变化记录？"+note+"当前持仓、复利记录和已导出的备份不受影响。"))return;
      const next={...book};
      delete next.positions;
      try{
        save(next);
        closeTool();
        paint(host);
        $(host,".fd-error").textContent="已清除调仓对账历史。";
      }catch(error){
        if(!conflicted)$(host,".fd-error").textContent=error.message;
      }
      return;
    }
    if(act==="positions"){
      trigger.disabled=true;
      import("./fundImportView.js").then(({openPositions})=>{
        if(current())openPositions(host,trigger,book);
      }).catch(()=>{
        if(current())$(host,".fd-error").textContent="调仓对账暂时无法打开，请重试。";
      }).finally(()=>{trigger.disabled=false;});
      return;
    }
    if(act==="import"){
      trigger.disabled=true;
      import("./fundImportView.js").then(({openImport})=>{
        if(!current())return;
        const original=book;
        const source=trigger.closest(".pc-panel")?host.querySelector(".pc-open")||trigger:trigger;
        openImport(host,source,book,publicFunds,(next,restore,message)=>{
          if(original!==book)throw Error("清单已变化，请重新导入。");
          save(next,{importing:restore,checkpoint:true,track:!restore});
          const before=store.previous();
          if(before)lastImport={before,after:book,message};
          closeTool();
          paint(host);
          const note=$(host,".fd-receipt")||$(host,".fd-error");
          if(!before)note.textContent=message+" 原始损坏记录已独立保留。";
          note.scrollIntoView({block:"center",behavior:"instant"});
        });
      }).catch(()=>{
        if(current())$(host,".fd-error").textContent="暂时无法打开导入工具，请重试。";
      }).finally(()=>{trigger.disabled=false;});
    }
    if(act==="vault"){
      trigger.disabled=true;
      import("./vaultDialog.js").then(({openVaultDialog})=>{
        if(!current())return;
        openVaultDialog(host,trigger,store,res=>{
          if(res?.restored){
            loadBook();
            conflicted=false;
            revision++;
            paint(host);
          }else if(res?.backedUpOnly){
            const bar=host.querySelector("[data-backup-bar]");
            if(bar){
              const tmp=document.createElement("div");
              tmp.innerHTML=backupBanner();
              if(tmp.firstElementChild)bar.replaceWith(tmp.firstElementChild);
            }
          }
        });
      }).catch(()=>{
        if(current())$(host,".fd-error").textContent="加密档案窗口暂时无法打开，请重试。";
      }).finally(()=>{trigger.disabled=false;});
      return;
    }
    if(act==="export") {
      let json;
      try{json=store.exportJSON();}
      catch(error){
        if(!error.conflict)warning=error.message;
        showConflict();
        $(host,".fd-error").scrollIntoView({block:"nearest"});
        return;
      }
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([json],{type:"application/json"}));
      a.download="我的基金-"+today()+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      store.markBackedUp();
      const bar=host.querySelector("[data-backup-bar]");
      if(bar){
        const tmp=document.createElement("div");
        tmp.innerHTML=backupBanner();
        if(tmp.firstElementChild)bar.replaceWith(tmp.firstElementChild);
      }
    }
  }
}
export function showFunds(host,snapshot,series) {
  latest=snapshot;
  history=series;
  if(!book) {
    const rollover=()=>{
      const page=document.querySelector("#panel-funds.active > .fund-page:not(.off-topic)");
      if(!page || !book || page.dataset.day===today())return;
      if(page.id==="fund-plan") {
        $(page,"[data-plan]")?.oninput();
        $(page,"[data-guide]")?.oninput();
        const draft=$(page,"[data-targets]");
        if(draft) {
          for(const option of draft.querySelectorAll("option[value]:not([value=''])")) {
            const r=book.rows[Number(option.value)];
            option.textContent=(r.focus?"★ ":"")+r.name+(availability(r)==="unknown"?"":" · "+statusText(r));
          }
          draft.oninput();
        }
        for(const [i,label] of page.querySelectorAll(".fd-weight small").entries())
          label.textContent="持有 "+money(book.rows[i].amount)+" 元"+(availability(book.rows[i])==="unknown"?"":" · "+statusText(book.rows[i]));
        page.dataset.day=today();
      }else paint(page);
    };
    watchFundDay(rollover);
    loadBook();
    window.addEventListener("storage",e=>{
      if((e.key===store.key&&store.changed(e.newValue))||e.key===null)showConflict();
    });
  }
  if(host.id!=="fund-impact" && host.dataset.batch===(latest?.batch_id||"") && host.dataset.day===today() && host.dataset.state===String(revision)) {
    $(host,"[data-guide]")?.syncGuide?.();
  }else paint(host);
  const home=document.getElementById("fund-book");
  if(host!==home)delete home.dataset.openedTool;
  if(host.id==="fund-review"){
    const key=new URLSearchParams(location.hash.split("?")[1]).get("tool");
    if(key!=="record")delete host.dataset.recordOpened;
    if(key==="record"&&!host.dataset.recordOpened){
      host.dataset.recordOpened="1";
      const panel=$(host,".fd-tracking details");
      panel.open=true;
      const form=$(panel,"form");
      if(!form.elements.date.value&&!book.events?.some(e=>e.kind==="value"&&e.date===today()))form.elements.date.value=today();
      if(!form.elements.eventAmount.value&&form.elements.kind.value==="value")$(form,"[data-fund=use-total]")?.click();
      requestAnimationFrame(()=>{if(!host.classList.contains("off-topic")){
        panel.scrollIntoView({block:"center",behavior:"instant"});
        form.elements.date.focus({preventScroll:true});
      }});
    }
    return;
  }
  // Accept only named tools, never amounts, identifiers or write commands.
  if(host===home){
    const params=new URLSearchParams(location.hash.split("?")[1]);
    const tools=new Map([["import","import"],["compare","journey:1"],["study","journey"],
      ["budget","journey:2"],["deposit","deposit"],["review","journey:3"],["check","check"],["record","record"],["holdings","compound"]]);
    const action=tools.get(params.get("tool"));
    if(action===host.dataset.openedTool)return;
    delete host.dataset.openedTool;
    if(!action)return;
    const route=location.hash;
    const open=()=>requestAnimationFrame(()=>{
      const button=action==="deposit"?host.querySelector("[data-next-money] input"):host.querySelector(`[data-fund="${action}"]`);
      if(!button||location.hash!==route||!host.closest(".active")||host.dataset.openedTool)return;
      host.dataset.openedTool=action;
      if(action==="deposit"){button.focus();return;}
      button.click();
    });
    if(document.querySelector(".terminal-shell")?.inert)
      document.getElementById("btn-accept-disclaimer")?.addEventListener("click",open,{once:true});
    else open();
  }
}
