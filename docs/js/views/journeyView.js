import {watchFundDay} from "../fundDay.js";
import {inputFen} from "../fundMath.js";
import {escHtml as h} from "../format.js";
import {groups,availability,states,today,summary} from "../fundBook.js";
import {riskSleeves,sleeves,strategies} from "../fundGuide.js";
import {loadDiscovery,loadDiscoveryDaily,loadDailyStock} from "../data.js";
import {planView,ideaView,allocationIdeas,draftIdea,payoutInput,payoutDefaults} from "./investmentView.js";
import {horizons} from "../investment.js";
import {valuationReadout} from "../discovery.js";
import {researchContext,indexPosition,reviewFund,checkPlan} from "../fundCheck.js";
import {ledger} from "../compound.js";
import {marketExplanation,publicTerms} from "../fundTerms.js";
import {longBudget,stressPlan,observe,reviewPeriods} from "../journey.js";
import {placeTool} from "./fundShelf.js";
import {money,signed,percent} from "./fundResearchView.js";
import {compare,bindTrace} from "./pairView.js";
import {renderMacroCue} from "../fundMacroBrief.js";

const tabs=["看方向","比基金","算投入","做复盘"];
const pct=n=>Number.isFinite(n)?n.toFixed(2)+"%":"无有效值";
const option=(k,v,current)=>`<option value="${h(String(k))}" ${k===current?"selected":""}>${h(v)}</option>`;
const jump=(cmd,text)=>`<button type="button" data-fj-go="${h(cmd)}">${h(text)} →</button>`;
const metric=(text,value)=>`<span><small>${text}</small><strong>${value}</strong></span>`;
const nav=(index,text)=>`<button type="button" data-fj-tab="${index}">${text}</button>`;
const rank=(label,n)=>`<div class="fj-rank">${label}<i><i style="width:${n}%"></i></i><b>${pct(n)}</b></div>`;
const flag=(f,book)=>{
  const r=book.rows.find(r=>r.code===f.code&&f.group===r.group);
  const status=r?availability(r):"unknown";
  return status==="capped"?"限额 ¥"+money(r.limit):states[status];
};

function directions(state){
  const {catalog,book,ctx,fund}=state;
  const list=[...new Set(catalog.map(f=>f.group))];
  const s=summary(book.rows);
  const held=g=>s.held.filter(r=>r.group===g).reduce((n,r)=>n+r.amount,0);
  list.sort((a,b)=>held(b)-held(a));
  const group=fund.group;
  const m=indexPosition(ctx.data,group,ctx.day);
  const info=reviewFund(fund,book.rows,ctx);
  const rows=info.evidence.slice().sort((a,b)=>Number(!!b.company?.combined)-Number(!!a.company?.combined)||b.weight-a.weight);
  return `<div class="fj-columns ia-columns">
    <section>${planView(state)}<h4>换个方向看建议</h4>
    <div class="fj-lanes">${list.map(g=>{
      const market=indexPosition(ctx.data,g,ctx.day);
      return `<button data-fj-lane="${g}" aria-pressed="${group===g}"><b>${groups[g][0]}</b><span>${held(g)?"¥"+money(held(g)):"未持有"}</span><small>${market?.level||marketExplanation(g)[0]}</small></button>`;
    }).join("")}</div>
    ${s.overlap.length?`<p>${s.overlap.length} 个指数各持有多只基金。先比较同方向的份额。</p>${jump("compare:"+s.overlap[0].key,"核对重复持仓")}`:""}
    ${s.held.some(r=>!list.includes(r.group))?"<p>这里只列出有样本基金的方向，完整资产见持仓明细。</p>":""}</section>
    <section>${ideaView(state,info)}
    ${renderMacroCue(group,state.latest)}
    <h4>估值与依据</h4>
    ${m?`${rank("市盈率分位",m.peRank)}${rank("市净率分位",m.pbRank)}
      <small>${h(m.start)} 至 ${h(m.end)} · ${m.samples} 次采样 · ${group==="lowvol"?"ETF.run 等权数据":"百分位网"}</small>`:
      `<p>${marketExplanation(group)[1]}</p>`}
    <h4>通过哪只基金参与</h4>
    ${selector(catalog,book,fund)}
    ${rows.length?`<p>截至 ${h(info.pos.day)}，已披露部分覆盖 ${pct(info.pos.cover)}。</p>
      ${rows.slice(0,5).map(r=>{
        const c=r.company,v=c&&valuationReadout(c);
        return `<details><summary>${h(r.name)} · ${pct(r.weight)}<small>${c?.combined?"经营、分红与估值均达标":c?.quality?"经营达标":c?.qualityReady?"经营未过筛":"仅有持仓权重"}</small></summary>
        <p>${h(c?.reasons?.[0]||c?.card?.risk||"暂缺可比经营资料。")} ${v?h(v.label):"暂无同行估值对照。"}</p></details>`;
      }).join("")}`:`<p>${info.other?.kind==="gold"?"黄金 ETF 占比 "+pct(info.other.portion):info.other?.kind==="bond"?"本期披露了 "+info.other.top.length+" 只主要债券":marketExplanation(group)[0]==="看久期与利率"?"本批未收录该债基的债券明细，无法计算组合久期":"本批没有同季持仓，无法穿透到企业"}。</p>`}
    <div class="fj-actions">${jump("compound:"+fund.code,"查底层持仓")}</div>
    </section></div>`;
}

function selector(catalog,book,fund){
  return `<label>研究份额<select data-fj-code>${catalog.filter(f=>f.group===fund.group).map(f=>option(f.code,f.code+" · "+f.name,fund.code)).join("")}</select></label>
    <small>${publicTerms(fund)?.checked?"档案净值 "+publicTerms(fund).nav.toFixed(4)+"（"+publicTerms(fund).day+"） · ":""}${flag(fund,book)}。请在交易页核实限购、费率与可售状态。</small>`;
}

function allocationDrift(plan){
  const after=plan.total+plan.placed+plan.held;
  // Translate the five model weights to percentages of the whole portfolio.
  const rows=plan.lines.map(l=>({...l,weight:l.weight*plan.targetBase/after}));
  if(plan.retained)rows.push({label:"港股",value:plan.retained,today:0,weight:null});
  rows.push({label:"本次暂留",value:0,today:plan.held,weight:0});
  return `<div class="fj-weights">
    <div><b>资金占比</b><span>现在</span><b>投后</b><span>目标</span></div>
    ${rows.map(l=>{
      const v=l.value+l.today;
      const kept=l.weight==null;
      return `<div><span>${l.label}</span><span>${percent(l.value,plan.total)}</span><b>${percent(v,after)}</b><span>${kept?"原额":+l.weight.toFixed(1)+"%"}</span>
      <i><i style="width:${100*v/after}%"></i>${kept?"":`<em style="left:${l.weight}%"></em>`}</i></div>`;
    }).join("")}
    ${plan.retained?`<small>港股 ¥${money(plan.retained)} 保留原额。表内目标已折算成占总资产的比例。若也要投入港股，请用「按我的方向补差」。</small>`:""}
    <small>色条按已核可投金额计算，竖线为目标。投后总额 ¥${money(after)}，含本次暂留。各项独立四舍五入。</small></div>`;
}

function installment({book,guide,paid}){
  if(guide.budget===0)return paid.some(n=>n!==0)?"<p>已付金额超出长期预算，请检查预留或已付记录。</p>":"<p>本笔全部预留，长期可投 0 元。</p>";
  const plan=checkPlan(book,guide,today(),paid);
  if(!plan)return "<p>请核对总预算，已付金额应在预算内，最多两位小数。</p>";
  if(plan.outside)return "<p>请先核对现金、其他美股或待分类持仓。</p>";
  return `<p>已付 ¥${money(plan.spent)}　还能安排 ¥${money(plan.placed)}　暂留 ¥${money(plan.held)}</p>
    ${plan.lines.map((l,i)=>`<div class="fj-line"><b>${l.label}<small>已付 ¥${money(paid[i])}</small></b>
    <span>还可投 ¥${money(l.today)}</span><span>${l.reason}<small>暂留 ¥${money(l.left)}</small></span></div>`).join("")}`;
}

function allocation(state){
  const {guide,risks,shocks}=state;
  return `<div class="fj-header"><h3>用新增资金补差</h3>${state.book.rows.length?jump("deposit","按我的方向补差"):""}</div>
    <div class="fj-actions">${strategies.map((p,i)=>`<button data-fj-choice="${i}" aria-pressed="${guide.choice===i}">${p.title}</button>`).join("")}</div>
    <p>${risks.length>sleeves.length?"港股原额保留，其余五类按示例分配。":""}${strategies[guide.choice].note} 请先扣除在途资金和已安排的定投。</p>
    <div class="fj-cards"><label>本次资金（整元）<input type="number" data-fj-budget inputmode="numeric" min="1" max="100000000" value="${state.gross}"></label>
    <label>其中近期要用（整元）<input type="number" data-fj-reserve inputmode="numeric" min="0" max="100000000" value="${state.reserve}"></label></div>
    <div class="fj-actions"><button data-fj-keep>全部预留</button><button data-fj-unlock>清除预留</button></div>
    <small>只把剩余的钱用于长期配置。预留款不加入持仓、压力测试或定投，不会发起转账。关闭后清空本次预留。</small>
    <div data-fj-money aria-live="polite">${calculation(state)}</div>
    <details><summary>调整压力测试 · 各方向涨跌幅</summary>
    <div class="fj-cards">${risks.map((s,i)=>`<label>${s.label}（%）<input data-fj-change="${i}" type="number" min="-100" max="100" step="any" value="${shocks[i]}"></label>`).join("")}</div>
    <button data-fj-reset>恢复默认情景</button><small>可在 −100 至 100 之间调整。假设各类资产同时变化，暂留资金按不涨不跌处理。</small></details>
    <details data-fj-installments ${state.paid.some(n=>n!==0)?"open":""}>
      <summary>分批投入 · 扣除刚付的款再算</summary>
      <p>上方是整笔计划。这里仅填本次预算内、核对持仓和额度后已付的款，含仍在确认中的部分。已计入持仓或已扣过额度的款项不要再填。</p>
      <div class="fj-cards">${sleeves.map((s,i)=>`<label>${s.label}已付（元）<input type="number" min="0" step="0.01" inputmode="decimal" data-fj-paid="${i}" placeholder="0.00" value="${state.paid[i]>0?state.paid[i]/100:""}"></label>`).join("")}</div>
      <div data-fj-rest aria-live="polite">${installment(state)}</div>
      <button data-fj-clear-paid>清空已付试算</button>
      <small>按分重算，假定每个方向沿用原份额。当日已付金额同时抵扣该方向已核额度。只用于本次试算，关闭即清空，观察记录仍用整笔计划。</small>
    </details>
    <div class="fj-actions">${jump("check","选择份额与核对额度")}${nav(3,"记录观察")}</div>`;
}

function calculation({book,guide,risks,shocks,reserve}){
  if(guide.budget===null)return "<p>总金额限 1 至 1 亿的整数，近期用款须为 0 至总金额之间的整数。</p>";
  const split=reserve?`<p class="fj-risk">近期预留 ¥${money(reserve*100)}　长期可投 ¥${money(guide.budget*100)}</p>`:"";
  if(guide.budget===0)return split+"<p>已全部留给近期支出。本次无需选择基金，也无需填写申购额度。</p>";
  const plan=checkPlan(book,guide);
  if(!plan)return "<p>预算请输入 1 至 1 亿之间的整数。</p>";
  if(plan.outside)return split+`<p>现金、其他美股或待分类持仓共 ¥${money(plan.outside)}。点上方「按我的方向补差」，可带入本次资金和预留，分别设置各项目标。</p>`;
  const stress=stressPlan(plan,shocks);
  return split+`<div class="fj-stats fj-summary">${metric(reserve?"长期预算":"本次预算","¥"+money(guide.budget*100))}${metric("已核可投","¥"+money(plan.placed))}${metric("暂留","¥"+money(plan.held))}</div>
    ${allocationDrift(plan)}
    ${plan.lines.map(l=>`<div class="fj-line"><b>${l.label}<small>暂留 ¥${money(l.left)}</small><small>${l.drift?(l.drift>0?"高于目标":"低于目标")+" ¥"+money(Math.abs(l.drift)):"达到目标"}</small></b>
    <span>计划 ¥${l.add}<small>可投 ¥${money(l.today)}</small></span>
    <span>${l.reason}<small>${l.row?.code||""}${l.row?.method==="auto"?" · 定投":l.row?.method==="buy"?" · 单笔":""}</small>${l.row?.minimum?"<small>起购 ¥"+money(l.row.minimum)+"</small>":""}</span></div>`).join("")}
    <small>试算只用已设置的份额。未核实、未达起购额或超过当日额度的资金暂留。起购额未填时仅校验额度。试算不会修改已保存的方案或下单。</small>
    <h4>假设市场同时波动</h4>
    ${stress?`<div class="fj-risk">原持仓变动 ${signed(stress.now)} 元，按已核金额投入后变动 ${signed(stress.after)} 元。压力情景下合计 ¥${money(stress.total+stress.after)}。<small>${risks.map((s,i)=>s.label+" "+shocks[i]+"%").join("　")}</small></div>`:"请检查各项涨跌幅。"}`;
}

function journal({book,fund,ctx,guide,reason,risk,catalog,reference}){
  const peers=catalog.filter(f=>f.group===fund.group&&f.code!==fund.code);
  const benchmark=n=>catalog.find(f=>f.code===n.benchmark)?.name||"历史份额";
  const r=ledger(book.events);
  const notes=book.journal||[];
  return `<div class="fj-columns"><section>
    <h3>记下今天的判断</h3><b>${h(fund.name)} · ${fund.code}</b>
    <p>${strategies[guide.choice].title}试算 · 预算 ¥${guide.budget} · ${flag(fund,book)}</p>
    ${peers.length?`<label>固定同方向对照（选填）<select data-fj-reference><option value="">只记录本基金</option>${peers.map(f=>option(f.code,f.code+" · "+f.name,reference)).join("")}</select></label>
    <small>保存后固定对照基金，只在净值起止日相同时计算差额。</small>`:""}
    <label>为什么值得观察<textarea rows="2" maxlength="160" data-fj-note="reason" placeholder="例如，经营现金能否持续覆盖分红">${h(reason)}</textarea></label>
    <label>什么变化会让我重新考虑<textarea rows="2" maxlength="160" data-fj-note="risk" placeholder="例如，盈利下滑且负债继续增加">${h(risk)}</textarea></label>
    <div class="fj-actions"><button data-fj-save>存到本机</button>${nav(1,"换基金")}</div>
    <p>每天每只基金一条。仅记录观察，不写入交易。</p>
    <h4>我的实际复利</h4>
    <div class="fj-stats">${metric("市值记录",r.points.length+" 次")}${metric("区间盈亏",r.points.length>1?signed(r.end.profit):"—")}${metric("年化 XIRR",r.rate==null?"—":pct(r.rate))}</div>
    <p>${h(r.notice||r.reason||"按已记录的市值和现金流计算。")}${r.pending?"，另有 "+r.pending+" 笔待结算":""}</p>
    <div class="fj-actions">${jump("record","记一笔")}${jump("compound:report","复利月报")}</div>
    </section><section><h3>观察记录 · ${notes.length}</h3>
    <small>从记录日之后首个公布的净值起，取满期当日或之后首个净值。含分红再投资，不含申赎费。只显示公开基金区间回报，个人收益看实际复利。</small>
    ${notes.length?notes.slice().reverse().map((n,i)=>`<details ${i?"":"open"}><summary>${h(n.name)}<small>${n.date} · ${n.code}${n.closed?" · "+(n.outcome==="failed"?"判断失效":"已退出"):""}</small></summary>
      <p>${h(n.reason)}</p><p class="fj-risk">复查条件　${h(n.risk)}</p>
      <small>${strategies[n.choice].title} · 当时${states[n.status]} · 组合预算 ¥${n.budget} · 已核可投 ¥${money(n.placed)}<br>
      ${n.asOf?n.asOf+" 市盈率 / 市净率分位 "+pct(n.pe)+" / "+pct(n.pb):"当时缺少指数估值"} · ${h(n.batch)}</small>
      ${n.benchmark?`<p data-fj-benchmark>固定对照　${n.benchmark} · ${h(benchmark(n))}</p>`:""}
      ${reviewPeriods(n,ctx.data).map(m=>`<div class="fj-line"><b>${m.months} 个月</b><span>${m.date}</span><span>${m.change==null?m.state:pct(m.change)}</span></div>${m.first?`<small>${m.first} 至 ${m.last}</small>`:""}${n.benchmark?`<small>对照 ${m.spread==null?m.comparison:pct(m.peer)+" · 本基金相差 "+(m.spread>0?"+":"")+m.spread.toFixed(2)+" 个百分点"}</small>`:""}`).join("")}
      ${n.closed?`<p data-fj-outcome>${n.closed} · ${n.outcome==="failed"?"判断失效":"退出观察"}。保留原起点，继续计算后续表现。</p>`:
        `<div class="fj-actions"><button data-fj-finish="${notes.length-i-1}" data-result="failed">判断失效</button><button data-fj-finish="${notes.length-i-1}" data-result="exit">退出观察</button></div>`}
      <div class="fj-actions"><button data-fj-revisit="${n.code}">重新研究</button><button data-fj-delete="${notes.length-i-1}">删除记录</button></div>
    </details>`).join(""):"<p>记录后，在这里逐次对照 1、3、6、12 个月的结果。</p>"}
    </section></div>`;
}

async function publicSnapshot(){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
    const fetchOne=async (key,optional=false)=>{
      const response=await fetch("https://135-github.github.io/global-flow-radar/data/"+key+".json",
        {signal:controller.signal,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
      if(!response.ok){if(optional)return null;throw Error();}
      return response.json();
    };
    const [latest,data,stock,dailyDoc]=await Promise.all([
      fetchOne("latest"),fetchOne("discovery"),fetchOne("daily_stock"),fetchOne("discovery_daily",true).catch(()=>null)
    ]);
    if(dailyDoc?.daily&&dailyDoc.batch_id===data?.batch_id&&dailyDoc.day===data?.day&&data?.comparison&&!data.comparison.daily){
      data.comparison={...data.comparison,daily:dailyDoc.daily};
    }
    const ctx=researchContext(latest,data,stock);
    if(!ctx.data||stock.batch_id!==data.batch_id||stock.day!==data.day)throw Error();
    return ctx;
  }finally{clearTimeout(timer);}
}

export async function openJourney({host,trigger,book,initial=0,focusCode,guide,catalog,latest,commit,go}){
  const panel=document.createElement("dialog");
  panel.className="fj-desk";
  panel.setAttribute("aria-label","长期投资工作台");
  const offline=location.protocol==="file:";
  panel.innerHTML=`<div class="fj-header"><h2>长期投资工作台</h2><button data-fj-close>收起</button></div>
    <div class="fj-tabs">${tabs.map((t,i)=>nav(i,t)).join("")}</div>
    <div class="fj-header"><small data-fj-source>正在核对公开资料…</small>${offline?'<button data-fj-sync title="只获取公开资料，持仓不上传">联网更新本面板</button>':""}</div>
    <p role="status" data-fj-message></p><div data-fj-body></div>`;
  const q=s=>panel.querySelector(s),body=q("[data-fj-body]"),message=q("[data-fj-message]");
  let started=false, dailyStarted=false;
  function attachDaily(data, dailyDoc){
    if(!data?.comparison||data.comparison.daily)return data;
    if(dailyDoc?.daily&&dailyDoc.batch_id===data.batch_id&&dailyDoc.day===data.day){
      return {...data,comparison:{...data.comparison,daily:dailyDoc.daily}};
    }
    return data;
  }
  async function loadDailySeries(){
    if(dailyStarted||!panel.open)return;
    const d=state.ctx.data;
    if(!d?.comparison||d.comparison.daily)return;
    dailyStarted=true;
    state.dailyLoading=true;
    const dailyDoc=await loadDiscoveryDaily().catch(()=>null);
    state.dailyLoading=false;
    if(!panel.open||state.ctx.data!==d)return;
    const merged=attachDaily(d,dailyDoc);
    if(merged!==d)state.ctx={...state.ctx,data:merged};
    if(state.tab===1){
      draw(1);
    }else if(state.tab===3){
      const temp=document.createElement("div");
      temp.innerHTML=journal(state);
      body.querySelector("section:last-child")?.replaceWith(temp.querySelector("section:last-child"));
    }
  }
  async function loadResearch(){
    if(started||!state.loading)return;
    started=true;
    const needDaily=state.tab===1||state.tab===3;
    const [rawData,stock,dailyDoc]=await Promise.all([
      loadDiscovery().catch(()=>null),
      loadDailyStock().catch(()=>null),
      needDaily?loadDiscoveryDaily().catch(()=>null):Promise.resolve(null),
    ]);
    if(!panel.open||!state.loading)return;
    const data=attachDaily(rawData,dailyDoc);
    if(data?.comparison?.daily)dailyStarted=true;
    state.loading=false;
    state.ctx=researchContext(latest(),data,stock);
    source();
    if(state.tab===2)return;
    if(state.tab===3){
      const temp=document.createElement("div");
      temp.innerHTML=journal(state);
      body.querySelector("section:last-child").replaceWith(temp.querySelector("section:last-child"));
      if(!data?.comparison?.daily)loadDailySeries();
      return;
    }
    const active=document.activeElement;
    const lane=q(".fj-lanes")?.scrollLeft,chips=q(".fp-chips")?.scrollLeft;
    const focus=body.contains(active)&&[...active.attributes].find(a=>a.name.startsWith("data-fj-"));
    const expanded=[...body.querySelectorAll("details[open]")].map(el=>el.querySelector("summary").textContent);
    draw();
    if(lane&&q(".fj-lanes"))q(".fj-lanes").scrollLeft=lane;
    if(chips&&q(".fp-chips"))q(".fp-chips").scrollLeft=chips;
    for(const el of body.querySelectorAll("details"))el.open=expanded.includes(el.querySelector("summary").textContent);
    if(focus)body.querySelector("["+focus.name+"="+JSON.stringify(focus.value)+"]")?.focus({preventScroll:true});
  }
  panel.onclose=()=>panel.remove();
  panel.onclick=e=>{if(e.target.closest("[data-fj-close]"))panel.close();};
  placeTool(panel,host,trigger);
  const preferred=g=>{
    const held=book.rows.filter(r=>r.group===g&&r.amount&&!r.partial).sort((a,b)=>b.amount-a.amount);
    for(const r of held){
      const match=catalog.find(f=>f.group===g&&f.code===r.code);
      if(match)return match;
    }
    return catalog.find(f=>f.group===g);
  };
  const payout=payoutDefaults();
  const risks=riskSleeves(book.rows);
  const state={book,latest:latest(),payout,horizon:"flex",ideaBudget:100,gross:guide.budget,reserve:0,guide:{...guide},catalog,ctx:researchContext(null,null,null),tab:tabs[initial]?initial:0,years:1,mode:"growth",loading:true,dailyLoading:false,
    fund:catalog.find(f=>f.code===focusCode)||preferred("short")||catalog[0],
    risks,shocks:risks.map(s=>s.shock),paid:sleeves.map(()=>0),reason:"",risk:""};
  const drafts=new Map();
  function setFund(fund){
    if(!fund||fund===state.fund)return;
    drafts.set(state.fund.code,[state.reason,state.risk,state.reference]);
    if(fund.group!==state.fund.group){state.peer=null;state.cursor=null;}
    if(fund.code===state.peer)state.peer=state.fund.code;
    state.fund=fund;
    [state.reason,state.risk,state.reference]=drafts.get(fund.code)||["","",""];
  }
  function source(){
    const {data}=state.ctx;
    q("[data-fj-source]").textContent=(data?"研究数据 "+data.day:state.loading&&state.tab===2?"按本机清单试算":state.loading?"正在核对公开资料…":"本批研究资料未加载，保留本机清单")+
      (offline?" · 个人记录仅在本机":" · "+state.fund.code);
  }
  function draw(tab=state.tab){
    const calculator=q(".ia-div");
    if(calculator)payout.open=calculator.open;
    state.tab=tab;
    panel.querySelectorAll(".fj-tabs button").forEach((el,i)=>el.setAttribute("aria-pressed",String(i===tab)));
    source();
    state.trace=null;
    body.innerHTML=[directions,compare,allocation,journal][tab](state);
    if(tab===1)bindTrace(body,state);
    if(tab!==2){
      if(state.loading)loadResearch();
      else if(tab===1||tab===3)loadDailySeries();
    }
  }
  function selectTab(n){
    draw(n);
    panel.scrollIntoView({block:"start",behavior:"instant"});
    q(".fj-tabs [aria-pressed=true]").focus({preventScroll:true});
  }
  draw();
  const refreshDay=()=>{
    if(state.ctx.day===today())return;
    state.ctx=researchContext(null,null,null);
    started=false;
    dailyStarted=false;
    state.loading=true;
    draw();
    message.textContent="已跨日。请重新核对额度并刷新研究资料。";
  };
  watchFundDay(refreshDay,panel);
  panel.oninput=e=>{
    const el=e.target;
    if(el.hasAttribute("data-div"))return payoutInput(el,state,body);
    if(el.hasAttribute("data-fj-idea-budget")){
      state.ideaBudget=el.validity.valid?el.valueAsNumber:NaN;
      q("[data-fj-ideas]").innerHTML=allocationIdeas(state);
      return;
    }
    if(el.hasAttribute("data-fj-reference"))state.reference=el.value;
    if(el.dataset.fjNote)state[el.dataset.fjNote]=el.value;
    if(el.hasAttribute("data-fj-paid")){
      state.paid[+el.dataset.fjPaid]=inputFen(el);
      q("[data-fj-rest]").innerHTML=installment(state);
    }
    if(el.matches("[data-fj-budget],[data-fj-reserve],[data-fj-change]")){
      if(!el.hasAttribute("data-fj-change")){
        state.gross=q("[data-fj-budget]").valueAsNumber;
        state.reserve=q("[data-fj-reserve]").valueAsNumber;
        state.guide.budget=longBudget(state.gross,state.reserve);
        q("[data-fj-rest]").innerHTML=installment(state);
      }
      else state.shocks[Number(el.dataset.fjChange)]=el.valueAsNumber;
      q("[data-fj-money]").innerHTML=calculation(state);
    }
  };
  panel.onchange=e=>{
    const el=e.target;
    if(!el.matches("[data-fj-code],[data-fj-side],[data-fj-group]"))return;
    const side=el.dataset.fjSide;
    if(el.hasAttribute("data-fj-group"))setFund(preferred(el.value));
    else if(side==="1"&&el.value!==state.fund.code)state.peer=el.value;
    else setFund(catalog.find(f=>f.code===(side==="1"?state.peer:el.value)));
    draw();
    q(side!==undefined?`[data-fj-side="${side}"]`:el.hasAttribute("data-fj-group")?"[data-fj-group]":"[data-fj-code]").focus({preventScroll:true});
  };
  panel.onclick=async e=>{
    const button=e.target.closest("button");
    if(!button||!panel.open||button.hasAttribute("data-fp-step"))return;
    const a=button.dataset;
    message.textContent="";
    if("fjClose" in a)return panel.close();
    if("fjKeep" in a||"fjUnlock" in a){
      const input=q("[data-fj-reserve]");
      input.value="fjKeep" in a?q("[data-fj-budget]").value:0;
      input.dispatchEvent(new Event("input",{bubbles:true}));
      return;
    }
    if(a.fjGo){
      if(a.fjGo==="deposit"){
        if(state.guide.budget===null){message.textContent="请先核对本次资金和预留金额。";return;}
        if(state.paid.some(n=>n!==0)){
          message.textContent="两种方案的方向划分不同。请先记下并清空分批试算中的已付款，再按实际方向填写。";return;
        }
        return go("deposit",{gross:state.gross*100,reserve:state.reserve*100});
      }
      if(a.fjGo.startsWith("check")&&state.guide.budget===0){message.textContent="资金已全部预留，不需要安排申购。";return;}
      if(a.fjGo.startsWith("check")&&!checkPlan(state.book,state.guide)){
        message.textContent="请先填写有效的整元预算。";
        q("[data-fj-budget]")?.focus();return;
      }
      return go(a.fjGo,{...state.guide});
    }
    if("fjSync" in a){
      button.disabled=true;
      message.textContent="只读取通用公开资料，不上传清单。";
      try{
        const newer=await publicSnapshot();
        if(!panel.open)return;
        if(state.guide.budget!==0&&!checkPlan(state.book,state.guide)){message.textContent="请先填写有效的整元预算。";return;}
        if(state.ctx.data?.day>newer.data.day)throw Error();
        state.loading=false;
        state.ctx=newer;
        draw();
        message.textContent="本面板已更新。重新打开文件时仍使用内置快照。";
      }catch{message.textContent="联网更新失败或批次不一致，已保留原资料。";}
      finally{button.disabled=false;}
      return;
    }
    refreshDay();
    if(a.fjHorizon&&Object.hasOwn(horizons,a.fjHorizon)){
      state.horizon=a.fjHorizon;
      draw();
      q("[data-fj-horizon][aria-pressed=true]").focus({preventScroll:true});
      return;
    }
    if(a.fjIdea){
      setFund(catalog.find(f=>f.code===a.fjIdea));
      draw();
      q("[data-ia-focus]").focus({preventScroll:true});
      q("[data-ia-focus]").scrollIntoView({block:"nearest"});
      return;
    }
    if("fjAdopt" in a){
      const {reason,risk}=draftIdea(state,reviewFund(state.fund,state.book.rows,state.ctx));
      const written=state.reason.trim()||state.risk.trim();
      if(!written)Object.assign(state,{reason,risk});
      selectTab(3);
      message.textContent=written?"已保留你写的复盘草稿。":"已填入研究理由和复查条件。可编辑，点击存到本机后才会保存。";
      return;
    }
    if(a.fjTab!==undefined){
      if(state.guide.budget!==0&&!checkPlan(state.book,state.guide)&&state.tab===2){
        q("[data-fj-budget]")?.focus();
        message.textContent="请先填写有效的整元预算。";return;
      }
      selectTab(Number(a.fjTab));return;
    }
    if("fjClearPaid" in a){
      state.paid.fill(0);
      panel.querySelectorAll("[data-fj-paid]").forEach(el=>el.value="");
      q("[data-fj-rest]").innerHTML=installment(state);
      return;
    }
    if("fjReset" in a){
      state.shocks=risks.map(s=>s.shock);
      panel.querySelectorAll("[data-fj-change]").forEach((el,i)=>el.value=state.shocks[i]);
      q("[data-fj-money]").innerHTML=calculation(state);
      return;
    }
    if(a.fjLane||a.fjGroupJump)setFund(preferred(a.fjLane||a.fjGroupJump));
    if("fjSwap" in a)setFund(catalog.find(f=>f.code===state.peer));
    if(a.fjMode)state.mode=a.fjMode;
    if(a.fjPick||a.fjRevisit){
      const selected=catalog.find(f=>f.code===(a.fjPick||a.fjRevisit));
      if(!selected){message.textContent="此份额已不在当前样本内。";return;}
      setFund(selected);
      if(a.fjRevisit){selectTab(0);return;}
    }
    if(a.fjYears){state.years=Number(a.fjYears);state.cursor=null;}
    if(a.fjChoice!==undefined){
      if(state.guide.budget!==0&&!checkPlan(state.book,state.guide)){
        message.textContent="请先填写有效的整元预算。";
        q("[data-fj-budget]").focus();return;
      }
      state.guide.choice=Number(a.fjChoice);
    }
    try{
      if("fjSave" in a){
        if(state.guide.budget===0){message.textContent="全部资金已预留，不记录为投资计划。";return;}
        const {book,fund,guide,ctx,reason,risk}=state;
        const peer=catalog.find(f=>f.code===state.reference);
        state.book=commit(observe(book,fund,guide,ctx,indexPosition(ctx.data,fund.group,ctx.day),reason,risk,today(),peer));
        state.reference="";
        state.reason=state.risk="";
        message.textContent="已保存观察。没有买入或修改持仓。";
      }
      if(a.fjFinish!==undefined){
        const i=Number(a.fjFinish),notes=state.book.journal;
        if(!notes?.[i]||notes[i].closed)return;
        const label=a.result==="failed"?"判断失效":"退出观察";
        if(!confirm("标记为「"+label+"」？保留原记录和后续对照，不改动持仓。"))return;
        const journal=notes.map((n,j)=>j===i?{...n,closed:today(),outcome:a.result}:n);
        state.book=commit({...state.book,journal});
        message.textContent="已标记"+label+"，原判断和对照已保留。";
      }
      if(a.fjDelete!==undefined){
        if(!confirm("永久删除这条本机观察记录？仅停止关注可选“退出观察”保留历史。持仓与交易不受影响。"))return;
        state.book=commit({...state.book,journal:state.book.journal.filter((_,i)=>i!==Number(a.fjDelete))});
        message.textContent="已删除这条观察记录。";
      }
    }catch(error){message.textContent=error.message;return;}
    const offset=q(".fp-chips")?.scrollLeft;
    const scroll=q(".fj-lanes")?.scrollLeft;
    draw();
    if(offset&&q(".fp-chips"))q(".fp-chips").scrollLeft=offset;
    if(a.fjPick){selectTab(1);return;}
    if(a.fjMode||"fjSwap" in a||a.fjGroupJump)q(a.fjMode?"[data-fj-mode][aria-pressed=true]":a.fjGroupJump?"[data-fj-group-jump][aria-pressed=true]":"[data-fj-swap]")?.focus({preventScroll:true});
    if(a.fjLane&&scroll)q(".fj-lanes").scrollLeft=scroll;
    if(a.fjLane&&matchMedia("(max-width:740px)").matches)q("[data-ia-focus]")?.scrollIntoView({block:"nearest"});
    if(a.fjLane||a.fjYears||a.fjChoice!==undefined)q("[aria-pressed=true]"+(a.fjLane?"[data-fj-lane]":a.fjYears?"[data-fj-years]":"[data-fj-choice]"))?.focus({preventScroll:true});
  };
}
