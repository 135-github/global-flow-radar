import {escHtml as h} from "../format.js";
import {availability,buckets,emptyBook,groups,readBook,reference,simulate,splitBudget,states,sum,summary,today} from "../fundBook.js";

import {$,money,percent,signed,link,button,opts,statusText,cents,comparePanel,profileInputs,profileData,
  progressPanel,allocationPanel,stressPanel,bindResearch,setComparison,simplify} from "./fundResearchView.js";

import {guideView,bindGuide,reviewNotes,reviewMatch} from "./fundGuideView.js";

const localSeed = globalThis.location?.protocol==="file:" && document.getElementById("local-fund-book")?.textContent;
const localReview = localSeed && document.getElementById("local-fund-review")?.textContent;
const review=localReview?JSON.parse(localReview):null;
const storageKey = "gfr_fund_book_v1"+(localSeed?"_personal":"");
let revision=0, book, warning="", filter="", category="", availableOnly=false, query="";
let latest, history;
function save(next) {
  const checked=readBook(JSON.stringify(next));
  try { localStorage.setItem(storageKey,JSON.stringify(checked)); }
  catch {throw Error("本机保存失败，原清单未变。请检查浏览器的存储权限。");}
  book=checked;
  revision++;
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
const byCode=code=>catalog.find(x=>x.code===code);
function actions() {
  return `<div class="fd-actions">${button("add","＋ 录入基金","btn-primary")}${button("import","导入清单")}${book.rows.length||book.events?.length||book.targets||book.guide?button("export","备份"):""}
    <input hidden type="file" accept=".json,application/json" aria-label="选择基金清单"></div>`;
}
const details=r=>[r.focus?"★ 重点":"",r.code||"代码待核对",r.partial?"名称不完整":"",r.regular?"截图标有定投":""].filter(Boolean).join(" · ");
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
    <div class="fd-row fd-title"><span>名称 / 方向</span><span>金额 / 持有收益</span><span>操作</span></div>
    ${s.held.map(r=>`<div class="fd-row"><div><strong>${h(r.name)}</strong><small>${groups[r.group][0]} · ${details(r)}</small>${reviewMatch(r,review)?.action?`<small class="fd-advice">${h(reviewMatch(r,review).action)}</small>`:""}</div>
    <div><strong>${money(r.amount)}</strong><small class="${r.gain>0?"val-up":r.gain<0?"val-down":""}">${signed(r.gain)}</small></div>${button("edit:"+book.rows.indexOf(r),"编辑")}</div>`).join("")}
  </section>` : "";
}
function dashboard() {
  const s=summary(book.rows), snap=book.snapshot;
  const bucketsSorted=Object.entries(s.byBucket).sort((a,b)=>b[1]-a[1]);
  return `<div class="fd-heading">${actions()}<span>${localSeed?"个人离线版 · 文件内含清单，请勿分享":"清单仅存当前浏览器 · 与原账本分开"}</span></div>
    ${!s.held.length?`<section class="fd-welcome"><div><small>场外基金　/　长期组合</small>
      <h2>先弄清楚，钱投向了哪里</h2><p>按支付宝持有页录入金额。相同指数的基金会合在一起看，A、C 份额仍分别记账。</p>
      <div class="fd-actions">${link("list","先挑基金 →","btn-primary")}${link("plan","试算每月投入","ctrl-btn")}</div></div>
      <div class="fd-steps">${[["list","比较同类基金","核对代码、份额和申购状态"],["plan","安排每月预算","查看比例、限额和未分配金额"],["impact","理解市场变化","利率、汇率会影响哪些基金"]].map(([k,t,d],i)=>link(k,`<b>0${i+1}</b><span>${t}<small>${d}</small></span>→`)).join("")}</div></section>
      <div class="fd-section-title"><h2>从投资方向开始</h2>${link("list","查看场外基金 →")}</div>
      <div class="fd-grid">${[["cn","境内宽基与红利","先辨别指数，再看费率与重叠。"],["bond","债券基金","区分期限和信用风险。"],["us","海外指数 QDII","核对申购限额和汇率影响。"],["gold","黄金联接","看组合占比与价格波动。"]].map(([k,t,d])=>button("category:"+k,`<strong>${t}　→</strong><small>${d}</small>`,"fd-card")).join("")}</div>`:
    `<div class="fd-grid"><section class="fd-card fd-total"><span>持有合计（元）</span><h2>${money(s.total)}</h2>
      <div class="fd-facts"><div><small>持有收益</small>${signed(s.gain)}</div><div><small>${snap?"昨日收益 · 顶部":"昨日收益"}</small>${signed(snap?.yesterday??s.yesterday)}</div><div><small>${snap?"累计收益":"持有条数"}</small>${snap?signed(snap.lifetime):s.held.length}</div></div>
      <small>${snap?"截图记录 · 买入待确认 "+money(snap.pending)+" 元，未另计入合计。":"按手填的持有金额汇总，未接入实时净值。"} </small>
      ${snap&&snap.yesterday!==s.yesterday?`<small>逐笔昨日收益合计 ${signed(s.yesterday)} 元，与顶部差 ${money(Math.abs(snap.yesterday-s.yesterday))} 元，待核对。</small>`:""}
      <div class="fd-actions">${link("plan","配组合 →","btn-primary")}${link("impact","查看全球影响","ctrl-btn")}</div></section>
      <section class="fd-card"><h2>资产分布 <small>按主要投向</small></h2>
      <div class="fd-stack">${bucketsSorted.map(([k,n])=>`<i class="fd-${k}" style="width:${n/s.total*100}%"></i>`).join("")}</div>
      ${bucketsSorted.map(([k,n])=>`<div class="fd-pair"><span><i class="fd-${k}"></i>${buckets[k]}</span><span>${money(n)} 元　<b>${percent(n,s.total)}</b></span></div>`).join("")}
      </section></div>
      ${guideView(book,review)}${reviewNotes(book,review)}${progressPanel(book,s.total)}${simplify(book,s)}<div data-holdings>${holdings(s)}</div>`}
      ${!s.held.length?guideView(book,null)+progressPanel(book,0):""}
      <p class="fd-note">${book.rows.length-s.held.length} 条候选未计入持有金额。${link("list","管理候选")}　<a href="#/tab/calc">打开原有资产账本 →</a></p>`;
}

const prompts={
  cn:"看跟踪指数、跟踪误差和费率。红利并不保证每年分红。",
  us:"核对币种、申购上限、到账时间和汇率风险。",
  bond:"看久期、信用等级和持有期要求。债基也可能亏损。",
  gold:"看跟踪标的、汇率敞口和费率。黄金不产生利息。",
  cash:"核对取用时限和赎回规则。",other:"先确认完整基金名称和投资范围。"
};
function products() {
  const rows=book.rows.map((r,i)=>({...r,idx:i})).concat(catalog.filter(r=>!book.rows.some(q=>q.code===r.code)));
  const results=rows.filter(r=>(!category||groups[r.group][1]===category) &&
    (!filter || (filter==="mine"?r.idx!=null:r.name.endsWith(filter)||r.name.includes(filter+"（人民币）"))) &&
    (!availableOnly || ["open","capped"].includes(availability(r))) &&
    (r.name+r.code+groups[r.group][0]).normalize("NFKC").toLowerCase().includes(query.normalize("NFKC").trim().toLowerCase()));
  return `<div class="fd-section-title"><h2>${results.length} 条匹配</h2>${button("reset","清除筛选")}</div>
    <div class="fd-grid">${results.map(r=>{
      const sample=catalog.find(x=>x.code===r.code && x.name===r.name && x.group===r.group), mine=r.idx!=null;
      return `<article class="fd-card fd-product"><div class="fd-pair"><span>${groups[r.group][0]}</span><span>${mine?r.amount?"已持有":"我的候选":"公开样本"}</span></div>
        <h3>${h(r.name)}</h3><small>${details(r)}</small><p>${prompts[groups[r.group][1]]}</p>
        ${sample?`<div class="fd-fees">管理 ${sample.management.toFixed(2)}%　托管 ${sample.custody.toFixed(2)}%　销售服务 ${sample.service==null?"待核对":sample.service.toFixed(2)+"%"}</div>
          <small>年费率 · <a href="https://www.efunds.com.cn/fund/${r.code}_org.shtml" target="_blank" rel="noopener noreferrer">基金公司资料 ↗</a></small>`:""}
        <div class="fd-pair"><strong>${statusText(r)}</strong>${button(mine?"edit:"+r.idx:"sample:"+r.code,mine?"核对 / 编辑":"加入清单")}</div>
      </article>`;
    }).join("")}</div>
    ${results.length?"":`<div class="fd-card">暂无匹配。可从支付宝基金详情页核实代码、份额和申购状态后录入。${button("add","录入一只")}</div>`}`;
}
function library() {
  return `<section class="fd-card"><div class="fd-section-title"><h2>场外基金清单</h2>${button("add","＋ 录入","btn-primary")}</div>
    <p>先在支付宝核对能否申购。这里列出你的清单和 4 组易方达公开样本，未接入平台实时在售目录。</p>
    <div class="fd-filters"><input type="search" aria-label="搜索基金" placeholder="基金名、代码或指数" value="${h(query)}">
    <select aria-label="投资方向" data-filter="category">${opts({"":"全部方向",...buckets},category)}</select>
    <select aria-label="范围与份额" data-filter="filter">${opts({"":"全部份额",mine:"我的清单",A:"A 类",C:"C 类"},filter)}</select>
    <label><input type="checkbox" data-filter="only" ${availableOnly?"checked":""}> 仅今日核实可购</label></div>
    <details><summary>A 和 C 怎么比？</summary><p>先比同一基金的不同份额。把渠道折扣后的申购费、预计持有期内的销售服务费和赎回费一起看。列示费率为资料摘录，未包括交易费用，变更以最新公告为准。C 份额并不意味着没有费用。</p></details>
    </section>${comparePanel(book,catalog)}<div data-results>${products()}</div>`;
}

function planOutput(rows,budget) {
  const total=sum(rows,"weight");
  if(!budget||total!==10000)return `<p>已分配 ${money(total)}% · ${total>10000?"超出 "+money(total-10000)+"%":total<10000?"还差 "+money(10000-total)+"%":"请填本月预算"}。预算大于零且合计 100% 后计算。</p>`;
  const {lines,heldBack}=splitBudget(rows,budget);
  const overlap=summary(lines.map(l=>({...l.row,amount:l.target}))).overlap;
  return `<div class="fd-section-title"><h2>本次预算分解</h2><b>暂留 ${money(heldBack)} 元</b></div>
    ${overlap.length?`<p class="fd-warn">方向重复 · ${overlap.map(x=>groups[x.key][0]+" "+percent(x.amount,budget)).join("、")}</p>`:""}
    <div class="fd-row fd-title"><span>基金</span><span>目标金额</span><span>核实范围内</span></div>
    ${lines.map(l=>`<div class="fd-row"><span>${h(l.row.name)}<small>${statusText(l.row)}</small></span><span>${money(l.target)}</span><b>${money(l.available)}</b></div>`).join("")}
    <p>按今天一次申购估算。待核对、暂停及超限部分留在预算中。实际最低金额、额度和费率以提交页面为准。</p>`;
}
function plan() {
  const s=summary(book.rows);
  return `${guideView(book,review,true)}${allocationPanel(book,s)}<section class="fd-card"><div class="fd-section-title"><h2>每月新增资金</h2>${link("list","管理候选 →")}</div>
    <p>只选这次要投入的几只，再填比例。比例只用于新增资金，不会改动持仓或发起交易。</p>
    ${!book.rows.length?link("list","挑选基金后再分配 →","btn-primary"):`<form data-plan>
      <label>本月预算（元）<input type="number" step=".01" min="0" max="1000000000" name="budget" value="${book.budget/100||""}" placeholder="填写金额"></label>
      <select data-pick aria-label="从清单选择基金"><option value="">＋ 从清单选择基金</option>
      ${book.rows.map((r,i)=>`<option value="${i}" ${r.weight?"disabled":""}>${h(r.name)} · ${r.amount?money(r.amount)+" 元":"候选"}</option>`).join("")}</select>
      ${book.rows.map((r,i)=>`<div class="fd-weight" ${r.weight?"":"hidden"}><span>${h(r.name)}<small>持有 ${money(r.amount)} 元 · ${statusText(r)}</small></span><input aria-label="第 ${i+1} 条分配比例" type="number" name="weight" min="0" max="100" step=".01" placeholder="0" value="${r.weight/100||""}">%<button type="button" class="ctrl-btn" data-omit="${i}" aria-label="移出本次预算">×</button></div>`).join("")}
      <div data-breakdown aria-live="polite">${planOutput(book.rows,book.budget)}</div>
      <button class="btn-primary">保存预算</button><span role="status"></span></form>`}</section>
    <section class="fd-card"><h2>复利试算</h2><p>假设每月末投入、收益再投资。可填负收益，看看不顺利时的结果。固定年化只用于试算，实际每年都可能亏损。</p>
      <form class="fd-form" data-scenario>
      ${[["base","起始金额（元）",s.total/100,0,1e9],["add","月投入（元）",book.budget/100,0,1e9],["years","年数",10,1,50],["rate","假设年化净收益（%）",0,-90,30]].map(([id,label,v,min,max])=>`<label>${label}<input required type="number" name="${id}" min="${min}" max="${max}" step="${id==="years"?1:.01}" value="${v}"></label>`).join("")}
      <button class="ctrl-btn">开始试算</button><output></output></form></section>`;
}

const scenarios = {
  cn:["国内需求与企业盈利",["510300"],"若需求改善并传导到利润，宽基可能受益。若只有政策预期、盈利没有跟上，估值可能回落。红利基金另看现金流能否支持分红。","macro?section=sec-v19-policy-compass","核对政策线索"],
  us:["美股盈利、利率与汇率",["SPY","QQQ","USDCNY"],"盈利增长若抵过利率压力，成长股可能受益。若利率维持高位而盈利降温，估值可能承压。人民币升值也可能抵消未对冲份额的美元收益。","macro?section=sec-macro-rates","查看实际利率"],
  bond:["国内利率与债券期限",["2Y","10Y"],"收益率下行时，存量固定利率债通常受益。若收益率上行，久期越长通常越敏感。国债曲线无法代表信用债违约和利差风险。","bonds","查看期限曲线"],
  gold:["实际利率与黄金",["GLD","USDCNY"],"实际利率回落可能降低持有黄金的机会成本。利率回升或避险需求减弱时，金价可能承压。国内黄金产品还受汇率和境内外价差影响。","macro?section=sec-macro-rates","查看利率变化"],
  cash:["短期资金价格",["2Y"],"若短端利率下降，现金管理产品再投资的收益可能逐步回落。先核对取用时限，再比较收益。","bonds","查看利率"],
  other:["先核对基金投向",[],"暂未识别具体方向。请先查阅基金合同，完善清单中的投资方向。","method","查看数据来源"]
};
const symbols={SPY:"标普500 ETF",QQQ:"纳斯达克100 ETF",USDCNY:"美元兑人民币",GLD:"美元黄金 ETF","510300":"沪深300 ETF","2Y":"中国2年期国债","10Y":"中国10年期国债"};
function indicator(id) {
  const r=reference(latest,id);
  if(!r)return `<div class="fd-pair"><span>${symbols[id]}</span><small>缺失、过期或异常 · 待核对</small></div>`;
  const bond=id.endsWith("Y");
  const sign=n=>n>0?"+":"";
  const field={SPY:"etf_spy_close",QQQ:"etf_qqq_close",GLD:"etf_gld_close",USDCNY:"usdcny_close","510300":"etf_510300_close","2Y":"cn_2y_yield","10Y":"cn_10y_yield"}[id];
  const previous=(history?.records||[]).filter(x=>x.date<r.date && Number.isFinite(x[field])).at(-20);
  let change="";
  if(previous && (bond||previous[field]>0) && Date.parse(r.date)-Date.parse(previous.date)<=50*86400000) {
    const delta=bond?(r.value-previous[field])*100:(r.value/previous[field]-1)*100;
    change=`较 ${h(previous.date)}　${sign(delta)}${delta.toFixed(2)}${bond?" 基点":"%"}`;
  }
  return `<div class="fd-pair fd-market"><span>${symbols[id]}<small>${r.date}${bond?"":" · "+h(r.source)}</small></span>
    <span>${r.value.toFixed(bond?3:id==="USDCNY"?4:2)}${bond?"%":""}　${sign(r.move)}${r.move.toFixed(2)}${bond?" 基点":"%"}<small>${change}</small></span></div>`;
}
function impact() {
  const s=summary(book.rows);
  const keys=s.total?Object.keys(s.byBucket).sort((a,b)=>s.byBucket[b]-s.byBucket[a]):["cn","bond","us","gold"];
  return `<section class="fd-card"><h2>${s.total?"按持有金额看影响":"从市场变化看基金"}</h2>
    <p>这里显示参考行情、单日变化和可比历史记录。数据来自站内采集，未逐项独立复核。它们不能代替基金净值，也不能直接推算持仓收益。</p>
    <a href="#/tab/method?section=trust-center">检查数据缺口 →</a></section>${stressPanel(s)}
    <div class="fd-grid">${keys.map(k=>{
      const [title,ids,scenario,route,more]=scenarios[k];
      const local=s.held.filter(r=>groups[r.group][1]===k);
      return `<section class="fd-card">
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
function editor(host,idx,seed) {
  const row=book.rows[idx] || seed || {};
  const dialog=document.createElement("dialog");
  dialog.className="fd-dialog";
  dialog.setAttribute("aria-label","基金记录");
  dialog.innerHTML=`<form class="fd-form">
    <div class="fd-section-title"><h2>${idx>=0?"核对记录":"录入基金"}</h2>${button("cancel","取消")}</div>
    <label class="fd-span">基金名称（含份额）<input required name="name" maxlength="80" value="${h(row.name)}"></label>
    <label>基金代码（选填）<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" value="${h(row.code)}"></label>
    <label>投资方向<select name="group">${opts(groups,row.group||"other")}</select></label>
    ${entry("amount","持有金额（元）",row.amount)}${entry("gain","持有收益（元）",row.gain,true)}
    ${entry("yesterday","昨日收益（元）",row.yesterday,true)}
    <label>今日申购状态<select name="status">${opts(states,availability(row))}</select></label>
    <div class="fd-span" data-limit>${entry("limit","今日剩余可申购金额（元）",availability(row)==="capped"?row.limit:null)}</div>
    <small class="fd-span">金额留空即列为候选。可购状态只按你今天在支付宝确认的结果记录，次日自动恢复待核对。${row.partial?"原始名称不完整，请核对份额后补充代码。":""}</small>
    ${profileInputs(row,catalog.find(p=>p.code===row.code&&p.name===row.name&&p.group===row.group))}
    <p class="fd-span" role="alert"></p><button class="btn-primary">保存到本机</button>${idx>=0?button("delete","删除此条"):""}
  </form>`;
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  const form=$(dialog,"form");
  form.dataset.day=today();
  form.addEventListener("invalid",e=>{
    if(e.target.closest("details"))e.target.closest("details").open=true;
  },true);
  const flag=form.elements.namedItem("status");
  flag.onchange=()=>{$(dialog,"[data-limit]").hidden=flag.value!=="capped";};
  flag.onchange();
  const fail=err=>$(dialog,"[role=alert]").textContent=err.message;
  function update(next) {
    try {
      save(next);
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
    if(known && (f.name.trim()!==known.name || f.group!==known.group)) {
      fail(Error("该代码对应 "+known.name+"。请核对名称、份额及方向，或暂时留空代码。"));
      return;
    }
    if (flag.value!=="unknown" && form.dataset.day!==today()) {fail(Error("日期已变化，请重新核对今日申购状态。"));flag.value="unknown";flag.onchange();form.dataset.day=today();return;}
    const same=(!row.code||row.code===code)&&row.group===f.group;
    if(idx>=0&&!same&&(row.code||row.group!==f.group)&&
       !confirm("代码或方向已更改。将清除这条记录的旧费率、申购状态、重点标记和配置选择。继续吗？"))return;
    const next={guidePick:same&&row.guidePick,focus:same&&row.focus,route:same&&row.route,profile:profileData(f),
      name:f.name,code,group:f.group,amount:cents(f.amount)??0,gain:cents(f.gain),
      yesterday:cents(f.yesterday),weight:row.weight||0,regular:!!row.regular,partial:row.partial&&!code,
      status:f.status,limit:cents(f.limit),checked:f.status==="unknown"?"":today()};
    if(idx>=0&&!same)Object.assign(next,{profile:{},status:"unknown",checked:"",limit:null,weight:0});
    const rows=book.rows.slice();
    rows[idx>=0?idx:rows.length]=next;
    const changed=next.amount!==(row.amount||0)||next.gain!==(row.gain??null)||next.yesterday!==(row.yesterday??null);
    update({...book,rows,snapshot:changed?null:book.snapshot});
  };
  dialog.showModal();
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
      try {save(next);note.textContent="已保存到本机";$(host,"[name=add]").value=book.budget/100;$(host,"output").textContent="";}
      catch(error){note.textContent=error.message;}
    };
  }
  const scenario=$(host,"[data-scenario]");
  scenario.oninput=()=>{$(scenario,"output").textContent="";};
  scenario.onsubmit=e=>{
    e.preventDefault();
    const f=Object.fromEntries(new FormData(scenario));
    const v=simulate(cents(f.base),cents(f.add),Number(f.years),Number(f.rate));
    $(scenario,"output").textContent=v?`累计本金 ${money(v.principal)} 元，假设期末 ${money(v.balance)} 元，差额 ${signed(v.balance-v.principal)} 元。`:"数值超出试算范围。";
  };
}
function paint(host) {
  host.dataset.day=today();
  host.dataset.state=String(revision);
  const render={"fund-book":dashboard,"fund-list":library,"fund-plan":plan,"fund-impact":impact}[host.id];
  host.innerHTML=`<div role="status" class="fd-error">${h(warning)}</div>`+render();
  bindGuide(host,()=>book,save,review);
  bindResearch(host,()=>book,save,()=>paint(host),catalog);
  if(host.id==="fund-plan")bindPlan(host);
  if(host.id==="fund-impact") {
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
    }
  }
  if(host.id==="fund-list") {
    $(host,".fd-filters").oninput=e=>{
      const el=e.target;
      if(el.type==="search")query=el.value;
      if(el.dataset.filter==="filter")filter=el.value;
      if(el.dataset.filter==="category")category=el.value;
      if(el.dataset.filter==="only")availableOnly=el.checked;
      $(host,"[data-results]").innerHTML=products();
    };
  }
  const input=$(host,"[type=file]");
  if(input) input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    try {
      if(file.size>512000)throw Error("文件过大，请选择基金清单备份。");
      const next=readBook(await file.text());
      if(!confirm(`导入 ${next.rows.length} 条记录，将替换本机的场外基金清单、配置和复利记录。继续吗？`))return;
      save(next);
      paint(host);
    }catch(err){$(host,".fd-error").textContent="未导入。请检查清单格式或浏览器存储空间。";}
    finally{input.value="";}
  };
  host.onclick=e=>{
    const cmd=e.target.closest("[data-fund]")?.dataset.fund;
    if(!cmd)return;
    const [act,k]=cmd.split(":");
    if(act==="add"||act==="edit"||act==="sample")editor(host,act==="edit"?Number(k):-1,byCode(k));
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
    if(act==="compare") {
      setComparison(k);
      query=filter=category="";availableOnly=false;
      revision++;
      location.hash="#/tab/funds?section=fund-list";
    }
    if(act==="reset"||act==="category") {
      query=filter="";category=k||"";availableOnly=false;
      if(act==="category") {revision++;location.hash="#/tab/funds?section=fund-list";}else paint(host);
    }
    if(act==="import")input.click();
    if(act==="export") {
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([JSON.stringify(book)],{type:"application/json"}));
      a.download="我的基金-"+today()+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
  };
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
            option.textContent=(r.focus?"★ ":"")+r.name+" · "+statusText(r);
          }
          draft.oninput();
        }
        for(const [i,label] of page.querySelectorAll(".fd-weight small").entries())
          label.textContent="持有 "+money(book.rows[i].amount)+" 元 · "+statusText(book.rows[i]);
        page.dataset.day=today();
      }else paint(page);
    };
    document.addEventListener("visibilitychange",rollover);
    setInterval(rollover,30000);
    try {
      const raw=localStorage.getItem(storageKey)||localSeed;
      book=raw?readBook(raw):emptyBook();
    }catch {
      book=localSeed?readBook(localSeed):emptyBook();
      warning="本机存储暂不可读。请先检查浏览器权限或导入备份。";
    }
  }
  if(host.id!=="fund-impact" && host.dataset.day===today() && host.dataset.state===String(revision)) {
    $(host,"[data-guide]")?.syncGuide?.();
    return;
  }
  paint(host);

}
