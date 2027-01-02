import {escHtml as h} from "../format.js";
import {groups,availability,allowed} from "../fundBook.js";
import {indexPosition} from "../fundCheck.js";
import {placeTool} from "./fundShelf.js";
import {horizons,newMoney,investmentView,dividendYear,dividendBalance} from "../investment.js";

const sources=[
  ["格雷厄姆《聪明的投资者》第20章","https://www.oreilly.com/library/view/the-intelligent-investor/9780061745171/text/9780061745171_Chapter_20.xhtml","给估值误差留余地。分别看利润与净资产，先核对同一指数。"],
  ["巴菲特 2007 年股东信","https://www.berkshirehathaway.com/letters/2007ltr.pdf","竞争优势要能保住资本回报。用多年盈利和同行回报做初筛，再查业务。"],
  ["特里·史密斯的投资方法","https://www.fundsmith.co.uk/news/2010/2012-a-fundamental-approach-to-investing-from-terry-smith/","对照资本开支后的现金与再投资回报，分清企业靠什么增长。"],
  ["博格《The Little Book of Common Sense Investing》选段","https://catalogimages.wiley.com/images/db/pdf/9781119404507.excerpt.pdf","分红与盈利增长是长期回报来源。跟踪同一指数时，先算费用。"],
  ["霍华德·马克斯《最重要的事》备忘录","https://www.oaktreecapital.com/docs/default-source/memos/2003-07-01-the-most-important-thing.pdf","分开回答是否值得拥有、现在是否值得付这个价。"],
  ["彼得·林奇《彼得·林奇的成功投资》选段","https://www.simonandschuster.com/books/One-Up-On-Wall-Street/Peter-Lynch/9781439126158","给投资写下看得懂的经营理由，再用新一季财报检验。"]
];
const paths={large:"110020",sp:"161125",short:"007364",gold:"008701",lowvol:"021550"};
const labels={cash:"货币基金",deposit:"到期匹配的存款",reserve:"红利预算先放货币基金",incomeReview:"红利预算先核对派息"};
const names={fixed:"保住用款日的本金",flex:"把短债与随用资金各分一半",long:"先配宽基，再选分红和行业"};
const details={fixed:"支出日期确定或不能接受亏损时，按用款日安排到期，给支取留出时间。",
  flex:"适合已留应急金、能接受小幅亏损且可延后取用的钱。债基会波动，货币基金也有风险，支出前看到账时间。",
  long:"示例按能承受权益回撤设计。两只宽基各负责一个市场，短债缓冲波动，黄金分散风险。红利预算单列，先看估值再查派息。"};
const external=(url,text)=>`<a target="_blank" rel="noopener noreferrer" href="${url}">${text} ↗</a>`;
export function allocationIdeas({ctx,horizon,ideaBudget,catalog,book}){
  const m=indexPosition(ctx.data,"lowvol",ctx.day);
  const plan=newMoney(horizon,ideaBudget,m);
  if(!plan)return "<p>请输入 1 至 1 亿之间的整元金额。</p>";
  const income=plan.find(s=>s.group==="reserve"||s.group==="incomeReview");
  return `<div class="ia-money">${plan.map(({group,amount})=>{
    const g=group==="reserve"||group==="incomeReview"?"lowvol":group;
    const selected=book.rows.filter(r=>!r.partial&&r.group===g&&(r.guidePick||r.amount>0)&&
      catalog.some(f=>f.group===g&&f.code===r.code)).sort((a,b)=>Number(!!b.guidePick)-Number(!!a.guidePick)||b.amount-a.amount)[0];
    const pick=g===group&&selected?selected.code:paths[g];
    const f=catalog.find(f=>f.group===g&&f.code===pick);
    const row=book.rows.find(r=>r.code===pick&&r.group===g);
    const status=row?availability(row,ctx.day):"unknown";
    const blocked=status!=="unknown"&&allowed(row,amount*100,ctx.day)<amount*100;
    const hot=g==="large"&&indexPosition(ctx.data,g,ctx.day)?.level==="两项偏高";
    const tip=hot?"暂留现金 · 估值偏高":blocked?"暂留差额 · 查额度":status==="unknown"?"查当日申购":"看理由";
    const name=labels[group]||groups[g]?.[0]||group;
    return f?`<button type="button" data-fj-idea="${f.code}"><span>${name}<small>${g===group?f.code+" · "+tip:"查看复查条件"} →</small></span><b>¥${amount}</b></button>`:
      `<div><span>${name}</span><b>¥${amount}</b></div>`;
  }).join("")}</div>
  ${income?`<p>${m?income.group==="reserve"?"红利低波100仍有估值指标高于中位数。这笔预算先留在货币基金。":"两项估值已回到中位数以内。先将这笔预算放在货币基金，核对重仓企业派息后再分批转入。":"缺少同日可比的红利低波100估值，预算先留在货币基金，更新后再决定。"}</p>`:""}
  <small>示例金额按新增资金划分。优先显示已选或已持有的同类份额，超限部分暂留。申购条件以交易页为准。「算投入」按已有仓位和自选目标另算。</small>`;
}

export function planView(s){
  return `<div class="ia-plan"><h3>下一笔钱怎么投</h3>
    <div class="ia-tabs" role="group" aria-label="用款安排">${Object.entries(horizons).map(([k,label])=>
      `<button type="button" data-fj-horizon="${k}" aria-pressed="${k===s.horizon}">${label}</button>`).join("")}</div>
    <strong>${names[s.horizon]}</strong><p>${details[s.horizon]}</p>
    <label>单笔试算（元）<input type="number" min="1" max="100000000" step="1" inputmode="numeric" data-fj-idea-budget value="${Number.isSafeInteger(s.ideaBudget)?s.ideaBudget:""}"></label>
    <div aria-live="polite" data-fj-ideas>${allocationIdeas(s)}</div>
    <details class="ia-div" ${s.payout.open?"open":""}><summary>分红再投 · 一年能赚多少</summary><div data-div-form>${payoutForm(s.payout)}</div></details></div>`;
}

export function draftIdea(state,info){
  const {fund,horizon}=state;
  const a=investmentView(fund.group,horizon,info.market,info);
  const stamp=info.market?info.market.day+" · "+a.price+"。":"";
  return {reason:(horizons[horizon]+" · "+a.action+"。"+stamp+a.reason).slice(0,160),risk:a.follow.slice(0,160)};
}

export function ideaView(state,info){
  const {fund,horizon}=state,m=info.market;
  const a=investmentView(fund.group,horizon,m,info);
  const lowvol=fund.group==="lowvol";
  const price=m?`<p><b>${a.price}</b>　市盈率 ${m.pe} 倍，市净率 ${m.pb} 倍。${lowvol?`等权口径的历史中位是 ${m.peMedian} 倍和 ${m.pbMedian} 倍。`:""}</p>`:"";
  return `<div data-ia-focus tabindex="-1" class="ia-thesis">
    <small>${groups[fund.group][0]}　/　${h(fund.name)} ${fund.code}　·　${horizons[horizon]}</small>
    <h3>${h(a.action)}</h3><p>${h(a.reason)}</p>${price}
    ${horizon!=="long"&&["cn","us","hk"].includes(groups[fund.group][1])?`<p><b>长期资金</b>　${h(investmentView(fund.group,"long",m,info).action)}。</p>`:""}
    ${lowvol?`<p>这条指数筛选连续三年派息的企业，再看股息率与股价波动。${m&&Number.isFinite(m.yieldTTM)?"过去十二个月指数股息率 "+m.yieldTTM+"%，基金分配以实际公告为准。":""}</p>`:""}
    ${a.evidence?`<small>${h(a.evidence)} 仅计能查到财报的样本。</small>`:""}
    <div class="ia-review"><b>下次看什么</b>　${h(a.follow)}</div>
    <div class="fj-actions"><button type="button" data-fj-adopt>带到复盘</button><button type="button" data-fj-tab="1">比费用和回撤</button></div>
    <details><summary>判断依据与原文</summary>
    ${lowvol?`<p>${external("https://www.etf.run/index/CSI/930955","红利低波100 · 等权估值")}　${external("https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/indices/detail/files/zh_CN/20231208180204-930955_Index_Methodology_cn.pdf","指数规则")}</p>`:""}
    <p>本页以分位的 20% 和 80% 划分两端，中位数用于重新评估红利预算。分档和金额是本平台的研究示例。历史分位仅与同一指数、同一算法的历史比较。</p>
    ${sources.map(([author,url,rule])=>`<p>${external(url,author)}<br>${rule}</p>`).join("")}</details></div>`;
}

export function payoutDefaults(){
  return {mode:"model",principal:100,frequency:4,growth:6,rate:6,events:Array.from({length:12},()=>[null,null])};
}

export function openPayout(host,trigger){
  const state={payout:payoutDefaults()};
  const panel=document.createElement("dialog");
  panel.className="fj-desk fd-payout";
  panel.setAttribute("aria-label","分红再投试算");
  panel.innerHTML=`<div class="fj-header"><h2>分红再投</h2><button data-done>收起</button></div>
    <p>试算一年后的金额。只在这里计算，不改动持仓。</p>
    <div class="ia-div"><div data-div-form>${payoutForm(state.payout)}</div></div>`;
  panel.oninput=e=>{if(e.target.hasAttribute("data-div"))payoutInput(e.target,state,panel);};
  panel.querySelector("[data-done]").onclick=()=>panel.close();
  panel.onclose=()=>panel.remove();
  placeTool(panel,host,trigger);
}

function payoutForm(s){
  const {mode,frequency,growth,rate,events}=s;
  const field=(key,title,n)=>`<label>${title}<input data-div="${key}" type="number" step="any" value="${Number.isFinite(n)?n:""}"></label>`;
  const frequencyPicker=`<label>每年分红次数<select data-div="frequency">${[1,2,4,12].map(k=>`<option value="${k}" ${k===frequency?"selected":""}>${k} 次</option>`).join("")}</select></label>`;
  return `<div class="fd-div-fields"><label>我看到的数据<select data-div="mode">${[["model","净值涨幅和假设分红率"],["total","已含分红再投的总回报"],["actual","净值涨幅和每次分红公告"]].map(([k,name])=>`<option value="${k}" ${mode===k?"selected":""}>${name}</option>`).join("")}</select></label>
    ${field("principal","期初本金（元）",s.principal)}
    ${field("growth",mode==="total"?"一年总回报（%）":"一年单位净值涨幅（%）",growth)}
    ${mode==="total"?"":frequencyPicker}
    ${mode==="model"?field("rate","全年假设分红率（%）",rate):mode==="actual"?Array.from({length:frequency},(_,i)=>`<fieldset><legend>第 ${i+1} 次</legend>${field(i+"-0","每 10 份派现（元）",events[i][0])}${field(i+"-1","再投净值（元）",events[i][1])}</fieldset>`).join(""):""}
    </div><div data-div-result aria-live="polite">${payoutResult(s)}</div>`;
}
function payoutResult(s){
  const {mode,growth,rate,frequency}=s;
  const r=dividendYear({...s,events:s.events.slice(0,frequency)});
  if(!r)return "<p>请补全数值，净值须大于零，派现不能为负。</p>";
  const balance=dividendBalance(s.principal,r);
  if(!balance)return "<p>请输入大于零的本金，最多两位小数，金额请控制在可计算范围内。</p>";
  const yuan=n=>n.toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2});
  const explain=mode==="total"?"这项收益已经计入分红，直接使用原值。":
    mode==="actual"?"每次份额乘以 1 ＋ 每 10 份派现 ÷ 10 ÷ 再投净值。再乘上单位净值增长倍数。":
    `(1 + ${growth}%) × (1 + ${rate}% ÷ ${frequency})<sup>${frequency}</sup> − 1。假设每次都按当次除息后净值等比例派现并立即再投。`;
  return `<div class="fd-div-tally"><div><small>一年后（元）</small><b>${yuan(balance.end)}</b></div>
    <div><small>期间盈亏（元）</small><b>${balance.profit>0?"+":""}${yuan(balance.profit)}</b></div></div>
    <strong>一年回报 ${r.annual.toFixed(2)}% · 每 100 元变成 ${r.value.toFixed(2)} 元</strong><p>${explain}</p><small>持有整年，无追加、取出或额外费用。指数股息率与基金派现分开看。${external("https://edu.efunds.com.cn/c/17/17886.shtml","基金分红说明")}</small>`;
}
export function payoutInput(el,state,body){
  const key=el.dataset.div;
  const s=state.payout;
  if(key==="mode"||key==="frequency"){
    if(key==="mode")s.mode=el.value;
    else s.frequency=Number(el.value);
    const box=body.querySelector("[data-div-form]");
    box.innerHTML=payoutForm(s);
    box.querySelector("[data-div="+key+"]").focus({preventScroll:true});
  }else{
    if(key==="principal"||key==="growth"||key==="rate")s[key]=el.valueAsNumber;
    else{
      const [row,col]=key.split("-");
      s.events[row][col]=el.valueAsNumber;
    }
    body.querySelector("[data-div-result]").innerHTML=payoutResult(s);
  }
}
