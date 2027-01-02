import {watchFundDay} from "../fundDay.js";
import {escHtml as h} from "../format.js";
import {groups,states,today,apportion,summary,sum} from "../fundBook.js";
import {loadDailyStock,loadDiscovery} from "../data.js";
import {universe,usable,markets,research,directoryStatus} from "../discovery.js";
import {lookThrough,exposure,overlap,depositOptions,marketLevel,ledger,benchmark,classGroup,defensive,historical,indexes,compoundingCurveSvg} from "../compound.js";
import {assessGlobalCard} from "../stewardship.js";
import {paths} from "../fundPaths.js";
import {money,signed} from "./fundResearchView.js";

const pct=n=>Number.isFinite(n)?n.toFixed(2)+"%":"—";
const yuan=n=>"¥"+money(Math.round(n));
const number=n=>n.toLocaleString("zh-CN");
const metric=(title,v)=>`<div><small>${title}</small><b>${v}</b></div>`;
const pick=(value,name,current)=>`<option value="${h(value)}" ${current===value?"selected":""}>${h(name)}</option>`;
const arrow=(action,label)=>`<button type="button" class="cr-link" data-cr="${action}">${label} →</button>`;
const source=(code,label)=>`<a href="https://fund.eastmoney.com/${code}.html" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
const bar=(v,max=100)=>`<i class="cr-bar"><i style="width:${Math.min(100,Math.max(0,v/max*100))}%"></i></i>`;
const title=(name,info="")=>`<div class="cr-title"><h3>${name}</h3><small>${info}</small></div>`;
const notice=t=>`<div class="cr-message">${t}</div>`;
const tabs={inside:"穿透持仓",risk:"重叠风险",plan:"定投对照",report:"复利月报"};
const labels=["固定比例","优先补差","估值微调"];
const fundOptions=(list,code)=>list.map(f=>pick(f.code,f.code+" · "+f.name,code)).join("");
const choices=(list,code,label,field)=>`<label>${label}<select data-cr-field="${field}">${fundOptions(list,code)}</select></label>`;
function assets(row,other,total){
  const gold=other.kind==="gold";
  return `<details class="cr-note"><summary>${h(row.name)} · ${h(other.day)} · ${yuan(total)}</summary>
    ${gold?`<p>其中 ${pct(other.portion)} 投向黄金 ETF ${h(other.etf)}，约 ${yuan(total*other.portion/100)}。不计入企业权重。</p>`:
      `<p>季报披露的前五只债券。未列出的部分不作推断。</p>${other.top.map(r=>`<div class="cr-pair"><b>${h(r.name)}</b><span>${pct(r.weight)}</span><strong>${yuan(total*r.weight/100)}</strong></div>`).join("")}`}
    ${source(row.code,"查看基金资料")}</details>`;
}

function stockTable(rows,companies,total,personal=false,globalCards=null){
  const max=rows[0]?.amount||1;
  return rows.map(r=>{
    const c=companies.get(r.code),g=!c&&globalCards?assessGlobalCard(globalCards[r.code]):null,weight=r.amount/total*100;
    const quality=c?.qualityReady?(c.quality?"盈利质量达标":"经营未过筛"):g?g.badge:"无同口径财报";
    const flags=[quality,c?.dividend?"派息达标":"",c?.cheap?"同行折价":""].filter(Boolean).join(" · ");
    return `<details class="cr-stock"><summary><span><b>${h(r.name)}</b><small>${h(r.code)} · ${flags}</small></span>
      <span class="cr-line">${bar(r.amount,max)}<small>${pct(weight)}</small></span><strong>${yuan(r.amount)}</strong></summary>
      <div class="cr-explain">${personal?r.legs.map(l=>`<p>${h(l.name)} · ${h(l.code)}　${yuan(l.amount)}</p>`).join(""):
        `<p>${[r.direct>0?"直接持有 "+pct(r.direct):"",r.via>0?"通过 ETF 间接持有 "+pct(r.via):""].filter(Boolean).join("　")}</p>`}
      ${c?`<p>${h(c.card.risk||"未收录行业风险说明")} ${c.priceReady?"市盈率 "+c.card.pe.toFixed(1)+" 倍，同行中位 "+c.card.multiples.pe.median.toFixed(1)+" 倍。":""}</p>`:g?`<p>${h(g.summary)}${g.fy?"（SEC "+h(g.fy)+" 财年 10-K）":""}${g.url?` · <a href="${h(g.url)}" target="_blank" rel="noopener noreferrer">SEC 原始年报 ↗</a>`:""}</p>`:"暂缺可比公司财报，不参与质量判断。"}</div></details>`;
  }).join("");
}

function inside(ctx){
  const {state:s,portfolio:p,companies,funds,data,book}=ctx;
  const mine=s.code==="mine",f=lookThrough(data,s.code);
  const selection=`<div class="cr-controls">${choices([{code:"mine",name:"我的全部持仓"},...ctx.catalog.filter(f=>classGroup(f.code)||paths[f.code])],s.code,"选择组合或场外份额","code")}
    ${mine?"":`<label>模拟持有金额（元）<input type="number" inputmode="decimal" step="0.01" min="0.01" max="100000000" data-cr-field="amount" value="${s.amount}"></label>`}</div>`;
  if(mine&&!p.held.length)return selection+notice("本机还没有持仓。可以先选择上方的公开基金试算。");
  const other=defensive(data,s.code);
  if(other && Number.isFinite(s.amount)&&s.amount>=.01&&s.amount<=1e8){
    return selection+title("债券与黄金","独立列示，不计入企业重叠")+assets(ctx.catalog.find(r=>r.code===s.code),other,Math.round(s.amount*100)).replace("<details ","<details open ")+arrow("verify","核对申购");
  }
  if(!mine&&!f)return selection+notice("两份报告的季度、产品代码或采集状态尚未对齐，暂不估算。");
  if(!mine&&(!Number.isFinite(s.amount)||s.amount<.01||s.amount>1e8))return selection+notice("请输入 0.01 至 1 亿之间的金额。");
  const total=mine?p.total:Math.round(s.amount*100);
  const rows=mine?p.stocks:f.stocks.map(r=>({...r,amount:total*r.weight/100}));
  const known=sum(rows,"amount"),quality=sum(rows.filter(r=>companies.get(r.code)?.quality||assessGlobalCard(data?.global_cards?.[r.code])?.qualityPass),"amount");
  const hasAnyQuality=rows.some(r=>companies.get(r.code)?.qualityReady||assessGlobalCard(data?.global_cards?.[r.code]));
  const coverage=100*known/total;
  const flag=directoryStatus(data,s.code);
  const local=book.rows.find(r=>r.code===s.code&&r.group===classGroup(s.code)&&!r.partial);
  const confirmed=local?.checked===today()?local.status:"unknown";
  const description=mine?`按本机持有金额估算，${p.used.length} / ${p.held.length} 笔有同季企业明细。`:
    f.us?(f.etf?`${source(s.code,"场外份额")} 的 ${pct(f.portion)} 投向 ${source(f.etf,"目标 ETF "+f.etf)}，只折算这部分的前十名。`:
      `${source(f.base,"指数基金")} 直接持有下列股票，人民币 A、C 份额共用组合。`)+ "同一公司的 GOOG 与 GOOGL 合并。":
    `${source(s.code,"联接基金")} 持有 <a target="_blank" rel="noopener noreferrer" href="https://fundf10.eastmoney.com/ccmx_${f.etf}.html">目标 ETF ${f.etf} ↗</a> 的比例为 ${pct(f.portion)}，再加直接持股。`;
  return selection+`<div class="cr-band"><div class="cr-title"><h3>能追溯到 ${rows.length} 家企业</h3><small>${h((mine?p.day:f.day)||"没有同季报告")}</small></div>
    <div class="cr-split"><i style="width:${coverage}%"></i></div>
    <div class="cr-metrics">${metric("已识别 · "+pct(coverage),yuan(known))}${metric("其中盈利质量达标",hasAnyQuality?yuan(quality):"未覆盖")}${metric("其余未拆分",yuan(total-known))}</div></div>
    <p>${description}仅汇总季报披露的部分，未拆分金额包括其他持仓。估算使用报告期权重，不代表今天的实际仓位。</p>
    ${mine?"":`<div class="cr-flex"><small>${flag?.state==="listed"?"蚂蚁基金在代销名录中":"未取得对应代销名录"} · ${states[confirmed]}${confirmed==="capped"?"，剩 "+yuan(local.limit):""}</small>${arrow("verify","核对申购")}</div>`}
    ${mine&&p.separate.length?title("债券与黄金","已含在其余未拆分中，不重复加总")+p.separate.map(({row,other})=>assets(row,other,row.amount)).join(""):""}
    ${mine&&p.unmatched.length?`<details class="cr-note"><summary>未纳入拆分的 ${p.unmatched.length} 笔</summary>${p.unmatched.map(r=>`<p>${h(r.name)} · ${!r.code||r.partial?"缺少完整的代码或份额":"暂无可匹配的同季报告"}　${yuan(r.amount)}</p>`).join("")}</details>`:""}
    ${title("已披露的企业","点开核对计算依据")}${stockTable(rows,companies,total,mine,data?.global_cards)}
    <div class="cr-flex">${arrow("risk","比较两只基金")}${arrow("plan","查看新增资金")}</div>`;
}

function risks(ctx){
  const {state:s,funds,portfolio:p,data,companies}=ctx;
  const a=lookThrough(data,s.a),b=lookThrough(data,s.b),result=overlap(a,b);
  const exposures=p.stocks.filter(r=>r.legs.length>1);
  const names=p.stocks.filter(r=>companies.get(r.code)?.qualityReady&&!companies.get(r.code).quality);
  return `${title("持仓里有哪些重复",p.held.length?"只看本机":"录入后显示")}
    ${p.overlap.length?p.overlap.map(x=>`<details class="cr-note"><summary>${h(groups[x.key][0])} · ${x.items.length} 笔　${pct(100*x.amount/p.total)}</summary>
       ${x.items.map(r=>`<p>${h(r.name)}　${yuan(r.amount)}</p>`).join("")}</details>`).join(""):"<p>当前清单没有可确认的同指数重复记录。</p>"}
    ${p.held.length?`<p>穿透后有 ${exposures.length} 家企业通过多只基金持有，已识别金额共 ${yuan(sum(exposures,"amount"))}，不等于可以直接削减的金额。</p>
       ${stockTable(exposures,companies,p.total,true,data?.global_cards)}`:""}
    ${title("两只基金买到了同一家公司吗","仅比较同一季报期")}
    ${s.a==="161125"&&s.b==="161130"?"":`<div class="cr-flex">${arrow("us","对照标普500与纳指100")}</div>`}
    <div class="cr-controls" data-cr-compare>${choices(funds,s.a,"第一只","a")}${choices(funds,s.b,"第二只","b")}</div>
    ${!result?notice("季报不同期或资料不全，暂不比较。"):result.same?notice("属于同一组合，份额之间的差异主要看渠道、费用和持有期限。"):
      `<div class="cr-band"><div class="cr-metrics">${metric("已知持仓重叠",pct(result.weight))}${metric("共同企业",result.common.length+" 家")}${metric("季报期",a.day)}</div></div>
      <p>每家公司取两只基金已披露权重的较小值，再相加。未披露的股票可能让实际重叠更高。</p>
      ${a.us||b.us?`<p>仅看所选代码的同季公开样本。GOOG 与 GOOGL 合并计算。纳指联接按实际 ETF 仓位折算，其他同指数产品可能不同。</p>
      <div class="cr-flex">${arrow("legA","查 "+s.a+" 持仓")}${arrow("legB","查 "+s.b+" 持仓")}</div>`:""}
      ${result.common.map(r=>`<div class="cr-pair"><b>${h(r.name)}</b><span>${pct(r.a)} / ${pct(r.b)}</span><strong>${pct(r.weight)}</strong></div>`).join("")}`}
    ${title("复核提醒","不自动交易")}
    ${names.length?notice("有 "+names.length+" 家已识别企业未通过当前盈利质量筛选。"+names.slice(0,5).map(r=>h(r.name)+"（"+h(companies.get(r.code).reasons[0])+"）").join("、")):"<p>仅对有足够财报的企业复核，未覆盖部分仍有风险。</p>"}
    ${p.unmatched.length?notice("另有 "+p.unmatched.length+" 笔缺少可配对的季报或完整份额代码。请在本机核实。"):""}
    ${arrow("inside","查看计算明细")}`;
}
function simulation(ctx){
  const {state:s,data,book}=ctx;
  const result=depositOptions(book.rows,s.targets,Math.round(s.budget*100),data);
  if(!result)return notice("请输入有效预算，各方向比例须为非负整数并合计 100%。");
  const plans=result.lines.filter(l=>l.pct||l.amount);
  return `<div class="cr-band"><div class="cr-metrics">${labels.map((t,i)=>metric(t+" · 可安排",yuan(result.spent[i]))).join("")}</div></div>
    ${result.spent.every(n=>!n)?notice("目前没有已核实且能分配的入口。下表展示计划，实际预算全部保留。"):""}
    <div class="cr-matrix"><div><b>计划金额</b>${labels.map(name=>`<b>${name}</b>`).join("")}</div>
    ${plans.map(l=>`<div><span>${h(groups[l.group][0])}</span>${l.plans.map(x=>`<span>${money(x.plan)}</span>`).join("")}</div>`).join("")}
    <div><b>保留资金</b>${result.reserved.map(n=>`<b>${money(n)}</b>`).join("")}</div></div>
    <p>固定比例按目标拆分预算。优先补差只给低于目标的方向分配。估值微调仅在缺口内调整分配权重，市盈率与市净率分位都不超过 20% 时乘 1.1，都达到 80% 时乘 0.9，其余不变。未使用的资金保留。系数属于演示假设，未经回测。</p>
    ${title("每笔能否执行","以估值微调方案为例")}
    ${plans.map(l=>`<div class="cr-pair"><span><b>${h(groups[l.group][0])}</b><small>${l.row?h(l.row.name):"需指定唯一份额"}</small></span>
      <span>${l.market?marketLevel(l.market):"未做估值调整"}<small>${states[l.flag]}</small></span>
      <strong>${yuan(l.plans[2].buy)}</strong></div>`).join("")}
    <p>仅计算今天核实、代码和份额完整的入口。暂停申购、超限、未核实或入口有冲突时均保留资金。不会代为下单。</p>`;
}

function plan(ctx){
  const s=ctx.state;
  return `${title("只分配新增资金","本机试算 · 不改原方案")}
    <div class="cr-controls"><label>新增预算（元）<input type="number" data-cr-field="budget" min="0.01" max="100000000" step="0.01" value="${s.budget}"></label>
    <label>比例起点<select data-cr-field="basis">${pick("current","当前持仓占比",s.basis)}${pick("example","公开示例 · 不代表建议",s.basis)}</select></label></div>
    <div class="cr-weights">${s.targets.map((t,i)=>`<label>${h(groups[t.group][0])} %<input type="number" min="0" max="100" step="1" data-cr-weight="${i}" value="${t.pct}"></label>`).join("")}</div>
    <div data-cr-output aria-live="polite">${simulation(ctx)}</div>
    ${title("本轮可用的指数估值","市盈率 / 市净率历史分位")}
    ${Object.keys(markets).map(key=>{
      const m=usable(ctx.data,"markets",key);
      return `<div class="cr-pair"><span>${markets[key]}<small>${h(m?.day||"")}</small></span><span>${m?pct(m.peRank)+" / "+pct(m.pbRank):"—"}</span><strong>${marketLevel(m)}</strong></div>`;
    }).join("")}<p>分位来自公开指数历史样本。只在对应指数范围内使用，不将单只企业的折价直接套给整只基金。</p>`;
}

function chart(ctx){
  const years=ctx.state.years;
  const view=ctx.chart=historical(ctx.data?.benchmarks,years);
  const top=`<div class="cr-title"><h3>同一天投入 100 元</h3><select aria-label="历史年限" data-cr-field="years">${[1,3,5].map(k=>pick(String(k),"近 "+k+" 年",String(years))).join("")}</select></div>`;
  if(!view)return top+notice("三条公开净值序列缺少共同区间或存在缺口，暂不绘制。");
  const {dates,tracks}=view,all=tracks.flatMap(t=>t.values);
  const min=Math.min(...all),max=Math.max(...all);
  const y=n=>(167-150*(n-min)/Math.max(.001,max-min)).toFixed(2);
  const last=dates.length-1;
  const x=i=>500*i/last;
  const line=t=>t.values.map((v,i)=>x(i).toFixed(1)+","+y(v)).join(" ");
  return top+`<div class="cr-chart">
    <div class="cr-flex"><small>共同净值日 · 拖动查看</small><b data-cr-date>${dates[last]}</b></div>
    <div class="cr-plot"><svg viewBox="0 0 500 180" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2="500" y1="${y(100)}" y2="${y(100)}" stroke="currentColor" opacity=".35" stroke-dasharray="4 4"/>
      ${tracks.map((t,i)=>`<polyline class="cr-ink${i}" fill="none" vector-effect="non-scaling-stroke" stroke-width="2" stroke="currentColor" points="${line(t)}"/>`).join("")}
      <line data-cr-marker x1="500" x2="500" y1="0" y2="180" stroke="currentColor" opacity=".65"/></svg></div>
    <input type="range" aria-label="对照净值日" min="0" max="${last}" step="1" value="${last}" data-cr-date-index>
    <div class="cr-flex"><small>${dates[0]}</small><small>${dates[last]}</small></div>
    ${indexes.map(([code,label],i)=>`<div class="cr-pair"><span><b class="cr-ink${i}">●</b> ${label}<small>${code}</small></span><strong data-cr-amount>${tracks[i].values[last].toFixed(2)} 元</strong><small>全期回撤 ${pct(tracks[i].dd)}</small></div>`).join("")}
    <p>演示使用三只公开基金的净值日涨幅，按共同日期展示。回撤按各自完整区间计算，未扣个人申赎费。虚线为起点 100 元，历史结果不能预测未来。</p></div>`;
}

function moveChart(root,view,i){
  const x=500*i/(view.dates.length-1);
  const marker=root.querySelector("[data-cr-marker]");
  marker.setAttribute("x1",x);marker.setAttribute("x2",x);
  root.querySelector("[data-cr-date]").textContent=view.dates[i];
  root.querySelector("[data-cr-date-index]").setAttribute("aria-valuetext",view.dates[i]);
  root.querySelectorAll("[data-cr-amount]").forEach((el,j)=>{el.textContent=view.tracks[j].values[i].toFixed(2)+" 元";});
}

function report(ctx){
  const {book,data}=ctx,events=book.events||[],r=ledger(events);
  if(!r.end)return `${title("我的复利月报","本机记录")}${notice("先在「复盘」记录期初市值，再记每次投入、取出、转出分红和日终市值。仅有当前持仓金额，无法推算过去的真实回报。")}
    ${arrow("events","去记第一笔")}
    ${chart(ctx)}`;
  const row=r.months.find(x=>x.month===ctx.state.month)||r.months[0];
  const comparison=indexes.map(([code,label])=>{
    const series=data?.benchmarks?.[code];
    const b=benchmark(events,series);
    return `<div class="cr-pair"><span>${h(label)}<small>${code}</small></span>${b.reason?`<small>${h(b.reason)}</small>`:
    `<span>模拟盈亏 ${signed(b.profit)}</span><b>相差 ${signed(b.diff)}</b>`}</div>`;
  });
  return `<div data-cr-print>${title("真实投入与回报",r.points[0].date+" 至 "+r.end.date)}
    <div class="cr-band"><div class="cr-metrics">${metric("期初与净投入",yuan(r.end.basis))}${metric("累计盈亏",signed(r.end.profit))}${metric("期末市值",yuan(r.end.amount))}
      ${metric("资金加权年化 (XIRR)",pct(r.rate))}${metric("时间加权累计 (TWR)",pct(r.twr))}${metric("行为超额 (XIRR−TWR)",r.behaviorAlpha!=null?(r.behaviorAlpha>=0?"+":"")+r.behaviorAlpha.toFixed(2)+"%":"满一年计算")}${metric("记录点最大回撤",pct(r.drawdown))}</div></div>
    ${compoundingCurveSvg(r.points)}
    ${r.pending?notice(r.pending+" 笔资金进出仍缺后续日终市值，尚未计入。"):""}
    ${r.notice?notice(h(r.notice)):""}
    <p>年化按资金发生日期计算，${r.reason?h(r.reason):"已验证现金流"}。时间加权逐段相乘，假设当日资金在收盘后进出。回撤只看已记录时点，可能漏掉期间低点。</p>
    ${r.twr!=null&&r.end.paid?`<p data-cr-timing>入金时点对比　日末入金 ${pct(r.twr)} · 日初入金 ${pct(r.openingTwr)}。第二种假设把追加款计入当日开盘本金。取款和转出分红仍按日末处理，实际盈亏不变。</p>`:""}
    ${r.underwater?`<p>截至最后一次记录，时间加权净值尚未回到 ${r.underwater} 的高点。</p>`:""}
    ${row?`<div class="cr-controls"><label>按月回顾<select data-cr-field="month">${r.months.map(x=>pick(x.month,x.month,row.month)).join("")}</select></label></div>
       ${title(row.month+" 记录","按实际记录区间")}
       <p>${row.start.date} 至 ${row.end.date}，投入 ${yuan(row.inflow)}，取出 ${yuan(row.out)}，分红转出 ${yuan(row.dividend)}，区间盈亏 ${signed(row.profit)} 元。跨月缺记录时显示整个区间。</p>`:""}
    ${title("相同现金流的历史对照","元 · 我的期末市值减对照")}
    ${comparison.join("")}
    <p>公开基金近五年净值日涨幅连乘。起点、终点和资金进出必须有同日净值。假设分红再投资，按收盘净值模拟，不含申赎费、限购和到账时差。仅作历史对照。</p></div>
    <div class="cr-flex">${arrow("events","补充复利记录")}${row?arrow("download","保存本机报告"):""}</div>${chart(ctx)}`;
}


function weights(rows,example){
  const amounts=new Map();
  for(const r of rows)amounts.set(r.group,(amounts.get(r.group)||0)+r.amount);
  if(example||![...amounts.values()].some(Boolean)){
    for(const key of amounts.keys())amounts.set(key,0);
    for(const [key,value] of Object.entries({large:30,sp:20,dividend:10,short:35,gold:5}))amounts.set(key,value);
  }
  const shares=apportion(100,[...amounts.values()]);
  return [...amounts.keys()].map((group,i)=>({group,pct:shares[i]}));
}

import {placeTool} from "./fundShelf.js";

export async function openCompound(book,catalog,latest,go,tab="inside",host,trigger,verifyExport){
  const modal=document.createElement("dialog");
  modal.className="cr-desk";
  modal.setAttribute("aria-label","长期复利研究");
  modal.innerHTML=`<div class="cr-head"><div><small>长期复利研究　/　V30.1</small><h2>我的投资研究</h2></div><button type="button" class="cr-close" data-cr="close">关闭</button></div>
    <div class="cr-nav">${Object.entries(tabs).map(([k,t])=>`<button type="button" data-cr="${k}">${t}</button>`).join("")}</div>
    <div class="cr-body" data-cr-body><p role="status">正在核对基金季报与净值…</p></div><button type="button" class="fs-return" data-cr="return">收起并返回</button>`;
  const q=sel=>modal.querySelector(sel),body=q("[data-cr-body]");
  modal.onclose=()=>modal.remove();
  modal.onclick=e=>{if(e.target.closest("[data-cr=close]"))modal.close();};
  placeTool(modal,host,trigger);
  const [desk,stock]=await Promise.all([loadDiscovery().catch(()=>null),loadDailyStock().catch(()=>null)]);
  if(!modal.open)return;
  const data=desk?.batch_id&&desk.batch_id===latest?.batch_id?desk:null;
  const companies=new Map(universe(stock?.batch_id===latest?.batch_id?stock:null,data).map(c=>[c.card.code,c]));
  const funds=catalog.filter(f=>classGroup(f.code)),has=summary(book.rows).total>0;
  const selected=book.rows.filter(r=>r.amount>0&&classGroup(r.code)===r.group&&!r.partial).map(r=>r.code);
  const a=selected[0]||"110020";
  const state={years:3,tab:(classGroup(tab)||paths[tab])?"inside":tab,code:(classGroup(tab)||paths[tab])?tab:has?"mine":a,a,b:selected.find(k=>classGroup(k)!==classGroup(a))||(a==="022459"?"110020":"022459"),
    amount:100,budget:100,basis:has?"current":"example",targets:weights(book.rows,!has)};
  function usComparison(){
    Object.assign(state,{tab:"risk",a:"161125",b:"161130"});
  }
  if(tab==="us")usComparison();
  const ctx={state,book,catalog,funds,data,companies,portfolio:exposure(book.rows,data)};
  function draw(reset=true){
    for(const b of modal.querySelectorAll(".cr-nav button"))b.setAttribute("aria-pressed",String(state.tab===b.dataset.cr));
    body.innerHTML=(data?"":notice("公开数据缺失或批次不一致，相关计算暂停。"))+
      ({inside,risk:risks,plan,report})[state.tab](ctx);
    if(reset)body.scrollTop=0;
    if(state.tab==="risk"&&state.a==="161125"&&state.b==="161130")q("[data-cr-compare]")?.scrollIntoView({block:"nearest"});
  }
  modal.oninput=e=>{
    const el=e.target;
    if(el.hasAttribute("data-cr-date-index"))moveChart(body,ctx.chart,el.valueAsNumber);
    if(el.matches("[data-cr-weight],[data-cr-field=budget]")){
      if(el.dataset.crField)state.budget=el.valueAsNumber;
      else state.targets[Number(el.dataset.crWeight)].pct=el.valueAsNumber;
      q("[data-cr-output]").innerHTML=simulation(ctx);
    }
  };
  const scrub=e=>{
    const plot=e.target.closest(".cr-plot");
    if(!plot||!ctx.chart)return;
    const box=plot.getBoundingClientRect(),el=q("[data-cr-date-index]");
    el.value=String(Math.round((e.clientX-box.left)*Number(el.max)/box.width));
    moveChart(body,ctx.chart,el.valueAsNumber);
  };
  body.onpointerdown=e=>{
    const plot=e.target.closest(".cr-plot");
    if(plot){plot.setPointerCapture(e.pointerId);scrub(e);}
  };
  body.onpointermove=e=>{if(e.buttons||e.pointerType==="mouse")scrub(e);};
  modal.onchange=e=>{
    const el=e.target,k=el.dataset.crField;
    if(!k||k==="budget")return;
    state[k]=k==="years"?Number(el.value):el.type==="number"?el.valueAsNumber:el.value;
    if(k==="basis")state.targets=weights(book.rows,el.value==="example");
    draw(false);
  };
  modal.onclick=e=>{
    const act=e.target.closest("[data-cr]")?.dataset.cr;
    if(!act)return;
    if(act==="close"||act==="return")return modal.close();
    if(act==="us"){usComparison();draw();q("[data-cr-compare]").scrollIntoView({block:"start"});return;}
    if(act==="legA"||act==="legB"){
      state.code=act==="legA"?state.a:state.b;state.tab="inside";draw();return;
    }
    if(Object.hasOwn(tabs,act)){state.tab=act;draw();return;}
    if(act==="verify"||act==="events"){
      modal.close();
      go(act,state.code);
    }
    if(act==="download"){
      try{verifyExport(book);}
      catch(error){
        let note=q("[data-export-error]");
        if(!note){
          note=document.createElement("p");
          note.setAttribute("role","alert");
          note.dataset.exportError="";
          body.prepend(note);
        }
        note.textContent=error.message;
        note.scrollIntoView({block:"nearest"});
        return;
      }
      const uri=URL.createObjectURL(new Blob(["我的复利研究 · 仅本机保存\n",q("[data-cr-print]").innerText],{type:"text/plain;charset=utf-8"}));
      const a=document.createElement("a");a.href=uri;a.download="复利研究-"+today()+".txt";a.click();
      setTimeout(()=>URL.revokeObjectURL(uri),1000);
    }
  };
  watchFundDay(()=>{
    ctx.portfolio=exposure(book.rows,data);
    draw(false);
  },modal);
  draw();
}
